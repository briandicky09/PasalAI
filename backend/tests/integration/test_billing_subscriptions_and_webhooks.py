import hashlib
import io
import uuid
from typing import Any

import pytest
from app.modules.chat.models import ChatMessage, ChatSession
from app.modules.documents.models import Document
from tests.integration.conftest import new_client, unique_email


def _midtrans_sig(order_id: str, status_code: str, gross_amount: str, server_key: str) -> str:
    raw = f"{order_id}{status_code}{gross_amount}{server_key}"
    return hashlib.sha512(raw.encode("utf-8")).hexdigest()


@pytest.mark.asyncio
async def test_billing_checkout_webhooks_quotas_and_isolation(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]
    settings = integration_env["settings"]
    settings.midtrans_server_key = "SB-Mid-server-TestKey123"
    settings.xendit_webhook_token = "xendit-webhook-secret-token"

    async with (
        new_client(app) as client_a,
        new_client(app) as client_b,
    ):
        plans_res = await client_a.get("/api/v1/billing/plans")
        assert plans_res.status_code == 200
        plan_codes = [p["plan_code"] for p in plans_res.json()["items"]]
        assert plan_codes == ["FREE", "PRO", "TEAM", "ENTERPRISE"]

        reg_a = await client_a.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Budi Owner A",
                "email": unique_email("bill-a"),
                "password": "Password123",
            },
        )
        assert reg_a.status_code == 201
        ws_a_id = reg_a.json()["personal_workspace"]["id"]
        csrf_a = reg_a.json()["csrf_token"]

        reg_b = await client_b.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Sari Owner B",
                "email": unique_email("bill-b"),
                "password": "Password123",
            },
        )
        assert reg_b.status_code == 201
        user_b_id = uuid.UUID(reg_b.json()["user"]["id"])
        ws_b_id = reg_b.json()["personal_workspace"]["id"]
        csrf_b = reg_b.json()["csrf_token"]

        # 1. Default workspace overview is FREE
        ov_res = await client_a.get(f"/api/v1/workspaces/{ws_a_id}/billing")
        assert ov_res.status_code == 200
        assert ov_res.json()["plan"]["plan_code"] == "FREE"
        assert ov_res.json()["usage"]["documents_limit"] == 10

        # 2. Idempotent checkout via Midtrans
        idem_key_a = f"idem-{uuid.uuid4().hex}"
        chk_1 = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/billing/checkout",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "plan_code": "PRO",
                "billing_cycle": "MONTHLY",
                "provider": "midtrans",
                "idempotency_key": idem_key_a,
            },
        )
        assert chk_1.status_code == 200
        chk_1_data = chk_1.json()
        assert chk_1_data["reused_idempotent_transaction"] is False
        tx_a_id = chk_1_data["transaction"]["id"]
        ref_a = chk_1_data["transaction"]["external_reference"]
        gross_a = f"{chk_1_data['transaction']['amount_idr']}.00"

        chk_replay = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/billing/checkout",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "plan_code": "PRO",
                "billing_cycle": "MONTHLY",
                "provider": "midtrans",
                "idempotency_key": idem_key_a,
            },
        )
        assert chk_replay.status_code == 200
        assert chk_replay.json()["reused_idempotent_transaction"] is True
        assert chk_replay.json()["transaction"]["id"] == tx_a_id

        # Different payload with same idempotency_key -> 409
        chk_conflict = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/billing/checkout",
            headers={"X-CSRF-Token": csrf_a},
            json={
                "plan_code": "TEAM",
                "billing_cycle": "MONTHLY",
                "provider": "midtrans",
                "idempotency_key": idem_key_a,
            },
        )
        assert chk_conflict.status_code == 409

        # 3. Forged Midtrans webhook signature -> 401
        forged_wh = await client_a.post(
            "/api/v1/billing/webhooks/midtrans",
            json={
                "order_id": ref_a,
                "status_code": "200",
                "gross_amount": gross_a,
                "transaction_status": "settlement",
                "signature_key": "0" * 128,
            },
        )
        assert forged_wh.status_code == 401

        # 4. Valid Midtrans settlement webhook activates PRO plan
        valid_sig = _midtrans_sig(ref_a, "200", gross_a, settings.midtrans_server_key)
        valid_wh = await client_a.post(
            "/api/v1/billing/webhooks/midtrans",
            json={
                "order_id": ref_a,
                "status_code": "200",
                "gross_amount": gross_a,
                "transaction_status": "settlement",
                "payment_type": "qris",
                "signature_key": valid_sig,
            },
        )
        assert valid_wh.status_code == 200
        assert valid_wh.json()["status"] == "PAID"
        assert valid_wh.json()["idempotent_replay"] is False

        # Duplicate webhook replay is idempotent
        dup_wh = await client_a.post(
            "/api/v1/billing/webhooks/midtrans",
            json={
                "order_id": ref_a,
                "status_code": "200",
                "gross_amount": gross_a,
                "transaction_status": "settlement",
                "payment_type": "qris",
                "signature_key": valid_sig,
            },
        )
        assert dup_wh.status_code == 200
        assert dup_wh.json()["idempotent_replay"] is True

        ov_after_a = await client_a.get(f"/api/v1/workspaces/{ws_a_id}/billing")
        assert ov_after_a.status_code == 200
        assert ov_after_a.json()["plan"]["plan_code"] == "PRO"
        assert ov_after_a.json()["subscription"]["status"] == "ACTIVE"
        assert ov_after_a.json()["usage"]["documents_limit"] == 100

        # Cancel subscription sets cancel_at_period_end
        cancel_res = await client_a.post(
            f"/api/v1/workspaces/{ws_a_id}/billing/cancel",
            headers={"X-CSRF-Token": csrf_a},
        )
        assert cancel_res.status_code == 200
        assert cancel_res.json()["subscription"]["cancel_at_period_end"] is True

        # Invoice accessible to workspace A, isolated from workspace B
        inv_a = await client_a.get(f"/api/v1/workspaces/{ws_a_id}/billing/invoices/{tx_a_id}")
        assert inv_a.status_code == 200
        assert inv_a.json()["status"] == "PAID"

        inv_cross = await client_b.get(f"/api/v1/workspaces/{ws_b_id}/billing/invoices/{tx_a_id}")
        assert inv_cross.status_code == 404

        # 5. Xendit checkout & webhook + refund downgrade on workspace B
        chk_b = await client_b.post(
            f"/api/v1/workspaces/{ws_b_id}/billing/checkout",
            headers={"X-CSRF-Token": csrf_b},
            json={
                "plan_code": "TEAM",
                "billing_cycle": "ANNUAL",
                "provider": "xendit",
                "idempotency_key": f"idem-b-{uuid.uuid4().hex}",
            },
        )
        assert chk_b.status_code == 200
        ref_b = chk_b.json()["transaction"]["external_reference"]
        amt_b = chk_b.json()["transaction"]["amount_idr"]

        bad_xendit = await client_b.post(
            "/api/v1/billing/webhooks/xendit",
            headers={"x-callback-token": "wrong-token"},
            json={"external_id": ref_b, "status": "PAID", "amount": amt_b},
        )
        assert bad_xendit.status_code == 401

        good_xendit = await client_b.post(
            "/api/v1/billing/webhooks/xendit",
            headers={"x-callback-token": settings.xendit_webhook_token},
            json={
                "external_id": ref_b,
                "status": "PAID",
                "amount": amt_b,
                "payment_channel": "BCA",
            },
        )
        assert good_xendit.status_code == 200
        assert good_xendit.json()["status"] == "PAID"

        refund_xendit = await client_b.post(
            "/api/v1/billing/webhooks/xendit",
            headers={"x-callback-token": settings.xendit_webhook_token},
            json={"external_id": ref_b, "status": "REFUNDED", "amount": amt_b},
        )
        assert refund_xendit.status_code == 200
        assert refund_xendit.json()["status"] == "REFUNDED"

        ov_b = await client_b.get(f"/api/v1/workspaces/{ws_b_id}/billing")
        assert ov_b.status_code == 200
        assert ov_b.json()["plan"]["plan_code"] == "FREE"

        # 6. Quota enforcement on FREE workspace B (10 docs max, 100 AI queries/month max)
        ws_b_uuid = uuid.UUID(ws_b_id)
        async with session_factory() as db:
            for idx in range(10):
                db.add(
                    Document(
                        workspace_id=ws_b_uuid,
                        uploaded_by_user_id=user_b_id,
                        title=f"Dokumen Batas {idx}",
                        original_filename=f"doc-{idx}.txt",
                        storage_key=f"workspaces/{ws_b_id}/doc-{idx}.txt",
                        mime_type="text/plain",
                        file_size_bytes=120,
                        page_count=1,
                        sha256_hash=uuid.uuid4().hex + uuid.uuid4().hex,
                        status="INDEXED",
                        chunk_count=0,
                    )
                )
            chat_sess = ChatSession(
                workspace_id=ws_b_uuid,
                user_id=user_b_id,
                title="Sesi Batas Kuota",
            )
            db.add(chat_sess)
            await db.flush()
            for q_idx in range(100):
                db.add(
                    ChatMessage(
                        workspace_id=ws_b_uuid,
                        session_id=chat_sess.id,
                        role="USER",
                        content=f"Pertanyaan uji ke-{q_idx}",
                    )
                )
            await db.commit()
            sess_b_id = str(chat_sess.id)

        upload_over_quota = await client_b.post(
            f"/api/v1/workspaces/{ws_b_id}/documents",
            headers={"X-CSRF-Token": csrf_b},
            data={"title": "Dokumen ke-11"},
            files={
                "file": (
                    "sop-11.txt",
                    io.BytesIO(b"SOP Uji Kuota Dokumen ke Sebelas."),
                    "text/plain",
                )
            },
        )
        assert upload_over_quota.status_code == 402
        assert upload_over_quota.json()["error"]["code"] == "QUOTA_EXCEEDED"

        chat_over_quota = await client_b.post(
            f"/api/v1/workspaces/{ws_b_id}/chat/sessions/{sess_b_id}/messages",
            headers={"X-CSRF-Token": csrf_b},
            json={"content": "Pertanyaan ke 101 yang harus ditolak kuota"},
        )
        assert chat_over_quota.status_code == 402
        assert chat_over_quota.json()["error"]["code"] == "QUOTA_EXCEEDED"

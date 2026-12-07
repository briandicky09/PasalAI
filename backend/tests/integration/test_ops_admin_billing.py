import hashlib
import uuid
from typing import Any

import pytest
from app.modules.auth.models import User
from app.modules.workspaces.rbac import PlatformRole
from sqlalchemy import update
from tests.integration.conftest import new_client, unique_email


@pytest.mark.asyncio
async def test_super_admin_billing_overview_role_guard_and_totals(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    session_factory = integration_env["session_factory"]
    settings = integration_env["settings"]
    settings.midtrans_server_key = "SB-Mid-server-OpsAdminTest"

    async with (
        new_client(app) as user_client,
        new_client(app) as operator_client,
        new_client(app) as super_client,
    ):
        reg_u = await user_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Tenant Biasa",
                "email": unique_email("opsbill-u"),
                "password": "Password123",
            },
        )
        assert reg_u.status_code == 201
        ws_u_id = reg_u.json()["personal_workspace"]["id"]
        csrf_u = reg_u.json()["csrf_token"]

        reg_op = await operator_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Operator Biasa",
                "email": unique_email("opsbill-op"),
                "password": "Password123",
            },
        )
        assert reg_op.status_code == 201
        op_id = uuid.UUID(reg_op.json()["user"]["id"])

        reg_sa = await super_client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Super Admin Billing",
                "email": unique_email("opsbill-sa"),
                "password": "Password123",
            },
        )
        assert reg_sa.status_code == 201
        sa_id = uuid.UUID(reg_sa.json()["user"]["id"])

        async with session_factory() as db:
            await db.execute(
                update(User)
                .where(User.id == op_id)
                .values(platform_role=PlatformRole.PLATFORM_OPERATOR.value)
            )
            await db.execute(
                update(User)
                .where(User.id == sa_id)
                .values(platform_role=PlatformRole.SUPER_ADMIN.value)
            )
            await db.commit()

        # Role boundary: USER and PLATFORM_OPERATOR get 403
        assert (await user_client.get("/api/v1/ops/billing-overview")).status_code == 403
        assert (await operator_client.get("/api/v1/ops/billing-overview")).status_code == 403

        # Create paid PRO subscription for user_client
        chk = await user_client.post(
            f"/api/v1/workspaces/{ws_u_id}/billing/checkout",
            headers={"X-CSRF-Token": csrf_u},
            json={
                "plan_code": "PRO",
                "billing_cycle": "MONTHLY",
                "provider": "midtrans",
                "idempotency_key": f"ops-idem-{uuid.uuid4().hex}",
            },
        )
        assert chk.status_code == 200
        ref = chk.json()["transaction"]["external_reference"]
        gross = f"{chk.json()['transaction']['amount_idr']}.00"
        sig = hashlib.sha512(f"{ref}200{gross}{settings.midtrans_server_key}".encode()).hexdigest()
        wh = await user_client.post(
            "/api/v1/billing/webhooks/midtrans",
            json={
                "order_id": ref,
                "status_code": "200",
                "gross_amount": gross,
                "transaction_status": "settlement",
                "payment_type": "gopay",
                "signature_key": sig,
            },
        )
        assert wh.status_code == 200

        sa_res = await super_client.get("/api/v1/ops/billing-overview")
        assert sa_res.status_code == 200
        data = sa_res.json()
        assert data["total_paid_revenue_idr"] == 299000
        assert data["total_paid_transactions"] == 1
        assert data["active_paid_subscriptions"] == 1
        assert data["migration_pending"] is False
        assert len(data["subscriptions"]) == 1
        assert data["subscriptions"][0]["plan_code"] == "PRO"
        assert len(data["recent_transactions"]) == 1
        assert data["recent_transactions"][0]["status"] == "PAID"

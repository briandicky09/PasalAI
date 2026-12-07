from typing import Any

from tests.integration.conftest import extract_token_from_url, new_client, unique_email


async def _register_user(
    client: Any,
    *,
    full_name: str,
    email: str,
    password: str = "KuatSekali123",
) -> dict[str, Any]:
    resp = await client.post(
        "/api/v1/auth/register",
        json={"full_name": full_name, "email": email, "password": password},
    )
    assert resp.status_code == 201, resp.text
    return dict(resp.json())


async def test_registration_auto_creates_personal_workspace_and_rejects_duplicate_email(
    integration_env: dict[str, Any],
) -> None:
    client = integration_env["client"]
    email = unique_email("andi")

    data = await _register_user(client, full_name="Andi Wijaya", email=email)
    assert data["user"]["email"] == email
    assert data["user"]["platform_role"] == "USER"
    assert data["personal_workspace"]["type"] == "PERSONAL"
    assert data["personal_workspace"]["role"] == "WORKSPACE_OWNER"
    assert data["csrf_token"]

    # Cookie sesi HttpOnly harus aktif untuk /auth/me
    me = await client.get("/api/v1/auth/me")
    assert me.status_code == 200
    me_body = me.json()
    assert len(me_body["workspaces"]) == 1
    assert me_body["workspaces"][0]["id"] == data["personal_workspace"]["id"]

    # Duplikat email ditolak
    dup = await client.post(
        "/api/v1/auth/register",
        json={"full_name": "Andi Dua", "email": email.upper(), "password": "KuatSekali123"},
    )
    assert dup.status_code == 409
    assert dup.json()["error"]["code"] == "EMAIL_ALREADY_EXISTS"


async def test_login_csrf_logout_sessions_and_password_reset_flow(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    email_provider = integration_env["email_provider"]
    email = unique_email("budi")

    async with new_client(app) as client:
        reg = await _register_user(client, full_name="Budi Santoso", email=email)
        csrf = reg["csrf_token"]

        # Mutasi tanpa CSRF ditolak
        no_csrf = await client.patch("/api/v1/auth/profile", json={"full_name": "Budi Baru"})
        assert no_csrf.status_code == 403
        assert no_csrf.json()["error"]["code"] == "CSRF_VALIDATION_FAILED"

        # Mutasi dengan CSRF berhasil
        ok_profile = await client.patch(
            "/api/v1/auth/profile",
            json={"full_name": "Budi Santoso SH"},
            headers={"X-CSRF-Token": csrf},
        )
        assert ok_profile.status_code == 200
        assert ok_profile.json()["user"]["full_name"] == "Budi Santoso SH"

        # Daftar sesi aktif
        sessions_resp = await client.get("/api/v1/auth/sessions")
        assert sessions_resp.status_code == 200
        assert len(sessions_resp.json()["items"]) == 1
        assert sessions_resp.json()["items"][0]["is_current"] is True

        # Logout mencabut sesi
        logout_resp = await client.post("/api/v1/auth/logout", headers={"X-CSRF-Token": csrf})
        assert logout_resp.status_code == 200
        after_logout = await client.get("/api/v1/auth/me")
        assert after_logout.status_code == 401

        # Login salah ditolak
        bad_login = await client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "SalahPassword1"},
        )
        assert bad_login.status_code == 401

        # Login benar berhasil
        good_login = await client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "KuatSekali123"},
        )
        assert good_login.status_code == 200

        # Forgot password (anti-enumeration untuk email tak terdaftar juga 202)
        unknown_forgot = await client.post(
            "/api/v1/auth/forgot-password",
            json={"email": "tidakada@example.com"},
        )
        assert unknown_forgot.status_code == 202

        forgot = await client.post("/api/v1/auth/forgot-password", json={"email": email})
        assert forgot.status_code == 202
        reset_records = [
            rec for rec in email_provider.outbox if "Pemulihan Kata Sandi" in rec.subject
        ]
        assert len(reset_records) == 1
        reset_token = extract_token_from_url(reset_records[0].action_url)

        reset_resp = await client.post(
            "/api/v1/auth/reset-password",
            json={"token": reset_token, "new_password": "PasswordBaru999"},
        )
        assert reset_resp.status_code == 200

        # Sesi lama dicabut setelah reset password
        revoked_me = await client.get("/api/v1/auth/me")
        assert revoked_me.status_code == 401

        # Login dengan kata sandi baru berhasil
        new_login = await client.post(
            "/api/v1/auth/login",
            json={"email": email, "password": "PasswordBaru999"},
        )
        assert new_login.status_code == 200


async def test_org_workspace_invitations_rbac_owner_protection_and_idor(
    integration_env: dict[str, Any],
) -> None:
    app = integration_env["app"]
    owner_email = unique_email("owner")
    admin_email = unique_email("admin")
    member_email = unique_email("member")
    outsider_email = unique_email("outsider")

    async with (
        new_client(app) as owner_client,
        new_client(app) as admin_client,
        new_client(app) as member_client,
        new_client(app) as outsider_client,
    ):
        owner_reg = await _register_user(owner_client, full_name="Owner Hukum", email=owner_email)
        owner_csrf = owner_reg["csrf_token"]
        personal_ws_id = owner_reg["personal_workspace"]["id"]
        owner_id = owner_reg["user"]["id"]

        admin_reg = await _register_user(admin_client, full_name="Admin Tim", email=admin_email)
        admin_csrf = admin_reg["csrf_token"]

        member_reg = await _register_user(member_client, full_name="Staf Legal", email=member_email)
        member_csrf = member_reg["csrf_token"]
        member_id = member_reg["user"]["id"]

        await _register_user(outsider_client, full_name="Pihak Luar", email=outsider_email)

        # Personal workspace tidak mengizinkan undangan atau penghapusan
        pers_invite = await owner_client.post(
            f"/api/v1/workspaces/{personal_ws_id}/invitations",
            json={"email": member_email, "role": "WORKSPACE_MEMBER"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert pers_invite.status_code == 400
        assert pers_invite.json()["error"]["code"] == "PERSONAL_WORKSPACE_NO_INVITES"

        pers_del = await owner_client.request(
            "DELETE",
            f"/api/v1/workspaces/{personal_ws_id}",
            json={"confirm_name": owner_reg["personal_workspace"]["name"]},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert pers_del.status_code == 400

        # Owner membuat Organization Workspace
        org_resp = await owner_client.post(
            "/api/v1/workspaces",
            json={"name": "Divisi Kepatuhan PT Nusantara", "description": "Regulasi internal"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert org_resp.status_code == 201
        org_ws = org_resp.json()
        org_id = org_ws["id"]
        assert org_ws["type"] == "ORGANIZATION"
        assert org_ws["my_role"] == "WORKSPACE_OWNER"

        # Outsider tidak bisa mengakses workspace organisasi (Anti-IDOR)
        outsider_get = await outsider_client.get(f"/api/v1/workspaces/{org_id}")
        assert outsider_get.status_code == 403

        # Owner mengundang Admin dan Member
        inv_admin = await owner_client.post(
            f"/api/v1/workspaces/{org_id}/invitations",
            json={"email": admin_email, "role": "WORKSPACE_ADMIN"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert inv_admin.status_code == 201
        admin_token = inv_admin.json()["dev_accept_token"]

        # Duplikat undangan PENDING ditolak
        dup_inv = await owner_client.post(
            f"/api/v1/workspaces/{org_id}/invitations",
            json={"email": admin_email, "role": "WORKSPACE_MEMBER"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert dup_inv.status_code == 409

        inv_member = await owner_client.post(
            f"/api/v1/workspaces/{org_id}/invitations",
            json={"email": member_email, "role": "WORKSPACE_MEMBER"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert inv_member.status_code == 201
        member_token = inv_member.json()["dev_accept_token"]

        # Akun lain tidak boleh menerima undangan milik admin_email
        wrong_accept = await member_client.post(
            "/api/v1/invitations/accept",
            json={"token": admin_token},
            headers={"X-CSRF-Token": member_csrf},
        )
        assert wrong_accept.status_code == 403

        # Admin & Member menerima undangan masing-masing
        ok_admin = await admin_client.post(
            "/api/v1/invitations/accept",
            json={"token": admin_token},
            headers={"X-CSRF-Token": admin_csrf},
        )
        assert ok_admin.status_code == 200
        assert ok_admin.json()["role"] == "WORKSPACE_ADMIN"

        ok_member = await member_client.post(
            "/api/v1/invitations/accept",
            json={"token": member_token},
            headers={"X-CSRF-Token": member_csrf},
        )
        assert ok_member.status_code == 200
        assert ok_member.json()["role"] == "WORKSPACE_MEMBER"

        # Uji penolakan undangan (REJECTED) oleh outsider
        inv_reject_resp = await owner_client.post(
            f"/api/v1/workspaces/{org_id}/invitations",
            json={"email": outsider_email, "role": "WORKSPACE_MEMBER"},
            headers={"X-CSRF-Token": owner_csrf},
        )
        assert inv_reject_resp.status_code == 201
        reject_token = inv_reject_resp.json()["dev_accept_token"]
        outsider_login = await outsider_client.get("/api/v1/auth/me")
        outsider_csrf = outsider_login.json()["csrf_token"]
        rej = await outsider_client.post(
            "/api/v1/invitations/reject",
            json={"token": reject_token},
            headers={"X-CSRF-Token": outsider_csrf},
        )
        assert rej.status_code == 200
        assert rej.json()["status"] == "REJECTED"

        # Admin TIDAK boleh menurunkan atau menghapus Owner
        demote_owner = await admin_client.patch(
            f"/api/v1/workspaces/{org_id}/members/{owner_id}",
            json={"role": "WORKSPACE_MEMBER"},
            headers={"X-CSRF-Token": admin_csrf},
        )
        assert demote_owner.status_code == 403

        remove_owner = await admin_client.delete(
            f"/api/v1/workspaces/{org_id}/members/{owner_id}",
            headers={"X-CSRF-Token": admin_csrf},
        )
        assert remove_owner.status_code == 403

        # Member TIDAK boleh melihat audit log, mengubah workspace, atau mengundang orang
        member_audit = await member_client.get(f"/api/v1/workspaces/{org_id}/audit-logs")
        assert member_audit.status_code == 403

        member_invite = await member_client.post(
            f"/api/v1/workspaces/{org_id}/invitations",
            json={"email": unique_email("x"), "role": "WORKSPACE_MEMBER"},
            headers={"X-CSRF-Token": member_csrf},
        )
        assert member_invite.status_code == 403

        # Admin bisa melihat audit logs dan mengelola role member
        admin_audit = await admin_client.get(f"/api/v1/workspaces/{org_id}/audit-logs")
        assert admin_audit.status_code == 200
        actions = {item["action"] for item in admin_audit.json()["items"]}
        assert "WORKSPACE_CREATED" in actions
        assert "INVITATION_ACCEPTED" in actions

        promote_member = await admin_client.patch(
            f"/api/v1/workspaces/{org_id}/members/{member_id}",
            json={"role": "WORKSPACE_ADMIN"},
            headers={"X-CSRF-Token": admin_csrf},
        )
        assert promote_member.status_code == 200
        assert promote_member.json()["role"] == "WORKSPACE_ADMIN"

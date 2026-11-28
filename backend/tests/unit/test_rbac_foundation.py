from app.modules.workspaces.rbac import (
    PlatformRole,
    WorkspaceRole,
    WorkspaceType,
    can_access_private_document_content,
    can_delete_document,
    can_invite_members,
    can_modify_member_role,
    can_remove_member,
    can_upload_document,
)


def test_all_workspace_roles_can_upload_pdf() -> None:
    assert can_upload_document(WorkspaceRole.WORKSPACE_OWNER) is True
    assert can_upload_document(WorkspaceRole.WORKSPACE_ADMIN) is True
    assert can_upload_document(WorkspaceRole.WORKSPACE_MEMBER) is True


def test_only_owner_and_admin_can_delete_documents() -> None:
    assert can_delete_document(WorkspaceRole.WORKSPACE_OWNER) is True
    assert can_delete_document(WorkspaceRole.WORKSPACE_ADMIN) is True
    assert can_delete_document(WorkspaceRole.WORKSPACE_MEMBER) is False


def test_personal_workspace_disallows_invitations() -> None:
    assert can_invite_members(WorkspaceRole.WORKSPACE_OWNER, WorkspaceType.PERSONAL) is False
    assert can_invite_members(WorkspaceRole.WORKSPACE_OWNER, WorkspaceType.ORGANIZATION) is True
    assert can_invite_members(WorkspaceRole.WORKSPACE_ADMIN, WorkspaceType.ORGANIZATION) is True
    assert can_invite_members(WorkspaceRole.WORKSPACE_MEMBER, WorkspaceType.ORGANIZATION) is False


def test_admin_cannot_demote_or_remove_owner() -> None:
    assert (
        can_modify_member_role(
            WorkspaceRole.WORKSPACE_ADMIN,
            WorkspaceRole.WORKSPACE_OWNER,
            WorkspaceRole.WORKSPACE_MEMBER,
        )
        is False
    )
    assert (
        can_modify_member_role(
            WorkspaceRole.WORKSPACE_ADMIN,
            WorkspaceRole.WORKSPACE_MEMBER,
            WorkspaceRole.WORKSPACE_OWNER,
        )
        is False
    )
    assert can_remove_member(WorkspaceRole.WORKSPACE_ADMIN, WorkspaceRole.WORKSPACE_OWNER) is False
    assert can_remove_member(WorkspaceRole.WORKSPACE_ADMIN, WorkspaceRole.WORKSPACE_MEMBER) is True


def test_platform_operator_has_no_automatic_private_content_access() -> None:
    assert can_access_private_document_content(PlatformRole.PLATFORM_OPERATOR, None) is False
    assert (
        can_access_private_document_content(
            PlatformRole.PLATFORM_OPERATOR,
            WorkspaceRole.WORKSPACE_MEMBER,
        )
        is True
    )

from enum import StrEnum


class PlatformRole(StrEnum):
    USER = "USER"
    PLATFORM_OPERATOR = "PLATFORM_OPERATOR"
    SUPER_ADMIN = "SUPER_ADMIN"


class WorkspaceRole(StrEnum):
    WORKSPACE_OWNER = "WORKSPACE_OWNER"
    WORKSPACE_ADMIN = "WORKSPACE_ADMIN"
    WORKSPACE_MEMBER = "WORKSPACE_MEMBER"


class WorkspaceType(StrEnum):
    PERSONAL = "PERSONAL"
    ORGANIZATION = "ORGANIZATION"
    DEMO = "DEMO"


def can_upload_document(role: WorkspaceRole) -> bool:
    """Sesuai Blueprint: OWNER, ADMIN, dan MEMBER semuanya dapat mengunggah dokumen PDF."""
    return role in {
        WorkspaceRole.WORKSPACE_OWNER,
        WorkspaceRole.WORKSPACE_ADMIN,
        WorkspaceRole.WORKSPACE_MEMBER,
    }


def can_delete_document(role: WorkspaceRole) -> bool:
    """Sesuai Blueprint: hanya OWNER dan ADMIN yang boleh menghapus dokumen."""
    return role in {WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.WORKSPACE_ADMIN}


def can_invite_members(role: WorkspaceRole, workspace_type: WorkspaceType) -> bool:
    """Undangan anggota hanya berlaku untuk ORGANIZATION workspace oleh OWNER/ADMIN."""
    if workspace_type != WorkspaceType.ORGANIZATION:
        return False
    return role in {WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.WORKSPACE_ADMIN}


def can_modify_member_role(
    actor_role: WorkspaceRole,
    target_current_role: WorkspaceRole,
    target_new_role: WorkspaceRole,
) -> bool:
    """ADMIN tidak boleh mengubah, menurunkan, atau mempromosikan ke WORKSPACE_OWNER."""
    if target_current_role == WorkspaceRole.WORKSPACE_OWNER:
        return False
    if target_new_role == WorkspaceRole.WORKSPACE_OWNER:
        return False
    return actor_role in {WorkspaceRole.WORKSPACE_OWNER, WorkspaceRole.WORKSPACE_ADMIN}


def can_remove_member(actor_role: WorkspaceRole, target_role: WorkspaceRole) -> bool:
    """OWNER tidak bisa dikeluarkan; ADMIN hanya boleh mengeluarkan MEMBER."""
    if target_role == WorkspaceRole.WORKSPACE_OWNER:
        return False
    if actor_role == WorkspaceRole.WORKSPACE_OWNER:
        return True
    if actor_role == WorkspaceRole.WORKSPACE_ADMIN:
        return target_role == WorkspaceRole.WORKSPACE_MEMBER
    return False


def can_access_private_document_content(
    platform_role: PlatformRole,
    workspace_membership_role: WorkspaceRole | None,
) -> bool:
    """PLATFORM_OPERATOR tidak otomatis memperoleh akses ke isi dokumen privat pelanggan."""
    _ = platform_role
    return workspace_membership_role is not None

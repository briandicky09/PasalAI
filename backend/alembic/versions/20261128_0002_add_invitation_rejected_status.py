"""Add REJECTED status to workspace_invitations status check constraint.

Revision ID: 20261128_0002
Revises: 20261128_0001
Create Date: 2026-11-28 18:30:00+07:00
"""

from collections.abc import Sequence

from alembic import op

revision: str = "20261128_0002"
down_revision: str | Sequence[str] | None = "20261128_0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def upgrade() -> None:
    op.drop_constraint(
        op.f("ck_workspace_invitations_invitation_status_valid"),
        "workspace_invitations",
        type_="check",
    )
    op.create_check_constraint(
        "invitation_status_valid",
        "workspace_invitations",
        "status IN ('PENDING', 'ACCEPTED', 'REJECTED', 'REVOKED', 'EXPIRED')",
    )


def downgrade() -> None:
    op.drop_constraint(
        op.f("ck_workspace_invitations_invitation_status_valid"),
        "workspace_invitations",
        type_="check",
    )
    op.create_check_constraint(
        "invitation_status_valid",
        "workspace_invitations",
        "status IN ('PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED')",
    )

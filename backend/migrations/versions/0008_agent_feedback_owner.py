"""Add owner scoping to agent feedback."""
from alembic import op
import sqlalchemy as sa


revision = "0008_agent_feedback_owner"
down_revision = "0007_knowledge_document_owner"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("agent_feedback", sa.Column("owner_user_id", sa.Uuid(), nullable=True))
    op.create_foreign_key(
        "fk_agent_feedback_owner_user_id",
        "agent_feedback",
        "user_accounts",
        ["owner_user_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index("ix_agent_feedback_owner_user_id", "agent_feedback", ["owner_user_id"])


def downgrade() -> None:
    op.drop_index("ix_agent_feedback_owner_user_id", table_name="agent_feedback")
    op.drop_constraint("fk_agent_feedback_owner_user_id", "agent_feedback", type_="foreignkey")
    op.drop_column("agent_feedback", "owner_user_id")

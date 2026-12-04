"""Persist educational 3D tour scripts per student."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0009_interactive_tours"
down_revision = "0008_agent_feedback_owner"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "interactive_tours",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("job_id", sa.String(length=80), nullable=False),
        sa.Column("title", sa.Text(), nullable=False),
        sa.Column("script", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("provider", sa.String(length=100), nullable=False, server_default="criza-interactive-tour"),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["owner_user_id"], ["user_accounts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("job_id", name="uq_interactive_tours_job_id"),
    )
    op.create_index("ix_interactive_tours_owner_user_id", "interactive_tours", ["owner_user_id"])


def downgrade() -> None:
    op.drop_index("ix_interactive_tours_owner_user_id", table_name="interactive_tours")
    op.drop_table("interactive_tours")

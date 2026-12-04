"""Create private user-owned media assets for multimodal workflows."""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0006_private_media_assets"
down_revision = "0005_clinical_session_timer"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "media_assets",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("asset_kind", sa.String(length=20), nullable=False),
        sa.Column("original_filename", sa.Text(), nullable=False),
        sa.Column("mime_type", sa.String(length=100), nullable=False),
        sa.Column("size_bytes", sa.BigInteger(), nullable=False),
        sa.Column("sha256", sa.String(length=64), nullable=False),
        sa.Column("storage_key", sa.Text(), nullable=False),
        sa.Column("storage_backend", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), server_default="uploaded", nullable=False),
        sa.Column("analysis", postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column("failure_reason", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("asset_kind IN ('image', 'document')", name="ck_media_assets_kind"),
        sa.CheckConstraint("status IN ('uploaded', 'queued', 'processing', 'completed', 'failed')", name="ck_media_assets_status"),
        sa.CheckConstraint("size_bytes > 0", name="ck_media_assets_size_positive"),
        sa.ForeignKeyConstraint(["owner_user_id"], ["user_accounts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_media_assets_owner_created", "media_assets", ["owner_user_id", "created_at"])
    op.create_index("ix_media_assets_owner_status", "media_assets", ["owner_user_id", "status"])


def downgrade() -> None:
    op.drop_index("ix_media_assets_owner_status", table_name="media_assets")
    op.drop_index("ix_media_assets_owner_created", table_name="media_assets")
    op.drop_table("media_assets")

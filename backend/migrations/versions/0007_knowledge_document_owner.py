"""Add owner scoping to knowledge documents."""
from alembic import op
import sqlalchemy as sa


revision = "0007_knowledge_document_owner"
down_revision = "0006_private_media_assets"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "knowledge_documents",
        sa.Column("owner_user_id", sa.Uuid(), nullable=True),
    )
    op.create_foreign_key(
        "fk_knowledge_documents_owner_user_id",
        "knowledge_documents",
        "user_accounts",
        ["owner_user_id"],
        ["id"],
        ondelete="CASCADE",
    )
    op.create_index(
        "ix_knowledge_documents_owner_user_id",
        "knowledge_documents",
        ["owner_user_id"],
    )


def downgrade() -> None:
    op.drop_index("ix_knowledge_documents_owner_user_id", table_name="knowledge_documents")
    op.drop_constraint("fk_knowledge_documents_owner_user_id", "knowledge_documents", type_="foreignkey")
    op.drop_column("knowledge_documents", "owner_user_id")

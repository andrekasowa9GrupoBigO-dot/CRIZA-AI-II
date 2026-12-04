"""Conversation ownership is provisioned by the Supabase Auth SQL migration.

Revision retained to preserve the existing Alembic dependency chain.
"""
from alembic import op

revision = "0003_conversation_owner_scope"
down_revision = "0002_auth_accounts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # database/migrations/006_supabase_auth_rls.sql creates the owner-scoped
    # unique constraint and transaction-context RLS policies.
    pass


def downgrade() -> None:
    # Security constraints are not automatically removed by downgrade.
    pass

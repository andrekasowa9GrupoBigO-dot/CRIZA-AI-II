"""Superseded by native Supabase Auth.

The live schema is provisioned by database/migrations/006_supabase_auth_rls.sql.
No local password hashes or bearer-session table are created by Alembic.
"""
from alembic import op

revision = "0002_auth_accounts"
down_revision = "0001_baseline"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Supabase Auth owns credentials and sessions; SQL migration 006 owns
    # the CRIZA profile mirror linked to auth.users.
    pass


def downgrade() -> None:
    # Never remove identity/profile data from the baseline schema.
    pass

"""Scope conversation session identifiers to authenticated owners.

Existing rows with user_id NULL are retained as legacy, inaccessible records.
"""
from alembic import op

revision = "0003_conversation_owner_scope"
down_revision = "0002_auth_accounts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_constraint(
        "conversation_sessions_external_session_id_key",
        "conversation_sessions",
        type_="unique",
    )
    op.create_unique_constraint(
        "uq_conversation_sessions_user_external",
        "conversation_sessions",
        ["user_id", "external_session_id"],
    )


def downgrade() -> None:
    op.drop_constraint(
        "uq_conversation_sessions_user_external",
        "conversation_sessions",
        type_="unique",
    )
    # This may fail if multiple owners now share the same external session ID.
    op.create_unique_constraint(
        "conversation_sessions_external_session_id_key",
        "conversation_sessions",
        ["external_session_id"],
    )

"""Persist challenge timer state for clinical sessions."""
from alembic import op
import sqlalchemy as sa

revision = "0005_clinical_session_timer"
down_revision = "0004_clinical_domain_foundation"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("clinical_student_sessions", sa.Column("timer_total_seconds", sa.Integer(), server_default="0", nullable=False))
    op.add_column("clinical_student_sessions", sa.Column("timer_remaining_seconds", sa.Integer(), server_default="0", nullable=False))
    op.add_column("clinical_student_sessions", sa.Column("timer_paused", sa.Boolean(), server_default=sa.text("false"), nullable=False))
    op.create_check_constraint(
        "ck_clinical_student_sessions_timer_nonnegative",
        "clinical_student_sessions",
        "timer_total_seconds >= 0 AND timer_remaining_seconds >= 0",
    )


def downgrade() -> None:
    op.drop_constraint("ck_clinical_student_sessions_timer_nonnegative", "clinical_student_sessions", type_="check")
    op.drop_column("clinical_student_sessions", "timer_paused")
    op.drop_column("clinical_student_sessions", "timer_remaining_seconds")
    op.drop_column("clinical_student_sessions", "timer_total_seconds")

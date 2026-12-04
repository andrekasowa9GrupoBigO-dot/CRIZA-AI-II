"""Create isolated, versioned clinical domain tables for C1.1.

The legacy SQL-managed clinical_cases tables are intentionally untouched.
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "0004_clinical_domain_foundation"
down_revision = "0003_conversation_owner_scope"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "clinical_case_catalog",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("legacy_case_id", sa.String(80), nullable=False),
        sa.Column("code", sa.String(40), nullable=False),
        sa.Column("title", sa.String(300), nullable=False),
        sa.Column("specialty", sa.String(120), nullable=False),
        sa.Column("difficulty", sa.String(40), nullable=False),
        sa.Column("publication_status", sa.String(20), server_default="published", nullable=False),
        sa.Column("current_version_id", sa.Uuid(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("legacy_case_id", name="uq_clinical_case_catalog_legacy_case_id"),
        sa.UniqueConstraint("code", name="uq_clinical_case_catalog_code"),
    )
    op.create_index("ix_clinical_case_catalog_specialty_status", "clinical_case_catalog", ["specialty", "publication_status"])

    op.create_table(
        "clinical_case_versions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("case_id", sa.Uuid(), nullable=False),
        sa.Column("version_number", sa.Integer(), nullable=False),
        sa.Column("content_sha256", sa.String(64), nullable=False),
        sa.Column("content", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("weights", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("version_number >= 1", name="ck_clinical_case_versions_version_positive"),
        sa.CheckConstraint("char_length(content_sha256) = 64", name="ck_clinical_case_versions_hash_length"),
        sa.ForeignKeyConstraint(["case_id"], ["clinical_case_catalog.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("case_id", "version_number", name="uq_clinical_case_versions_case_version"),
        sa.UniqueConstraint("case_id", "content_sha256", name="uq_clinical_case_versions_case_hash"),
    )
    op.create_index("ix_clinical_case_versions_case_created", "clinical_case_versions", ["case_id", "created_at"])
    op.create_foreign_key(
        "fk_clinical_case_catalog_current_version",
        "clinical_case_catalog", "clinical_case_versions",
        ["current_version_id"], ["id"], ondelete="SET NULL",
    )

    op.execute("""
    CREATE FUNCTION prevent_clinical_case_version_mutation()
    RETURNS trigger AS $func$
    BEGIN
        RAISE EXCEPTION 'Clinical case versions are immutable; create a new version instead.'
            USING ERRCODE = '55000';
    END;
    $func$ LANGUAGE plpgsql;
    """)
    op.execute("""
    CREATE TRIGGER trg_clinical_case_versions_immutable
    BEFORE UPDATE OR DELETE ON clinical_case_versions
    FOR EACH ROW EXECUTE FUNCTION prevent_clinical_case_version_mutation();
    """)

    op.create_table(
        "clinical_student_sessions",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("case_version_id", sa.Uuid(), nullable=False),
        sa.Column("mode", sa.String(20), server_default="simulation", nullable=False),
        sa.Column("status", sa.String(20), server_default="active", nullable=False),
        sa.Column("current_stage", sa.Integer(), server_default="0", nullable=False),
        sa.Column("unlocked_stage", sa.Integer(), server_default="0", nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("mode IN ('study', 'simulation', 'challenge')", name="ck_clinical_student_sessions_mode"),
        sa.CheckConstraint("status IN ('active', 'completed', 'abandoned')", name="ck_clinical_student_sessions_status"),
        sa.CheckConstraint("current_stage >= 0 AND current_stage <= 8", name="ck_clinical_student_sessions_stage"),
        sa.CheckConstraint("unlocked_stage >= 0 AND unlocked_stage <= 8", name="ck_clinical_student_sessions_unlocked_stage"),
        sa.ForeignKeyConstraint(["owner_user_id"], ["user_accounts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["case_version_id"], ["clinical_case_versions.id"], ondelete="RESTRICT"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_clinical_student_sessions_owner_created", "clinical_student_sessions", ["owner_user_id", "created_at"])
    op.create_index("ix_clinical_student_sessions_case_version", "clinical_student_sessions", ["case_version_id"])

    op.create_table(
        "clinical_student_responses",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("stage_key", sa.String(80), nullable=False),
        sa.Column("response", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["session_id"], ["clinical_student_sessions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("session_id", "stage_key", name="uq_clinical_student_responses_session_stage"),
    )
    op.create_index("ix_clinical_student_responses_session", "clinical_student_responses", ["session_id"])

    op.create_table(
        "clinical_student_exam_orders",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("exam_legacy_id", sa.String(100), nullable=False),
        sa.Column("exam_snapshot", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("ordered_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["session_id"], ["clinical_student_sessions.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("session_id", "exam_legacy_id", name="uq_clinical_exam_orders_session_exam"),
    )
    op.create_index("ix_clinical_student_exam_orders_session", "clinical_student_exam_orders", ["session_id"])

    op.create_table(
        "clinical_student_assessments",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("session_id", sa.Uuid(), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("score", sa.Integer(), nullable=False),
        sa.Column("pillar_scores", postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column("evidence", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'{}'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.CheckConstraint("score >= 0 AND score <= 100", name="ck_clinical_student_assessments_score"),
        sa.ForeignKeyConstraint(["session_id"], ["clinical_student_sessions.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["owner_user_id"], ["user_accounts.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("session_id", name="uq_clinical_student_assessments_session"),
    )
    op.create_index("ix_clinical_student_assessments_owner_created", "clinical_student_assessments", ["owner_user_id", "created_at"])

    op.create_table(
        "clinical_student_feedback",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("assessment_id", sa.Uuid(), nullable=False),
        sa.Column("narrative", sa.Text(), nullable=False),
        sa.Column("recommendations", postgresql.JSONB(astext_type=sa.Text()), server_default=sa.text("'[]'::jsonb"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["assessment_id"], ["clinical_student_assessments.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("assessment_id", name="uq_clinical_student_feedback_assessment"),
    )

    op.create_table(
        "clinical_student_bookmarks",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("owner_user_id", sa.Uuid(), nullable=False),
        sa.Column("case_id", sa.Uuid(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
        sa.ForeignKeyConstraint(["owner_user_id"], ["user_accounts.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["case_id"], ["clinical_case_catalog.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("owner_user_id", "case_id", name="uq_clinical_student_bookmarks_owner_case"),
    )
    op.create_index("ix_clinical_student_bookmarks_owner", "clinical_student_bookmarks", ["owner_user_id"])


def downgrade() -> None:
    op.execute("DROP TRIGGER IF EXISTS trg_clinical_case_versions_immutable ON clinical_case_versions")
    op.execute("DROP FUNCTION IF EXISTS prevent_clinical_case_version_mutation()")
    op.drop_index("ix_clinical_student_bookmarks_owner", table_name="clinical_student_bookmarks")
    op.drop_table("clinical_student_bookmarks")
    op.drop_table("clinical_student_feedback")
    op.drop_index("ix_clinical_student_assessments_owner_created", table_name="clinical_student_assessments")
    op.drop_table("clinical_student_assessments")
    op.drop_index("ix_clinical_student_exam_orders_session", table_name="clinical_student_exam_orders")
    op.drop_table("clinical_student_exam_orders")
    op.drop_index("ix_clinical_student_responses_session", table_name="clinical_student_responses")
    op.drop_table("clinical_student_responses")
    op.drop_index("ix_clinical_student_sessions_case_version", table_name="clinical_student_sessions")
    op.drop_index("ix_clinical_student_sessions_owner_created", table_name="clinical_student_sessions")
    op.drop_table("clinical_student_sessions")
    op.drop_constraint("fk_clinical_case_catalog_current_version", "clinical_case_catalog", type_="foreignkey")
    op.drop_index("ix_clinical_case_versions_case_created", table_name="clinical_case_versions")
    op.drop_table("clinical_case_versions")
    op.drop_index("ix_clinical_case_catalog_specialty_status", table_name="clinical_case_catalog")
    op.drop_table("clinical_case_catalog")

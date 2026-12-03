"""Baseline marker for the pre-existing SQL schema."""
revision = "0001_baseline"
down_revision = None
branch_labels = None
depends_on = None

def upgrade() -> None:
    # SQL migrations 001-004 own the initial schema; this is a stamp-only baseline.
    pass

def downgrade() -> None:
    # Never drop pre-existing application tables from the baseline.
    pass

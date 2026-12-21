"""Automatic strategy experiments (owner request, 2026-12-21).

- strategy_configs: trade-plan parameters (stop_atr_multiplier 1.5, stop_atr_timeframe 1h,
  min_volume_ratio NULL = the original rules), role LIVE/CANDIDATE, parent_version, and a
  CHECK that a CANDIDATE can never be active
- strategy_proposals.experiment_spec
- strategy_experiments
- the open "reduce cost per unit of risk" proposal becomes a runnable, auto-approved
  experiment (stop = 2.5 x ATR(4h), same R:R)

Revision ID: 0009
Revises: 0008
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op
from sqlalchemy.dialects import postgresql

revision: str = '0009'
down_revision: Union[str, None] = '0008'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COST_PER_R_TITLE = "Experiment: reduce cost per unit of risk"
COST_PER_R_SPEC = '{"overrides": {"stop_atr_multiplier": 2.5, "stop_atr_timeframe": "4h"}}'


def upgrade() -> None:
    op.add_column('strategy_configs', sa.Column('stop_atr_multiplier', sa.Float(), nullable=False,
                                                server_default='1.5'))
    op.add_column('strategy_configs', sa.Column('stop_atr_timeframe', sa.String(length=4),
                                                nullable=False, server_default='1h'))
    op.add_column('strategy_configs', sa.Column('min_volume_ratio', sa.Float(), nullable=True))
    op.add_column('strategy_configs', sa.Column('role', sa.String(length=12), nullable=False,
                                                server_default='LIVE'))
    op.add_column('strategy_configs', sa.Column('parent_version', sa.Integer(), nullable=True))
    op.create_check_constraint('ck_candidate_never_active', 'strategy_configs',
                               "NOT (role = 'CANDIDATE' AND is_active)")

    op.add_column('strategy_proposals', sa.Column(
        'experiment_spec', postgresql.JSONB(astext_type=sa.Text()), nullable=True))

    op.create_table(
        'strategy_experiments',
        sa.Column('id', sa.Integer(), autoincrement=True, nullable=False),
        sa.Column('proposal_id', sa.Integer(), nullable=True),
        sa.Column('spec', postgresql.JSONB(astext_type=sa.Text()), nullable=False),
        sa.Column('spec_hash', sa.String(length=64), nullable=False),
        sa.Column('baseline_version', sa.Integer(), nullable=False),
        sa.Column('candidate_version', sa.Integer(), nullable=True),
        sa.Column('status', sa.String(length=20), nullable=False),
        sa.Column('verdict', sa.String(length=20), nullable=True),
        sa.Column('reasons', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('dev_start', sa.DateTime(timezone=True), nullable=True),
        sa.Column('holdout_start', sa.DateTime(timezone=True), nullable=True),
        sa.Column('data_end', sa.DateTime(timezone=True), nullable=True),
        sa.Column('dev_results', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('holdout_results', postgresql.JSONB(astext_type=sa.Text()), nullable=True),
        sa.Column('experiments_tried', sa.Integer(), nullable=True),
        sa.Column('rewrite_proposal_id', sa.Integer(), nullable=True),
        sa.Column('error_message', sa.Text(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'),
                  nullable=False),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['proposal_id'], ['strategy_proposals.id']),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index('ix_strategy_experiments_proposal_id', 'strategy_experiments', ['proposal_id'])
    op.create_index('ix_strategy_experiments_status', 'strategy_experiments', ['status'])

    op.execute(sa.text(
        "UPDATE strategy_proposals SET experiment_spec = CAST(:spec AS jsonb), "
        "status = 'AUTO_APPROVED', reviewed_by = 'auto:experiment-policy', reviewed_at = now(), "
        "review_note = 'Backtest experiment only; adopting a strategy needs the owner.' "
        "WHERE title = :title AND status = 'PENDING'"
    ).bindparams(spec=COST_PER_R_SPEC, title=COST_PER_R_TITLE))


def downgrade() -> None:
    op.execute("UPDATE strategy_proposals SET status = 'PENDING', reviewed_by = NULL, "
               "reviewed_at = NULL, review_note = NULL "
               "WHERE status IN ('AUTO_APPROVED', 'VALIDATED', 'DISCARDED', 'INCONCLUSIVE')")
    op.drop_index('ix_strategy_experiments_status', table_name='strategy_experiments')
    op.drop_index('ix_strategy_experiments_proposal_id', table_name='strategy_experiments')
    op.drop_table('strategy_experiments')
    op.drop_column('strategy_proposals', 'experiment_spec')
    # Candidate versions only exist for experiments; their backtests stay in history.
    op.execute("DELETE FROM strategy_configs WHERE role = 'CANDIDATE'")
    op.drop_constraint('ck_candidate_never_active', 'strategy_configs', type_='check')
    for col in ('parent_version', 'role', 'min_volume_ratio', 'stop_atr_timeframe',
                'stop_atr_multiplier'):
        op.drop_column('strategy_configs', col)

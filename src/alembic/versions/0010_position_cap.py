"""Strategy version with a 25% notional cap per trade (owner decision, 2026-12-21).

Adds strategy_configs.max_position_pct (NULL = no cap) and a new owner version that copies
the active owner version and changes only max_position_pct = 25. Risk per trade stays
0.5% of equity; when the stop is tight the position is capped at 25% of equity, so the
risk of that trade is below 0.5%. A new versioned row, not an edit: earlier signals,
trades and backtests stay attributed to the uncapped version. Paper trading only.

Revision ID: 0010
Revises: 0009
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0010'
down_revision: Union[str, None] = '0009'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COPIED = ("paper_equity, risk_per_trade_pct, max_concurrent_positions, min_reward_risk_ratio, "
          "maker_fee_pct, taker_fee_pct, slippage_pct, reject_below, watchlist_below, "
          "strong_above, weight_trend, weight_pullback, weight_momentum, weight_volume, weight_rr, "
          "allow_short, stop_atr_multiplier, stop_atr_timeframe, min_volume_ratio")
NAME = "Trend Following + Pullback (25% position cap)"


def upgrade() -> None:
    op.add_column("strategy_configs", sa.Column("max_position_pct", sa.Float(), nullable=True))
    # No-op on an empty database (no active owner version yet).
    op.execute(f"""
        INSERT INTO strategy_configs (version, name, description, role, parent_version,
                                      is_active, max_position_pct, {COPIED})
        SELECT (SELECT max(version) FROM strategy_configs) + 1, '{NAME}',
               'Parameters of v' || version || ' unchanged; notional per trade capped at 25% '
               'of equity (owner decision 2026-12-21).',
               'LIVE', version, true, 25, {COPIED}
        FROM strategy_configs WHERE is_active AND role = 'LIVE'
        ORDER BY version DESC LIMIT 1
    """)
    op.execute(f"""
        UPDATE strategy_configs SET is_active = false
        WHERE name <> '{NAME}' AND EXISTS (SELECT 1 FROM strategy_configs WHERE name = '{NAME}')
    """)


def downgrade() -> None:
    op.execute(f"""
        UPDATE strategy_configs SET is_active = true
        WHERE version = (SELECT parent_version FROM strategy_configs WHERE name = '{NAME}')
    """)
    op.execute(f"""
        DELETE FROM strategy_configs c WHERE c.name = '{NAME}'
          AND NOT EXISTS (SELECT 1 FROM signals WHERE strategy_version = c.version)
          AND NOT EXISTS (SELECT 1 FROM paper_trades WHERE strategy_version = c.version)
          AND NOT EXISTS (SELECT 1 FROM backtest_runs WHERE strategy_version = c.version)
    """)
    op.execute(f"UPDATE strategy_configs SET is_active = false WHERE name = '{NAME}'")
    op.drop_column("strategy_configs", "max_position_pct")

"""RS-1: SMA50 trend + bear-regime failed-rally SHORT book (owner decision 2026-12-22).

Adds strategy_configs.short_module, regime_sma_length, short_target_r, short_max_days and a
new owner version copying the active SMA_TREND version with allow_short = true and the RS-1
short book (BTC regime SMA100, target 2R, max 15 days). It is activated (owner decision) and
the others are deactivated. Paper trading only: shorts are simulated 1x USD-M perp positions.

Revision ID: 0013
Revises: 0012
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0013'
down_revision: Union[str, None] = '0012'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NAME = "SMA50 Trend + RS-1 bear-regime short"
COPIED = ("paper_equity, risk_per_trade_pct, max_concurrent_positions, min_reward_risk_ratio, "
          "maker_fee_pct, taker_fee_pct, slippage_pct, reject_below, watchlist_below, strong_above, "
          "weight_trend, weight_pullback, weight_momentum, weight_volume, weight_rr, "
          "stop_atr_multiplier, stop_atr_timeframe, max_position_pct, strategy_type, sma_length, "
          "vol_target_pct")


def upgrade() -> None:
    op.add_column("strategy_configs", sa.Column("short_module", sa.String(30), nullable=True))
    op.add_column("strategy_configs", sa.Column("regime_sma_length", sa.Integer(), nullable=True))
    op.add_column("strategy_configs", sa.Column("short_target_r", sa.Float(), nullable=True))
    op.add_column("strategy_configs", sa.Column("short_max_days", sa.Integer(), nullable=True))
    # Only when the active owner version is the SMA trend (no-op on an empty database).
    op.execute(f"""
        INSERT INTO strategy_configs (version, name, description, role, parent_version, is_active,
                                      allow_short, short_module, regime_sma_length, short_target_r,
                                      short_max_days, {COPIED})
        SELECT (SELECT max(version) FROM strategy_configs) + 1, '{NAME}',
               'Long book of v' || version || ' unchanged. Adds research2 spec RS-1: when BTC closes '
               'at/below its SMA100, short a coin (1x USD-M perp) after a failed rally at its falling '
               'SMA50; stop = 5-day high, target 2R, cover after 15 days or when BTC closes above '
               'SMA100. Size min(25%, 10% / 30-day vol). Owner decision 2026-12-22: paper trial.',
               'LIVE', version, true, true, 'FAILED_RALLY', 100, 2.0, 15, {COPIED}
        FROM strategy_configs WHERE is_active AND role = 'LIVE' AND strategy_type = 'SMA_TREND'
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
    """)
    op.execute(f"UPDATE strategy_configs SET is_active = false WHERE name = '{NAME}'")
    op.drop_column("strategy_configs", "short_max_days")
    op.drop_column("strategy_configs", "short_target_r")
    op.drop_column("strategy_configs", "regime_sma_length")
    op.drop_column("strategy_configs", "short_module")

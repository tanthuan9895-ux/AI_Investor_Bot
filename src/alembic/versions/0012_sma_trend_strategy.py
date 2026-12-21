"""SMA50 trend strategy version (owner decision 2026-12-21: paper-trade research spec F1b-01).

- strategy_configs: strategy_type (PULLBACK | SMA_TREND), sma_length, vol_target_pct.
- signals / paper_trades / trade_outcomes: stop_loss and take_profit become nullable
  (SMA_TREND has no stop/target; it exits on a daily close at/below the SMA).
- A new owner version: daily SMA50, long-only spot, size min(25%, 10% / 30d vol) of equity,
  max 4 positions, paper equity copied from the active version. It is activated and the
  others are deactivated (owner decision). Earlier signals/trades stay on their versions.

Revision ID: 0012
Revises: 0011
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0012'
down_revision: Union[str, None] = '0011'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NAME = "SMA50 Trend (daily, long-only spot)"
LEVEL_TABLES = ("signals", "paper_trades", "trade_outcomes")
COPIED = ("paper_equity, risk_per_trade_pct, min_reward_risk_ratio, maker_fee_pct, taker_fee_pct, "
          "slippage_pct, reject_below, watchlist_below, strong_above, weight_trend, weight_pullback, "
          "weight_momentum, weight_volume, weight_rr, stop_atr_multiplier, stop_atr_timeframe")


def upgrade() -> None:
    op.add_column("strategy_configs", sa.Column("strategy_type", sa.String(20), nullable=False,
                                                server_default="PULLBACK"))
    op.add_column("strategy_configs", sa.Column("sma_length", sa.Integer(), nullable=True))
    op.add_column("strategy_configs", sa.Column("vol_target_pct", sa.Float(), nullable=True))
    for t in LEVEL_TABLES:
        op.alter_column(t, "stop_loss", existing_type=sa.Float(), nullable=True)
        op.alter_column(t, "take_profit", existing_type=sa.Float(), nullable=True)
    # No-op on an empty database (no active owner version yet).
    op.execute(f"""
        INSERT INTO strategy_configs (version, name, description, role, parent_version, is_active,
                                      strategy_type, sma_length, vol_target_pct, max_position_pct,
                                      max_concurrent_positions, allow_short, {COPIED})
        SELECT (SELECT max(version) FROM strategy_configs) + 1, '{NAME}',
               'Research spec F1b-01 (2026-12-21): daily close > SMA50 -> buy at market; daily '
               'close <= SMA50 -> sell all. No stop/target. Size min(25%, 10% / annualised 30-day '
               'volatility) of equity. Long-only spot, BTC/ETH/SOL/BNB. Not implemented: the '
               'trim back to 25% after a rally. Owner decision: paper trial.',
               'LIVE', version, true, 'SMA_TREND', 50, 10, 25, 4, false, {COPIED}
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
    """)
    op.execute(f"UPDATE strategy_configs SET is_active = false WHERE name = '{NAME}'")
    # Rows without levels (SMA_TREND) cannot satisfy NOT NULL; their tables keep nullable levels.
    for t in LEVEL_TABLES:
        op.execute(f"""
            DO $$ BEGIN
              IF NOT EXISTS (SELECT 1 FROM {t} WHERE stop_loss IS NULL OR take_profit IS NULL) THEN
                ALTER TABLE {t} ALTER COLUMN stop_loss SET NOT NULL;
                ALTER TABLE {t} ALTER COLUMN take_profit SET NOT NULL;
              END IF;
            END $$;
        """)
    op.drop_column("strategy_configs", "vol_target_pct")
    op.drop_column("strategy_configs", "sma_length")
    op.drop_column("strategy_configs", "strategy_type")

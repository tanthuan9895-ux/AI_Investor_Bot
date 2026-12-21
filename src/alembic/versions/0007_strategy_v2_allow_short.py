"""Strategy config v2: v1 with SHORT paper trades enabled (owner request, 2026-12-21).

A new versioned row, not an edit of v1: v1's signals, backtests and analytics stay
attributed to a long-only config. v2 copies every v1 parameter and changes only
allow_short. Paper trading only. SHORT on Spot really needs margin borrowing, and the
cost model does not charge borrow interest, so SHORT results are slightly optimistic.

Revision ID: 0007
Revises: 0006
"""
from typing import Sequence, Union

from alembic import op

revision: str = '0007'
down_revision: Union[str, None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

COPIED = ("paper_equity, risk_per_trade_pct, max_concurrent_positions, min_reward_risk_ratio, "
          "maker_fee_pct, taker_fee_pct, slippage_pct, reject_below, watchlist_below, "
          "strong_above, weight_trend, weight_pullback, weight_momentum, weight_volume, weight_rr")


def upgrade() -> None:
    # No-op on an empty database: the app seeds v1 itself on first start.
    op.execute(f"""
        INSERT INTO strategy_configs (version, name, description, allow_short, is_active, {COPIED})
        SELECT 2, 'Trend Following + Pullback v2 (LONG+SHORT)',
               'v1 parameters unchanged; allow_short enabled for paper trading. SHORT costs '
               'exclude margin borrow interest (not modelled).',
               true, true, {COPIED}
        FROM strategy_configs WHERE version = 1
          AND NOT EXISTS (SELECT 1 FROM strategy_configs WHERE version = 2)
    """)
    op.execute("""
        UPDATE strategy_configs SET is_active = false
        WHERE version <> 2 AND EXISTS (SELECT 1 FROM strategy_configs WHERE version = 2)
    """)


def downgrade() -> None:
    op.execute("UPDATE strategy_configs SET is_active = true WHERE version = 1")
    op.execute("""
        DELETE FROM strategy_configs WHERE version = 2
          AND name = 'Trend Following + Pullback v2 (LONG+SHORT)'
          AND NOT EXISTS (SELECT 1 FROM signals WHERE strategy_version = 2)
          AND NOT EXISTS (SELECT 1 FROM paper_trades WHERE strategy_version = 2)
    """)
    op.execute("UPDATE strategy_configs SET is_active = false WHERE version = 2")

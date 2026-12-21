"""Closed-candle discipline, signal lifecycle statuses, Spot direction policy,
one paper trade per signal.

- ohlcv_candles.is_closed (+ backfill from close_time)
- data_freshness.latest_closed_open_time (+ backfill), candle_count recomputed
- indicators: all rows deleted. They are derived data and were computed with a
  non-warmed-up method that also included the forming candle. They are
  recomputed by the indicator engine on the next collection cycle / startup.
- strategy_configs.allow_short (default false — Spot is long-only)
- signals.approval_status: NOT_ACTIONABLE / EXPIRED backfilled
- paper_trades: unique(signal_uid)

Revision ID: 0002
Revises: 0001
"""

import sqlalchemy as sa
from alembic import op

revision = "0002"
down_revision = "0001"
branch_labels = None
depends_on = None


def upgrade() -> None:
    conn = op.get_bind()

    # ── Candles ──────────────────────────────────────────
    op.add_column(
        "ohlcv_candles",
        sa.Column("is_closed", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.create_index("ix_ohlcv_candles_is_closed", "ohlcv_candles", ["is_closed"])
    op.execute("UPDATE ohlcv_candles SET is_closed = (close_time < now())")

    # ── Freshness ────────────────────────────────────────
    op.add_column(
        "data_freshness",
        sa.Column("latest_closed_open_time", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(
        """
        UPDATE data_freshness f SET
            latest_closed_open_time = sub.latest_closed,
            candle_count = sub.cnt
        FROM (
            SELECT symbol, timeframe,
                   max(open_time) FILTER (WHERE is_closed) AS latest_closed,
                   count(*) AS cnt
            FROM ohlcv_candles GROUP BY symbol, timeframe
        ) sub
        WHERE f.symbol = sub.symbol AND f.timeframe = sub.timeframe
        """
    )

    # ── Indicators (derived; recomputed with warm-up + closed candles only) ──
    op.execute("DELETE FROM indicators")

    # ── Strategy config ──────────────────────────────────
    op.add_column(
        "strategy_configs",
        sa.Column("allow_short", sa.Boolean(), nullable=False, server_default=sa.false()),
    )

    # ── Signal lifecycle ─────────────────────────────────
    op.execute(
        """
        UPDATE signals SET approval_status = 'NOT_ACTIONABLE',
               rejection_reason = COALESCE(rejection_reason, 'Score class ' || status || ' is not approvable')
        WHERE approval_status = 'PENDING'
          AND status NOT IN ('TRADE_PROPOSAL', 'STRONG_PROPOSAL')
        """
    )
    op.execute(
        """
        UPDATE signals SET approval_status = 'NOT_ACTIONABLE',
               rejection_reason = COALESCE(rejection_reason, 'SHORT is not executable on Spot (allow_short=false)')
        WHERE approval_status = 'PENDING' AND direction = 'SHORT'
        """
    )
    op.execute(
        """
        UPDATE signals SET approval_status = 'EXPIRED'
        WHERE approval_status = 'PENDING' AND expires_at IS NOT NULL AND expires_at < now()
        """
    )
    op.execute(
        """
        UPDATE signals SET approval_status = 'EXPIRED'
        WHERE approval_status = 'REJECTED' AND rejection_reason = 'Signal expired before approval'
        """
    )

    # ── One paper trade per signal ───────────────────────
    dupes = conn.execute(
        sa.text(
            "SELECT signal_uid, count(*) FROM paper_trades GROUP BY signal_uid HAVING count(*) > 1"
        )
    ).fetchall()
    if dupes:
        raise RuntimeError(
            "Cannot add unique(paper_trades.signal_uid): duplicate paper trades exist for "
            f"signals {[d[0] for d in dupes]}. Resolve them manually, then re-run the migration."
        )
    op.create_unique_constraint("uq_paper_trade_signal_uid", "paper_trades", ["signal_uid"])


def downgrade() -> None:
    op.drop_constraint("uq_paper_trade_signal_uid", "paper_trades", type_="unique")
    op.execute(
        "UPDATE signals SET approval_status = 'REJECTED', "
        "rejection_reason = 'Signal expired before approval' WHERE approval_status = 'EXPIRED'"
    )
    op.execute("UPDATE signals SET approval_status = 'PENDING' WHERE approval_status = 'NOT_ACTIONABLE'")
    op.drop_column("strategy_configs", "allow_short")
    op.drop_column("data_freshness", "latest_closed_open_time")
    op.drop_index("ix_ohlcv_candles_is_closed", table_name="ohlcv_candles")
    op.drop_column("ohlcv_candles", "is_closed")

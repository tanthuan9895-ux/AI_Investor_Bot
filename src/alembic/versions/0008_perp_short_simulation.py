"""SHORT simulated as USD-M perpetual: markets, perp fees, funding rates.

- fee_schedules.market / market_snapshots.market (SPOT default; USDM_PERP added)
- fee_schedules: Binance USD-M futures Regular (VIP 0) 0.02% maker / 0.05% taker, 10% BNB
  discount, UNCONFIRMED (third-party sources, owner must verify)
- funding_rates: public funding history (/fapi/v1/fundingRate)
- paper_trades: market, funding_pnl, funding_events, entry/exit basis; paper_orders: market

Paper trading only: all futures data comes from public endpoints, nothing is traded.

Revision ID: 0008
Revises: 0007
"""
from datetime import datetime, timezone
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0008'
down_revision: Union[str, None] = '0007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SYMBOLS = ("BTCUSDT", "ETHUSDT", "SOLUSDT", "BNBUSDT")
PERP_FEE_SOURCE = (
    "Binance USD-M futures Regular (VIP 0) rates as reported by third-party sources on "
    "2026-12-21 (Finder, Tradersunion, CoinPerps): 0.02% maker / 0.05% taker, 10% discount "
    "when paying fees in BNB. NOT verified against Binance's official fee page - owner must "
    "confirm (is_confirmed=false until then)."
)


def _market_col():
    return sa.Column('market', sa.String(length=12), nullable=False, server_default='SPOT')


def upgrade() -> None:
    op.add_column('fee_schedules', _market_col())
    op.drop_constraint('uq_fee_schedule', 'fee_schedules', type_='unique')
    op.create_unique_constraint('uq_fee_schedule', 'fee_schedules',
                                ['market', 'symbol', 'account_tier', 'effective_from'])

    op.add_column('market_snapshots', _market_col())
    op.drop_index('ix_market_snapshots_symbol_observed', table_name='market_snapshots')
    op.create_index('ix_market_snapshots_market_symbol_observed', 'market_snapshots',
                    ['market', 'symbol', 'observed_at'], unique=False)

    op.add_column('paper_orders', _market_col())
    op.add_column('paper_trades', _market_col())
    op.add_column('paper_trades', sa.Column('funding_pnl', sa.Float(), nullable=True))
    op.add_column('paper_trades', sa.Column('funding_events', sa.Integer(), nullable=True))
    op.add_column('paper_trades', sa.Column('entry_basis_bps', sa.Float(), nullable=True))
    op.add_column('paper_trades', sa.Column('exit_basis_bps', sa.Float(), nullable=True))

    op.create_table(
        'funding_rates',
        sa.Column('id', sa.BigInteger(), autoincrement=True, nullable=False),
        sa.Column('symbol', sa.String(length=20), nullable=False),
        sa.Column('funding_time', sa.DateTime(timezone=True), nullable=False),
        sa.Column('funding_rate', sa.Numeric(precision=18, scale=10), nullable=False),
        sa.Column('mark_price', sa.Numeric(precision=28, scale=12), nullable=True),
        sa.Column('source', sa.String(length=40), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'),
                  nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('symbol', 'funding_time', name='uq_funding_rate'),
    )

    fee_table = sa.table(
        "fee_schedules",
        sa.column("market", sa.String), sa.column("symbol", sa.String),
        sa.column("account_tier", sa.String),
        sa.column("maker_rate", sa.Numeric), sa.column("taker_rate", sa.Numeric),
        sa.column("bnb_discount_rate", sa.Numeric),
        sa.column("effective_from", sa.DateTime(timezone=True)),
        sa.column("source", sa.Text), sa.column("is_confirmed", sa.Boolean),
    )
    op.bulk_insert(fee_table, [
        {"market": "USDM_PERP", "symbol": sym, "account_tier": "REGULAR",
         "maker_rate": "0.0002", "taker_rate": "0.0005", "bnb_discount_rate": "0.10",
         "effective_from": datetime(2020, 1, 1, tzinfo=timezone.utc),
         "source": PERP_FEE_SOURCE, "is_confirmed": False}
        for sym in SYMBOLS
    ])


def downgrade() -> None:
    # Perp rows reference perp fee schedules / snapshots; remove them before the columns.
    # Lossy by design: perp paper trades keep their PnL but lose their market tag.
    perp_records = ("SELECT id FROM trade_cost_records WHERE fee_schedule_id IN "
                    "(SELECT id FROM fee_schedules WHERE market <> 'SPOT')")
    op.execute(f"UPDATE paper_orders SET cost_record_id = NULL WHERE cost_record_id IN ({perp_records})")
    op.execute("DELETE FROM trade_cost_records WHERE fee_schedule_id IN "
               "(SELECT id FROM fee_schedules WHERE market <> 'SPOT')")
    op.execute("UPDATE paper_orders SET snapshot_id = NULL WHERE snapshot_id IN "
               "(SELECT id FROM market_snapshots WHERE market <> 'SPOT')")
    op.execute("DELETE FROM market_snapshots WHERE market <> 'SPOT'")
    op.execute("DELETE FROM fee_schedules WHERE market <> 'SPOT'")
    op.drop_table('funding_rates')
    for col in ('exit_basis_bps', 'entry_basis_bps', 'funding_events', 'funding_pnl', 'market'):
        op.drop_column('paper_trades', col)
    op.drop_column('paper_orders', 'market')
    op.drop_index('ix_market_snapshots_market_symbol_observed', table_name='market_snapshots')
    op.create_index('ix_market_snapshots_symbol_observed', 'market_snapshots',
                    ['symbol', 'observed_at'], unique=False)
    op.drop_column('market_snapshots', 'market')
    op.drop_constraint('uq_fee_schedule', 'fee_schedules', type_='unique')
    op.create_unique_constraint('uq_fee_schedule', 'fee_schedules',
                                ['symbol', 'account_tier', 'effective_from'])
    op.drop_column('fee_schedules', 'market')

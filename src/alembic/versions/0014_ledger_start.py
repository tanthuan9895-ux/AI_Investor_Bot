"""Separate paper ledger per strategy version (owner decision 2026-12-22).

strategy_configs.ledger_start: when set, the version's equity, cash, peak and drawdown count
only trades entered at/after it, starting again from paper_equity. Set for the active owner
version now (v12 SMA50 + RS-1 starts from 10,000 USDT). Earlier trades and snapshots are kept;
the dashboard can still show them (scope "all").

Revision ID: 0014
Revises: 0013
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0014'
down_revision: Union[str, None] = '0013'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("strategy_configs",
                  sa.Column("ledger_start", sa.DateTime(timezone=True), nullable=True))
    op.execute("""
        UPDATE strategy_configs SET ledger_start = now()
        WHERE is_active AND role = 'LIVE' AND strategy_type = 'SMA_TREND'
    """)


def downgrade() -> None:
    op.drop_column("strategy_configs", "ledger_start")

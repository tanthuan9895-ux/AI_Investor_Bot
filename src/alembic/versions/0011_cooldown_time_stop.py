"""Optional cooldown after exit and time stop for strategy versions (experiment parameters).

NULL on every existing version, so no behaviour changes until an owner adopts a version
that sets them. Used by pre-registered learning experiments.

Revision ID: 0011
Revises: 0010
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = '0011'
down_revision: Union[str, None] = '0010'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("strategy_configs", sa.Column("cooldown_hours", sa.Integer(), nullable=True))
    op.add_column("strategy_configs", sa.Column("max_hold_hours", sa.Integer(), nullable=True))


def downgrade() -> None:
    op.drop_column("strategy_configs", "max_hold_hours")
    op.drop_column("strategy_configs", "cooldown_hours")

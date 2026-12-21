"""Bring the database schema up to date with Alembic migrations on startup.

Legacy databases created by the old `Base.metadata.create_all()` path have all
baseline tables but no `alembic_version` table. Those are stamped at the
baseline revision (0001) first, then upgraded normally.
"""

from pathlib import Path

import structlog
from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from app.database.database import engine

logger = structlog.get_logger()

BASELINE_REVISION = "0001"
_ALEMBIC_INI = Path(__file__).resolve().parents[2] / "alembic.ini"


def _alembic_config() -> Config:
    cfg = Config(str(_ALEMBIC_INI))
    cfg.set_main_option("script_location", str(_ALEMBIC_INI.parent / "alembic"))
    # Keep structlog's configuration; don't let alembic.ini reconfigure logging
    cfg.attributes["configure_logger"] = False
    return cfg


def init_db() -> None:
    """Apply all pending migrations (idempotent)."""
    cfg = _alembic_config()
    tables = set(inspect(engine).get_table_names())

    if "alembic_version" not in tables and "signals" in tables:
        logger.warning("Legacy schema without alembic_version detected; stamping baseline",
                       revision=BASELINE_REVISION)
        command.stamp(cfg, BASELINE_REVISION)

    logger.info("Applying database migrations")
    command.upgrade(cfg, "head")
    logger.info("Database schema up to date")

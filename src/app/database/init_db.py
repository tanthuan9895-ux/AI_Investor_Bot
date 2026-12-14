"""Create all tables on startup (MVP approach; migrate to Alembic later)."""

import structlog

from app.database.database import Base, engine

logger = structlog.get_logger()


def init_db() -> None:
    """Create tables if they don't exist."""
    logger.info("Initializing database tables")
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables ready")

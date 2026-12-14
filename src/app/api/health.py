"""Health check endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import settings
from app.database.database import get_db

router = APIRouter(tags=["health"])


@router.get("/health")
def health_check(db: Session = Depends(get_db)):
    """System health check — verifies API and database connectivity."""
    checks = {"api": "ok", "database": "ok", "timestamp": datetime.now(timezone.utc).isoformat()}

    try:
        db.execute(text("SELECT 1"))
    except Exception as e:
        checks["database"] = f"error: {e}"

    overall = "ok" if all(v == "ok" for k, v in checks.items() if k != "timestamp") else "degraded"
    checks["status"] = overall
    return checks


@router.get("/")
def root():
    """Root endpoint with basic info."""
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "status": "running",
    }

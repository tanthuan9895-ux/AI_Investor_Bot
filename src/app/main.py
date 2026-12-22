"""FastAPI application entry point."""

import structlog
from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.health import router as health_router
from app.api.data import router as data_router
from app.api.trading import router as trading_router
from app.api.learning import router as learning_router
from app.api.analytics import router as analytics_router
from app.api.quality_gate import router as quality_gate_router
from app.api.costs import router as costs_router
from app.api.system import router as system_router
from app.config import settings
from app.database.init_db import init_db
from app.scheduler.data_scheduler import start_scheduler, stop_scheduler
from app.strategy.strategy_engine import ensure_default_strategy_config

structlog.configure(
    processors=[
        structlog.stdlib.add_log_level,
        structlog.processors.TimeStamper(fmt="iso"),
        structlog.processors.JSONRenderer(),
    ],
)

logger = structlog.get_logger()


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    logger.info("Starting AI Investor Bot", version=settings.app_version)
    init_db()
    ensure_default_strategy_config()
    start_scheduler()
    logger.info("Startup complete")
    yield
    # Shutdown
    await stop_scheduler()
    logger.info("Shutdown complete")


app = FastAPI(
    title=settings.app_name,
    version=settings.app_version,
    docs_url="/docs" if settings.debug else None,
    redoc_url=None,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router)
app.include_router(data_router)
app.include_router(trading_router)
app.include_router(learning_router)
app.include_router(analytics_router)
app.include_router(quality_gate_router)
app.include_router(costs_router)
app.include_router(system_router)

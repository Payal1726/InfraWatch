"""InfraWatch FastAPI application entrypoint.

Starts the database, seeds defaults (thresholds, local host, loopback checks),
and runs a lightweight background monitoring loop to collect real local metrics.
"""

from __future__ import annotations

import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import SessionLocal, init_db
from app.routers import (
    alerts,
    dashboard,
    diagnostics,
    incidents,
    metrics,
    network,
    servers,
    thresholds,
)
from app.services.alerts import ensure_default_thresholds
from app.services.monitoring import ensure_local_server, poll_local_server
from app.services.network import ensure_default_hosts

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("infrawatch")


def _monitoring_worker(stop_event: threading.Event) -> None:
    """Background thread collecting local system telemetry every N seconds."""
    logger.info(
        "Background monitor started (interval=%ss)", settings.monitor_interval_seconds
    )
    while not stop_event.wait(settings.monitor_interval_seconds):
        db = SessionLocal()
        try:
            poll_local_server(db)
        except Exception:
            logger.exception("Error during scheduled local system poll")
        finally:
            db.close()
    logger.info("Background monitor stopped")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        ensure_default_thresholds(db)
        ensure_local_server(db)
        if settings.enable_background_monitor:
            poll_local_server(db)
            ensure_default_hosts(db)
    except Exception:
        logger.exception("Error during startup initialization")
    finally:
        db.close()

    stop_event = threading.Event()
    worker: threading.Thread | None = None
    if settings.enable_background_monitor:
        worker = threading.Thread(
            target=_monitoring_worker,
            args=(stop_event,),
            name="infrawatch-monitor",
            daemon=True,
        )
        worker.start()

    try:
        yield
    finally:
        stop_event.set()
        if worker and worker.is_alive():
            worker.join(timeout=3.0)


app = FastAPI(
    title=f"{settings.app_name} API",
    description=(
        "REST API for InfraWatch — a local development/portfolio IT Infrastructure "
        "Monitoring and Incident Management System. NOTE: Not hardened for production use."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(_request: Request, exc: Exception):
    logger.exception("Unhandled server error: %s", exc)
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected internal server error occurred."},
    )


@app.get("/api/health", tags=["Health"])
def health_check() -> dict:
    return {
        "status": "ok",
        "app": settings.app_name,
        "environment": settings.app_env,
        "monitor_interval_seconds": settings.monitor_interval_seconds,
    }


app.include_router(dashboard.router)
app.include_router(servers.router)
app.include_router(metrics.router)
app.include_router(alerts.router)
app.include_router(incidents.router)
app.include_router(network.router)
app.include_router(thresholds.router)
app.include_router(diagnostics.router)

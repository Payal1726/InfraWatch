"""Time-series monitoring metrics endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import MonitoringMetric
from app.schemas import MetricResponse

router = APIRouter(prefix="/api/metrics", tags=["Metrics"])


@router.get("", response_model=list[MetricResponse])
def list_metrics(
    server_id: int | None = Query(default=None, ge=1),
    limit: int = Query(default=60, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[MonitoringMetric]:
    stmt = select(MonitoringMetric)
    if server_id is not None:
        stmt = stmt.where(MonitoringMetric.server_id == server_id)
    stmt = stmt.order_by(MonitoringMetric.recorded_at.desc()).limit(limit)
    rows = list(db.scalars(stmt).all())
    rows.reverse()
    return rows

"""Alert threshold configuration endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import AlertThreshold, utcnow
from app.schemas import ThresholdBatchUpdate, ThresholdResponse
from app.services.alerts import ensure_default_thresholds

router = APIRouter(prefix="/api/thresholds", tags=["Thresholds"])


@router.get("", response_model=list[ThresholdResponse])
def get_thresholds(db: Session = Depends(get_db)) -> list[AlertThreshold]:
    ensure_default_thresholds(db)
    return list(db.scalars(select(AlertThreshold).order_by(AlertThreshold.metric.asc())).all())


@router.put("", response_model=list[ThresholdResponse])
def update_thresholds(
    payload: ThresholdBatchUpdate,
    db: Session = Depends(get_db),
) -> list[AlertThreshold]:
    ensure_default_thresholds(db)
    existing = {
        row.metric: row for row in db.scalars(select(AlertThreshold)).all()
    }
    now = utcnow()
    for item in payload.thresholds:
        row = existing.get(item.metric)
        if row:
            row.warning_threshold = item.warning_threshold
            row.critical_threshold = item.critical_threshold
            row.enabled = item.enabled
            row.updated_at = now
        else:
            db.add(
                AlertThreshold(
                    metric=item.metric,
                    warning_threshold=item.warning_threshold,
                    critical_threshold=item.critical_threshold,
                    enabled=item.enabled,
                    updated_at=now,
                )
            )
    db.commit()
    return list(db.scalars(select(AlertThreshold).order_by(AlertThreshold.metric.asc())).all())

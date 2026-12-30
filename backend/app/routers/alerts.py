"""Alert listing and acknowledgement/resolution endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Alert, utcnow
from app.schemas import AlertResponse, AlertUpdate

router = APIRouter(prefix="/api/alerts", tags=["Alerts"])


@router.get("", response_model=list[AlertResponse])
def list_alerts(
    status_filter: str | None = Query(default=None, alias="status"),
    severity: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=500),
    db: Session = Depends(get_db),
) -> list[Alert]:
    stmt = select(Alert)
    if status_filter:
        stmt = stmt.where(Alert.status == status_filter)
    if severity:
        stmt = stmt.where(Alert.severity == severity)
    stmt = stmt.order_by(Alert.updated_at.desc()).limit(limit)
    return list(db.scalars(stmt).all())


@router.patch("/{alert_id}", response_model=AlertResponse)
def update_alert(
    alert_id: int,
    payload: AlertUpdate,
    db: Session = Depends(get_db),
) -> Alert:
    alert = db.get(Alert, alert_id)
    if not alert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Alert with ID {alert_id} was not found.",
        )

    now = utcnow()
    alert.status = payload.status
    alert.updated_at = now

    if payload.status == "Acknowledged":
        alert.acknowledged_by = (payload.acknowledged_by or "Administrator").strip()
        alert.acknowledged_at = now
    elif payload.status == "Resolved":
        if not alert.acknowledged_by and payload.acknowledged_by:
            alert.acknowledged_by = payload.acknowledged_by.strip()
            alert.acknowledged_at = now
        alert.resolved_at = now
    elif payload.status == "Active":
        alert.resolved_at = None

    db.commit()
    db.refresh(alert)
    return alert

"""Dashboard aggregation endpoint."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Alert, Incident, MonitoringMetric, Server
from app.schemas import AlertResponse, DashboardSummary, IncidentResponse, ServerResponse

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


def _serialize_incident(incident: Incident) -> IncidentResponse:
    return IncidentResponse(
        id=incident.id,
        title=incident.title,
        description=incident.description,
        server_id=incident.server_id,
        server_name=incident.server.name if incident.server else None,
        alert_id=incident.alert_id,
        priority=incident.priority,
        status=incident.status,
        assigned_to=incident.assigned_to,
        created_at=incident.created_at,
        updated_at=incident.updated_at,
        resolved_at=incident.resolved_at,
        notes=incident.notes,
    )


@router.get("", response_model=DashboardSummary)
def get_dashboard_summary(db: Session = Depends(get_db)) -> DashboardSummary:
    servers = db.scalars(select(Server).order_by(Server.server_type.asc(), Server.id.asc())).all()
    total_servers = len(servers)
    online_servers = sum(1 for s in servers if s.status != "Offline")
    offline_servers = sum(1 for s in servers if s.status == "Offline")

    monitored_with_metrics = [
        s for s in servers if s.monitoring_enabled and s.cpu_percent is not None
    ]
    avg_cpu = (
        round(sum(s.cpu_percent for s in monitored_with_metrics if s.cpu_percent is not None) / len(monitored_with_metrics), 1)
        if monitored_with_metrics
        else None
    )
    avg_mem = (
        round(sum(s.memory_percent for s in monitored_with_metrics if s.memory_percent is not None) / len(monitored_with_metrics), 1)
        if monitored_with_metrics
        else None
    )
    avg_disk = (
        round(sum(s.disk_percent for s in monitored_with_metrics if s.disk_percent is not None) / len(monitored_with_metrics), 1)
        if monitored_with_metrics
        else None
    )

    active_alerts = len(
        db.scalars(
            select(Alert.id).where(Alert.status.in_(["Active", "Acknowledged"]))
        ).all()
    )
    all_incidents = db.scalars(
        select(Incident)
        .options(selectinload(Incident.notes), selectinload(Incident.server))
        .order_by(Incident.created_at.desc())
    ).all()
    open_incidents = sum(1 for i in all_incidents if i.status in ("Open", "In Progress"))
    resolved_incidents = sum(1 for i in all_incidents if i.status in ("Resolved", "Closed"))

    recent_alerts = db.scalars(
        select(Alert).order_by(Alert.updated_at.desc()).limit(6)
    ).all()

    # Build time-series arrays from the primary monitored local server
    primary_server = next((s for s in servers if s.monitoring_enabled), None)
    cpu_history: list[dict] = []
    memory_history: list[dict] = []
    disk_history: list[dict] = []
    if primary_server:
        metrics = db.scalars(
            select(MonitoringMetric)
            .where(MonitoringMetric.server_id == primary_server.id)
            .order_by(MonitoringMetric.recorded_at.desc())
            .limit(30)
        ).all()
        metrics.reverse()
        for m in metrics:
            ts = m.recorded_at.isoformat()
            cpu_history.append({"time": ts, "value": round(m.cpu_percent, 1)})
            memory_history.append({"time": ts, "value": round(m.memory_percent, 1)})
            disk_history.append({"time": ts, "value": round(m.disk_percent, 1)})

    return DashboardSummary(
        total_servers=total_servers,
        online_servers=online_servers,
        offline_servers=offline_servers,
        active_alerts=active_alerts,
        open_incidents=open_incidents,
        resolved_incidents=resolved_incidents,
        average_cpu_percent=avg_cpu,
        average_memory_percent=avg_mem,
        average_disk_percent=avg_disk,
        servers=[ServerResponse.model_validate(s) for s in servers],
        recent_alerts=[AlertResponse.model_validate(a) for a in recent_alerts],
        recent_incidents=[_serialize_incident(i) for i in all_incidents[:6]],
        cpu_history=cpu_history,
        memory_history=memory_history,
        disk_history=disk_history,
        last_updated=datetime.now(timezone.utc),
    )

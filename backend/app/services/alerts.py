"""Threshold evaluation, alert creation, deduplication, and auto-recovery."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Alert, AlertThreshold, Server, utcnow

DEFAULT_THRESHOLDS = {
    "cpu": (settings.default_cpu_warning, settings.default_cpu_critical),
    "memory": (settings.default_memory_warning, settings.default_memory_critical),
    "disk": (settings.default_disk_warning, settings.default_disk_critical),
}


def ensure_default_thresholds(db: Session) -> None:
    """Seed default alert thresholds if they are not already present."""
    existing = {t.metric for t in db.scalars(select(AlertThreshold)).all()}
    changed = False
    for metric, (warn, crit) in DEFAULT_THRESHOLDS.items():
        if metric not in existing:
            db.add(
                AlertThreshold(
                    metric=metric,
                    warning_threshold=warn,
                    critical_threshold=crit,
                    enabled=True,
                )
            )
            changed = True
    if changed:
        db.commit()


def get_threshold_map(db: Session) -> dict[str, AlertThreshold]:
    ensure_default_thresholds(db)
    rows = db.scalars(select(AlertThreshold)).all()
    return {row.metric: row for row in rows}


def _open_or_update_alert(
    db: Session,
    *,
    server: Server | None,
    server_name: str,
    alert_type: str,
    dedup_key: str,
    severity: str,
    description: str,
    metric_value: float | None,
    threshold_value: float | None,
) -> Alert:
    """Create a new alert or update the existing unresolved one (deduplication)."""
    existing = db.scalar(
        select(Alert)
        .where(
            Alert.dedup_key == dedup_key,
            Alert.status.in_(["Active", "Acknowledged"]),
        )
        .order_by(Alert.created_at.desc())
    )
    now = utcnow()
    if existing:
        # Escalate severity or refresh latest metric reading without creating a duplicate row
        existing.severity = severity
        existing.description = description
        existing.metric_value = metric_value
        existing.threshold_value = threshold_value
        existing.updated_at = now
        db.flush()
        return existing

    alert = Alert(
        server_id=server.id if server else None,
        server_name=server_name,
        alert_type=alert_type,
        dedup_key=dedup_key,
        severity=severity,
        description=description,
        metric_value=metric_value,
        threshold_value=threshold_value,
        status="Active",
        created_at=now,
        updated_at=now,
    )
    db.add(alert)
    db.flush()
    return alert


def _auto_resolve_alert(db: Session, dedup_key: str) -> Alert | None:
    """Automatically resolve any active/acknowledged alert when condition recovers."""
    existing = db.scalars(
        select(Alert).where(
            Alert.dedup_key == dedup_key,
            Alert.status.in_(["Active", "Acknowledged"]),
        )
    ).all()
    resolved_one: Alert | None = None
    now = utcnow()
    for alert in existing:
        alert.status = "Resolved"
        alert.resolved_at = now
        alert.updated_at = now
        resolved_one = alert
    if existing:
        db.flush()
    return resolved_one


def evaluate_server_thresholds(
    db: Session,
    server: Server,
    cpu_percent: float,
    memory_percent: float,
    disk_percent: float,
) -> str:
    """Evaluate CPU, RAM, and Disk metrics against configured thresholds.

    Returns the computed server health status: 'Healthy', 'Warning', or 'Critical'.
    Handles alert creation, deduplication, escalation, and automatic recovery.
    """
    thresholds = get_threshold_map(db)
    checks = [
        ("cpu", "CPU usage", cpu_percent),
        ("memory", "RAM usage", memory_percent),
        ("disk", "Disk usage", disk_percent),
    ]

    highest_severity = "Healthy"
    for metric_key, label, value in checks:
        cfg = thresholds.get(metric_key)
        dedup_key = f"server:{server.id}:{metric_key}"
        if not cfg or not cfg.enabled:
            continue

        if value > cfg.critical_threshold:
            severity = "Critical"
            threshold_val = cfg.critical_threshold
            highest_severity = "Critical"
        elif value > cfg.warning_threshold:
            severity = "Warning"
            threshold_val = cfg.warning_threshold
            if highest_severity != "Critical":
                highest_severity = "Warning"
        else:
            _auto_resolve_alert(db, dedup_key)
            continue

        _open_or_update_alert(
            db,
            server=server,
            server_name=server.name,
            alert_type=metric_key,
            dedup_key=dedup_key,
            severity=severity,
            description=(
                f"{label} on {server.name} is {value:.1f}% "
                f"(exceeds {severity.lower()} threshold of {threshold_val:.1f}%)."
            ),
            metric_value=round(value, 2),
            threshold_value=round(threshold_val, 2),
        )

    # Recover any connectivity alert if the server is reporting metrics
    _auto_resolve_alert(db, f"server:{server.id}:connectivity")
    db.commit()
    return highest_severity


def record_connectivity_alert(
    db: Session,
    host: str,
    label: str,
    is_reachable: bool,
    error_message: str | None = None,
    port: int | None = None,
) -> None:
    """Create or recover a Critical connectivity alert for a monitored network host."""
    target = f"{host}:{port}" if port else host
    dedup_key = f"network:{target}"
    if is_reachable:
        _auto_resolve_alert(db, dedup_key)
        db.commit()
        return

    detail = f" ({error_message})" if error_message else ""
    _open_or_update_alert(
        db,
        server=None,
        server_name=label or target,
        alert_type="connectivity",
        dedup_key=dedup_key,
        severity="Critical",
        description=f"Host {target} is unreachable{detail}.",
        metric_value=0.0,
        threshold_value=1.0,
    )
    db.commit()

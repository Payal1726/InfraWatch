"""Actual local system monitoring powered by psutil."""

from __future__ import annotations

import os
import platform
import socket
import time
from typing import Any

import psutil
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import MonitoringMetric, Server, utcnow
from app.services.alerts import evaluate_server_thresholds

BYTES_PER_GB = 1024**3


def get_primary_ip_address() -> str:
    """Determine the local machine's primary outbound IP address safely."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            sock.settimeout(0.5)
            # Does not actually send packets; resolves the routing interface IP
            sock.connect(("8.8.8.8", 80))
            return sock.getsockname()[0]
    except OSError:
        try:
            return socket.gethostbyname(socket.gethostname())
        except OSError:
            return "127.0.0.1"


def get_primary_disk_path() -> str:
    """Return the system root drive path across Windows and Linux/macOS."""
    if os.name == "nt":
        drive = os.environ.get("SystemDrive", "C:")
        return f"{drive}\\"
    return "/"


def collect_local_metrics() -> dict[str, Any]:
    """Collect real-time hardware and OS metrics from the local host via psutil."""
    cpu_percent = round(psutil.cpu_percent(interval=0.2), 2)
    mem = psutil.virtual_memory()
    disk = psutil.disk_usage(get_primary_disk_path())
    boot_time = psutil.boot_time()
    uptime_seconds = round(max(0.0, time.time() - boot_time), 2)

    hostname = socket.gethostname()
    os_name = f"{platform.system()} {platform.release()}"
    ip_address = get_primary_ip_address()

    return {
        "hostname": hostname,
        "ip_address": ip_address,
        "operating_system": os_name,
        "cpu_percent": cpu_percent,
        "memory_percent": round(mem.percent, 2),
        "memory_total_gb": round(mem.total / BYTES_PER_GB, 2),
        "memory_available_gb": round(mem.available / BYTES_PER_GB, 2),
        "disk_percent": round(disk.percent, 2),
        "disk_total_gb": round(disk.total / BYTES_PER_GB, 2),
        "disk_free_gb": round(disk.free / BYTES_PER_GB, 2),
        "uptime_seconds": uptime_seconds,
    }


def ensure_local_server(db: Session) -> Server:
    """Ensure the machine running the backend is registered as a monitored local server."""
    local_server = db.scalar(
        select(Server).where(Server.server_type == "local").order_by(Server.id.asc())
    )
    if local_server:
        return local_server

    hostname = socket.gethostname()
    os_name = f"{platform.system()} {platform.release()}"
    ip_address = get_primary_ip_address()

    local_server = Server(
        name=f"Local Host ({hostname})",
        hostname=hostname,
        ip_address=ip_address,
        operating_system=os_name,
        environment="Local",
        server_type="local",
        monitoring_enabled=True,
        status="Healthy",
        notes="Local machine hosting the InfraWatch backend (monitored in real time via psutil).",
    )
    db.add(local_server)
    db.commit()
    db.refresh(local_server)
    return local_server


def _prune_old_metrics(db: Session, server_id: int) -> None:
    """Keep metric history bounded to prevent unbounded SQLite growth."""
    keep_ids = db.scalars(
        select(MonitoringMetric.id)
        .where(MonitoringMetric.server_id == server_id)
        .order_by(MonitoringMetric.recorded_at.desc())
        .limit(settings.max_metrics_per_server)
    ).all()
    if keep_ids:
        db.execute(
            delete(MonitoringMetric).where(
                MonitoringMetric.server_id == server_id,
                MonitoringMetric.id.notin_(keep_ids),
            )
        )


def poll_local_server(db: Session) -> Server:
    """Collect local metrics, persist snapshot, evaluate thresholds, and update server status."""
    server = ensure_local_server(db)
    snapshot = collect_local_metrics()
    now = utcnow()

    metric = MonitoringMetric(
        server_id=server.id,
        cpu_percent=snapshot["cpu_percent"],
        memory_percent=snapshot["memory_percent"],
        memory_total_gb=snapshot["memory_total_gb"],
        memory_available_gb=snapshot["memory_available_gb"],
        disk_percent=snapshot["disk_percent"],
        disk_total_gb=snapshot["disk_total_gb"],
        disk_free_gb=snapshot["disk_free_gb"],
        uptime_seconds=snapshot["uptime_seconds"],
        recorded_at=now,
    )
    db.add(metric)

    server.hostname = snapshot["hostname"]
    server.ip_address = snapshot["ip_address"]
    server.operating_system = snapshot["operating_system"]
    server.cpu_percent = snapshot["cpu_percent"]
    server.memory_percent = snapshot["memory_percent"]
    server.memory_total_gb = snapshot["memory_total_gb"]
    server.memory_available_gb = snapshot["memory_available_gb"]
    server.disk_percent = snapshot["disk_percent"]
    server.disk_total_gb = snapshot["disk_total_gb"]
    server.disk_free_gb = snapshot["disk_free_gb"]
    server.uptime_seconds = snapshot["uptime_seconds"]
    server.last_seen = now
    server.updated_at = now
    db.commit()

    # Evaluate alert thresholds and update server status accordingly
    new_status = evaluate_server_thresholds(
        db=db,
        server=server,
        cpu_percent=snapshot["cpu_percent"],
        memory_percent=snapshot["memory_percent"],
        disk_percent=snapshot["disk_percent"],
    )
    server.status = new_status
    _prune_old_metrics(db, server.id)
    db.commit()
    db.refresh(server)
    return server

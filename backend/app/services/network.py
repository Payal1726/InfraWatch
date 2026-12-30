"""Safe, controlled network connectivity checks using socket and subprocess."""

from __future__ import annotations

import ipaddress
import os
import re
import socket
import subprocess
import time
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.models import NetworkCheck, utcnow
from app.services.alerts import record_connectivity_alert

HOSTNAME_RE = re.compile(
    r"^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$"
)
PING_TIME_RE = re.compile(r"time[=<]\s*(\d+(?:\.\d+)?)\s*ms", re.IGNORECASE)

DEFAULT_HOSTS = [
    {"host": "localhost", "label": "Localhost Loopback", "port": None},
    {"host": "127.0.0.1", "label": "IPv4 Loopback", "port": None},
]


def is_valid_host(host: str) -> bool:
    """Validate host as a safe IP address or RFC-compliant hostname."""
    cleaned = host.strip()
    if not cleaned:
        return False
    try:
        ipaddress.ip_address(cleaned)
        return True
    except ValueError:
        return bool(HOSTNAME_RE.match(cleaned))


def check_tcp_port(host: str, port: int, timeout: float) -> dict[str, Any]:
    """Perform a single safe TCP connect check and measure round-trip time."""
    start = time.perf_counter()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
            return {
                "method": "tcp",
                "is_reachable": True,
                "response_time_ms": elapsed_ms,
                "status": "Reachable",
                "error_message": None,
            }
    except OSError as exc:
        return {
            "method": "tcp",
            "is_reachable": False,
            "response_time_ms": None,
            "status": "Unreachable",
            "error_message": str(exc),
        }


def check_icmp_ping(host: str, timeout: float) -> dict[str, Any]:
    """Perform a single controlled ICMP echo request (no shell=True)."""
    if not is_valid_host(host):
        return {
            "method": "ping",
            "is_reachable": False,
            "response_time_ms": None,
            "status": "Unreachable",
            "error_message": "Invalid hostname or IP address.",
        }

    timeout_ms = max(500, int(timeout * 1000))
    timeout_s = max(1, int(round(timeout)))
    if os.name == "nt":
        cmd = ["ping", "-n", "1", "-w", str(timeout_ms), host]
    else:
        cmd = ["ping", "-c", "1", "-W", str(timeout_s), host]

    start = time.perf_counter()
    try:
        result = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout + 2.0,
            shell=False,
        )
        elapsed_ms = round((time.perf_counter() - start) * 1000, 2)
        output = (result.stdout or "") + "\n" + (result.stderr or "")

        if result.returncode == 0:
            match = PING_TIME_RE.search(output)
            rtt = float(match.group(1)) if match else elapsed_ms
            if "<1ms" in output.lower() or "time<1ms" in output.lower():
                rtt = min(rtt, 0.5)
            return {
                "method": "ping",
                "is_reachable": True,
                "response_time_ms": round(rtt, 2),
                "status": "Reachable",
                "error_message": None,
            }

        error_line = next(
            (line.strip() for line in output.splitlines() if line.strip()),
            "Ping request timed out or host unreachable.",
        )
        return {
            "method": "ping",
            "is_reachable": False,
            "response_time_ms": None,
            "status": "Unreachable",
            "error_message": error_line[:240],
        }
    except subprocess.TimeoutExpired:
        return {
            "method": "ping",
            "is_reachable": False,
            "response_time_ms": None,
            "status": "Unreachable",
            "error_message": "Ping command timed out.",
        }
    except OSError as exc:
        return {
            "method": "ping",
            "is_reachable": False,
            "response_time_ms": None,
            "status": "Unreachable",
            "error_message": str(exc),
        }


def run_connectivity_check(
    host: str,
    port: int | None = None,
    timeout: float | None = None,
) -> dict[str, Any]:
    """Execute either a TCP socket check (when port given) or an ICMP ping."""
    effective_timeout = timeout or settings.network_check_timeout_seconds
    if port is not None:
        return check_tcp_port(host, port, effective_timeout)
    return check_icmp_ping(host, effective_timeout)


def ensure_default_hosts(db: Session) -> None:
    """Seed safe default loopback monitored hosts if none exist."""
    existing_any = db.scalar(select(NetworkCheck.id).limit(1))
    if existing_any is not None:
        return
    for item in DEFAULT_HOSTS:
        perform_and_save_check(
            db,
            host=item["host"],
            label=item["label"],
            port=item["port"],
            is_monitored_host=True,
        )


def perform_and_save_check(
    db: Session,
    *,
    host: str,
    label: str | None = None,
    port: int | None = None,
    is_monitored_host: bool = True,
) -> NetworkCheck:
    """Run a check, persist the result in SQLite, and evaluate connectivity alerts."""
    result = run_connectivity_check(host=host, port=port)
    record = NetworkCheck(
        host=host,
        label=label or (f"{host}:{port}" if port else host),
        port=port,
        method=result["method"],
        is_reachable=result["is_reachable"],
        response_time_ms=result["response_time_ms"],
        status=result["status"],
        error_message=result["error_message"],
        is_monitored_host=is_monitored_host,
        checked_at=utcnow(),
    )
    db.add(record)
    db.commit()
    db.refresh(record)

    if is_monitored_host:
        record_connectivity_alert(
            db,
            host=record.host,
            label=record.label,
            is_reachable=record.is_reachable,
            error_message=record.error_message,
            port=record.port,
        )
    return record


def get_distinct_monitored_hosts(db: Session) -> list[tuple[str, str, int | None]]:
    """Return unique (host, label, port) targets marked as monitored."""
    rows = db.scalars(
        select(NetworkCheck)
        .where(NetworkCheck.is_monitored_host.is_(True))
        .order_by(NetworkCheck.checked_at.desc())
    ).all()
    seen: set[tuple[str, int | None]] = set()
    targets: list[tuple[str, str, int | None]] = []
    for row in rows:
        key = (row.host, row.port)
        if key not in seen:
            seen.add(key)
            targets.append((row.host, row.label, row.port))
    return targets

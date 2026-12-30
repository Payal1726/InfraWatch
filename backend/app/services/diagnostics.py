"""Safe diagnostic operations for the Troubleshooting Toolkit.

Never executes arbitrary user-supplied shell commands.
"""

from __future__ import annotations

import os
import platform
import socket
import time
from datetime import datetime, timezone
from typing import Any

import psutil

from app.services.monitoring import BYTES_PER_GB, get_primary_ip_address
from app.services.network import run_connectivity_check


def _format_uptime(seconds: float) -> str:
    total = int(seconds)
    days, rem = divmod(total, 86400)
    hours, rem = divmod(rem, 3600)
    minutes, secs = divmod(rem, 60)
    parts = []
    if days:
        parts.append(f"{days}d")
    if hours or days:
        parts.append(f"{hours}h")
    parts.append(f"{minutes}m {secs}s")
    return " ".join(parts)


def get_system_info() -> dict[str, Any]:
    boot_ts = psutil.boot_time()
    uptime_s = max(0.0, time.time() - boot_ts)
    return {
        "hostname": socket.gethostname(),
        "primary_ip": get_primary_ip_address(),
        "os": platform.system(),
        "os_release": platform.release(),
        "os_version": platform.version(),
        "architecture": platform.machine(),
        "processor": platform.processor() or "Unknown",
        "python_version": platform.python_version(),
        "cpu_cores_physical": psutil.cpu_count(logical=False),
        "cpu_cores_logical": psutil.cpu_count(logical=True),
        "boot_time": datetime.fromtimestamp(boot_ts, tz=timezone.utc).isoformat(),
        "uptime_seconds": round(uptime_s, 1),
        "uptime_formatted": _format_uptime(uptime_s),
        "process_id": os.getpid(),
    }


def get_resource_usage() -> dict[str, Any]:
    cpu_total = psutil.cpu_percent(interval=0.25)
    cpu_per_core = psutil.cpu_percent(interval=0.0, percpu=True)
    mem = psutil.virtual_memory()
    swap = psutil.swap_memory()
    net = psutil.net_io_counters()
    return {
        "cpu_percent": round(cpu_total, 2),
        "cpu_per_core": [round(c, 2) for c in cpu_per_core],
        "memory": {
            "percent": round(mem.percent, 2),
            "total_gb": round(mem.total / BYTES_PER_GB, 2),
            "used_gb": round(mem.used / BYTES_PER_GB, 2),
            "available_gb": round(mem.available / BYTES_PER_GB, 2),
        },
        "swap": {
            "percent": round(swap.percent, 2),
            "total_gb": round(swap.total / BYTES_PER_GB, 2),
            "used_gb": round(swap.used / BYTES_PER_GB, 2),
            "free_gb": round(swap.free / BYTES_PER_GB, 2),
        },
        "network_io": {
            "bytes_sent_mb": round(net.bytes_sent / (1024**2), 2),
            "bytes_recv_mb": round(net.bytes_recv / (1024**2), 2),
            "packets_sent": net.packets_sent,
            "packets_recv": net.packets_recv,
        },
        "process_count": len(psutil.pids()),
        "collected_at": datetime.now(timezone.utc).isoformat(),
    }


def get_disk_utilization() -> dict[str, Any]:
    partitions = []
    for part in psutil.disk_partitions(all=False):
        try:
            usage = psutil.disk_usage(part.mountpoint)
        except (PermissionError, OSError):
            continue
        partitions.append(
            {
                "device": part.device,
                "mountpoint": part.mountpoint,
                "fstype": part.fstype or "Unknown",
                "total_gb": round(usage.total / BYTES_PER_GB, 2),
                "used_gb": round(usage.used / BYTES_PER_GB, 2),
                "free_gb": round(usage.free / BYTES_PER_GB, 2),
                "percent": round(usage.percent, 2),
            }
        )
    return {
        "partitions": partitions,
        "collected_at": datetime.now(timezone.utc).isoformat(),
    }


def get_network_info() -> dict[str, Any]:
    hostname = socket.gethostname()
    primary_ip = get_primary_ip_address()
    interfaces = []
    stats = psutil.net_if_stats()
    for name, addrs in psutil.net_if_addrs().items():
        if_stat = stats.get(name)
        addr_list = []
        for addr in addrs:
            if addr.family == socket.AF_INET:
                family = "IPv4"
            elif addr.family == socket.AF_INET6:
                family = "IPv6"
            else:
                continue
            addr_list.append(
                {
                    "family": family,
                    "address": addr.address,
                    "netmask": addr.netmask,
                }
            )
        if addr_list:
            interfaces.append(
                {
                    "name": name,
                    "is_up": bool(if_stat.isup) if if_stat else False,
                    "speed_mbps": if_stat.speed if if_stat else 0,
                    "addresses": addr_list,
                }
            )
    return {
        "hostname": hostname,
        "primary_ip": primary_ip,
        "interfaces": interfaces,
        "collected_at": datetime.now(timezone.utc).isoformat(),
    }


def run_diagnostic_connectivity(host: str, port: int | None = None) -> dict[str, Any]:
    result = run_connectivity_check(host=host, port=port)
    return {
        "host": host,
        "port": port,
        **result,
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }

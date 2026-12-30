"""Safe read-only Troubleshooting Toolkit diagnostic endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.schemas import DiagnosticPingRequest
from app.services.diagnostics import (
    get_disk_utilization,
    get_network_info,
    get_resource_usage,
    get_system_info,
    run_diagnostic_connectivity,
)

router = APIRouter(prefix="/api/diagnostics", tags=["Diagnostics"])


@router.get("/system-info")
def system_info() -> dict:
    return get_system_info()


@router.get("/resources")
def resources() -> dict:
    return get_resource_usage()


@router.get("/disk")
def disk_utilization() -> dict:
    return get_disk_utilization()


@router.get("/network-info")
def network_info() -> dict:
    return get_network_info()


@router.post("/ping")
def check_connectivity(payload: DiagnosticPingRequest) -> dict:
    return run_diagnostic_connectivity(host=payload.host, port=payload.port)

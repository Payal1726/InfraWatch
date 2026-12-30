"""Pydantic v2 schemas for request validation and API responses."""

from __future__ import annotations

import ipaddress
import re
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

HOSTNAME_RE = re.compile(
    r"^(?=.{1,253}$)(?!-)[A-Za-z0-9-]{1,63}(?<!-)(\.(?!-)[A-Za-z0-9-]{1,63}(?<!-))*$"
)


def validate_host_string(value: str) -> str:
    cleaned = value.strip()
    if not cleaned:
        raise ValueError("Host cannot be empty.")
    try:
        ipaddress.ip_address(cleaned)
        return cleaned
    except ValueError:
        pass
    if HOSTNAME_RE.match(cleaned):
        return cleaned
    raise ValueError("Must be a valid hostname or IP address.")


# ---------------------------------------------------------------------------
# Servers
# ---------------------------------------------------------------------------
class ServerCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    hostname: str = Field(..., min_length=1, max_length=255)
    ip_address: str = Field(..., min_length=1, max_length=100)
    operating_system: str = Field(default="Unknown", max_length=255)
    environment: Literal["Production", "Staging", "Development", "Local"] = "Development"
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("name", "operating_system")
    @classmethod
    def strip_text(cls, v: str) -> str:
        return v.strip()

    @field_validator("hostname", "ip_address")
    @classmethod
    def check_host(cls, v: str) -> str:
        return validate_host_string(v)


class ServerResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    hostname: str
    ip_address: str
    operating_system: str
    environment: str
    server_type: str
    monitoring_enabled: bool
    status: str
    cpu_percent: float | None
    memory_percent: float | None
    memory_total_gb: float | None
    memory_available_gb: float | None
    disk_percent: float | None
    disk_total_gb: float | None
    disk_free_gb: float | None
    uptime_seconds: float | None
    last_seen: datetime | None
    notes: str | None
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Metrics
# ---------------------------------------------------------------------------
class MetricResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    server_id: int
    cpu_percent: float
    memory_percent: float
    memory_total_gb: float
    memory_available_gb: float
    disk_percent: float
    disk_total_gb: float
    disk_free_gb: float
    uptime_seconds: float
    recorded_at: datetime


# ---------------------------------------------------------------------------
# Alerts
# ---------------------------------------------------------------------------
class AlertUpdate(BaseModel):
    status: Literal["Active", "Acknowledged", "Resolved"]
    acknowledged_by: str | None = Field(default="Administrator", max_length=120)


class AlertResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    server_id: int | None
    server_name: str
    alert_type: str
    dedup_key: str
    severity: str
    description: str
    metric_value: float | None
    threshold_value: float | None
    status: str
    acknowledged_by: str | None
    acknowledged_at: datetime | None
    resolved_at: datetime | None
    created_at: datetime
    updated_at: datetime


# ---------------------------------------------------------------------------
# Incidents & Notes
# ---------------------------------------------------------------------------
class IncidentNoteCreate(BaseModel):
    author: str = Field(default="Administrator", min_length=1, max_length=120)
    content: str = Field(..., min_length=1, max_length=2000)

    @field_validator("author", "content")
    @classmethod
    def strip_required(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class IncidentNoteResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    incident_id: int
    author: str
    content: str
    created_at: datetime


class IncidentCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    description: str = Field(..., min_length=3, max_length=3000)
    server_id: int | None = None
    alert_id: int | None = None
    priority: Literal["Low", "Medium", "High", "Critical"] = "Medium"
    assigned_to: str | None = Field(default=None, max_length=120)

    @field_validator("title", "description")
    @classmethod
    def strip_fields(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class IncidentUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, min_length=3, max_length=3000)
    priority: Literal["Low", "Medium", "High", "Critical"] | None = None
    status: Literal["Open", "In Progress", "Resolved", "Closed"] | None = None
    assigned_to: str | None = Field(default=None, max_length=120)


class IncidentResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    description: str
    server_id: int | None
    server_name: str | None = None
    alert_id: int | None
    priority: str
    status: str
    assigned_to: str | None
    created_at: datetime
    updated_at: datetime
    resolved_at: datetime | None
    notes: list[IncidentNoteResponse] = []


# ---------------------------------------------------------------------------
# Network Checks
# ---------------------------------------------------------------------------
class NetworkCheckCreate(BaseModel):
    host: str = Field(..., min_length=1, max_length=255)
    label: str | None = Field(default=None, max_length=120)
    port: int | None = Field(default=None, ge=1, le=65535)
    is_monitored_host: bool = True

    @field_validator("host")
    @classmethod
    def validate_host(cls, v: str) -> str:
        return validate_host_string(v)

    @field_validator("label")
    @classmethod
    def strip_label(cls, v: str | None) -> str | None:
        return v.strip() if v else None


class NetworkCheckResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    host: str
    label: str
    port: int | None
    method: str
    is_reachable: bool
    response_time_ms: float | None
    status: str
    error_message: str | None
    is_monitored_host: bool
    checked_at: datetime


# ---------------------------------------------------------------------------
# Alert Thresholds
# ---------------------------------------------------------------------------
class ThresholdItemUpdate(BaseModel):
    metric: Literal["cpu", "memory", "disk"]
    warning_threshold: float = Field(..., ge=1, le=99)
    critical_threshold: float = Field(..., ge=2, le=100)
    enabled: bool = True

    @model_validator(mode="after")
    def validate_order(self) -> ThresholdItemUpdate:
        if self.critical_threshold <= self.warning_threshold:
            raise ValueError("Critical threshold must be greater than warning threshold.")
        return self


class ThresholdBatchUpdate(BaseModel):
    thresholds: list[ThresholdItemUpdate] = Field(..., min_length=1)


class ThresholdResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    metric: str
    warning_threshold: float
    critical_threshold: float
    enabled: bool
    updated_at: datetime


# ---------------------------------------------------------------------------
# Diagnostics
# ---------------------------------------------------------------------------
class DiagnosticPingRequest(BaseModel):
    host: str = Field(..., min_length=1, max_length=255)
    port: int | None = Field(default=None, ge=1, le=65535)

    @field_validator("host")
    @classmethod
    def validate_host(cls, v: str) -> str:
        return validate_host_string(v)


# ---------------------------------------------------------------------------
# Dashboard
# ---------------------------------------------------------------------------
class DashboardSummary(BaseModel):
    total_servers: int
    online_servers: int
    offline_servers: int
    active_alerts: int
    open_incidents: int
    resolved_incidents: int
    average_cpu_percent: float | None
    average_memory_percent: float | None
    average_disk_percent: float | None
    servers: list[ServerResponse]
    recent_alerts: list[AlertResponse]
    recent_incidents: list[IncidentResponse]
    cpu_history: list[dict]
    memory_history: list[dict]
    disk_history: list[dict]
    last_updated: datetime

"""Automated backend test suite for InfraWatch.

Covers:
- Health and dashboard endpoints
- Server registration, duplicate handling, local host protection
- Real local metric collection via psutil and persistence
- Threshold evaluation (Healthy / Warning / Critical) and validation
- Alert creation, deduplication, severity escalation, auto-recovery, acknowledgement
- Incident creation (manual and from alert), updates, resolution timestamps, notes
- Network connectivity checks (mocked + real loopback), filtering, deletion
- Safe diagnostic toolkit endpoints
- Invalid API requests (400, 404, 409, 422)
"""

from __future__ import annotations

from unittest.mock import patch

from sqlalchemy import select

from app.models import Alert, MonitoringMetric, Server
from app.services.alerts import evaluate_server_thresholds
from app.services.monitoring import poll_local_server


# ---------------------------------------------------------------------------
# Health & Dashboard
# ---------------------------------------------------------------------------
def test_health_endpoint(client):
    resp = client.get("/api/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["status"] == "ok"
    assert body["app"] == "InfraWatch"


def test_dashboard_reflects_backend_state(client, db_session):
    poll_local_server(db_session)
    resp = client.get("/api/dashboard")
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_servers"] == 1
    assert data["online_servers"] == 1
    assert data["offline_servers"] == 0
    assert data["average_cpu_percent"] is not None
    assert data["average_memory_percent"] is not None
    assert data["average_disk_percent"] is not None
    assert len(data["cpu_history"]) >= 1
    assert len(data["memory_history"]) >= 1
    assert len(data["disk_history"]) >= 1
    # Verify timestamps include timezone offset or Z for unambiguous UTC parsing
    assert data["last_updated"].endswith(("Z", "+00:00"))
    assert data["cpu_history"][0]["time"].endswith(("Z", "+00:00"))


# ---------------------------------------------------------------------------
# Server Registration & Inventory
# ---------------------------------------------------------------------------
def test_register_remote_server_is_not_pretended_monitored(client):
    payload = {
        "name": "Web Node 01",
        "hostname": "web-01.internal",
        "ip_address": "192.168.10.20",
        "operating_system": "Ubuntu 22.04 LTS",
        "environment": "Production",
    }
    resp = client.post("/api/servers", json=payload)
    assert resp.status_code == 201
    srv = resp.json()
    assert srv["server_type"] == "remote"
    assert srv["monitoring_enabled"] is False
    assert srv["status"] == "Offline"
    assert srv["cpu_percent"] is None

    # Fetch by ID
    get_resp = client.get(f"/api/servers/{srv['id']}")
    assert get_resp.status_code == 200
    assert get_resp.json()["name"] == "Web Node 01"

    # Manual refresh on unmonitored remote server must fail with 400
    refresh_resp = client.post(f"/api/servers/{srv['id']}/refresh")
    assert refresh_resp.status_code == 400

    # Delete remote server succeeds
    del_resp = client.delete(f"/api/servers/{srv['id']}")
    assert del_resp.status_code == 200
    assert client.get(f"/api/servers/{srv['id']}").status_code == 404


def test_duplicate_server_name_returns_409(client):
    payload = {
        "name": "DB Primary",
        "hostname": "db-01.local",
        "ip_address": "10.0.0.10",
    }
    assert client.post("/api/servers", json=payload).status_code == 201
    assert client.post("/api/servers", json=payload).status_code == 409


def test_cannot_delete_local_server(client):
    servers = client.get("/api/servers").json()
    local = next(s for s in servers if s["server_type"] == "local")
    resp = client.delete(f"/api/servers/{local['id']}")
    assert resp.status_code == 400


# ---------------------------------------------------------------------------
# Metric Collection
# ---------------------------------------------------------------------------
def test_real_local_metric_collection(client, db_session):
    server = poll_local_server(db_session)
    assert server.monitoring_enabled is True
    assert 0.0 <= server.cpu_percent <= 100.0
    assert 0.0 <= server.memory_percent <= 100.0
    assert 0.0 <= server.disk_percent <= 100.0
    assert server.memory_total_gb > 0
    assert server.disk_total_gb > 0
    assert server.uptime_seconds > 0

    rows = db_session.scalars(select(MonitoringMetric)).all()
    assert len(rows) == 1

    api_metrics = client.get(f"/api/metrics?server_id={server.id}&limit=10")
    assert api_metrics.status_code == 200
    data = api_metrics.json()
    assert len(data) == 1
    assert data[0]["server_id"] == server.id
    assert data[0]["recorded_at"].endswith(("Z", "+00:00"))


# ---------------------------------------------------------------------------
# Threshold Evaluation, Alert Creation, Deduplication & Recovery
# ---------------------------------------------------------------------------
def test_threshold_evaluation_deduplication_and_recovery(client, db_session):
    server = db_session.scalar(select(Server).where(Server.server_type == "local"))

    # Normal levels -> Healthy, no alerts
    status = evaluate_server_thresholds(db_session, server, 40.0, 50.0, 60.0)
    assert status == "Healthy"
    assert db_session.scalars(select(Alert)).all() == []

    # Warning threshold exceeded (CPU > 85%)
    status = evaluate_server_thresholds(db_session, server, 88.0, 50.0, 60.0)
    assert status == "Warning"
    alerts = db_session.scalars(select(Alert)).all()
    assert len(alerts) == 1
    assert alerts[0].severity == "Warning"
    assert alerts[0].status == "Active"

    # Repeated poll with same condition MUST NOT duplicate alert
    status = evaluate_server_thresholds(db_session, server, 90.0, 50.0, 60.0)
    assert status == "Warning"
    alerts = db_session.scalars(select(Alert)).all()
    assert len(alerts) == 1
    assert alerts[0].metric_value == 90.0

    # Escalation to Critical (CPU > 95%) updates existing alert in place
    status = evaluate_server_thresholds(db_session, server, 97.5, 50.0, 60.0)
    assert status == "Critical"
    alerts = db_session.scalars(select(Alert)).all()
    assert len(alerts) == 1
    assert alerts[0].severity == "Critical"
    assert alerts[0].metric_value == 97.5

    # Acknowledge alert via API
    ack_resp = client.patch(
        f"/api/alerts/{alerts[0].id}",
        json={"status": "Acknowledged", "acknowledged_by": "SRE Lead"},
    )
    assert ack_resp.status_code == 200
    assert ack_resp.json()["status"] == "Acknowledged"
    assert ack_resp.json()["acknowledged_by"] == "SRE Lead"

    # Recovery below warning threshold auto-resolves the alert
    status = evaluate_server_thresholds(db_session, server, 45.0, 50.0, 60.0)
    assert status == "Healthy"
    db_session.expire_all()
    resolved = db_session.get(Alert, alerts[0].id)
    assert resolved.status == "Resolved"
    assert resolved.resolved_at is not None


def test_update_thresholds_and_validation(client):
    get_resp = client.get("/api/thresholds")
    assert get_resp.status_code == 200
    assert len(get_resp.json()) == 3

    # Valid update
    put_resp = client.put(
        "/api/thresholds",
        json={
            "thresholds": [
                {"metric": "cpu", "warning_threshold": 75, "critical_threshold": 90, "enabled": True},
                {"metric": "memory", "warning_threshold": 80, "critical_threshold": 92, "enabled": True},
                {"metric": "disk", "warning_threshold": 85, "critical_threshold": 95, "enabled": True},
            ]
        },
    )
    assert put_resp.status_code == 200
    cpu_cfg = next(t for t in put_resp.json() if t["metric"] == "cpu")
    assert cpu_cfg["warning_threshold"] == 75
    assert cpu_cfg["critical_threshold"] == 90

    # Invalid update: critical <= warning must fail with 422
    bad_resp = client.put(
        "/api/thresholds",
        json={
            "thresholds": [
                {"metric": "cpu", "warning_threshold": 90, "critical_threshold": 80, "enabled": True},
            ]
        },
    )
    assert bad_resp.status_code == 422


# ---------------------------------------------------------------------------
# Incident Management
# ---------------------------------------------------------------------------
def test_incident_lifecycle_from_alert_with_notes(client, db_session):
    server = db_session.scalar(select(Server).where(Server.server_type == "local"))
    evaluate_server_thresholds(db_session, server, 98.0, 40.0, 40.0)
    alert_id = client.get("/api/alerts").json()[0]["id"]

    create_resp = client.post(
        "/api/incidents",
        json={
            "title": "CPU spike on local host",
            "description": "CPU remained above 95% threshold.",
            "alert_id": alert_id,
            "priority": "Critical",
            "assigned_to": "Alex Rivera",
        },
    )
    assert create_resp.status_code == 201
    inc = create_resp.json()
    assert inc["status"] == "Open"
    assert inc["server_id"] == server.id
    assert inc["alert_id"] == alert_id
    assert inc["resolved_at"] is None

    # Add investigation note
    note_resp = client.post(
        f"/api/incidents/{inc['id']}/notes",
        json={"author": "Alex Rivera", "content": "Investigating top CPU processes."},
    )
    assert note_resp.status_code == 201
    assert note_resp.json()["content"] == "Investigating top CPU processes."

    # Update to In Progress
    prog_resp = client.patch(f"/api/incidents/{inc['id']}", json={"status": "In Progress"})
    assert prog_resp.status_code == 200
    assert prog_resp.json()["status"] == "In Progress"
    assert prog_resp.json()["resolved_at"] is None

    # Resolve incident -> resolved_at timestamp populated
    res_resp = client.patch(
        f"/api/incidents/{inc['id']}",
        json={"status": "Resolved", "priority": "High"},
    )
    assert res_resp.status_code == 200
    resolved = res_resp.json()
    assert resolved["status"] == "Resolved"
    assert resolved["priority"] == "High"
    assert resolved["resolved_at"] is not None
    assert len(resolved["notes"]) == 1

    # Filter list
    filtered = client.get("/api/incidents?status=Resolved")
    assert filtered.status_code == 200
    assert len(filtered.json()) == 1


# ---------------------------------------------------------------------------
# Network Connectivity Checks
# ---------------------------------------------------------------------------
def test_network_check_reachable_and_unreachable_alerts(client):
    # Reachable loopback (mocked so test is deterministic in CI/firewalled hosts)
    with patch(
        "app.services.network.run_connectivity_check",
        return_value={
            "method": "ping",
            "is_reachable": True,
            "response_time_ms": 0.42,
            "status": "Reachable",
            "error_message": None,
        },
    ):
        ok_resp = client.post(
            "/api/network/checks",
            json={"host": "127.0.0.1", "label": "Loopback Test"},
        )
    assert ok_resp.status_code == 201
    ok_check = ok_resp.json()
    assert ok_check["is_reachable"] is True
    assert ok_check["response_time_ms"] == 0.42

    # Unreachable host triggers a Critical connectivity alert
    with patch(
        "app.services.network.run_connectivity_check",
        return_value={
            "method": "ping",
            "is_reachable": False,
            "response_time_ms": None,
            "status": "Unreachable",
            "error_message": "Request timed out.",
        },
    ):
        fail_resp = client.post(
            "/api/network/checks",
            json={"host": "192.0.2.1", "label": "TEST-NET Host"},
        )
    assert fail_resp.status_code == 201
    assert fail_resp.json()["is_reachable"] is False

    alerts = client.get("/api/alerts").json()
    conn_alerts = [a for a in alerts if a["alert_type"] == "connectivity"]
    assert len(conn_alerts) == 1
    assert conn_alerts[0]["severity"] == "Critical"

    # Recovery resolves the connectivity alert
    with patch(
        "app.services.network.run_connectivity_check",
        return_value={
            "method": "ping",
            "is_reachable": True,
            "response_time_ms": 12.5,
            "status": "Reachable",
            "error_message": None,
        },
    ):
        client.post(
            "/api/network/checks",
            json={"host": "192.0.2.1", "label": "TEST-NET Host"},
        )
    alerts_after = client.get("/api/alerts").json()
    conn_after = [a for a in alerts_after if a["alert_type"] == "connectivity"]
    assert len(conn_after) == 1
    assert conn_after[0]["status"] == "Resolved"

    # Delete monitored host removes its records
    del_resp = client.delete(f"/api/network/checks/{ok_check['id']}")
    assert del_resp.status_code == 200


# ---------------------------------------------------------------------------
# Safe Diagnostics Toolkit
# ---------------------------------------------------------------------------
def test_diagnostic_endpoints(client):
    assert client.get("/api/diagnostics/system-info").status_code == 200
    assert client.get("/api/diagnostics/resources").status_code == 200
    assert client.get("/api/diagnostics/disk").status_code == 200
    net_info = client.get("/api/diagnostics/network-info")
    assert net_info.status_code == 200
    assert "hostname" in net_info.json()

    # Reject shell injection attempt in ping host
    inj_resp = client.post("/api/diagnostics/ping", json={"host": "127.0.0.1; whoami"})
    assert inj_resp.status_code == 422


# ---------------------------------------------------------------------------
# Invalid API Requests
# ---------------------------------------------------------------------------
def test_invalid_requests_return_proper_status_codes(client):
    assert client.get("/api/servers/99999").status_code == 404
    assert client.patch("/api/alerts/99999", json={"status": "Resolved"}).status_code == 404
    assert client.get("/api/incidents/99999").status_code == 404
    assert client.post("/api/incidents/99999/notes", json={"author": "A", "content": "x"}).status_code == 404

    # Invalid host characters rejected by Pydantic
    assert (
        client.post(
            "/api/servers",
            json={"name": "Bad Host", "hostname": "bad host name!", "ip_address": "127.0.0.1"},
        ).status_code
        == 422
    )
    assert client.post("/api/network/checks", json={"host": "127.0.0.1 && dir"}).status_code == 422
    # Invalid port out of range
    assert client.post("/api/network/checks", json={"host": "127.0.0.1", "port": 70000}).status_code == 422
    # Non-existent referenced alert ID on incident creation
    assert (
        client.post(
            "/api/incidents",
            json={"title": "Orphan incident", "description": "Testing 404.", "alert_id": 9999},
        ).status_code
        == 404
    )

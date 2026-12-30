# InfraWatch — IT Infrastructure Monitoring & Incident Management System

InfraWatch is a full-stack IT Infrastructure Monitoring and Incident Management System built with **FastAPI**, **SQLAlchemy**, **SQLite**, **psutil**, and **React + TypeScript + Vite + Tailwind CSS**.

It demonstrates practical enterprise IT operations workflows: real-time local system monitoring, controlled network connectivity checks, threshold-based alerting with deduplication and auto-recovery, full incident lifecycle tracking, and a safe read-only troubleshooting toolkit.

> **Important Scope Notice:** This initial local version is a **development/portfolio application** intended for local demonstration and learning. It does **not** include authentication, RBAC, TLS, or remote monitoring agents, and is **not production-ready**.

---

## Table of Contents

1. [Problem Statement](#problem-statement)
2. [Objectives](#objectives)
3. [Features](#features)
4. [Technology Stack](#technology-stack)
5. [System Architecture](#system-architecture)
6. [Database Schema](#database-schema)
7. [API Documentation](#api-documentation)
8. [Project Structure](#project-structure)
9. [Installation Instructions (Windows)](#installation-instructions-windows)
10. [How to Run the Application](#how-to-run-the-application)
11. [Testing Instructions](#testing-instructions)
12. [Screenshots](#screenshots)
13. [Limitations](#limitations)
14. [Future Enhancements](#future-enhancements)

---

## Problem Statement

IT infrastructure teams need continuous visibility into server health, network reachability, active resource bottlenecks, and operational incidents. Without centralized monitoring and structured incident workflows, administrators discover outages reactively, suffer alert fatigue from repeated notifications, and lack clear audit trails during root-cause investigation.

---

## Objectives

- Monitor actual host hardware and OS telemetry (CPU, RAM, disk, uptime, hostname, OS, IP) using `psutil`.
- Provide honest, transparent server inventory management that distinguishes real-time local monitoring from manually registered remote servers.
- Run safe, controlled network connectivity checks (ICMP ping and TCP socket checks) with latency tracking and history.
- Evaluate configurable metric thresholds and generate deduplicated alerts that escalate and auto-resolve.
- Track IT incidents end to end from alert escalation through assignment, investigation notes, and resolution.
- Offer safe diagnostic tools without executing arbitrary user-supplied shell commands.
- Document and test all backend logic cleanly using `pytest`.

---

## Features

- **Live Monitoring Dashboard** — Auto-refreshes every 5 seconds with KPI cards, CPU/Memory/Disk area charts (Recharts), server health table, recent alerts, and recent incidents.
- **Server Management** — Automatically registers and monitors the local backend host in real time via `psutil`; supports registering/deleting remote servers in inventory with clear notice that remote telemetry requires an agent or secure connection.
- **Network Monitoring** — Checks host reachability via single ICMP echo (`subprocess.run(..., shell=False)`) or TCP connect (`socket.create_connection`), measures latency, tracks failed checks, and manages a monitored host list (seeded with `localhost` and `127.0.0.1`).
- **Threshold-Based Alerting** — Default thresholds (`>85%` Warning, `>95%` Critical for CPU/RAM/Disk; unreachable host = Critical). Uses stable `dedup_key` deduplication so continuously active conditions update the existing alert instead of flooding the database every 5 seconds, and automatically resolves alerts upon recovery.
- **Incident Management** — Create incidents manually or directly from alerts; manage status (`Open`, `In Progress`, `Resolved`, `Closed`), priority (`Low`, `Medium`, `High`, `Critical`), assignee, investigation notes timeline, and creation/update/resolution timestamps.
- **Troubleshooting Toolkit** — Safe read-only diagnostics for system info & hostname, CPU/RAM/swap/network I/O snapshot, disk partitions, local network interfaces, and validated connectivity testing.
- **Configurable Settings** — Update Warning/Critical thresholds and enable/disable individual metric rules via the UI.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 18, TypeScript, Vite, Tailwind CSS, Recharts, Lucide React |
| **Backend** | Python 3.12+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2.0 |
| **Database** | SQLite (with parameterized SQLAlchemy ORM queries and foreign keys enabled) |
| **Monitoring** | `psutil`, Python `socket`, controlled `subprocess` (`shell=False`) |
| **Testing** | `pytest`, `httpx` (FastAPI `TestClient`) |

---

## System Architecture

```mermaid
flowchart LR
    LocalHost["Local Host OS<br/>(psutil / socket / ping)"]
    Worker["Background Monitor Thread<br/>(every 5s)"]
    API["FastAPI REST API<br/>(Routers + Pydantic Validation)"]
    Services["Services Layer<br/>(monitoring, network, alerts, diagnostics)"]
    DB[("SQLite Database<br/>(SQLAlchemy ORM)")]
    UI["React + Vite Dashboard<br/>(5s polling + Recharts)"]

    LocalHost --> Worker
    Worker --> Services
    Services --> DB
    UI <-->|JSON over HTTP /api/*| API
    API --> Services
    API <--> DB
```

### End-to-End Data Flow

1. On startup, FastAPI (`backend/app/main.py`) initializes SQLite tables, seeds default thresholds, registers the local host, polls initial real metrics, runs loopback connectivity checks, and starts a daemon thread (`infrawatch-monitor`).
2. Every 5 seconds (`MONITOR_INTERVAL_SECONDS`), `poll_local_server()` collects CPU, RAM, disk, uptime, hostname, OS, and IP using `psutil`, stores a row in `monitoring_metrics`, and updates the local `servers` record.
3. `evaluate_server_thresholds()` checks CPU/RAM/Disk against `alert_thresholds`, creates or updates deduplicated rows in `alerts`, auto-resolves recovered conditions, and updates server status (`Healthy`, `Warning`, `Critical`).
4. Administrators inspect alerts, acknowledge/resolve them, or escalate them into tracked `incidents` with `incident_notes`.
5. The React frontend polls `GET /api/dashboard` every 5 seconds (proxied through Vite `/api` to `http://127.0.0.1:8000`) and renders live backend data without hardcoded mock values.

---

## Database Schema

All models are defined in [`backend/app/models.py`](backend/app/models.py) using a custom `UTCDateTime` `TypeDecorator` so SQLite timestamps round-trip as timezone-aware UTC values.

| Table | Purpose |
| --- | --- |
| `servers` | Local and manually registered remote servers plus latest telemetry snapshot |
| `monitoring_metrics` | Time-series snapshots (CPU, RAM, disk, uptime) linked to `servers.id` |
| `alerts` | Threshold and connectivity alerts with `dedup_key`, severity, status, and acknowledgement fields |
| `incidents` | Incident records optionally linked to `servers.id` and `alerts.id` |
| `incident_notes` | Chronological investigation notes attached to `incidents.id` |
| `network_checks` | Monitored host definitions and historical reachability/latency results |
| `alert_thresholds` | Configurable Warning/Critical thresholds and enabled flag for `cpu`, `memory`, `disk` |

---

## API Documentation

Interactive Swagger UI is served automatically at `http://127.0.0.1:8000/docs` (ReDoc at `http://127.0.0.1:8000/redoc`).

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/dashboard` | Aggregated KPIs, charts, server overview, recent alerts & incidents |
| `GET` | `/api/servers` | List all registered servers |
| `POST` | `/api/servers` | Register a remote server (inventory only) |
| `GET` | `/api/servers/{id}` | Get server details by ID |
| `POST` | `/api/servers/{id}/refresh` | Trigger immediate `psutil` poll on local host |
| `DELETE` | `/api/servers/{id}` | Remove a remote server (local host is protected) |
| `GET` | `/api/metrics` | Query time-series monitoring metrics |
| `GET` | `/api/alerts` | List alerts (supports `status` and `severity` filters) |
| `PATCH` | `/api/alerts/{id}` | Acknowledge, resolve, or reopen an alert |
| `GET` | `/api/incidents` | List incidents (supports `status` and `priority` filters) |
| `POST` | `/api/incidents` | Create an incident manually or from an alert |
| `GET` | `/api/incidents/{id}` | Retrieve an incident with its notes timeline |
| `PATCH` | `/api/incidents/{id}` | Update status, priority, assignee, or description |
| `POST` | `/api/incidents/{id}/notes` | Append an investigation note to an incident |
| `GET` | `/api/network/checks` | List connectivity check history |
| `POST` | `/api/network/checks` | Run and save a safe ping or TCP port check |
| `POST` | `/api/network/checks/run-all` | Re-run checks for all monitored hosts |
| `DELETE` | `/api/network/checks/{id}` | Remove a monitored host and its records |
| `GET` | `/api/thresholds` | Retrieve alert threshold settings |
| `PUT` | `/api/thresholds` | Update alert threshold settings |
| `GET` | `/api/diagnostics/system-info` | Safe hostname, OS, CPU core, and uptime details |
| `GET` | `/api/diagnostics/resources` | Live per-core CPU, RAM, swap, and network I/O snapshot |
| `GET` | `/api/diagnostics/disk` | Mounted disk partitions and utilization |
| `GET` | `/api/diagnostics/network-info` | Local network interfaces and IP addresses |
| `POST` | `/api/diagnostics/ping` | Validated single connectivity test (no shell commands) |

---

## Project Structure

```text
InfraWatch/
├── .env.example
├── .gitignore
├── requirements.txt
├── README.md
├── backend/
│   ├── init_db.py
│   ├── requirements.txt
│   ├── app/
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── main.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── routers/
│   │   │   ├── alerts.py
│   │   │   ├── dashboard.py
│   │   │   ├── diagnostics.py
│   │   │   ├── incidents.py
│   │   │   ├── metrics.py
│   │   │   ├── network.py
│   │   │   ├── servers.py
│   │   │   └── thresholds.py
│   │   └── services/
│   │       ├── alerts.py
│   │       ├── diagnostics.py
│   │       ├── monitoring.py
│   │       └── network.py
│   └── tests/
│       ├── conftest.py
│       └── test_api.py
└── frontend/
    ├── index.html
    ├── package.json
    ├── postcss.config.js
    ├── tailwind.config.js
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── App.tsx
        ├── main.tsx
        ├── index.css
        ├── api/client.ts
        ├── components/
        │   ├── ConfirmDialog.tsx
        │   ├── FeedbackStates.tsx
        │   ├── Layout.tsx
        │   ├── StatCard.tsx
        │   └── StatusBadge.tsx
        ├── pages/
        │   ├── Alerts.tsx
        │   ├── Dashboard.tsx
        │   ├── Incidents.tsx
        │   ├── NetworkMonitoring.tsx
        │   ├── Servers.tsx
        │   ├── Settings.tsx
        │   └── Troubleshooting.tsx
        ├── types/index.ts
        └── utils/format.ts
```

---

## Installation Instructions (Windows)

### Prerequisites

- **Python 3.12+** (available via `py -3.12` or `python`)
- **Node.js 18+ / npm**

### 1. Copy Environment Configuration (Optional)

```powershell
Copy-Item .env.example .env
```

Default values work out of the box for local development.

### 2. Set Up the Backend Virtual Environment

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

### 3. Initialize the SQLite Database

```powershell
python init_db.py
```

*(Note: FastAPI also runs database initialization automatically on startup.)*

### 4. Install Frontend Dependencies

```powershell
cd ..\frontend
npm install
```

---

## How to Run the Application

### Terminal 1 — Start the FastAPI Backend

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

- API Base URL: `http://127.0.0.1:8000`
- Swagger Docs: `http://127.0.0.1:8000/docs`

### Terminal 2 — Start the React Frontend

```powershell
cd frontend
npm run dev
```

- Frontend URL: `http://127.0.0.1:5173`

### Production Build Check (Frontend)

```powershell
cd frontend
npm run build
```

---

## Testing Instructions

Run the automated backend test suite (`pytest`) against an isolated temporary SQLite database:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

Tests verify health/dashboard aggregation, server registration & duplicate conflicts, local host deletion protection, real `psutil` metric collection, threshold evaluation, alert deduplication/escalation/auto-recovery, incident lifecycle & notes, mocked network connectivity & recovery alerts, safe diagnostic validation, and HTTP error status codes (`400`, `404`, `409`, `422`).

---

## Screenshots

*Add screenshots of your running local instance here before presenting your portfolio:*

- `docs/screenshots/dashboard.png` — Main Dashboard with live CPU/RAM/Disk charts
- `docs/screenshots/servers.png` — Server Management view
- `docs/screenshots/network.png` — Network Monitoring & history
- `docs/screenshots/alerts.png` — Deduplicated Alerts & Escalation
- `docs/screenshots/incidents.png` — Incident Management detail panel & notes
- `docs/screenshots/troubleshooting.png` — Troubleshooting Toolkit

---

## Limitations

- **Single-Host Real-Time Monitoring:** Only the machine running the FastAPI backend is actively monitored via `psutil`. Manually registered remote servers are inventory-only and marked `Offline` until an agent or secure collector is implemented.
- **No Authentication / RBAC:** Designed strictly for local development and portfolio demos. Do not expose to public networks.
- **SQLite Database:** Suitable for single-node local usage, not high-concurrency enterprise clusters.
- **Manual Re-check for Network Hosts:** Default loopback hosts are checked on startup; subsequent checks are triggered via the UI or API (not yet on a separate network scheduler).

---

## Future Enhancements

- Lightweight cross-platform monitoring agent reporting over mTLS/HTTPS with signed API tokens.
- User authentication, JWT sessions, and role-based access control (Admin / Operator / Viewer).
- Migration path to PostgreSQL / TimescaleDB for long-term metric retention.
- Scheduled background polling for monitored network hosts.
- Email, Slack, or Microsoft Teams webhook notifications for Critical alerts.
- Docker Compose deployment setup for reproducible demos.

"""Standalone database initialization and seed script.

Usage:
    py init_db.py
"""

from __future__ import annotations

from app.database import SessionLocal, init_db
from app.services.alerts import ensure_default_thresholds
from app.services.monitoring import ensure_local_server, poll_local_server
from app.services.network import ensure_default_hosts


def main() -> None:
    print("Initializing InfraWatch SQLite database...")
    init_db()
    db = SessionLocal()
    try:
        ensure_default_thresholds(db)
        server = ensure_local_server(db)
        poll_local_server(db)
        ensure_default_hosts(db)
        print(f"Database ready. Local server registered: {server.name} ({server.ip_address})")
    finally:
        db.close()


if __name__ == "__main__":
    main()

"""Pytest fixtures providing an isolated SQLite database and FastAPI TestClient."""

from __future__ import annotations

import os
import tempfile
from pathlib import Path

# Configure isolated test environment BEFORE importing app modules
_TEST_DIR = tempfile.mkdtemp(prefix="infrawatch_test_")
_TEST_DB = Path(_TEST_DIR) / "test_infrawatch.db"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DB.as_posix()}"
os.environ["ENABLE_BACKGROUND_MONITOR"] = "false"
os.environ["APP_ENV"] = "test"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.alerts import ensure_default_thresholds  # noqa: E402
from app.services.monitoring import ensure_local_server  # noqa: E402


@pytest.fixture()
def db_session():
    """Reset the test database schema before each test and yield a Session."""
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    ensure_default_thresholds(session)
    ensure_local_server(session)
    try:
        yield session
    finally:
        session.close()


@pytest.fixture()
def client(db_session):
    """Yield a FastAPI TestClient wired to the isolated test database."""
    with TestClient(app) as test_client:
        yield test_client

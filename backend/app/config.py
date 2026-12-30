"""Environment-based application configuration for InfraWatch."""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv

# Load .env from project root or backend directory if present
ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(ROOT_DIR / ".env")
load_dotenv(BACKEND_DIR / ".env")


def _parse_origins(raw: str) -> list[str]:
    origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
    return origins or ["http://localhost:5173", "http://127.0.0.1:5173"]


@dataclass(frozen=True)
class Settings:
    app_name: str = os.getenv("APP_NAME", "InfraWatch")
    app_env: str = os.getenv("APP_ENV", "development")
    database_url: str = os.getenv(
        "DATABASE_URL",
        f"sqlite:///{(BACKEND_DIR / 'infrawatch.db').as_posix()}",
    )
    cors_origins: list[str] = field(
        default_factory=lambda: _parse_origins(
            os.getenv(
                "CORS_ORIGINS",
                "http://localhost:5173,http://127.0.0.1:5173",
            )
        )
    )
    monitor_interval_seconds: int = max(
        2, int(os.getenv("MONITOR_INTERVAL_SECONDS", "5"))
    )
    max_metrics_per_server: int = max(
        60, int(os.getenv("MAX_METRICS_PER_SERVER", "720"))
    )
    default_cpu_warning: float = float(os.getenv("DEFAULT_CPU_WARNING", "85"))
    default_cpu_critical: float = float(os.getenv("DEFAULT_CPU_CRITICAL", "95"))
    default_memory_warning: float = float(os.getenv("DEFAULT_MEMORY_WARNING", "85"))
    default_memory_critical: float = float(os.getenv("DEFAULT_MEMORY_CRITICAL", "95"))
    default_disk_warning: float = float(os.getenv("DEFAULT_DISK_WARNING", "85"))
    default_disk_critical: float = float(os.getenv("DEFAULT_DISK_CRITICAL", "95"))
    network_check_timeout_seconds: float = max(
        0.5, min(5.0, float(os.getenv("NETWORK_CHECK_TIMEOUT_SECONDS", "2.0")))
    )
    enable_background_monitor: bool = (
        os.getenv("ENABLE_BACKGROUND_MONITOR", "true").lower() != "false"
    )


settings = Settings()

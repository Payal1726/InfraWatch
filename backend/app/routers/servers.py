"""Server inventory and real-time local monitoring endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Server
from app.schemas import ServerCreate, ServerResponse
from app.services.monitoring import poll_local_server

router = APIRouter(prefix="/api/servers", tags=["Servers"])


@router.get("", response_model=list[ServerResponse])
def list_servers(db: Session = Depends(get_db)) -> list[Server]:
    return list(
        db.scalars(select(Server).order_by(Server.server_type.asc(), Server.id.asc())).all()
    )


@router.post("", response_model=ServerResponse, status_code=status.HTTP_201_CREATED)
def register_server(payload: ServerCreate, db: Session = Depends(get_db)) -> Server:
    existing = db.scalar(select(Server).where(Server.name == payload.name))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A server named '{payload.name}' is already registered.",
        )

    # Manually registered remote servers do NOT have an active monitoring agent
    server = Server(
        name=payload.name,
        hostname=payload.hostname,
        ip_address=payload.ip_address,
        operating_system=payload.operating_system or "Unknown",
        environment=payload.environment,
        server_type="remote",
        monitoring_enabled=False,
        status="Offline",
        notes=payload.notes
        or "Remote monitoring agent is not configured. Registering this server adds it to inventory only.",
    )
    db.add(server)
    db.commit()
    db.refresh(server)
    return server


@router.get("/{server_id}", response_model=ServerResponse)
def get_server(server_id: int, db: Session = Depends(get_db)) -> Server:
    server = db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Server with ID {server_id} was not found.",
        )
    return server


@router.post("/{server_id}/refresh", response_model=ServerResponse)
def refresh_server_metrics(server_id: int, db: Session = Depends(get_db)) -> Server:
    server = db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Server with ID {server_id} was not found.",
        )
    if server.server_type != "local" or not server.monitoring_enabled:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Real-time metric collection is only available for the local host. Remote servers require a configured monitoring agent.",
        )
    return poll_local_server(db)


@router.delete("/{server_id}", status_code=status.HTTP_200_OK)
def delete_server(server_id: int, db: Session = Depends(get_db)) -> dict:
    server = db.get(Server, server_id)
    if not server:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Server with ID {server_id} was not found.",
        )
    if server.server_type == "local":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="The local host running the backend cannot be deleted.",
        )
    name = server.name
    db.delete(server)
    db.commit()
    return {"message": f"Server '{name}' removed.", "deleted_id": server_id}

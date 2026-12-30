"""IT Incident Management CRUD and investigation notes endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Alert, Incident, IncidentNote, Server, utcnow
from app.schemas import (
    IncidentCreate,
    IncidentNoteCreate,
    IncidentNoteResponse,
    IncidentResponse,
    IncidentUpdate,
)

router = APIRouter(prefix="/api/incidents", tags=["Incidents"])


def _to_response(incident: Incident) -> IncidentResponse:
    return IncidentResponse(
        id=incident.id,
        title=incident.title,
        description=incident.description,
        server_id=incident.server_id,
        server_name=incident.server.name if incident.server else None,
        alert_id=incident.alert_id,
        priority=incident.priority,
        status=incident.status,
        assigned_to=incident.assigned_to,
        created_at=incident.created_at,
        updated_at=incident.updated_at,
        resolved_at=incident.resolved_at,
        notes=[IncidentNoteResponse.model_validate(n) for n in incident.notes],
    )


def _load_incident(db: Session, incident_id: int) -> Incident:
    stmt = (
        select(Incident)
        .options(selectinload(Incident.notes), selectinload(Incident.server))
        .where(Incident.id == incident_id)
    )
    incident = db.scalar(stmt)
    if not incident:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident with ID {incident_id} was not found.",
        )
    return incident


@router.get("", response_model=list[IncidentResponse])
def list_incidents(
    status_filter: str | None = Query(default=None, alias="status"),
    priority: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[IncidentResponse]:
    stmt = (
        select(Incident)
        .options(selectinload(Incident.notes), selectinload(Incident.server))
        .order_by(Incident.updated_at.desc())
    )
    if status_filter:
        stmt = stmt.where(Incident.status == status_filter)
    if priority:
        stmt = stmt.where(Incident.priority == priority)
    incidents = db.scalars(stmt).all()
    return [_to_response(inc) for inc in incidents]


@router.post("", response_model=IncidentResponse, status_code=status.HTTP_201_CREATED)
def create_incident(
    payload: IncidentCreate,
    db: Session = Depends(get_db),
) -> IncidentResponse:
    if payload.server_id is not None and db.get(Server, payload.server_id) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Referenced server ID {payload.server_id} was not found.",
        )
    server_id = payload.server_id
    if payload.alert_id is not None:
        alert = db.get(Alert, payload.alert_id)
        if alert is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Referenced alert ID {payload.alert_id} was not found.",
            )
        if server_id is None and alert.server_id is not None:
            server_id = alert.server_id

    now = utcnow()
    incident = Incident(
        title=payload.title,
        description=payload.description,
        server_id=server_id,
        alert_id=payload.alert_id,
        priority=payload.priority,
        status="Open",
        assigned_to=payload.assigned_to.strip() if payload.assigned_to else None,
        created_at=now,
        updated_at=now,
    )
    db.add(incident)
    db.commit()
    return _to_response(_load_incident(db, incident.id))


@router.get("/{incident_id}", response_model=IncidentResponse)
def get_incident(incident_id: int, db: Session = Depends(get_db)) -> IncidentResponse:
    return _to_response(_load_incident(db, incident_id))


@router.patch("/{incident_id}", response_model=IncidentResponse)
def update_incident(
    incident_id: int,
    payload: IncidentUpdate,
    db: Session = Depends(get_db),
) -> IncidentResponse:
    incident = _load_incident(db, incident_id)
    now = utcnow()

    if payload.title is not None:
        incident.title = payload.title.strip()
    if payload.description is not None:
        incident.description = payload.description.strip()
    if payload.priority is not None:
        incident.priority = payload.priority
    if payload.assigned_to is not None:
        incident.assigned_to = payload.assigned_to.strip() or None
    if payload.status is not None:
        incident.status = payload.status
        if payload.status in ("Resolved", "Closed"):
            if incident.resolved_at is None:
                incident.resolved_at = now
        else:
            incident.resolved_at = None

    incident.updated_at = now
    db.commit()
    return _to_response(_load_incident(db, incident_id))


@router.post(
    "/{incident_id}/notes",
    response_model=IncidentNoteResponse,
    status_code=status.HTTP_201_CREATED,
)
def add_incident_note(
    incident_id: int,
    payload: IncidentNoteCreate,
    db: Session = Depends(get_db),
) -> IncidentNote:
    incident = db.get(Incident, incident_id)
    if not incident:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Incident with ID {incident_id} was not found.",
        )

    now = utcnow()
    note = IncidentNote(
        incident_id=incident.id,
        author=payload.author,
        content=payload.content,
        created_at=now,
    )
    incident.updated_at = now
    db.add(note)
    db.commit()
    db.refresh(note)
    return note

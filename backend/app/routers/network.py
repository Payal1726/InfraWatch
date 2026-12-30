"""Network connectivity checks and monitored host endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import NetworkCheck
from app.schemas import NetworkCheckCreate, NetworkCheckResponse
from app.services.network import get_distinct_monitored_hosts, perform_and_save_check

router = APIRouter(prefix="/api/network", tags=["Network"])


@router.get("/checks", response_model=list[NetworkCheckResponse])
def list_network_checks(
    limit: int = Query(default=100, ge=1, le=500),
    host: str | None = Query(default=None),
    reachable: bool | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[NetworkCheck]:
    stmt = select(NetworkCheck)
    if host:
        stmt = stmt.where(NetworkCheck.host == host)
    if reachable is not None:
        stmt = stmt.where(NetworkCheck.is_reachable.is_(reachable))
    stmt = stmt.order_by(NetworkCheck.checked_at.desc()).limit(limit)
    return list(db.scalars(stmt).all())


@router.post(
    "/checks",
    response_model=NetworkCheckResponse,
    status_code=status.HTTP_201_CREATED,
)
def run_network_check(
    payload: NetworkCheckCreate,
    db: Session = Depends(get_db),
) -> NetworkCheck:
    return perform_and_save_check(
        db,
        host=payload.host,
        label=payload.label,
        port=payload.port,
        is_monitored_host=payload.is_monitored_host,
    )


@router.post("/checks/run-all", response_model=list[NetworkCheckResponse])
def run_all_monitored_checks(db: Session = Depends(get_db)) -> list[NetworkCheck]:
    targets = get_distinct_monitored_hosts(db)
    results = []
    for host, label, port in targets:
        results.append(
            perform_and_save_check(
                db,
                host=host,
                label=label,
                port=port,
                is_monitored_host=True,
            )
        )
    return results


@router.delete("/checks/{check_id}", status_code=status.HTTP_200_OK)
def delete_network_check(check_id: int, db: Session = Depends(get_db)) -> dict:
    record = db.get(NetworkCheck, check_id)
    if not record:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Network check with ID {check_id} was not found.",
        )
    host = record.host
    port = record.port
    # Remove the check record and any sibling records for the same monitored target
    if record.is_monitored_host:
        stmt = delete(NetworkCheck).where(
            NetworkCheck.host == host,
            NetworkCheck.port == port if port is not None else NetworkCheck.port.is_(None),
        )
        db.execute(stmt)
    else:
        db.delete(record)
    db.commit()
    return {"message": f"Removed network host '{host}'.", "deleted_id": check_id}

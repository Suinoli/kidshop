from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import ImportBatch
from app.schemas import ImportBatchOut, ImportReport
from app.services import import_customers, import_products

router = APIRouter(prefix="/imports", tags=["imports"])


def _decode(upload: UploadFile) -> str:
    raw = upload.file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded file is empty")
    return raw.decode("utf-8-sig", errors="replace")


@router.post("/products", response_model=ImportReport)
def upload_products(
    file: UploadFile = File(...),
    shop_id: str = Query("s1"),
    dry_run: bool = Query(False),
    db: Session = Depends(get_db),
):
    content = _decode(file)
    try:
        return import_products(db, content, shop_id, file.filename or "", dry_run)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/customers", response_model=ImportReport)
def upload_customers(
    file: UploadFile = File(...),
    shop_id: str = Query("s1"),
    dry_run: bool = Query(False),
    db: Session = Depends(get_db),
):
    content = _decode(file)
    try:
        return import_customers(db, content, shop_id, file.filename or "", dry_run)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.get("", response_model=list[ImportBatchOut])
def list_batches(
    shop_id: str = Query("s1"),
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(ImportBatch)
            .where(ImportBatch.shop_id == shop_id)
            .order_by(ImportBatch.id.desc())
            .limit(limit)
        )
    )

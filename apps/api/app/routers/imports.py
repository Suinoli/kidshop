from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import Employee, ImportBatch
from app.schemas import ImportBatchOut, ImportReport
from app.services import import_customers, import_leads, import_products, import_sales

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


@router.post("/leads", response_model=ImportReport)
def upload_leads(
    file: UploadFile = File(...),
    shop_id: str = Query("s1"),
    dry_run: bool = Query(False),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(
            status_code=403, detail="Cannot import leads for another shop"
        )
    content = _decode(file)
    try:
        return import_leads(db, content, shop_id, file.filename or "", dry_run)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/sales", response_model=ImportReport)
def upload_sales(
    sales_file: UploadFile = File(...),
    items_file: UploadFile = File(...),
    shop_id: str = Query("s1"),
    dry_run: bool = Query(False),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(
            status_code=403, detail="Cannot import sales for another shop"
        )
    sales_content = _decode(sales_file)
    items_content = _decode(items_file)
    try:
        return import_sales(
            db,
            sales_content,
            items_content,
            shop_id,
            f"{sales_file.filename or ''} + {items_file.filename or ''}".strip(" + "),
            dry_run,
            employee_id=employee.id,
        )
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

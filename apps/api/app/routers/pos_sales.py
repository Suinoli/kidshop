from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.db import get_db
from app.deps import get_current_employee
from app.models import Customer, Employee, PosSale, PosSaleLine, Product, ProductVariant
from app.schemas import PosSaleCreate, PosSaleOut, PosSalePage

router = APIRouter(prefix="/pos-sales", tags=["pos-sales"])

MONEY = Decimal("0.01")


@router.post("", response_model=PosSaleOut, status_code=201)
def create_pos_sale(
    payload: PosSaleCreate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    subtotal = Decimal("0")
    prepared = []

    for item in payload.items:
        product = db.get(Product, item.product_id)
        if product is None or product.shop_id != employee.shop_id:
            raise HTTPException(
                status_code=400, detail="Product is not sold by this shop"
            )

        variant = db.scalar(
            select(ProductVariant).where(
                ProductVariant.product_id == product.id,
                ProductVariant.size == item.size,
            )
        )
        if variant is None:
            raise HTTPException(
                status_code=400, detail=f"Size {item.size} not found for {product.name}"
            )
        if variant.stock < item.qty:
            raise HTTPException(
                status_code=409,
                detail=f"Insufficient stock for {product.name} ({item.size}) — {variant.stock} left",
            )

        variant.stock -= item.qty
        unit_price = Decimal(product.unit_price)
        line_total = (unit_price * item.qty).quantize(MONEY)
        subtotal += line_total
        prepared.append(
            {
                "product_id": product.id,
                "variant_id": variant.id,
                "product_name": product.name,
                "size": variant.size,
                "qty": item.qty,
                "unit_price": unit_price,
                "line_total": line_total,
            }
        )

    subtotal = subtotal.quantize(MONEY)
    discount = min(Decimal(str(payload.discount)).quantize(MONEY), subtotal)
    tax = (
        (subtotal - discount) * Decimal(str(payload.tax_percent)) / Decimal("100")
    ).quantize(MONEY)
    total = (subtotal - discount + tax).quantize(MONEY)

    customer = None
    if payload.customer_id is not None:
        customer = db.get(Customer, payload.customer_id)
        if customer is None or customer.shop_id != employee.shop_id:
            raise HTTPException(status_code=400, detail="Customer is not in this shop")
        customer.orders += 1
        customer.visits += 1
        customer.total_spend = (Decimal(customer.total_spend) + total).quantize(MONEY)
        customer.last_visit = datetime.now(timezone.utc)

    sale = PosSale(
        reference="PENDING",
        shop_id=employee.shop_id,
        customer_id=payload.customer_id,
        subtotal=subtotal,
        discount=discount,
        tax=tax,
        total=total,
        payment_method=payload.payment_method,
        sold_by_employee_id=employee.id,
    )
    db.add(sale)
    db.flush()
    sale.reference = f"POS-{1000 + sale.id}"

    for line in prepared:
        db.add(PosSaleLine(sale_id=sale.id, **line))

    db.commit()
    db.refresh(sale)
    return sale


@router.get("", response_model=PosSalePage)
def list_pos_sales(
    shop_id: str = Query("s1"),
    date_from: date | None = Query(None, alias="from"),
    date_to: date | None = Query(None, alias="to"),
    limit: int = Query(50, ge=1, le=200),
    offset: int = Query(0, ge=0),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    conditions = [PosSale.shop_id == shop_id]
    if date_from is not None:
        conditions.append(func.date(PosSale.created_at) >= date_from)
    if date_to is not None:
        conditions.append(func.date(PosSale.created_at) <= date_to)

    total = db.scalar(select(func.count()).select_from(PosSale).where(*conditions)) or 0
    stmt = (
        select(PosSale)
        .where(*conditions)
        .options(selectinload(PosSale.lines), joinedload(PosSale.customer))
        .order_by(PosSale.created_at.desc(), PosSale.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return PosSalePage(
        items=list(db.scalars(stmt)),
        total=int(total),
        limit=limit,
        offset=offset,
    )

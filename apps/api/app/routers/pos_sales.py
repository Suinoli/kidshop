from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload, selectinload

from app.db import get_db
from app.deps import get_current_employee
from app.models import Customer, Employee, PosSale, PosSaleLine, Product, ProductVariant
from app.schemas import PosSaleCreate, PosSaleOut, PosSalePage
from app.services import inventory as inv
from app.services.inventory import default_location_id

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
    location_id = default_location_id(db, employee.shop_id)

    try:
        for item in payload.items:
            product = db.get(Product, item.product_id)
            if product is None or product.shop_id != employee.shop_id:
                raise HTTPException(
                    status_code=400, detail="Product is not sold by this shop"
                )
            if product.is_not_for_sale:
                raise HTTPException(
                    status_code=400,
                    detail=f"{product.name} is marked not for sale",
                )

            variant = db.scalar(
                select(ProductVariant).where(
                    ProductVariant.product_id == product.id,
                    ProductVariant.size == item.size,
                )
            )
            if variant is None:
                raise HTTPException(
                    status_code=400,
                    detail=f"Size {item.size} not found for {product.name}",
                )

            if location_id is not None:
                inv.ensure_stock(db, variant.id, location_id)

            # Atomic decrement prevents two concurrent sales from overselling.
            result = db.execute(
                update(ProductVariant)
                .where(
                    ProductVariant.id == variant.id,
                    ProductVariant.stock >= item.qty,
                )
                .values(stock=ProductVariant.stock - item.qty)
            )
            if result.rowcount != 1:
                raise HTTPException(
                    status_code=409,
                    detail=(f"Insufficient stock for {product.name} ({item.size})"),
                )

            if location_id is not None:
                inv.consume_sale(
                    db, variant.id, location_id, item.qty, actor_id=employee.id
                )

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
        discount_value = Decimal(
            str(
                payload.discount_value
                if payload.discount_value is not None
                else payload.discount
            )
        )
        if payload.discount_type == "percentage":
            discount = (
                subtotal * min(discount_value, Decimal("100")) / Decimal("100")
            ).quantize(MONEY)
        else:
            discount = min(discount_value, subtotal).quantize(MONEY)

        tax = (
            (subtotal - discount)
            * Decimal(str(max(payload.tax_percent, 0)))
            / Decimal("100")
        ).quantize(MONEY)
        total = (subtotal - discount + tax).quantize(MONEY)

        payments: list[dict] = []
        if payload.payments:
            for payment in payload.payments:
                amount = Decimal(str(payment.amount)).quantize(MONEY)
                if amount <= 0:
                    raise HTTPException(
                        status_code=400, detail="Payment amounts must be positive"
                    )
                payments.append({"method": payment.method, "amount": float(amount)})
            paid = sum(Decimal(str(item["amount"])) for item in payments)
            if abs(paid - total) > MONEY:
                raise HTTPException(
                    status_code=400,
                    detail=f"Payments ({paid}) must add up to the total ({total})",
                )
            payment_method = "Split" if len(payments) > 1 else payments[0]["method"]
        else:
            payment_method = payload.payment_method
            payments = [{"method": payment_method, "amount": float(total)}]

        if payload.customer_id is not None:
            customer = db.get(Customer, payload.customer_id)
            if customer is None or customer.shop_id != employee.shop_id:
                raise HTTPException(
                    status_code=400, detail="Customer is not in this shop"
                )
            # Atomic increments avoid lost updates between concurrent sales.
            db.execute(
                update(Customer)
                .where(Customer.id == customer.id)
                .values(
                    orders=Customer.orders + 1,
                    visits=Customer.visits + 1,
                    total_spend=Customer.total_spend + total,
                    last_visit=datetime.now(timezone.utc),
                )
            )
    except HTTPException:
        db.rollback()
        raise
    except inv.StockError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    sale = PosSale(
        reference="PENDING",
        shop_id=employee.shop_id,
        customer_id=payload.customer_id,
        subtotal=subtotal,
        discount=discount,
        discount_type=payload.discount_type,
        discount_value=discount_value,
        payments=payments,
        tax=tax,
        total=total,
        payment_method=payment_method,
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
    allowed = {"pos.billing", "orders.manage", "reports.view"}
    if not allowed.intersection(employee.permissions or []):
        raise HTTPException(status_code=403, detail="Missing permission to view orders")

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

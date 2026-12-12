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


def _money(value: object) -> Decimal:
    return Decimal(str(value)).quantize(MONEY)


def _discount_for(kind: str, value: Decimal, base: Decimal) -> Decimal:
    if kind == "percentage":
        return (base * min(value, Decimal("100")) / Decimal("100")).quantize(MONEY)
    return min(value, base).quantize(MONEY)


def _validate_customer(db: Session, shop_id: str, customer_id: int) -> Customer:
    customer = db.get(Customer, customer_id)
    if customer is None or customer.shop_id != shop_id:
        raise HTTPException(status_code=400, detail="Customer is not in this shop")
    return customer


def _prepare_lines(
    db: Session, shop_id: str, employee_id: int, items
) -> tuple[list[dict], Decimal, int | None]:
    """Validate line items and apply stock movements.

    Catalogue items decrement stock atomically. When a line allows overselling
    (out-of-stock items) only the available quantity is deducted, so stock ends
    at zero instead of going negative. Custom/free-text lines leave stock alone.
    """
    location_id = default_location_id(db, shop_id)
    prepared: list[dict] = []
    subtotal = Decimal("0")

    for item in items:
        size = (item.size or "One Size").strip() or "One Size"
        variant_id: int | None = None
        stock_qty = 0

        if item.product_id is None:
            name = (item.product_name or "").strip()
            unit_price = _money(item.unit_price if item.unit_price is not None else 0)
        else:
            product = db.get(Product, item.product_id)
            if product is None or product.shop_id != shop_id:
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
                    ProductVariant.size == size,
                )
            )
            if variant is None:
                raise HTTPException(
                    status_code=400,
                    detail=f"Size {size} not found for {product.name}",
                )

            name = product.name
            variant_id = variant.id
            unit_price = (
                _money(item.unit_price)
                if item.unit_price is not None
                else _money(product.unit_price)
            )

            available = max(int(variant.stock), 0)
            if available >= item.qty:
                stock_qty = item.qty
            elif item.allow_oversell:
                stock_qty = available
            else:
                raise HTTPException(
                    status_code=409,
                    detail=f"Insufficient stock for {product.name} ({size})",
                )

            if stock_qty > 0:
                if location_id is not None:
                    inv.ensure_stock(db, variant.id, location_id)
                    inv.consume_sale(
                        db, variant.id, location_id, stock_qty, actor_id=employee_id
                    )
                else:
                    result = db.execute(
                        update(ProductVariant)
                        .where(
                            ProductVariant.id == variant.id,
                            ProductVariant.stock >= stock_qty,
                        )
                        .values(stock=ProductVariant.stock - stock_qty)
                    )
                    if result.rowcount != 1:
                        raise HTTPException(
                            status_code=409,
                            detail=f"Insufficient stock for {product.name} ({size})",
                        )

        gross = (unit_price * item.qty).quantize(MONEY)
        line_discount = _discount_for(
            item.discount_type, _money(item.discount_value), gross
        )
        line_total = (gross - line_discount).quantize(MONEY)
        subtotal += line_total
        prepared.append(
            {
                "product_id": item.product_id,
                "variant_id": variant_id,
                "product_name": name,
                "size": size,
                "qty": item.qty,
                "unit_price": unit_price,
                "discount_type": item.discount_type,
                "discount_value": _money(item.discount_value),
                "discount": line_discount,
                "line_total": line_total,
                "stock_qty": stock_qty,
            }
        )

    return prepared, subtotal.quantize(MONEY), location_id


def _sale_totals(payload: PosSaleCreate, subtotal: Decimal) -> tuple:
    discount_value = _money(
        payload.discount_value
        if payload.discount_value is not None
        else payload.discount
    )
    discount = _discount_for(payload.discount_type, discount_value, subtotal)
    tax = (
        (subtotal - discount)
        * Decimal(str(max(payload.tax_percent, 0)))
        / Decimal("100")
    ).quantize(MONEY)
    total = (subtotal - discount + tax).quantize(MONEY)
    return discount_value, discount, tax, total


def _sale_payments(payload: PosSaleCreate, total: Decimal) -> tuple[list[dict], str]:
    if payload.payments:
        payments: list[dict] = []
        for payment in payload.payments:
            amount = _money(payment.amount)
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
        return payments, "Split" if len(payments) > 1 else payments[0]["method"]
    return [
        {"method": payload.payment_method, "amount": float(total)}
    ], payload.payment_method


def _restore_stock(
    db: Session, sale: PosSale, employee: Employee, location_id: int | None
) -> None:
    for line in sale.lines:
        if line.variant_id is None or not line.stock_qty:
            continue
        if location_id is not None:
            inv.receive(
                db,
                line.variant_id,
                location_id,
                line.stock_qty,
                actor_id=employee.id,
                reason=f"edit {sale.reference}",
            )
        else:
            db.execute(
                update(ProductVariant)
                .where(ProductVariant.id == line.variant_id)
                .values(stock=ProductVariant.stock + line.stock_qty)
            )


@router.post("", response_model=PosSaleOut, status_code=201)
def create_pos_sale(
    payload: PosSaleCreate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    try:
        prepared, subtotal, _location_id = _prepare_lines(
            db, employee.shop_id, employee.id, payload.items
        )
        discount_value, discount, tax, total = _sale_totals(payload, subtotal)
        payments, payment_method = _sale_payments(payload, total)

        if payload.customer_id is not None:
            customer = _validate_customer(db, employee.shop_id, payload.customer_id)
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
        sale_date=payload.sale_date or date.today(),
        note=(payload.note or "").strip(),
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


@router.put("/{sale_id}", response_model=PosSaleOut)
def update_pos_sale(
    sale_id: int,
    payload: PosSaleCreate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    sale = db.get(PosSale, sale_id)
    if sale is None:
        raise HTTPException(status_code=404, detail="Sale not found")
    if sale.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    old_total = _money(sale.total)
    old_customer_id = sale.customer_id
    location_id = default_location_id(db, employee.shop_id)

    try:
        # Return previously deducted stock before re-applying the edited lines.
        _restore_stock(db, sale, employee, location_id)
        for line in list(sale.lines):
            sale.lines.remove(line)
        db.flush()

        prepared, subtotal, _location_id = _prepare_lines(
            db, employee.shop_id, employee.id, payload.items
        )
        discount_value, discount, tax, total = _sale_totals(payload, subtotal)
        payments, payment_method = _sale_payments(payload, total)

        if payload.customer_id is not None:
            _validate_customer(db, employee.shop_id, payload.customer_id)

        # Keep lifetime spend consistent with the edited invoice total.
        if old_customer_id is not None:
            db.execute(
                update(Customer)
                .where(Customer.id == old_customer_id)
                .values(total_spend=Customer.total_spend - old_total)
            )
        if payload.customer_id is not None:
            db.execute(
                update(Customer)
                .where(Customer.id == payload.customer_id)
                .values(total_spend=Customer.total_spend + total)
            )

        sale.customer_id = payload.customer_id
        sale.subtotal = subtotal
        sale.discount = discount
        sale.discount_type = payload.discount_type
        sale.discount_value = discount_value
        sale.payments = payments
        sale.tax = tax
        sale.total = total
        sale.payment_method = payment_method
        sale.sale_date = payload.sale_date or sale.sale_date or date.today()
        sale.note = (payload.note or "").strip()

        for line in prepared:
            sale.lines.append(PosSaleLine(**line))
    except HTTPException:
        db.rollback()
        raise
    except inv.StockError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    db.commit()
    return db.scalar(
        select(PosSale)
        .where(PosSale.id == sale_id)
        .options(selectinload(PosSale.lines), joinedload(PosSale.customer))
    )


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
    # Business date (back-dated invoices use sale_date; legacy rows fall back
    # to the creation timestamp).
    sale_day = func.coalesce(PosSale.sale_date, func.date(PosSale.created_at))
    if date_from is not None:
        conditions.append(sale_day >= date_from)
    if date_to is not None:
        conditions.append(sale_day <= date_to)

    total = db.scalar(select(func.count()).select_from(PosSale).where(*conditions)) or 0
    total_value = (
        db.scalar(select(func.coalesce(func.sum(PosSale.total), 0)).where(*conditions))
        or 0
    )
    stmt = (
        select(PosSale)
        .where(*conditions)
        .options(selectinload(PosSale.lines), joinedload(PosSale.customer))
        .order_by(sale_day.desc(), PosSale.id.desc())
        .limit(limit)
        .offset(offset)
    )
    return PosSalePage(
        items=list(db.scalars(stmt)),
        total=int(total),
        total_value=float(total_value),
        limit=limit,
        offset=offset,
    )

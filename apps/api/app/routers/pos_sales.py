from datetime import date, datetime, timezone
from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session, joinedload, selectinload

from app.db import get_db
from app.deps import get_current_employee
from app.models import (
    Customer,
    Employee,
    PosSale,
    PosSaleLine,
    PosSetting,
    Product,
    ProductVariant,
    SalesTarget,
    TagDiscount,
)
from app.schemas import (
    PosSaleCreate,
    PosSaleOut,
    PosSalePage,
    SalesTargetIn,
    SalesTargetOut,
    TeamSalesSummaryOut,
)
from app.services import inventory as inv
from app.services.inventory import default_location_id
from app.services.tag_discounts import compute_tag_discounts

router = APIRouter(prefix="/pos-sales", tags=["pos-sales"])

MONEY = Decimal("0.01")


def _money(value: object) -> Decimal:
    return Decimal(str(value)).quantize(MONEY)


def _discount_for(kind: str, value: Decimal, base: Decimal) -> Decimal:
    if kind == "percentage":
        return (base * min(value, Decimal("100")) / Decimal("100")).quantize(MONEY)
    return min(value, base).quantize(MONEY)


def _validate_sales_person(db: Session, shop_id: str, employee_id: int) -> Employee:
    person = db.get(Employee, employee_id)
    if person is None or person.shop_id != shop_id:
        raise HTTPException(status_code=400, detail="Sales person is not in this shop")
    return person


def _validate_customer(db: Session, shop_id: str, customer_id: int) -> Customer:
    customer = db.get(Customer, customer_id)
    if customer is None or customer.shop_id != shop_id:
        raise HTTPException(status_code=400, detail="Customer is not in this shop")
    return customer


def _prepare_lines(
    db: Session,
    shop_id: str,
    employee_id: int,
    items,
    apply_stock: bool = True,
    fallback_tax_percent: Decimal = Decimal("0"),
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
        # Catalogue lines default to the product's tax rate; a line-level
        # override (or sale fallback for custom lines) is honoured.
        tax_percent = Decimal("0")
        # Tag names feed the auto-applied quantity offers (BOGO / tiers).
        tags: list[str] = []

        if item.product_id is None:
            name = (item.product_name or "").strip()
            unit_price = _money(item.unit_price if item.unit_price is not None else 0)
            tax_percent = (
                Decimal(str(item.tax_percent))
                if item.tax_percent is not None
                else fallback_tax_percent
            )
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
            effective_tax = (
                variant.tax_percent
                if variant.tax_percent is not None
                else product.tax_percent
            )
            tax_percent = (
                Decimal(str(item.tax_percent))
                if item.tax_percent is not None
                else Decimal(str(effective_tax or 0))
            )
            tags = [tag.name for tag in product.tags]
            # Price basis is the MRP: variant MRP overrides product MRP, which
            # falls back to the product unit price when neither is set.
            default_price = product.unit_price
            if variant.mrp is not None and variant.mrp > 0:
                default_price = variant.mrp
            elif product.mrp is not None and product.mrp > 0:
                default_price = product.mrp
            elif variant.unit_price is not None and variant.unit_price > 0:
                # Legacy imports keep size-specific prices on variants while
                # the product-level MRP stays empty.
                default_price = variant.unit_price
            unit_price = (
                _money(item.unit_price)
                if item.unit_price is not None
                else _money(default_price)
            )

            if apply_stock:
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
                "tags": tags,
                "tax_percent": tax_percent,
                "discount_type": item.discount_type,
                "discount_value": _money(item.discount_value),
                "discount": line_discount,
                "line_total": line_total,
                "stock_qty": stock_qty,
            }
        )

    return prepared, subtotal.quantize(MONEY), location_id


def _sale_tax_inclusive(db: Session, shop_id: str) -> bool:
    setting = db.scalar(select(PosSetting).where(PosSetting.shop_id == shop_id))
    return True if setting is None else bool(setting.tax_inclusive)


def _tax_for_lines(
    prepared: list[dict], subtotal: Decimal, discounted: Decimal, tax_inclusive: bool
) -> Decimal:
    """Compute tax across lines with their own rates."""
    tax = Decimal("0")
    if subtotal > 0 and discounted > 0:
        ratio = discounted / subtotal
        for line in prepared:
            rate = Decimal(str(max(line.get("tax_percent", 0), 0)))
            if rate <= 0:
                continue
            base = line["line_total"] * ratio
            if tax_inclusive:
                tax += base * rate / (Decimal("100") + rate)
            else:
                tax += base * rate / Decimal("100")
    return tax.quantize(MONEY)


def _tag_rules(db: Session, shop_id: str) -> list[TagDiscount]:
    return list(
        db.scalars(
            select(TagDiscount)
            .where(TagDiscount.shop_id == shop_id, TagDiscount.status == "active")
            .options(selectinload(TagDiscount.tag))
        )
    )


def _tag_discount_for(
    db: Session, shop_id: str, prepared: list[dict]
) -> tuple[Decimal, list[dict], Decimal]:
    """Return (tag_discount, applied_offers, gross) for the prepared lines."""
    lines = [
        {
            "qty": line["qty"],
            "unit_price": line["unit_price"],
            "tags": line.get("tags", []),
        }
        for line in prepared
        if line.get("product_id") is not None
    ]
    if not lines:
        return Decimal("0"), [], Decimal("0")
    total, applied = compute_tag_discounts(lines, _tag_rules(db, shop_id))
    gross = sum(
        (_money(line["unit_price"]) * int(line["qty"]) for line in lines), Decimal("0")
    )
    if total > gross:
        total = gross
    return total, applied, gross


def _sale_totals(
    payload: PosSaleCreate,
    prepared: list[dict],
    subtotal: Decimal,
    tax_inclusive: bool = True,
    tag_discount: Decimal = Decimal("0"),
) -> tuple:
    # Auto tag discount is applied first, then any manual order-level discount.
    tag_discount = min(max(tag_discount, Decimal("0")), subtotal)
    after_tag = (subtotal - tag_discount).quantize(MONEY)
    discount_value = _money(
        payload.discount_value
        if payload.discount_value is not None
        else payload.discount
    )
    discount = _discount_for(payload.discount_type, discount_value, after_tag)
    discounted = (after_tag - discount).quantize(MONEY)

    # Allocate the discounts proportionally across lines, then tax each line
    # with its own product rate. When tax is inclusive the line total already
    # contains tax, so the tax component is extracted from it.
    tax = _tax_for_lines(prepared, subtotal, discounted, tax_inclusive)
    total = discounted if tax_inclusive else (discounted + tax).quantize(MONEY)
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
    is_draft = payload.status == "draft"
    try:
        prepared, subtotal, _location_id = _prepare_lines(
            db,
            employee.shop_id,
            employee.id,
            payload.items,
            apply_stock=not is_draft,
            fallback_tax_percent=Decimal(str(payload.tax_percent or 0)),
        )
        tag_discount, tag_applied, _gross = _tag_discount_for(
            db, employee.shop_id, prepared
        )
        discount_value, discount, tax, total = _sale_totals(
            payload,
            prepared,
            subtotal,
            _sale_tax_inclusive(db, employee.shop_id),
            tag_discount,
        )
        if is_draft:
            payments, payment_method = [], payload.payment_method
        else:
            payments, payment_method = _sale_payments(payload, total)

        if payload.sales_employee_id is not None:
            _validate_sales_person(db, employee.shop_id, payload.sales_employee_id)

        if payload.customer_id is not None:
            customer = _validate_customer(db, employee.shop_id, payload.customer_id)
            if not is_draft:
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
        tag_discount=tag_discount,
        tag_discounts=tag_applied,
        payments=payments,
        tax=tax,
        total=total,
        payment_method=payment_method,
        sale_date=payload.sale_date or date.today(),
        note=(payload.note or "").strip(),
        status=payload.status,
        google_review_status=(
            "pending" if (not is_draft and payload.customer_id is not None) else "none"
        ),
        sold_by_employee_id=employee.id,
        sales_employee_id=payload.sales_employee_id or employee.id,
    )
    db.add(sale)
    db.flush()
    sale.reference = f"POS-{1000 + sale.id}"

    for line in prepared:
        db.add(
            PosSaleLine(
                sale_id=sale.id,
                **{k: v for k, v in line.items() if k not in ("tags",)},
            )
        )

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
    old_status = sale.status or "completed"
    new_status = payload.status
    location_id = default_location_id(db, employee.shop_id)

    try:
        # Completed sales hold stock; return it before re-applying edited lines.
        if old_status == "completed":
            _restore_stock(db, sale, employee, location_id)
        for line in list(sale.lines):
            sale.lines.remove(line)
        db.flush()

        prepared, subtotal, _location_id = _prepare_lines(
            db,
            employee.shop_id,
            employee.id,
            payload.items,
            apply_stock=(new_status == "completed"),
            fallback_tax_percent=Decimal(str(payload.tax_percent or 0)),
        )
        tag_discount, tag_applied, _gross = _tag_discount_for(
            db, employee.shop_id, prepared
        )
        discount_value, discount, tax, total = _sale_totals(
            payload,
            prepared,
            subtotal,
            _sale_tax_inclusive(db, employee.shop_id),
            tag_discount,
        )
        if new_status == "draft":
            payments, payment_method = [], payload.payment_method
        else:
            payments, payment_method = _sale_payments(payload, total)

        if payload.sales_employee_id is not None:
            _validate_sales_person(db, employee.shop_id, payload.sales_employee_id)
        if payload.customer_id is not None:
            _validate_customer(db, employee.shop_id, payload.customer_id)

        # Keep customer counters/spend consistent with the status transition.
        if old_status == "completed" and new_status == "draft":
            if old_customer_id is not None:
                db.execute(
                    update(Customer)
                    .where(Customer.id == old_customer_id)
                    .values(
                        orders=Customer.orders - 1,
                        visits=Customer.visits - 1,
                        total_spend=Customer.total_spend - old_total,
                    )
                )
        elif old_status == "completed" and new_status == "completed":
            if old_customer_id is not None and payload.customer_id == old_customer_id:
                db.execute(
                    update(Customer)
                    .where(Customer.id == old_customer_id)
                    .values(total_spend=Customer.total_spend - old_total + total)
                )
            else:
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
        elif old_status == "draft" and new_status == "completed":
            if payload.customer_id is not None:
                db.execute(
                    update(Customer)
                    .where(Customer.id == payload.customer_id)
                    .values(
                        orders=Customer.orders + 1,
                        visits=Customer.visits + 1,
                        total_spend=Customer.total_spend + total,
                        last_visit=datetime.now(timezone.utc),
                    )
                )

        sale.customer_id = payload.customer_id
        sale.subtotal = subtotal
        sale.discount = discount
        sale.discount_type = payload.discount_type
        sale.discount_value = discount_value
        sale.tag_discount = tag_discount
        sale.tag_discounts = tag_applied
        sale.payments = payments
        sale.tax = tax
        sale.total = total
        sale.payment_method = payment_method
        sale.sale_date = payload.sale_date or sale.sale_date or date.today()
        sale.note = (payload.note or "").strip()
        sale.status = new_status
        # Keep Google review tracking aligned with the customer + status.
        if new_status == "completed" and payload.customer_id is not None:
            if payload.customer_id != old_customer_id:
                sale.google_review_status = "pending"
                sale.google_review_requested_at = None
                sale.google_review_marked_at = None
                sale.google_review_note = ""
            elif (sale.google_review_status or "none") == "none":
                sale.google_review_status = "pending"
        elif new_status == "draft" or payload.customer_id is None:
            sale.google_review_status = "none"
            sale.google_review_requested_at = None
            sale.google_review_marked_at = None
            sale.google_review_note = ""
        sale.sales_employee_id = payload.sales_employee_id or sale.sales_employee_id

        for line in prepared:
            sale.lines.append(
                PosSaleLine(**{k: v for k, v in line.items() if k not in ("tags",)})
            )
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
        .options(
            selectinload(PosSale.lines),
            joinedload(PosSale.customer),
            joinedload(PosSale.sold_by),
            joinedload(PosSale.sales_person),
        )
    )


@router.delete("/{sale_id}", status_code=204)
def delete_pos_sale(
    sale_id: int,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Delete a draft bill. Completed sales keep their stock/customer history."""
    sale = db.get(PosSale, sale_id)
    if sale is None:
        raise HTTPException(status_code=404, detail="Sale not found")
    if sale.shop_id != employee.shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    if (sale.status or "completed") != "draft":
        raise HTTPException(
            status_code=400, detail="Only draft bills can be deleted"
        )
    db.delete(sale)
    db.commit()
    return None


@router.get("", response_model=PosSalePage)
def list_pos_sales(
    shop_id: str = Query("s1"),
    date_from: date | None = Query(None, alias="from"),
    date_to: date | None = Query(None, alias="to"),
    status: str | None = Query(None, pattern="^(draft|completed)$"),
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
    if status is not None:
        conditions.append(PosSale.status == status)

    total = db.scalar(select(func.count()).select_from(PosSale).where(*conditions)) or 0
    total_value = (
        db.scalar(select(func.coalesce(func.sum(PosSale.total), 0)).where(*conditions))
        or 0
    )
    stmt = (
        select(PosSale)
        .where(*conditions)
        .options(
            selectinload(PosSale.lines),
            joinedload(PosSale.customer),
            joinedload(PosSale.sold_by),
            joinedload(PosSale.sales_person),
        )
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


def _month_bounds(period: str) -> tuple[date, date]:
    try:
        year_text, month_text = period.split("-")
        year, month = int(year_text), int(month_text)
        start = date(year, month, 1)
    except (TypeError, ValueError) as exc:
        raise HTTPException(
            status_code=400, detail="period must be in YYYY-MM format"
        ) from exc
    if not 1 <= month <= 12:
        raise HTTPException(status_code=400, detail="period must be in YYYY-MM format")
    end = date(year + 1, 1, 1) if month == 12 else date(year, month + 1, 1)
    return start, end


@router.get("/team-summary", response_model=list[TeamSalesSummaryOut])
def team_sales_summary(
    shop_id: str = Query("s1"),
    period: str | None = Query(None, pattern=r"^\d{4}-\d{2}$"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Per-salesperson sales for a month (defaults to the current month)."""
    if employee.shop_id != shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")

    period = period or date.today().strftime("%Y-%m")
    start, end = _month_bounds(period)
    attribution = func.coalesce(PosSale.sales_employee_id, PosSale.sold_by_employee_id)
    sale_day = func.coalesce(PosSale.sale_date, func.date(PosSale.created_at))

    rows = db.execute(
        select(
            attribution,
            func.count(PosSale.id),
            func.coalesce(func.sum(PosSale.total), 0),
        )
        .where(
            PosSale.shop_id == shop_id,
            PosSale.status == "completed",
            sale_day >= start,
            sale_day < end,
        )
        .group_by(attribution)
    ).all()
    sales_by_id = {
        int(row[0]): (int(row[1]), float(row[2])) for row in rows if row[0] is not None
    }

    people = list(
        db.scalars(
            select(Employee)
            .where(Employee.shop_id == shop_id, Employee.status != "disabled")
            .order_by(Employee.name)
        )
    )
    targets = {
        target.employee_id: float(target.target_amount)
        for target in db.scalars(
            select(SalesTarget).where(
                SalesTarget.shop_id == shop_id, SalesTarget.period == period
            )
        )
    }

    summary: list[TeamSalesSummaryOut] = []
    for person in people:
        orders, revenue = sales_by_id.get(person.id, (0, 0.0))
        target = targets.get(person.id, 0.0)
        summary.append(
            TeamSalesSummaryOut(
                employee_id=person.id,
                name=person.name,
                role=person.role,
                orders=orders,
                revenue=revenue,
                target_amount=target,
                achieved_percent=round(revenue / target * 100, 1) if target else 0.0,
                period=period,
            )
        )
    summary.sort(key=lambda item: item.revenue, reverse=True)
    return summary


@router.post("/targets", response_model=SalesTargetOut)
def set_sales_target(
    payload: SalesTargetIn,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    """Create/update a salesperson's monthly target (admin/owner only)."""
    if not {"staff.manage", "settings.manage"}.intersection(employee.permissions or []):
        raise HTTPException(
            status_code=403, detail="Missing permission to set sales targets"
        )
    person = _validate_sales_person(db, employee.shop_id, payload.employee_id)
    _month_bounds(payload.period)

    target = db.scalar(
        select(SalesTarget).where(
            SalesTarget.shop_id == employee.shop_id,
            SalesTarget.employee_id == person.id,
            SalesTarget.period == payload.period,
        )
    )
    if target is None:
        target = SalesTarget(
            shop_id=employee.shop_id,
            employee_id=person.id,
            period=payload.period,
            target_amount=Decimal(str(payload.target_amount)),
        )
        db.add(target)
    else:
        target.target_amount = Decimal(str(payload.target_amount))
    db.commit()
    db.refresh(target)
    return target

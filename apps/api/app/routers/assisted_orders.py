from decimal import Decimal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.deps import get_current_employee
from app.models import AssistedOrder, Employee, Product, Shop
from app.schemas import AssistedOrderCreate, AssistedOrderOut

router = APIRouter(prefix="/assisted-orders", tags=["assisted-orders"])


@router.get("", response_model=list[AssistedOrderOut])
def list_orders(
    shop_id: str = Query("s1"),
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if employee.shop_id != shop_id:
        raise HTTPException(status_code=403, detail="Cross-shop access denied")
    return list(
        db.scalars(
            select(AssistedOrder)
            .where(AssistedOrder.referring_shop_id == shop_id)
            .order_by(AssistedOrder.id.desc())
        )
    )


@router.post("", response_model=AssistedOrderOut, status_code=201)
def create_order(
    payload: AssistedOrderCreate,
    db: Session = Depends(get_db),
    employee: Employee = Depends(get_current_employee),
):
    if payload.referring_shop_id != employee.shop_id:
        raise HTTPException(
            status_code=403, detail="You can only book for your own shop"
        )

    product = db.get(Product, payload.product_id)
    if product is None:
        raise HTTPException(status_code=404, detail="Product not found")
    if product.shop_id == payload.referring_shop_id:
        raise HTTPException(
            status_code=400, detail="A shop cannot cross-sell its own product"
        )

    owning_shop = db.get(Shop, product.shop_id)
    referring_shop = db.get(Shop, payload.referring_shop_id)
    if owning_shop is None or referring_shop is None:
        raise HTTPException(status_code=404, detail="Shop not found")

    variant = next((v for v in product.variants if v.stock > 0), None)
    if variant is None:
        raise HTTPException(status_code=409, detail="Out of stock at owning shop")
    variant.stock -= 1

    commission_rate = Decimal(owning_shop.commission_rate)
    commission = (Decimal(product.unit_price) * commission_rate).quantize(
        Decimal("0.01")
    )

    order = AssistedOrder(
        reference="PENDING",
        product_id=product.id,
        product_name=product.name,
        owning_shop_id=product.shop_id,
        referring_shop_id=payload.referring_shop_id,
        # Decision: booking (referring) shop handles pickup & delivery.
        fulfilment_shop_id=payload.referring_shop_id,
        seller_of_record_shop_id=product.shop_id,
        price=product.unit_price,
        commission_rate=commission_rate,
        commission_amount=commission,
        commission_paid_by_shop_id=product.shop_id,
        customer_id=payload.customer_id,
        status="booked",
    )
    db.add(order)
    db.flush()
    order.reference = f"AO-{1000 + order.id}"
    db.commit()
    db.refresh(order)
    return order

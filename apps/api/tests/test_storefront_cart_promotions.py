from datetime import date
from decimal import Decimal

from app.models import Promotion, Product, ProductVariant
from app.routers.storefront import (
    add_cart_item,
    checkout_quote,
    clear_cart,
    create_cart,
    get_cart,
    place_order,
    remove_cart_item,
    update_cart_item,
)
from app.schemas_storefront import (
    StoreCartItemIn,
    StoreCartQtyIn,
    StoreCheckoutIn,
    StorePlaceIn,
)


def _product(db) -> Product:
    product = Product(
        shop_id="s1",
        name="Cart Frock",
        category="Girls",
        unit_price=Decimal("500"),
        price_with_tax=Decimal("525"),
        status="active",
        is_online=True,
    )
    product.variants.append(
        ProductVariant(size="4Y", stock=10, raw_qty=10, unit_price=500)
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def test_server_cart_add_update_remove(db):
    product = _product(db)
    cart = create_cart(db=db)
    assert cart.count == 0

    cart = add_cart_item(
        cart.id,
        StoreCartItemIn(product_id=product.id, size="4Y", qty=2),
        db=db,
    )
    assert cart.count == 2
    assert cart.subtotal == 1000
    assert cart.groups[0].shop.id == "s1"
    item_id = cart.groups[0].lines[0].item_id

    cart = update_cart_item(cart.id, item_id, StoreCartQtyIn(qty=3), db=db)
    assert cart.count == 3

    fetched = get_cart(cart.id, db=db)
    assert fetched.count == 3

    cart = remove_cart_item(cart.id, item_id, db=db)
    assert cart.count == 0

    add_cart_item(
        cart.id,
        StoreCartItemIn(product_id=product.id, size="4Y", qty=1),
        db=db,
    )
    cart = clear_cart(cart.id, db=db)
    assert cart.count == 0


def test_promotion_applied_to_quote_and_place(db):
    product = _product(db)
    promo = Promotion(
        code="SAVE10",
        description="10% off",
        discount_type="percentage",
        value=Decimal("10"),
        min_subtotal=Decimal("0"),
        status="active",
        starts_at=date.today(),
        shop_id=None,
    )
    db.add(promo)
    db.commit()

    payload = StoreCheckoutIn(
        items=[{"product_id": product.id, "size": "4Y", "qty": 2}],
        promo_code="SAVE10",
    )
    quote = checkout_quote(payload, db=db)
    assert quote.promotion_code == "SAVE10"
    assert quote.subtotal == 1000
    assert quote.discount == 100
    # tax on 900 = 45, delivery 49
    assert quote.tax == 45
    assert quote.total == 900 + 49 + 45

    order = place_order(
        StorePlaceIn(
            items=[{"product_id": product.id, "size": "4Y", "qty": 2}],
            promo_code="SAVE10",
            customer={"name": "Promo Buyer", "phone": "9000000000"},
        ),
        idempotency_key="promo-1",
        db=db,
    )
    assert order.promotion_code == "SAVE10"
    assert order.discount == 100
    db.refresh(promo)
    assert promo.used_count == 1

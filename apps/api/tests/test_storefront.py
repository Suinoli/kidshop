from decimal import Decimal

from app.models import Product, ProductVariant
from app.routers.storefront import facets, get_product, home, list_products


def _product(db) -> Product:
    product = Product(
        shop_id="s1",
        name="Storefront Frock",
        category="Girls",
        brand="Bloom",
        color="Pink",
        occasion="Birthday",
        age_range="2-4Y",
        unit_price=Decimal("899"),
        price_with_tax=Decimal("944"),
        status="active",
        is_online=True,
    )
    product.variants.append(
        ProductVariant(size="3Y", stock=4, raw_qty=4, unit_price=899)
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def test_public_catalog_and_pdp(db):
    product = _product(db)

    page = list_products(
        q="",
        category="",
        brand="",
        color="",
        occasion="",
        age_range="",
        gender="",
        size="",
        tag="",
        min_price=None,
        max_price=None,
        shop_id="",
        in_stock=False,
        sort="recommended",
        limit=24,
        offset=0,
        db=db,
    )
    assert page.total == 1
    assert page.items[0].shop.name == "Little Bloom"
    assert page.items[0].in_stock is True
    assert page.items[0].sizes == ["3Y"]

    detail = get_product(product.id, db=db)
    assert detail.id == product.id
    assert detail.brand == "Bloom"
    assert detail.variants[0].available == 4


def test_storefront_facets_and_home(db):
    _product(db)

    result = facets(db=db)
    assert "Girls" in result.categories
    assert "Bloom" in result.brands
    assert result.sizes == ["3Y"]

    page = home(db=db)
    assert page.featured
    assert page.categories == ["Girls"]

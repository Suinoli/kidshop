from decimal import Decimal

from app.models import Employee, Product, ProductVariant
from app.routers.products import create_product, update_product
from app.schemas import ProductCreate, ProductUpdate, VariantInput


def _employee(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Manager",
        email="manager-products@example.test",
        role="manager",
        permissions=["products.manage"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _product(db) -> Product:
    product = Product(
        shop_id="s1",
        name="Original Tee",
        category="Tops",
        unit_price=Decimal("100"),
        status="active",
    )
    product.variants.append(
        ProductVariant(size="4Y", stock=5, raw_qty=5, unit_price=100, sku="OLD")
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def test_update_product_edits_existing_and_adds_variant(db):
    employee = _employee(db)
    product = _product(db)
    existing = product.variants[0]

    update_product(
        product.id,
        ProductUpdate(
            name="Renamed Tee",
            is_online=False,
            variants=[
                VariantInput(
                    id=existing.id,
                    size="5Y",
                    sku="NEW-SKU",
                    barcode="NEW-BARCODE",
                    unit_price=120,
                    purchase_price=80,
                    tax_percent=12,
                    stock=7,
                ),
                VariantInput(
                    size="6Y",
                    sku="SIX",
                    unit_price=130,
                    purchase_price=90,
                    tax_percent=5,
                    stock=2,
                ),
            ],
        ),
        db=db,
        employee=employee,
    )

    db.expire_all()
    updated = db.get(Product, product.id)
    assert updated is not None
    assert updated.name == "Renamed Tee"
    assert updated.is_online is False

    variants = {variant.size: variant for variant in updated.variants}
    assert set(variants) == {"5Y", "6Y"}
    assert variants["5Y"].id == existing.id
    assert variants["5Y"].stock == 7
    assert variants["5Y"].sku == "NEW-SKU"
    assert float(variants["5Y"].unit_price) == 120.0
    assert float(variants["5Y"].purchase_price) == 80.0
    assert float(variants["5Y"].tax_percent) == 12.0
    assert float(variants["6Y"].purchase_price) == 90.0
    assert float(variants["6Y"].tax_percent) == 5.0
    assert variants["6Y"].stock == 2


def test_new_product_is_pos_only_by_default(db):
    employee = _employee(db)
    created = create_product(
        ProductCreate(
            name="POS Only Tee",
            variants=[VariantInput(size="4Y", stock=2, unit_price=100, mrp=120)],
        ),
        db=db,
        employee=employee,
    )
    assert created.is_online is False


def test_inline_mrp_update_propagates_to_inheriting_variants(db):
    employee = _employee(db)
    product = _product(db)
    product.mrp = Decimal("100")
    product.variants[0].mrp = Decimal("100")
    product.variants.append(
        ProductVariant(
            size="6Y", stock=2, raw_qty=2, unit_price=100, mrp=Decimal("200")
        )
    )
    db.commit()

    update_product(product.id, ProductUpdate(mrp=150), db=db, employee=employee)

    db.expire_all()
    updated = db.get(Product, product.id)
    assert updated is not None
    assert float(updated.mrp) == 150.0
    variant_mrp = {variant.size: float(variant.mrp) for variant in updated.variants}
    assert variant_mrp["4Y"] == 150.0
    assert variant_mrp["6Y"] == 200.0

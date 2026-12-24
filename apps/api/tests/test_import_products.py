from decimal import Decimal

from sqlalchemy import func, select

from app.models import Product, ProductVariant
from app.services import import_products

HEADER = (
    "Product,Variant,Category,HSN/SAC Code,Barcode,Type,Unit Price,Price with Tax,Tax,"
    "Qty,Units,Discount,Discount Amount,Show Online,Purchase Unit Price,"
    "Purchase Price With Tax,Description,Low Stock,Delete,Time,Return,Product Code,Sku Id,Not For Sale"
)

CSV = "\n".join(
    [
        HEADER,
        "Blue Tee,8 year,Kids Wear,,BAR001,Product,248,248,5,5,OTH,0,0,1,150,0,Soft cotton,0,,,,,0",
        "Blue Tee,10 year,Kids Wear,,BAR002,Product,248,248,5,0,OTH,0,0,1,150,0,Soft cotton,0,,,,,0",
        "Blue Tee,,Kids Wear,,BAR003,Product,248,248,5,-1,OTH,0,0,1,150,0,Soft cotton,0,,,,,0",
        "Red Dress,2 Year,,,BAR004,Product,599,599,0,3,OTH,0,0,0,300,0,,0,,,,,0",
        ",,,,,,,,,,,,,,,,,,,,,,,",
    ]
)


def test_products_are_grouped_and_variants_normalised(db):
    report = import_products(db, CSV, "s1")

    assert report.rows_read == 5
    assert report.details["products_created"] == 2
    assert report.details["variants_created"] == 4

    assert db.scalar(select(func.count()).select_from(Product)) == 2
    assert db.scalar(select(func.count()).select_from(ProductVariant)) == 4

    blue = db.scalar(select(Product).where(Product.name == "Blue Tee"))
    assert blue.category == "Kids Wear"
    assert blue.tax_percent == Decimal("5")
    assert blue.is_online is True

    red = db.scalar(select(Product).where(Product.name == "Red Dress"))
    assert red.is_online is False

    variants = {v.size: v for v in blue.variants}
    assert set(variants) == {"8 year", "10 year", "One Size"}
    # negative qty is clamped to 0 but preserved as raw_qty
    assert variants["One Size"].stock == 0
    assert variants["One Size"].raw_qty == -1
    assert variants["8 year"].stock == 5
    assert variants["8 year"].barcode == "BAR001"


def test_import_defaults_products_online_when_column_is_missing(db):
    report = import_products(
        db,
        "Product,Variant,Unit Price\nOnline Tee,4 year,100\n",
        "s1",
    )

    assert report.details["products_created"] == 1
    product = db.scalar(select(Product).where(Product.name == "Online Tee"))
    assert product.is_online is True


def test_reimport_is_idempotent(db):
    import_products(db, CSV, "s1")
    report = import_products(db, CSV, "s1")

    assert report.details["products_created"] == 0
    assert report.details["variants_created"] == 0
    assert db.scalar(select(func.count()).select_from(Product)) == 2
    assert db.scalar(select(func.count()).select_from(ProductVariant)) == 4


def test_dry_run_rolls_back(db):
    report = import_products(db, CSV, "s1", dry_run=True)

    assert report.dry_run is True
    assert report.details["products_created"] == 2
    assert db.scalar(select(func.count()).select_from(Product)) == 0

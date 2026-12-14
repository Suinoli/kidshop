from decimal import Decimal

from sqlalchemy import func, select

from app.models import Customer
from app.services import import_customers

HEADER = (
    "Name,Phone,Email,GSTIN,Company,Billing Address 1,Billing Address 2,Billing City,"
    "Billing State,Billing Pincode,Billing Country,Shipping Address Title,"
    "Shipping Address 1,Shipping Address 2,Shipping City,Shipping State,"
    "Shipping Pincode,Opening Balance,Credit Limit,Discount,Default Due Date,"
    "Net Balance,Notes,Group"
)

CSV = "\n".join(
    [
        HEADER,
        "Default Customer,,,,,,,,,,,,,,,,,0.00,0,0,-1,0.00,,",
        "Devendra Negi,9711452879,dev@example.com,,Walmart Labs,,,,,,,,,,,,,0.00,0,0,-1,270.00,,VIP",
        "Surya,7259248858,,,,,,,,,,,,,,,,0.00,0,0,-1,0.00,,",
        "Devendra Duplicate,9711452879,,,,,,,,,,,,,,,,0.00,0,0,-1,0.00,,",
        "No Phone Person,,,,,,,,,,,,,,,,,0.00,0,0,-1,0.00,,",
        "No Phone Person,,,,,,,,,,,,,,,,,0.00,0,0,-1,0.00,,",
        ",,,,,,,,,,,,,,,,,0.00,0,0,-1,0.00,,",
    ]
)


def test_customers_import_dedupes_and_skips_default(db):
    report = import_customers(db, CSV, "s1")

    assert report.rows_read == 7
    assert report.created == 3  # Devendra, Surya, No Phone Person
    assert (
        report.skipped == 4
    )  # default + duplicate phone + duplicate blank-phone name + blank row
    assert db.scalar(select(func.count()).select_from(Customer)) == 3

    dev = db.scalar(select(Customer).where(Customer.phone == "9711452879"))
    assert dev.name == "Devendra Negi"
    assert dev.company == "Walmart Labs"
    assert dev.net_balance == Decimal("270.00")
    assert dev.tags == ["VIP"]
    assert dev.email == "dev@example.com"


def test_customers_reimport_updates(db):
    import_customers(db, CSV, "s1")
    report = import_customers(db, CSV, "s1")

    assert report.created == 0
    assert report.updated == 3
    assert db.scalar(select(func.count()).select_from(Customer)) == 3

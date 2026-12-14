from app.models import CustomerTag, Employee
from app.routers.customers import (
    create_customer,
    customer_tags,
    list_customers,
    update_customer,
)
from app.schemas import CustomerCreate, CustomerUpdate


def _employee(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="CRM User",
        email="crm@example.test",
        role="store_admin",
        permissions=["settings.manage"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def test_create_customer_with_multiple_tags(db):
    employee = _employee(db)
    customer = create_customer(
        CustomerCreate(
            name="Asha Rao",
            phone="9876543210",
            email="asha@example.com",
            tags=["man", "top", "medium", "varthur", "SDA"],
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert customer.tags == ["man", "top", "medium", "varthur", "SDA"]
    assert customer.tags_text == "man, top, medium, varthur, SDA"
    assert db.query(CustomerTag).filter_by(customer_id=customer.id).count() == 5


def test_accepts_legacy_comma_separated_tags_and_normalizes(db):
    employee = _employee(db)
    customer = create_customer(
        CustomerCreate(
            name="Legacy Buyer",
            phone="9000000001",
            tags="man, women, top, man ,  ",
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert customer.tags == ["man", "women", "top"]


def test_update_customer_details_and_replace_tags(db):
    employee = _employee(db)
    customer = create_customer(
        CustomerCreate(name="Old Name", phone="9000000002", tags=["top"]),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    updated = update_customer(
        customer.id,
        CustomerUpdate(
            name="New Name",
            email="new@example.com",
            city="Bengaluru",
            state="Karnataka",
            pincode="560066",
            notes="Prefers WhatsApp",
            tags=["women", "PLH"],
        ),
        db=db,
        employee=employee,
    )

    assert updated.name == "New Name"
    assert updated.email == "new@example.com"
    assert updated.city == "Bengaluru"
    assert updated.pincode == "560066"
    assert updated.notes == "Prefers WhatsApp"
    assert updated.tags == ["women", "PLH"]
    assert updated.tags_text == "women, PLH"


def test_list_customers_filters_and_searches_by_tag(db):
    employee = _employee(db)
    create_customer(
        CustomerCreate(name="SDA Regular", phone="9000000003", tags=["SDA", "man"]),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    create_customer(
        CustomerCreate(name="PLH Regular", phone="9000000004", tags=["PLH", "women"]),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    sda = list_customers(shop_id="s1", q="", tag="SDA", limit=50, offset=0, db=db)
    assert sda.total == 1
    assert sda.items[0].name == "SDA Regular"

    # Searching by tag also matches.
    women = list_customers(shop_id="s1", q="women", tag="", limit=50, offset=0, db=db)
    assert women.total == 1
    assert women.items[0].name == "PLH Regular"


def test_tag_suggestions_return_counts(db):
    employee = _employee(db)
    create_customer(
        CustomerCreate(name="A", phone="9000000005", tags=["SDA", "man"]),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    create_customer(
        CustomerCreate(name="B", phone="9000000006", tags=["SDA"]),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    stats = customer_tags(shop_id="s1", db=db)
    by_tag = {row.tag: row.count for row in stats}
    assert by_tag["SDA"] == 2
    assert by_tag["man"] == 1
    assert stats[0].tag == "SDA"

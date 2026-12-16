import pytest
from fastapi import HTTPException

from app.models import Customer, Employee, Lead
from app.routers.leads import (
    convert_lead,
    create_lead,
    delete_lead,
    delete_leads_without_phone,
    lead_sources,
    lead_summary,
    list_leads,
    update_lead,
)
from app.schemas import LeadCreate, LeadUpdate


def _employee(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Lead Rep",
        email="lead-rep@example.test",
        role="store_admin",
        permissions=["settings.manage"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def test_capture_lead_and_list_filter(db):
    employee = _employee(db)
    lead = create_lead(
        LeadCreate(
            name="Priya",
            phone="9876543210",
            email="priya@example.com",
            source="instagram",
            tags=["women", "top"],
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert lead.stage == "new"
    assert lead.tags == ["women", "top"]

    create_lead(
        LeadCreate(name="Rahul", phone="9000000001", source="walk-in"),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    all_leads = list_leads(
        shop_id="s1", q="", stage="", source="", limit=50, offset=0, db=db
    )
    assert all_leads.total == 2

    ig = list_leads(
        shop_id="s1", q="", stage="", source="instagram", limit=50, offset=0, db=db
    )
    assert ig.total == 1
    assert ig.items[0].name == "Priya"

    search = list_leads(
        shop_id="s1", q="priya", stage="", source="", limit=50, offset=0, db=db
    )
    assert search.total == 1

    summary = lead_summary(shop_id="s1", db=db)
    assert summary.total == 2
    assert summary.new == 2

    sources = {row.source: row.count for row in lead_sources(shop_id="s1", db=db)}
    assert sources == {"instagram": 1, "walk-in": 1}


def test_update_lead_stage_and_tags(db):
    employee = _employee(db)
    lead = create_lead(
        LeadCreate(name="Meera", phone="9000000002", tags=["medium"]),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    updated = update_lead(
        lead.id,
        LeadUpdate(stage="qualified", tags=["medium", "varthur"], notes="Call back"),
        db=db,
        employee=employee,
    )
    assert updated.stage == "qualified"
    assert updated.tags == ["medium", "varthur"]
    assert updated.notes == "Call back"


def test_convert_lead_creates_customer_with_tags(db):
    employee = _employee(db)
    lead = create_lead(
        LeadCreate(
            name="Asha",
            phone="9000000003",
            email="asha@example.com",
            city="Bengaluru",
            tags=["man", "SDA"],
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    result = convert_lead(lead.id, db=db, employee=employee)
    assert result.lead.stage == "converted"
    assert result.lead.customer_id == result.customer.id
    assert result.customer.name == "Asha"
    assert result.customer.tags == ["man", "SDA"]
    assert db.query(Customer).count() == 1

    # Idempotent re-convert does not create a duplicate customer.
    again = convert_lead(lead.id, db=db, employee=employee)
    assert again.customer.id == result.customer.id
    assert db.query(Customer).count() == 1


def test_manual_rename_preserves_previous_name_as_alias(db):
    employee = _employee(db)
    lead = create_lead(
        LeadCreate(name="Priya", phone="9000000020", source="manual"),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    updated = update_lead(
        lead.id,
        LeadUpdate(name="Priya Sharma"),
        db=db,
        employee=employee,
    )
    assert updated.name == "Priya Sharma"
    assert '[manual] Alias: "Priya"' in (updated.notes or "")


def test_admin_can_delete_phone_less_lead_individually_and_in_bulk(db):
    employee = _employee(db)
    with_phone = create_lead(
        LeadCreate(name="Has Phone", phone="9000000030", source="manual"),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    no_phone = create_lead(
        LeadCreate(name="No Phone One", source="whatsapp-group"),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    create_lead(
        LeadCreate(name="No Phone Two", source="whatsapp-group"),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert lead_summary(shop_id="s1", db=db).without_phone == 2

    delete_lead(no_phone.id, db=db, employee=employee)
    assert db.get(Lead, no_phone.id) is None
    assert lead_summary(shop_id="s1", db=db).without_phone == 1

    result = delete_leads_without_phone(shop_id="s1", db=db, employee=employee)
    assert result.deleted == 1
    remaining = db.query(Lead).filter_by(shop_id="s1").all()
    assert [lead.id for lead in remaining] == [with_phone.id]
    assert lead_summary(shop_id="s1", db=db).without_phone == 0

    # Admin can also delete a lead that has a phone number.
    delete_lead(with_phone.id, db=db, employee=employee)
    assert db.get(Lead, with_phone.id) is None
    assert db.query(Lead).filter_by(shop_id="s1").count() == 0


def test_lead_delete_requires_settings_manage_permission():
    from app.deps import require_permission

    cashier = Employee(
        shop_id="s1",
        name="Cashier",
        email="cashier-delete@example.test",
        role="cashier",
        permissions=["pos.billing"],
    )
    with pytest.raises(HTTPException) as exc:
        require_permission("settings.manage")(employee=cashier)
    assert exc.value.status_code == 403


def test_convert_lead_reuses_existing_customer_by_phone(db):
    employee = _employee(db)
    existing = Customer(shop_id="s1", name="Existing", phone="9000000004")
    db.add(existing)
    db.commit()
    db.refresh(existing)

    lead = create_lead(
        LeadCreate(name="Existing Lead", phone="9000000004", tags=["PLH"]),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    result = convert_lead(lead.id, db=db, employee=employee)
    assert result.customer.id == existing.id
    # Existing customer was enriched with the lead's tag.
    assert "PLH" in result.customer.tags


def test_create_lead_merges_duplicate_phone_from_another_source(db):
    employee = _employee(db)
    first = create_lead(
        LeadCreate(
            name="Neha Sharma",
            phone="9000000010",
            email="neha@example.com",
            city="Mumbai",
            source="whatsapp",
            stage="qualified",
            notes="Prefers WhatsApp",
            tags=["SDA", "women"],
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    merged = create_lead(
        LeadCreate(
            name="Neha S.",
            phone="+91 90000 00010",
            email="neha.new@example.com",
            city="Pune",
            source="instagram",
            stage="new",
            notes="Asked about new arrivals",
            tags=["vip", "women"],
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    assert merged.id == first.id
    assert db.query(Lead).filter_by(shop_id="s1").count() == 1
    assert merged.name == "Neha Sharma"  # canonical name preserved
    assert merged.source == "whatsapp"  # original source preserved
    assert merged.city == "Mumbai"  # existing value not overwritten
    assert merged.email == "neha@example.com"
    assert merged.stage == "qualified"  # not downgraded to 'new'
    assert set(merged.tags) == {"SDA", "women", "vip"}
    notes = merged.notes or ""
    assert "[whatsapp] Prefers WhatsApp" in notes
    assert '[instagram] Alias: "Neha S."' in notes
    assert "[instagram] Alt email: neha.new@example.com" in notes
    assert "[instagram] Alt city: Pune" in notes
    assert "Also seen from: instagram" in notes
    assert "[instagram] Asked about new arrivals" in notes

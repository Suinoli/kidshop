from decimal import Decimal

from app.models import Customer, CustomerTag, Employee, Lead
from app.routers.campaigns import (
    create_campaign,
    dispatch_campaign,
    list_campaign_recipients,
    preview_campaign_audience,
)
from app.routers.segments import (
    create_segment,
    list_segments,
    preview_segment,
    segment_members,
    update_segment,
)
from app.schemas import (
    CampaignCreate,
    SegmentCreate,
    SegmentFilters,
    SegmentPreviewIn,
    SegmentUpdate,
)


def _employee(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Marketer",
        email="marketer@example.test",
        role="store_admin",
        permissions=["settings.manage"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _customer(db, name: str, phone: str, tags: list[str], **kwargs) -> Customer:
    customer = Customer(
        shop_id="s1",
        name=name,
        phone=phone,
        city=kwargs.pop("city", "Bengaluru"),
        orders=kwargs.pop("orders", 0),
        total_spend=kwargs.pop("total_spend", Decimal("0")),
        visits=kwargs.pop("visits", 0),
        **kwargs,
    )
    for tag in tags:
        customer.tag_rows.append(CustomerTag(tag=tag))
    db.add(customer)
    return customer


def test_segment_filters_customers_by_tags_and_orders(db):
    _customer(
        db,
        "Asha",
        "9000000001",
        ["women", "top"],
        orders=3,
        total_spend=Decimal("1500"),
    )
    _customer(db, "Ravi", "9000000002", ["man"], orders=1, total_spend=Decimal("300"))
    db.commit()
    employee = _employee(db)

    segment = create_segment(
        SegmentCreate(
            name="Women regulars",
            audience="customers",
            filters=SegmentFilters(tags=["women"], min_orders=2),
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert segment.member_count == 1

    members = segment_members(segment.id, limit=50, db=db)
    assert members.total == 1
    assert members.items[0].name == "Asha"
    assert "women" in members.items[0].tags

    # Live preview with a different filter.
    preview = preview_segment(
        SegmentPreviewIn(
            audience="customers",
            filters=SegmentFilters(min_total_spend=400),
        ),
        shop_id="s1",
        db=db,
    )
    assert preview.total == 1
    assert preview.items[0].name == "Asha"


def test_segment_filters_leads_and_updates(db):
    db.add(
        Lead(
            shop_id="s1",
            name="Priya",
            phone="9000000010",
            source="instagram",
            stage="new",
            tags_text="women, top",
        )
    )
    db.add(
        Lead(
            shop_id="s1",
            name="Rahul",
            phone="9000000011",
            source="walk-in",
            stage="contacted",
        )
    )
    db.commit()
    employee = _employee(db)

    segment = create_segment(
        SegmentCreate(
            name="IG leads",
            audience="leads",
            filters=SegmentFilters(
                sources=["instagram"], tags=["women"], stages=["new"]
            ),
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert segment.member_count == 1

    updated = update_segment(
        segment.id,
        SegmentUpdate(filters=SegmentFilters(sources=["instagram", "walk-in"])),
        db=db,
        employee=employee,
    )
    assert updated.member_count == 2

    segments = list_segments(shop_id="s1", db=db)
    assert len(segments) == 1


def test_campaign_dispatch_materialises_and_sends(db):
    _customer(db, "Asha", "9000000001", ["women"], orders=3)
    _customer(db, "NoPhone", "", ["women"], orders=3)
    db.commit()
    employee = _employee(db)

    segment = create_segment(
        SegmentCreate(
            name="Women",
            audience="customers",
            filters=SegmentFilters(tags=["women"]),
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    campaign = create_campaign(
        CampaignCreate(
            name="Diwali offer",
            channel="whatsapp",
            segment_id=segment.id,
            message="Flat 20% off!",
            offer_code="DIWALI20",
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert campaign.segment_name == "Women"
    assert campaign.audience_count == 2
    assert campaign.status == "draft"

    preview = preview_campaign_audience(campaign.id, limit=10, db=db)
    assert preview.total == 2

    result = dispatch_campaign(campaign.id, db=db, employee=employee)
    assert result.recipients_total == 2
    assert result.sent == 1
    assert result.failed == 1  # customer without a phone number
    assert result.campaign.status == "completed"
    assert result.campaign.sent_count == 1

    recipients = list_campaign_recipients(campaign.id, db=db)
    statuses = {r.name: r.status for r in recipients}
    assert statuses["Asha"] == "sent"
    assert statuses["NoPhone"] == "failed"

from datetime import date, datetime, timedelta, timezone
from decimal import Decimal

from app.models import (
    Campaign,
    Customer,
    Employee,
    MarketingConnection,
    PosSale,
    Product,
    ProductVariant,
    RebuyReminder,
    Segment,
)
from app.routers.campaigns import create_campaign, dispatch_campaign
from app.routers.google_reviews import (
    list_google_reviews,
    send_google_review_requests,
    update_google_review,
)
from app.routers.marketing import (
    list_connections,
    read_settings,
    run_due,
    save_connection,
    update_settings,
)
from app.routers.marketing import test_connection as run_connection_test
from app.routers.pos_sales import create_pos_sale
from app.routers.rebuy import list_predictions, send_rebuy_reminder
from app.schemas import (
    CampaignCreate,
    GoogleReviewSendIn,
    GoogleReviewUpdate,
    MarketingConnectionUpdate,
    MarketingSettingUpdate,
    MarketingTestIn,
    PosSaleCreate,
    RebuyReminderIn,
    SegmentCreate,
    SegmentFilters,
)
from app.routers.segments import create_segment
from app.services.marketing_dispatch import (
    dispatch_due_campaigns,
    dispatch_due_rebuy_reminders,
)


class _FakeResponse:
    status_code = 200
    text = ""

    def __init__(self, payload):
        self._payload = payload

    def json(self):
        return self._payload


def _employee(db, permissions=("pos.billing", "settings.manage")) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Marketing Manager",
        email="marketing@example.test",
        role="store_admin",
        permissions=list(permissions),
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _customer(db, name="Asha", phone="9000000001") -> Customer:
    customer = Customer(shop_id="s1", name=name, phone=phone)
    db.add(customer)
    db.commit()
    db.refresh(customer)
    return customer


def _product(db, name="Birthday Dress", price=Decimal("1200")) -> Product:
    product = Product(
        shop_id="s1",
        name=name,
        category="Dresses",
        unit_price=price,
        status="active",
    )
    product.variants.append(
        ProductVariant(size="One Size", stock=50, raw_qty=50, unit_price=price)
    )
    db.add(product)
    db.commit()
    db.refresh(product)
    return product


def _sale(db, employee, customer, product, sale_date: date):
    return create_pos_sale(
        PosSaleCreate(
            customer_id=customer.id,
            sale_date=sale_date,
            items=[{"product_id": product.id, "size": "One Size", "qty": 1}],
        ),
        db=db,
        employee=employee,
    )


def test_marketing_connection_masks_secrets_and_tests(db, monkeypatch):
    employee = _employee(db)
    saved = save_connection(
        "whatsapp",
        MarketingConnectionUpdate(
            account_ref="1234567890",
            config={
                "phone_number_id": "1234567890",
                "access_token": "EAAB-secret-token",
            },
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert saved.connected is True
    assert saved.config["phone_number_id"] == "1234567890"
    assert saved.config["access_token"] != "EAAB-secret-token"
    assert saved.config["access_token"].startswith("•")

    listed = list_connections(shop_id="s1", db=db, employee=employee)
    assert len(listed) == 1

    # Updating without re-entering the token keeps the stored secret.
    updated = save_connection(
        "whatsapp",
        MarketingConnectionUpdate(
            account_ref="1234567890",
            config={"phone_number_id": "1234567890", "access_token": ""},
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert updated.config["access_token"].startswith("•")

    calls = []

    def fake_post(url, **kwargs):
        calls.append((url, kwargs))
        return _FakeResponse({"messages": [{"id": "wamid.ABC"}]})

    monkeypatch.setattr("app.services.messaging.httpx.post", fake_post)
    result = run_connection_test(
        "whatsapp",
        MarketingTestIn(to="9876543210", message="Test"),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert result.ok is True
    assert result.provider_message_id == "wamid.ABC"
    assert calls and "messages" in calls[0][0]
    assert calls[0][1]["headers"]["Authorization"] == "Bearer EAAB-secret-token"
    assert calls[0][1]["json"]["to"] == "919876543210"


def test_campaign_dispatch_uses_connected_whatsapp(db, monkeypatch):
    employee = _employee(db)
    customer = _customer(db, "Asha", "9000000001")
    save_connection(
        "whatsapp",
        MarketingConnectionUpdate(
            account_ref="1234567890",
            config={"phone_number_id": "1234567890", "access_token": "token-123"},
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    segment = create_segment(
        SegmentCreate(
            name="All customers",
            audience="customers",
            filters=SegmentFilters(),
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
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    def fake_post(url, **kwargs):
        return _FakeResponse({"messages": [{"id": "wamid.1"}]})

    monkeypatch.setattr("app.services.messaging.httpx.post", fake_post)
    result = dispatch_campaign(campaign.id, db=db, employee=employee)
    assert result.sent == 1
    assert result.failed == 0
    assert result.campaign.status == "completed"
    db.refresh(customer)
    # Provider message id recorded on the recipient row.
    from app.models import CampaignRecipient

    recipient = db.query(CampaignRecipient).filter_by(campaign_id=campaign.id).one()
    assert recipient.status == "sent"
    assert recipient.provider_message_id == "wamid.1"


def test_scheduled_campaign_and_rebuy_reminder_due_dispatch(db, monkeypatch):
    employee = _employee(db)
    customer = _customer(db, "Asha", "9000000001")
    product = _product(db)
    segment = create_segment(
        SegmentCreate(
            name="All customers",
            audience="customers",
            filters=SegmentFilters(),
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    past = datetime.now(timezone.utc) - timedelta(minutes=5)
    campaign = create_campaign(
        CampaignCreate(
            name="Scheduled blast",
            channel="sms",
            segment_id=segment.id,
            message="Sale!",
            scheduled_at=past,
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert campaign.status == "scheduled"

    save_connection(
        "sms",
        MarketingConnectionUpdate(
            account_ref="AC123",
            phone_number="+15550001111",
            config={
                "account_sid": "AC123",
                "auth_token": "twilio-token",
                "from_number": "+15550001111",
            },
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    reminder = RebuyReminder(
        shop_id="s1",
        customer_id=customer.id,
        product_id=product.id,
        product_key=f"p{product.id}",
        product_name=product.name,
        customer_name=customer.name,
        phone=customer.phone or "",
        last_purchase_date=date.today() - timedelta(days=30),
        predicted_date=date.today() + timedelta(days=5),
        stage="first",
        channel="sms",
        message="Time to reorder",
        status="scheduled",
        scheduled_for=past,
    )
    db.add(reminder)
    db.commit()

    monkeypatch.setattr(
        "app.services.messaging.httpx.post",
        lambda url, **kwargs: _FakeResponse({"sid": "SM123"}),
    )
    result = run_due(shop_id="s1", db=db, employee=employee)
    assert result["campaigns"] == 1
    assert result["reminders"] == 1
    campaign_row = db.get(Campaign, campaign.id)
    assert campaign_row.status == "completed"
    db.refresh(reminder)
    assert reminder.status == "sent"
    assert reminder.provider_message_id == "SM123"


def test_google_review_tracking_and_excludes_done_customers(db, monkeypatch):
    employee = _employee(db)
    asha = _customer(db, "Asha", "9000000001")
    ravi = _customer(db, "Ravi", "9000000002")
    product = _product(db)
    sale_asha = _sale(db, employee, asha, product, date.today())
    sale_ravi = _sale(db, employee, ravi, product, date.today())
    assert sale_asha.google_review_status == "pending"
    assert sale_ravi.google_review_status == "pending"

    reviews = list_google_reviews(
        shop_id="s1", status="", q="", limit=50, db=db, employee=employee
    )
    assert {r.customer_name for r in reviews} == {"Asha", "Ravi"}

    # Mark Asha's review done.
    updated = update_google_review(
        sale_asha.id,
        GoogleReviewUpdate(status="done", note="Left a 5-star review"),
        db=db,
        employee=employee,
    )
    assert updated.status == "done"
    assert updated.marked_at is not None
    db.refresh(asha)
    assert "google-review" in asha.tags
    # Reverting the status removes the auto-added review tag.
    update_google_review(
        sale_asha.id,
        GoogleReviewUpdate(status="pending"),
        db=db,
        employee=employee,
    )
    db.refresh(asha)
    assert "google-review" not in asha.tags
    # Marking done again re-applies the tag idempotently.
    update_google_review(
        sale_asha.id,
        GoogleReviewUpdate(status="done", note="Left a 5-star review"),
        db=db,
        employee=employee,
    )
    db.refresh(asha)
    assert asha.tags.count("google-review") == 1

    update_settings(
        MarketingSettingUpdate(google_review_link="https://g.page/r/test/review"),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    monkeypatch.setattr(
        "app.services.messaging.httpx.post",
        lambda url, **kwargs: _FakeResponse({"messages": [{"id": "wamid.9"}]}),
    )
    save_connection(
        "whatsapp",
        MarketingConnectionUpdate(
            account_ref="1234",
            config={"phone_number_id": "1234", "access_token": "tok"},
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    # Sending without ids targets pending sales; Ravi's sale is sent.
    send_result = send_google_review_requests(
        GoogleReviewSendIn(), shop_id="s1", db=db, employee=employee
    )
    assert send_result.sent == 1
    assert send_result.skipped == 0

    db.refresh(sale_ravi)
    assert sale_ravi.google_review_status == "requested"
    assert sale_ravi.google_review_requested_at is not None

    # A second pending sale for a customer who already reviewed is skipped.
    sale_asha_2 = _sale(db, employee, asha, product, date.today())
    assert sale_asha_2.google_review_status == "pending"
    send_again = send_google_review_requests(
        GoogleReviewSendIn(sale_ids=[sale_asha_2.id]),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert send_again.sent == 0
    assert send_again.skipped == 1
    db.refresh(sale_asha_2)
    assert sale_asha_2.google_review_status == "skipped"


def test_rebuy_predictions_and_two_step_reminders(db, monkeypatch):
    employee = _employee(db)
    customer = _customer(db, "Asha", "9000000001")
    product = _product(db, "Birthday Dress")
    update_settings(
        MarketingSettingUpdate(
            rebuy_recurrence_days=30,
            rebuy_first_lead_days=10,
            rebuy_second_lead_days=5,
            rebuy_default_channel="whatsapp",
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    # Purchased 20 days ago -> predicted in 10 days, first reminder due today,
    # second reminder in 5 days.
    _sale(db, employee, customer, product, date.today() - timedelta(days=20))

    predictions = list_predictions(
        shop_id="s1", window_days=60, q="", db=db, employee=employee
    )
    assert len(predictions) == 1
    prediction = predictions[0]
    assert prediction.product_name == "Birthday Dress"
    assert prediction.predicted_date == date.today() + timedelta(days=10)
    assert prediction.first_due_date == date.today()
    assert prediction.second_due_date == date.today() + timedelta(days=5)
    assert prediction.status == "first_due"

    # Send the first reminder immediately (simulated — no connection).
    first = send_rebuy_reminder(
        RebuyReminderIn(
            customer_id=customer.id,
            product_key=f"p{product.id}",
            predicted_date=prediction.predicted_date,
            stage="first",
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert first.ok is True
    assert first.status == "sent"
    assert "Birthday Dress" in db.query(RebuyReminder).one().message

    after_first = list_predictions(
        shop_id="s1", window_days=60, q="", db=db, employee=employee
    )
    assert after_first[0].status == "first_sent"
    assert after_first[0].first_sent_at is not None

    # Schedule the second reminder for its due date.
    second = send_rebuy_reminder(
        RebuyReminderIn(
            customer_id=customer.id,
            product_key=f"p{product.id}",
            predicted_date=prediction.predicted_date,
            stage="second",
            scheduled_for=datetime.now(timezone.utc) + timedelta(days=3),
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert second.status == "scheduled"

    after_second = list_predictions(
        shop_id="s1", window_days=60, q="", db=db, employee=employee
    )
    assert after_second[0].status == "second_scheduled"
    assert after_second[0].second_scheduled_for is not None

    # Force the scheduled reminder due and let the dispatcher send it.
    row = db.query(RebuyReminder).filter_by(stage="second").one()
    row.scheduled_for = datetime.now(timezone.utc) - timedelta(minutes=1)
    db.commit()
    assert dispatch_due_rebuy_reminders(db, "s1") == 1
    db.refresh(row)
    assert row.status == "sent"

    final = list_predictions(
        shop_id="s1", window_days=60, q="", db=db, employee=employee
    )
    assert final[0].status == "second_sent"


def test_marketing_settings_defaults_and_update(db):
    employee = _employee(db)
    initial = read_settings(shop_id="s1", db=db, employee=employee)
    assert initial.rebuy_recurrence_days == 365
    assert initial.google_review_link == ""

    updated = update_settings(
        MarketingSettingUpdate(
            google_review_link="https://g.page/r/abc/review",
            google_default_channel="sms",
            rebuy_recurrence_days=180,
        ),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert updated.google_review_link.endswith("/review")
    assert updated.google_default_channel == "sms"
    assert updated.rebuy_recurrence_days == 180

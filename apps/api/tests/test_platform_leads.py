import pytest

from app.models import (
    Employee,
    Lead,
    LeadCreditLedger,
    LeadPurchase,
    LeadWallet,
    PlatformLead,
    PlatformLeadContact,
)
from app.routers.lead_wallet import read_ledger, read_wallet, topup_wallet
from app.routers.platform_leads import list_platform_leads
from app.schemas import LeadWalletTopupIn
from app.services.import_platform_leads import import_platform_leads
from app.services.platform_leads import (
    facets_for,
    purchase_leads,
    purchased_leads,
    quote_leads,
)

CSV_HEADER = (
    "External Ref,Name,First Name,Last Name,Gender,Age,Income Group,Occupation,"
    "Occupation Level,Education,Ethnicity,Primary Language,City,State,Pincode,"
    "Geo Tier,Marital Status,Has Kids,Kids Count,Household Size,Total Spend,"
    "Order Count,Avg Order Value,Last Purchase,Purchase Frequency,"
    "Preferred Channel,Preferred Payment,Lead Score,Quality Score,Source Kind,"
    "Source Name,Source Ref,Tags,Phone,Email,WhatsApp,Phone Verified,"
    "Email Verified,WhatsApp Verified,Do Not Call,Consent Status,Consent Channels,"
    "Consent Source,Consent Date,Consent Evidence Ref,Max Sales,Languages,"
    "Interests,Purchase Categories,Occasions,Life Events,Kids Age Bands,Brands,"
    "Payment Methods,Shopping Channels"
)


def _csv(*rows: str) -> str:
    return "\n".join([CSV_HEADER, *rows])


SAMPLE_ROWS = [
    (
        "PL-001,Ananya Sharma,Ananya,Sharma,Female,32,Upper Middle,Software Engineer,"
        "Senior,Graduate,Indian,English,Bengaluru,Karnataka,560001,Tier 1,Married,"
        "true,1,3,48000,6,8000,2025-11-20,Frequent,Online,UPI,88,90,organic,"
        'Google Ads,CMP-1,"premium,parent",9876500001,ananya@example.com,'
        '9876500001,true,true,true,false,opt-in,"whatsapp,sms,email",Website,'
        '2025-01-10,EVD-1,3,"English,Hindi","Fashion,Parenting","Apparel,Toys",'
        '"Festival,Birthday","New Parent","0-2 years","FirstCry,Chicco",UPI,'
        '"Online,App"'
    ),
    (
        "PL-002,Rohan Mehta,Rohan,Mehta,Male,41,Middle,Teacher,Mid,Post Graduate,"
        "Indian,Hindi,Mumbai,Maharashtra,400001,Tier 1,Married,true,2,4,22000,3,"
        "7333.33,2025-08-01,Occasional,Store,Cash,72,70,Referral,Friend,REF-2,"
        '"budget,father",9876500002,rohan@example.com,9876500002,true,false,false,'
        'false,opt-in,"whatsapp,call",Offline,2025-02-11,EVD-2,1,"Hindi,Marathi",'
        '"Fashion,Food","Apparel,Grocery","Diwali","","3-5 years","Max",'
        '"Cash,Card","Offline"'
    ),
    (
        "PL-003,Meera Nair,Meera,Nair,Female,27,Affluent,Designer,Senior,Graduate,"
        "Indian,Malayalam,Kochi,Kerala,682001,Tier 2,Single,false,0,1,65000,9,"
        "7222.22,2025-12-01,Frequent,Online,Card,94,95,organic,Instagram,IG-3,"
        '"premium,young",9876500003,meera@example.com,9876500003,true,true,true,'
        'false,opt-in,"whatsapp,email",Website,2025-03-05,EVD-3,5,'
        '"Malayalam,English","Fashion,Tech","Apparel,Electronics","Birthday",'
        '"","0-2 years","Apple,Nike","Card,UPI","Online,App"'
    ),
]


def _employee(db) -> Employee:
    employee = Employee(
        shop_id="s1",
        name="Platform Buyer",
        email="platform-buyer@example.test",
        role="store_admin",
        permissions=["settings.manage"],
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def _seed(db, rows=None) -> None:
    report = import_platform_leads(
        db, _csv(*(rows or SAMPLE_ROWS)), filename="platform.csv"
    )
    assert report.created == 3
    assert report.skipped == 0


def test_import_creates_catalog_contacts_facets_and_taxonomies(db):
    _seed(db)
    assert db.query(PlatformLead).count() == 3
    assert db.query(PlatformLeadContact).count() == 3

    ananya = db.query(PlatformLead).filter_by(external_ref="PL-001").one()
    assert ananya.display_name == "Ananya Sharma"
    assert ananya.gender == "female"
    assert ananya.age_band == "25-34"
    assert ananya.income_group == "upper_middle"
    assert ananya.primary_language == "english"
    assert ananya.tags == ["premium", "parent"]
    assert ananya.phone_hash is not None
    assert ananya.contact.phone == "9876500001"
    assert ananya.contact.consent_status == "opt-in"
    assert ananya.contact.consent_channels["whatsapp"] is True
    facet_map = {row.facet_key: row.value_slug for row in ananya.facet_values}
    assert facet_map["languages"] in {"english", "hindi"}
    assert facet_map["interests"] in {"fashion", "parenting"}
    assert any(
        row.facet_key == "languages" and row.value_slug == "hindi"
        for row in ananya.facet_values
    )

    # Upsert by external ref updates instead of duplicating.
    update_row = (
        SAMPLE_ROWS[0]
        .replace("Ananya Sharma", "Ananya S.")
        .replace("Upper Middle", "Affluent")
    )
    report = import_platform_leads(db, _csv(update_row), filename="update.csv")
    assert report.updated == 1
    assert db.query(PlatformLead).count() == 3
    ananya = db.query(PlatformLead).filter_by(external_ref="PL-001").one()
    assert ananya.display_name == "Ananya S."
    assert ananya.income_group == "affluent"

    # Dedupe by phone hash when external ref is absent.
    dedupe_row = SAMPLE_ROWS[1].replace("PL-002,", ",")
    report = import_platform_leads(db, _csv(dedupe_row), filename="dedupe.csv")
    assert report.updated == 1
    assert db.query(PlatformLead).count() == 3


def test_import_dry_run_rolls_back(db):
    report = import_platform_leads(
        db, _csv(*SAMPLE_ROWS), filename="dry.csv", dry_run=True
    )
    assert report.created == 3
    assert db.query(PlatformLead).count() == 0


def test_marketplace_filters_and_masks_contacts(db):
    _seed(db)
    employee = _employee(db)

    page = list_platform_leads(
        q="",
        gender="female",
        income_group="",
        age_band="",
        city="",
        state="",
        education_level="",
        occupation="",
        primary_language="",
        min_age=None,
        max_age=None,
        has_kids=None,
        min_spend=None,
        max_spend=None,
        min_order_count=None,
        min_lead_score=None,
        min_quality_score=None,
        tag="",
        facets="",
        limit=50,
        offset=0,
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert page.total == 2
    assert {item.gender for item in page.items} == {"female"}
    assert page.credits_per_lead == 10
    # PII is masked while browsing the marketplace.
    ananya = next(item for item in page.items if item.external_ref == "PL-001")
    assert ananya.phone_hint.startswith("98")
    assert "9876500001" not in ananya.phone_hint
    assert ananya.email_hint.endswith("@example.com")
    assert ananya.purchased is False

    facet_filtered = list_platform_leads(
        q="",
        gender="",
        income_group="",
        age_band="",
        city="",
        state="",
        education_level="",
        occupation="",
        primary_language="",
        min_age=None,
        max_age=None,
        has_kids=True,
        min_spend=30000,
        max_spend=None,
        min_order_count=None,
        min_lead_score=80,
        min_quality_score=None,
        tag="premium",
        facets='{"languages": ["hindi"]}',
        limit=50,
        offset=0,
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert facet_filtered.total == 1
    assert facet_filtered.items[0].external_ref == "PL-001"

    facets = facets_for(db)
    assert facets["total_active"] == 3
    assert any(row["value"] == "female" for row in facets["fields"]["gender"])
    assert "languages" in facets["facets"]


def test_quote_purchase_wallet_and_shop_lead_copy(db):
    _seed(db)
    employee = _employee(db)

    # No credits yet: quote still works, purchase fails cleanly.
    quote = quote_leads(db, "s1", {"gender": "female"}, [], None)
    assert quote["total_matching"] == 2
    assert quote["purchasable"] == 2
    assert quote["credits_total"] == 20
    assert quote["wallet_balance"] == 0

    with pytest.raises(ValueError):
        purchase_leads(db, "s1", employee.id, {"gender": "female"}, [], None)
    assert db.query(LeadPurchase).count() == 0
    assert db.query(Lead).count() == 0

    # Top up via the wallet endpoint.
    wallet = topup_wallet(
        LeadWalletTopupIn(credits=30, note="Starter pack"),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert wallet.balance == 30

    result = purchase_leads(db, "s1", employee.id, {"gender": "female"}, [], None)
    assert result["purchased"] == 2
    assert result["credits_spent"] == 20
    assert result["balance_after"] == 10
    assert len(result["platform_lead_ids"]) == 2
    assert len(result["shop_lead_ids"]) == 2

    wallet_row = db.query(LeadWallet).filter_by(shop_id="s1").one()
    assert wallet_row.balance == 10
    ledger = read_ledger(limit=50, shop_id="s1", db=db, employee=employee)
    assert len(ledger) == 2
    assert ledger[0].delta == -20
    assert ledger[0].reason == "lead_purchase"
    assert ledger[0].balance_after == 10
    assert ledger[1].delta == 30

    # Shop leads were created as platform snapshots.
    shop_leads = db.query(Lead).filter_by(shop_id="s1").all()
    assert len(shop_leads) == 2
    assert all(lead.lead_type == "platform" for lead in shop_leads)
    assert all(lead.source == "platform" for lead in shop_leads)
    assert {lead.platform_lead_id for lead in shop_leads} == set(
        result["platform_lead_ids"]
    )
    assert {lead.phone for lead in shop_leads} == {"9876500001", "9876500003"}

    # Purchased leads expose full contact details for the shop.
    total, items = purchased_leads(db, "s1")
    assert total == 2
    by_phone = {item["phone"]: item for item in items}
    assert by_phone["9876500001"]["email"] == "ananya@example.com"
    assert by_phone["9876500001"]["credits_spent"] == 10
    assert by_phone["9876500001"]["shop_lead_id"] in result["shop_lead_ids"]

    # Marketplace now flags them as owned and quote excludes them.
    page = list_platform_leads(
        q="",
        gender="female",
        income_group="",
        age_band="",
        city="",
        state="",
        education_level="",
        occupation="",
        primary_language="",
        min_age=None,
        max_age=None,
        has_kids=None,
        min_spend=None,
        max_spend=None,
        min_order_count=None,
        min_lead_score=None,
        min_quality_score=None,
        tag="",
        facets="",
        limit=50,
        offset=0,
        shop_id="s1",
        db=db,
        employee=employee,
    )
    assert all(item.purchased for item in page.items)

    second_quote = quote_leads(db, "s1", {"gender": "female"}, [], None)
    assert second_quote["already_owned"] == 2
    assert second_quote["purchasable"] == 0

    # Re-buying the same audience skips owned-only, never recharges.
    second = purchase_leads(db, "s1", employee.id, {"gender": "female"}, [], None)
    assert second["purchased"] == 0
    assert second["credits_spent"] == 0
    assert second["balance_after"] == 10
    assert db.query(LeadPurchase).count() == 2


def test_purchase_merges_into_existing_shop_lead_instead_of_duplicating(db):
    _seed(db)
    employee = _employee(db)
    existing = Lead(
        shop_id="s1",
        name="Ananya S",
        phone="9876500001",
        city="",
        email="",
        source="whatsapp-export",
        stage="qualified",
        tags_text="SDA, women",
        notes="[whatsapp-export] From group export",
        lead_type="shop",
    )
    db.add(existing)
    db.commit()
    db.refresh(existing)

    topup_wallet(
        LeadWalletTopupIn(credits=20),
        shop_id="s1",
        db=db,
        employee=employee,
    )
    platform_lead = db.query(PlatformLead).filter_by(external_ref="PL-001").one()
    result = purchase_leads(db, "s1", employee.id, {}, [platform_lead.id], None)
    assert result["purchased"] == 1

    # No duplicate lead: the existing lead was enriched in place.
    assert db.query(Lead).filter_by(shop_id="s1").count() == 1
    merged = db.get(Lead, existing.id)
    assert result["shop_lead_ids"] == [existing.id]
    assert merged.name == "Ananya S"  # canonical name kept
    assert merged.source == "whatsapp-export"  # original source kept
    assert merged.stage == "qualified"  # platform 'new' never downgrades
    assert merged.platform_lead_id == platform_lead.id
    assert set(merged.tags) == {"SDA", "women", "premium", "parent"}
    assert merged.city == "Bengaluru"  # blank fields filled
    assert merged.email == "ananya@example.com"
    notes = merged.notes or ""
    assert '[platform] Alias: "Ananya Sharma"' in notes
    assert "Also seen from: platform" in notes
    assert "Purchased from Lead Marketplace" in notes
    purchase = db.query(LeadPurchase).filter_by(shop_id="s1").one()
    assert purchase.shop_lead_id == existing.id


def test_purchase_by_lead_ids_and_eligibility_rules(db):
    rows = [
        # Opted out -> ineligible.
        SAMPLE_ROWS[0].replace("opt-in", "opt-out"),
        # Do not call -> ineligible.
        SAMPLE_ROWS[1].replace(",false,opt-in,", ",true,opt-in,"),
        # Eligible.
        SAMPLE_ROWS[2],
    ]
    _seed(db, rows)
    employee = _employee(db)
    topup_wallet(
        LeadWalletTopupIn(credits=50),
        shop_id="s1",
        db=db,
        employee=employee,
    )

    leads = db.query(PlatformLead).order_by(PlatformLead.id).all()
    quoted = quote_leads(db, "s1", {}, [lead.id for lead in leads], None)
    assert quoted["purchasable"] == 1

    result = purchase_leads(
        db, "s1", employee.id, {}, [lead.id for lead in leads], None
    )
    assert result["purchased"] == 1
    assert result["skipped_ineligible"] == 2
    assert result["platform_lead_ids"] == [leads[2].id]
    assert result["balance_after"] == 40

    # Wallet endpoint reflects the purchase.
    wallet = read_wallet(shop_id="s1", db=db, employee=employee)
    assert wallet.balance == 40
    assert db.query(LeadCreditLedger).filter_by(shop_id="s1").count() == 2

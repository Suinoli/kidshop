from sqlalchemy import func, select

from app.models import ImportBatch, Lead
from app.services import import_leads

HEADER = "Name,Phone,Email,Company,City,Source,Stage,Tags,Gender,Notes"
CSV = "\n".join(
    [
        HEADER,
        'Anisha,9876500001,anisha@example.com,,Mumbai,whatsapp-export,new,"SDA, women",women,From WhatsApp',
        "SDA Contact 001,+91 99014 94494,,,,whatsapp-export,,SDA,,Phone only",
        "Duplicate Phone,9901494494,,,,,,SDA,,Should be skipped",
        'Rohan Mehta,9000000002,,,Pune,,contacted,"vip",male,Follow up',
        "No Phone Person,,,,,,,,,Missing phone",
        "No Phone Person,,,,,,,,,Duplicate name without phone",
        ",,,,,,,,,,",
    ]
)


def test_import_leads_creates_dedupes_and_maps_gender_tags(db):
    report = import_leads(db, CSV, "s1", "leads.csv")

    assert report.rows_read == 7
    assert report.created == 4  # Anisha, phone lead, Rohan, No Phone Person
    assert report.skipped == 3  # duplicate phone, duplicate blank-phone name, blank row
    assert report.errors == []
    assert db.scalar(select(func.count()).select_from(Lead)) == 4

    anisha = db.scalar(select(Lead).where(Lead.phone == "9876500001"))
    assert anisha.name == "Anisha"
    assert anisha.email == "anisha@example.com"
    assert anisha.city == "Mumbai"
    assert anisha.source == "whatsapp-export"
    assert anisha.stage == "new"
    assert set(anisha.tags) == {"SDA", "women"}
    assert anisha.notes == "From WhatsApp"

    phone_only = db.scalar(select(Lead).where(Lead.phone == "9901494494"))
    assert phone_only.name == "SDA Contact 001"
    assert phone_only.tags == ["SDA"]

    rohan = db.scalar(select(Lead).where(Lead.phone == "9000000002"))
    assert set(rohan.tags) == {"vip", "man"}
    assert rohan.stage == "contacted"
    assert rohan.source == "csv-import"

    no_phone = db.scalar(select(Lead).where(Lead.name == "No Phone Person"))
    assert no_phone.phone is None

    batch = db.scalar(select(ImportBatch).where(ImportBatch.kind == "leads"))
    assert batch is not None
    assert batch.shop_id == "s1"
    assert batch.report["details"]["leads_created"] == 4


def test_import_leads_reimport_updates_and_merges_tags(db):
    import_leads(db, CSV, "s1")

    second = "\n".join(
        [
            HEADER,
            "Anisha Updated,9876500001,new@example.com,,Thane,,qualified,premium,female,Updated row",
            'Rohan Mehta,9000000002,,,Pune,,contacted,"father",,Second pass',
        ]
    )
    report = import_leads(db, second, "s1", "leads2.csv")
    assert report.created == 0
    assert report.updated == 2
    assert db.scalar(select(func.count()).select_from(Lead)) == 4

    anisha = db.scalar(select(Lead).where(Lead.phone == "9876500001"))
    assert anisha.name == "Anisha Updated"
    assert anisha.email == "new@example.com"
    assert anisha.city == "Thane"
    assert anisha.stage == "qualified"
    assert set(anisha.tags) == {"SDA", "women", "premium"}
    assert anisha.notes == "Updated row"

    rohan = db.scalar(select(Lead).where(Lead.phone == "9000000002"))
    assert set(rohan.tags) == {"vip", "man", "father"}


def test_import_leads_dry_run_rolls_back(db):
    report = import_leads(db, CSV, "s1", "leads.csv", dry_run=True)
    assert report.created == 4
    assert report.dry_run is True
    assert db.scalar(select(func.count()).select_from(Lead)) == 0
    assert db.scalar(select(func.count()).select_from(ImportBatch)) == 0


def test_import_leads_rejects_unknown_shop(db):
    try:
        import_leads(db, CSV, "missing")
    except ValueError as exc:
        assert "Unknown shop" in str(exc)
    else:  # pragma: no cover
        raise AssertionError("expected ValueError for unknown shop")

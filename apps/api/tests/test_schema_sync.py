from sqlalchemy import create_engine, inspect, text

from app.schema_sync import ensure_schema


def test_ensure_schema_adds_columns_missing_from_existing_table():
    """A database created before a model change gets the new columns added."""
    engine = create_engine("sqlite+pysqlite:///:memory:")

    # Simulate a live database created before the Phase C/D migrations: the
    # products table exists but is missing the catalog columns.
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE products (id INTEGER PRIMARY KEY)"))

    ensure_schema(engine)

    columns = {col["name"] for col in inspect(engine).get_columns("products")}
    assert {"shop_id", "name", "category", "brand", "moderation_state"} <= columns

    # Table is still usable and new columns have usable defaults.
    with engine.begin() as conn:
        conn.execute(text("INSERT INTO products (id) VALUES (1)"))
        row = conn.execute(text("SELECT brand, moderation_state FROM products")).one()
    assert row[0] == ""
    assert row[1] == "approved"


def test_ensure_schema_is_idempotent():
    engine = create_engine("sqlite+pysqlite:///:memory:")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE products (id INTEGER PRIMARY KEY)"))

    ensure_schema(engine)
    ensure_schema(engine)  # must not raise (no duplicate column errors)

    columns = [col["name"] for col in inspect(engine).get_columns("products")]
    assert len(columns) == len(set(columns))

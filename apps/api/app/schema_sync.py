"""Idempotent schema reconciliation for ``AUTO_CREATE_TABLES`` deployments.

``Base.metadata.create_all()`` only creates *missing tables*; it never adds
columns to tables that already exist. On managed hosts such as Render the
database is often created on the first deploy and then reused, so columns that
were added in a later migration (for example the Phase C catalog attributes on
``products``) never make it to the live database. The queries then fail with an
opaque ``UndefinedColumn`` error, which surfaces as ``500 Internal Server
Error`` on endpoints that select the full row (e.g. ``GET /api/v1/products``).

``ensure_schema()`` closes that gap: it creates missing tables (like
``create_all``) and then adds any columns that exist on the models but not in
the database. It is additive-only and idempotent, so it is safe to run on every
boot. Real production deployments should still prefer ``alembic upgrade head``;
this keeps demo/preview environments self-healing.
"""

from __future__ import annotations

import logging
from decimal import Decimal

from sqlalchemy import inspect, text
from sqlalchemy.engine import Engine
from sqlalchemy.schema import Column

from app.models import Base

log = logging.getLogger(__name__)


def _literal(value: object) -> str | None:
    """Render a Python scalar as a SQL literal for a ``DEFAULT`` clause."""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, (int, float, Decimal)):
        return str(value)
    if isinstance(value, str):
        return "'" + value.replace("'", "''") + "'"
    return None


def _default_sql(column: Column, dialect_name: str) -> str | None:
    """Best-effort SQL default for a column that is being added in place."""
    if column.server_default is not None:
        rendered = str(column.server_default.arg).strip()
        # ``now()`` is Postgres-only; SQLite spells it CURRENT_TIMESTAMP.
        if dialect_name.startswith("sqlite") and rendered.lower() in {
            "now()",
            "current_timestamp",
        }:
            return "CURRENT_TIMESTAMP"
        return rendered

    default = column.default
    if default is not None and getattr(default, "is_scalar", False):
        literal = _literal(default.arg)
        if literal is not None:
            return literal

    type_name = column.type.__class__.__name__.lower()
    if "json" in type_name:
        # JSON columns need a valid JSON literal, not an empty string.
        arg = getattr(default, "arg", None)
        if callable(arg):
            try:
                arg = arg()
            except Exception:  # pragma: no cover - defensive
                arg = None
        return "'{}'" if isinstance(arg, dict) else "'[]'"

    if not column.nullable:
        # Non-nullable column without an explicit default: pick a benign,
        # type-appropriate value so the ALTER succeeds on populated tables.
        if any(
            key in type_name for key in ("int", "numeric", "float", "decimal", "real")
        ):
            return "0"
        if "bool" in type_name:
            return "false"
        return "''"

    return None


def ensure_schema(engine: Engine) -> None:
    """Create missing tables and add missing columns for existing tables."""
    Base.metadata.create_all(bind=engine)

    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    dialect = engine.dialect
    preparer = dialect.identifier_preparer

    with engine.begin() as conn:
        for table in Base.metadata.sorted_tables:
            if table.name not in existing_tables:
                # Freshly created by create_all() above with the full schema.
                continue

            db_columns = {col["name"]: col for col in inspector.get_columns(table.name)}

            for column in table.columns:
                if column.name not in db_columns:
                    ddl = (
                        f"ALTER TABLE {preparer.format_table(table)} "
                        f"ADD COLUMN {preparer.format_column(column)} "
                        f"{column.type.compile(dialect=dialect)}"
                    )
                    default = _default_sql(column, dialect.name)
                    if default is not None:
                        if column.nullable:
                            ddl += f" DEFAULT {default}"
                        else:
                            ddl += f" NOT NULL DEFAULT {default}"
                    log.warning(
                        "schema_sync: adding missing column %s.%s",
                        table.name,
                        column.name,
                    )
                    conn.execute(text(ddl))
                elif column.nullable and not db_columns[column.name].get(
                    "nullable", True
                ):
                    # Existing column became optional in the models (e.g.
                    # pos_sale_lines.product_id for custom line items).
                    if dialect.name.startswith("postgresql"):
                        log.warning(
                            "schema_sync: dropping NOT NULL on %s.%s",
                            table.name,
                            column.name,
                        )
                        conn.execute(
                            text(
                                f"ALTER TABLE {preparer.format_table(table)} "
                                f"ALTER COLUMN {preparer.format_column(column)} "
                                "DROP NOT NULL"
                            )
                        )

            # Recreate indexes that exist on the model but not in the database
            # (e.g. an indexed column added after the table was first created).
            existing_indexes = {
                index["name"] for index in inspector.get_indexes(table.name)
            }
            for index in table.indexes:
                if index.name and index.name not in existing_indexes:
                    log.warning(
                        "schema_sync: creating missing index %s on %s",
                        index.name,
                        table.name,
                    )
                    index.create(bind=conn)

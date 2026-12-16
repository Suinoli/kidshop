import argparse
import json
from pathlib import Path

from app.db import SessionLocal, engine
from app.models import Base
from app.seed import seed_database
from app.services import import_customers, import_leads, import_products, import_sales
from app.services.import_platform_leads import import_platform_leads


def create_tables() -> None:
    Base.metadata.create_all(bind=engine)
    print("Tables created.")


def seed() -> None:
    Base.metadata.create_all(bind=engine)
    with SessionLocal() as db:
        seed_database(db)
    print("Demo shops + employees seeded (password: demo1234).")


def run_import(
    kind: str, path: str, shop_id: str, dry_run: bool, batch_size: int | None
) -> None:
    content = Path(path).read_text(encoding="utf-8-sig")
    with SessionLocal() as db:
        if kind == "products":
            report = import_products(
                db, content, shop_id, Path(path).name, dry_run, batch_size=batch_size
            )
        elif kind == "leads":
            report = import_leads(db, content, shop_id, Path(path).name, dry_run)
        else:
            report = import_customers(
                db, content, shop_id, Path(path).name, dry_run, batch_size=batch_size
            )
    print(json.dumps(report.model_dump(), indent=2, default=str))


def import_sales_files(
    sales_path: str,
    items_path: str,
    shop_id: str,
    dry_run: bool,
    batch_size: int | None,
) -> None:
    sales_content = Path(sales_path).read_text(encoding="utf-8-sig")
    items_content = Path(items_path).read_text(encoding="utf-8-sig")
    filename = f"{Path(sales_path).name} + {Path(items_path).name}"
    with SessionLocal() as db:
        report = import_sales(
            db,
            sales_content,
            items_content,
            shop_id,
            filename,
            dry_run,
            batch_size=batch_size,
        )
    print(json.dumps(report.model_dump(), indent=2, default=str))


def import_platform(path: str, dry_run: bool) -> None:
    content = Path(path).read_text(encoding="utf-8-sig")
    with SessionLocal() as db:
        report = import_platform_leads(db, content, Path(path).name, dry_run)
    print(json.dumps(report.model_dump(), indent=2, default=str))


def main() -> None:
    parser = argparse.ArgumentParser(description="ShopKid API maintenance CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    sub.add_parser("create-tables", help="Create database tables")
    sub.add_parser("seed", help="Create tables and seed demo shops/employees")

    for kind in ("import-products", "import-customers", "import-leads"):
        p = sub.add_parser(kind)
        p.add_argument("path")
        p.add_argument("--shop", default="s1")
        p.add_argument("--dry-run", action="store_true")
        p.add_argument(
            "--batch-size",
            type=int,
            default=500,
            help="Commit every N rows (0 = one transaction). Use ~500 for remote DBs.",
        )

    p = sub.add_parser(
        "import-sales",
        help="Import historical sales CSV plus sale-items CSV for Rebuy Radar",
    )
    p.add_argument("sales_path")
    p.add_argument("items_path")
    p.add_argument("--shop", default="s1")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument(
        "--batch-size",
        type=int,
        default=500,
        help="Commit every N rows (0 = one transaction). Use ~500 for remote DBs.",
    )

    p = sub.add_parser(
        "import-platform-leads",
        help="Import the global platform-lead marketplace catalog from CSV",
    )
    p.add_argument("path")
    p.add_argument("--dry-run", action="store_true")

    args = parser.parse_args()

    if args.command == "create-tables":
        create_tables()
    elif args.command == "seed":
        seed()
    elif args.command == "import-products":
        run_import("products", args.path, args.shop, args.dry_run, args.batch_size)
    elif args.command == "import-customers":
        run_import("customers", args.path, args.shop, args.dry_run, args.batch_size)
    elif args.command == "import-leads":
        run_import("leads", args.path, args.shop, args.dry_run, args.batch_size)
    elif args.command == "import-sales":
        import_sales_files(
            args.sales_path,
            args.items_path,
            args.shop,
            args.dry_run,
            args.batch_size,
        )
    elif args.command == "import-platform-leads":
        import_platform(args.path, args.dry_run)


if __name__ == "__main__":
    main()

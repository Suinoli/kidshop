# ShopKid API — FastAPI + PostgreSQL

Backend for the marketplace, POS, per-shop CRM, staff/auth and assisted orders, with **legacy POS CSV import** for `products.csv` and `customers.csv`.

## Stack

- **FastAPI** + **SQLAlchemy 2.0** + **Pydantic v2**
- **PostgreSQL** (psycopg 3)
- **Alembic** migrations
- JWT auth (PBKDF2 password hashing)

## Structure

```
apps/api/
  app/
    main.py            # FastAPI app, CORS, startup (create tables + seed)
    config.py          # env settings
    db.py              # engine + session
    models.py          # shops, products, variants, customers, employees, assisted_orders, import_batches
    schemas.py         # Pydantic request/response models
    security.py        # PBKDF2 + JWT
    seed.py            # demo shops + employees
    routers/           # shops, products, customers, auth, staff, imports, assisted_orders
    services/          # CSV importers (products, customers)
    cli.py             # create-tables, seed, import-products, import-customers
  alembic/             # migrations
  tests/               # importer tests (SQLite)
  requirements.txt
  .env.example
```

## Quick start

```bash
# 1. Database (Docker)
docker compose up -d db

# 2. Python env
cd apps/api
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
cp .env.example .env

# 3. Schema + demo shops/employees
.venv/bin/python -m app.cli seed
#    or: .venv/bin/alembic upgrade head

# 4. Run
.venv/bin/uvicorn app.main:app --reload --port 8000
```

OpenAPI docs: <http://localhost:8000/docs>

### Demo logins (password `demo1234`)

| Email | Role |
|---|---|
| `admin@s1.shopkid.test` | Store admin (S1) |
| `cashier@s1.shopkid.test` | Cashier (S1) |
| `manager@s1.shopkid.test` | Manager (S1) |
| `admin@s2.shopkid.test` | Store admin (S2) |

## Importing the legacy POS data

### CLI (recommended for the first bulk load)

```bash
cd apps/api
.venv/bin/python -m app.cli import-products ../../products.csv --shop s1
.venv/bin/python -m app.cli import-customers ../../customers.csv --shop s1
# add --dry-run to validate + roll back
```

`nx` targets are also available: `nx import-products api`, `nx import-customers api`, `nx seed api`.

### HTTP (multipart)

```bash
curl -F "file=@products.csv"  "http://localhost:8000/api/v1/imports/products?shop_id=s1&dry_run=true"
curl -F "file=@products.csv"  "http://localhost:8000/api/v1/imports/products?shop_id=s1"
curl -F "file=@customers.csv" "http://localhost:8000/api/v1/imports/customers?shop_id=s1"
```

Each import returns a report:

```json
{
  "kind": "products", "shop_id": "s1", "rows_read": 10708,
  "created": 13778, "updated": 0, "skipped": 0, "errors": [],
  "details": { "products_created": 3070, "variants_created": 10708 }
}
```

### Products mapping

The legacy export is **variant-level** (one row per product + size). Rows are grouped by `Product`.

| Legacy column | Target |
|---|---|
| `Product` | `products.name` (group key per shop) |
| `Variant` | `product_variants.size` (blank → `One Size`) |
| `Category` | `products.category` |
| `Barcode` | `product_variants.barcode` |
| `Sku Id` / `Product Code` / barcode | `product_variants.sku` |
| `Unit Price` | `products.unit_price` + variant price |
| `Price with Tax` | `products.price_with_tax` |
| `Tax` | `products.tax_percent` |
| `Discount` | `products.discount_percent` |
| `Purchase Unit Price` | `products.purchase_price` |
| `Qty` | `product_variants.raw_qty`; `stock = max(qty, 0)` |
| `Show Online` | `products.is_online` |
| `Not For Sale` | `products.is_not_for_sale` |
| `Description` | `products.description` |

**Edge cases handled:** 1,289 blank variants → `One Size`; 200 duplicate barcodes allowed (variant identity is `product + size`); negative quantities are clamped to `0` but preserved in `raw_qty`.

### Customers mapping

| Legacy column | Target |
|---|---|
| `Name` | `customers.name` |
| `Phone` | `customers.phone` — digits only, last 10 for Indian numbers |
| `Email` | `customers.email` |
| `Company` | `customers.company` |
| `Billing Address 1/2, City, State, Pincode, Country` | matching address fields |
| `Group` | `customers.tags` |
| `Notes` | `customers.notes` |
| `Opening Balance` | `customers.opening_balance` |
| `Net Balance` | `customers.net_balance` |
| `Credit Limit` | `customers.credit_limit` |
| `Discount` | `customers.discount_percent` |

**Rules:** skip the placeholder `Default Customer`; dedupe within the file by phone; phone-less rows dedupe by name; upsert by `(shop_id, phone)`. CRM is **per shop** — importing into `s1` never leaks into `s2`.

### Verified results on the real files

| File | Rows | Result |
|---|---|---|
| `products.csv` | 10,708 | **3,070 products**, 10,708 variants, 0 skipped, 0 errors |
| `customers.csv` | 3,915 | **3,904 customers**, 11 skipped (1 placeholder + 10 duplicate phones) |

Re-running an import is **idempotent** (updates, never duplicates).

### Pagination & search

`/products` and `/customers` return `{ items, total, limit, offset }`. Use `limit`/`offset` for pages (max 500). Customer `q` matches the name or a phone number in **any format** — the query is reduced to the last 10 digits (e.g. `+91 97114 52879` matches `9711452879`).

Product sizes are **variants**, not separate products: each product row carries a `variants[]` array with its own `size`, `stock` and `barcode`.

## API endpoints

| Method | Path | Notes |
|---|---|---|
| GET | `/health` | |
| GET | `/api/v1/shops` | |
| GET | `/api/v1/products?shop_id=&q=&online_only=&limit=&offset=` | paginated `{items,total,limit,offset}`; each product has `variants[]` |
| GET | `/api/v1/products/summary?shop_id=` | product count, units, inventory value |
| GET | `/api/v1/products/cross-store?q=&exclude_shop_id=` | availability at OTHER shops |
| GET | `/api/v1/products/{id}` | |
| GET | `/api/v1/products/barcode/{barcode}?shop_id=` | barcode → product + variants |
| GET | `/api/v1/customers?shop_id=&q=&limit=&offset=` | paginated; `q` matches name or normalised phone |
| GET | `/api/v1/customers/summary?shop_id=` | total, repeat %, new this month, avg spend |
| GET | `/api/v1/customers/{id}` | |
| POST | `/api/v1/customers?shop_id=` | auth + same shop |
| POST | `/api/v1/pos-sales` | auth; creates sale, decrements variant stock, updates customer stats |
| GET | `/api/v1/pos-sales?shop_id=&from=&to=&limit=&offset=` | auth; date range `YYYY-MM-DD`, paginated |
| POST | `/api/v1/auth/login` | returns JWT + employee |
| GET | `/api/v1/staff?shop_id=` | auth, same shop |
| POST | `/api/v1/staff` | requires `staff.manage` |
| PATCH | `/api/v1/staff/{id}/status?status=active\|disabled` | requires `staff.manage` |
| POST | `/api/v1/imports/products` | multipart, `dry_run` supported |
| POST | `/api/v1/imports/customers` | multipart, `dry_run` supported |
| GET | `/api/v1/imports?shop_id=` | import history |
| GET | `/api/v1/assisted-orders?shop_id=` | auth, same shop |
| POST | `/api/v1/assisted-orders` | auth, booking shop only |

## Business decisions encoded

- **Per-shop CRM** — `customers.shop_id` + unique `(shop_id, phone)`.
- **Assisted order** — `fulfilment_shop_id = referring_shop_id` (booking shop handles pickup & delivery).
- **Seller / agent** — `seller_of_record_shop_id = owning_shop_id`; referring shop is the agent.
- **Commission** — paid by the owning shop (`commission_paid_by_shop_id = owning_shop_id`).

## Production notes
- Use `alembic upgrade head` (not `AUTO_CREATE_TABLES`) in production; set `AUTO_CREATE_TABLES=false`, `SEED_DEMO=false`.
- Replace demo credentials; rotate `JWT_SECRET`.
- Imports run synchronously; for very large files move to a background worker (Celery/Arq) — the report shape stays the same.
- Add rate limiting + audit logging before exposing writes publicly.

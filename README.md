# ShopKid — POS (Nx monorepo)

React + TypeScript POS, built with Nx. This is the **first app** of the marketplace; the old static HTML files are no longer used.

## Decisions locked in

| Decision | Choice |
|---|---|
| CRM relationship | **Per-shop** — each shop has its own customer relationships (verified: S1 sees 8, S2 sees 2) |
| Cross-sell fulfilment | **Assisted order** — the booking shop is responsible for pickup & delivery |
| Commission payer | **Owning shop** pays the agent commission |
| Seller / agent | **Owning shop is seller of record**; referring shop is an **agent** |

## Stack

- **Nx** monorepo
- **React 18 + TypeScript**
- **TanStack Query** — server state / data fetching
- **TanStack Table** — CRM and cross-store tables (sortable)
- **Zod** — runtime validation of every domain object
- **Zustand** — local cart state

## Marketing hub

The POS Marketing page has **SMS & WhatsApp**, **Google Marketing**, **Rebuy Radar** (repeat-purchase reminders) and **Segments** tabs. See [`docs/marketing-hub.md`](docs/marketing-hub.md) for Meta/Twilio connection steps, scheduling, and prediction rules.

## Run

```bash
npm install
npx nx serve pos        # POS      → http://localhost:4200
npx nx serve seller     # Seller   → http://localhost:4300
npx nx serve api        # API      → http://localhost:8000/docs
npm start               # pos + seller
npx nx build seller     # production build -> dist/apps/seller
npx nx graph
```

## Deploy (Railway — production)

Production runs entirely on Railway: **Postgres**, **shopkid-api** (FastAPI Dockerfile), **pos** and **storefront** (Nx/Vite static builds). Merging to `main` triggers CI checks and then auto-deploys each service (Railway waits for GitHub checks to pass).

```bash
npm run railway:status     # services, domains, deployment status, health
npm run railway:domains    # custom domains + DNS requirements
npm run railway:deploy     # redeploy api + pos + storefront from main
npm run railway:deploy -- api
npm run railway:logs -- api
npm run railway:seed       # import products.csv + customers.csv
npm run railway:setup      # idempotent provisioning / reconciliation
```

Full guide: [`docs/deployment-railway.md`](docs/deployment-railway.md).

## Backend + legacy data import

```bash
docker compose up -d db
cd apps/api && python3 -m venv .venv && .venv/bin/pip install -r requirements.txt
cp .env.example .env
.venv/bin/python -m app.cli seed
.venv/bin/uvicorn app.main:app --reload --port 8000

# import old POS exports
.venv/bin/python -m app.cli import-products ../../products.csv --shop s1
.venv/bin/python -m app.cli import-customers ../../customers.csv --shop s1
```

See `apps/api/README.md` for the full CSV column mapping, endpoints, and verified import counts.

## Frontend ↔ API

The POS and Seller apps call the FastAPI backend via React Query with JWT auth.

- API base URL defaults to `http://localhost:8000/api/v1`.
- Override with `VITE_API_URL` (e.g. `VITE_API_URL=https://api.example.com/api/v1 npx nx serve pos`).
- The JWT comes from the persisted auth store (`shopkid-seller-auth`); a `401` clears the session and returns to login.
- Login on both apps with `admin@s1.shopkid.test` / `demo1234`.
- POS is scoped to the signed-in employee's shop; cross-store booking requires that shop's token.

If the API is not running, the UI shows a clear "Cannot reach the API" error instead of mock data.

## Seller login (demo)

Password for all demo accounts: **demo1234**

| Email | Role | Can manage staff? |
|---|---|---|
| `admin@s1.shopkid.test` | Store admin (S1) | ✅ |
| `cashier@s1.shopkid.test` | Cashier (S1) | ❌ |
| `manager@s1.shopkid.test` | Manager (S1) | ❌ |
| `admin@s2.shopkid.test` | Store admin (S2) | ✅ (S2 only) |

A **Store admin** can add employees to *their own* store (Staff tab): name, email, phone, role and per-permission checkboxes. New employees start as `invited`. The cashier account proves role-based hiding of the Staff section.

## Structure

```
apps/
  pos/                        # POS application (Billing, CRM, Cross-store, Assisted orders)
  seller/                     # Seller app (login, overview, staff & access management)
  api/                        # FastAPI + PostgreSQL backend (imports, CRM, staff, assisted orders)
libs/shared/
  schemas/                    # Zod schemas + inferred TS types (single source of truth)
  api/                        # HTTP client + React Query hooks (JWT aware)
  state/                      # Zustand cart + auth stores + money helpers
```

### Where the decisions live

- `libs/shared/schemas/src/index.ts` — `Customer.shopId` (per-shop CRM) and `AssistedOrder` with `owningShopId`, `referringShopId`, `fulfilmentShopId`, `sellerOfRecordShopId`, `commissionPaidByShopId`.
- `libs/shared/api/src/client.ts` — HTTP calls + adapters; `fetchCustomers(shopId)` is isolated per shop and `createAssistedOrder()` maps to the backend, which sets `fulfilment_shop_id = referring_shop_id`, `seller_of_record_shop_id = owning_shop_id`, `commission_paid_by_shop_id = owning_shop_id`.
- `apps/pos/src/app/views/CrossStoreView.tsx` — availability + assisted-order booking.
- `apps/pos/src/app/views/AssistedOrdersView.tsx` — shows seller-of-record vs fulfilment shop and who paid commission.

## Data

The apps now read live data from the FastAPI backend (PostgreSQL). Import the legacy exports with:

```bash
cd apps/api
.venv/bin/python -m app.cli import-products ../../products.csv --shop s1
.venv/bin/python -m app.cli import-customers ../../customers.csv --shop s1
```

`libs/shared/api/src/mock.ts` is kept for reference only and is no longer exported or used by the UI.

## Staff & permissions

- `StaffRole` = `store_admin | manager | cashier | inventory`.
- Permissions: `pos.billing, orders.manage, inventory.manage, products.manage, reports.view, staff.manage, settings.manage`.
- `ROLE_PERMISSIONS` in `libs/shared/schemas` provides defaults; the admin can customise them in the form.
- `createEmployee(shopId, input)` posts to `/staff`; the server takes the shop from the JWT, so an admin can only add employees to their own store.
- Auth session is stored in Zustand (`useAuthStore`, persisted to localStorage).

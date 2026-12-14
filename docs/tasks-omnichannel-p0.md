# Task List — Omnichannel Commerce P0 (Kidone)

> Status: Planning / pre‑implementation
> Companion: `requirements-omnichannel-p0.md` (requirement IDs `FR-*`)
> Legend: `[ ]` todo · `[~]` in progress · `[x]` done · **P0** must‑ship · **P1** later · **(TBD)** blocked on a decision
> Working conventions: Python/FastAPI (`apps/api`), React/Vite (`apps/pos`, `apps/seller`, planned storefront), PostgreSQL (Neon), Alembic migrations, pytest.

## How to use
- Work phase‑by‑phase; **Phase A gates everything** (shared foundation).
- Each task lists the requirement(s) it satisfies and the likely module/files.
- Definition of Done (DoD) at the bottom applies to every task.

---

## Dependency overview

```mermaid
flowchart LR
  A[Phase A: Foundation] --> B[Phase B: Seller onboarding]
  A --> C[Phase C: Catalog]
  C --> D[Phase D: POS & inventory]
  D --> E[Phase E: E-commerce & marketplace]
  D --> F[Phase F: Orders & fulfillment]
  E --> F
  F --> G[Phase G: Hardening & QA]
```

---

## Phase A — Shared foundation (prerequisite for all areas)

> **Status: foundation implemented** (A1/A2/A3 core). Files: `app/models.py` (`SellerLocation`, `AuditEvent`, `EventOutbox`, `IdempotencyKey`, `SizeTaxonomy`, `FeatureFlag`), `app/services/{audit,events,taxonomy}.py`, `app/routers/ops.py`, `app/deps.py` (`ensure_shop_access`), migration `b2c3d4e5f6a7`. Tests: `tests/test_phase_a.py`.

### A1. Multi‑tenancy & identity  *(FR-X-1, FR-X-2)*
- [x] Audit current `Shop`/`Employee` model; design `SellerAccount` + `SellerLocation` migration path (added `SellerLocation`, gap analysis in requirements §9)
- [~] Add `seller_id`/`location_id` scoping to all tenant tables and queries (helper + `SellerLocation` done; per‑table FK rollout ongoing)
- [x] Implement server‑side RBAC dependency (`app/permissions.py`) enforcing role→permission (`require_permission`) + `ensure_shop_access` tenant guard
- [x] Add tests proving cross‑tenant access is denied (`test_phase_a.py`)

### A2. Audit & events  *(FR-X-3, FR-X-4)*
- [x] Add `AuditEvent` table + `record_audit()` writer (wired into staff create/status)
- [x] Add idempotency‑key handling for cross‑boundary writes (`EventOutbox.idempotency_key` dedupe + `IdempotencyKey` table)
- [x] Stand up outbox (`EventOutbox`) with `process_pending`, retry, and DLQ (`attempts` → `dlq`)
- [x] Add ops endpoints to inspect audit/events, requeue failed events (`/ops/*`)

### A3. Taxonomy & config  *(FR-X-5)*
- [x] Normalized size/age taxonomy table + seed (`IN_KIDS`, 14 rows)
- [x] Location policy config (`allow_negative_stock`, `adjustment_approval_threshold` on `SellerLocation`)
- [x] Feature flags for external channels (`feature_flags`, seeded disabled)

**Exit criteria:** migrations applied; RBAC + audit enforced; event outbox processes a sample event end‑to‑end. ✅ (unit‑tested + applied to Postgres)

---

## Phase B — Seller onboarding & workspace  *(FR-SO-*, P0)*

> **Status: backend + onboarding UI implemented** (B1–B5 core). Backend files: `app/models.py` (`SellerProfile`, `PayoutProfile`, `OnboardingTask`), `app/services/onboarding.py`, `app/routers/sellers.py`, migration `c3d4e5f6a7b8`. UI: `apps/seller/src/app/views/OnboardingView.tsx` + shared `client.ts`/`hooks.ts`/`schemas`. Tests: `tests/test_phase_b.py`. Endpoints under `/api/v1/sellers/me/*` (tenant-scoped).

### B1. Seller profile & business type  *(FR-SO-1)*
- [x] `GET/PUT /sellers/me` + schemas (`SellerProfileIn/Out`, `SellerMeOut`)
- [x] Business‑type selector validation (`store | multi_location | brand | combination`) + required fields (name, email)
- [x] Seller app onboarding wizard step 1 (`apps/seller` — `OnboardingView`, profile + locations + payout + progress)
- [x] Seller **self‑registration**: `POST /sellers/register` (creates shop + profile + default warehouse + owner login) + Login “Create a new seller account” (`RegisterView`)

### B2. Locations  *(FR-SO-2)*
- [x] `SellerLocation` model + CRUD endpoints (`GET/POST/PATCH /sellers/me/locations`)
- [x] Address + IANA timezone validation; fulfillment options enum
- [ ] Location selector wired into inventory + POS (Phase D)

### B3. Payout & tax placeholders  *(FR-SO-3)*
- [x] `PayoutProfile` model + validation (bank/UPI/GSTIN), masked account numbers, verification status
- [ ] Gate payout‑dependent actions until verification policy defined (TBD)

### B4. RBAC invite flow  *(FR-SO-4)*
- [~] Staff invite endpoint + pending→active (`staff` router exists; `PATCH /staff/{id}/status`); accept‑invite/token flow still TODO
- [x] Role→permission map + enforcement (`require_permission`, `ensure_shop_access`)
- [x] Seller app Staff view: invite + role assignment (pre‑existing `StaffView`)

### B5. Onboarding progress & sample catalog  *(FR-SO-5, FR-SO-6)*
- [x] `OnboardingTask` model + progress endpoint (`GET/POST /sellers/me/onboarding[/recompute]`)
- [x] Gate steps on prerequisites (catalog blocked until business profile exists; gates TBD)
- [ ] Namespaced sample/demo catalog clearly flagged as demo (Phase C)

**Exit criteria:** a seller can be created, add a location, invite staff, and see onboarding progress; demo data is never mixed with real data. ✅ backend

---

## Phase C — Catalog & product information  *(FR-CAT-*, P0)*

> **Status: backend implemented** (C1–C5 core). Files: `app/models.py` (extended `Product`, `ProductImage`, `ChannelListing`, `ModerationReview`), `app/services/catalog.py`, `app/routers/products.py` (create/update), `app/routers/catalog.py` (channels/moderation/export), migration `d4e5f6a7b8c9`. Tests: `tests/test_phase_c.py`. Schema applied to Postgres (12 new product columns + 3 tables).

### C1. Product & variant model  *(FR-CAT-1, FR-CAT-6)*
- [x] Alembic migration: added `brand`, `color`, `age_range`, `size_system`, `fit`, `material`, `care`, `occasion`, `season`, `gender`, `safety_info`, `moderation_state`
- [x] `ProductImage` table + ordering
- [x] SKU uniqueness within seller scope (service validation on create/update)

### C2. Kids‑fashion attributes  *(FR-CAT-2)*
- [x] Validation: publish requires an age range or size (kids attribute)
- [~] Map seller size labels → normalized taxonomy (taxonomy exists Phase A; product create does not yet normalize labels)
- [x] Block publish to channels when required kids attributes missing

### C3. Canonical + per‑channel overrides  *(FR-CAT-3)*
- [x] `ChannelListing` table (kidone + amazon/flipkart/myntra) with `status`, `overrides` JSON, `last_synced_at`
- [~] Override revert‑to‑canonical via `channel_view` merge (empty overrides ignored); no dedicated revert endpoint/change-history yet

### C4. Import/export & validation  *(FR-CAT-4)*
- [ ] Extend importer (`services/import_products.py`) to validate new fields + emit row/field errors
- [~] Downloadable error report (existing `ImportReport` errors/`MAX_ERRORS`) — not yet a downloadable file
- [x] Catalog export endpoint (`GET /catalog/export`, CSV)

### C5. Moderation & ownership  *(FR-CAT-5)*
- [x] Duplicate heuristics (name+brand) + missing‑safety flag → `pending` state
- [x] Moderation review actions (`POST /catalog/products/{id}/moderation`, approve/reject + reason) + audit
- [x] Pending items blocked from publish (`validate_for_publish` rejects non‑approved)
- [ ] Admin console moderation view (`planning-03-admin.md`)

**Exit criteria:** create/import products with kids attributes, per‑channel overrides, moderation gating; invalid imports produce downloadable errors. ✅ (create + gating + channels; importer/export-report UI remaining)

---

## Phase D — Omnichannel POS & inventory  *(FR-INV-*, FR-POS-*)*

> **Status: backend + inventory UI implemented** (D1–D5 core). Files: `app/models.py` (`StockLevel`, `InventoryLedger`, `Reservation`; `SellerLocation.low_stock_threshold`), `app/services/inventory.py`, `app/routers/inventory.py`, POS integration in `app/routers/pos_sales.py`, migration `e5f6a7b8c9d0`. UI: `apps/seller/src/app/views/InventoryView.tsx` (+ shared client/hooks/schemas). Tests: `tests/test_phase_d.py`. Schema applied to Postgres (3 tables + 1 column).

### D1. Inventory ledger  *(FR-INV-1)*
- [x] `InventoryLedger` + `StockLevel` tables (event‑sourced; on‑hand/available snapshots)
- [x] Service layer mutations: receive, sale, reservation, release, adjust, transfer, damage
- [x] Ledger ↔ `StockLevel` snapshots + sync `ProductVariant.stock`; backfill from existing stock (`/inventory/backfill`)

### D2. Reservations  *(FR-INV-2)*
- [x] `Reservation` model with `expires_at`, `origin` (web/pos), `order_ref`
- [~] Reserve/release on expiry (`release_expired` + `/inventory/maintenance/release-expired`); checkout success/failure wiring lands in Phase E
- [~] Scheduled job to release expired reservations (endpoint + lazy call available; cron/TBD)

### D3. Negative‑stock policy  *(FR-INV-3)*
- [x] Per‑location policy check before decrement (`SellerLocation.allow_negative_stock`)
- [x] Block over‑sell (disallowed) or allow negative (allowed) — available can go negative
- [x] Tests for both policy modes

### D4. Counts, transfers, low stock  *(FR-INV-4, FR-INV-5)*
- [x] Stock count/adjustment flow → adjustment events + reason required (role via `inventory.manage`)
- [~] Transfers (`/inventory/transfer`) — immediate move; in‑transit state not modeled yet
- [x] Low‑stock endpoint (`/inventory/low-stock`) using per‑location threshold
- [x] Backfill button in Inventory UI (`/inventory/backfill` via `useBackfillInventory`)

### D5. Availability service  *(FR-POS-1)*
- [x] `GET /api/v1/inventory/availability/{variant_id}?location_id=` → on‑hand/reserved/available
- [~] POS reflects availability via `variant.stock` sync; storefront/product endpoints not yet switched to ledger

### D6. POS workflows  *(FR-POS-2)*
- [ ] Server‑side discount/refund permission enforcement (extend `pos_sales`)
- [~] Barcode/SKU lookup exists (`/products/barcode/{barcode}`); not yet resolved to per‑location availability
- [~] POS UI shows stock (now mirrors available); explicit availability display TBD
- [x] Seller **Inventory UI** (stock table, low-stock, receive/adjust, ledger) — `InventoryView`

### D7. Offline POS  *(FR-POS-3, TBD)*
- [ ] Design offline queue + temporary reservations + conflict resolution (TBD)
- [ ] Local staging + reconnect sync with success/failure logging
- [ ] Conflict resolution UI (rules TBD)

**Exit criteria:** POS sale decrements ledger; online reservation holds stock; no oversell when disallowed; expiry releases stock; over‑sell blocked or flagged. ✅ (backend, unit‑tested + live smoke)

---

## Phase E — E‑commerce & marketplace  *(FR-EC-*, P0 Kidone / P1 external)*

> **Status: E1 + E2/E3 core + E4 lifecycle + E5 channel framework implemented** — public read APIs (`app/routers/storefront.py`, `app/schemas_storefront.py`) at `/api/v1/storefront/*`; new `apps/storefront` React app (Home, Listing with URL filters/sort/pagination, PDP, Shops, Shop profile, server-backed multi-shop cart, checkout with per-shop fulfilment + promo codes, order confirmation + cancel). Checkout quote/place revalidate stock/price; `place` requires `Idempotency-Key`; guest order lookup by phone. Orders live in `store_orders` / `store_seller_orders` / `store_order_lines` / `store_order_events` (migration `j9e0f1a2b3c4`); server cart + promotions in migration `k1e2f3a4b5c6`. Tests: `tests/test_storefront.py`, `tests/test_storefront_checkout.py`, `tests/test_storefront_cart_promotions.py`. Full order state machine + seller listing sync + promotion stacking UI remain.

### E1. Storefront read APIs  *(FR-EC-1, FR-EC-2)*
- [x] Public catalog API: search, category nav, filters (size/age, brand, price, occasion, color, availability) — `GET /storefront/products` + `/facets`
- [x] PDP API: canonical + attribution + per‑variant availability + delivery/returns info — `GET /storefront/products/{id}`
- [x] Build storefront app (from `planning-01-storefront.md` prototypes) — `apps/storefront` (`nx serve storefront`, port 4400)

### E2. Cart & multi‑seller  *(FR-EC-3)*
- [x] `Cart`/`CartItem` with seller attribution — server `store_carts` / `store_cart_items` + `/storefront/cart/*`; storefront cart is server-backed
- [~] Per‑seller shipping/delivery; block/redirect un‑shippable lines — per-shop delivery/pickup + ₹49 delivery fee in quote/place; addressability validation pending
- [x] Cart UI with split‑shipment disclosure — per-shop groups in `CartView` and checkout

### E3. Checkout & revalidation  *(FR-EC-4, FR-EC-5)*
- [x] Revalidate price + inventory immediately before payment — `POST /storefront/checkout/quote`; `place` re-runs validation and blocks on conflict
- [x] Conflict UI (accept‑update / remove) — conflicts surfaced in checkout, place disabled, link back to cart
- [~] `Promotion` model + priority rules + role gating — `promotions` table, `POST /promotions` (settings.manage/products.manage), checkout promo code with date/min-subtotal/usage checks and per-shop discount distribution; multi-code priority stacking UI pending

### E4. Order lifecycle & listing status  *(FR-EC-6, FR-EC-7)*
- [x] Create `Order` on checkout; state machine with allowed transitions + audit — `POST /storefront/orders/{ref}/transition` enforces created→paid→reserved→picked→shipped→delivered→returned→refunded, plus cancel; each move writes an `order.*` event; guest cancel releases stock
- [~] Seller per‑listing status surface (draft/published/rejected/error) — `ProductUpdate.status` + product editor select; non-active listings excluded from storefront; dedicated listing health/sync UI pending
- [ ] Sync SLA placeholder (numeric TBD)

> Also added in this slice: per-shop **categories** and **tags** (`/categories`, `/tags`, product editor), and the shop setting **Hide out-of-stock products online** (`pos_settings.hide_out_of_stock_online`, enforced by all storefront queries).

### E5. External channels  *(FR-EC-8, P1, TBD)*
- [x] Channel connection framework behind feature flags (Amazon/Flipkart/Myntra) — `channel_connections` / `channel_sync_logs` (migration `m3a4b5c6d7e8`); `/channels` overview, connect/disconnect, simulated health check; all writes return 403 unless `external_channels` **and** `channel.<name>` flags are enabled (`PATCH /ops/feature-flags/{key}`)
- [x] Listing publish + error/sync status (only after API/partner approval) — `POST /channels/listings/{product_id}/{channel}/publish|unpublish`, `POST /channels/{channel}/resync`, `GET /channels/listings|sync-logs`; publishing reuses the Kidone validation gate, records `external_listing_id` + timestamps, and stores failures as `status='error'` with a sync-log entry. No marketplace API calls are made until partner access is approved — `services/channels.py` is the single adapter seam.
- [x] Seller UI: **Channels** view (`apps/seller`) with per-marketplace cards, flag state, health check, resync, listing table and sync history.

**Exit criteria:** shopper can search → PDP → cart → checkout with revalidation → order created; multi‑seller disclosure shown. ✅ Channel framework is flag-gated and adapter-ready for P1 partner access.

---

## Phase F — Order & fulfillment management  *(FR-ORD-*, P0)*

### F1. Unified order view  *(FR-ORD-1)*
- [ ] `Order`, `SellerOrder` (slice), `OrderLine` models
- [ ] Seller order list filtered by channel/location/date/status

### F2. Picking/packing  *(FR-ORD-2)*
- [ ] Pick lists per location; mark picked/packed
- [ ] Decrement reserved (not on‑hand) on pick per reservation model
- [ ] Produce shipment record with tracking placeholders

### F3. Shipments & tracking  *(FR-ORD-3)*
- [ ] Carrier + tracking fields; transition to shipped; surface to shopper
- [ ] Carrier API ingestion (TBD)

### F4. Cancellations & returns  *(FR-ORD-4)*
- [ ] Cancel releases reservations / restores availability
- [ ] Return records with disposition (resellable / non‑resellable) → ledger events
- [ ] Refund workflow linkage (responsibility TBD per order)

### F5. Multi‑seller routing  *(FR-ORD-5)*
- [ ] Split checkout into per‑seller slices; unified shopper reference
- [ ] Consolidated confirmation explaining split shipments + per‑seller delivery/returns

### F6. Event history & sync failures  *(FR-ORD-6)*
- [ ] `OrderEvent` timeline for all changes
- [ ] `SyncFailure` queue + ops requeue with reasons (uses Phase A2 bus)

**Exit criteria:** an order can be viewed, picked/packed, shipped with tracking, cancelled/returned with correct inventory effects, and every change is in the event timeline.

---

## Phase G — Hardening, observability & QA

- [ ] Integration tests across POS ↔ inventory ↔ orders (reservation race: POS vs online last unit)
- [ ] Load/soak test checkout + reservation under peak assumptions (targets TBD)
- [ ] Metrics/dashboards: integration health, delays, retries, reconciliation, DLQ depth
- [ ] Security review: tenant isolation, authz on every route, secret handling
- [ ] Privacy review: child‑data minimization, retention/consent policies
- [ ] CI: extend `.github/workflows/ci.yml` to run new module tests + frontend builds
- [ ] Seed/demo script for a full end‑to‑end flow (seller → catalog → stock → order)

---

## Definition of Done (per task)
- [ ] Code + Alembic migration (if schema) merged
- [ ] Unit tests cover the acceptance criteria in the requirement
- [ ] Server‑side authorization + tenant scoping verified
- [ ] Audit event emitted for state changes
- [ ] API documented (OpenAPI) and, if UI, wired end‑to‑end
- [ ] No sample data leaking into real flows
- [ ] `nx build` (frontends) + `pytest` (api) green

---

## Suggested sequencing (pilot)

| Order | Phase | Why |
|---|---|---|
| 1 | A — Foundation | Everything depends on tenancy, RBAC, audit, events |
| 2 | B — Seller onboarding | Needed to create real sellers + locations |
| 3 | C — Catalog | Real products with kids attributes + moderation |
| 4 | D — POS & inventory | Reliable shared stock is the core value |
| 5 | E — E‑commerce | Sell online on top of trustworthy inventory |
| 6 | F — Orders & fulfillment | Close the loop from order to delivery/return |
| 7 | G — Hardening | Reliability before scale; marketing/loyalty later (P1) |

> P1 (later): Seller growth & marketing, loyalty/referrals, cross‑selling/network commerce — tracked in `Omnichannel_Commerce_p0.md` but out of this P0 task list.

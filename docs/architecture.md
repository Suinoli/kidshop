# Technical Architecture — ShopKid Marketplace

> Status: Planning / pre‑implementation
> Scope: One kidswear marketplace hosting many independent shops, with a shared inventory across **Online Store**, **POS**, and **Admin**.
> Companion docs: `planning-01-storefront.md`, `planning-02-pos.md`, `planning-03-admin.md`

---

## 1. Goals & non‑goals

### Goals
- **Single source of truth for inventory** shared by online store + POS + admin.
- **Strict multi‑tenant isolation**: a shop sees only its own private data (orders, earnings, expenses, customers, staff, inventory). Platform admin sees across tenants per audited permission.
- **Correct money**: immutable, reconcilable ledger for payments, commissions, settlements, refunds.
- Independent seller pricing/inventory with a unified customer experience.
- Horizontal scale, observable, secure, deployable continuously.

### Non‑goals (MVP)
- Microservices‑first (start as a **modular monolith**).
- Full ERP / manufacturing.
- Real‑time ML personalisation.
- Multi‑region active‑active (design for, don't build yet).

---

## 2. System context

```mermaid
flowchart TB
  subgraph Clients
    C[Customer Web / PWA]
    S[Seller Dashboard]
    P[POS Terminal - tablet/desktop]
    A[Admin Console]
  end

  subgraph Edge
    CDN[CDN + WAF]
    GW[API Gateway / BFF]
  end

  subgraph Core["Core Platform (modular monolith + select services)"]
    ID[Identity & Access]
    CAT[Catalog & Products]
    INV[Inventory & Reservations]
    ORD[Orders & Fulfilment]
    PAY[Payments & Ledger]
    SET[Settlement & Payouts]
    PRC[Procurement / Purchases]
    MKT[Marketing & Content]
    RPT[Reporting & Analytics]
    NOT[Notifications]
  end

  subgraph Data
    PG[(PostgreSQL - primary)]
    REDIS[(Redis - cache/locks/queues)]
    SRCH[(Search - Meilisearch/OpenSearch)]
    S3[(Object Storage + CDN)]
    DWH[(Analytics warehouse)]
  end

  subgraph External
    PGW[Payment Gateway]
    KYC[KYC / GST verify]
    MAP[Maps / Geocoding]
    GBIZ[Google Business Profile API]
    SMS[Email / SMS / Push]
  end

  C & S & P & A --> CDN --> GW --> Core
  Core --> PG
  Core --> REDIS
  Core --> SRCH
  Core --> S3
  Core --> DWH
  PAY --> PGW
  PRC --> KYC
  C --> MAP
  C --> GBIZ
  NOT --> SMS
```

---

## 3. Architecture style

**Recommendation: Modular Monolith first, extract to services on proven seams.**

| Option | Verdict |
|---|---|
| Microservices from day 1 | ❌ Operational overhead, distributed transactions, premature |
| Modular monolith | ✅ Ship faster, one deploy, clean module boundaries, easy extraction later |
| Serverless‑only | ⚠️ Cold starts hurt POS latency; use for async/export workers only |

Module boundaries (each own DB schema, no cross‑module table access):

```
identity | catalog | inventory | orders | payments | settlement
procurement | marketing | reporting | notifications | platform-admin
crm | cross-sell
```

Cross‑module communication via in‑process interfaces + **domain events**; async via **transactional outbox** → queue. This lets the **inventory** module later become a standalone Go service without touching callers.

---

## 4. The hard problem: shared inventory

This is the crux of the product. Online checkout, POS billing, and admin all mutate the same stock.

### 4.1 Inventory accounting model
For each `(shop_id, variant_id)` maintain:
- `on_hand` — physical units.
- `reserved` — held for in‑flight online orders (TTL‑based).
- `committed` — sold but not yet fulfilled/shipped.
- `damaged`, `returned_pending`, `incoming`.

**Available‑to‑sell = on_hand − reserved − committed.** POS and online both read this.

### 4.2 Correctness strategy
1. **Append‑only stock ledger** (`stock_movements`): every change is a movement row (type, qty delta, ref, actor, idempotency_key). Current balances are materialised per variant and rebuildable from the ledger.
2. **Atomic reservation:** `UPDATE inventory SET reserved = reserved + :q WHERE shop_id=:s AND variant_id=:v AND (on_hand - reserved - committed) >= :q`. If 0 rows → out of stock. No read‑then‑write races.
3. **Idempotency:** every sale/reservation carries `Idempotency-Key`; duplicate submissions don't double‑decrement.
4. **Reservation TTL:** online cart reservations expire (e.g., 15 min) and auto‑release via scheduled job; POS sale is immediate commit.
5. **Event‑driven propagation:** order placed → `stock.reserved`; payment confirmed → `stock.committed`; return classified → `stock.returned_*`. Consumers update caches/search.

### 4.3 Sequence — POS sale vs online reservation

```mermaid
sequenceDiagram
  participant POS
  participant INV as Inventory
  participant DB as PostgreSQL
  participant BUS as Outbox/Queue
  POS->>INV: commitSale(lines, idempotencyKey)
  INV->>DB: BEGIN
  INV->>DB: UPDATE inventory ... WHERE available >= qty
  INV->>DB: INSERT stock_movements (sold)
  INV->>DB: INSERT pos_sale + payment
  INV->>DB: INSERT outbox(stock.changed)
  INV->>DB: COMMIT
  BUS-->>SRCH: reindex availability
  INV-->>POS: receipt
```

If two terminals sell the last unit, the conditional update blocks one; it receives `OUT_OF_STOCK` and the cashier is informed — no oversell.

---

## 5. Multi‑tenant isolation

- Every tenant‑owned table carries `shop_id`.
- **PostgreSQL Row‑Level Security (RLS)** policies enforce `shop_id = current_setting('app.shop_id')` for seller/POS roles. The query layer sets `app.shop_id` from the JWT on each request.
- Platform admin uses a separate DB role that can bypass RLS **only** through audited admin endpoints; sensitive fields (bank, cost) are field‑level restricted/masked.
- **Tests must include cross‑tenant access attempts** in CI (a shop trying to read another's order must get 403/empty).

```sql
ALTER TABLE orders ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON orders
  USING (shop_id = current_setting('app.shop_id')::uuid);
```

---

## 6. Data model (core tables)

| Domain | Tables |
|---|---|
| Identity | `users`, `roles`, `permissions`, `role_permissions`, `user_roles`, `sessions`, `staff_invites`, `api_keys` |
| Tenant | `shops`, `shop_locations`, `shop_services`, `shop_documents`, `shop_staff` |
| Catalog | `products`, `product_variants` (size/colour/SKU), `product_images`, `categories`, `brands`, `attributes`, `product_attributes`, `product_status` |
| Inventory | `inventory` (balances), `stock_movements` (ledger), `reservations`, `inventory_counts` |
| Orders | `carts`, `cart_items`, `orders`, `seller_order_groups`, `order_items`, `order_status_history`, `shipments`, `pickup_codes` |
| POS | `registers`, `register_sessions`, `pos_sales`, `pos_sale_lines`, `payments`, `refunds` |
| Money | `payments`, `platform_ledger_entries` (double‑entry), `commission_rules`, `settlements`, `settlement_lines`, `payouts` |
| Returns | `return_requests`, `return_items` (condition), `refunds` |
| Procurement | `suppliers`, `purchase_orders`, `po_lines` |
| Marketing | `banners`, `collections`, `campaigns`, `coupons`, `coupon_redemptions` |
| Trust | `reviews`, `google_review_summaries`, `moderation_actions`, `disputes`, `support_tickets` |
| Messaging | `notifications`, `notification_templates`, `email_log` |
| Ops | `audit_log`, `outbox`, `idempotency_keys`, `feature_flags` |

Key invariants:
- `order_items.shop_id` always set and equals its `seller_order_groups.shop_id`.
- `payments` and `platform_ledger_entries` are **append‑only**; corrections are compensating entries.
- `stock_movements` append‑only; balances derivable.

---

## 7. Money & ledger

**Double‑entry ledger** is non‑negotiable for a marketplace.

- Every order group produces: customer receivable, shop payable, platform commission revenue, payment‑gateway fee, tax payable.
- Settlement = sum of shop payable − refunds − adjustments; each settlement line references ledger entries.
- Commission is **configuration** (rule table), never code constants. Supports default %, category override, shop override, min/max.
- Refund path mirrors the sale path with sign reversal; partial multi‑shop refunds debit only the affected group.

```mermaid
flowchart LR
  CP[Customer Pays] --> ESC[Platform escrow ledger]
  ESC -->|commission| PLT[Platform revenue]
  ESC -->|net| SHOP[Shop payable]
  SHOP --> SET[Settlement run]
  SET --> PAYOUT[Bank / RazorpayX / Stripe Connect]
```

Payments to shops delayed until return window closes (configurable) to cover refunds.

---

## 8. API & integration style

- **REST + JSON** for CRUD/commands (`/api/v1/...`), **OpenAPI** contract‑first.
- **BFF per app** (Storefront BFF, Seller BFF, POS BFF, Admin BFF) so each client gets tailored payloads and the core stays clean. BFFs are thin.
- **Server‑Sent Events / WebSocket** for POS order alerts, seller new‑order badges, admin live counts.
- **GraphQL optional** for storefront aggregation if payload churn is high; not required.
- Versioning via URL prefix; breaking changes new version.
- Idempotency keys on all money/stock mutations.

---

## 9. Frontend architecture

Current prototype = static HTML + Tailwind CDN. Production recommendation:

| Surface | Stack |
|---|---|
| Storefront | **Next.js** (SSR/ISR for SEO, image optimisation) or SvelteKit |
| Seller + Admin | **React + TypeScript** SPA (Vite) with shared component lib |
| POS | **React + TypeScript PWA**, offline‑capable (IndexedDB), desktop/tablet |
| Design system | Shared tokens + component library (Tailwind + Radix/shadcn), one source of truth |

Keep **sample data separate** from components (already the prototype convention via `data.js`); in production, API clients replace mock adapters.

POS offline: service worker + IndexedDB queue; background sync; conflict reconciliation UI.

---

## 10. Cross‑cutting concerns

### Security
- OIDC/OAuth2 + JWT (short‑lived access, rotating refresh). MFA for sellers/admin.
- RBAC + tenant RLS; least privilege; admin break‑glass audited.
- PCI: **never store card data**; use gateway hosted fields / terminal SDK; tokenise.
- Input validation (schema), rate limiting, WAF, CSP, secrets in vault (not env files).
- Encrypt PII at rest; mask bank/cost data; audit log immutable.

### Observability
- Structured logs (JSON) with correlation IDs, metrics (RED/USE), distributed tracing (OpenTelemetry), error tracking (Sentry).
- Business dashboards: orders/min, checkout failures, oversell alerts, settlement variance.
- Alerting on payment failures, inventory drift, queue lag.

### Reliability
- Outbox pattern → at‑least‑once consumers; idempotent handlers.
- DB backups + PITR; ledger backups tested for restore.
- Graceful degradation: if search down, fall back to DB query; if inventory degraded, show "unknown availability" not false stock.

### Performance
- Redis for hot reads (product cards, availability) with short TTL + invalidation on `stock.changed`.
- Search engine for faceting; CDN for images; async exports/reports.

### Compliance (India focus)
- DPDP Act consent + data‑subject requests; GST invoices per seller; retention policy; Google data only via authorised API (no scraping).

---

## 11. Deployment topology

```mermaid
flowchart TB
  DNS[Route53/DNS] --> CDN[CloudFront/CDN + WAF]
  CDN --> LB[Load Balancer]
  LB --> APP1[App container x N]
  LB --> APP2[POS API container x N]
  APP1 & APP2 --> PGp[(Postgres primary)]
  PGp --> PGr[(Read replicas)]
  APP1 --> RD[(Redis cluster)]
  APP1 --> SR[(Search cluster)]
  APP1 --> OBJ[(Object storage)]
  WORK[Worker pool: outbox, exports, settlements, notifications] --> PGp
  WORK --> RD
```

- Containers (Docker) on ECS/Kubernetes/Cloud Run; managed Postgres (RDS/Cloud SQL), managed Redis, managed search.
- Environments: dev → staging → prod; IaC (Terraform); CI/CD with migrations gated.
- Blue/green or rolling deploys; migrations backward‑compatible (expand → migrate → contract).

**MVP‑appropriate cheap start:** single region, 2 app instances, managed Postgres (with replica), Redis, one search node, S3+CDN. Scale horizontally; add read replicas and split the inventory service when contention appears.

---

## 12. Backend language decision — Python vs Go vs Rust

### 12.1 What the backend actually does
Mostly **I/O‑bound CRUD + orchestration + integrations** (orders, catalog, payments, settlements, reporting), plus a **small hot‑path concurrency** concern (inventory reservation correctness) and background jobs (exports, notifications, settlement).

Correctness of inventory and money comes from **database transactions/ledger design**, not from the language's raw speed. So language choice should optimise **developer velocity, ecosystem, hiring, and operational simplicity** first.

### 12.2 Decision matrix (weighted, 1–5)

| Criterion (weight) | Python (FastAPI/Django) | Go | Rust |
|---|---|---|---|
| Dev velocity / time‑to‑market (25%) | 5 | 4 | 2 |
| Ecommerce/Payments ecosystem & SDKs (20%) | 5 | 4 | 2 |
| Concurrency & CPU efficiency (15%) | 3 | 5 | 5 |
| Hiring pool / maintenance cost (15%) | 5 | 4 | 2 |
| Ops simplicity / deploy (10%) | 4 | 5 | 3 |
| Type safety & refactor safety (10%) | 4 | 4 | 5 |
| Third‑party integrations (KYC, PG, Maps) (5%) | 5 | 4 | 2 |
| **Weighted total** | **4.55** | **4.30** | **2.70** |

### 12.3 Verdict

**Primary backend: Python (FastAPI + SQLAlchemy + Pydantic), PostgreSQL.**
- Fastest path to a correct, maintainable marketplace; richest SDKs for payments, GST/e‑invoicing, KYC, maps.
- Async FastAPI handles the I/O concurrency this product needs.
- Django Admin/DRF is a viable alternative if you want batteries‑included admin tooling; for a custom seller/admin UI, **FastAPI** keeps the API clean.
- Use **Celery/Arq/Dramatiq** (or a Postgres‑backed queue) for workers; **Alembic** for migrations.

**Use Go selectively (not as the main backend) when a real need appears** — e.g., a standalone **inventory‑reservation** service, high‑throughput POS sync/websocket fan‑out, or a payment webhook ingestion service. Go's strengths (goroutines, low memory, simple deploys) shine exactly there. Extract only after profiling proves the Python hot path is the bottleneck; the modular monolith + outbox makes this a clean extraction.

**Do not start with Rust.** It offers negligible benefit for an I/O‑bound commerce MVP while materially slowing iteration and shrinking the hireable talent pool. Consider Rust only for a future hyper‑optimised pricing/inventory engine or edge component after product‑market fit — and only with a team that already knows it.

**Recommended pragmatic shape:**
```
Python (FastAPI)  → all business modules, BFFs, workers
PostgreSQL        → source of truth (RLS, ledger, inventories)
Go (optional, v2) → inventory-reservation / realtime gateway service
Rust              → not now; revisit post-scale
```

### 12.4 If you must pick exactly one
Pick **Python/FastAPI**. It satisfies functional needs with the best velocity and ecosystem; the DB guarantees correctness; you retain the option to add Go for a narrow hot path later.

---

## 13. Module → service extraction roadmap (if/when needed)

| Seam | Symptom to extract | Target |
|---|---|---|
| Inventory reservation | High contention / DB lock timeouts | Go service behind same interface |
| Search & facets | Slow/costly complex queries | Managed OpenSearch/Meilisearch (already separate) |
| Reporting | Heavy analytics on OLTP | Warehouse + scheduled ETL |
| Notifications | Bursty outbound volume | Dedicated worker/queue |
| Payments webhooks | Traffic spikes | Go/edge ingestion + queue |

Keep interfaces stable; extraction is a deployment change, not a rewrite.

---

## 14. Environments, CI/CD, testing

- **Testing pyramid:** unit (domain rules, pricing, commission), integration (Postgres via Testcontainers), contract (OpenAPI), E2E (Playwright for storefront/POS/admin journeys from `requirement.md §22`), **tenant‑isolation** and **oversell** tests mandatory.
- **Load test:** POS sale concurrency and checkout burst; assert zero oversell.
- **CI gates:** lint, type‑check, migration dry‑run, security scan (deps/SAST), secret scan.
- **Feature flags** for phased rollout per module.

---

## 15. Key ADRs (summary)

| # | Decision | Rationale |
|---|---|---|
| ADR‑1 | Modular monolith first | Velocity; extract later on seams |
| ADR‑2 | PostgreSQL + RLS for multi‑tenancy | Strong isolation + transactions |
| ADR‑3 | Append‑only stock ledger | Auditable, rebuildable, prevents oversell |
| ADR‑4 | Double‑entry platform ledger | Marketplace reconciliation correctness |
| ADR‑5 | Transactional outbox | Reliable event propagation without 2PC |
| ADR‑6 | BFF per client | Tailored payloads, independent evolution |
| ADR‑7 | Python/FastAPI primary backend | Velocity + ecosystem; Go for narrow hot paths |
| ADR‑8 | Config‑driven commissions/policies | No hardcoded commercial rules |
| ADR‑9 | Offline‑first POS | Physical-shop reality |

---

## 16. Delivery roadmap (aligned to requirement phases)

```mermaid
gantt
  dateFormat  YYYY-MM
  title ShopKid build phases
  section Foundations
  Auth+tenancy+RLS        :2026-12, 1M
  Catalog+Inventory ledger:2027-01, 2M
  section Commerce
  Storefront BFF+checkout :2027-02, 2M
  Orders+fulfilment       :2027-03, 2M
  section Money
  Payments+ledger         :2027-04, 2M
  Settlement+reconciliation:2027-05, 2M
  section Shop ops
  Seller dashboard        :2027-05, 2M
  POS                     :2027-06, 2M
  section Platform
  Admin+marketing+reports :2027-07, 2M
  Hardening+launch        :2027-08, 1M
```

---

## 17. Cost & scale (rough, MVP)
- Small managed stack (app x2, Postgres + replica, Redis, search, object storage, CDN): **~$150–$400/month** to start.
- Scales with traffic; main cost drivers: Postgres size, search, image bandwidth, PG/transaction fees, SMS/email.
- Optimise by caching product/availability reads and batching settlement/report jobs.

---

## 18. CRM & cross‑store cross‑sell (extensions)

These two modules are the **first build priority** alongside POS (see `planning-04-crm.md`, `planning-05-cross-store-cross-sell.md`).

### 18.1 CRM module
- `crm` module owns `shop_customer`, `customer_visit`, `customer_note`, `customer_tag`.
- Shop‑scoped via RLS; spend/visits are **derived** from orders/POS sales, append‑only; summary cached and invalidated on sale.
- PII (mobile) encrypted at rest, masked by default, access audited. Cashier gets limited fields; owner full; admin aggregates only.

### 18.2 Cross‑sell module
- `cross-sell` exposes **platform availability** (`GET /platform/availability`) and creates `cross_sell_referral` records.
- Availability uses the same `on_hand − reserved − committed` rule and excludes the requesting shop.
- A referral is re‑validated and **reserved** at confirmation to prevent oversell at the owning shop.

### 18.3 Ledger for a cross‑sell
One customer payment splits into multiple append‑only ledger entries:

```
Customer payment (escrow)
  ├─ owning shop payable      (product − owning-shop fees)
  ├─ referring shop payable   (commission)
  ├─ platform revenue         (platform fee)
  └─ tax payable
```

- The **owning shop is the seller of record** and issues the invoice; the referring shop is an **agent** earning a referral fee (model GST on commission separately from GST on goods).
- Commission is recognised only after completion and after the return window closes; refunds/cancellations reverse all splits proportionally.
- Anti‑abuse: no self‑referral, idempotency keys, audit trail, completion‑gated payouts.

---

## 19. Open technical decisions
1. Search engine choice (Meilisearch vs OpenSearch) — Meilisearch for simplicity at MVP scale.
2. Queue backend (Redis Streams vs Postgres outbox polling vs RabbitMQ) — start Postgres outbox + Redis.
3. Payment rail for payouts (RazorpayX/Stripe Connect vs bank file).
4. Warehouse: build later vs managed (ClickHouse/BigQuery).
5. Whether to extract inventory service to Go in v1 — decision after load test.
6. Mobile apps for POS (native vs PWA) — PWA first.

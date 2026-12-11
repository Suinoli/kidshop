# Requirements — Omnichannel Commerce P0 (Kidone)

> Status: Planning / pre‑implementation
> Source of truth: `Omnichannel_Commerce_p0.md`, `Omnichannel_Commerce.md` (Functional Requirements §P0)
> Scope: the five P0 functional areas — (1) Seller onboarding & workspace, (2) Catalog & product information, (3) Omnichannel POS & inventory, (4) E‑commerce & marketplace, (5) Order & fulfillment management.
> Companion docs: `architecture.md`, `planning-01-storefront.md`, `planning-02-pos.md`, `planning-03-admin.md`, `planning-04-crm.md`, `planning-05-cross-store-cross-sell.md`
> Task list: `tasks-omnichannel-p0.md`

---

## 0. Conventions

- **Requirement IDs**: `FR-<AREA>-<n>` where AREA ∈ {SO, CAT, INV, POS, EC, ORD}. Cross‑cutting requirements use `FR-X-<n>`.
- **Priority**: P0 (must ship for pilot) unless marked P1.
- **Acceptance criteria** use the `Validation` (precondition/business rule) and `Acceptance` (observable outcome) pattern from the source.
- **TBD** = explicitly undecided in the source doc; must be resolved (documented) before implementation of that item.
- Money, inventory, and order mutations must be **auditable** and **idempotent** where they cross system boundaries.

### Guiding principles
1. **Shared foundation first.** Reliable catalog + inventory + order foundation before marketing/network features.
2. **Single source of truth for inventory** across POS, storefront, and connected channels (per `architecture.md` §4).
3. **Strict multi‑tenant isolation** — a seller sees only its own data; platform admin acts under audited permission.
4. **No sample data presented as real seller data.**
5. **No promises on external integrations** until API access / partner approval is confirmed.

---

## 1. Cross‑cutting foundation (FR‑X)

These underpin all five areas and are prerequisites for the P0 modules.

| ID | Requirement | Validation | Acceptance |
|---|---|---|---|
| FR-X-1 | Multi‑tenant data isolation by seller/location enforced server‑side (API, analytics, support). | Every query scoped by `seller_id` (and `location_id` where relevant). | Cross‑tenant access attempts return 403/404; automated test proves isolation. |
| FR-X-2 | Role‑based access control (owner, manager, cashier, marketing, reports). | Role→permission map enforced on every mutating endpoint. | UI hides and API rejects actions outside the caller's permissions. |
| FR-X-3 | Immutable audit trail for inventory, pricing, order, permission and payout‑affecting actions. | Each audited event records actor, timestamp, before/after, reason. | Audit query returns ordered event timeline per entity. |
| FR-X-4 | Asynchronous event processing for order/inventory/catalog/channel updates with retries, idempotency keys, and dead‑letter visibility. | Consumers dedupe by idempotency key; poison messages go to DLQ. | Replayed events do not double‑apply; DLQ is visible in ops console. |
| FR-X-5 | Consistent kids‑fashion taxonomy (size systems, age ranges) usable across catalog and marketplace channel mapping. | Taxonomy stored in one place; channel mapping references it. | A variant maps deterministically to a normalized size/age. |

---

## 2. Seller onboarding and workspace (FR‑SO, P0)

### 2.1 Scope
- Distinct profiles for independent retailers, multi‑location stores, and brands (or a combination).
- Guided setup: business profile → locations → catalog → inventory → sales channels → fulfillment → staff access.
- Role‑based staff access and onboarding progress with gating (gates flagged TBD).

### 2.2 Functional requirements & acceptance criteria

| ID | Requirement | Validation | Acceptance |
|---|---|---|---|
| FR-SO-1 | Business‑type selector (store / multi‑location retailer / brand / combination) with type‑specific required fields (business name, contact email, legal entity id where applicable). | Required fields for the chosen type enforced before proceeding. | Saving a complete profile creates a seller record + unique `seller_id`. |
| FR-SO-2 | Location model: one or more locations with address, valid IANA timezone, fulfillment options (pickup, ship‑from‑store), default inventory policy. | Address requires at least city + postal code; timezone validated. | New location is tied to the seller and appears in inventory/POS location selectors. |
| FR-SO-3 | Payout & tax placeholders: collect payout preference; display required verification tasks. | Syntax validation (bank numeric, GST/VAT format where applicable). Verification steps stay TBD + flagged. | Seller shows payout status (unverified/verified/TBD); payout‑dependent actions blocked until allowed. |
| FR-SO-4 | RBAC invite flow: owner invites staff and assigns role; roles map to permissions (catalog, inventory, fulfillment, marketing, reports). | Invite requires valid email + role; inviter must be allowed to grant that role. | Invited user gets a pending invite; on accept, UI + API enforce role permissions. |
| FR-SO-5 | Onboarding progress + gating: display required tasks and completion state; gate steps (e.g. publish) when critical verification incomplete (gates TBD). | Task completion updates progress UI. | Subsequent steps enable only when prerequisites met. |
| FR-SO-6 | Import guidance + sample/demo catalog clearly marked as sample (never mixed with real data). | Demo data namespaced/flagged. | Sample products are visually distinct and excluded from real publish/sales. |

### 2.3 Data model (proposed)
- `SellerAccount` (id, business_name, business_type, contact_email, legal_entity_id, status, payout_status)
- `SellerLocation` (id, seller_id, name, address fields, timezone, fulfillment_options, negative_stock_policy)
- `SellerMember` / `StaffInvite` (id, seller_id, email, role, status, permissions)
- `PayoutProfile` (seller_id, method, masked details, verification_status)
- `OnboardingTask` (seller_id, key, status, blocked_reason)

> Current code has a flat `Shop` (id, name, area, distance_km, commission_rate) and `Employee` (role + JSON permissions). A migration path from `Shop` → `SellerAccount` + `SellerLocation` is required (see Gap analysis).

### 2.4 API surface (proposed)
- `POST /api/v1/sellers` · `GET /api/v1/sellers/{id}` · `PATCH /api/v1/sellers/{id}`
- `POST /api/v1/sellers/{id}/locations` · `GET …/locations` · `PATCH …/locations/{loc}`
- `POST /api/v1/sellers/{id}/invites` · `PATCH /api/v1/staff/{id}/status`
- `GET /api/v1/sellers/{id}/onboarding`

---

## 3. Catalog and product information (FR‑CAT, P0)

### 3.1 Scope
- Products with multiple variants (size, color, SKU, barcode, images, price, brand, category, tax/shipping attributes).
- Kids‑fashion attributes: age range, size system, fit, material, care, gender‑neutral categorization, occasion, season, safety/certification.
- Import/export + validation. Canonical catalog + per‑channel overrides. Moderation + ownership checks.

### 3.2 Functional requirements & acceptance criteria

| ID | Requirement | Validation | Acceptance |
|---|---|---|---|
| FR-CAT-1 | Variant model with variant‑level attributes (SKU, barcode, size, color, price, weight); N variants per product. | SKU unique within seller scope; duplicates flagged. | Valid variants create canonical product + variant records; duplicate SKU returns a clear error and blocks save. |
| FR-CAT-2 | Kids‑fashion attribute enforcement; map seller size labels to normalized size taxonomy. | Required age‑range or size for children's‑apparel categories. | Kids products missing age/size cannot publish to channels and show validation errors. |
| FR-CAT-3 | Canonical record + per‑channel overrides (title, description, price, images, listing status) with change tracking. | Override changes record timestamp + actor. | Channel publish uses override; removing an override reverts to canonical unless a channel value remains. |
| FR-CAT-4 | Import/export with actionable validation (row number, field, error type); warnings vs errors. | Every variant needs price + SKU; images validated. | Error imports are rejected with a downloadable error file; warning‑only imports succeed and surface warnings. |
| FR-CAT-5 | Moderation workflow (duplicate title+brand+size heuristics, missing safety info) + ownership/authorization checks. | Flagged items enter pending state needing confirmation/review. | Pending items are not published; moderators approve/reject with reason; audit records reviewer/decision/time. |
| FR-CAT-6 | Category, brand, images, and tax/shipping attributes supported on the canonical product. | Required media/attributes enforced per category. | PDP/listing can render complete product info from canonical + overrides. |

### 3.3 Data model (proposed)
- Extend `Product`: `brand`, `age_range`, `size_system`, `fit`, `material`, `care`, `occasion`, `season`, `gender_neutral`, `safety_info`, images.
- `ProductImage` (product_id, url, alt, position)
- `ChannelListing` (product_id, channel ∈ {kidone, amazon, flipkart, myntra}, status, overrides JSON, last_synced_at, error)
- `ModerationReview` (product_id, state, reviewer, reason, timestamps)

> Current code: `Product` + `ProductVariant` exist (with `is_online`, `is_not_for_sale`, `legacy_product_name`); CSV import exists (`services/import_products.py`, `POST /imports/products`). Missing: kids attributes, brand/color/images, channel overrides, moderation, export.

---

## 4. Omnichannel POS and inventory (FR‑INV / FR‑POS, P0)

### 4.1 Scope
- Fast POS: lookup, barcode scan, cart edits, permissioned discounts, payment recording, receipt, returns/exchanges.
- Shared inventory updated by POS sales, online orders, returns, cancellations, receipts, adjustments, transfers.
- Stock states (available, reserved, damaged, in‑transit), reservations with expiry/release, negative‑stock policy, stock counts, low‑stock alerts, audit history.
- Offline POS fallback (design now; offline payments/conflict rules TBD).

### 4.2 Functional requirements & acceptance criteria

| ID | Requirement | Validation | Acceptance |
|---|---|---|---|
| FR-POS-1 | Lookup by SKU, barcode, title, or quick‑scan; ambiguous barcode surfaces choices. | Scan returns ≤1 variant within seller locations. | Scanning adds the correct variant and shows current available‑to‑sell for the chosen location. |
| FR-INV-1 | Inventory ledger recording events (receipt, sale decrement, reservation, release, adjustment, transfer, damage) with actor/time/reason + resulting on‑hand/available. | Every mutation is a ledger event. | Ledger query for variant/location returns ordered events reconciling to stored on‑hand/available. |
| FR-INV-2 | Reservation semantics: checkout reserves (reduces available, not on‑hand) until payment/fulfillment per policy; reservations carry expiry + origin (web/POS). | Reservation has expiry + origin; auto‑release on expiry. | Expiry triggers auditable release event visible in inventory history. |
| FR-INV-3 | Negative‑stock policy configurable per location; block actions producing negative available when disallowed. | Policy checked before decrement. | Over‑sell is rejected when disallowed; when allowed, negative on‑hand recorded + reconciliation alert raised. |
| FR-INV-4 | Stock counts/reconciliation; adjustments require reason + authorized role (large‑adjustment threshold configurable, policy TBD). | Count submission generates adjustment events. | On‑hand updates, audit entry created; only authorized roles accept large adjustments. |
| FR-INV-5 | Low‑stock alerts, purchase/replenishment records, transfers between locations. | Replenishment/transfer create ledger events. | Low stock surfaces to seller; transfers preserve auditable in‑transit state. |
| FR-POS-2 | Discounts gated by seller permission; server‑side enforcement; void/refund per role. | Client never trusted for discount/refund rules. | Unauthorized discount/refund rejected by API. |
| FR-POS-3 | Offline POS: scan + stage transactions locally with temporary reservation on loss; sync + conflict detection on reconnect (rules TBD). | Sync attempts recorded; conflicts surfaced. | Queue drains with success/failure logged; conflicting transactions presented for resolution. |

### 4.3 Data model (proposed)
- `InventoryLedger` (id, seller_id, location_id, variant_id, event_type, qty_delta, on_hand_after, available_after, reason, actor_id, created_at, ref_type, ref_id)
- `StockLevel` (variant_id, location_id, on_hand, reserved, damaged, in_transit) — materialized/derived from ledger
- `Reservation` (id, variant_id, location_id, qty, origin, status, expires_at, order_ref)
- `StockAdjustment` / `StockCount` / `Transfer`
- `LocationPolicy` (location_id, allow_negative_stock, adjustment_threshold)

> Current code: `ProductVariant.stock` / `raw_qty` exist; `PosSale`/`PosSaleLine` record sales; `POST/GET /pos_sales`. **No** ledger, reservations, negative‑stock policy, counts/transfers, or availability service. `architecture.md` §4 specifies the intended ledger model.

---

## 5. E‑commerce and marketplace (FR‑EC, P0 for Kidone; P1 external)

### 5.1 Scope
- Kidone.in storefront: category nav, search, filters (size/age, brand, price, occasion, color, availability), PDP with seller attribution + availability.
- Cart/checkout with shipping/tax/payment/promotions, revalidation, order lifecycle, returns/refunds (model/integrations TBD).
- Seller per‑listing status + channel health for external marketplaces (P1).

### 5.2 Functional requirements & acceptance criteria

| ID | Requirement | Validation | Acceptance |
|---|---|---|---|
| FR-EC-1 | Search + filters (size/age, category, brand, price, occasion, color, availability). | Filter combinations consistent; never surface unavailable variants. | Result set matches all active filters with correct availability. |
| FR-EC-2 | PDP: canonical data, seller attribution, per‑variant stock by fulfillment origin, delivery estimates, return eligibility. | Zero‑available variant shows OOS and blocks add. | PDP shows seller identity; multi‑seller listings allow seller choice with split‑shipment consequences. |
| FR-EC-3 | Cart with seller attribution; per‑seller shipping/delivery; multi‑seller disclosure. | Checkout blocks/redirects a line that can't ship to address. | Checkout preview discloses split shipments, per‑seller estimates + return policies. |
| FR-EC-4 | Checkout revalidates inventory + price immediately before payment; surfaces exact conflict. | Payment attempted only after successful revalidation. | Failed revalidation blocks payment and offers accept‑update or remove. |
| FR-EC-5 | Promotions with date/eligibility/budget validation, role‑gated, priority rules at checkout. | Creation requires permission. | Line‑item adjustments + total breakdown shown; priority applied. |
| FR-EC-6 | Order lifecycle states (created → authorized/paid → reserved → picked → shipped → delivered / cancelled / returned / refunded), auditable, notifications where configured. | Invalid transitions rejected. | Only allowed transitions succeed; each is auditable. |
| FR-EC-7 | Seller per‑listing status (draft/published/rejected/error) with actionable errors. | Publish validates required fields + moderation. | Successful publish visible on Kidone.in within sync SLA (numeric SLA TBD). |
| FR-EC-8 (P1) | External channel listings (Amazon, Flipkart, Myntra) + connection health / sync status — only after API/partner approval. | Channel integration behind feature flag. | Listing errors/sync status visible; no promise of availability pre‑approval. |

### 5.3 Data model (proposed)
- `Cart` / `CartItem` (seller_id attribution, variant, qty)
- `StorefrontListing` (derived from Product + ChannelListing kidone)
- `Promotion` (scope, rules, window, budget, priority)
- Reuses `Order` model (see §6).

> Current code: storefront is **HTML prototypes only** (`index.html`, `products.html`, `product.html`, `cart.html`, `shop.html`). No storefront API, cart, checkout, or search backend. `planning-01-storefront.md` holds the UI plan.

---

## 6. Order and fulfillment management (FR‑ORD, P0)

### 6.1 Scope
- Consolidated seller order view (Kidone + connected channels).
- Picking/packing, shipment tracking, cancellations, returns.
- Multi‑seller routing with split shipments + clear communication.
- Event history + sync failure handling. Support/refund/dispute responsibility defined before launch (TBD).

### 6.2 Functional requirements & acceptance criteria

| ID | Requirement | Validation | Acceptance |
|---|---|---|---|
| FR-ORD-1 | Unified order view filterable by channel, location, date, status; line items include variant, qty, price, fulfillment origin, SLA. | Orders appear with full metadata. | Kidone orders visible in seller list; channel orders appear when integrations exist (P1). |
| FR-ORD-2 | Picking/packing workflow; pick lists per location; decrement **reserved** not on‑hand (per reservation model). | Completing steps moves order to shipment‑ready. | Pick/pack produces shipment record with tracking placeholders. |
| FR-ORD-3 | Shipment tracking: carrier + tracking number; visible to seller and shopper. | Adding tracking transitions order to shipped. | Shopper sees tracking; carrier API ingestion TBD. |
| FR-ORD-4 | Cancellation & returns: cancel releases reservations / restores available; returns set disposition (resellable / non‑resellable) + refund workflow. | Return creates record with disposition; refund responsibility recorded per order (TBD). | Inventory updated by disposition; refund steps linked to order. |
| FR-ORD-5 | Multi‑seller routing: split one checkout into per‑seller order slices with independent fulfillment, keeping a unified shopper reference. | Sellers receive only their slice. | Shopper sees consolidated confirmation explaining split shipments + per‑seller delivery/returns. |
| FR-ORD-6 | Order event history + sync‑failure queue (actor, timestamp, payload); ops can requeue failed syncs. | All order events persisted. | Query returns timeline; ops console shows + retries failures with reasons. |

### 6.3 Data model (proposed)
- `Order` (shopper_ref, status, totals, currency), `OrderSlice`/`SellerOrder` (order_id, seller_id, location_id, fulfillment state), `OrderLine` (variant, qty, price, seller_id, fulfillment_origin, sla)
- `Shipment` (slice_id, carrier, tracking, status), `Return` (line_id, disposition, refund_state)
- `OrderEvent` (order_id, type, actor, payload, created_at), `SyncFailure` (channel, ref, attempts, reason)

> Current code: `PosSale`/`PosSaleLine` (in‑store sales) and `AssistedOrder` (cross‑store referral prototype) exist. **No** online `Order`, picking/packing, shipments, returns, or event history.

---

## 7. Domain overview (proposed)

```mermaid
erDiagram
  SellerAccount ||--o{ SellerLocation : has
  SellerAccount ||--o{ SellerMember : employs
  SellerAccount ||--o{ Product : owns
  Product ||--o{ ProductVariant : has
  Product ||--o{ ChannelListing : published_as
  ProductVariant ||--o{ InventoryLedger : events
  ProductVariant ||--o{ StockLevel : at_location
  SellerLocation ||--o{ StockLevel : holds
  ProductVariant ||--o{ Reservation : reserved
  Order ||--o{ SellerOrder : splits_into
  SellerOrder ||--o{ OrderLine : contains
  SellerOrder ||--o{ Shipment : fulfills
  OrderLine ||--o{ Return : returned
  Order ||--o{ OrderEvent : audits
```

---

## 8. Non‑functional requirements

- **Correctness:** inventory never oversold when negative stock is disallowed; deterministic reservation conflict handling (POS vs online last unit).
- **Auditability:** every stock/price/order/permission mutation produces an audit event.
- **Idempotency:** cross‑boundary operations (payments, channel sync, event consumers) are idempotent.
- **Observability:** integration health, processing delay, retry volume, reconciliation, and customer‑impacting failures are measured.
- **Privacy (India):** minimize child data; no identifiable child profiles required for age/size shopping; seller/location data isolation.
- **Performance:** define peak order volume, catalog size, sync frequency, and SLOs during discovery (numeric SLOs TBD).
- **Security:** server‑side authorization always; signed/verified auth tokens; secrets via env only.

---

## 9. Gap analysis vs current implementation

| Area | Present today | Missing for P0 |
|---|---|---|
| Seller onboarding | `Shop` (id, name, area, commission); `Employee` (role + JSON permissions); `staff` router; seller app `OverviewView`/`StaffView` | Seller account/profile, locations, invites/onboarding tasks, payout/tax, gating |
| Catalog | `Product`, `ProductVariant`; CSV import (`imports` router, `services/import_products.py`); `products` router | Kids attributes, brand/color/images, per‑channel overrides, moderation, export, richer validation |
| POS & inventory | `PosSale`/`PosSaleLine`; `pos_sales` router; POS app (`BillingView`, `SalesView`); variant `stock`/`raw_qty` | Inventory ledger, reservations, negative‑stock policy, counts/transfers, availability service, offline queue |
| E‑commerce | HTML prototypes only | Storefront API, search/filters, cart, checkout, pricing/promotions, order lifecycle |
| Orders & fulfillment | `PosSale` (in‑store), `AssistedOrder` (referral) | Online `Order`, picking/packing, shipments, returns, multi‑seller routing, event history |

---

## 10. Open decisions (TBD — resolve before implementation)

1. Verification/KYC requirements per selling model (legal/ops).
2. Platform vs seller responsibility for payments, fulfillment, returns, refunds, support, taxes.
3. Initial fulfillment model (seller‑fulfilled vs platform‑coordinated).
4. Offline POS payment handling + conflict‑resolution rules.
5. Negative‑stock default per location; large‑adjustment approval thresholds.
6. Channel integration access (Amazon/Flipkart/Myntra) + consent model for WhatsApp/Meta.
7. Numeric SLOs/SLAs (checkout availability, sync latency, publish SLA).
8. Loyalty/commission/referral liability across sellers (later phases).

---

## 11. Traceability

| Source section (Omnichannel_Commerce_p0.md) | This doc |
|---|---|
| Seller onboarding and workspace (P0) | §2 |
| Catalog and product information (P0) | §3 |
| Omnichannel POS and inventory (P0) | §4 |
| E‑commerce and marketplace (P0 Kidone / P1 external) | §5 |
| Order and fulfillment management (P0) | §6 |
| Technical Considerations → Data/Privacy/Scalability | §7, §8 |

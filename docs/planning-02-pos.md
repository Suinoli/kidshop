# Planning — App 2: Point of Sale (POS)

> Status: Planning / pre‑MVP
> Reference prototype: `pos.html` (3‑column layout, `#receipt-print`, register open/close, returns)
> Source of truth: `requirement.md` §15 (POS), §14 (Inventory), §13 (Products), §10 (Orders)

---

## 1. Purpose

A fast, reliable **billing terminal** for a physical kids‑fashion shop, used on desktop/tablet by cashiers. It must share the **same inventory** as the online store so one item can never be sold twice.

**Key constraint:** POS is *not* a separate stock system. It reads and writes the central inventory service with a **reservation ledger**.

---

## 2. Success metrics
- Sale completion time (scan → paid) < 60 s for a 3‑item bill.
- POS offline queue drains 100% on reconnect with zero lost sales.
- Inventory discrepancy between POS and online = 0 oversell events per week (post‑MVP target).
- Receipt print success ≥ 99%.

---

## 3. Personas / permissions

| Role | Capabilities |
|---|---|
| **Cashier** | Scan/search, build bill, apply permitted discounts, take payment, print receipt, process eligible returns |
| **Shift supervisor** | All cashier + override stock block, approve refunds, open/close register, X/Z reports, void |
| **Shop owner** | All + configure discount limits, register settings, view staff‑wise sales |

Permissions are **shop‑scoped** and enforced server‑side, controlled by the owner (requirement §3C). Never trust the client for discount/refund rules.

---

## 4. Layout (matches prototype)

Three‑column responsive grid:
- **Left — Catalogue:** search by name/SKU/barcode, category chips, product cards (image, name, price, available stock).
- **Centre — Current bill:** lines with size, colour, qty, unit price, line discount, tax, line total, remove.
- **Right — Payment:** subtotal, discount, tax, total; payment method; Complete Sale; customer attach.

Mobile: single column with sticky cart bar (POS is desktop/tablet‑first, mobile is a fallback).

---

## 5. Functional requirements

### 5.1 Product selection
- Search by name, SKU, **barcode scan** (keyboard‑wedge scanners type + Enter).
- On select: variant picker (size, colour); show **available** stock for that shop only.
- Prevent selling unavailable stock; allow override only with explicit permission + reason (audited).
- Out‑of‑stock items visually disabled with reason.

### 5.2 Customer
- Walk‑in (default) OR search existing customer / create new (mobile required).
- Show purchase history if authorised.
- Attach customer to sale for loyalty/receipts.

### 5.3 Discounts
- Item‑level and bill‑level; fixed amount or percentage.
- Enforced limits by staff role; overrides require supervisor and are logged.
- Order of application must be deterministic: line discounts → bill discount → tax.

### 5.4 Payments
- Cash, UPI, Card, other configured methods; **split payment** supported (e.g., part cash + part UPI).
- Cash tendered + change due calculation.
- **Simulated in prototype.** Production: integrate certified terminal/QR; never store card data (see architecture PCI section).

### 5.5 Receipt
Content: shop name, address, receipt no., date/time, items (size/colour/qty/price), discounts, tax (GST breakup where applicable), total, payment method, return policy, cashier, GSTIN.
- Print (existing `#receipt-print` + `@media print` rules), download PDF, share simulation.

### 5.6 Returns & exchanges
- Search by receipt/order; select items; reason; eligibility check (shop policy + window).
- Exchange → new line items.
- Refund method (cash/UPI/card reversal/credit note).
- **Returned items do NOT auto‑become sellable.** Classify: `saleable` / `damaged` / `pending_inspection` — records a stock movement for each classification.

### 5.7 Register & shift
- Open register (opening float) → sales → cash in/out → close register (closing count, variance).
- X report (mid‑shift), Z report (end‑of‑day): totals by payment method, discounts, refunds, staff‑wise sales.
- Receipt history searchable.

### 5.8 Offline mode (must design for; can defer build)
- Local queue (IndexedDB) of completed sales; **provisional receipts**; sync on reconnect.
- Conflict handling: if online sale consumed stock meanwhile, flag for reconciliation (do not silently discard).
- Clearly show offline indicator (prototype already shows Online/Offline pill).

### 5.9 Customer CRM (POS‑embedded) — **implemented in prototype**
- One‑click **CRM** from the POS top bar.
- Metrics: total customers, repeat‑buyer %, new this month, average lifetime spend.
- Customer list: name, mobile, **visit count**, **last visit**, lifetime spend; searchable by name/mobile.
- Customer detail: visits, orders, spend, preferred category, channel, notes, **visit history** (date / items / amount).
- **Attach to bill** so POS sales are attributed to the customer and history grows.
- New customer auto‑created from an unattached mobile at checkout.
- Full plan: `planning-04-crm.md`.

### 5.10 Cross‑store availability & cross‑sell — **implemented in prototype**
- POS **Cross‑store** button opens a marketplace‑wide product search (all shops except current).
- Each result shows owning shop, area, distance, price, and **live availability** (available / out of stock).
- Cashier can **cross‑sell** an item another shop holds; the platform records a referral and pays a **commission** (configurable, demo 8%).
- Running counter shows cross‑sell orders and commission earned this session.
- Referral creates a platform order **fulfilled by the owning shop**, not by the referring shop.
- Full plan: `planning-05-cross-store-cross-sell.md`.

---

## 6. Inventory integration (critical)

Every POS action emits an **inventory movement** against the central ledger:
- Sale → `sold` (decrement available).
- Reservation on online order → `reserved` (POS availability = on_hand − reserved).
- Return saleable → `returned_saleable`; damaged → `damaged`.
- Stock adjustment/count → `adjustment`.

Available‑to‑sell for POS = `on_hand − reserved − committed` for that shop's warehouse. The same formula governs online.

**Concurrency:** reservations use DB‑level row locking / atomic conditional update (`UPDATE ... WHERE available >= qty`) or a ledger append with idempotency key to prevent oversell between POS terminals and online checkout.

---

## 7. Data model (POS‑relevant)

`Register` (shop, opened_by, opening_float, closed_at, closing_count, variance), `PosSale`, `PosSaleLine`, `Payment` (method, amount, split group), `Refund`, `Return`, `ReturnItem` (condition), `StockMovement`, `Customer` (shared), `Staff` (permissions), `AuditLog`.

`PosSale` should produce the **same order/payment/ledger records** as online where shared accounting is needed, tagged `channel = pos`.

---

## 8. API surface

```
GET  /api/v1/pos/catalog?q&category          # shop-scoped, availability included
GET  /api/v1/pos/variants/:sku
POST /api/v1/pos/sales          (Idempotency-Key) # commit + stock movement + payment
GET  /api/v1/pos/sales/:id/receipt.pdf
POST /api/v1/pos/returns
POST /api/v1/pos/register/open
POST /api/v1/pos/register/close
GET  /api/v1/pos/reports/x|z
GET  /api/v1/pos/sync/pull?since   # offline catch-up
POST /api/v1/pos/sync/push         # batch queued sales
```

All endpoints shop‑scoped via JWT claims; server rejects cross‑shop IDs.

---

## 9. Non‑functional requirements
- **Latency:** scan → line add < 150 ms locally; sale commit < 500 ms p95.
- **Reliability:** offline‑first for sale capture; idempotent commits; no double charge.
- **Devices:** tablet (iPad/Android) + desktop; keyboard + barcode scanner; ESC/Enter flows.
- **Security:** staff PIN/SSO, auto‑lock, role limits, full audit of overrides/discounts/voids/refunds.
- **Print:** 58 mm and 80 mm thermal + A4 PDF; printer‑friendly CSS.

---

## 10. Phased delivery — **POS is build #1**

| Milestone | Deliverable |
|---|---|
| M0 | Finalise variant/discount/return rules + permissions matrix |
| M1 | Catalogue + cart + cash payment + receipt PDF |
| M2 | **Customer CRM** (list, visits, last visit, attach to bill, history) |
| M3 | UPI/card (sandbox) + split payment + customer attach |
| M4 | Returns/exchanges + stock classification |
| M5 | **Cross‑store availability + cross‑sell + commission ledger** |
| M6 | Register open/close + X/Z reports |
| M7 | Offline queue + sync + reconciliation |
| M8 | Hardware certification / production payments |

> Build order: **POS first** (M1–M2), then CRM and cross‑sell (M2, M5), then online store and admin. Shared inventory must land in M1 because POS depends on it.

---

## 11. Open decisions
1. Discount ceilings per role.
2. Return window + refund methods per shop.
3. Single‑register vs multi‑terminal per shop.
4. Offline provisional‑sale accounting treatment.
5. Barcode: pre‑printed SKU labels vs GS1.
6. Does POS sale create a customer order record (for unified history)? (Recommend yes, `channel=pos`.)
7. CRM: how many visits/history to retain, and consent for storing customer notes.
8. Cross‑sell: commission rate (flat vs category), who pays it (receiving shop vs platform), and whether a referral is auto‑accepted or needs the owning shop's confirmation.

---

## 12. Risks
- **Oversell** POS vs online → central reservation ledger + atomic updates.
- **Offline conflicts** → queue + reconciliation UI, never silent loss.
- **Discount abuse** → server‑enforced limits + audit.
- **Payment compliance** → delegate card handling to certified terminal/SDK.

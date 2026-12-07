# Planning — App 3: Admin Dashboard (Platform Operator)

> Status: Planning / pre‑MVP
> Reference prototype: `admin.html` (views: overview, shops, products, orders, finance, customers, config)
> Source of truth: `requirement.md` §17 (Admin), §11 (Earnings/Settlement), §13 (Products), §19 (Reports/Marketing/Purchases)
> User‑requested additions: **Inventory oversight, Marketing, Reports, Purchases/Procurement**

---

## 1. Purpose

One control room for the **platform operator** (marketplace owner) to onboard shops, moderate products, monitor orders, reconcile money, run marketing, track procurement, and produce platform‑wide reports — while **never** exposing one shop's private data to another.

Admin ≠ seller dashboard. Separate app, separate auth, separate audited permissions.

---

## 2. Success metrics
- Seller onboarding time (application → approved) < 48 h.
- Settlement reconciliation variance = 0.
- Product moderation SLA < 24 h (if moderation enabled).
- Dispute first‑response < 12 h.
- Payout accuracy 100%.

---

## 3. Admin roles (RBAC, audited)

| Role | Scope |
|---|---|
| **Super Admin** | Everything incl. config, commissions, roles |
| **Operations** | Shops, products, orders, disputes |
| **Finance** | Commissions, settlements, refunds, reconciliation |
| **Marketing** | Banners, categories, campaigns, coupons |
| **Support** | Customer/seller tickets, read‑mostly |
| **Analyst** | Read‑only reports & exports |

Every privileged action writes to `AuditLog` (actor, before/after, IP, timestamp). Enforce least privilege server‑side.

---

## 4. Information architecture (matches + extends prototype)

| View | Prototype id | Purpose |
|---|---|---|
| Overview | `overview` | Marketplace KPIs, pending approvals, alerts |
| Shops | `shops` | Onboard/verify/suspend shops |
| Products | `products` | Moderation queue, categories, attributes |
| Orders | `orders` | Marketplace‑wide orders, filters, disputes |
| Finance | `finance` | Commissions, settlements, refunds, reconciliation |
| Customers | `customers` | Customer directory, issues |
| Config | `config` | Commission, policies, delivery, notifications |
| **Inventory** *(new)* | — | Cross‑shop stock health, low‑stock, oversell alerts |
| **Marketing** *(new)* | — | Banners, featured/trending, coupons, campaigns |
| **Reports** *(new)* | — | Marketplace analytics & exports |
| **Purchases** *(new)* | — | Procurement / PO oversight (see §9 ambiguity) |

---

## 5. View requirements

### 5.1 Overview
Cards: total/active/pending shops, total customers, total/active products, total orders, marketplace sales, platform earnings, pending settlements, refunds & disputes.
Widgets: pending shop approvals, flagged products, payment issues, recent disputes.
Time filters: today / 7d / 30d / month / custom.

### 5.2 Shops
- List with status (pending/active/suspended), verification, performance.
- Application review: KYC docs, address, GSTIN, bank details (masked), services offered.
- Actions: approve, reject (reason), verify, suspend/reactivate, manage seller access.
- View shop profile/products/**aggregate** performance (not other private data beyond policy).

### 5.3 Products (moderation)
- All‑shop product list; approve/reject (if moderation enabled), flag inappropriate.
- Categories & attribute management (age group, size, occasion, fabric, colour).
- Bulk actions; reason codes; audit.

### 5.4 Orders
- Search by order ID; filter by shop, customer, payment status, fulfilment status, date.
- Drill‑down shows **seller order groups**; support notes; trigger dispute workflow.
- Read‑only financial detail per seller group + platform fee share.

### 5.5 Finance & settlement
- Seller‑wise earnings, platform commission, payment transactions, refunds, settlement records.
- **Reconciliation:** match customer payment ↔ seller payouts ↔ platform fees ↔ refunds.
- Settlement runs: generate, review, approve, export (bank file / CSV).
- Commission config (per category, per shop override) — **never hardcoded**.
- Double‑entry integrity: every movement traceable (see architecture §ledger).

### 5.6 Customers
Directory (search, status), order history, support tickets, consent/flags (GDPR/DPDP deletion requests).

### 5.7 Config
Commission %, settlement frequency, return policy defaults, delivery settings, seller onboarding requirements, banners, notification templates, feature flags.

### 5.8 Inventory oversight *(new)*
- Cross‑shop stock: low‑stock, out‑of‑stock, reserved vs available, dead stock.
- **Oversell/sync alerts** (POS vs online mismatch).
- Read‑only by default; adjustments are shop‑owner actions (admin can flag/escalate).
- Inventory movement audit across shops (no cross‑shop leakage in seller apps).

### 5.9 Marketing *(new)*
- Homepage banners & collection curation by position/schedule.
- Featured shops & featured/sponsored products (with ranking rules).
- Coupon codes (platform‑wide & shop‑specific), campaign calendar.
- Referral/loyalty programme config (future).
- Performance: impressions, clicks, conversion per campaign.

### 5.10 Reports *(new)*
Marketplace‑wide: sales by category/size/age group/product; online vs offline (POS); shop‑wise fulfilment; return rate; seller performance; product profitability *only where cost data exists* (never fabricate profit). Scheduled email exports; CSV/Excel.

### 5.11 Purchases / Procurement *(new — scope to confirm)*
Two possible readings (decision required, §10):
- **(A) Platform procurement** — operator buys platform services/goods, manages suppliers & POs.
- **(B) Seller procurement oversight** — admins view supplier/PO/replenishment records sellers maintain (§19 seller features).
Recommend MVP: **(B) oversight** + a minimal **(A)** platform PO log if the operator also buys centrally. Do not build a full ERP.

---

## 6. Data model (admin‑relevant)

`AdminUser`, `Role`, `Permission`, `AuditLog`, `ShopApplication`, `Shop` (full), `VerificationDoc`, `CommissionRule`, `Settlement`, `SettlementLine`, `PlatformLedgerEntry`, `Dispute`, `SupportTicket`, `ModerationAction`, `Banner`, `Campaign`, `Coupon`, `FeatureFlag`, `PurchaseOrder` (scope TBD), `Supplier`.

Admin reads aggregated views; **row‑level security** ensures cross‑tenant isolation even for admin where policy requires separation (e.g., masked bank details).

---

## 7. API surface (admin)

```
GET  /api/v1/admin/overview?range
GET/POST /api/v1/admin/shops
POST /api/v1/admin/shops/:id/approve|reject|verify|suspend
GET  /api/v1/admin/products?status=flagged|pending
POST /api/v1/admin/products/:id/approve|reject|flag
GET  /api/v1/admin/orders?filters
GET  /api/v1/admin/finance/settlements
POST /api/v1/admin/finance/settlements/:id/approve
GET  /api/v1/admin/finance/reconciliation
POST /api/v1/admin/commissions
GET  /api/v1/admin/inventory/alerts
CRUD /api/v1/admin/marketing/{banners,campaigns,coupons}
GET  /api/v1/admin/reports/:type?range&format=csv
GET  /api/v1/admin/audit?actor&action&range
```

Every mutation: `Idempotency-Key` + audit entry + optimistic concurrency (`If-Match`/version).

---

## 8. Non‑functional
- **Security:** SSO + MFA mandatory, IP allowlist optional, least‑privilege RBAC, full audit, masked PII/bank data, separate admin origin/network policy.
- **Compliance:** DPDP/GDPR data‑subject requests, retention policy, financial record retention.
- **Performance:** dashboards pre‑aggregated (materialised views / nightly + incremental rollups); exports async (job + download link).
- **Reliability:** finance operations idempotent and append‑only; no destructive edits to ledger.

---

## 9. Phased delivery

| Milestone | Deliverable |
|---|---|
| M0 | Roles/permissions matrix, audit design, settlement rules |
| M1 | Overview + shops onboarding/approval |
| M2 | Orders + product moderation |
| M3 | Finance: commission config, settlement generation/approval, reconciliation |
| M4 | Inventory oversight + alerts |
| M5 | Marketing (banners, featured, coupons) |
| M6 | Reports + scheduled exports |
| M7 | Purchases/procurement (per decision) |

---

## 10. Open decisions
1. **Purchases** meaning (A) platform procurement vs (B) seller oversight vs both.
2. Is product moderation mandatory or optional per category?
3. Commission model: flat %, category‑based, per‑shop override, or tiered.
4. Settlement frequency & payout rails (RazorpayX/Stripe Connect/bank file).
5. Who bears PG fees and refund fees.
6. Admin visibility of seller cost/profit data (privacy).
7. Multi‑admin approval threshold for large payouts.

---

## 11. Risks
- **Privilege creep** → periodic access reviews, least privilege, break‑glass logging.
- **Reconciliation errors** → immutable double‑entry ledger; never edit, only post compensating entries.
- **PII exposure** → masking, field‑level access control.
- **Scope creep (Purchases/ERP)** → keep record‑keeping thin; integrate later.

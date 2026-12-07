# Planning — CRM Module (Customers)

> Status: Planning / prototype implemented in `pos.html` (👥 CRM)
> Primary surfaces: POS (cashier), Seller dashboard (owner), Admin (read/aggregate only)
> Related: `planning-02-pos.md` §5.9, `requirement.md` §8 / §10 / §19
>
> **APPROVED DECISION:** CRM uses a **per-shop relationship** (`shop_customer` keyed by shop). A shop sees only its own customers; no shared cross-shop purchase history by default.

---

## 1. Purpose

Give each shop a simple customer relationship view so the owner/cashier can answer:
- **How many customers do I have?**
- **When did they visit / buy last?**
- Who are my best and returning customers?
- What do they buy, and what should I follow up on?

The CRM is **shop‑scoped**. A shop never sees another shop's customers. The platform admin sees only aggregate, privacy‑safe metrics unless a policy grants more.

---

## 2. Metrics (dashboard header)

| Metric | Definition |
|---|---|
| Total customers | Distinct customers with ≥1 POS or online order at this shop |
| Repeat buyers | Customers with ≥2 orders / 100 customers |
| New this month | First order date falls within current month |
| Average lifetime spend | Sum of net order value / customer count |
| Visit frequency | Avg orders per customer per 90 days |
| At‑risk | No purchase in the last 90 days (win‑back candidates) |

All computed per shop, timezone‑aware.

---

## 3. Customer profile

- Name, mobile (primary key / dedupe key), email (optional).
- Member since, last visit, visit count, lifetime spend, order count.
- Preferred category / usual sizes / favourite shop (if multi‑shop platform profile shared with consent).
- Channel mix (POS / Online).
- Free‑text notes (consent‑scoped, e.g., "sensitive to synthetics").
- Tags: VIP, whitelist, bulk/school buyer, new parent.
- Consent flags: marketing opt‑in, data retention.

### Visit history
Chronological list of each visit/purchase: date, items, amount, channel, and (optional) receipt/order link.

---

## 4. Features

### MVP
- Customer list with search (name/mobile) + sort (last visit, spend, visits).
- Summary metrics.
- Customer detail + visit history.
- **Attach customer to POS bill** (sales attributed; history grows automatically).
- Auto‑create customer on checkout from mobile (dedupe by normalised E.164).
- New vs returning identification.

### Phase 2
- Segments: VIP, at‑risk, new, one‑time, high‑returns.
- Win‑back / birthday campaigns (respecting marketing consent).
- Customer export (CSV) with permission.
- Merge duplicate customers.
- Notes with author + timestamp + audit.
- Cross‑shop identity (platform‑level customer) with explicit consent — see open decisions.

### Phase 3
- Points/loyalty, referrals, personalised recommendations.
- Cohort retention & RFM analysis.

---

## 5. Data model

`customer` (platform identity, optional) and `shop_customer` (per‑shop relationship):
- `shop_customer`: `shop_id`, `customer_id`, `first_seen`, `last_visit`, `visit_count`, `order_count`, `lifetime_spend`, `tags`, `notes`, `consent`.
- `customer_visit`: `shop_id`, `customer_id`, `order_id`/`pos_sale_id`, `visited_at`, `items`, `amount`, `channel`.
- `customer_tag`, `customer_note` (author, created_at).

Spend is **derived** from orders/sales, never hand‑edited. History is append‑only.

---

## 6. Privacy & permissions

- Mobile number is PII → encrypt at rest, mask in lists where not needed, audit access.
- Cashier: can view limited profile + attach; cannot export or edit notes.
- Owner: full CRM, export, delete (right‑to‑erasure).
- Admin: aggregates only; PII access needs a defined support role + justification.
- Consent captured for marketing; retention policy enforced.
- DPDP/GDPR: support data export and deletion requests.

---

## 7. API surface

```
GET  /api/v1/shops/:shopId/crm/summary
GET  /api/v1/shops/:shopId/crm/customers?q&sort&page
GET  /api/v1/shops/:shopId/crm/customers/:id
POST /api/v1/shops/:shopId/crm/customers            # create / attach
PATCH /api/v1/shops/:shopId/crm/customers/:id       # tags/notes (permissioned)
GET  /api/v1/shops/:shopId/crm/customers/:id/visits
POST /api/v1/shops/:shopId/crm/customers/merge
GET  /api/v1/shops/:shopId/crm/export
```

Summary endpoint is cached (short TTL) and invalidated on new sale.

---

## 8. Prototype status

Implemented in `pos.html`:
- `openCRM()` — stats + searchable list (name, visits, last visit, spend).
- `openCustomerDetail(id)` — profile, notes, visit history.
- `attachFromDetail(id)` / `attachCustomerByMobile()` — attach to current bill; summary label updates.
- Demo data in `assets/js/data.js` → `CUSTOMERS`.

**Simulated:** metrics base total, visit history, no persistence beyond page session.

---

## 9. Open decisions
1. Is a customer identity **platform‑wide** (shared across shops) or per‑shop? (Default: platform identity, per‑shop relationship; share only with consent.)
2. Dedupe key: mobile only, or mobile + email?
3. Which roles may export PII and under what audit?
4. Retention period for visit history and notes.
5. Whether cross‑shop purchase history is visible to a seller (recommend **no** by default).
6. Loyalty/referral ownership when a customer buys across shops.

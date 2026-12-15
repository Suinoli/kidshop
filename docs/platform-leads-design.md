# Platform Leads — Data Design & Organization

This document proposes how to build the **Lead Marketplace** alongside the existing
per-shop leads, including the credit/wallet model and categories that make the
platform sellable to POS shops.

---

## 1. Two lead families (keep them separate)

| Family | Who owns it | Where it lives | Purpose |
|---|---|---|---|
| **Shop-generated lead** | One shop | existing `leads` table (`shop_id` required) | Captured by POS staff, imports, forms, campaigns |
| **Platform-generated lead** | The platform | new `platform_leads` catalog (global) | Sourced from multiple partners/events/data sets, sold to shops |

**Why separate tables instead of adding `lead_type` to `leads`:**

1. Platform leads are not owned by a shop and may be sold to multiple shops
   (shared/exclusive pricing) — putting them in a shop-scoped table leaks PII.
2. Contact PII must stay hidden until a shop **purchases/unlocks** the lead.
3. Purchasing, credit charging, refunds and attribution need their own records.
4. The existing `leads` table stays untouched for the per-shop CRM workflow.

**Bridge on purchase:** when a shop buys a platform lead, we create a snapshot
row in that shop's `leads` table (`lead_type='platform'`, `platform_lead_id`,
`purchase_id`, `source='platform'`). Existing Leads, Segments, Campaigns and
Convert-to-Customer flows work without changes, while the platform catalog
remains the authoritative record.

---

## 2. Core tables

### 2.1 `platform_leads` (searchable profile)
Global catalog row. Keep high-frequency filter fields as columns and use
facets for multi-select categories.

| Column | Type | Notes |
|---|---|---|
| `id` | int PK | |
| `external_ref` | varchar(80) | id in source dataset |
| `status` | varchar(16) | `draft / active / paused / archived` |
| `display_name` / `first_name` / `last_name` | varchar | masked in marketplace |
| `gender` | varchar(16) | `female / male / other / unknown` |
| `date_of_birth` | date | derive age/age band; also store `birthday_month` for birthday campaigns |
| `age_years` + `age_band` | int / varchar(16) | e.g. `25-34` |
| `income_group` | varchar(32) | `low / lower-middle / middle / upper-middle / high` (slug) |
| `occupation` | varchar(64) | occupation slug |
| `occupation_level` | varchar(32) | student / entry / mid / senior / business-owner / homemaker / retired |
| `education_level` | varchar(32) | school / graduate / post-graduate / professional / doctorate |
| `ethnicity` | varchar(64) | self-reported / consented only |
| `primary_language` | varchar(32) | slug |
| `city` / `state` / `pincode` / `country` | varchar | geo filter |
| `geo_tier` | varchar(8) | metro / tier-1 / tier-2 / tier-3 / rural |
| `marital_status` | varchar(16) | single / married / other |
| `has_kids` | bool | + `kids_count`, `kids_age_bands` (facets) |
| `household_size` | int | |
| `purchase_total_spend` | numeric | lifetime spend band/value from linked purchase history |
| `purchase_order_count` | int | RFM frequency |
| `purchase_avg_order_value` | numeric | |
| `last_purchase_at` | date | RFM recency |
| `purchase_frequency` | varchar(16) | occasional / monthly / weekly |
| `preferred_channel` | varchar(16) | pos / online / both |
| `preferred_payment` | varchar(16) | upi / card / cod / mixed |
| `lead_score` | int (0-100) | intent/propensity score |
| `quality_score` | int (0-100) | completeness + verification + freshness |
| `source_id` | FK `platform_lead_sources` | provenance |
| `tags` | JSON | free-form labels for search |
| `attributes` | JSON | extensible extra fields |
| `phone_hash` / `email_hash` | varchar(64) | SHA-256 of normalized contact for dedupe |
| `purchased_count` | int | how many shops unlocked (cap via `max_sales`) |
| `max_sales` | int nullable | null = unlimited, else cap |
| `created_at` / `updated_at` | timestamptz | |

Indexes: `(status)`, `(gender, age_band)`, `(income_group)`, `(city, pincode)`,
`(last_purchase_at)`, `(lead_score)`, `(phone_hash)`, `(email_hash)`.

### 2.2 `platform_lead_contacts` (PII, locked until purchase)
| Column | Notes |
|---|---|
| `lead_id` | PK/FK platform_leads (1:1) |
| `phone`, `phone_e164` | stored encrypted at application layer; search uses hash |
| `email` | encrypted |
| `whatsapp` | verified WA number if different |
| `phone_verified`, `email_verified`, `whatsapp_verified` | bool + verified_at |
| `do_not_call` / `dnc_checked_at` | scrub against DND |
| `consent_status` | `opt-in / legitimate-interest / revoked` |
| `consent_channels` | JSON `{whatsapp: true, sms: true, email: false, call: true}` |
| `consent_source` / `consent_date` / `consent_evidence_ref` | proof for compliance |

The marketplace API **never returns** fields from this table unless the shop has
an active `lead_purchases` row (or a short-lived preview token).

### 2.3 Facets (extensible categories)
Instead of altering columns for every new category, add:

- `lead_facets`: `key` (slug), `label`, `kind` (`single/multi/range`),
  `options` JSON, `filterable`, `sort_order`.
- `lead_facet_values`: `lead_id`, `facet_key`, `value_slug`, `value_label`,
  `value_num` (for ranges), unique `(lead_id, facet_key, value_slug)`.
  Index `(facet_key, value_slug)` for faceted counts.

Use facets for multi-select attributes: `languages`, `interests`,
`purchase_categories`, `brands`, `occasions`, `kids_age_bands`, `life_events`,
`payment_methods`, `shopping_channels`, etc. Keep single-value high-selectivity
attributes as columns on `platform_leads` for fast filtering.

### 2.4 Taxonomy lookup tables (canonical slugs)
`lead_taxonomies(kind, slug, label, parent_slug, sort_order)` — one table with
`kind` = `income_group | occupation | education | language | ethnicity |
interest | city | pincode | category`. Ingestion maps raw labels → slugs so
"₹50k-75k", "50-75K", "middle income" normalize to one filterable value and the
marketplace shows clean labels.

### 2.5 Consent, source and suppression
- `platform_lead_sources` (`id, name, kind: partner|event|survey|pos-network|app|import, contact, terms_url, consent_text_version`)
- `lead_consents` (`lead_id, channel, status, source_id, consented_at, revoked_at, evidence`) — append-only audit.
- `lead_suppression` (`phone_hash, channel, reason: dnc|unsubscribe|complaint, created_at`) — global and shop-level exclusion list checked before every purchase/send.

### 2.6 Credits / wallet (sell contacts with credits)

```
lead_wallets(shop_id PK, balance int, updated_at)
    └── balance never edited directly; only via ledger in the same transaction

lead_credit_ledger(
  id, shop_id, delta int (+topup / -purchase / +refund / ±grant),
  reason, balance_after, ref_type, ref_id, note, created_by, created_at
)

lead_purchase_orders(
  id, shop_id, filters_snapshot JSON, lead_count, credits_total,
  status: completed|partially_refunded|refunded, created_at
)

lead_purchases(
  id, order_id, shop_id, platform_lead_id, credits_spent,
  shop_lead_id (FK leads.id), purchased_at, status active|disputed|refunded,
  UNIQUE(shop_id, platform_lead_id) -- no double charge
)

lead_disputes(
  id, purchase_id, shop_id, reason invalid_number|wrong_profile|duplicate|dnc,
  note, status open|approved|rejected, credits_refunded, resolved_by, resolved_at
)

lead_packages(
  id, name, description, filter JSON, price_credits_per_lead int,
  exclusive bool, active bool   -- curated bundles / category pricing
)
```

**Purchase flow (atomic):**
1. Shop browses marketplace with facets — PII masked, counts/costs shown.
2. `POST /lead-purchases/quote` returns `matching count`, `already_owned count`,
   `credits needed = (count - owned) * price`.
3. `POST /lead-purchases` in one DB transaction:
   - lock `lead_wallets` row (`SELECT ... FOR UPDATE`), verify balance;
   - skip leads already owned (`UNIQUE(shop_id, platform_lead_id)`);
   - enforce `max_sales` / consent / suppression;
   - insert `lead_purchase_orders` + `lead_purchases`;
   - snapshot each into the shop's `leads` (`lead_type='platform'`, source=`platform`, `platform_lead_id`, `purchase_id`);
   - increment `platform_leads.purchased_count`;
   - decrement wallet + insert ledger rows (`reason='lead_purchase'`);
   - commit.
4. Dispute window (e.g. 48h): invalid number → `lead_disputes` → refund credits via ledger and mark purchase refunded.

**Pricing idea:** base price per lead (e.g. 10 credits) × multipliers for
freshness (<30 days), verification level, income tier, and exclusivity. Store
the computed `price_credits` on `lead_packages`/`platform_leads` so the quote
and charge match.

---

## 3. Categories to offer in the marketplace

Beyond your list (income group, age, sex, profession, education, ethnicity,
language, purchase history, location), these are high-value facets for
kids-fashion/POS shops:

**Demographics & household**
- Gender, age band, date of birth / birthday month (great for birthday campaigns)
- Marital status, parental status, number of kids, kids' age bands & genders
- Household size, geo tier (metro / tier 1-2-3 / rural), state/city/pincode
- Anniversary month (couple/family occasions)

**Socio-economic**
- Income group (monthly/annual band), occupation + seniority, education level
- Ethnicity/community and languages spoken (multi-select)
- Home ownership / vehicle? (only if sourced lawfully — optional)
- B2B variant: business type, GSTIN, store size, procurement volume

**Purchase behaviour**
- RFM: recency, frequency, monetary value; total spend, AOV, order count
- Purchase categories (fashion, toys, footwear, accessories…), brand affinity
- Preferred channel (POS vs online), preferred payment (UPI/card/COD)
- Price sensitivity / discount affinity, preferred shopping time (weekday/weekend)
- Occasion history: birthdays, festivals, school admission, seasonal buying
- Repeat-purchase cycle (e.g. annual birthday dress) — ties into Rebuy Radar

**Intent & interests**
- Interests/hobbies (kids fashion, toys, books, sports, arts)
- Life events (new parent, relocation, school admission, upcoming birthday)
- Intent score / lead score, lifecycle stage, recency of activity
- Social presence / influencer affinity / device type (optional)

**Trust & compliance**
- Phone/email/WhatsApp verification level, quality score, source freshness
- Consent per channel (WhatsApp/SMS/email/call), DND status
- Source type (event, partner, survey, POS network, app) and source name
- Lead freshness date, purchased count, exclusivity tier, tags

---

## 4. Organizing ingestion & quality

Pipeline for every source (CSV, API, partner, event):

```
raw record
  → validate required fields
  → normalize phone (last 10 digits / E.164) + lower-case email
  → map labels to taxonomy slugs (income, education, language, city…)
  → dedupe by phone_hash / email_hash (merge/keep newest, log conflicts)
  → consent + DND/suppression check
  → compute quality_score (completeness, verification, freshness)
  → compute RFM / lead_score from linked purchase history
  → publish as status='active'
```

Store `import_batches` (reuse the existing pattern) for every platform import
so you can trace, roll back, or re-run a partner file.

---

## 5. API & UI shape

**Ops/Admin (platform side)**
- `POST /ops/platform-leads/import` — CSV/API batch; dry-run + report
- `GET/POST /ops/lead-taxonomies` — manage facet options & labels
- `PATCH /ops/platform-leads/{id}` — moderation, status, pricing, max_sales
- `GET /ops/platform-leads/overview` — inventory counts, sell-through, revenue

**Shop POS (seller side)**
- `GET /platform-leads` — marketplace list with masked preview, facet filters, pagination
- `GET /platform-leads/facets` — facet values + counts
- `POST /platform-leads/quote` — count + credit cost for current filters
- `GET /lead-wallet` / `GET /lead-wallet/ledger`
- `POST /lead-purchases` — buy selected or all matching (auto-skips owned)
- `GET /lead-purchases` — purchased leads, unlock status, disputes
- `POST /lead-purchases/{id}/dispute`

**POS UI (Leads section → new tabs)**
1. **My Leads** — existing shop-generated leads (unchanged)
2. **Lead Marketplace** — facet sidebar (gender, age, income, city, languages…),
   masked cards/table, "already purchased" indicator, credits cost, Buy
3. **Purchased Leads** — unlocked contacts copied into My Leads, with source/cost/status
4. **Credits / Wallet** — balance, top-ups/grants, ledger history, disputes

Purchased leads appear in My Leads/Segments/Campaigns with a `platform` badge, so
the existing Convert-to-Customer and marketing flows keep working.

---

## 6. Privacy, security & compliance (important for selling data)

- **PII separation + encryption**: keep phone/email in `platform_lead_contacts`,
  encrypted at rest; expose only after purchase. Use hashes for dedupe/search.
- **Consent proof**: store source, consent text version, date, and per-channel
  opt-in/out; honor revocations and global DND/suppression before purchase & send.
- **India DPDP Act 2023 / TRAI DND**: purpose limitation, notice, consent,
  grievance/delete process, data retention limits. Don't sell sensitive
  categories without explicit consent.
- **Tenant isolation**: every shop endpoint filters by `shop_id`; purchased
  contact snapshots are only visible to that shop.
- **Audit**: log every unlock, export, purchase, refund and API access.
- **Never expose raw platform PII** in list/search responses — only masked preview.

---

## 7. Suggested rollout

1. **Phase 1 (MVP)**: taxonomy + `platform_leads` + contacts/consent + facets +
   admin CSV import + marketplace browse/filter + wallet & ledger + atomic
   purchase/unlock + copy to shop `leads`.
2. **Phase 2**: packages/pricing multipliers, bulk buy "all matching", disputes
   & refunds, purchased/exclusivity caps, RFM/lead scoring.
3. **Phase 3**: partner API ingestion, dynamic pricing, sell-through analytics,
   campaign attribution & ROI per purchased lead.

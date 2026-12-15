# Platform Leads — Phase 1 (implemented)

Phase 1 delivers the platform lead marketplace: a global catalog with facets,
consent-aware contacts, a shop credit wallet, atomic marketplace purchases,
and POS tabs to browse/filter/buy leads.

## Data model

New tables (migration `t0b1c2d3e4f5_platform_leads.py`):

- `platform_leads` — global lead profiles (demographics, spend, scores, tags, JSON attributes, source, `purchased_count`, `max_sales`).
- `platform_lead_contacts` — PII (phone, email, WhatsApp) + verification flags + consent (`consent_status`, `consent_channels`, source/date/evidence) + `do_not_call`.
- `lead_taxonomies` — normalized slugs/labels for single-value fields (gender, income, occupation, language, etc.).
- `lead_facets` / `lead_facet_values` — multi-select facets: `languages`, `interests`, `purchase_categories`, `occasions`, `life_events`, `kids_age_bands`, `brands`, `payment_methods`, `shopping_channels`.
- `lead_suppressions` — shop/global phone/email suppression hashes.
- `lead_wallets` / `lead_credit_ledgers` — per-shop credit balance + append-only ledger.
- `lead_purchase_orders` / `lead_purchases` — purchase orders and per-lead purchase records (unique shop + platform lead).
- `leads` gained `lead_type` (`shop` | `platform`) and nullable `platform_lead_id`.

Existing shop leads remain untouched. Buying a platform lead copies a snapshot into `leads`
(`lead_type='platform'`, `source='platform'`, `platform_lead_id`, tags/notes) and unlocks full
contact details via `platform_lead_contacts`.

## API endpoints (`/api/v1`)

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/platform-leads` | Marketplace browse; filters (demographics, city, spend, scores, tags, `facets` JSON) + pagination. Contacts masked (`phone_hint`, `email_hint`). |
| GET | `/platform-leads/facets` | Active counts + filter options for fields and multi-select facets. |
| POST | `/platform-leads/quote` | Quote eligible leads for filters and/or `lead_ids` (owned/ineligible excluded). |
| POST | `/platform-leads/purchase` | Atomically buy eligible leads with credits; skips owned/ineligible; copies to shop leads; writes ledger. |
| GET | `/platform-leads/purchased` | Unlocked contacts for leads bought by the shop. |
| POST | `/platform-leads/import` | Ops CSV import (`settings.manage` required), supports `dry_run`. |
| GET | `/lead-wallet` | Current credit balance. |
| GET | `/lead-wallet/ledger` | Ledger entries. |
| POST | `/lead-wallet/topup` | Phase-1 credit grant (`settings.manage`); replace with payment provider later. |

Eligibility rules for purchase: active lead, contact with phone, `consent_status = opt-in`,
not `do_not_call`, not suppressed, under `max_sales`, and not already purchased by the shop.
Purchase fails cleanly with HTTP 400 when credits are insufficient.

## CSV import

CLI:

```bash
cd apps/api
.venv/bin/python -m app.cli import-platform-leads ../../platform_leads_sample.csv --dry-run
.venv/bin/python -m app.cli import-platform-leads ../../platform_leads_sample.csv
```

Sample file: `platform_leads_sample.csv` (10 varied leads). Import upserts by
`external_ref` → `phone_hash` → `email_hash`, normalizes enum values to slugs, computes age
bands, replaces facet values, and auto-creates taxonomy/facet definitions.

Key columns: External Ref, Name/First/Last, Gender, Date of Birth/Age/Age Band, Income Group,
Occupation, Occupation Level, Education, Ethnicity, Primary Language, City/State/Pincode/Country,
Geo Tier, Marital Status, Has Kids/Kids Count/Household Size, Total Spend/Order Count/Avg Order
Value/Last Purchase/Purchase Frequency, Preferred Channel/Payment, Lead Score/Quality Score,
Source Kind/Name/Ref, Tags, Phone/Email/WhatsApp, verification flags, Do Not Call,
Consent Status/Channels/Source/Date/Evidence, Max Sales, plus facet columns
`Languages, Interests, Purchase Categories, Occasions, Life Events, Kids Age Bands, Brands,
Payment Methods, Shopping Channels`.

## POS UI

`Leads` now has horizontal tabs:

1. **My Leads** — existing shop leads; platform leads show a `Platform` badge.
2. **Lead Marketplace** — facet filters, masked cards, multi-select + "Buy selected" or
   "Buy up to N matching", wallet balance, and an ops CSV import widget (dry run supported).
3. **Purchased Leads** — unlocked contacts with one-click Convert to customer.
4. **Credits & Wallet** — balance, credit top-up (Phase 1), and ledger.

## Configuration

- `PLATFORM_LEAD_PRICE_CREDITS` (default `10`) — credits charged per purchased lead.

## Tests

`apps/api/tests/test_platform_leads.py` covers CSV import/upsert/dedupe/dry-run, taxonomy/facets,
marketplace filtering + masking, quote/purchase atomicity, insufficient credits, eligibility
(opt-out/DNC), shop lead snapshots, unlocked purchased contacts, and wallet/ledger.

Run: `cd apps/api && .venv/bin/python -m pytest -q` (98 passing).

## Phase 2 ideas

- Payment provider for wallet top-ups, invoices/receipts.
- Seller-side listing portal and revenue share.
- Suppression management UI and consent re-verification.
- Purchase analytics (CPL, conversion by audience) and audience presets.

# Lead Merge Policy (multi-source)

When the same person arrives from different sources (WhatsApp/CSV import, Lead
Marketplace purchase, manual capture), ShopKid merges into one shop lead instead
of creating duplicates. Implemented in
`apps/api/app/services/lead_merge.py` and used by:

- `POST /imports/leads` (`import_leads`)
- `POST /platform-leads/purchase` (`purchase_leads`)
- `POST /leads` (`create_lead`)

## Matching (identity)

1. Normalized 10-digit phone (primary)
2. Email, case-insensitive (when phone is unavailable)
3. Name for existing phone-less leads only

Platform lead catalog rows are still de-duplicated separately by `external_ref`
→ phone hash → email hash.

## Merge rules

| Field | Rule |
| --- | --- |
| `name` | Keep the existing meaningful canonical name. Incoming different names are stored as `[source] Alias: "Name"` in notes. A placeholder name (`SDA Contact 001`, phone-as-name, `Unknown`) is replaced by a real name. |
| `phone` | Fill if missing; if a different phone arrives through an email match, record `[source] Alt phone: …` in notes. |
| `email` / `company` / `city` | Fill only when blank. Different non-empty values are preserved as `[source] Alt email/company/city: …` notes. |
| `source` | Keep the original source. A new source adds `Also seen from: <source>` to notes. |
| `stage` | Monotonic only: `new → contacted → qualified → converted/lost`. Imports never downgrade a lead. Manual edits via the UI can still change stage explicitly. |
| `tags` | Case-insensitive union. Existing casing wins. Gender tags are protected: a lead never gets both `man` and `women`; conflicts add `[source] Gender conflict: … (kept …)` in notes. Kept tags are never truncated mid-tag. |
| `notes` | Append-only, de-duplicated lines. Incoming notes are prefixed with `[source]`, so repeated imports are idempotent and provenance is preserved. |

## Why names are kept as aliases, not comma-separated

Putting multiple names in `Name` (`"Anisha, Anisha Kumari"`) breaks search,
dedupe, display, and personalization. Best practice is:

- `Name` = canonical display name (one person)
- alternate names = alias lines in `Notes`
- tags = segmentation attributes (`SDA`, `vip`, `man`, `women`, …)

This keeps every source's name without corrupting the primary field.

## Platform purchases

If a purchased platform lead matches an existing shop lead by phone, the
purchase enriches the existing lead (tags/notes/filled blanks), links
`platform_lead_id`, and records `LeadPurchase.shop_lead_id` — no second lead is
created. Otherwise a new `lead_type='platform'` snapshot lead is created.

## Provenance / audit

- `ImportBatch` stores the CSV import report (`kind="leads"`), including
  `leads_created`, `leads_updated`, `tags_added`, `notes_added`,
  `aliases_added`, `fields_filled`.
- `LeadPurchaseOrder` / `LeadPurchase` record marketplace purchases and credits.
- Notes keep readable source history for humans.

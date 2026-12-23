# Requirements — WhatsApp CRM & Customer Messaging (wacrm parity)

> Status: Planning / pre-implementation
> Source: features adapted from `wacrm` (MIT) — **re-implemented in ShopKid conventions, not ported.**
> Companion: `tasks-wacrm-mvp.md` (task list, requirement IDs `FR-*`)
> Related: `planning-04-crm.md`, `marketing-hub.md`, `whatsapp-settings.md`, `architecture.md`
> Working conventions: Python/FastAPI (`apps/api`), React/Vite (`apps/pos`, `apps/seller`, `apps/storefront`), PostgreSQL, Alembic, pytest, TanStack Query + Zustand + Zod (`libs/shared/*`).

---

## 0. Scope & goals

ShopKid already ships the commerce core (catalog, inventory, POS, POS returns, storefront,
seller/agent shops, promotions, segments, channels, marketing connections, leads, rebuy,
Google reviews, assisted orders, purchases, CSV imports). What it lacks is the **shared inbox
+ customer messaging + broadcast-on-templates + notification + CRM-detail layer** that wacrm
provides.

This doc defines the **MVP** (must-ship) and the **complete** feature set for that layer.

**Goal of MVP:** a ShopKid shop can connect a WhatsApp number, receive and reply to messages
in a shop-scoped shared inbox, manage customers (tags / custom fields / import), send approved
template messages and a basic template broadcast, invite staff with a role, and see a CRM
dashboard with WhatsApp health + setup checklist.

**Non-goals (MVP):** visual flow builder, AI agents, public API v1, outbound webhooks,
pipelines/deals kanban (ShopKid already has leads), multi-WABA, scheduling/cron broadcasts.

---

## 1. Adaptation rules (do NOT port wacrm literally)

When implementing, **rewrite** each feature to match ShopKid — do not copy files, variable
names, or Supabase/Next.js patterns.

| wacrm concept | ShopKid convention |
|---|---|
| `account` (multi-tenant) | `Shop` (already multi-tenant, `shop_id` scoping) |
| roles `owner/admin/agent/viewer` | `Employee` roles + `app/permissions.py` (`require_permission`, `ensure_shop_access`) |
| `contact` | `Customer` (`shop_id`-scoped) + `CustomerTag`; add custom fields |
| `conversation` / `message` | `Conversation` / `Message` (new tables, `shop_id`-scoped) |
| `broadcast` | reuse `Campaign` + `CampaignRecipient`; extend for template send |
| WhatsApp config | extend existing `MarketingConnection` (`channel='whatsapp'`) — do not add a parallel config table |
| `pipeline` / `deal` | existing `Lead` system — do not rebuild |
| automation / flow | out of MVP; naming stays `Automation` / `Flow` when added |
| `src/lib/**` logic | Python services under `apps/api/app/services/` |
| Supabase queries | SQLAlchemy models + Alembic migrations in `apps/api/app/` |
| Next.js components | React/Vite views in `apps/pos` / `apps/seller`; shared types in `libs/shared/schemas` |

**Naming:** backend `snake_case`; API prefix `/api/v1/shops/{shop_id}/...`; CSS/TS components
PascalCase; hooks `useX`. Reuse `EventOutbox`/`AuditEvent` for async + audit.

**Secrets:** WhatsApp access tokens are encrypted at rest (like `MarketingConnection` today);
never returned in list responses (masked).

---

## 2. Existing ShopKid surfaces to extend (avoid duplicate work)

| Already exists | Reuse / extend |
|---|---|
| `MarketingConnection` (`channel='whatsapp'`), `/marketing/connections/{channel}` | store WABA + phone number id + token + graph version; add health + template submit/sync |
| `services/messaging.py`, `services/marketing_dispatch.py` | send path — currently free-form `text` only; add `template` and media |
| `Campaign` + `CampaignRecipient` + `routers/campaigns.py` | broadcast on approved templates (extend, don't duplicate) |
| `Customer`, `CustomerTag`, `services/customer_tags.py`, `routers/customers.py` | add custom fields, dedupe, referral source |
| `Segment` + `routers/segments.py` | broadcast audience filters |
| `MediaAsset` + `services/media_storage.py` | inbound/outbound media |
| `Employee`, `app/permissions.py`, `routers/staff.py` | RBAC + invite flow |
| `EventOutbox`, `AuditEvent` | webhook processing, broadcast queue, audit |

---

## 3. MVP feature list (with requirement IDs)

### 3.1 Auth, roles & teams — `FR-AC-*`
- `FR-AC-1` Shop-scoped RBAC roles: `owner`, `manager`, `cashier`, `agent`, `viewer`, enforced by `require_permission`.
- `FR-AC-2` Staff invitation + accept flow (pending → active) with role assignment.
- `FR-AC-3` My profile (name, avatar, timezone) and password change.
- `FR-AC-4` Forgot-password / reset flow.

### 3.2 WhatsApp channel — `FR-WA-*`
- `FR-WA-1` Store/extend WhatsApp connection per shop (phone number id, WABA id, encrypted token, graph version).
- `FR-WA-2` Webhook ingest: verify token + signature, normalize inbound text/media/replies into `Conversation` / `Message`.
- `FR-WA-3` Send message: text, approved template, media attachment.
- `FR-WA-4` Message status sync (sent / delivered / read / failed) via webhook + outbound status.
- `FR-WA-5` Media upload + proxy download for inbound/outbound attachments.
- `FR-WA-6` Connection health endpoint (token validity, phone status, webhook status).

### 3.3 Shared inbox — `FR-IN-*`
- `FR-IN-1` Conversation list with filters: open / unread / assigned / tag.
- `FR-IN-2` Message thread with pagination, media, reply quote.
- `FR-IN-3` Composer: text, template picker, quick-reply picker.
- `FR-IN-4` Contact sidebar (customer summary + tags + attach to conversation).
- `FR-IN-5` Assign conversation to a staff member; unread tracking.
- `FR-IN-6` New conversation dialog (pick/create customer, open thread).

### 3.4 Contacts CRM — `FR-CT-*`
- `FR-CT-1` Customer CRUD (extend existing `customers`), dedupe by normalized E.164 mobile.
- `FR-CT-2` Tags (reuse `CustomerTag`) + custom fields (per shop).
- `FR-CT-3` CSV import with row/field validation + dedupe report (reuse `import_customers`).
- `FR-CT-4` Search / filter + referral source field.

### 3.5 Templates & quick replies — `FR-TP-*`
- `FR-TP-1` WhatsApp template list (sync from Meta), status normalization, submit for approval.
- `FR-TP-2` Quick-reply CRUD + picker in composer.

### 3.6 Broadcasts (basic) — `FR-BC-*`
- `FR-BC-1` Create broadcast from an approved template + audience (segment/customer filter).
- `FR-BC-2` Send via template (fixes current free-form-text limitation) and track per-recipient status.
- `FR-BC-3` Basic retry for failed recipients.

### 3.7 Notifications — `FR-NT-*`
- `FR-NT-1` In-app notification records + unread count.
- `FR-NT-2` Notifications list page + unread badge in nav.
- `FR-NT-3` Optional browser notification toggle (opt-in).

### 3.8 CRM dashboard — `FR-DB-*`
- `FR-DB-1` KPI tiles: open conversations, unread, replies today, messages today.
- `FR-DB-2` Activity feed of recent conversations/messages.
- `FR-DB-3` Setup checklist (connect WhatsApp → import contacts → send first message).
- `FR-DB-4` WhatsApp health chip.

### 3.9 Settings — `FR-ST-*`
- `FR-ST-1` Profile, security/sessions, password change.
- `FR-ST-2` Fields & tags (custom fields + tag manager).
- `FR-ST-3` Quick replies.
- `FR-ST-4` Team members (invite/list/role).
- `FR-ST-5` WhatsApp connection + health.

---

## 4. Complete feature list (post-MVP / full parity)

### 4.1 Inbox — advanced (`FR-IN-*`)
Auto-assignment rules; AI thread banner + AI draft/auto-reply; interactive message builder + preview; multi-WABA / multi-number; broadcast recipient webhook tracking; optimistic UI + message history cache.

### 4.2 Broadcasts — advanced (`FR-BC-*`)
4-step wizard (template → audience → personalize → schedule/send); variable personalization; scheduling + cron; retry/resume + delivery lease; CSV audience builder; broadcast analytics.

### 4.3 Automations (`FR-AU-*`)
Builder (triggers → steps tree); validation + templates; engine + cron + due-execution scheduler; execution logs; duplicate; trigger metadata.

### 4.4 Flows (`FR-FL-*`)
Visual canvas builder; validation panel + templates; activate + runs history; engine, timeouts, fallback, cron.

### 4.5 AI agents (`FR-AI-*`)
Per-shop AI config; knowledge base + reindex + embeddings; playground + test; auto-reply + draft; usage tracking; human handoff.

### 4.6 Public API & webhooks (`FR-API-*`)
API keys + scopes; `/me`, contacts, conversations, messages, broadcasts, webhooks; signed outbound webhooks + SSRF guard + events + delivery log; rate limiting.

### 4.7 Platform / settings — advanced (`FR-ST-*`)
Settings overview landing + grouped rail; appearance/themes + mode toggle; account ownership transfer + leave; sessions management; inbox defaults/assignment; health + presence; i18n + date locale; media gallery / blob cache.

### 4.8 Analytics (`FR-AN-*`)
Message-volume chart + sparklines; reply queue; campaigns card; team card; failed-messages dialog; pipeline/campaign analytics; team performance.

---

## 5. Data model (MVP additions)

New tables (all `shop_id`-scoped, `TimestampMixin`):
- `conversation` — `id`, `shop_id`, `customer_id`, `wa_contact_phone`, `status` (open/closed), `assigned_to` (employee id), `last_message_at`, `unread_count`, `tags`.
- `message` — `id`, `shop_id`, `conversation_id`, `direction` (in/out), `type` (text/template/media), `body`, `template_name`, `media_id`, `wa_message_id`, `status`, `sent_at`, `meta_json`.
- `message_status_event` — `message_id`, `status`, `occurred_at`, `raw`.
- `wa_template` — `shop_id`, `name`, `language`, `category`, `status`, `components_json`, `synced_at`.
- `quick_reply` — `shop_id`, `title`, `body`, `tags`.
- `custom_field` + `custom_field_value` — per shop / per customer.
- `notification` — `shop_id`, `employee_id`, `type`, `title`, `body`, `read_at`, `link`.

Extend existing:
- `MarketingConnection` — add health fields (`last_health_at`, `health_status`) if missing; keep token masked.
- `Campaign` / `CampaignRecipient` — add `template_name`, `template_language`, per-recipient `wa_message_id`, `error`.
- `Customer` — `referral_source`, normalized `wa_phone`.

All writes go through `AuditEvent`; async delivery through `EventOutbox`.

---

## 6. API surface (MVP)

```
POST   /api/v1/shops/{shop_id}/whatsapp/webhook          # Meta webhook (verify + ingest)
GET    /api/v1/shops/{shop_id}/whatsapp/health
POST   /api/v1/shops/{shop_id}/whatsapp/send             # text | template | media
POST   /api/v1/shops/{shop_id}/whatsapp/media            # upload
GET    /api/v1/shops/{shop_id}/whatsapp/media/{id}       # proxy download

GET    /api/v1/shops/{shop_id}/inbox/conversations        # filters: status/unread/assigned/tag
GET    /api/v1/shops/{shop_id}/inbox/conversations/{id}   # thread (paginated)
POST   /api/v1/shops/{shop_id}/inbox/conversations        # new conversation
PATCH  /api/v1/shops/{shop_id}/inbox/conversations/{id}   # assign / status / unread

GET/POST/PATCH/DELETE /api/v1/shops/{shop_id}/customers/...   # extend: tags, custom fields, import, dedupe
GET/POST/PATCH/DELETE /api/v1/shops/{shop_id}/custom-fields/...
GET/POST/PATCH/DELETE /api/v1/shops/{shop_id}/quick-replies/...

GET/POST /api/v1/shops/{shop_id}/whatsapp/templates        # list/sync/submit
GET/POST/PATCH /api/v1/shops/{shop_id}/campaigns/...        # extend: template send, recipients status, retry

GET/POST /api/v1/shops/{shop_id}/notifications              # list + mark read
GET    /api/v1/shops/{shop_id}/crm/overview                 # KPI tiles + activity feed
GET/POST /api/v1/shops/{shop_id}/staff/invitations         # invite + accept
```

Permissions: read via `viewer`/`agent`; send + assign via `agent`/`manager`; templates,
broadcasts, settings, invites via `manager`/`owner`; all endpoints guarded by
`ensure_shop_access`.

---

## 7. Definition of Done (every requirement)

- Backend endpoint(s) + SQLAlchemy model(s) + Alembic migration.
- Permission check + `ensure_shop_access` tenant guard + audit event where mutating.
- Zod schema/type in `libs/shared/schemas` + API client in `libs/shared/api`.
- UI wired with TanStack Query (loading/empty/error states).
- pytest tests (happy path + cross-tenant denial + validation errors).
- No secrets returned unmasked; no wacrm naming/artifacts; MIT notice preserved if any logic is adapted.

---

## 8. Open decisions

1. WhatsApp config: extend `MarketingConnection` (recommended) vs. dedicated `wa_connection` table.
2. Customer identity: platform-wide vs per-shop (see `planning-04-crm.md` §9) — affects inbox customer resolution.
3. Conversation retention + PII policy for message bodies.
4. Which roles may send broadcasts / export customers.
5. Browser notifications: per-employee opt-in storage location.

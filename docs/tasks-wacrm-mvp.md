# Task List — WhatsApp CRM MVP (wacrm parity)

> Status: Planning / pre-implementation
> Companion: `requirements-wacrm-mvp.md` (requirement IDs `FR-*`)
> Legend: `[ ]` todo · `[~]` in progress · `[x]` done · **P0** must-ship · **P1** later · **(TBD)** blocked on decision
> Working conventions: Python/FastAPI (`apps/api`), React/Vite (`apps/pos`, `apps/seller`), PostgreSQL, Alembic, pytest, TanStack Query + Zustand + Zod.
> Rule: **rewrite features in ShopKid style — do not port wacrm files, names, or Supabase/Next.js code.** Every change is reviewed before merge.

## How to use
- Work phase-by-phase; **Phase A gates everything** (data model + shared foundation).
- Each task lists the requirement(s) it satisfies and the likely files.
- Keep PRs small (one task or coherent group) so each change is reviewable on its own.
- Definition of Done (DoD) at the bottom applies to every task.

---

## Dependency overview

```mermaid
flowchart LR
  A[Phase A: Data model & foundation] --> B[Phase B: WhatsApp transport]
  B --> C[Phase C: Shared inbox]
  A --> D[Phase D: Contacts CRM]
  B --> E[Phase E: Templates]
  E --> F[Phase F: Broadcasts]
  A --> G[Phase G: Notifications]
  C --> H[Phase H: Dashboard]
  D --> H
  B --> I[Phase I: Settings + RBAC]
  G --> I
  F --> J[Phase J: Hardening & tests]
  H --> J
  I --> J
```

---

## Phase A — Data model & foundation  *(prerequisite)*

Files: `apps/api/app/models.py`, `apps/api/alembic/versions/*`, `apps/api/app/schemas.py`, `apps/api/app/permissions.py`.

### A1. New tables  *(FR-IN-*, FR-WA-*, FR-AC-*, FR-NT-*)*
- [ ] Alembic migration: `conversation`, `message`, `message_status_event`, `wa_template`, `quick_reply`, `custom_field`, `custom_field_value`, `notification` (all `shop_id`-scoped, `TimestampMixin`).
- [ ] SQLAlchemy models + relationships; add to `schema_sync.py` if used.
- [ ] Extend `Customer` (`referral_source`, normalized `wa_phone`); extend `Campaign`/`CampaignRecipient` (`template_name`, `template_language`, `wa_message_id`, `error`).
- [ ] Extend `MarketingConnection` health fields if missing; ensure token stays masked in schemas.

### A2. Permissions & scoping  *(FR-AC-1)*
- [ ] Confirm role→permission map covers inbox (send/assign), templates, broadcasts, customers, notifications.
- [ ] Add `ensure_shop_access` guard to any new routers.

---

## Phase B — WhatsApp transport  *(FR-WA-*)*

Files: `apps/api/app/routers/whatsapp.py` (new), `apps/api/app/services/whatsapp.py` (new), reuse `services/messaging.py`, `services/marketing_dispatch.py`, `EventOutbox`.

- [ ] `FR-WA-1` GET/PUT WhatsApp connection (extend `MarketingConnection`, `channel='whatsapp'`).
- [ ] `FR-WA-2` Webhook endpoint: verify token + signature; normalize inbound text/media/replies into `Conversation`/`Message`; idempotent on `wa_message_id`.
- [ ] `FR-WA-3` Send message service: `text`, `template`, `media` (fixes current free-form-only limitation).
- [ ] `FR-WA-4` Status sync: handle delivery/read/failed webhooks → `message_status_event` + update `message.status`.
- [ ] `FR-WA-5` Media upload + proxy download (reuse `MediaAsset`, `services/media_storage.py`).
- [ ] `FR-WA-6` Health endpoint (token validity, phone status, webhook status) + `last_health_at`.

---

## Phase C — Shared inbox  *(FR-IN-*)*

Files: `apps/api/app/routers/inbox.py` (new), `apps/api/app/services/inbox.py` (new); UI `apps/pos/src/app/views/InboxView.tsx` (new) + shared client/hooks.

- [ ] `FR-IN-1` Conversations list endpoint with filters (`status`, `unread`, `assigned`, `tag`).
- [ ] `FR-IN-2` Thread endpoint with pagination; include media + reply quote metadata.
- [ ] `FR-IN-3` Composer send (wires `whatsapp/send`) + template picker + quick-reply picker.
- [ ] `FR-IN-4` Contact sidebar: customer summary, tags, attach/create customer.
- [ ] `FR-IN-5` Assign to employee + unread count maintenance.
- [ ] `FR-IN-6` New conversation dialog (pick/create customer → open thread).
- [ ] UI: list + thread + composer with loading/empty/error states; unread badge in POS nav.

---

## Phase D — Contacts CRM  *(FR-CT-*)*

Files: `apps/api/app/routers/customers.py`, `services/customer_tags.py`, `services/import_customers.py`; UI `apps/pos/src/app/views/CrmView.tsx`, customer detail.

- [ ] `FR-CT-1` Dedupe by normalized E.164 mobile on create/import; CRUD polish.
- [ ] `FR-CT-2` Custom fields API + tag manager (reuse `CustomerTag`).
- [ ] `FR-CT-3` Import: validate rows/fields, emit dedupe/summary report (reuse `import_customers`).
- [ ] `FR-CT-4` Search/filter + `referral_source` capture.
- [ ] UI: tags + custom fields + import modal in CRM view.

---

## Phase E — Templates & quick replies  *(FR-TP-*)*

- [ ] `FR-TP-1` WhatsApp template list/sync (`GET` from Meta), status normalization, submit for approval.
- [ ] `FR-TP-2` Quick-reply CRUD endpoints + picker in composer.
- [ ] UI: template manager + quick-reply manager in settings.

---

## Phase F — Broadcasts (basic)  *(FR-BC-*)*

Files: `routers/campaigns.py`, `services/marketing_dispatch.py`, `Campaign`/`CampaignRecipient`; UI `apps/pos/src/app/views/MarketingView.tsx`.

- [ ] `FR-BC-1` Create broadcast from approved template + audience (segment/customer filter).
- [ ] `FR-BC-2` Template-based send + per-recipient status (`wa_message_id`, `error`).
- [ ] `FR-BC-3` Basic retry for failed recipients (via `EventOutbox`).
- [ ] UI: template → audience → send, with recipient status list.

---

## Phase G — Notifications  *(FR-NT-*)*

- [ ] `FR-NT-1` Notification create/list/mark-read + unread count endpoint.
- [ ] `FR-NT-2` Notifications page + nav unread badge.
- [ ] `FR-NT-3` Optional browser notification toggle (per-employee preference).

---

## Phase H — CRM dashboard  *(FR-DB-*)*

- [ ] `FR-DB-1` Overview aggregate endpoint (open conversations, unread, replies today, messages today).
- [ ] `FR-DB-2` Activity feed query (recent conversations/messages).
- [ ] `FR-DB-3` Setup checklist (connect WhatsApp → import contacts → send first message).
- [ ] `FR-DB-4` WhatsApp health chip (from `whatsapp/health`).
- [ ] UI: KPI tiles + activity feed + checklist + health chip.

---

## Phase I — Settings & RBAC  *(FR-ST-*, FR-AC-*)*

- [ ] `FR-ST-1` Profile, security/sessions, password change.
- [ ] `FR-ST-2` Fields & tags settings panel.
- [ ] `FR-ST-3` Quick replies settings panel.
- [ ] `FR-ST-4` Team members: invite + role + list.
- [ ] `FR-ST-5` WhatsApp connection + health settings panel.
- [ ] `FR-AC-2` Invitation accept flow (pending → active).
- [ ] `FR-AC-4` Forgot-password / reset flow.
- [ ] UI: grouped settings rail in POS/seller matching existing style.

---

## Phase J — Hardening & tests  *(all)*

- [ ] Rate limiting on send/webhook; health endpoint.
- [ ] Tests: webhook signature + idempotency, inbound ingestion, send path (text/template/media), status sync, conversation tenant isolation, customer dedupe/import, broadcast audience + recipient status, notification unread count.
- [ ] Cross-tenant denial tests for every new resource (mirror `tests/test_phase_a.py`).
- [ ] Audit events on mutating endpoints; outbox retry/DLQ covered.

---

## Definition of Done (every task)

- [ ] Backend endpoint + model + Alembic migration (if data changes).
- [ ] Permission check + `ensure_shop_access` tenant guard + audit event where mutating.
- [ ] Zod schema/type in `libs/shared/schemas` + client call in `libs/shared/api`.
- [ ] UI wired with TanStack Query (loading / empty / error).
- [ ] pytest coverage (happy path + validation + cross-tenant denial).
- [ ] Secrets masked; no wacrm naming/artifacts; MIT notice kept if logic is adapted.
- [ ] Small, reviewable PR — one task or coherent group per change.

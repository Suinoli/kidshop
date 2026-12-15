# Marketing Hub

The POS **Marketing** page now has four horizontal tabs:

1. **SMS & WhatsApp** — connect a WhatsApp (Meta Cloud API) and/or Twilio SMS account, then create promotional campaigns and schedule them.
2. **Google Marketing** — track post-sale Google review status and send review requests without re-messaging customers who already reviewed.
3. **Rebuy Radar** — predicts repeat purchases (e.g. a birthday dress bought on 25 Dec is predicted again the next 25 Dec) and sends/schedules two reminders.
4. **Segments** — the existing saved-audience manager used for campaign targeting.

> **Naming the "Predict" tab:** **Rebuy Radar** was chosen because it describes *who will buy again and when* without sounding technical. Alternatives: "Repeat Radar", "Buy-Again Predictor", "Next Purchase".

---

## 1. SMS & WhatsApp

### Connect WhatsApp (Meta Cloud API)
1. Create an app at <https://developers.facebook.com> → add the **WhatsApp** product.
2. In **WhatsApp → API Setup**, copy the **Phone number ID** and generate a permanent **Access token** (System User token with `whatsapp_business_messaging`).
3. POS → Marketing → **SMS & WhatsApp** → WhatsApp card:
   - Phone number ID
   - Access token
   - (optional) WhatsApp Business Account ID / Graph API version
   - Save → **Connect**.
4. Use **Send test** to send a real message and confirm the credentials.

Messages are sent with:
```
POST https://graph.facebook.com/<version>/<phone_number_id>/messages
Authorization: Bearer <access_token>
{"messaging_product":"whatsapp","to":"91XXXXXXXXXX","type":"text","text":{"body":"..."}}
```

### Connect SMS (Twilio)
1. In the Twilio Console copy **Account SID** and **Auth token**, and pick an SMS-capable **From number**.
2. POS → Marketing → **SMS & WhatsApp** → SMS card → enter the three fields → **Connect**.
3. Send a test message.

Messages are sent with `POST https://api.twilio.com/2010-04-01/Accounts/<sid>/Messages.json`.

### Campaigns & scheduling
- Create a campaign with a segment (or manual audience), channel (`whatsapp`/`sms`), message, and optional **Schedule** date/time.
- Campaigns with a future schedule are stored as `scheduled` and dispatched automatically by the API scheduler (polls every 30 seconds).
- **Dispatch** sends immediately; delivery details (sent/failed + provider message id) appear under **Recipients**.
- If no provider is connected for that channel, delivery is **simulated** so demo workflows still work.
- Manual trigger: `POST /api/v1/marketing/run-due?shop_id=s1`.

---

## 2. Google Marketing

- Every completed POS sale that has a customer attached automatically gets `google_review_status = pending`.
- In **Orders** (POS), a new **Google review** column lets staff mark a sale **Done** (or undo).
- In **Marketing → Google Marketing**:
  - Configure the **Google review link**, default channel (WhatsApp/SMS), and message template.
  - **Send review requests to N pending** sends to all `pending` sales and marks them `requested`.
  - Mark individual rows **Done**, **Pending**, or **Skipped**.
  - Customers who already have a **Done** review are **skipped automatically** for any other sale (that sale is marked `skipped` with a note).
- Template placeholders: `{customer_name}`, `{review_link}`, `{sale_reference}`.
- Statuses: `pending → requested → done` (or `skipped`).

---

## 3. Rebuy Radar (repeat-purchase predictions)

- Built from completed POS sales (products and custom/service line items) grouped by customer + product.
- For each customer/product:
  - `predicted_date = last_purchase_date + repeat cycle` (default **365 days**; rolls forward to the next cycle if it is in the past).
  - `first_due_date = predicted_date − first lead days` (default **25 days** → first week of the month).
  - `second_due_date = predicted_date − second lead days` (default **14 days** → second week).
  - Example: a dress bought on **25 Dec** → predicted **25 Dec** next year; 1st reminder ~**30 Nov/1 Dec**, 2nd reminder ~**11 Dec**.
- Settings (per shop): repeat cycle days, 1st/2nd lead days, default channel, message template.
- Actions per row:
  - **Send 1st / Schedule 1st** — sends immediately if the window is already due, otherwise schedules for 09:00 on the due date.
  - **Send 2nd / Schedule 2nd** — same for the second reminder.
  - **Schedule both** — queues both stages to their due windows.
  - **Run due now** — dispatches any scheduled campaigns/reminders immediately (the API also runs every 30s).
- Message template placeholders: `{customer_name}`, `{product_name}`, `{predicted_date}`, `{days_until}`.
- Reminder state is persisted in `rebuy_reminders` (unique per shop/customer/product/predicted date/stage) so the same reminder is not sent twice.

---

## Data & API reference

| Feature | Endpoints |
|---|---|
| Connections | `GET /marketing/connections?shop_id=`, `PUT /marketing/connections/{channel}`, `DELETE /marketing/connections/{channel}`, `POST /marketing/connections/{channel}/test` |
| Settings | `GET /marketing/settings?shop_id=`, `PUT /marketing/settings` |
| Scheduler | `POST /marketing/run-due?shop_id=` |
| Google reviews | `GET /google-reviews?shop_id=&status=&q=`, `PATCH /google-reviews/{sale_id}`, `POST /google-reviews/send` |
| Rebuy Radar | `GET /rebuy/predictions?shop_id=&window_days=&q=`, `POST /rebuy/reminders`, `POST /rebuy/run-due` |

New tables: `marketing_connections`, `marketing_settings`, `rebuy_reminders`; new columns on `pos_sales` (Google review fields) and `campaign_recipients.provider_message_id` (migration `s9a0b1c2d3e4`).

### Notes
- Connection secrets (Meta access token, Twilio auth token) are stored in the `marketing_connections.config` JSON column and **masked** in API responses. For stricter production security, encrypt this column at rest or store secrets in a secret manager.
- The background scheduler runs in the API process; keep the API at **1 replica** (default) to avoid duplicate sends (dispatched rows are marked sent/scheduled so retries are safe).
- Disable the in-process scheduler with `SCHEDULER_ENABLED=false` if you prefer an external cron calling `POST /marketing/run-due`.


> Use a dedicated business number for production. A number already active on the normal WhatsApp app must be migrated/removed from the app first. For initial testing, use Meta’s **test number**.

## 1. Create the Meta app and connect WhatsApp

1. Go to **[developers.facebook.com/apps](https://developers.facebook.com/apps)** → **Create App**.
2. Choose use case **Connect with customers through WhatsApp**.
3. Select/create your **Meta Business Portfolio**.
4. After the app is created, click **Start using the API** → this opens **WhatsApp → API Setup**.
5. In API Setup, select/create a **WhatsApp Business Account / Messaging account**.

## 2. Where to find the 4 values

| Value | Where to find it | ShopKid field |
|---|---|---|
| **Phone number ID** | API Setup → **From** dropdown → select your number. The numeric ID shown is the Phone number ID. Not the phone number itself. | `Phone number ID` |
| **Access token** | API Setup gives a **temporary token** valid ~24 hours. For production, generate a **permanent System User token** (steps below). | `Access token` |
| **WhatsApp Business Account ID / WABA ID** | API Setup panel, or Business Settings → **Accounts → WhatsApp Business Accounts** | `WhatsApp Business Account ID (optional)` |
| **Display phone number** | The actual `+91…` number shown next to the Phone number ID in API Setup | `Display phone number (optional)` |

Also optional in ShopKid: **Graph API version** — enter the current version shown in Meta docs/API Setup, e.g. `v23.0`.

### Add your business phone number

In API Setup → **From** → **Add phone number**:

1. Enter the business number and display name.
2. Verify via SMS or voice call.
3. Wait for display-name approval if required.
4. Copy the resulting **Phone number ID**.

If using the **test number**, add your own WhatsApp number under **To → Manage phone number list** — test numbers only message allowed recipients.

## 3. Create a permanent access token

Do **not** use the temporary API Setup token for production.

1. Open **[business.facebook.com/latest/settings](https://business.facebook.com/latest/settings)** → **System users**.
2. Click **Add** → create a system user, e.g. `ShopKid WhatsApp`.
3. Select the system user → **Assign Assets**:
   - Assign your **Meta app** → Full control / Manage app.
   - Assign your **WhatsApp Business Account** → Full control / Manage WhatsApp Business accounts.
4. Click **Generate token** → choose your app.
5. Enable permissions:
   - `business_management`
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
6. Copy the token immediately. Store it securely; never commit it or share it.

## 4. Connect it in ShopKid

1. Open **POS → Marketing → SMS & WhatsApp**.
2. Under **WhatsApp · Meta Cloud API**, paste:
   - Phone number ID
   - Access token
   - WhatsApp Business Account ID
   - Display phone number
   - Graph API version, e.g. `v23.0`
3. Click **Save**.
4. In the test box, enter your own WhatsApp number and click **Test connection**.

**Important for the test:** First message the business number from your phone — or send Meta’s `hello_world` test template from API Setup and reply to it. That opens the 24-hour customer-service window. ShopKid currently sends WhatsApp as free-form `text`; Meta only allows that inside an open 24-hour window.

## 5. Recharge / add billing

Meta does not work like a normal prepaid mobile recharge. Billing is attached to the **WhatsApp Business Account / Messaging account**.

1. Open Meta **Billing Hub**:
   **[business.facebook.com/latest/billing_hub](https://business.facebook.com/latest/billing_hub)**
   or Business Settings → **Billing & payments**.
2. Select your WhatsApp Business Account / Messaging account.
3. Add a payment method — credit/debit card or credit line as offered for your account.
4. If your account shows **Prepaid balance / Add funds**, top up there; otherwise configure **auto-pay** and ensure the spend limit is sufficient.
5. For India, ensure the account currency is **INR** where applicable — currency is chosen when creating the Messaging account and is difficult to change later.
6. Complete **Business Verification** and **Display Name approval** in Meta Business Suite; this is needed to scale beyond test limits and avoid delivery restrictions.

Meta charges **per delivered business-to-user message**, priced by category and recipient country:

- **Marketing** — promotional templates
- **Utility** — order/account updates
- **Authentication** — OTP/login templates
- **Service** — replies inside the customer-service window

User replies are not charged. Current rates: **[WhatsApp Platform Pricing](https://developers.facebook.com/docs/whatsapp/pricing)**.

## 6. Start sending business messages

In ShopKid:

1. **Marketing → Campaigns / Promotions** — create a campaign, select WhatsApp and the audience.
2. **Rebuy Radar** — send repeat-purchase reminders.
3. **Google Reviews** — send review requests.

But note the current ShopKid limitation: WhatsApp dispatch sends free-form text, not a Meta template. That means:

- ✅ Works when the customer messaged your business within the last 24 hours.
- ✅ Works for test sends after the recipient replies.
- ❌ Cold/business-initiated marketing messages will be rejected by Meta with a re-engagement/template error.

For real promotional campaigns, you must:

1. Create and get a **Marketing template approved** in WhatsApp Manager → **Message templates**.
2. Have valid customer **opt-in** consent.
3. Update ShopKid’s WhatsApp sender to send `type: "template"` with the approved template name and language.

## Quick troubleshooting

- **401 / invalid token** → token expired or missing permissions; regenerate the System User token.
- **Recipient not allowed** → using test number without adding recipient to the allowed list.
- **Re-engagement / 24-hour error** → recipient has not messaged you in 24 hours; use an approved template.
- **Payment failure / messages stopped** → check Billing Hub balance, card, spend limit, and verification status.
- **Phone number not visible** → complete phone verification/display-name approval in WhatsApp Manager.

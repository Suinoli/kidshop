# Planning — Cross‑Store Availability & Cross‑Sell

> Status: Planning / prototype implemented in `pos.html` (🔄 Cross‑store)
> Related: `planning-02-pos.md` §5.10, `architecture.md` (inventory + ledger)
>
> **APPROVED DECISIONS**
> - **Assisted order:** the **booking shop** is responsible for pickup & delivery.
> - **Owning shop pays** the agent commission.
> - **Owning shop is the seller of record**; the referring shop is an **agent**.
> - Implemented in the new Nx React app (`apps/pos`, `libs/shared/api`).

---

## 1. Purpose

Let a shop check whether a product the customer wants is **available at another shop on the platform**, then **sell it on behalf of that shop** and earn a **commission** — without owning the stock or shipping it themselves.

This turns every shop into a sales agent for the whole marketplace and reduces lost sales ("we don't have it, try elsewhere").

---

## 2. Core flows

### A. Availability lookup (read)
1. Cashier opens **Cross‑store** in POS.
2. Types a product name / category (later: scans a barcode).
3. System searches the **platform catalog across all other shops** (never the current shop).
4. Results show: product, owning shop, area, **distance**, price, **live availability**.

### B. Cross‑sell (referral sale)
1. Cashier taps **Cross‑sell** on an in‑stock result.
2. System records a **referral** with: referring shop, owning shop, product, price, commission %.
3. Payment/interaction options (decide per business model):
   - **Assisted order** — the owning shop fulfils (delivery/pickup); customer pays platform; commission split at settlement.
   - **Reserve & collect** — customer collects at the owning shop; referral fee still applies.
   - **Transfer request** — owning shop confirms availability before the sale is finalised.
4. On completion, the **platform ledger** pays:
   - Owning shop → product revenue,
   - Referring shop → commission,
   - Platform → its fee (if any).
5. Referring shop's counter shows cross‑sell orders + commission earned.

### C. Customer hand‑off
- Give the customer the owning shop's location/distance and a pickup/delivery option.
- Never imply the referring shop holds the item.

---

## 3. Availability rules

- Search **only other shops**; the current shop already has its own catalogue.
- Availability = `on_hand − reserved − committed` at the owning shop (same formula as everywhere).
- Mark **out of stock** clearly and disable cross‑sell.
- If distance matters, sort by distance/price; show both.
- Never show one shop's private cost/margin — only public price + stock state.

---

## 4. Commission model

- Configurable **rate** (prototype 8%): flat, category‑based, or per‑shop agreements. Never hardcode.
- Who pays? Options:
  - **Owning shop pays** the referring shop's commission out of the sale.
  - **Platform pays** as an acquisition cost.
  - **Split** between owning shop and platform.
- Recommendation: owning shop pays; platform supervises and records it in the ledger.
- Commission is recognised **only after** the sale completes and the return window closes (to cover refunds).

---

## 5. Financial ledger impact

A cross‑sell produces a single customer payment but **multiple ledger splits**:

```
Customer payment (escrow)
  ├─ owning shop payable (product price − owning-shop fees)
  ├─ referring shop payable (commission)
  ├─ platform revenue (platform fee)
  └─ tax payable
```

- Append‑only double‑entry; each split references the referral/order id.
- Refund reverses all splits proportionally.
- Settlement batches include referral commissions as separate line items.
- Disputes: if the owning shop cancels, the referral commission is reversed.

**Credit/invoice:** the invoice is issued by the **owning shop** (the seller of record). The referring shop is an agent earning a referral fee — model this explicitly to stay tax‑compliant (GST on commission may differ from GST on goods).

---

## 6. Data model

`catalog_resolution` (optional): map a searched item/variant to the correct cross‑shop product.
`cross_sell_referral`: `id`, `referring_shop_id`, `owning_shop_id`, `product_id`, `variant_id`, `price`, `commission_rate`, `commission_amount`, `status` (`search`→`referred`→`confirmed`→`completed`/`cancelled`), `customer_id`, `order_id`, `created_by`, timestamps.
Ledger: `platform_ledger_entries` rows for owning shop payable, referring shop commission, platform fee.

---

## 7. API surface

```
GET  /api/v1/platform/availability?q&excludeShop=:id&lat&lng
POST /api/v1/cross-sell/referrals        # {owningShop, product, variant, customer?}
POST /api/v1/cross-sell/referrals/:id/confirm
GET  /api/v1/shops/:id/cross-sell/summary # orders + commission earned
GET  /api/v1/shops/:id/cross-sell/referrals
```

Availability endpoint is rate‑limited and returns only public fields.

---

## 8. Permissions

- **Cashier:** search + create referral (if enabled), cannot change commission.
- **Owner:** enable/disable cross‑sell, view commission earnings, set which categories participate.
- **Owning shop:** may need to confirm/accept (configurable).
- **Admin:** configure commission rules, monitor abuse (self‑referral, fake referrals), reconcile.

---

## 9. Anti‑abuse & correctness
- Prevent a shop referring to itself.
- Prevent referral spam: one referral per customer/basket intent, idempotency keys.
- Verify stock at referral **and** at confirmation (stock may sell out).
- Commission only on completed, non‑refunded sales.
- Audit every referral; flag unusually high referral rates.

---

## 10. Prototype status

Implemented in `pos.html`:
- `openCrossStore()` — modal with marketplace search.
- `renderCrossStore()` — results from other shops with shop, distance, price, mock availability (`mockStock`).
- `referCrossSell(pid)` — records a demo referral, increments `crossSellOrders`, adds commission (`CROSS_SELL_RATE = 8%`), shows a toast, updates the running stat.
- Demo helpers exported from `assets/js/data.js`: `CROSS_SELL_RATE`, `mockStock`.

**Simulated:** stock, commission payout, referral persistence (session only). No real order/ledger yet.

---

## 11. Open decisions
1. Commission rate and who pays it (owning shop vs platform vs split).
2. Assisted order vs reserve‑and‑collect vs transfer‑request confirmation.
3. Does the owning shop have to accept every referral?
4. Invoice/tax treatment of referral commission (agent vs reseller).
5. Which shops/categories opt in to cross‑sell.
6. Whether online customers (not just POS) can see cross‑shop alternatives.

---

## 12. Risks
- **Oversell** at the owning shop after referral → re‑validate at confirmation, hold a reservation.
- **Tax/accounting complexity** of agent commissions → define invoice model early.
- **Referral abuse** → audit + rate limits + completion‑gated payouts.
- **Customer confusion** about who fulfils → clear "sold by X shop" messaging.

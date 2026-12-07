# Planning — App 1: Online E‑commerce Storefront (Customer)

> Status: Planning / pre‑MVP
> Reference prototype: `index.html`, `products.html`, `product.html`, `shop.html`, `shops.html`, `cart.html`, `account.html`
> Source of truth for scope: `requirement.md` (§4–§8, §16, §18, §19)

---

## 1. Purpose

A single premium kids‑fashion destination where customers discover products from **multiple independent shops**, browse shop profiles, and check out in **one cart** that is split into **per‑shop fulfilment groups**.

Core principle: the storefront is **not** a single‑retailer store. Every product and every order line belongs to a specific shop, and every shop controls its own price, stock, and services.

---

## 2. Success metrics (north star)

| Metric | Target (first 90 days post‑launch) |
|---|---|
| Product detail → add to cart rate | ≥ 8% |
| Cart → order conversion | ≥ 45% |
| Checkout completion (started → paid) | ≥ 70% |
| Mobile LCP (p75) | < 2.5 s |
| Multi‑shop order rate | tracked baseline (not optimised initially) |
| Return rate | tracked, per shop |

---

## 3. Personas

- **Customer (guest or logged in)** — parent/guardian shopping for kids, often occasion‑driven (birthday, festive).
- **Returning customer** — has addresses, orders, wishlist, follows shops.
- **Nearby customer** — wants pickup / local delivery / easy returns from a shop within a few km.

---

## 4. Scope

### In scope (MVP)
- Homepage with banner, categories, nearby shops, featured/trending products.
- Product listing with working filters & sort.
- Product detail page (PDP) incl. seller block and reviews.
- Dedicated shop profile page (`/shops/:slug`).
- Shop directory + location/distance discovery.
- Multi‑shop cart with per‑shop fulfilment groups.
- 5‑step checkout (details → fulfilment → shop selection → payment summary → confirmation).
- Customer account: profile, addresses, orders, tracking, returns, wishlist, favourite shops, reviews, notifications, support.
- Platform vs Google review separation.
- Location: browse without permission; opt‑in geolocation; postcode/PIN entry.

### Out of scope (MVP, planned later)
- Real payment gateway (Phase 4; Razorpay/Stripe).
- Live Google Business Profile integration (authorised API only; sample data first).
- Delivery partner integration + live tracking (shipment status only, manual/AWB).
- Personalised ML recommendations (rule‑based "recently viewed / similar" first).
- Compare products, gift registry, loyalty programme.

---

## 5. Information architecture & routes

| Route | Prototype file | Purpose |
|---|---|---|
| `/` | `index.html` | Home |
| `/products` | `products.html` | Listing; query: `cat`, `q`, `id` (shop), `size`, `price`, `sort`, `page` |
| `/product/:id` | `product.html?id=` | PDP |
| `/shops` | `shops.html` | Shop directory + distance filter |
| `/shops/:slug` | `shop.html?id=` | Shop profile (tabs: Products / About / Reviews / Location) |
| `/cart` | `cart.html` | Multi‑shop cart + checkout |
| `/account` | `account.html` | Customer dashboard (tabs) |

Production URL scheme should move to path params (`/shops/little-bloom-boutique`, `/product/birthday-frock-2-3y`) for SEO and shareability. The prototype uses query params; keep redirects for backwards compatibility during migration.

---

## 6. Screen‑by‑screen requirements

### 6.1 Home (`index.html`)
- Header: logo, **global search**, location selector (pill), categories, login/account, wishlist, cart badge.
- Hero banner (seasonal collections: birthday, festive, new arrivals).
- Shop‑by‑category grid (Girls, Boys, Baby, Party, Ethnic, Casual, Festive, Accessories).
- **Discover shops near you** cards: image, name, distance, rating (Google vs platform labelled), locality, specialities, pickup badge.
- Featured products (mixed shops — show shop name on card).
- Trending collections carousels.
- Footer: about, contact, support, return policy, delivery info, **seller registration**, T&C, privacy.

**Acceptance:** every card links correctly; location pill changes distances; cart badge reflects `shopkid_cart` count.

### 6.2 Product listing (`products.html`)
Card must show: image, name, selling price, strike‑through original + discount %, available sizes, brand, **shop name**, locality/distance, wishlist toggle.

Filters (all functional): category, age group, size, gender, price range, colour, brand, occasion, shop, distance, availability, delivery availability, pickup availability.

Sort: recommended, price ↑, price ↓, new arrivals, best selling.

**Tech notes**
- Filters must be **URL‑encoded and shareable**; server‑side paginated (24/page) with skeleton loading.
- Facet counts come from search engine (Meilisearch/OpenSearch) to avoid N queries.
- When distance filter is active, "near me" requires an explicit location (permission or PIN) — never silently blocked.

### 6.3 Product detail (`product.html`)
- Gallery (multi‑image, zoom), name, price/discount, sizes (disable OOS), colours, age recommendation, description, fabric/care, stock state.
- **Seller block**: shop name/logo, platform rating (separate), locality, distance, "View shop".
- Delivery vs pickup options with estimates per shop.
- Return/exchange eligibility (only if shop enabled it).
- Reviews: platform reviews (verified purchase badge) — **not merged** with Google.
- Related products (same category, may be other shops; label shop).

### 6.4 Shop profile (`shop.html`)
- Header: name, logo, cover, description, address, map, hours, open/closed, Google rating + count, **platform rating separately**, distance.
- Specialities chips (owner‑configured).
- Services badges (home delivery, pickup, local delivery, returns) — derived from shop config.
- Tabs: Products (filters/sort scoped to shop), About, Reviews (Google vs platform tabs), Location (map + Get Directions).
- Disclaimer where Google data is sample.

### 6.5 Shop directory (`shops.html`)
- List/map toggle, distance filter, badges for pickup/local delivery/returns.
- Sort by distance, rating, popularity.
- "Open now" indicator (from hours + timezone; treat as best‑effort).

### 6.6 Cart & checkout (`cart.html`)
Cart line: image, name, size/colour, qty, unit price, **shop name**, availability, remove/edit.

**Multi‑shop grouping (critical):** group lines by `shopId` into **fulfilment groups**. Each group independently selects:
- Fulfilment: home delivery / store pickup / local delivery (if shop supports).
- Delivery fee (per shop, configurable).
- ETA / pickup window.
- Return eligibility.

Checkout steps:
1. Customer details (name, mobile, email, address) — validate mobile (E.164) + PIN.
2. Fulfilment method **per shop group**.
3. Shop selection/summary per group (name, distance, availability, options, ETA).
4. Payment summary (subtotal per group, discounts, delivery, taxes, charges, grand total) — transparent breakdown.
5. Confirmation: order ref, per‑shop breakdown, fulfilment method, payment status, next steps.

**Rules**
- Never assume one package or one delivery fee across shops.
- Re‑validate stock at "Place order"; if an item went OOS, show a resolvable conflict UI (remove / choose alternative), do not silently drop.
- Guest checkout allowed; account created/attached on order.

### 6.7 Account (`account.html`)
Tabs: Profile, Addresses, Orders (clearly shows **which shop fulfilled each line**), Tracking, Returns/Exchanges, Wishlist, Favourite shops, Reviews, Notifications, Support.

---

## 7. Location & distance
- Browse without location; only "near me" features prompt.
- Geolocation (browser) OR PIN/postcode input; store preferred location in profile + localStorage.
- Always distinguish **straight‑line distance** vs **road distance/travel time**. In MVP show straight‑line with a "approx." label unless a routing provider is integrated; never present straight‑line as driving distance.
- Distance used for: shop discovery, pickup eligibility messaging, return location discovery.

---

## 8. Reviews
- **Platform reviews**: product rating + text, shop experience rating, verified‑purchase preference, moderation queue (admin).
- **Google reviews**: only via authorised integration; sample data clearly labelled in prototype. Ratings stay separate in UI and data model.
- Open decision: whether a combined "overall" score is ever shown (default: no).

---

## 9. Data the storefront needs (conceptual)

`Shop` (public fields only), `ShopService` (delivery/pickup/returns config), `Product`, `ProductVariant` (size/colour/SKU), `InventoryAvailability` (read‑only available qty), `Category`, `Brand`, `Review` (platform), `GoogleReviewSummary`, `Customer`, `Address`, `Cart`, `CartItem`, `Order`, `SellerOrderGroup`, `OrderItem`, `Payment`, `Shipment`, `ReturnRequest`, `Wishlist`, `FavouriteShop`, `Notification`.

> Price and stock shown must be **shop‑owned** and read from the commerce API — never cached into the storefront DB as authoritative.

---

## 10. API surface (storefront BFF)

```
GET  /api/v1/home
GET  /api/v1/products?filters...&sort&page
GET  /api/v1/products/:id
GET  /api/v1/shops?lat&lng&radius&services
GET  /api/v1/shops/:slug
GET  /api/v1/shops/:slug/products
GET  /api/v1/search/suggest?q
POST /api/v1/cart/items
PATCH/DELETE /api/v1/cart/items/:id
POST /api/v1/checkout/quote        # per-shop groups, fees, taxes, ETA
POST /api/v1/checkout/place        # idempotency-key required
GET  /api/v1/orders
GET  /api/v1/orders/:id
POST /api/v1/returns
GET/POST /api/v1/reviews
GET  /api/v1/notifications
```

Checkout requires `Idempotency-Key`; `POST /checkout/quote` recalculates pricing server‑side and is the only source of truth for totals.

---

## 11. Non‑functional requirements
- **Performance:** LCP < 2.5 s mobile, images via CDN + responsive `srcset`, SSR/ISR for SEO pages.
- **SEO:** server‑rendered listing/PDP/shop pages, structured data (`Product`, `Offer`, `AggregateRating` for platform reviews only), canonical URLs.
- **Accessibility:** WCAG 2.1 AA, keyboard‑navigable filters, AA contrast, alt text on product images.
- **Resilience:** if inventory service is degraded, show "availability unknown" rather than stale "in stock".
- **Privacy:** DPDP‑compliant consent for location and marketing; no Google data scraping.

---

## 12. Phased delivery

| Milestone | Deliverable |
|---|---|
| M0 | Finalise IA, design system tokens, URL scheme |
| M1 | Home + listing + PDP on mock API (feature‑flagged) |
| M2 | Shop profile + directory + location service |
| M3 | Multi‑shop cart + checkout quote + order placement (sandbox payments) |
| M4 | Account: orders/tracking/returns/wishlist |
| M5 | Reviews + notifications + SEO/a11y hardening |

---

## 13. Open decisions (need business approval)
1. Combined rating display (Google + platform) — default **separate**.
2. Per‑shop delivery fee model & free‑delivery thresholds.
3. Which shops support local delivery vs national shipping.
4. Return window and who pays return shipping (shop‑configurable).
5. Guest checkout vs forced account.
6. Who bears tax (platform vs shop) and invoice issuer per order group.
7. Handling of multi‑shop payment/refund when only one shop group is cancelled (partial refund).
8. Pickup verification method (OTP vs QR).

---

## 14. Risks
- **Overselling** across online + POS → mitigated by central inventory service with reservations (§architecture).
- **Stale price/stock** in caches → short TTL + re‑validate at checkout.
- **Multi‑shop UX complexity** → progressive disclosure, clear per‑shop grouping.
- **Google data licensing** → block on authorised API; ship with labelled sample data.

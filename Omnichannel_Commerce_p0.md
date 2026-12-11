# Kidone Omnichannel Commerce Platform

### TL;DR

Kidone is envisioned as a commerce platform connecting kids’ fashion retailers and brands with shoppers across physical stores, kidone.in, and third-party marketplaces. The platform combines POS, inventory and order management, marketplace distribution, seller growth tools, loyalty, and a multi-store, multi-brand shopping experience. The main product risk is scope: launch with a reliable shared catalog, inventory, and order foundation before expanding into advanced marketing and network effects.

---

## Goals

### Business Goals

* Establish Kidone as a commerce operating platform for kids’ fashion retailers and brands.
* Enable participating sellers to publish and sell products through their own stores and selected online channels from a shared product and inventory foundation.
* Help sellers improve sales efficiency and marketing performance through measurable campaigns and customer insights.
* Build a differentiated kids’ fashion marketplace with broad selection across brands and participating stores.
* Define measurable targets for seller activation, order volume, inventory accuracy, retention, and contribution margin before launch; targets are TBD.

### User Goals

* Store owners can sell the same available inventory in-store and on kidone.in without overselling.
* Brand owners can manage product listings and orders across Kidone and supported marketplaces.
* Sellers can see stock, orders, customer activity, and campaign results in one workspace.
* Parents and gift buyers can find appropriate kids’ clothing by age, size, occasion, style, and budget.
* Shoppers can discover complementary products and participating local stores, with clear availability and fulfillment choices.

### Non-Goals

* Replacing each external marketplace’s policies, seller account, payment, or fulfillment systems.
* Guaranteeing a particular marketing ROI; the platform should provide measurement, targeting, and optimization capabilities.
* Building a full enterprise resource planning suite, manufacturing system, or general-purpose social network in the initial release.

---

## User Stories

### Kids’ fashion store owner

* As a store owner, I want to record in-store sales against shared stock, so that online availability stays accurate.
* As a store owner, I want to manage products, variants, and stock across multiple store locations, so that I can replenish and fulfill orders efficiently.
* As a store owner, I want to list eligible products on kidone.in, so that I can reach online customers without maintaining separate inventory.
* As a store owner, I want to promote products and measure campaign outcomes, so that I can invest in channels that perform.
* As a store owner, I want to offer related products from other participating stores, so that I can improve discovery and earn from referrals or shared orders under agreed terms.

### Kids’ fashion brand owner

* As a brand owner, I want to maintain a canonical product catalog and publish to supported channels, so that product data is consistent.
* As a brand owner, I want channel-specific pricing, stock allocation, and listing status, so that I can control how products appear on each marketplace.
* As a brand owner, I want consolidated orders and performance reporting, so that I can manage multiple sales channels from one place.

### Shopper / parent / gift buyer

* As a shopper, I want to filter products by child age or size, category, occasion, and price, so that I can find relevant options quickly.
* As a shopper, I want accurate availability, delivery estimates, and return information before checkout, so that I can buy with confidence.
* As a shopper, I want to compare related products and discover complementary items, so that I can complete an outfit or gift.
* As a shopper, I want to earn and redeem rewards through a clear loyalty program, so that repeat purchases are valuable.

### Platform administrator

* As a platform administrator, I want to review and manage seller, brand, catalog, and marketplace activity, so that the marketplace remains trustworthy and operationally healthy.
* As a platform administrator, I want auditable controls for commissions, promotions, disputes, and seller access, so that platform operations are accountable.

---

## Functional Requirements

### Seller onboarding and workspace (Priority: P0)

* Support distinct seller profiles for independent retailers, multi-location stores, and brands.
* Collect business, contact, payout, tax, and fulfillment information required for the selected selling model; exact verification requirements are TBD and require legal/operations review.
* Provide role-based access for owners and staff, with permissions for catalog, inventory, orders, marketing, and reports.
* Provide onboarding progress, import guidance, and a sample/demo catalog without presenting sample data as real seller data.

Detailed, testable requirements and acceptance criteria:

* Profile creation: The system must present a business-type selector (store, multi-location retailer, brand, or combination). Validation: required fields for the chosen type must be enforced before proceeding (business name, contact email, legal entity identifier if applicable). Acceptance: creating a profile with all required fields results in a saved seller record and a unique seller ID.
* Location model: Sellers may add one or more locations with address, timezone, fulfillment options (in-store pickup, ship-from-store), and default inventory handling policy. Validation: address must include at least city and postal code; timezone must be a valid IANA zone. Acceptance: adding a location creates a location record tied to the seller and appears in location selector for inventory and POS assignment.
* Payment & payout placeholders: The onboarding UI gathers payout preference details and displays required follow-up verification steps. Validation: fields are syntactically validated (bank account numeric, GST/VAT formats where applicable). Business verification steps remain TBD and must be flagged as required tasks. Acceptance: seller record shows payout status (unverified/verified/TBD) and prevents actions requiring confirmed payout until policy allows.
* Role-based access control (RBAC): The workspace must allow an owner to invite staff and assign roles (owner, manager, cashier, marketing, reports). Each role maps to permissions: catalog edit, inventory adjustments, order fulfillment, campaign creation, financial reports. Validation: inviting a user requires a valid email and role; the inviter must have permission to assign the selected role. Acceptance: invited users receive a pending invite; once accepted, their permissions enforce UI visibility and API access per role.
* Catalog import guidance and sample/demo catalog: Provide an import template and in-app validation that checks required fields, variant uniqueness (SKU+variant key), price format, and image presence. Validation rules should return actionable error messages and row references. Acceptance: a successful import creates products and variants; imports with errors present an exportable error report and do not create invalid entries.
* Onboarding progress and gating: The workspace must display required onboarding tasks and their completion state. Certain tasks (e.g., publish products) should be gated if critical verification (policy/legal) is incomplete—those gates are flagged as TBD. Acceptance: task completion updates the progress UI and enables subsequent steps when prerequisites are met.

### Catalog and product information (Priority: P0)

* Support products with multiple variants, including size, color, SKU, barcode, images, price, brand, category, and tax/shipping attributes as applicable.
* Support kids-fashion attributes: age range, size system, fit, material, care instructions, gender-neutral categorization, occasion, season, and product safety or certification details where relevant.
* Provide catalog import/export and validation for missing or inconsistent fields.
* Maintain a canonical catalog while allowing channel-specific titles, descriptions, imagery, pricing, and listing status.
* Support product moderation and seller ownership/authorization checks to reduce duplicate, inaccurate, or unauthorized listings.

Detailed, testable requirements and acceptance criteria:

* Variant model and uniqueness: Every product must allow N variants with variant-level attributes (SKU, barcode, size, color, price, weight). Validation: SKUs must be unique within the seller scope; duplicate SKUs should be flagged as import/creation errors. Acceptance: saving a product with valid variants creates canonical product and variant records; attempts to create duplicate SKUs return a clear error and prevent save.
* Kids-fashion attribute enforcement: Product creation UI must surface age-range and size-system fields and allow mapping seller size labels to a normalized size taxonomy. Validation: required kids-fashion attributes (age range or size) must be supplied for categories flagged as children’s apparel. Acceptance: products in kids categories without age/size metadata cannot be published to sales channels and show validation errors explaining missing fields.
* Per-channel overrides: The catalog must store a canonical product record plus per-channel override objects (title, description, price, images, listing status). Validation: when a per-channel override is applied, the system must record the override change and the timestamp. Acceptance: channel publish uses the per-channel override where present; when overrides are removed, channel listings revert to canonical values unless a channel-specific value remains.
* Import/export and validation rules: The import process must validate required fields, variant completeness (every variant has price and SKU), and image URLs or uploaded images. Validation output must include row numbers, field names, and error types. Acceptance: an import with only warnings succeeds but surfaces warnings; an import with errors is rejected with an error file downloadable by the seller.
* Moderation and ownership: The platform must provide a moderation workflow where suspicious listings are flagged (duplicate title+brand+size heuristics, missing safety info). Validation: flagged items move to a pending state and require seller confirmation or platform review. Acceptance: listings in pending state are not published to Kidone.in or external channels; moderators can approve/reject with reason; audit trail records reviewer, decision, and timestamps.

### Omnichannel POS and inventory (Priority: P0)

* Provide a fast POS workflow for product lookup, barcode scanning, cart edits, discounts subject to seller permissions, payment recording, receipt issuance, and returns/exchanges.
* Update shared inventory for POS sales, online orders, returns, cancellations, stock receipts, adjustments, and transfers.
* Track stock by seller, location, SKU/variant, and inventory state, including available, reserved, damaged, and in-transit where needed.
* Reserve inventory during checkout and release reservations on payment failure, cancellation, or expiry according to configurable rules.
* Warn or block when an action would create negative stock, based on seller policy.
* Support stock counts, low-stock alerts, purchase/replenishment records, and inventory adjustment audit history.
* Define fallback behavior for temporary connectivity loss at POS; offline payments and conflict resolution are open design decisions.

Detailed, testable requirements and acceptance criteria:

* POS lookup and scanning: POS must allow lookup by SKU, barcode, title, or quick-scan. Validation: barcode scans return zero or one matching variant within the seller’s locations; ambiguity surfaces choices. Acceptance: adding an item via scan adds correct variant to cart and shows current available-to-sell quantity for the selected location.
* Inventory states and ledger: Maintain an inventory ledger that records events (receipt, sale decrement, reservation, release, adjustment, transfer, damage). Each event must include actor, timestamp, reason, and resulting on-hand and available quantities. Acceptance: ledger queries for a variant/location return the sequence of events and reconcile to the stored on-hand and available quantities.
* Reservation semantics: Checkout begins a reservation that reduces available-to-sell but not on-hand until payment or fulfillment depending on configured policy. Validation: reservations include expiry timestamp and origin (web/POS). Acceptance: reservation expiry leads to automatic release; release events are auditable and visible in inventory history.
* Negative stock policy and prevention: Sellers configure whether negative stock is allowed per location. If disabled, actions that would produce negative available-to-sell must be blocked with an explanatory error. Acceptance: tests creating a sale that would exceed available quantity are rejected when negative-stock disallowed; when allowed, the system records a negative on-hand value and flags a reconciliation alert.
* Stock counts and reconciliation: The system supports scheduled or manual stock counts at location level. Counts reconcile against ledger with adjustment events that require a reason and authorizing role. Acceptance: submitting a stock count generates adjustment events, updates on-hand, and appears in audit history; only authorized roles may accept large adjustments (threshold configurable; policy TBD).
* Offline POS fallback: When connectivity is lost, POS must allow scanning and staging of transactions locally with temporary reservation semantics; on reconnect, staged transactions are synchronized and conflicts detected. Acceptance: the system records sync success/failure and surfaces conflicting transactions for resolution. (Specific conflict resolution rules are TBD and must be documented before implementation.)

### E-commerce and marketplace (Priority: P0 for Kidone; P1 for external channels)

* Provide a multi-brand, multi-store Kidone.in storefront with category navigation, search, filters, product details, seller attribution, and availability.
* Support cart and checkout with shipping, taxes, payment, promotions, order confirmation, cancellation, returns, and refunds, subject to the chosen operating model and integrations.
* Display estimated delivery, return policy, seller identity, and fulfillment method before purchase.
* Support seller-fulfilled and/or platform-coordinated fulfillment; initial model is TBD.
* Show channel connection health, listing errors, order sync status, and last successful sync.
* Avoid promising integration availability until API access, partner approval, and channel-specific requirements are confirmed.

Detailed, testable requirements and acceptance criteria (Kidone.in scope only):

* Search and filters: Kidone.in search must support keyword match, category browse, and filters that include size/age, brand, price range, occasion, color, and availability. Validation: filter combinations return consistent counts and do not surface variants marked as unavailable. Acceptance: applying filters yields a result set where each item matches all active filters and shows correct availability per the selected location or fulfillment option.
* Product detail page (PDP): PDP must show canonical product data, seller attribution, per-variant stock by fulfillment origin (store or platform), delivery estimate ranges, and return eligibility. Validation: attempting to add to cart a variant with zero available-to-sell displays an out-of-stock indicator and prevents add. Acceptance: PDP shows seller contact/identity, and when multiple sellers list the same item, the buyer can choose seller or see aggregated options with clear split-shipment consequences.
* Cart and multi-seller behavior: The cart must list items with seller attribution and compute shipping and delivery per seller. Validation: at checkout, if seller A cannot ship to buyer's address, the system either blocks that line item or suggests alternate fulfillment (pickup), depending on seller capability. Acceptance: checkout preview explicitly discloses split-shipment items, estimated delivery per seller, and per-seller return policies.
* Checkout validations: Revalidate inventory and price immediately before payment authorization. If a price or inventory discrepancy occurs, the checkout must surface the exact conflict and allow the shopper to accept updated price/availability or remove affected items. Acceptance: payment is only attempted after successful revalidation; failed revalidation prevents payment and provides actionable UI to resolve issues.
* Promotions and permissions: Sellers may create promotions subject to role permissions and validation of date ranges, eligibility, and budget if applicable. Acceptance: promotion creation requires appropriate role; promotions applied at checkout follow priority rules and show line-item adjustments and total breakdown.
* Order lifecycle on Kidone.in: Orders transition through defined states (created, authorized/paid, reserved, picked, shipped, delivered, cancelled, returned, refunded). Each state change must be auditable and trigger notifications where configured. Acceptance: state transitions follow allowed paths and invalid transitions are rejected by the API/UI.
* Seller-facing listing status: Sellers must see per-listing status (draft, published, rejected, error) and actionable errors for rejects (missing required fields, moderation hold). Acceptance: publishing a listing without required fields fails with clear error messages; successful publishes are visible on Kidone.in within published sync SLA (numeric SLA TBD).

### Order and fulfillment management (Priority: P0)

* Consolidate orders from Kidone and connected channels into a seller order view.
* Support order status updates, picking/packing workflows, shipment tracking, cancellations, and returns.
* Route multi-seller carts to the appropriate seller/location and communicate split shipments and delivery expectations clearly.
* Maintain an event history for order changes and sync failures.
* Define responsibility for customer support, refunds, and disputes across Kidone, sellers, and external channels before launch.

Detailed, testable requirements and acceptance criteria:

* Unified order view: Sellers must be able to view orders filtered by channel, location, date range, and status. Each order line item includes variant, quantity, price, fulfillment origin, and required fulfillment SLA. Acceptance: orders from Kidone.in appear in the seller order list with full metadata within the UI; channel-ingested orders appear similarly when integrations exist (external channel handling is P1 where noted).
* Picking/packing workflow: The system must support generating pick lists per location and marking items as picked and packed. Validation: picking must decrement reserved inventory (not on-hand) if reservation model applies. Acceptance: completing pick/pack steps moves the order to shipment-ready and produces a shipment record with tracking placeholders.
* Shipment tracking and notifications: Shipments must accept carrier and tracking number fields and present tracking status to sellers and shoppers. Acceptance: adding tracking to a shipment transitions the order to shipped state and surfaces tracking to the buyer; tracking updates may be ingested from carrier APIs where available (integration TBD).
* Cancellation and returns: Sellers and buyers with appropriate permissions can initiate cancellations or returns. Validation: cancellations before fulfillment release reservations and restore available-to-sell; returns update inventory state (resellable vs. non-resellable) and create refund workflows. Acceptance: initiating a return creates a return record with disposition options and ties to refund processing steps (refund policy and responsibility are TBD and must be recorded per order).
* Multi-seller routing and communication: For multi-seller carts, the system must split the single shopper checkout into per-seller order slices with independent fulfillment instructions while preserving a unified shopper order reference. Acceptance: sellers receive only their order slice; the shopper sees consolidated order confirmation that explains split shipments, per-seller delivery estimates, and return instructions.
* Event history and sync failure handling: All order-related events (ingestion, state changes, fulfillment updates, sync attempts) must be recorded with actor, timestamp, and payload. Sync failures to external channels produce retry records and a visible failure queue in the operations console. Acceptance: queries for an order return its event timeline; operations can requeue failed syncs and view failure reasons.

## User Experience

**Entry Point & First-Time User Experience**

* Seller chooses a business type: store, multi-location retailer, brand, or a combination.
* Seller completes a guided setup for business profile, locations, catalog, inventory, sales channels, fulfillment, and staff access.
* Seller imports products using a template or adds a product manually; validation identifies missing required attributes and variant/SKU conflicts.
* Seller connects POS hardware and payment services where applicable, then runs a test transaction or onboarding checklist.
* Shopper enters Kidone.in, browses without signing in, and is asked for account details only when needed for checkout, order tracking, or loyalty.

**Core Experience**

* Step 1: Seller creates or imports a product and its size/color variants.
  * Make required fields explicit and tailor attributes to kids’ fashion.
  * Flag duplicate SKUs, incomplete size information, invalid prices, and missing images before publishing.
  * Show which channels are ready to receive the product.
* Step 2: Seller assigns stock to one or more locations and selects channels.
  * Display on-hand, reserved, and available-to-sell quantities separately.
  * Require confirmation for manual adjustments and record a reason.
* Step 3: Seller publishes to Kidone.in and, if enabled, connected marketplaces.
  * Show per-channel status and actionable rejection or sync errors.
  * Preserve a canonical product record while exposing channel-specific edits.
* Step 4: A shopper discovers a product using search, category browse, or filters.
  * Filters include size/age, category, brand, occasion, price, color, and availability where data exists.
  * Product details include fit guidance, material/care, seller, stock or availability, delivery estimate, and returns information.
* Step 5: Shopper adds products to cart and checks out.
  * Revalidate stock and price before payment.
  * Clearly disclose multi-seller shipments, delivery estimates, and seller-specific policies.
* Step 6: Seller receives and fulfills an order, or completes a POS sale.
  * Reserve or decrement the correct inventory at the appropriate point in the order lifecycle.
  * Show exceptions such as low stock, payment failure, fulfillment delay, cancellation, or channel sync failure.
* Step 7: Seller reviews performance and engages customers.
  * Create a compliant campaign, select a supported audience/channel, review cost and offer, and schedule.
  * Measure outcomes using disclosed attribution rules; allow suppression and opt-out handling.
* Step 8: Shopper receives order updates and may receive a neutral review request or loyalty update.
  * Provide accurate status and support routes.
  * Review requests must not require a positive rating or filter customers by satisfaction.

**Advanced Features & Edge Cases**

* Concurrent POS and online purchases for the final unit; establish deterministic reservation and conflict handling.
* Partial fulfillment, split shipments, seller cancellation, marketplace cancellation, and return of only some items.
* Product variant mapping errors between Kidone and marketplace catalogs.
* Duplicate products, seller ownership disputes, and inaccurate size or safety information.
* Stock transfers, damaged goods, and returns that are not immediately resellable.
* Marketing consent withdrawal, invalid contact details, provider outages, and channel rate limits.
* Multi-seller carts where one seller is unavailable or cannot ship to the shopper’s location.
* Tax, payment settlement, commission, loyalty liability, and refund responsibilities across sellers; resolve before implementation.

**UI/UX Highlights**

* Make seller workflows task-oriented, with clear exceptions and minimal repeated data entry.
* Use responsive layouts for desktop seller operations and mobile shopper browsing; optimize POS for quick product lookup and checkout.
* Support accessible typography, keyboard navigation, sufficient contrast, and clear error messages.
* Use consistent size and age filters while retaining seller-provided size labels and explaining differing brand size conventions.
* Show seller, channel, fulfillment, stock, price, and return information unambiguously.
* Provide privacy-conscious child-related shopping experiences; do not require a child account or collect unnecessary child data.

---

## Narrative

A children’s fashion retailer sells from a neighborhood shop and wants to reach families online. The owner currently updates stock in multiple places, so a store sale can leave an online listing showing an item that is no longer available. The retailer also has limited time to create campaigns or understand which promotions lead to sales.

With Kidone, the owner imports products and variants once, assigns stock to the shop, and publishes eligible items to Kidone.in. When a customer buys in-store or online, the shared inventory and order views reflect the change. The retailer can see low-stock items, manage fulfillment, and discover whether a campaign generated attributable orders. Shoppers can filter by age, size, brand, and occasion, see delivery and return information, and find complementary products from other participating sellers.

A kids’ fashion brand uses the same product foundation to manage channel-specific listings and, once supported integrations are confirmed, distribute products to marketplaces such as Amazon, Flipkart, and Myntra. Instead of treating each channel as an isolated catalog, the brand can monitor listing health and orders from one workspace.

The platform’s value depends on getting the operational basics right: trustworthy catalog data, accurate inventory, dependable order handling, and transparent seller economics. Marketing, loyalty, and cross-selling can then grow on top of a reliable commerce network rather than adding complexity to unreliable stock and order workflows.

---

## Success Metrics

Targets and baselines are TBD. Establish baselines during pilot and set targets before general availability.

### User-Centric Metrics

* Seller activation: percentage of onboarded sellers who publish products and complete a first sale within a defined period.
* Inventory accuracy: discrepancy rate between recorded and verified sellable stock.
* Order operation quality: cancellation rate attributable to stock errors and order-sync failure rate.
* Shopper experience: product discovery-to-add-to-cart and checkout completion, segmented by device and traffic source.
* Seller retention and satisfaction, measured through active seller rate and structured feedback.

### Business Metrics

* Gross merchandise value and completed orders by channel and seller type.
* Seller revenue retained after returns, discounts, commissions, and fulfillment costs where data is available.
* Seller retention, expansion to additional locations/channels, and paid feature adoption if applicable.
* Campaign incremental performance versus a defined baseline or holdout where feasible; attributed ROI alone should not be treated as causal lift.
* Cross-seller referral conversion and net contribution after commissions, returns, and support costs.

### Technical Metrics

* Inventory update latency across POS, Kidone, and connected channels.
* Order ingestion and status-sync success rate by channel.
* Catalog publish success rate and time to resolve channel errors.
* Checkout availability, payment error rate, and page performance under agreed service targets; numeric SLOs TBD.
* Data consistency and audit-event completeness for inventory and order changes.

### Tracking Plan

* Seller signup, business type selected, onboarding step completion, catalog import, validation error, and first publish.
* Product created/updated, variant change, stock receipt/adjustment/transfer, POS sale, reservation, and inventory conflict.
* Channel connection, listing publish, listing rejection, sync attempt/result, and order ingestion.
* Search, filter use, product view, size/age guidance interaction, add to cart, checkout start, purchase, cancellation, return, and refund.
* Campaign created/sent, audience size, delivery, click, conversion, opt-out, cost, and attributed order, with consent state and attribution definition.
* Loyalty earn/redeem, referral visit/conversion, cross-sell impression/click/order, review request sent, and review-link click.

---

## Technical Considerations

### Technical Needs

* Shared commerce domain model for sellers, locations, brands, products, variants, channel listings, inventory, orders, payments, shipments, returns, customers, campaigns, and loyalty transactions.
* Inventory ledger with auditable events and explicit rules for available-to-sell stock, reservations, release, returns, and adjustments.
* Seller-facing web application, shopper storefront, POS interface, and platform operations console.
* APIs and asynchronous event processing for order, inventory, catalog, and channel updates, including retries, idempotency, and dead-letter/error visibility.
* Search and product discovery supporting kids-fashion attributes and variant-level availability.
* Reporting that reconciles platform events with external channel data and documents attribution assumptions.

### Integration Points

* POS peripherals such as barcode scanners, receipt printers, and payment terminals; device scope is TBD.
* Payment processing, refunds, and seller settlement provider; selection and operating model are TBD.
* Amazon, Flipkart, and Myntra connectivity, subject to API access, partner approval, and their current seller requirements.
* WhatsApp Business messaging and Meta advertising/messaging capabilities, subject to approved provider access and user consent.
* Google review destination links and any permitted review-related integrations.
* Shipping, tracking, tax, accounting, and customer support services as the operating model is defined.

### Data Storage & Privacy

* Minimize personal data collection and define retention, deletion, access, and consent policies.
* Treat child-related information as sensitive; support shopping by age/size without requiring identifiable child profiles.
* Separate tenant data and enforce seller/location permissions across APIs, analytics, and support tooling.
* Store consent, opt-out, campaign delivery, and review request records needed to honor preferences and audit communications.
* Define applicable Indian privacy, consumer protection, tax, payments, messaging, and marketplace obligations with qualified legal counsel before launch.

### Scalability & Performance

* Design for multiple sellers, locations, channels, product variants, and concurrent inventory changes.
* Keep inventory and order updates reliable during traffic peaks and external channel outages; clearly expose stale or delayed data.
* Define peak order volume, catalog size, channel sync frequency, and service-level targets during discovery; these are currently unknown.
* Use observability for integration health, processing delays, retry volume, data reconciliation, and customer-impacting failures.

### Potential Challenges

* Synchronizing stock and orders across systems with different update delays and failure modes.
* Establishing a consistent variant, size, and product taxonomy across sellers and marketplaces.
* Marketplace integration access, changing policies, listing validation, and channel-specific limitations.
* Defining who is merchant of record, who collects payment, who handles fulfillment, returns, refunds, taxes, and customer support.
* Balancing a multi-seller checkout experience with seller-specific shipping, availability, and economics.
* Demonstrating incremental marketing ROI while respecting consent and avoiding misleading attribution.
* Keeping cross-seller recommendations, loyalty, and affiliate/referral economics understandable and auditable.

---

## Milestones & Sequencing

### Project Estimate

A lean MVP should be scoped after validating the operating model, integration access, and pilot seller needs. A phased pilot is preferable to launching POS, several marketplace connectors, advanced marketing, loyalty, and affiliate features simultaneously. Calendar estimates are TBD until team capacity and dependencies are known.

### Team Size & Composition

A lean initial team of 3–5 people is a working assumption: product, design, engineering, and access to operational/commercial expertise. The actual team and responsibilities are TBD. External expertise may be needed for payments, marketplace integrations, privacy, and legal review.

### Suggested Phases

**Phase 0: Validate operating model and pilot scope (duration TBD)**

* Key deliverables: choose initial seller segment; define Kidone’s marketplace and payment/fulfillment responsibilities; interview target sellers and shoppers; confirm channel integration feasibility; define pilot measures and required policies.
* Dependencies: access to candidate sellers, channel/API requirements, and legal/operations input.

**Phase 1: Commerce foundation and Kidone pilot (duration TBD)**

* Key deliverables: seller onboarding, catalog and variants, location inventory, basic POS workflow, Kidone storefront, checkout/order lifecycle, and operational admin tools.
* Dependencies: payment and shipping choices, pilot catalog, seller policies, and inventory conflict rules.

**Phase 2: Reliability and seller operations (duration TBD)**

* Key deliverables: inventory reconciliation, returns/refunds, reporting, staff permissions, low-stock workflows, and improved order fulfillment.
* Dependencies: pilot feedback and sufficient transaction data to identify operational failure modes.

**Phase 3: External channels and seller growth (duration TBD)**

* Key deliverables: first validated marketplace connector(s), channel listing/order sync, consent-aware WhatsApp/Meta campaign workflows, review requests, and campaign reporting.
* Dependencies: channel approval and APIs, messaging permissions, campaign consent model, and attribution definitions.

**Phase 4: Network effects (duration TBD)**

* Key deliverables: cross-seller recommendations, loyalty expansion, and affiliate/referral tooling with transparent settlement and fraud controls.
* Dependencies: stable inventory/order operations, seller participation, clear commercial terms, and demonstrated shopper

# Project: Kids Fashion Multi-Shop E-commerce Platform

## 1. Project Overview

Build a consolidated online shopping platform dedicated to kids' fashion.

The platform will bring multiple independent kids-fashion retail shops together under one common online shopping destination.

Customers should be able to discover products from different participating shops, explore individual shop profiles, compare products, and purchase through a common shopping experience.

Each shop operates independently and is responsible for its own:
- Products and product descriptions
- Selling prices and discounts
- Product inventory
- Online orders assigned to it
- Physical shop sales
- Order packing and fulfilment
- Shop expenses and earnings
- Staff and POS operations

The platform operator manages the overall platform, participating shops, customer experience, platform policies, payments configuration, commissions and marketplace operations.

### Core business principle

**One kids-fashion shopping destination. Multiple independent sellers. Each shop manages its own business.**

The platform must not behave like a conventional single-store e-commerce website where all products and inventory belong to one central retailer.

Every product and order must be associated with its respective seller/shop.

---

# 2. Development Strategy: UI Prototype First

This is the most important development instruction.

Do not start by building the complete production e-commerce system.

We want to review and approve the user experience, page structure and workflows before committing to the final product design and implementation.

Follow these phases strictly.

### Phase 1: Interactive UI prototype

Build the following interfaces using realistic sample data:

1. Customer-facing online store.
2. Individual shop profile pages.
3. Product detail and shopping cart.
4. Checkout and delivery/pickup experience.
5. Shop-owner dashboard.
6. Product and inventory management.
7. Shop orders and earnings.
8. Shop expenses and spending.
9. Shop POS interface.
10. Platform administrator dashboard.

Use mock data and simulated interactions.

The prototype must be navigable. Buttons, filters, tabs, forms, modals and menus should work sufficiently to demonstrate the intended workflows.

Do not connect real payment gateways, Google APIs, delivery partners or accounting systems at this stage.

Clearly label simulated functionality where appropriate.

### Phase 2: Review and approval

After building the prototype:

- Present all major screens.
- Demonstrate customer shopping workflows.
- Demonstrate the shop-owner workflow.
- Demonstrate the POS billing workflow.
- Demonstrate the platform administrator workflow.
- Highlight unresolved business decisions.
- Collect feedback and make revisions.

Do not move into full production implementation until the prototype is approved.

### Phase 3: Final design and implementation planning

After approval:

- Finalise the visual design system.
- Finalise the database structure.
- Finalise the user permissions.
- Finalise the business rules.
- Prepare the technical architecture.
- Break development into manageable milestones.

### Phase 4: Functional MVP

Implement the approved workflows, real inventory handling, payment processing, order management, notifications, and integrations in stages.

Do not skip these phases.

---

# 3. User Roles and Access

Create separate experiences for the following user roles.

## A. Customer

Can:
- Browse all products.
- Discover participating shops.
- Search and filter products.
- View shop profiles.
- View product details.
- Add products to cart.
- Select delivery or pickup options where available.
- Place orders.
- Track orders.
- View order history.
- Request returns or exchanges where eligible.
- Write product and shop reviews.
- Save favourite products and shops.

## B. Shop Owner / Seller

Each shop owner has a separate account and dashboard.

Can:
- Manage their shop profile.
- Add and edit products.
- Manage product prices.
- Manage product variations and sizes.
- Manage stock.
- View orders assigned to their shop.
- Accept or reject orders according to agreed rules.
- Prepare and dispatch orders.
- Manage pickup orders.
- Handle eligible return and exchange requests.
- View sales and earnings.
- Record expenses.
- Manage discounts.
- Manage staff.
- Use the shop POS.
- View shop performance reports.

A shop owner must not be able to access another shop's private products, customer information, orders, expenses, earnings or staff records.

## C. Shop Staff

Shop owners should be able to create staff accounts with limited permissions.

Example permissions:
- POS billing only.
- View products and stock.
- Manage online orders.
- Prepare and dispatch orders.
- Process eligible returns.
- View reports.
- Manage inventory.

The owner should control which features each staff member can access.

## D. Platform Administrator

The platform administrator manages the entire marketplace.

Can:
- Approve and onboard shops.
- Verify shop information.
- Manage customers and sellers.
- Review and approve products where required.
- Manage categories and brands.
- View all marketplace orders.
- Manage platform commissions and fees.
- Monitor payments and settlements.
- Manage disputes and support requests.
- Manage promotions and banners.
- View marketplace-wide reports.
- Suspend shops or products when necessary.
- Manage platform configuration.

Keep the platform administrator experience separate from the shop-owner experience.

---

# 4. Customer-Facing Online Store

The online store must feel like one premium kids-fashion destination.

It should not look like a directory of unrelated shop websites.

## 4.1 Homepage

Create the following sections:

### Header
- Platform logo.
- Search bar.
- Location selector.
- Categories.
- Login/account.
- Wishlist.
- Shopping cart.

### Main banner
Show attractive kids-fashion collections.

Examples:
- Birthday collection.
- Party frocks.
- Festive and ethnic wear.
- New arrivals.
- Everyday fashion.

### Shop by category
- Girls.
- Boys.
- Baby clothing.
- Birthday and party wear.
- Ethnic wear.
- Casual wear.
- Festive wear.
- Accessories.

### Discover shops near you
Show participating shops with:
- Shop image.
- Shop name.
- Distance.
- Google rating, where available and authorised.
- Location.
- Specialities.
- Pickup availability.

### Featured products
Display products from multiple participating shops.

### Trending collections
Examples:
- Birthday party collection.
- Wedding and festive collection.
- Summer collection.
- Traditional wear.

### Nearby shopping
Allow customers to discover shops based on their location.

### Footer
Include:
- About us.
- Contact.
- Customer support.
- Return and exchange policy.
- Delivery information.
- Seller registration.
- Terms and conditions.
- Privacy policy.

## 4.2 Product listing page

Every product card should display:

- Product photograph.
- Product name.
- Selling price.
- Original price, if discounted.
- Discount percentage, if applicable.
- Available sizes.
- Brand, where relevant.
- Seller/shop name.
- Shop location or distance where useful.
- Wishlist icon.

Filters:
- Category.
- Age group.
- Size.
- Gender/category as appropriate.
- Price range.
- Colour.
- Brand.
- Occasion.
- Shop.
- Distance.
- Availability.
- Delivery availability.
- Pickup availability.

Sorting:
- Recommended.
- Price low to high.
- Price high to low.
- New arrivals.
- Best selling.

All filters should work in the prototype.

## 4.3 Product detail page

Include:

- Multiple product images.
- Product name.
- Price and discount.
- Available sizes.
- Colour options.
- Age recommendation.
- Product description.
- Material and care instructions.
- Stock availability.
- Seller/shop information.
- Delivery options.
- Pickup options.
- Estimated delivery information where available.
- Return and exchange eligibility.
- Customer reviews.

### Seller information on the product page

Show:
- Shop name.
- Shop photograph/logo.
- Shop rating.
- Shop location.
- Distance from customer.
- View shop button.

The customer should be able to visit the shop profile directly from the product page.

---

# 5. Dedicated Shop Profile Page

This is a core differentiating feature.

Every participating shop should have a dedicated public page within the common platform.

Example URL structure:

`/shops/shop-name`

## Shop profile header

Display:
- Shop name.
- Logo.
- Cover photograph.
- Shop description.
- Address.
- Google Maps location.
- Contact number, if the shop chooses to display it.
- Opening hours.
- Shop status: open/closed, if reliably available.
- Google rating and review count, where available.
- Platform customer rating, separately.
- Distance from the customer.

## Shop specialities

Allow the shop owner to select and describe its specialities.

Examples:
- Birthday dresses.
- Party frocks.
- Girls' ethnic wear.
- Boys' ethnic wear.
- Premium kidswear.
- Baby clothing.
- Wedding collections.
- Budget-friendly kidswear.

## Google reviews

Show:
- Google average rating.
- Number of Google reviews.
- Selected recent reviews.
- Link to the original Google Business Profile or Google Maps listing.

Keep Google reviews separate from reviews submitted on the platform.

Do not scrape Google reviews. Use an authorised integration where available. For the prototype, use clearly labelled sample data.

## Shop products

Show products belonging only to this shop.

Provide:
- Category filters.
- Price filters.
- Size filters.
- Sorting.
- New arrivals.
- Best sellers.

## Shop services

Display supported services:
- Home delivery.
- Store pickup.
- Local delivery.
- Eligible return and exchange.
- Customer assistance.

Each service must be configurable by the shop owner and subject to platform rules.

## Shop location

Include:
- Map.
- Address.
- Directions link.
- Distance from customer.
- Opening hours.
- Phone number.
- Pickup availability.

Add a prominent button: "Get Directions".

---

# 6. Location and Distance Experience

Location is a major part of this platform.

The customer should be able to understand which participating shops are close enough for pickup, delivery or eligible returns.

## Customer location

Allow customers to:
- Share current location.
- Enter a postcode/PIN code.
- Search by area or locality.
- Change their preferred location.

Do not require location permission just to browse the website.

## Shop distance

Show the distance between the customer and each shop.

Where possible, distinguish:
- Approximate straight-line distance.
- Actual road distance or travel time.

Do not present straight-line distance as driving distance.

## Shop discovery

Allow customers to:
- Find shops near their location.
- View shops on a map.
- Filter shops by distance.
- See shops with pickup availability.
- See shops that support eligible returns.
- See shops offering local delivery.

## Distance at checkout

For each relevant shop, show:
- Shop name.
- Distance.
- Address.
- Pickup availability.
- Local delivery availability.
- Eligible return/exchange availability.
- Opening hours.

Example:

Shop A — 2.1 km away
Store pickup available.

Shop B — 4.5 km away
Home delivery available.

Shop C — 6.2 km away
Pickup and eligible store returns available.

Use mock distances in the prototype.

Do not claim that a shop accepts returns merely because it is nearby. The shop must explicitly support the service.

## Return-location discovery

When a customer wants to return an eligible item, show participating return locations.

The customer should be able to see:
- Which shops accept the return.
- Distance to each shop.
- Address and opening hours.
- Return eligibility.
- Directions.

The actual return rules must be configurable.

---

# 7. Shopping Cart and Checkout

Build a clear checkout experience.

## Shopping cart

Show:
- Product image.
- Product name.
- Size and colour.
- Quantity.
- Price.
- Seller/shop name.
- Availability.
- Remove/edit options.

The cart must identify which shop supplies each product.

### Important multi-shop cart requirement

The desired customer experience is one common shopping journey.

However, products from multiple shops may need to be packed and delivered separately.

For the prototype, demonstrate a possible multi-shop cart with separate shop fulfilment groups.

Do not assume:
- All products will arrive in one package.
- All products will have the same delivery fee.
- All shops offer the same delivery or return policy.

Keep these rules configurable until the business model is approved.

## Checkout flow

### Step 1: Customer details
- Name.
- Mobile number.
- Email.
- Delivery address.

### Step 2: Fulfilment method

Show available options for each shop/order group:

1. Home delivery.
2. Store pickup.
3. Local delivery, if supported.

### Step 3: Shop selection

For each relevant item or fulfilment group, show:
- Shop name.
- Shop location.
- Distance.
- Availability.
- Delivery options.
- Pickup location.
- Estimated fulfilment time, if configured.

### Step 4: Payment summary

Show a transparent breakdown:
- Product subtotal.
- Discounts.
- Delivery charges.
- Taxes, where applicable.
- Other applicable charges.
- Final total.

### Step 5: Confirmation

Show:
- Order confirmation.
- Order reference.
- Shop-wise order breakdown.
- Fulfilment method.
- Payment status.
- Expected next steps.

---

# 8. Customer Account

Create a customer dashboard with:

- Personal details.
- Saved addresses.
- Orders.
- Order tracking.
- Return and exchange requests.
- Wishlist.
- Favourite shops.
- Reviews.
- Notifications.
- Support requests.

The order history should make it clear which shop fulfilled each item.

---

# 9. Shop Owner Dashboard

This is one of the most important parts of the product.

Every shop owner must have a dedicated dashboard.

The dashboard should be simple enough for a traditional retail shop owner to understand without technical knowledge.

## Dashboard overview

Show summary cards:

- Today's sales.
- Monthly sales.
- Online sales.
- Physical store sales.
- New online orders.
- Orders awaiting packing.
- Orders ready for pickup.
- Completed orders.
- Returns and refunds.
- Total earnings.
- Pending settlements.
- Active products.
- Low-stock products.

Add simple graphs:
- Daily sales.
- Monthly sales.
- Online versus offline sales.
- Top-selling products.
- Sales by category.

Provide filters for:
- Today.
- Last 7 days.
- Last 30 days.
- This month.
- Custom date range.

All numbers in the prototype should use sample data.

## Dashboard navigation

Suggested menu:

1. Overview.
2. Orders.
3. Products.
4. Inventory.
5. POS / Billing.
6. Customers.
7. Earnings.
8. Expenses.
9. Reports.
10. Promotions.
11. Shop Profile.
12. Staff.
13. Settings.

---

# 10. Shop Orders Management

Create a dedicated order-management page.

Show:
- Order number.
- Date and time.
- Customer name.
- Products.
- Quantities.
- Order amount.
- Payment status.
- Fulfilment method.
- Order status.

Provide filters:
- New.
- Accepted.
- Processing.
- Ready for pickup.
- Ready for dispatch.
- Shipped.
- Delivered.
- Cancelled.
- Return requested.
- Refunded.

## Order details page

When a shop opens an order, display:

- Order reference.
- Customer details required for fulfilment.
- Ordered products.
- Product sizes and colours.
- Quantity.
- Payment status.
- Shop earnings breakdown.
- Delivery address or pickup details.
- Order timeline.
- Notes.
- Customer communication/support information where permitted.

Actions:
- Accept order.
- Reject order with a reason.
- Mark as preparing.
- Mark as packed.
- Mark ready for pickup.
- Mark handed to delivery partner.
- Enter tracking information.
- Mark as completed where permitted.

Make the order status changes visually clear.

The platform should maintain an order history.

---

# 11. Shop Earnings and Settlement

Each seller needs a separate earnings section.

This page must distinguish between sales, earnings, deductions and actual money received.

Show:

- Gross sales.
- Discounts.
- Refunds.
- Platform commission or fees.
- Delivery charges.
- Other deductions.
- Net seller earnings.
- Pending settlement.
- Paid settlement.
- Settlement date.

Provide:
- Transaction history.
- Order-wise earnings.
- Settlement history.
- Downloadable reports.
- Date filters.

Do not assume a commission percentage or settlement frequency. Use editable configuration and sample values.

For a multi-shop customer payment, the system must eventually maintain a separate seller-wise financial ledger.

The platform administrator should be able to reconcile customer payments, seller earnings, refunds and platform fees.

---

# 12. Shop Expenses / Spending Page

Build a dedicated expense-management page.

The purpose is to help the shop owner understand how much money the shop spends and how that affects profitability.

Suggested expense categories:

- Rent.
- Staff salary.
- Electricity.
- Internet and phone.
- Packaging.
- Delivery expenses.
- Marketing.
- Product procurement.
- Maintenance.
- Miscellaneous.

Features:

- Add expense.
- Edit expense.
- Delete expense with appropriate permissions.
- Expense category.
- Amount.
- Date.
- Payment method.
- Notes.
- Receipt or invoice upload.
- Recurring expense option.
- Monthly expense summary.
- Expense category breakdown.

Show:
- Total expenses this month.
- Expenses by category.
- Monthly expense trend.
- Sales versus expenses.
- Estimated operating result.

Clearly distinguish this shop's recorded expenses from marketplace fees and payment deductions.

Do not claim that the page calculates accounting profit accurately unless purchase costs, tax treatment and other relevant data are available.

---

# 13. Active Products and Product Management

Build a complete product-management section.

## Product list

Show:
- Product image.
- Product name.
- SKU.
- Category.
- Selling price.
- Available stock.
- Status.
- Product views, if tracked.
- Sales count.
- Shop.

Product statuses:
- Draft.
- Pending approval.
- Active.
- Out of stock.
- Paused.
- Archived.

Filters:
- Category.
- Status.
- Stock availability.
- Price.
- Best sellers.
- Low stock.

## Add product form

Fields:

### Basic information
- Product name.
- Product description.
- Category.
- Subcategory.
- Brand.
- SKU.
- Product images.

### Kids-fashion-specific attributes
- Gender/category.
- Age group.
- Size.
- Colour.
- Occasion.
- Fabric/material.
- Care instructions.
- Style.

### Pricing
- Cost price, private to the shop.
- Selling price.
- Discounted price.
- Tax configuration, where applicable.

### Inventory
- Stock quantity.
- Size-wise stock.
- Colour-wise stock.
- SKU per variation.
- Low-stock threshold.

### Fulfilment
- Home delivery availability.
- Store pickup availability.
- Local delivery availability.
- Return/exchange eligibility.

Allow product variations.

Example:

Birthday frock:
- 2–3 years: 3 pieces.
- 3–4 years: 5 pieces.
- 4–5 years: 2 pieces.

Each variation must have its own stock quantity.

## Product actions

- Add product.
- Edit product.
- Duplicate product.
- Pause product.
- Activate product.
- Update inventory.
- Bulk update prices.
- Bulk update stock.
- Upload products through CSV, if supported.

The shop owner should only manage their own products.

---

# 14. Inventory Management

Inventory must be managed independently for every shop.

Important inventory concepts:

- Available stock.
- Reserved stock.
- Committed stock.
- Damaged stock.
- Returned stock.
- Incoming stock.
- Sold stock.

Show a stock movement history.

Example:
A shop has 5 units of a birthday frock.

- One sold through POS.
- One reserved for an online order.
- Available stock becomes 3.

Show how every movement affects stock.

Include:
- Stock adjustment.
- Stock count.
- Low-stock alert.
- Out-of-stock notification.
- Inventory history.
- Product-wise stock report.

A stock change at one shop must not accidentally change the inventory of another shop selling a similar product.

For the prototype, simulate stock changes.

---

# 15. Detailed Shop POS / Point of Sale

The POS should be designed as a practical billing interface for a physical kids-fashion shop.

This is a core feature, not just a basic checkout form.

The interface should work comfortably on a desktop or tablet.

## POS home screen

Layout:

### Left section: Product search and catalogue
- Search by product name.
- Search by SKU/barcode.
- Category filters.
- Product images.
- Product name.
- Price.
- Available stock.

### Centre section: Shopping cart / current bill
- Selected products.
- Size.
- Colour.
- Quantity.
- Unit price.
- Discount.
- Tax.
- Line total.
- Remove product.

### Right section: Payment and checkout
- Subtotal.
- Discount.
- Tax.
- Final total.
- Payment method.
- Complete sale button.

## POS product selection

When the cashier selects a product:
- Show size options.
- Show colour options.
- Check available stock.
- Add selected variation to cart.

Prevent selling unavailable stock unless the shop has an explicitly configured override permission.

## POS customer section

Allow:
- Walk-in customer.
- Existing customer search.
- New customer creation.
- Customer mobile number.
- Customer purchase history where authorised.

## POS discounts

Support:
- Item-level discount.
- Bill-level discount.
- Fixed amount discount.
- Percentage discount.

Restrict discounts according to staff permissions where needed.

## POS payments

Create a payment selection UI:
- Cash.
- UPI.
- Card.
- Other configured payment methods.
- Split payment, if supported.

For the prototype, simulate payments. Do not connect real payment hardware or gateways.

## POS receipt

After completing a sale, show a receipt with:
- Shop name.
- Address.
- Receipt number.
- Date and time.
- Products.
- Quantities.
- Prices.
- Discounts.
- Taxes.
- Total.
- Payment method.
- Return policy information.

Provide:
- Print receipt button.
- Download receipt.
- Share receipt simulation.

## POS returns and exchanges

Allow the cashier to:
- Search receipt/order.
- Select returned item.
- Record return reason.
- Check eligibility.
- Process exchange.
- Record refund method.
- Update inventory according to return condition.

Returned items should not automatically become sellable stock. The shop must classify them as saleable, damaged or pending inspection.

## POS operational features

Consider:
- Open and close cash register.
- Cash opening balance.
- Cash closing balance.
- Cash in/out.
- Daily sales summary.
- Staff-wise sales.
- Receipt history.
- Barcode scanning support.
- Printer-friendly layout.
- Offline-mode indicator as a future capability.

For now, implement a simulated POS with realistic interactions.

---

# 16. Customer and Shop Reviews

Support two different types of reviews.

## Google reviews

Display authorised Google Business Profile information:
- Google rating.
- Review count.
- Selected review excerpts.
- Link to Google Maps or the business listing.

For the prototype, use clearly labelled sample information.

## Platform reviews

Allow customers to submit:
- Product rating.
- Product review.
- Shop experience rating.
- Written feedback.

Prefer verified-purchase reviews.

The platform administrator should be able to moderate reviews and handle reported content.

Do not merge Google reviews and platform reviews into one rating without an explicit business decision.

---

# 17. Platform Administrator Dashboard

Build a separate administrator experience.

## Overview

Show:
- Total shops.
- Active shops.
- Pending shop approvals.
- Total customers.
- Total products.
- Active products.
- Total orders.
- Marketplace sales.
- Platform earnings.
- Pending settlements.
- Refunds and disputes.

## Shop management

- View all shops.
- Approve or reject applications.
- Verify shop information.
- View shop profile.
- View shop products.
- Suspend or reactivate shops.
- Manage seller access.
- View shop performance.

## Product moderation

- View products from all shops.
- Approve or reject products if moderation is enabled.
- Flag inappropriate products.
- Manage categories and attributes.

## Marketplace order management

- View all orders.
- Search by order ID.
- Filter by shop.
- Filter by customer.
- Filter by payment status.
- View fulfilment status.
- Handle support and disputes.

## Finance management

- View seller-wise earnings.
- View platform commissions.
- View payment transactions.
- View refunds.
- View settlement records.
- Reconcile transactions.

## Platform configuration

- Commission configuration.
- Seller onboarding requirements.
- Categories and attributes.
- Return policy settings.
- Delivery settings.
- Platform banners.
- Promotions.
- Notification templates.

Keep all financial and seller permissions secure.

---

# 18. Notifications

Design notification experiences for customers, shop owners and staff.

Examples:

### Customer
- Order placed.
- Order accepted.
- Order packed.
- Dispatched.
- Ready for pickup.
- Delivered.
- Return request updated.
- Refund processed.

### Shop owner
- New order.
- Order cancellation.
- Low-stock alert.
- Return request.
- New customer review.
- Settlement processed.

### Platform administrator
- New seller application.
- Seller verification pending.
- Payment issue.
- Customer complaint.
- Disputed order.

For the prototype, show notification badges, an inbox and sample notifications.

---

# 19. Important Additional Features to Consider

Include these in the design exploration and mark them as future or optional where necessary.

## Customer features
- Wishlist.
- Recently viewed products.
- Compare products.
- Follow favourite shops.
- Size guide.
- Gift shopping.
- Birthday shopping collections.
- Personalised recommendations.
- Saved delivery addresses.
- Order cancellation.
- Customer support and chat.

## Seller features
- Product CSV import.
- Bulk inventory updates.
- Purchase and replenishment tracking.
- Supplier management.
- Product cost tracking.
- Low-stock alerts.
- Sales reports.
- Staff performance.
- Discount campaigns.
- Shop holiday/temporary closure mode.

## Marketplace features
- Featured shops.
- Verified shop badge.
- Featured products.
- Sponsored product placements.
- Coupon codes.
- Platform-wide campaigns.
- Shop-specific promotions.
- Referral programme.
- Customer loyalty programme.
- Abandoned-cart reminders.

## Fulfilment features
- Delivery assignment.
- Delivery tracking.
- Pickup confirmation code or QR code.
- Dispatch proof.
- Return pickup.
- Return-to-shop workflows.
- Multiple packages for multi-shop orders.

## Reporting
- Sales by category.
- Sales by size.
- Sales by age group.
- Sales by product.
- Online versus offline sales.
- Shop-wise order fulfilment.
- Return rate.
- Product profitability where cost data is available.

---

# 20. Critical Business Rules

The system must follow these principles.

1. Every shop is an independent seller.
2. Every product belongs to one specific shop.
3. Each shop controls its own selling price and inventory.
4. Each shop can only access its own private business data.
5. Every order item must be associated with its seller.
6. Orders involving multiple shops must be separated into seller-specific fulfilment tasks.
7. Each seller's earnings must be calculated independently.
8. Platform commissions and deductions must be transparent.
9. Stock changes must be recorded in an inventory movement history.
10. A shop can only offer services it has enabled and is eligible to provide.
11. Google reviews and platform reviews must remain separate.
12. Returns and exchanges must follow explicit eligibility rules.
13. Shop staff access must be controlled by the shop owner.
14. Platform administrators must have separate, audited administrative permissions.

Do not hardcode commercial rules such as commission percentage, settlement frequency, delivery charges or return windows. Keep them configurable or use clearly labelled placeholders.

---

# 21. Suggested Technical Structure for the Prototype

The agent should first inspect the existing project, if one exists.

Do not replace or restructure an existing project without understanding it.

If starting from scratch:
- Use a modern responsive frontend.
- Use reusable components.
- Separate customer, seller, POS and admin layouts.
- Use a consistent design system.
- Use mock data for the first milestone.
- Use a clean, scalable folder structure.
- Keep sample data separate from UI components.
- Build reusable tables, cards, filters, modals and forms.

The UI should be responsive for desktop, tablet and mobile.

The POS should prioritise desktop/tablet usability.

Use realistic sample data for:
- At least 5 shops.
- At least 30 kids-fashion products.
- Multiple product categories.
- Multiple sizes and colours.
- Customers.
- Orders from different shops.
- Inventory movements.
- Earnings and expenses.

Use sample shop names and addresses clearly identified as demo data.

Do not use real customer or shop information without permission.

### Data concepts to represent in the prototype

- Users
- Roles
- Shops
- Shop staff
- Shop locations
- Products
- Product variations
- Inventory
- Inventory movements
- Customers
- Carts
- Orders
- Seller order groups
- Order items
- Payments
- Seller earnings
- Platform commissions
- Settlements
- Expenses
- POS transactions
- Returns
- Refunds
- Reviews
- Notifications

These are conceptual entities for prototype consistency, not a mandate to implement the production database immediately.

---

# 22. Prototype Acceptance Criteria

The first milestone is approved only when the following demonstrations work.

## Customer journey

1. Open the online store.
2. Browse a kids-fashion category.
3. Filter products by size, price and location.
4. Open a product.
5. View its seller/shop.
6. Open the dedicated shop profile.
7. View shop information, location and reviews.
8. Add the product to cart.
9. Select an available delivery or pickup option.
10. Complete a simulated checkout.
11. View the resulting order confirmation.

## Shop-owner journey

1. Log in as Shop A.
2. View its dashboard.
3. Add a product.
4. Update product inventory.
5. View incoming orders.
6. Accept an order.
7. Mark it as packed.
8. Mark it ready for dispatch or pickup.
9. View its earnings.
10. Add an expense.
11. View its sales and expense summary.

## POS journey

1. Open POS.
2. Search for a product.
3. Select size and colour.
4. Add the product to the cart.
5. Apply a discount.
6. Select payment method.
7. Complete a simulated sale.
8. Generate a receipt.
9. Verify that the simulated inventory is updated.

## Platform administrator journey

1. Log in as administrator.
2. View marketplace overview.
3. Approve a new shop.
4. Review its products.
5. View all marketplace orders.
6. Inspect seller-wise earnings.
7. Review a customer issue.

## Multi-shop data isolation

Demonstrate that Shop A cannot see Shop B's private:
- Orders.
- Earnings.
- Expenses.
- Customers.
- Staff.
- Inventory records.

The administrator can see marketplace-wide information according to their permissions.

---

# 23. Final Deliverables for Phase 1

Provide:

1. Working interactive customer storefront prototype.
2. Working interactive shop-owner dashboard prototype.
3. Working interactive POS prototype.
4. Working interactive platform-admin prototype.
5. Dedicated shop profile pages.
6. Checkout and fulfilment workflow.
7. Sample data for all screens.
8. A list of incomplete or simulated functions.
9. A list of business decisions requiring approval.
10. A short walkthrough showing how to test the major user journeys.

Do not claim that real payments, Google reviews, inventory integrations, delivery tracking or settlements are working unless they are actually integrated and tested.

## Final instruction to the AI agent

Your first responsibility is to make the complete platform understandable through its user interfaces.

Think from four perspectives:

- A customer who wants to buy a birthday dress.
- A shop owner who wants to sell online without losing control of their business.
- A cashier who wants to bill customers quickly in a physical shop.
- A platform administrator who needs to manage multiple independent sellers.

Build the prototype so that a non-technical business owner can understand the entire concept by navigating the screens.

**Do not start full production development until the prototype and workflows are reviewed and approved.**

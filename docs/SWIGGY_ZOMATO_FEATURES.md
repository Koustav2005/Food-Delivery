# Swiggy / Zomato-Inspired Feature Plan

Companion to `FEATURES_ROADMAP.md`. Lists features to add so the app matches what customers expect from Swiggy and Zomato.
Status key: `[ ]` todo, `[~]` in progress, `[x]` done.

Priority: **P0** = core loop, **P1** = launch quality, **P2** = growth / later.

## Build Order (one by one)

| # | Feature | Priority | Status |
|---|---------|----------|--------|
| 1 | Item customization: variants + add-ons | P0 | [x] |
| 2 | Tip for delivery partner + delivery instructions | P0 | [x] |
| 3 | Sorting, filters, ETA on cards, dish search | P0 | [x] |
| 4 | Delivery OTP at handover | P0 | [x] |
| 5 | Customer order cancellation + refund rule | P0 | [ ] |
| 6 | Coupons with rules | P1 | [ ] |
| 7 | Dynamic delivery fee (distance, surge, free-delivery threshold) | P1 | [ ] |
| 8 | Favourites + one-tap reorder | P1 | [ ] |
| 9 | Photo reviews + review tags + restaurant review list | P1 | [ ] |
| 10 | Support tickets ("Report an issue") | P1 | [ ] |
| 11 | Restaurant: new-order alert sound + auto-reject timer | P1 | [ ] |
| 12 | Restaurant: stock auto-hide, busy-mode prep boost | P1 | [ ] |
| 13 | Restaurant analytics, KOT view, CSV menu upload | P1 | [ ] |
| 14 | Driver: incentives, weekly summary, batching | P2 | [ ] |
| 15 | Wallet / refund to credits | P2 | [ ] |
| 16 | Membership (Swiggy One / Zomato Gold style) | P2 | [ ] |
| 17 | Referral program | P2 | [ ] |
| 18 | Scheduled orders | P2 | [ ] |
| 19 | Group ordering (shared cart) | P2 | [ ] |
| 20 | Admin: zones, surge, fraud flags, support console, commission | P2 | [ ] |

---

## 1. Customer: Discovery and Ordering

### 1.1 Item customization (P0)
- Variants (half / full, small / medium / large) and add-ons (extra cheese), with required and optional choice groups (e.g. spice level).
- DB: `menu_item_variants`, `menu_addon_groups`, `menu_addons`; `order_item_options` snapshot table so past orders keep their prices.
- Restaurant dashboard: manage variants and add-ons per item.
- Customer: item sheet on tap, price updates live, cart lines keyed by item plus chosen options.

### 1.2 Tip and delivery instructions (P0)
- Tip chips (₹10 / 20 / 30 / custom) at checkout; passed to `driver_payouts`.
- Free-text instructions ("don't ring the bell") shown to restaurant and driver.
- DB: `orders.tip`, `orders.delivery_instructions`.

### 1.3 Sorting, filters, ETA, dish search (P0)
- Sort: rating, delivery time, cost for two, distance.
- Filter chips: Pure Veg, Rating 4.0+, Offers, Under 30 min, Open now.
- ETA on each card = prep time + distance-based travel time.
- Open / "closes soon" / "opens at" label from opening hours.
- Dish-level search across restaurants.
- Cuisine tile row above the list.
- Bestseller / Must-try badge from order counts.

### 1.4 Favourites and reorder (P1)
- Heart on restaurants and dishes; "Your favourites" tab.
- One-tap reorder from history; "Repeat last order" on home.
- DB: `customer_favourites`.

### 1.5 Scheduled orders (P2)
- Choose a delivery slot later today; dispatch fires at `scheduled_for - prep - travel`.

### 1.6 Group ordering (P2)
- Shared cart link; each participant adds items; one payer checks out.

---

## 2. Trust and Retention

### 2.1 Delivery OTP (P0)
- 4-digit OTP generated per order, shown to the customer; driver must enter it to mark DELIVERED.
- DB: `orders.delivery_otp`; check inside the deliver endpoint / trigger.

### 2.2 Customer cancellation + refund rule (P0)
- Cancel allowed in PLACED / ACCEPTED (before PREPARING); show the refund rule before confirming.
- Reuses the existing CANCELLED transition; add `cancelled_by`, `cancel_reason`.

### 2.3 Photo reviews and tags (P1)
- Rating tags ("Tasty", "Value for money", "On time"), optional photos (Supabase Storage).
- Review list on the restaurant page; restaurant can reply.
- DB: `review_photos`, `restaurant_ratings.tags`, `restaurant_ratings.reply`.

### 2.4 Support tickets (P1)
- "Report an issue" per order (missing item, wrong order, late, quality).
- DB: `support_tickets`, `support_messages`. Admin console to respond.

### 2.5 Wallet (P2)
- Refunds credit an in-app balance; usable at checkout.
- DB: `wallets`, `wallet_transactions`.

---

## 3. Pricing and Growth

### 3.1 Coupons with rules (P1)
- First-order only, minimum order value, restaurant-specific, max discount cap, per-user usage limit, validity window.
- DB: `coupons`, `coupon_redemptions`. Validate server-side (RPC or backend), never trust the client total.

### 3.2 Dynamic delivery fee (P1)
- Fee = base + per-km; surge multiplier for rain / peak; free-delivery threshold ("Add ₹40 more for free delivery").
- DB: `delivery_fee_rules`. Replace the hardcoded `DELIVERY_FEE` / `TAX_RATE` in `Checkout.jsx`.

### 3.3 Membership (P2)
- Subscription for free delivery + extra discounts. DB: `subscriptions`, plan table; fee rule checks membership.

### 3.4 Referral program (P2)
- Code per user; both sides get credit after the referee's first delivered order. DB: `referrals`.

### 3.5 Sponsored restaurants (P2)
- Promoted slot on home, managed by admin.

---

## 4. Restaurant Portal

- **New-order alert** with sound and a visual flash; **auto-reject timer** so unanswered orders do not hang (P1).
- **Per-item stock** with "out of stock until tomorrow" auto-hide (P1).
- **Busy mode**: raise customer-facing ETA when open orders exceed a threshold (P1).
- **Analytics**: top items, peak hours, repeat-customer rate, rating trend (P1).
- **KOT view**: kitchen order ticket layout, printable (P1).
- **Menu bulk upload** via CSV / Excel (P1).
- **Opening hours per day** with breaks, and multiple outlets per owner (P2).
- Menu item images via Supabase Storage (P0, carried over from the main roadmap).

## 5. Driver Portal

- **Incentives**: "Do 10 deliveries today, earn ₹200 extra" (P2). DB: `driver_incentives`.
- **Weekly earnings summary** and instant cash-out option (P2).
- **Order batching**: two nearby orders in one trip; the dispatch engine already caps drivers at two active orders (P2).
- **Demand heatmap** and shift scheduler (P2).

## 6. Admin and Operations (P2)

- Delivery zones and per-zone fees; surge controls.
- Fraud / abuse flags: repeated cancellations, COD refusals, coupon abuse.
- Support console for tickets.
- Commission configuration per restaurant.
- City launch toggles.

---

## Out of Scope (for now)
Dineout / table booking and Instamart-style grocery are separate products.

## Cross-cutting rules for every feature above
- Schema change goes in a **new numbered migration** (next free number is `0014`; `0013` = delivery OTP; `0012` = restaurant stats views; `0011` = tip + delivery instructions; `0009` = item customization, `0010` = driver order actions (renamed from the duplicate `0007`)).
- RLS policy for every new table.
- Price and total calculations are validated server-side.
- Add Vitest coverage for the new logic.

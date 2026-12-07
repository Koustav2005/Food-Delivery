# Food Delivery App — Feature Roadmap

Stack: React + Vite (frontend), Supabase (Postgres, Auth, RLS, Realtime), Node backend (placeholder).

## 1. Current State

| Area | Status |
|------|--------|
| Auth (sign up / sign in, 3 roles: customer, restaurant, driver) | Done (`pages/Auth`) |
| Database schema (restaurants, menu, orders, ratings, driver tables) | Done (migrations 0001–0007) |
| Restaurant dashboard (accept/reject, order status actions) | Partial (`pages/Restaurant`, migration 0006) |
| Driver portal (home, offers, active delivery, earnings, history, profile) | Partial / uncommitted (`pages/Driver`, migration 0007) |
| Customer app (browse, cart, checkout, tracking) | **Not started** |
| Admin / dispatcher | **Not started** |
| Backend service (`backend/`) | **Empty placeholder** |

## 2. Features To Be Added

Priority: **P0** = required for a working end-to-end order, **P1** = launch quality, **P2** = post-launch.

### 2.1 Customer Portal (P0)
- **Restaurant discovery**: list/search restaurants, filter by cuisine, rating, open now.
- **Menu browsing**: categories, items, veg/non-veg, availability from `menu_categories` / `menu_items`.
- **Cart**: add/remove/quantity, per-restaurant cart, price subtotal, persisted locally.
- **Address book**: CRUD on `customer_addresses`, default address, map pin.
- **Checkout**: delivery fee, taxes, promo code, order notes; creates `orders` + `order_items`.
- **Payments**: online payment gateway (Razorpay/Stripe) + cash on delivery; payment status on order.
- **Order tracking**: live status via Supabase Realtime on `orders` / `order_status_history`; driver location on map.
- **Order history & reorder**.
- **Ratings & reviews** (P1): write to `restaurant_ratings` and `driver_ratings` after delivery.
- **Customer profile** (P1): name, phone, saved addresses, logout.

### 2.2 Restaurant Portal (finish)
- **Menu management** (P0): CRUD categories/items, images, price, stock toggle.
- **Restaurant profile & hours** (P0): open/close toggle, opening hours, prep-time setting.
- **Order lifecycle** (P0): PLACED → ACCEPTED → PREPARING → READY with sound/visual new-order alert.
- **Dispatch to drivers** (P0): call the `dispatch` function from migration 0007 when order is READY.
- **Earnings & payout reports** (P1): daily/weekly totals, CSV export.
- **Reviews view** (P1): see and reply to ratings.
- **Offers/discounts** (P2).

### 2.3 Driver Portal (finish)
- **Online/offline toggle with session tracking** (`driver_online_sessions`).
- **Incoming offer** with countdown and accept/decline (`order_assignment_offers`).
- **Active delivery flow**: accept → picked up → delivered, with `OrderStatusStepper`.
- **Live location sharing** (P0): periodic GPS upload for customer tracking.
- **Navigation deep-link** to Google Maps (P1).
- **Earnings, history, payouts** (P1): backed by `driver_payouts`; auto row on DELIVERED.
- **Onboarding**: document upload + verification (`driver_documents`), bank details (`driver_bank_accounts`).
- **Delivery proof** (P2): photo or OTP at handover.

### 2.4 Admin / Dispatcher Portal (P1)
- New `admin` role and route.
- Approve restaurants and drivers (document verification).
- Monitor all live orders; manually reassign drivers; cancel/refund orders.
- Manage promo codes, delivery fee rules, service areas.
- Payout processing for restaurants and drivers.
- Platform analytics: orders/day, GMV, avg delivery time, ratings.

### 2.5 Backend Service (P1)
- Express (or Supabase Edge Functions) for work that must not run in the client:
  - Payment intent creation and gateway webhooks.
  - Auto-dispatch: pick nearest available driver, create offer, expire after timeout, retry next driver.
  - Scheduled jobs (offer expiry, payout batches).
  - Push/SMS/email notifications.
- Environment config, request validation, structured logging.

### 2.6 Cross-Cutting
- **Notifications** (P1): web push / FCM for new orders, offers, status changes.
- **Realtime** (P0): subscribe to order changes for all three roles.
- **Maps** (P0): Google Maps / Mapbox for address pick, tracking, routes.
- **Geo matching** (P1): PostGIS distance queries for nearest restaurants and drivers.
- **Security** (P0): review RLS on every table; never expose service-role key in the frontend; remove committed `frontend/.env` from git and rotate keys.
- **Testing** (P1): extend Vitest suites (auth tests already exist); add tests for driver/restaurant flows and SQL transition rules.
- **CI/CD** (P1): GitHub Actions for lint + test + build; deploy frontend (Vercel/Netlify), migrations via Supabase CLI.
- **UX** (P2): dark mode, i18n, PWA/installable app, accessibility pass.

## 3. Order Lifecycle (target)

```
PLACED -> ACCEPTED -> PREPARING -> READY -> DRIVER_ASSIGNED -> PICKED_UP -> DELIVERED
              \_______________ CANCELLED (allowed from any pre-pickup state) ______/
```
Transitions are enforced in Postgres triggers (migrations 0006, 0007); each change is logged in `order_status_history`.

## 4. Suggested Milestones

1. **M1 – Working order loop**: customer browse + cart + checkout (COD) → restaurant accepts → driver delivers.
2. **M2 – Live experience**: Realtime tracking, driver location, notifications.
3. **M3 – Payments & payouts**: gateway, restaurant/driver payouts, earnings reports.
4. **M4 – Operations**: admin portal, auto-dispatch, analytics.
5. **M5 – Polish**: ratings, promos, PWA, CI/CD, test coverage.

## 5. Open Questions
- Payment gateway choice and supported regions (INR assumed from UI copy).
- Auto-dispatch strategy: nearest-first vs. rating-weighted.
- Commission model for restaurants and delivery fee formula.
- Mobile apps vs. PWA only.

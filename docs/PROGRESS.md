# Progress Tracker

Single source of truth for what is done and what is left. Update this file at the end of every piece of work.
Feature specs live in `SWIGGY_ZOMATO_FEATURES.md` (the 20-item plan) and `FEATURES_ROADMAP.md` (original roadmap, **partly stale**: Customer, Admin and Backend already exist).

_Last updated: 2026-12-22 (after customer redesign)_

## Done (items from the Swiggy/Zomato plan)

| # | Feature | Where it lives |
|---|---------|----------------|
| 1 | Item customization (variants + add-ons) | migration `0009`; `lib/cartOptions.js`; `RestaurantMenu.jsx` (OptionSheet), `CartContext.jsx`, `Cart.jsx`, `Checkout.jsx`; restaurant `OptionsEditor` in `RestaurantDashboard.jsx` |
| 2 | Tip + delivery instructions | migration `0011`; `lib/checkoutMath.js`; `Checkout.jsx`; shown in `ActiveDelivery.jsx` and restaurant order card |
| 3 | Discovery: cuisine tiles, filters, sorting, ETA, dish search, bestseller badge | migration `0012` (views `restaurant_stats`, `menu_item_popularity`); `lib/restaurantDiscovery.js`; `RestaurantList.jsx` |
| 4 | Delivery OTP at handover | migration `0013` (`order_delivery_otps`, `complete_delivery()`); `lib/otp.js`; `ActiveDelivery.jsx`, `OrderTracking.jsx`; backend `/orders/:id/deliver` |

## Visual redesign (frontend polish track)

| Screen group | Status |
|---|---|
| Customer app | **Done**, checked in a static preview |
| Auth / sign-in | **Done**, checked in the built app. Roles take lid colours: customer teal `#0B5C5E`, restaurant ink-blue `#3B4E8C`, driver brick `#B5452B` |
| Restaurant dashboard (`rd-`) | **Done** (tokens, flat buttons/cards, fonts), **not visually checked** (needs login) |
| Driver portal (Tailwind) | **Done**, **not visually checked**. Palette renamed `violet`->`brand`, `fuchsia`->`accent` and defined in `@theme` in `Driver/driver.css`; gradients/shadows removed |
| Admin dashboard (`ad-`) | **Done**, **not visually checked** |

Design system (customer app, tokens at top of `pages/Customer/CustomerDashboard.css`): enamel teal `#0B5C5E` (actions), ink `#12262B`, marigold `#F2B01E` (small accents only), steel greys `#EEF1F0` page / `#D9DFDE` borders. Fonts: Bricolage Grotesque (headings, prices) + Hanken Grotesk (body), loaded in `frontend/index.html`. Radii: 6px controls, 12px panels, pill chips. Flat: no gradients, no shadows. Money blocks use dashed "bill" rules. The one bold element is the restaurant **lid** (`.cd-restaurant-thumb`, colour via `--lid`). Mobile: bottom tab bar (`.cd-tabbar`) under 720px, top nav above. Icons in `pages/Customer/icons.jsx`.
Fonts are set once as `--sans` / `--heading` in `src/index.css`. Old unused `Driver/DriverDashboard.jsx` + `.css` were NOT restyled (delete candidates). Gotchas: base element rules use `:where(.cd-app)` so component classes always win; keep that when adding styles. The customer UI was only checked in a static preview (can't sign in from here), so check it in the real app.

Other fixes done along the way: merge conflicts in `App.jsx` / `package-lock.json` resolved (drivers now use `DriverPortal`), 5 lint errors in `AuthPage.jsx` fixed, `frontend/.env` untracked and gitignored, duplicate migration `0007` renamed to `0010`.

## To do (in build order)

| # | Feature | Priority |
|---|---------|----------|
| 5 | Customer order cancellation + refund rule | P0 |
| 6 | Coupons with rules (also adds the "Offers" filter chip from #3) | P1 |
| 7 | Dynamic delivery fee (replaces hardcoded `DELIVERY_FEE` / `TAX_RATE` in `Checkout.jsx`) | P1 |
| 8 | Favourites + one-tap reorder | P1 |
| 9 | Photo reviews + tags + restaurant review list | P1 |
| 10 | Support tickets ("Report an issue") | P1 |
| 11 | Restaurant: new-order alert sound + auto-reject timer | P1 |
| 12 | Restaurant: stock auto-hide, busy-mode prep boost | P1 |
| 13 | Restaurant analytics, KOT view, CSV menu upload | P1 |
| 14-20 | Driver incentives, wallet, membership, referrals, scheduled orders, group ordering, admin tools | P2 |

Also still open from the original roadmap: real payment gateway (online pay is simulated), real driver GPS (tracking is a simulated straight line), opening hours + "closes soon" label, menu images, driver onboarding/document upload UI, notifications, CI/CD, PostGIS.

## SQL the user must run in the Supabase SQL editor (in this order)

The user applies migrations by hand. Unknown which are already applied: **ask before assuming**.

`0009_item_customization` -> `0010_driver_order_actions` -> `0011_tip_and_delivery_instructions` -> `0012_restaurant_stats` -> `0013_delivery_otp`
(`0001`-`0008` predate this work. `0007_geo_and_admin` and `0008_assignment_function` are committed.) Next free number: **`0014`**.

## Known issues / decisions

- Totals and prices are computed in the browser and trusted by the DB. Add server-side validation when building #6 / #7.
- Backend routes (`/orders/:id/pickup`, `/deliver`, `/offers/*`) take `driverId` from the request body with **no authentication**. Needs Supabase JWT verification.
- `frontend/.env` is in git history: Supabase keys must be rotated (user's job).
- `frontend/src/pages/Driver/DriverDashboard.jsx` is unused (replaced by `DriverPortal`) and can no longer mark orders delivered. Safe to delete; user has not asked yet.
- A git `autostash` entry (`stash@{0}`) exists; may hold user work. Do not drop without asking.
- ETA is estimated: prep time + travel at 25 km/h + 5 min buffer. Distance is straight-line from the customer's default address.

## Working conventions

- New schema = new numbered migration in `supabase/migrations/`, with RLS for every new table.
- Put logic in pure helpers under `frontend/src/lib/` with Vitest tests next to them.
- Before calling anything done: `npx eslint .`, `npx vitest run`, `npx vite build` in `frontend/` (all currently clean: 56 tests passing).
- Customer UI classes are prefixed `cd-`, restaurant `rd-`, driver uses Tailwind (`dp-`).

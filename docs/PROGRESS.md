# Progress Tracker

Single source of truth for what is done and what is left. Update this file at the end of every piece of work.
Feature specs live in `SWIGGY_ZOMATO_FEATURES.md` (the 20-item plan) and `FEATURES_ROADMAP.md` (original roadmap, **partly stale**: Customer, Admin and Backend already exist).

_Last updated: 2026-12-28 (driver offer notification fix)_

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

## Driver offer notifications (fixed 2026-12-28, not yet tried against the live app)

- Migration `0017`: offered drivers can read the order; assigned driver can read the drop-off address and customer contact.
- Backend: a 5s dispatch loop expires offers and dispatches `READY` orders from the database (no in-memory timers).
- Driver app: `useDriverDispatch.js` runs in `DriverPortal` so offers arrive on every tab; socket rejoins on reconnect; sound/vibration/notification in `lib/offerAlert.js`.
- Only drivers who pinged their location in the last 2 minutes get offers; offers rotate through all of them.
- Not done: push notifications when the app is closed (needs a service worker + Web Push, and HTTPS).

## Delivery and tracking screens (redesigned 2026-12-28, not yet checked against live data)

- Partner: full-screen map + sheet, directions, item checklist, slide to confirm pickup, delivery code (`ActiveDelivery.jsx`).
- Customer: arrival time banner, live map, partner card, delivery code, 4-stage timeline (`OrderTracking.jsx`).
- Times are simulated from the marker position (`lib/tripEta.js`); each leg takes 60s. Run migration `0018` for the partner card.

## Brand colours (2026-12-28, replaces the palettes described above)

Flame `#e4470c` (actions), pine `#0f3d2e` (headers, banners), mango `#ffb414`, lime `#c6f432`, ink `#14241d`, page `#f9faf6`. Defined at the top of `frontend/src/index.css`; a few JSX/SVG colours are still literal. User rejected teal, amber+indigo and berry pink (too girly).

## Zomato-style redesign of all portals (2026-12-29, checked only with sample data)

- Customer: photo-first cards, cuisine circles, menu with veg filter and ADD on the picture, sticky cart bar. `CustomerDashboard.css` was rewritten; the old design-system notes above no longer apply.
- `shared/FoodArt.jsx`: placeholder artwork until restaurants upload photos.
- Partner: compact header, today's earnings, `driver.css` rewritten. Restaurant: order board by stage. Admin: header fixes.
- Sign-in page still shows made-up figures (12,000+ restaurants, 4.6 rating); replace before launch.

## Ratings display fix (2026-12-29)

- `driver_ratings`/`restaurant_ratings` are unique per order, so embedded selects return an object, not an array. Partner History showed "Not rated" because of this.
- Restaurant dashboard now shows its average and each order's rating. A failed rating insert shows an error.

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
(`0001`-`0008` predate this work. `0007_geo_and_admin` and `0008_assignment_function` are committed.) Also pending: `0014_food_image_storage`, `0015_realtime_order_updates`, `0016_repair_accepted_driver_assignments`, `0017_driver_offer_visibility`. Also `0018_customer_order_rider`. Next free number: **`0019`**.

## Known issues / decisions

- `respondToOffer` (`/offers/:id/respond`) is unused by the app and would be rejected by the driver transition trigger (no `auth.uid()` under the service role).
- Simulated trip: the backend loop (`syncTrips`) moves the assigned driver to the restaurant, then to the customer after pickup. Driver and customer see it on a map.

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

## Docker and AWS (2026-12-29)

Two containers (Nginx + Node) on EC2 via ECR; see `DEPLOYMENT.md`. Images built and run locally 2026-12-29 (healthy, routing, WebSockets, Supabase read, restart and crash recovery OK); signed-in flows not yet checked. Nothing created on AWS; CLI installed, not signed in. Local URL: http://localhost:8088 (8080 is taken on this PC). Next: add authentication to the backend API and sockets before public use.

## Restaurant analytics (2026-12-29)

New Analytics tab: `pages/Restaurant/Analytics*.jsx`, maths in `lib/restaurantAnalytics.js` (tested), hand-drawn SVG, no chart library. Sales = food subtotal of delivered orders. Checked with sample data only. Not yet committed or redeployed.

## AI features (2026-12-29)

OpenRouter (plain `fetch`, `openrouter/free` only, paid model IDs ignored, `backend/src/ai`, `routes/ai.js`), plus local models needing no key. User now wants OpenRouter (after Gemini, OpenAI, Groq and Claude). All `/ai` routes check the Supabase token, role and rate limit. Tested with a stand-in SDK and database; not yet with a real key or real data. Older `/orders` and `/offers` routes still have no sign-in check. Menu scan needs no key: PaddleOCR (`@gutenye/ocr-node`, backend image now `node:24-slim`), own small cleaning model (`menuModel.js`), veg rules that ask when unsure (`vegRules.js`), photo and description from Wikimedia/Openverse, reviewed as cards.

## Dish sheet, driver extras and meal follow-ups (2026-12-29)

Customer: dish detail sheet (`DishSheet.jsx`, `?dish=<id>` opens it), new "Picked for you" panel, replace-cart pop-up (`addItem`/`addMany` are now async). Meal planner keeps "other options" follow-ups. Driver: daily earnings goal (`lib/driverGoal.js`, stored on the device) and ready-made messages to the customer, shown on the tracking page (`routes/messages.js`, `POST`/`GET /orders/:id/messages`, signed-in; held in backend memory, so a restart clears them). `frontend/.env` now points to `localhost:4000`. Not committed; driver messages not yet tried signed in.

Driver celebration sheet after a delivery (`DeliveredSheet.jsx`, original SVG in `DeliveryScene.jsx`); not yet tried in a real delivery.
Customer arrival sheet on the tracking page (`ArrivedSheet.jsx`, `MealScene.jsx`), shown once, within 30 min of delivery.
Driver portal restyle: skyline header (`HeroScene.jsx`), Today card with goal ring, 7-day chart on Earnings. History and Profile only got the new header and tab bar.
Payouts turn PAID 5 s after delivery (`backend/src/payouts.js`, status only, no money moves; pending rows older than 10 min untouched). Needs the backend running.

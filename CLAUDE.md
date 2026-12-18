@AGENTS.md

# Ondo — ondoclub.com

Ondo is a soup-first food brand in Mexico City. We sell frozen, seasonal soups in 500 ml pouches,
delivered to customers' homes. Founders: Ana and Omar. Site language: Spanish (es-MX) first, English second.

This file has three parts. Part 1 is how to work. Part 2 is what the code does today (verified).
Part 3 is where we are going: it is NOT built. Never treat Part 3 as a description of the code.

## 1. HOW WE WORK

### Approval and deploys

* Always start by reading the relevant code and proposing a short plan. Wait for approval before editing.
* Money and logistics changes go on a branch and wait for Omar's approval before merging to main.
  That means anything touching checkout, pricing, discounts, Stripe, the cart or delivery logic,
  including these JSON fields: `price`, `stripePriceId` (products.json); `cartDiscount*`, `shipping*`,
  `productId*`, `amount*` (settings.json); anything in deliveryZones.json.
* Content-only edits (copy, images, product text in JSON) may go straight to main.
  `npm run lint` and `npm run build` must pass before any push.
* This replaces the 27 Oct 2026 "push anything to main" note; docs/CONTEXTO-CLAUDE-DUENO.md §2.2 says the same.
* Use Stripe TEST keys for all development. Never touch live keys.
* Keep changes small and reviewable. Explain what you changed in plain language at the end.

### Facts and copy

* Never invent facts: ingredients, allergens, shelf life, heating times, testimonials, prices, delivery
  zones. If a fact is missing, use a visible placeholder like [TIEMPO DE CALENTADO] and list it in your summary.
* Subscriptions are sold by price per soup, never by a savings percentage (decision 28 Oct 2026).
  The site says "desde $90 por sopa" (every 2 weeks, 10 soups: $5400 / 60 soups). If an `amount*`
  changes, update that copy too. The funnel calculates each plan's price per soup in `App.tsx`.
  The site shows no discount percentages, except the welcome pop-up's 10% (Omar, 17 Dec 2026).
* All customer-facing Spanish must have correct accents (tú, más, métete, decides) and use "tú".
* Mobile first: design and test at 390px width first, then desktop.
* Accessibility: real <button>/<a> elements, labels on inputs, touch targets ≥ 44px, text contrast ≥ 4.5:1.

### Brand

* Colors: cream background #EEEDD9, card #FFFDF6, ink #1F2E14, deep green #2E4419, mid green #3E5A22,
  olive #6B8E3A (large text/graphics only), brand orange #E8711F (logo/accents),
  CTA orange #C2531A with white text (passes contrast), light orange #F7A35C.
* Type: geometric bold display for headings (current brand font, or Outfit 700–800 as fallback),
  clean sans for body (Inter or current body font).
* Voice: warm, playful, "apapacho". Playful in headlines; literal and clear on buttons
  ("Agregar", "Escoge tu caja", "Pagar $475" — never vague CTAs like "¡Apapáchate!").
* Food photography: always show the plated, cooked soup as the main image. Pouch photos are secondary.

### Reference

* Design mockups (mobile) live in docs/mockups: home-*.png, producto.png, carrito.png, bienvenida.png.
  Desktop mockups (home, producto, carrito, bienvenida): docs/mockups/desktop/ondo-mockups-desktop.pdf,
  with the same caveat: some copy and rules in them are outdated (e.g. "Envío gratis desde 7 sopas", "Más pedida").
  They show layout and intent, not exact pixels. Where a mockup and a written spec disagree, the written
  spec wins. Use the site's existing fonts, colors and components, not the mockups' stand-ins.
  bienvenida.png says "15% menos": that is outdated. The welcome offer is ONDOFIRST, 10% (owner, 28 Oct 2026).
  carrito.png shows "Meses sin intereses" (skipped for now) and a 7-soup marker (free shipping is now by amount, see Part 2).
* WhatsApp: +52 55 8525 9797 · Email: ondocdmx@gmail.com

## 2. CURRENT STATE (verified in the code, 27 Oct 2026)

Where things live:

* Soup prices: per product in `src/content/products.json`: `price` is what the cart shows AND charges (sent
  as `price_data` since Phase 1.3). `stripePriceId` (live) is only used to find the soup's Stripe Product, so
  sales roll up per soup; `stripeTestProductId` is the test-mode Product (`scripts/stripe-test-catalog.mjs`).
  $125 vegetarian/vegan, $150 meat/fish, Ondo Box (5 soups) $600, Caja veggie (5 soups) $550.
  A product with no `stripePriceId` (the Caja veggie) names its live Product directly in `stripeProductId`.
* Pricing engine (Phase 1.1, 28 Oct 2026): `priceCart()` in `src/commerce/priceCart.ts` is the ONLY place
  that calculates the cart's subtotal, discount, shipping and total (in centavos). The cart UI and
  `api/create-cart-checkout.ts` both call it. `src/commerce/config.ts` reads the rules from the JSON files
  (no separate config file). Tests: `npm test` (`src/commerce/priceCart.test.ts`, `tests/`).
  The browser sends only product `_id`s and quantities; the server looks up prices in products.json.
* Shipping: `shippingPrice` ($50) in `settings.json`, sent to Stripe as a shipping option (no Price ID since Phase 1.2).
  Free when the cart subtotal before discounts reaches `freeShippingMinAmount` ($725, owner decision 28 Oct 2026):
  6 veggie soups, 5 meat soups. Any box + at least 1 individual soup also ships free (`freeShippingBoxPlusSoup`,
  owner 17 Dec 2026, so the $550 Caja veggie + a $125 soup qualifies; `free_shipping_reason` `boxPlusSoup`).
  A box alone pays shipping (owner, confirmed 30 Oct 2026); box cards and pages say "+ envío, o gratis si agregas 1 sopa". The free-shipping zone is not checked on the server yet.
  "Te falta poco" prompts (`cartNudge()` + `nudgeMessage()`): 1 soup from free shipping, or 1–3 soups from a free soup;
  shown above the grid and in the "Agregada" toast. The cart suggests up to 5 soups not yet in it (tap = +1) while it
  has fewer than 4 different soups, until it has 5 (`cartSuggestions()` in `src/components/shop/shopList.ts`).
* No pickup (owner decision 28 Oct 2026): Ondo does not do pickups, and the site has no pickup option.
  Orders are saved with `delivery_type: home_delivery` and `free_shipping_reason` (`minAmount` or empty).
* Discounts ("Lleva 11, paga 10", replaced the 20%; approved by Omar and merged to main 16 Dec 2026): `cartFreeSoupEvery` (11) in `settings.json`. For every 11 items, the cheapest individual
  soup is free (floor(items / 11), always the cheapest ones). The box counts as 1 item toward the 11 but is never the
  free one. Shown in pesos ("Sopa de regalo −$125"), never as a %. The server creates an amount-off Stripe coupon
  (`api/_lib/catalog.ts`, id `ondo_free_soup_<cents>_<hash>`) that applies to individual soups only. Nudge from 8 to 10
  items: "Agrega X sopas más y una va por nuestra cuenta". `cartDiscount*` keys are gone.
* Welcome pop-up (approved by Omar and merged to main 17 Dec 2026): `src/components/WelcomePopup.tsx` shows after
  10 s or half a page (not on gift activation or /privacidad, not while the cart or a payment pop-up is open).
  Closing it hides it for that visit (sessionStorage) and leaves a "Reclama 10%" button bottom-left that reopens it
  (hidden on product pages and while the "Agregada" toast shows); asking for a code or coming back from any payment
  (`session_id` in the URL) hides it for good (localStorage `ondo_welcome_done`). `api/welcome-code.ts` emails a
  personal code `ONDOFIRST-XXXXX` (HMAC of the email, so one code per email; `api/_lib/welcome.ts`): Stripe promotion
  code on coupon `ondo_bienvenida_10` (created by the server, 10%, once), 1 use, expires after `welcomeCodeDays` (30).
  No code if the email already paid (completed Checkout Session) or its code was used/expired; same answer either
  way, and the code is never shown on screen. Sheet tab "Bienvenida" + Clientes; the webhook marks it "usado".
  Copy: settings.json → `welcomePopup`. Omar deleted the shared `ONDOFIRST` code in live Stripe (17 Dec 2026).
* Privacy notice: `/privacidad` (`src/components/PrivacyPage.tsx`, text in `src/content/privacy.json`), linked in the
  footer and the pop-up. Filled in with Omar's details (17 Dec 2026: responsible Ana Morray, Real de la Romita 26,
  Roma Norte, 06700; Ondo issues facturas; no delivery company). Still needs a lawyer's review.
* Promo codes: when no volume discount applies, the cart checkout shows Stripe's promo-code field.
  The subscription checkout always shows it. The shared code `ONDOFIRST` (28 Oct 2026, coupon `ggW569cH`) was
  deleted by Omar on 17 Dec 2026; the welcome offer is now the personal `ONDOFIRST-XXXXX` codes (above). Promo codes
  work wherever the code field shows (carts without a free soup, subscriptions) and can't stack with the free soup. `welcomeCode`/`welcomePercent` in settings.json mirror it
  for `priceCart()`, but the cart has no code field yet: Stripe applies ONDOFIRST on its own page. Since Phase 1.2
  shipping is a Stripe shipping option, so coupons (ONDOFIRST included) no longer discount it. The site doesn't advertise it yet. Stripe's first-order check doesn't
  catch a returning customer with a new email; stricter enforcement is Phase 4.
* Cart (Phase 1.2, `src/components/CartDrawer.tsx`): one screen with the soups, the benefits bar, the delivery
  block (date, slot, postal code) and "Pagar $X" straight to Stripe. Cart, slot and postal code are saved in
  localStorage (`ondo_cart`, `ondo_cart_slot`, `ondo_cart_postal`). Each line has −/+ and a trash button (removes the line). Cart thumbnails use `platedImage` (products.json).
* Postal codes: `src/content/deliveryZones.json` → `allowedPostalCodes`, 28 codes (30 Oct 2026: 03120, which does not exist, and a duplicate 06030 removed; 03020 and 03100 added). Checked live in the cart
  (no pop-up before adding to cart any more) and again on the server. Out of zone: no checkout, a WhatsApp
  button, and an optional email; the postal code (and email) become a lead in Google Sheets. The subscription
  funnel keeps its own postal-code step.
  Every postal code typed on the site (cart, soupscripción, gift, activation) is logged by `usePostalLog()`
  → `api/log-postal.ts` → sheet tab "Códigos postales" (one row per code: in zone, times, origin, first/last seen;
  "Veces" needs Apps Script v2.1). Only the code, no personal data.
* Delivery calendar (owner, 17 Dec 2026): `deliveryDays` (monday, wednesday, friday), `deliveryClosedDates`
  (year-end break: nothing between 18 Dec and 3 Jan except `deliveryExtraDates` 29 Dec), `deliverySlots`
  (10–14 h, 14–18 h) and `orderCutoff` (1 day before, 23:59, Mexico City) in settings.json, computed by
  `src/commerce/delivery.ts` (`isDeliveryDay()`) for the cart, the funnel and the server. The cart customer
  picks one of the next `cartDeliveryChoices` (3) delivery days and a slot. Soupscribers do NOT pick a day:
  their first delivery is the next delivery day; gift recipients pick at activation. `deliveryNotice`
  (settings.json, shown above the announcement bar until `showUntil`) announces the break. The server
  re-checks slot, postal code and date (409 if the cutoff passed or the date is no longer offered) and saves `delivery_date`, `delivery_slot`,
  `delivery_postal`, `discount_type` on the Checkout Session and the PaymentIntent. Stripe collects the address.
* Cart checkout (`api/create-cart-checkout.ts`): Stripe in Spanish (`es-419`), card only (Apple/Google Pay come
  with card if enabled in the Dashboard), shipping as a shipping option "Entrega lunes 4 de enero, 10–14 h".
  `price_data` lines (Phase 1.3). OXXO (1-day voucher) is built but off: `oxxoEnabled` in settings.json; turn it
  on only after the checklist in `docs/checkout.md` §7. Setup and test-mode testing: `docs/checkout.md`.
* Success page: `api/checkout-summary.ts` reads the order from Stripe (no personal data) for the Spanish
  confirmation pop-up (`src/components/OrderSuccess.tsx`).
* Subscriptions (`api/create-checkout-session.ts`): six Stripe Price IDs (`productId*`) and the price shown
  for 3 months (`amount*`) in `settings.json`. Every 2 weeks = 6 deliveries in 3 months; monthly = 3.
  Price per soup: monthly 4/6/10 = $106.25 / $100 / $95; every 2 weeks 4/6/10 = $100 / $95.83 / $90.
  Billing (owner, 28 Oct 2026): every plan renews automatically every 3 months and charges the card each
  time. There is no one-time 3-month plan today. Recurring plans can't be paid by transfer or OXXO.
* New soupscription and gifts (tested in Stripe test mode on the preview; approved by Omar and merged to main
  16 Dec 2026; live needs the setup in `docs/checkout.md` §3–§4): `/soupscripciones` → `api/create-subscription-checkout.ts` charges `subscriptionPlans` every
  month on the day of purchase (owner, 17 Dec 2026; `recurring: month`, no Price IDs; none were sold
  under the old 4-week billing; 4-soup plans add a recurring "Envío" line; promo codes allowed).
  Gifts last 1 or 2 months (`giftOptions.months`, owner 18 Dec 2026; 3-month gifts already sold still activate).
  Step 3 has two buttons like step 4, "Ondo escoge" selected by default (Ondo confirms the order with the customer); "Yo escojo" opens the
  list. The buyer picks the first delivery's soups (or "Ondo escoge"), checked on the server and saved as
  `first_soups` metadata; later deliveries are picked with Ondo over WhatsApp. Gift recipients pick only their first
  delivery at activation (`src/components/club/SoupPicker.tsx`, shared).
  `/regala` → `api/create-gift-checkout.ts`: one payment of plan × months, no promo codes, creates the gift code
  (`SOPA-XXXXXX`) and stores it with the gift details in the Checkout Session and PaymentIntent metadata (`kind: gift`).
  Products: `settings.json` → `clubStripeProducts` (live `subscription`/`gift` created by Omar, Dec 2026;
  test IDs from `scripts/stripe-test-club.mjs`). Thank-you screens read `api/club-summary.ts`.
  After payment (`api/stripe-webhook.ts` + `api/_lib/clubRecords.ts`, Apps Script v2 in `docs/apps-script/pedidos.gs`):
  a paid gift → "Regalos" row, buyer in "Clientes", gift card email with QR to the buyer (`api/_lib/giftEmail.ts`) and a
  notice to `reviewEmail`. A new soupscripción → "Soupscripciones" row, one "Pedidos" row per delivery of the first
  charge, notice to Ondo; its delivery details are copied to the subscription metadata (`ship_*`). `invoice.paid`
  (`subscription_cycle`) adds the next charge's deliveries; `customer.subscription.deleted` marks it cancelled.
  Old subscriptions (no `metadata.kind`) are ignored. `/regala/activar` → `api/gift.ts`: GET looks the code up with
  Stripe search (up to ~1 min lag), POST activates it once (Pedidos rows for every delivery, then PaymentIntent
  `gift_status=activado`). Activation closes `giftOptions.activationDays` (60) after payment (PaymentIntent `created`):
  the page says it expired and shows a WhatsApp button; Ondo decides exceptions by hand. Gift terms also say all
  deliveries happen within 6 months of activation (stated, not enforced). In test mode `SOPA-PRUEBA` is a sample gift that writes nothing.
  Preview (sk_test_) writes to the REAL sheet: in test mode every row is marked (`Estado`/`Origen` start with
  "PRUEBA · ", cart order names with "[Prueba]") and email subjects start with "[Prueba]" (`api/_lib/sheet.ts`).
* "Solo suscriptores" soups (`onlySubscriptions` in products.json) can't be added to the cart: the
  button opens the subscription funnel instead. Keep it that way.
* Orders (Phase 1.3): `api/stripe-webhook.ts` records each cart order in the "Pedidos" Google Sheet via the Apps
  Script in `docs/apps-script/pedidos.gs` (env `ORDERS_WEBHOOK_URL`, `ORDERS_WEBHOOK_TOKEN`, `STRIPE_WEBHOOK_SECRET`).
  Card → `pagado`; OXXO → `pendiente_oxxo`, then `pagado` or `oxxo_no_pagado`. Only `pagado` rows are delivered.
  Manual review (one email to `reviewEmail`, ondocdmx@gmail.com) when Stripe's postal code differs from the
  cart's, is out of zone, or OXXO is confirmed after the cutoff. Idempotent (PaymentIntent metadata
  `ondo_order_status` + one row per session). Subscriptions are still read in the Stripe Dashboard.

* Homepage (Phase 3, 30 Oct 2026): `src/components/home/` in the order Omar set (announcement bar, header,
  hero, Así de fácil, Empieza aquí (box), Las favoritas (6 soups), ¿Por qué congelada?, testimonials, Tres formas,
  Desde el huerto, Ana y Omar, FAQ, footer). Copy: `home*` keys in settings.json, with `{tokens}` filled from config
  (`src/components/home/homeCopy.ts`); FAQ in `src/content/faq.json`; testimonials in `src/content/testimonials.json`
  (empty list = section hidden). Full catalog with filters: `/tienda` (`/sopas` and `/#shop` redirect there).
  No loading screen. Home photos: `public/images/home/` (`node scripts/build-home-images.mjs`).
* Boxes (17 Dec 2026): Ondo box ($600) and Caja veggie ($550: calabaza dahl, mega verde, pro-gazpacho, coliflor
  avellanada, berenjena y lenteja; `/sopas/caja-veggie`). Every `isBox` product shows in a carousel
  (`src/components/shop/BoxCarousel.tsx`) with "Regala sopa" as the last card: home "Empieza aquí" and the top of
  /tienda (unfiltered). Swipe on mobile, arrows on desktop. It advances by itself every 4 s (pauses on hover/focus,
  stops for good once the visitor moves it, never runs with reduced motion).
* The gift option ("Regala sopa"): the home card links to `/regala` (see the soupscription and gifts bullet above).

Do not change how prominent subscriptions are on the site until Omar asks in a specific Phase 5 task.
(Phase 3 removed the subscription marquee and manifesto at Omar's request; subscriptions now live in
"Tres formas de Ondo", the header and under the /tienda grid.)

## 3. TARGET STATE (NOT built yet)

Do not assume any of this exists, and do not refactor toward it unless Omar asks in a specific task.

Rules:

* Caja de bienvenida (5-soup box): $600 MXN + shipping (owner, 28 Oct 2026, confirmed 30 Oct: the box alone does NOT ship free).
* Shipping: $50 MXN. Free when the subtotal before discounts is $725 or more (box + 1 soup, 6 veggie or
  5 meat soups). The shop shows "free shipping" hints when one more soup would get there.
* "Lleva 11, paga 10" (Dec 2026, replaces the 20%): for every 11 items, the cheapest soup is free.
  The box counts as 1 item toward the 11 and is never the free one.
* Welcome offer (Phase 4): code ONDOFIRST, 10% off the customer's first order. Allowed on one-time orders
  and on subscriptions. Not allowed for a returning customer, e.g. someone who cancels a subscription
  and signs up again to reuse it. How "first order" is enforced is decided in the Phase 4 build.
  It applies to the box too (e.g. a first order that is just one box).
  It combines with free shipping (free shipping is not a discount).
* Only ONE discount per order. If an order gets a free soup (11+ items), ONDOFIRST does not apply.
* All free shipping applies only inside the delivery zone.
* Delivery: built (see Part 2, delivery calendar). Mon/Wed/Fri is a test of 3 days a week from 4 Jan 2027.

Earmarked for the next session (owner, 17 Dec 2026; NOT built):

* Later: automated customer emails, delivery reminders / "Tu próxima entrega" page, a renewal test, old-funnel
  subscribers. WhatsApp automation is skipped for now.

Decisions already made:

* Stripe, one-time orders (approved 28 Oct 2026): send prices at checkout (`price_data` in the Checkout
  Session line items), calculated on the server from products.json, never from prices sent by the
  browser. Each line points at the soup's existing Stripe Product (`price_data.product`), so sales keep
  rolling up per soup in Stripe's reports. Test mode uses its own copy of the catalog, with the IDs
  chosen by an environment variable. Coupons (e.g. the free-soup coupon) are created by the server in each mode.
  Subscriptions keep their Price IDs until Phase 5.
* Business rules live in the existing `settings.json`, `products.json` and `deliveryZones.json`.
  Do not create a new config file.
* No pickup (owner, 28 Oct 2026). Don't add pickup back unless Omar asks.
* Stripe webhook (approved 28 Oct 2026): record every paid order (with its delivery date) somewhere the
  team can read, e.g. a Google Sheet, and keep a record of past buyers (needed to enforce ONDOFIRST).
* Gift option (coming): a one-time 3-month plan, paid once, that anyone can buy, including for themselves.
* Outside the zone: no checkout. Keep lead capture and add a WhatsApp button.
* Subscriptions keep their Price IDs and checkout until Phase 5. ONDOFIRST may be used on them.
* The promo-code field stays (cart without volume discount; subscription checkout always).
* Stripe reporting: not used today, but will be as orders grow. Sales should keep rolling up under
  the catalog products in Stripe.

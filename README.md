# NutriChef

Lagos food app: customers order from verified home chefs and Fruit & Blend vendors, riders
deliver, and licensed dietitians consult by chat. This repository replaces the earlier Base44
build with a Next.js app on Supabase.

## Stack

- **Next.js 16** (App Router, TypeScript, Tailwind CSS 4), hosted on Vercel.
- **Supabase**: Postgres with row-level security, Auth, Storage. Project ref `lkxpbjbccjfavatngbgu` (eu-west-1).
- **lucide-react** icons, Plus Jakarta Sans. Design tokens live in `src/app/globals.css`.
- Later phases: Monnify for payments (with webhook), the Claude API for Nutri and meal plans.

## Run it

```bash
npm install
cp .env.example .env.local   # fill in the publishable key (and the secret key for server code)
npm run dev                   # http://localhost:3000
npm test                      # unit tests
```

`npm run build`, `npm run lint` and `npm test` must pass before merging.

## Layout

| Path | What it is |
| --- | --- |
| `src/app/` | Pages (App Router). |
| `src/proxy.ts` | Refreshes the Supabase sign-in cookie on each request (Next.js 16 replaced `middleware.ts` with `proxy.ts`). |
| `src/lib/supabase/client.ts` | Supabase client for Client Components (acts as the signed-in user). |
| `src/lib/supabase/server.ts` | Supabase client for Server Components and Server Actions (acts as the signed-in user). |
| `src/lib/supabase/admin.ts` | Service-role client. Bypasses row-level security: server code only, after checking who is asking. |
| `src/lib/supabase/database.types.ts` | Types generated from the database. Regenerate after every migration. |
| `src/components/customer/` | Customer screens' building blocks: Home, Explore and chef storefront views, chef and dish cards, food photos. |
| `src/lib/marketplace/` | Customer reads of verified chefs, menus and reviews (`queries.ts`), and display helpers. |
| `src/lib/cart/` | The cart: stored lines (`core.ts`), reading and saving (`server.ts`), the add-to-cart Server Action (`actions.ts`). |
| `supabase/migrations/` | The database schema, in order. |
| `supabase/tests/rls_check.sql` | Access-rule check (see below). |

## Sign-in and roles

**One login per person.** Everyone is a customer; chef, Fruit & Blend vendor, rider and dietitian are
added when an application is approved, and admin is granted by a super admin.

| Piece | Where |
| --- | --- |
| Sign-in screen (6-digit code; phone, email or Google) | `src/app/(public)/sign-in/` |
| Which methods show | `NEXT_PUBLIC_SIGN_IN_METHODS` (`email`, `phone`, `google`), read in `src/lib/auth/methods.ts` |
| Return from Google / email link | `src/app/auth/callback/route.ts` |
| Open the right app after sign-in | `src/app/auth/continue/route.ts` (the page they were heading to if allowed, else their last-used role) |
| Who is signed in, and their roles | `src/lib/auth/session.ts` (`getSession`, `checkAccess`) |
| Switch apps, sign out | `src/lib/auth/actions.ts` (`switchRole` saves the last-used role in `profiles.active_role`) |
| Role areas, admin sections and who may open them | `src/lib/roles.ts` |
| Bottom navigation per role, admin sidebar | `src/components/nav/` |

**Guards.** `src/proxy.ts` only sends signed-out visitors to Welcome / Sign in. The real check is on the
server in every page: wrap each page of a role's app in `<RoleScreen role="chef">` (admin pages also pass
`adminSection`). Someone without the role sees an empty state with a way to apply or go back to the
customer app; a professional is never sent to the customer profile. Server Actions for a role must call
`checkAccess()` themselves, and the database rules still apply underneath.

### Supabase settings for sign-in (dashboard, once)

1. **Authentication > URL Configuration**: Site URL = the live app address; add
   `http://localhost:3000/auth/callback` and `https://<live address>/auth/callback` to Redirect URLs.
2. **Email code (launch method)**: Authentication > Emails: in both the *Confirm signup* (new people) and *Magic Link* (returning people) templates, include the code,
   e.g. `<p>Your NutriChef code is <strong>{{ .Token }}</strong></p>`. Before launch, add your own SMTP
   sender (Authentication > Emails > SMTP); the built-in sender allows only a few emails an hour.
3. **Phone (later)**: Authentication > Sign In / Providers > Phone: turn on and connect an SMS provider
   (Twilio, MessageBird, Vonage or Textlocal), then add `phone` to `NEXT_PUBLIC_SIGN_IN_METHODS`.
4. **Google (later)**: create an OAuth client in Google Cloud, paste it in Providers > Google, then add
   `google` to `NEXT_PUBLIC_SIGN_IN_METHODS`.

### Customer screens

Home (`/`), Explore (`/explore`) and chef storefronts (`/chefs/<id>`) show **verified chefs only**: every
query filters on `verification_status = 'verified'` as well as relying on the database rules, so a chef or
admin browsing the customer app sees what customers see. A cart holds one kitchen's food; it stores only
dish ids and quantities, and prices are read fresh (and re-checked at checkout). Open
`/design/customer` in development to see the screens with sample data.

### Cart and checkout (payments in test mode)

`/cart` is the canvas "Checkout" screen: address, the dishes with quantity steppers, delivery time
(as soon as possible, or scheduled 45 minutes to 7 days ahead, Lagos time), payment method and totals.
`/cart/address` picks or adds the delivery address. Placing an order calls the database function
`place_order`, which reads the saved cart and prices everything itself (dish prices, the service fee
from `fee_configuration`, the delivery fee from `dispatch_config`); the screen shows the same delivery
fee through `quote_delivery`, and the order is refused if the total the customer saw has changed.

Payment is a separate step behind `src/lib/payments` (`PaymentProvider`). **Monnify is built but
switched off** until its keys are added (see "Monnify" below). Until then `PAYMENT_PROVIDER=test` (the
default in development) confirms orders as **test orders**: `is_test = true`, `payment_status =
'unpaid'`, no money taken, shown as "Test order" to the customer and the kitchen. In production with
`PAYMENT_PROVIDER` unset, checkout is switched off. The database also refuses test confirmations once
`system_control.allow_test_payments` is false.

### Monnify (payments in and payouts out)

Code: `src/lib/payments/monnify.ts` (sign-in, start a payment, banks, account check, transfers),
`monnify-core.ts` (references, signature, bank matching; unit-tested in `monnify.test.ts`),
`settle.ts` (applies Monnify's answers to the database), `payouts.ts` (`startTransfer`), and two
routes: `/api/payments/monnify/webhook` and `/api/payments/monnify/return`. Endpoints and fields follow
Monnify's published OpenAPI spec (`developers.monnify.com`).

- **Paying.** With `PAYMENT_PROVIDER=monnify`, Place order / Book creates the `pending_payment` order
  or booking as before, then `init-transaction` opens Monnify's payment page (card, or bank transfer,
  whichever the customer picked; consultations offer both). The payment reference is
  `NCO-<order id>-<random>` (`NCA-` for consultations), new for each attempt.
- **Confirming.** Only the server confirms money. The webhook checks the `monnify-signature` header
  (HMAC-SHA512 of the raw body with the secret key; Monnify's sandbox sends none, so there a missing
  one is allowed, a wrong one never), then **asks Monnify for the transaction itself** and, if it is
  `PAID` in naira, calls `confirm_order_payment` / `confirm_appointment_payment` with the amount Monnify
  reports (the database refuses any amount other than the order total). The return page does the same
  check straight away so the order shows as placed without waiting. Repeats are harmless.
- **Money that can't be applied** (order cancelled or sold out first, consultation slot taken, wrong
  amount, a second payment for the same order): `report_payment_problem` writes a `payment.problem`
  audit row once and notifies operations admins, who refund it from Monnify's dashboard. Refunds are
  not automatic yet.
- **Payouts.** Approve (or Retry) in Admin > Payouts calls `startTransfer`: it matches the partner's
  typed bank name ("GTBank") to Monnify's bank list, checks the account number with the bank, and only
  sends if the name the bank returns agrees with the partner's account name (two shared words). If
  any of that fails, the withdrawal is marked failed with the reason and nothing is sent. The transfer
  reference is fixed per approval (`NCW-<withdrawal>-<approval time>`), so a double click can't pay
  twice; Monnify's disbursement webhook (or the immediate answer) calls `complete_withdrawal`.
  Transfers only go out when `PAYMENT_PROVIDER=monnify`.

**To switch it on (kobi):**

1. In Monnify's dashboard (in test mode first), Developer > API Keys:
   copy the **API key**, **secret key** and **contract code**. Add them where the app runs (Vercel >
   Settings > Environment Variables, server only, never `NEXT_PUBLIC_`): `MONNIFY_API_KEY`,
   `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`, and `MONNIFY_BASE_URL=https://sandbox.monnify.com`
   (live: `https://api.monnify.com`). For payouts also `MONNIFY_WALLET_ACCOUNT_NUMBER` (the Monnify
   wallet that pays partners). Optionally `APP_URL=https://<your domain>` for the return link.
2. Developer > Webhook URLs: set **Transaction completion** and **Disbursement** to
   `https://<your domain>/api/payments/monnify/webhook`.
3. Payouts: ask Monnify to enable transfers (they need business documents) and to **turn off OTP for
   API transfers**; with OTP on, each transfer waits for a code emailed to the account owner and the
   app shows that message. Live transfers also need the server's IP whitelisted with Monnify.
4. Set `PAYMENT_PROVIDER=monnify` and redeploy. If any `MONNIFY_*` key is missing, checkout switches
   off rather than falling back to test.
5. Try a sandbox order and a sandbox consultation (Monnify's docs list test cards; card `4111 1111 1111
   1111` needs no OTP), and approve a small sandbox withdrawal.
6. Before launch: switch to live keys and `MONNIFY_BASE_URL=https://api.monnify.com`, then turn off test
   orders: `update public.system_control set allow_test_payments = false;`.

`supabase/tests/monnify_check.sql` checks `report_payment_problem` (ends with `MONNIFY CHECK PASSED`).

`supabase/tests/checkout_check.sql` checks checkout the same way as the access-rule check below
(rolled back, ends with `CHECKOUT CHECK PASSED (n checks)`).

### Order tracking and the delivery code

`/orders` lists the customer's orders (on the way, then past). `/orders/[id]` is the canvas "Order
tracking" screen: a drawn route map, the status headline and four steps (confirmed, prepared, picked
up, delivered), the 4-digit delivery code, the rider with a call button, and the receipt. While the
order is moving the screen re-reads itself every 20 seconds. The arrival time is worked out from the
rider's last position (if under 10 minutes old); "Map view" opens Google Maps from the rider to the
customer. Status text and the estimate live in `src/lib/tracking/core.ts`.

The delivery code is made when payment is confirmed and only the order's customer can read it (not
the rider, the kitchen or any admin). The rider completes a delivery with the Server Action
`verifyDeliveryCode(orderId, code)` in `src/lib/tracking/actions.ts`, which calls the database
function `verify_delivery_code`: only the order's assigned rider, only after pickup, and five wrong
codes lock it. Operations or support admins (or server code) can issue a new code with
`reissue_delivery_code`, which also tells the customer. The rider enters it on the active trip screen.

`supabase/tests/delivery_code_check.sql` checks all of this the same way as the checkout check
(rolled back, ends with `DELIVERY CODE CHECK PASSED (25 checks)`).

### Dietitian booking, appointments and delete account

`/dietitians` is step one of the canvas "Book a dietitian": goal chips (weight loss, diabetes care,
pregnancy, sports, heart, gut) and the **verified dietitians with a current licence** who match.
`/dietitians/<id>` is the booking screen: the dietitian card, a row of days, the open times and the
book button. Open times come from the database function `dietitian_open_slots` (working days and
hours, session length, booking notice, minus booked times, Lagos time); `book_consultation` checks
the time is still free, prices it (`fee_chat`, else `fee_initial`, plus any `consultation` service
fee in `fee_configuration`) and creates a `pending_payment` appointment, which holds the slot for 20
minutes. Consultations are **chat only** for now, as the design says. Payment uses the same
`PaymentProvider` as checkout (`startAppointment`); in test mode the booking is confirmed as a test
(`is_test`, unpaid) by `confirm_appointment_payment`, which also opens the patient's chat with the
dietitian and notifies both. Test bookings never count as "paid", so they don't give the dietitian
access to the patient's health data (`is_dietitian_of`). No goal or note is taken at booking:
appointment rows are readable by operations, finance and support admins, so health details belong in
the private chat.

`/appointments` (Profile > Appointments) lists consultations; `/appointments/<id>` shows one with the
receipt, Open chat, and Cancel (up to 2 hours before; paid bookings are marked for refund).

**Delete account** (`/profile/delete`, type DELETE to confirm) calls `delete_my_account()`. It refuses
accounts with a partner or admin role (close those through support), an order on its way, or an
upcoming consultation. Otherwise it erases the health profile, scans, meal plans, Nutri chats, patient
notes, chats, reviews, addresses, cart, notifications and applications; past orders and
consultations are kept for the financial records with the name, phone, address and notes removed. The
profile is removed when nothing points at it, otherwise it is marked `deleted_at` and renamed
"Deleted account". The Server Action then removes the person's uploaded files and their sign-in
(soft-deleted in Supabase Auth when records are kept) and signs them out. It is logged in `audit_log`.

`supabase/tests/consultation_check.sql` checks all of this the same way as the other checks
(rolled back, ends with `CONSULTATION CHECK PASSED (36 checks)`). Open `/design/customer?screen=book`
(and `dietitians`, `appointments`, `appointment`) in development to see the screens with sample data.

### Onboarding, health goals and partner applications

After the first sign-in a new customer (no work role, `profiles.onboarding_completed_at` empty) goes
to `/onboarding`: "How will you use NutriChef?". "I want to eat well" opens `/onboarding/goals`
(name if missing, delivery area by GPS or typed, goals, foods to avoid); "Start exploring" saves them
and opens Home, "Skip" opens Home with nothing saved. Picking a work role ends onboarding and opens
the application. Either way the person isn't sent to onboarding again. The delivery area is kept on
`profiles.delivery_area` (+ optional map point); it is not a delivery address, checkout still asks for
the full street address. Rules live in `src/lib/onboarding/core.ts`.

**Health data is private.** `health_profiles` is readable and writable by its owner only: no admin
(not even super admin) and no dietitian can read it. Customers change or remove it at
`/profile/health`. Goals that touch a health condition (blood sugar, heart health) show a note that
sends the customer to book a dietitian; the app and Nutri don't advise on conditions.

`/apply/[role]` is the partner application in four steps: Details, the role's own step (Kitchen,
Shop, Vehicle or Licence), Documents and Payout, then `/apply/[role]/sent` shows the review timeline.
Fields, documents and checks per role are in `src/lib/applications/core.ts`. Documents upload from the
browser to the private `private-documents` bucket under `<user id>/applications/<application id>/`;
the server checks the file is in that folder before adding it. Payout details are stored in
`role_applications.details.payout`. Applicants can't change an application after sending it (unless
the team asks for more information) and can't approve it; there is one open application per role.
Approving and creating the chef/vendor/rider/dietitian profile is the admin verification task.

`supabase/tests/onboarding_check.sql` checks this (rolled back, ends with
`ONBOARDING CHECK PASSED (18 checks)`). `/design/onboarding` previews every screen in development.

### Chef dashboard

`/chef` (Today), `/chef/orders`, `/chef/menu`, `/chef/earnings` and `/chef/account` follow the five
chef screens in the canvas. Inner screens without the bottom bar: `/chef/menu/new`, `/chef/menu/[id]`,
`/chef/account/documents` (renew or replace verification documents) and `/chef/account/hours`.
Today and Orders refresh every 20 seconds.

- **Orders.** New orders show with a countdown (`dispatch_config.chef_response_mins`, default 5;
  nothing cancels a late order automatically yet). `chef_respond_to_order` accepts (status
  `preparing`, ready-by time from the slowest dish's prep time) or declines with a reason (order
  cancelled, stock put back, a paid order marked `refund_status = pending`, customer told).
  `chef_mark_ready` moves it to `ready_for_pickup` and opens the `delivery_requests` row the rider app
  dispatches (task 10). Both only work for the order's own chef; repeated taps are harmless.
- **Commission is a setting.** `public.commission_rates` holds the chef rate (10%, stored with
  `confirmed = false` until it is decided). Finance admins change it; chefs can only read it. When an
  order is delivered, a trigger writes the chef's `ledger_entries` row: food subtotal less the rate at
  that moment (`fee_rate` is kept on the row, so a later change never alters old earnings). Delivery
  and service fees are not the chef's. Test orders are recorded with `is_test` and are never counted
  as available to withdraw. The Withdraw button stays off until payouts go live.
- **Verification documents are private.** `public.verification_documents` (one row per upload,
  files in `private-documents` under `<user id>/verification/`) is readable only by the owner and
  verification admins. Chefs can add a new document (status `submitted`) but can't change its status.
  Until approval copies application documents in (task 13), the Account screen counts the documents of
  the approved application as approved. The health certificate warns 30 days before it expires.
- **Nobody approves themselves.** Owners can't change `verification_status` (no column grant), and a
  trigger stops anyone, admins and server code acting for them included, changing it on their own
  kitchen/shop/practice listing; the same goes for reviewing their own documents or their own
  application. The approval code in task 13 should still check that the reviewer isn't the applicant.

`supabase/tests/chef_dashboard_check.sql` checks this (rolled back, ends with
`CHEF DASHBOARD CHECK PASSED (52 checks)`). `/design/chef` previews every screen in development.

### Rider app

`/rider` (Home), `/rider/trips`, `/rider/earnings` and `/rider/account` have the bottom bar; the
active trip `/rider/trip/[id]` and `/rider/trip/[id]/problem` don't. Screens follow the canvas: Home
with the online panel and today's numbers, the new delivery offer over the map with a countdown, the
active trip with the 3-step bar and code entry, and Earnings with the "Delivered!" banner.

- **Online and dispatch.** Going online (`rider_set_online`) asks the phone for its position. While
  online, Home calls `rider_ping` every 8 seconds (last position + "still here") and re-reads itself.
  Each ping also runs a dispatch pass (`private.run_dispatch`), so offers move without a scheduled job;
  a new delivery request (chef "Mark as ready") is dispatched straight away by a trigger.
- **Offers.** A waiting delivery is offered to one rider at a time: the nearest available rider seen
  in the last 2 minutes and not already on a trip or holding an offer. Riders without a fresh position
  (or kitchens without a map pin) still qualify, after riders whose distance is known. An offer lasts
  `dispatch_config.rider_offer_secs` (25). Declining or letting it run out passes it on and widens the
  search one step from `initial_radius_km` (3) to `max_radius_km` (10) over `max_attempts` (5); a step
  also widens after `acceptance_window_mins` (5) with nobody to offer it to. After
  `alert_after_offers` (4) offers, or 15 minutes, operations admins and the customer are told once and
  the search keeps going. Riders unseen for 15 minutes are switched offline.
- **Trip.** Accepting (`rider_respond_to_offer`) assigns the order (status `rider_assigned`), tells
  the customer and the kitchen, and opens the trip. At the kitchen the rider confirms pickup
  (`rider_confirm_pickup`, status `picked_up`); from then on pings share their position with the
  customer's tracking screen. The rider finishes by typing the customer's code (`verifyDeliveryCode`,
  task 6). "Report a problem" (`rider_report_problem`) writes `delivery_problems` (rider, operations
  and support can read it) and tells operations; before pickup the rider can hand the delivery back,
  which puts it back in the search without them.
- **Rider pay is a setting.** `commission_rates` row `rider` is NutriChef's share of the delivery fee
  (20%, so the rider keeps 80%; `confirmed = false` until decided). The rider's pay is fixed on the
  offer (`delivery_requests.rider_fee`) and written to `ledger_entries` (subject `rider`) on delivery,
  test orders with `is_test`. Withdrawals stay off until payouts go live.
- **Status only through functions.** Riders can no longer write `rider_status` directly; the
  functions keep availability, the shift log (`rider_shifts`, for "Hours online") and the active
  delivery in step.

`supabase/tests/rider_app_check.sql` checks this (rolled back, ends with
`RIDER APP CHECK PASSED (51 checks)`). `/design/rider` previews every screen in development.

### Fruit & Blend

Customers: `/fruit-and-blend` lists verified shops (open ones first), `/fruit-and-blend/[id]` is a
shop (build-your-own card, category chips, 2-column product grid, "View cart" bar) and
`/fruit-and-blend/[id]/blend` builds a custom blend. Vendors: `/vendor` (Today), `/vendor/orders`,
`/vendor/products` (Ingredients / Blends & bowls), `/vendor/earnings` and `/vendor/account`, with inner
screens for ingredients, products, build your own, hours and documents.

- **Stock is by ingredient.** `vendor_ingredients` holds each shop's stock (unit, warning level,
  full level, portion, build-your-own extra price and calories). `menu_item_ingredients` says how much
  of each one a product uses. Triggers keep `menu_items.ingredients_short` true while any linked
  ingredient can't cover one more, and the shop page and checkout leave those products out, so a blend
  hides when an ingredient runs out and comes back on restock. The − / + buttons call
  `vendor_adjust_stock`, which adds or subtracts, so they never overwrite what an order just took.
- **Build your own.** On when `vendor_profiles.custom_blend_price` is set. A blend is 1 base, 1 to 4
  fruits and at most 1 boost from the same shop's in-stock build-your-own ingredients; price is the
  base price plus each ingredient's extra. The cart keeps only the ids; `place_order` re-checks and
  prices it and writes the detail ("Milk, Mango, Oats, no added sugar") onto the order line.
- **Orders.** One shop per cart, as with chefs. `place_order` refuses a cart that needs more of an
  ingredient than the shop has (`ingredients_short`); payment (`confirm_order_payment`) takes the
  ingredients, recorded in `order_ingredient_use` so a decline (`vendor_respond_to_order`) puts them
  back exactly once. `vendor_mark_ready` opens the delivery request from the shop's pickup point and
  rider dispatch takes over. Vendors see the same New · Preparing · Ready · Done flow as chefs.
- **Commission is a setting.** `commission_rates` row `fruit_and_blend` (10%, `confirmed = false`)
  works like the chef rate; the ledger trigger writes the vendor's earnings on delivery.
- **Only verified shops show**, and nobody can verify their own shop (same rules as chefs).

`supabase/tests/fruit_and_blend_check.sql` checks this (rolled back, ends with
`FRUIT AND BLEND CHECK PASSED (46 checks)`). `/design/vendor` previews the customer shop and every
vendor screen in development.

### Dietitian dashboard and chat

Dietitians: `/dietitian` (Today: licence pill, sessions, active patients, this week's earnings, the
green next-session card and today's schedule), `/dietitian/calendar` (`?view=day|week|month&date=`),
`/dietitian/patients`, `/dietitian/earnings` and `/dietitian/account`. Inner screens:
`/dietitian/patients/[id]` (`?tab=chat|notes|plan|health`), meal plan new/edit under
`/dietitian/patients/[id]/plans/`, `/dietitian/account/availability` and `/dietitian/account/documents`.
Patients: `/messages` and `/messages/[id]` (chat with their dietitian), `/meal-plans/[id]`, and a
"Share my health goals" switch on `/appointments/[id]`.

- **Who is a patient.** `private.is_dietitian_of` is true after a paid booking, or a test booking
  while `system_control.allow_test_payments` is on (so the whole flow can be tried before Monnify).
- **Sessions.** `dietitian_update_session`: start from 15 minutes before, mark done from the start
  time, mark a no-show 15 minutes after. Done or no-show writes the dietitian's ledger entry with
  `commission_rates` row `dietitian` (10%, `confirmed = false`). Test bookings are recorded with
  `is_test` and are never paid out.
- **Chat.** `send_chat_message` for both sides. Messages with a phone number or email are kept back
  (`status = blocked`), shown to the sender greyed out and to support only. Consultation chats keep no
  preview text on `chat_threads`, and support cannot read their messages, only kept-back ones.
- **Private notes** (`patient_notes`) are readable by the dietitian who wrote them only: not the
  patient, not any admin.
- **Meal plans** start as drafts the patient can't see; sending one in the chat shares it and makes
  it the current plan.
- **Health info** is shown to a dietitian only while the patient shares it (`health_shares`, off by
  default), through `patient_health_for_dietitian`. Removing the health profile ends every share.
- Calendar days off come from the weekly availability; "Taking new bookings" pauses new bookings.

`supabase/tests/dietitian_dashboard_check.sql` checks this (rolled back, ends with
`DIETITIAN DASHBOARD CHECK PASSED (n checks)`). `/design/dietitian` previews every screen in
development, including the patient's side.

### Admin: payouts, audit log, customers, fees & settings

`/admin/payouts` (finance, `?tab=waiting|on_hold|paid|failed`), `/admin/audit-log` (`?q=&who=&action=&days=&page=`,
plus `/admin/audit-log/export` for CSV), `/admin/customers` (operations and support, `?q=&page=&id=`) and
`/admin/settings` (owners). Migration `20261215000003_admin_money_records.sql`.

- **Withdrawals.** `request_withdrawal(role)` asks for every released, unclaimed, real (not test)
  earning; one open request per role. Finance reviews with `admin_review_withdrawal`: approve, hold
  (needs a note), release a hold, retry a failed transfer. Nobody can approve their own request, and
  a request is only approvable while its ledger entries still add up ("Matches earnings"). Approved
  withdrawals are sent by `src/lib/payments/payouts.ts` through Monnify (see "Monnify"); until it is
  switched on they wait as "Sending". The webhook calls `complete_withdrawal` (service role), which
  marks the ledger entries paid. The partner apps' Withdraw button is still off until then.
- **Audit log.** `private.write_audit` records the admin's id and email. Every payout step, customer
  suspension, settings change (also direct table edits, by trigger), admin team change and CSV export
  is logged; released earnings are logged as System rows.
- **Customers.** `admin_customers` / `admin_customer_detail` return account, order and complaint facts
  only, never health goals, shares or dietitian notes. Operations can suspend (with a reason): a
  suspended customer can't place orders or book. "Refund order" opens the order in Orders & dispatch.
- **Fees & settings.** `admin_update_settings` saves commission rates, the rider's share, service fee,
  base delivery fee (also the minimum), offer time, alert threshold and verification settings in one
  audited change, and can mark the commission rates as agreed. Expiry reminders and hiding a store are
  stored but not acted on yet. Admin team: add an existing account by email, change or remove a role;
  the last owner can't be removed.

`supabase/tests/admin_money_records_check.sql` checks this (ends with
`ADMIN MONEY RECORDS CHECK PASSED (n checks)`). `/design/admin-records` previews the four screens.

### Nutri (AI food assistant)

`/nutri` (welcome, questions), `/nutri/scan` (calorie scan from a photo) and `/nutri/plan` (meal plan
for today or the week). Nutri calls Claude through `src/lib/nutri/ai.ts` (server only, structured
JSON replies). Set `ANTHROPIC_API_KEY` in `.env.local` (Claude Console > API keys); `NUTRI_MODEL`
optionally changes the model (default `claude-opus-5-5`). Without a key Nutri says it isn't set up yet.

- **Daily limit.** Each question, photo scan or new plan uses one turn. The limit is the
  `nutri_config` row (`daily_limit`, default 30; `enabled` switches Nutri off). Change it in the
  Supabase table editor; the change is audit-logged. `nutri_take_turn` counts turns per Lagos day in
  one statement; a failed AI call gives the turn back (`nutri_give_back`, server key only). Swap uses
  no turn.
- **Safety.** Nutri gives general guidance only. Health conditions, pregnancy, medicines or signs of
  disordered eating get general tips plus a "book a dietitian" card. The AI flags these, and
  `mentionsHealthCondition` checks the customer's own words too, so the card shows even if the AI
  forgets. Urgent words (chest pain, self-harm...) show a "call 112" note. People with a blood sugar
  or heart goal get no calorie target and see the dietitian card on every Nutri screen.
- **Privacy.** Chat (`assistant_messages`, written with the server key only), scans and plans are
  owner-only: no admin, support or dietitian reads them. Food photos are not stored: they're sent to
  Claude for the estimate and dropped.
- **Meal plans** use only available dishes from verified chefs and Fruit & Blend vendors, minus
  foods the customer avoids; calories and prices come from the menu, not the AI. Each meal has an
  Order button to its kitchen (one kitchen per cart), and up to 2 alternatives for Swap.

`supabase/tests/nutri_check.sql` checks the limit and privacy (ends with
`NUTRI CHECK PASSED (n checks)`). `/design/nutri` previews the screens without calling the AI.

### Tests

`npm test` runs the unit tests (redirect safety, landing app, admin section access, phone parsing,
checkout totals, scheduling and address checks, order tracking steps, arrival estimate,
delivery-code results, dietitian goal filters, consultation times and labels, cancel rules and the
delete-account confirmation, onboarding and partner application checks, chef order timing, earnings,
document expiry, opening hours and dish checks, rider offer countdown, trip steps, rider pay, hours
online and weekly totals, custom blends and blend cart lines, stock levels and the vendor forms, dietitian session timing,
calendar weeks, patient lists, availability and meal plan forms and contact-detail checks, Nutri
safety words, calorie targets, scan and meal plan clean-up).

## Database rules

The schema follows three rules:

1. **Every table has row-level security**, and the browser roles (`anon`, `authenticated`) get no
   privileges by default. Each table grants exactly the columns people may change.
2. **Status, money, verification and rating fields are never written from the browser.** Checkout,
   payments, dispatch, payouts and application approval run in server code with the service-role key.
3. **Health data is private to its owner.** `health_profiles`, `food_scans`, `meal_plans`,
   `patient_notes`, `health_shares` and `assistant_messages` are not readable by any admin, nor are
   consultation chat messages. A dietitian sees a patient's health profile only while the patient
   shares it. A patient sees only the shared parts of a dietitian's note, through
   `my_dietitian_recommendations()`. Riders and vendors
   can never read the 4-digit delivery code (`order_delivery_codes`).

Roles live in `user_roles` (customer, chef, fruit_and_blend, rider, dietitian, admin). Admins also
have a sub-role (super_admin, operations, verification, finance, support) that decides what they see.

### Changing the schema

Add a new file to `supabase/migrations/` (never edit one that has been applied), apply it, then
regenerate `database.types.ts`. New tables get no browser privileges until you grant them.

### Access-rule check

`supabase/tests/rls_check.sql` creates throwaway users (customer, chef, rider, dietitian, stranger,
operations admin, verification admin, visitor), acts as each, and checks 43 things they must or must
not be able to do. It runs in one transaction and always ends with an error so everything is rolled
back: the message `RLS CHECK PASSED (43 checks)` means success. Run it in the Supabase SQL editor
after any change to policies or grants.

## Build phases

1. Set up: repo, app skeleton, design tokens. **(this PR)**
2. Database: tables, row-level security, storage buckets, access-rule check. **(this PR)**
3. Sign-in and customer app: onboarding, Home, storefronts, cart, checkout, tracking, dietitian booking, profile.
4. Server logic: checkout, Monnify with webhook, rider dispatch, earnings release, payouts, chat moderation, application review.
5. Partner dashboards: chef, Fruit & Blend vendor, rider, dietitian.
6. Admin, split by sub-role.
7. Nutri on the Claude API, with the daily limit and health questions routed to a dietitian.
8. Switch-over: legal pages, live Monnify keys, invite users, copy reference data and photos, one real end-to-end order.

## Security review (task 17)

Migration `20261218000002_security_review.sql` (applied to dev 18 Dec):

- A customer's phone, address, landmark, delivery notes and map point on an order are read only through
  `order_delivery_details(order_id)`: the customer, the assigned rider while the delivery is open, and
  operations/support admins. Pages that need a neighbourhood use `orders.delivery_area` /
  `delivery_requests.drop_area`.
- `chef_profiles.pickup_address/pickup_lat/pickup_lng` (a home cook's home) are not readable through the API.
- `orders`, `delivery_requests` and `chef_profiles` grant SELECT column by column: **add any new column to
  the grant**, or signed-in users can't read it.
- `rls_auto_enable()` can't be called through the API.

Migration `20261218000003_privacy_decisions.sql` (kobi's choices, applied to dev 18 Dec):

- Support never reads message text in dietitian consultation chats, blocked ones included;
  `support_blocked_messages(thread_id)` shows that a message was kept back and why, without its text.
- `private.is_dietitian_of` counts a consultation only up to 90 days after it: after that the dietitian can't
  write notes or plans or read shared health info until the patient books again.

`supabase/tests/security_review_check.sql` checks this (rolled back, ends with
`SECURITY REVIEW CHECK PASSED (37 checks)`). The full findings are in the "NutriChef security review" doc.

## Preview deployment (dev database, test payments)

Branch `claude/project-thread-4d3gpm` combines PRs 15 to 20 for trying the whole app before Monnify.
On Vercel set these environment variables for **Preview** only:

| Name | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://lkxpbjbccjfavatngbgu.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase > Project Settings > API Keys > Publishable key |
| `SUPABASE_SECRET_KEY` | Supabase > Project Settings > API Keys > Secret key |
| `NEXT_PUBLIC_SIGN_IN_METHODS` | `email` |
| `PAYMENT_PROVIDER` | `test` (no money taken; orders saved as test orders) |
| `TEST_SIGN_IN` | `true` (shows the "Test accounts" box on the sign-in screen) |
| `ANTHROPIC_API_KEY` | optional; without it Nutri says it isn't set up yet |

Test accounts come from `supabase/seed/test_accounts.sql` (dev only; one per role, each
professional with its own verified listing). Remove them with `supabase/seed/remove_test_accounts.sql`.
Never set `TEST_SIGN_IN` or run either seed on production.

Vercel builds a preview for every push to this branch. Environment variable changes only apply to
the next build: after changing one, redeploy (Deployments > the latest preview > Redeploy).

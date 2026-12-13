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
```

`npm run build` and `npm run lint` must pass before merging.

## Layout

| Path | What it is |
| --- | --- |
| `src/app/` | Pages (App Router). |
| `src/proxy.ts` | Refreshes the Supabase sign-in cookie on each request (Next.js 16 replaced `middleware.ts` with `proxy.ts`). |
| `src/lib/supabase/client.ts` | Supabase client for Client Components (acts as the signed-in user). |
| `src/lib/supabase/server.ts` | Supabase client for Server Components and Server Actions (acts as the signed-in user). |
| `src/lib/supabase/admin.ts` | Service-role client. Bypasses row-level security: server code only, after checking who is asking. |
| `src/lib/supabase/database.types.ts` | Types generated from the database. Regenerate after every migration. |
| `supabase/migrations/` | The database schema, in order. |
| `supabase/tests/rls_check.sql` | Access-rule check (see below). |

## Database rules

The schema follows three rules:

1. **Every table has row-level security**, and the browser roles (`anon`, `authenticated`) get no
   privileges by default. Each table grants exactly the columns people may change.
2. **Status, money, verification and rating fields are never written from the browser.** Checkout,
   payments, dispatch, payouts and application approval run in server code with the service-role key.
3. **Health data is private to its owner.** `health_profiles`, `food_scans`, `meal_plans`,
   `patient_notes` and `assistant_messages` are not readable by any admin. A patient sees only the
   shared parts of a dietitian's note, through `my_dietitian_recommendations()`. Riders and vendors
   can never read the 4-digit delivery code (`order_delivery_codes`).

Roles live in `user_roles` (customer, chef, fruit_and_blend, rider, dietitian, admin). Admins also
have a sub-role (super_admin, operations, verification, finance, support) that decides what they see.

### Changing the schema

Add a new file to `supabase/migrations/` (never edit one that has been applied), apply it, then
regenerate `database.types.ts`. New tables get no browser privileges until you grant them.

### Access-rule check

`supabase/tests/rls_check.sql` creates throwaway users (customer, chef, rider, dietitian, stranger,
operations admin, verification admin, visitor), acts as each, and checks 39 things they must or must
not be able to do. It runs in one transaction and always ends with an error so everything is rolled
back: the message `RLS CHECK PASSED (39 checks)` means success. Run it in the Supabase SQL editor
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

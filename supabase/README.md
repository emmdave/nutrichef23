# Supabase

This directory holds the local configuration for your Supabase project, along with the migrations, functions, and seed data you add over time. Commit it to version control, but leave out local CLI state such as `.temp/` and any file with secrets, like `functions/.env`.

Run `supabase --help` to see what the CLI can do, or read the [local development guide](https://supabase.com/docs/guides/local-development).

[Supabase](https://supabase.com) is an open source Postgres development platform.

## Demo listings (dev only)

`seed/demo_listings.sql` adds 5 demo kitchens (14 dishes) and 3 demo dietitians, copied from the
sample data in the old Base44 app, so the customer screens have something to show. Every name ends
in "(Demo)", every row has `legacy_id` starting `demo:`, and each listing is owned by an account at
`demo.nutrichef.invalid` that cannot sign in. Run it in the SQL editor of the dev project only; it
is safe to run twice. `seed/remove_demo_listings.sql` removes it all. Never run either on
production. Applied to the dev project on 18 Dec 2026.

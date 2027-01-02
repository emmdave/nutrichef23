-- The neighbourhood shown to riders (offers, trips) and admins (orders & dispatch) was worked out from
-- the street line only. Checkout saves the area the customer types in `city`, so an address such as
-- "12 Test Street" + "Lekki Phase 1" gave no area: riders saw "Customer", admins saw a dash.
-- Work it out from both. private.area_of still drops "Lagos" / "Nigeria" and lone street lines.
-- Rewrites the two columns for existing rows too; column grants are kept.
alter table public.orders
  alter column delivery_area set expression as
    (private.area_of(coalesce(delivery_address, '') || ', ' || coalesce(city, '')));
alter table public.delivery_requests
  alter column drop_area set expression as
    (private.area_of(coalesce(delivery_address, '') || ', ' || coalesce(city, '')));

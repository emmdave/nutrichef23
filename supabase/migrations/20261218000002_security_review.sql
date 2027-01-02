-- Security review (task 17). Access changes only: no rows are changed or removed.
--
-- 1. public.rls_auto_enable() is a Supabase-made event trigger function that anyone, signed out
--    included, could call through /rest/v1/rpc. Event triggers don't need EXECUTE to fire, so
--    taking it away changes nothing for the trigger.
-- 2. A customer's phone number, full address, landmark, delivery notes and map point on an order
--    were readable by the kitchen (for every order, forever) and by the rider (for every past
--    trip, forever). They now come only from public.order_delivery_details(): to the customer,
--    to the assigned rider while the delivery is still open, and to operations/support admins.
--    Pages that only need a neighbourhood use the new generated columns orders.delivery_area and
--    delivery_requests.drop_area (the last part of the address, e.g. "Lekki Phase 1").
-- 3. A home cook's pickup address and map point (usually their home) were readable by anyone,
--    signed out included, through chef_profiles. Those three columns are no longer readable
--    through the API; checkout and dispatch read them inside the database as before.
-- 4. appointments: dietitians could write follow_up_note / requested_time_note straight into the
--    appointment row, which operations, finance and support admins can read. Nothing in the app
--    uses this, so the grant and policy are removed (clinical notes belong in patient_notes).
--
-- Note for later migrations: orders, delivery_requests and chef_profiles now grant SELECT column
-- by column. A new column on these tables is not readable by signed-in users until it is added to
-- the grant below.

-- 1. rls_auto_enable ---------------------------------------------------------------------------------
-- Only hosted projects have it; a local or brand new database may not.
do $$ begin
  if to_regprocedure('public.rls_auto_enable()') is not null then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end $$;

-- 2. Customer delivery details ------------------------------------------------------------------------

-- Same rule as areaOf() in src/lib/rider/core.ts: the last part of the address that isn't Lagos /
-- Nigeria, and never a lone street line with a number in it.
create or replace function private.area_of(p_address text)
returns text language sql immutable parallel safe set search_path = '' as $$
  with parts as (
    select btrim(x) as part, ord
      from unnest(string_to_array(coalesce(p_address, ''), ',')) with ordinality as t(x, ord)
  ),
  kept as (
    select part, ord from parts where part <> '' and part !~* '^(lagos|lagos state|nigeria)$'
  ),
  agg as (
    select count(*) as n, (array_agg(part order by ord desc))[1] as last from kept
  )
  select case when n = 0 then null
              when n > 1 or last !~ '[0-9]' then last
              else null end
    from agg;
$$;

alter table public.orders
  add column delivery_area text generated always as (private.area_of(delivery_address)) stored;
alter table public.delivery_requests
  add column drop_area text generated always as (private.area_of(delivery_address)) stored;

revoke select on public.orders from authenticated;
grant select (
  id, order_number, checkout_reference, customer_id, vendor_type, chef_profile_id, vendor_profile_id,
  provider_user_id, provider_name, order_type, pickup_address, rider_id, rider_name, status, subtotal,
  service_fee, delivery_fee, discount_code, discount_amount, total, distance_km, recipient_name,
  scheduled_for, city, state, payment_method, payment_status, payment_reference, payment_currency,
  refund_status, dispute_state, reconciliation_note, customer_note, legacy_id, created_at, updated_at,
  is_test, kitchen_notified_at, accepted_at, ready_by, ready_at, decline_reason, cancelled_at,
  cancelled_by, cancel_reason, delivery_area
) on public.orders to authenticated;
-- Not granted: delivery_address, delivery_lat, delivery_lng, recipient_phone, landmark,
-- delivery_instructions (read them through order_delivery_details).

revoke select on public.delivery_requests from authenticated;
grant select (
  id, order_id, order_number, vendor_type, provider_user_id, provider_name, customer_id, pickup_address,
  pickup_lat, pickup_lng, city, distance_km, delivery_fee, status, attempt_number, search_radius_km,
  offered_rider_id, assigned_rider_id, assigned_rider_name, rider_phone, rider_vehicle, rider_lat,
  rider_lng, rider_location_at, rejected_rider_ids, offer_expires_at, no_rider_notified_at,
  dispatched_at, accepted_at, picked_up_at, on_the_way_at, delivered_at, created_at, updated_at,
  offers_sent, offered_at, rider_fee, drop_area
) on public.delivery_requests to authenticated;
-- Not granted: delivery_address, delivery_lat, delivery_lng.

create or replace function public.order_delivery_details(p_order_id uuid)
returns table (
  recipient_name text, recipient_phone text, delivery_address text, landmark text,
  delivery_instructions text, city text, delivery_lat double precision, delivery_lng double precision
)
language sql stable security definer set search_path = '' as $$
  select o.recipient_name, o.recipient_phone, o.delivery_address, o.landmark,
         o.delivery_instructions, o.city, o.delivery_lat, o.delivery_lng
    from public.orders o
   where o.id = p_order_id
     and (
       o.customer_id = (select auth.uid())
       or (o.rider_id = (select auth.uid())
           and o.status not in ('delivered', 'cancelled')
           and private.has_role('rider'))
       or private.is_admin('operations', 'support')
     );
$$;
revoke execute on function public.order_delivery_details(uuid) from public, anon;
grant execute on function public.order_delivery_details(uuid) to authenticated, service_role;

-- 3. Home cooks' pickup address ---------------------------------------------------------------------
revoke select on public.chef_profiles from anon, authenticated;
grant select (
  id, user_id, full_name, kitchen_name, bio, cuisine, city, service_areas, specialties, years_experience,
  image_url, cover_url, kitchen_gallery, prep_time_mins, is_online, verification_status, rating,
  review_count, awarded_rating, legacy_id, created_at, updated_at, opening_days, opens_at, closes_at
) on public.chef_profiles to anon, authenticated;
-- Not granted: pickup_address, pickup_lat, pickup_lng.

-- 4. Notes on appointments -----------------------------------------------------------------------------
drop policy if exists "appointments: dietitian adds notes" on public.appointments;
revoke update (follow_up_note, requested_time_note) on public.appointments from authenticated;

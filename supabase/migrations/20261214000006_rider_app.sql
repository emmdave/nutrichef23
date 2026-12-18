-- Rider app (task 10): going online, dispatch with exclusive timed offers, accept/decline, pickup,
-- problem reports, rider pay as a setting and rider earnings.
--
-- rider_set_online         the rider. Online/offline switch; keeps a shift log for "Hours online".
-- rider_ping               the rider's app, every few seconds while online: last position (shared
--                          with the customer's tracking screen while on a trip) and "still here".
--                          Also runs a dispatch pass, so offers move without a scheduled job.
-- rider_respond_to_offer   the rider the offer was made to. Accept takes the delivery; decline
--                          passes it to the next rider.
-- rider_confirm_pickup     the order's rider, at the kitchen. The customer's code is then needed
--                          (verify_delivery_code, from task 6) to finish.
-- rider_report_problem     the order's rider. Tells operations; before pickup the rider can also
--                          hand the delivery back so another rider gets it.
-- rider_busy_area          the rider. The area with the most delivery requests in the last hour.
--
-- How dispatch works (private.run_dispatch): each waiting delivery is offered to one rider at a
-- time, the nearest available rider seen in the last 2 minutes, for rider_offer_secs (25 s). A
-- decline or an expired offer moves it to the next rider and widens the search a step, from
-- initial_radius_km up to max_radius_km. After alert_after_offers offers (or 15 minutes) without a
-- rider, operations admins and the customer are told once; the search keeps going.
--
-- Rider pay is a setting: commission_rates row 'rider' is NutriChef's share of the delivery fee
-- (20%, so the rider gets 80%). It is unconfirmed. The rider's fee is fixed when the offer is made,
-- shown on the offer, and written to the ledger on delivery.

-- 1. Settings -----------------------------------------------------------------------------------
alter table public.commission_rates drop constraint commission_rates_subject_type_check;
alter table public.commission_rates add constraint commission_rates_subject_type_check
  check (subject_type in ('chef', 'fruit_and_blend', 'dietitian', 'rider'));
comment on column public.commission_rates.rate_percent is
  'NutriChef''s share, in percent. Chef/vendor/dietitian: of their sales. Rider: of the delivery fee (the rider keeps the rest).';
insert into public.commission_rates (subject_type, rate_percent, confirmed) values ('rider', 20, false)
  on conflict (subject_type) do nothing;

alter table public.dispatch_config
  add column rider_offer_secs int not null default 25 check (rider_offer_secs between 10 and 120),
  add column alert_after_offers int not null default 4 check (alert_after_offers between 1 and 20);
grant update (rider_offer_secs, alert_after_offers) on public.dispatch_config to authenticated;

-- 2. Delivery and rider state -------------------------------------------------------------------
alter table public.delivery_requests
  add column offers_sent int not null default 0 check (offers_sent >= 0),
  add column offered_at timestamptz,
  -- What the rider is paid for this delivery, fixed when the offer is made.
  add column rider_fee numeric(12,2) check (rider_fee >= 0);
create index delivery_requests_open_idx on public.delivery_requests (created_at) where status = 'finding_rider';

alter table public.rider_status
  add column online_since timestamptz,
  add column last_seen_at timestamptz;

-- Riders change their status only through the functions below, so availability, the shift log and
-- the active delivery always agree.
revoke insert, update on public.rider_status from authenticated;

create table public.rider_shifts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  check (ended_at is null or ended_at >= started_at)
);
create index rider_shifts_user_idx on public.rider_shifts (user_id, started_at desc);
create unique index rider_shifts_one_open on public.rider_shifts (user_id) where ended_at is null;
alter table public.rider_shifts enable row level security;
create policy "rider_shifts: rider reads own" on public.rider_shifts for select to authenticated
  using (user_id = (select auth.uid()));
create policy "rider_shifts: ops admins read" on public.rider_shifts for select to authenticated
  using (private.is_admin('operations'));
grant select on public.rider_shifts to authenticated;

create table public.delivery_problems (
  id uuid primary key default gen_random_uuid(),
  delivery_request_id uuid not null references public.delivery_requests (id) on delete cascade,
  order_id uuid not null references public.orders (id) on delete cascade,
  rider_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('kitchen_closed', 'food_not_ready', 'cant_reach_customer', 'wrong_address', 'vehicle_problem', 'other')),
  note text check (note is null or char_length(note) <= 500),
  handed_back boolean not null default false,
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index delivery_problems_order_idx on public.delivery_problems (order_id);
create index delivery_problems_open_idx on public.delivery_problems (created_at desc) where resolved_at is null;
alter table public.delivery_problems enable row level security;
create policy "delivery_problems: rider reads own" on public.delivery_problems for select to authenticated
  using (rider_id = (select auth.uid()));
create policy "delivery_problems: ops and support read" on public.delivery_problems for select to authenticated
  using (private.is_admin('operations', 'support'));
grant select on public.delivery_problems to authenticated;

-- 3. Helpers --------------------------------------------------------------------------------------
create or replace function private.distance_km(lat1 double precision, lng1 double precision, lat2 double precision, lng2 double precision)
returns double precision language sql immutable set search_path = '' as $$
  select case when lat1 is null or lng1 is null or lat2 is null or lng2 is null then null
    else 2 * 6371 * asin(least(1, sqrt(
      power(sin(radians(lat2 - lat1) / 2), 2) + cos(radians(lat1)) * cos(radians(lat2)) * power(sin(radians(lng2 - lng1) / 2), 2))))
  end;
$$;

-- Search radius for an attempt: initial_radius_km on the first, max_radius_km by max_attempts.
create or replace function private.offer_radius_km(p_attempt int, c public.dispatch_config)
returns numeric language sql immutable set search_path = '' as $$
  select case
    when not c.auto_expand_radius or c.max_attempts <= 1 then c.initial_radius_km
    else least(c.max_radius_km,
      c.initial_radius_km + (c.max_radius_km - c.initial_radius_km) * (greatest(p_attempt, 1) - 1)::numeric / (c.max_attempts - 1))
  end;
$$;

create or replace function private.rider_fee(p_delivery_fee numeric)
returns numeric language sql stable security definer set search_path = '' as $$
  select round(coalesce(p_delivery_fee, 0) * (100 - coalesce(
    (select rate_percent from public.commission_rates where subject_type = 'rider'), 0)) / 100, 2);
$$;

create or replace function private.notify_operations(p_title text, p_body text, p_link text)
returns void language sql volatile security definer set search_path = '' as $$
  insert into public.notifications (user_id, type, title, body, link)
  select distinct ur.user_id, 'order', p_title, p_body, p_link
    from public.user_roles ur
   where ur.role = 'admin' and ur.admin_role in ('super_admin', 'operations');
$$;

-- The rider's own row, created on first use with the vehicle from their approved application.
create or replace function private.my_rider_status()
returns public.rider_status language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  rs public.rider_status;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if not private.has_role('rider') then raise exception 'not_a_rider'; end if;
  select * into rs from public.rider_status where user_id = v_uid for update;
  if not found then
    insert into public.rider_status (user_id, availability, vehicle_type)
    values (v_uid, 'offline', coalesce(
      (select vehicle_type from public.role_applications
        where user_id = v_uid and role = 'rider' and status in ('approved', 'activated') and vehicle_type is not null
        order by updated_at desc limit 1), 'bike'))
    returning * into rs;
  end if;
  return rs;
end;
$$;

-- 4. Dispatch pass --------------------------------------------------------------------------------
-- Safe to run any time and from anywhere; concurrent passes skip (one at a time).
create or replace function private.run_dispatch()
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  c public.dispatch_config;
  r public.delivery_requests;
  v_radius numeric;
  v_rider uuid;
begin
  if not pg_try_advisory_xact_lock(hashtext('nutrichef.run_dispatch')) then return; end if;
  select * into c from public.dispatch_config;
  if not found then return; end if;

  -- Riders who closed the app while online: off after 15 minutes unseen (their offers lapse first).
  update public.rider_shifts s set ended_at = greatest(s.started_at, coalesce(rs.last_seen_at, s.started_at))
    from public.rider_status rs
   where s.user_id = rs.user_id and s.ended_at is null
     and rs.availability = 'available' and rs.active_delivery_id is null
     and coalesce(rs.last_seen_at, rs.online_since, s.started_at) < now() - interval '15 minutes';
  update public.rider_status set availability = 'offline', online_since = null
   where availability = 'available' and active_delivery_id is null
     and coalesce(last_seen_at, online_since, updated_at) < now() - interval '15 minutes';

  -- Offers nobody answered in time count as declined.
  update public.delivery_requests
     set rejected_rider_ids = rejected_rider_ids || offered_rider_id,
         offered_rider_id = null, offer_expires_at = null, offered_at = null,
         attempt_number = attempt_number + 1, dispatched_at = now()
   where status = 'finding_rider' and offered_rider_id is not null and offer_expires_at < now();

  -- Nobody to offer it to for a whole window: widen the search.
  update public.delivery_requests
     set attempt_number = attempt_number + 1, dispatched_at = now()
   where status = 'finding_rider' and offered_rider_id is null and attempt_number < c.max_attempts
     and coalesce(dispatched_at, created_at) < now() - make_interval(mins => c.acceptance_window_mins);

  -- Tell operations and the customer once when it's taking too long. The search keeps going.
  for r in
    select * from public.delivery_requests
     where status = 'finding_rider' and no_rider_notified_at is null
       and (offers_sent >= c.alert_after_offers or created_at < now() - interval '15 minutes')
     for update skip locked
  loop
    update public.delivery_requests set no_rider_notified_at = now() where id = r.id;
    perform private.notify_operations('No rider yet for ' || r.order_number,
      r.offers_sent || ' offers sent, waiting since ' || to_char(r.created_at at time zone 'Africa/Lagos', 'HH12:MI AM') || '.',
      '/admin/orders');
    insert into public.notifications (user_id, type, title, body, link)
    values (r.customer_id, 'order', 'Still finding a rider for ' || r.order_number,
      'Riders are busy right now. Your food is ready and we''re still looking; support has been told.', '/orders/' || r.order_id);
  end loop;

  -- Offer each waiting delivery, oldest first, to the nearest free rider.
  for r in
    select * from public.delivery_requests
     where status = 'finding_rider' and offered_rider_id is null
     order by created_at
     for update skip locked
  loop
    v_radius := private.offer_radius_km(r.attempt_number, c);
    select rs.user_id into v_rider
      from public.rider_status rs
      join public.user_roles ur on ur.user_id = rs.user_id and ur.role = 'rider'
      join public.profiles p on p.id = rs.user_id and p.deleted_at is null
      cross join lateral (
        select case when rs.location_updated_at > now() - make_interval(mins => c.stale_location_mins)
                    then private.distance_km(rs.lat, rs.lng, r.pickup_lat, r.pickup_lng) end as km
      ) d
     where rs.availability = 'available'
       and rs.active_delivery_id is null
       and rs.last_seen_at > now() - interval '2 minutes'
       and rs.user_id <> all (r.rejected_rider_ids)
       and rs.user_id not in (r.provider_user_id, r.customer_id)
       and not exists (select 1 from public.delivery_requests o
                        where o.offered_rider_id = rs.user_id and o.status = 'finding_rider')
       -- Unknown distance (no fresh position, or no kitchen map pin) doesn't rule a rider out,
       -- but riders whose distance is known come first.
       and (d.km is null or d.km <= v_radius)
     order by d.km nulls last, rs.online_since nulls last
     limit 1;

    if v_rider is not null then
      update public.delivery_requests
         set offered_rider_id = v_rider,
             offered_at = now(),
             offer_expires_at = now() + make_interval(secs => c.rider_offer_secs),
             offers_sent = offers_sent + 1,
             search_radius_km = v_radius,
             rider_fee = private.rider_fee(coalesce(delivery_fee, c.delivery_base_fee)),
             dispatched_at = coalesce(dispatched_at, now())
       where id = r.id;
    end if;
  end loop;
end;
$$;

-- A new delivery request (chef_mark_ready) is offered straight away.
create or replace function private.dispatch_new_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.run_dispatch();
  return null;
end;
$$;
create trigger delivery_requests_dispatch after insert on public.delivery_requests
  for each statement execute function private.dispatch_new_request();

-- A finished or cancelled delivery frees the rider for the next one.
create or replace function private.free_rider()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status in ('delivered', 'cancelled') and old.status is distinct from new.status and new.assigned_rider_id is not null then
    update public.rider_status
       set active_delivery_id = null,
           availability = case when availability = 'busy' then 'available'::public.rider_availability else availability end,
           last_seen_at = now()
     where user_id = new.assigned_rider_id and (active_delivery_id = new.id or active_delivery_id is null);
  end if;
  return null;
end;
$$;
create trigger delivery_requests_free_rider after update of status on public.delivery_requests
  for each row execute function private.free_rider();

-- 5. Rider earnings -------------------------------------------------------------------------------
-- Delivered order with a rider -> the rider's earning: the fee fixed at the offer (or today's share
-- if there was none). Test orders are recorded with is_test so they are never paid out.
create or replace function private.record_rider_earning()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  dr public.delivery_requests;
  v_fee numeric(12,2);
  v_rate numeric(5,2);
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' and new.rider_id is not null then
    select * into dr from public.delivery_requests where order_id = new.id;
    select rate_percent into v_rate from public.commission_rates where subject_type = 'rider';
    v_fee := coalesce(dr.rider_fee, private.rider_fee(new.delivery_fee));
    insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id,
        gross_amount, platform_fee, delivery_fee, eligible_amount, status, fee_rate, is_test, note)
    values (new.rider_id, 'rider', new.rider_name, 'order', new.id,
        new.delivery_fee, greatest(new.delivery_fee - v_fee, 0), new.delivery_fee, v_fee, 'eligible',
        coalesce(v_rate, 0), new.is_test, 'Order ' || new.order_number)
    on conflict (subject_user_id, source_type, source_id) do nothing;
  end if;
  return null;
end;
$$;
create trigger orders_record_rider_earning after update of status on public.orders
  for each row execute function private.record_rider_earning();

-- 6. Rider actions --------------------------------------------------------------------------------
-- Errors: not_signed_in, not_a_rider, bad_location, offer_missing (also for someone else's),
-- offer_gone (taken back, expired or cancelled), already_on_trip, trip_missing, not_at_this_step,
-- bad_problem, cannot_hand_back.

create or replace function private.check_location(p_lat double precision, p_lng double precision)
returns boolean language plpgsql immutable set search_path = '' as $$
begin
  if p_lat is null and p_lng is null then return false; end if;
  if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
    raise exception 'bad_location';
  end if;
  return true;
end;
$$;

create or replace function public.rider_set_online(p_online boolean, p_lat double precision default null, p_lng double precision default null)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  rs public.rider_status;
  v_has_location boolean := private.check_location(p_lat, p_lng);
begin
  rs := private.my_rider_status();

  if p_online then
    if rs.availability = 'offline' then
      update public.rider_status
         set availability = case when active_delivery_id is null then 'available' else 'busy' end::public.rider_availability,
             online_since = now()
       where user_id = v_uid;
      insert into public.rider_shifts (user_id) values (v_uid) on conflict do nothing;
    end if;
  else
    update public.rider_status set availability = 'offline', online_since = null where user_id = v_uid;
    update public.rider_shifts set ended_at = now() where user_id = v_uid and ended_at is null;
    -- An offer waiting for them goes to someone else without counting against the delivery.
    update public.delivery_requests
       set rejected_rider_ids = rejected_rider_ids || v_uid, offered_rider_id = null, offer_expires_at = null, offered_at = null
     where offered_rider_id = v_uid and status = 'finding_rider';
  end if;

  update public.rider_status
     set last_seen_at = now(),
         lat = case when v_has_location then p_lat else lat end,
         lng = case when v_has_location then p_lng else lng end,
         location_updated_at = case when v_has_location then now() else location_updated_at end
   where user_id = v_uid;

  perform private.run_dispatch();
  select * into rs from public.rider_status where user_id = v_uid;
  return rs.availability::text;
end;
$$;

create or replace function public.rider_ping(p_lat double precision default null, p_lng double precision default null)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  rs public.rider_status;
  v_has_location boolean := private.check_location(p_lat, p_lng);
begin
  rs := private.my_rider_status();
  update public.rider_status
     set last_seen_at = now(),
         lat = case when v_has_location then p_lat else lat end,
         lng = case when v_has_location then p_lng else lng end,
         location_updated_at = case when v_has_location then now() else location_updated_at end
   where user_id = v_uid;
  -- On a trip, the customer's tracking screen uses this position for the arrival estimate.
  if v_has_location and rs.active_delivery_id is not null then
    update public.delivery_requests
       set rider_lat = p_lat, rider_lng = p_lng, rider_location_at = now()
     where id = rs.active_delivery_id and assigned_rider_id = v_uid;
  end if;
  perform private.run_dispatch();
end;
$$;

create or replace function public.rider_respond_to_offer(p_request_id uuid, p_accept boolean)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  rs public.rider_status;
  r public.delivery_requests;
  o public.orders;
  p public.profiles;
begin
  rs := private.my_rider_status();
  select * into r from public.delivery_requests where id = p_request_id for update;
  if not found then raise exception 'offer_missing'; end if;
  -- A repeated tap after accepting.
  if r.assigned_rider_id = v_uid then return r.status::text; end if;
  if r.offered_rider_id is distinct from v_uid then
    if v_uid = any (r.rejected_rider_ids) then raise exception 'offer_gone'; end if;
    raise exception 'offer_missing';
  end if;
  if r.status <> 'finding_rider' then raise exception 'offer_gone'; end if;

  if not p_accept or r.offer_expires_at + interval '3 seconds' < now() then
    update public.delivery_requests
       set rejected_rider_ids = rejected_rider_ids || v_uid,
           offered_rider_id = null, offer_expires_at = null, offered_at = null,
           attempt_number = attempt_number + 1, dispatched_at = now()
     where id = r.id;
    perform private.run_dispatch();
    if p_accept then raise exception 'offer_gone'; end if;
    return 'declined';
  end if;

  if rs.active_delivery_id is not null then raise exception 'already_on_trip'; end if;

  select * into o from public.orders where id = r.order_id for update;
  if o.status in ('cancelled', 'refunded', 'delivered', 'disputed') then
    update public.delivery_requests set status = 'cancelled', offered_rider_id = null, offer_expires_at = null where id = r.id;
    raise exception 'offer_gone';
  end if;

  select * into p from public.profiles where id = v_uid;
  update public.delivery_requests
     set status = 'rider_assigned',
         assigned_rider_id = v_uid,
         assigned_rider_name = coalesce(nullif(btrim(p.full_name), ''), 'Your rider'),
         rider_phone = p.phone,
         rider_vehicle = rs.vehicle_type,
         rider_lat = rs.lat, rider_lng = rs.lng, rider_location_at = rs.location_updated_at,
         accepted_at = now(),
         offered_rider_id = null, offer_expires_at = null
   where id = r.id;
  update public.orders
     set rider_id = v_uid,
         rider_name = coalesce(nullif(btrim(p.full_name), ''), 'Your rider'),
         status = case when status in ('ready_for_pickup', 'accepted', 'preparing') then 'rider_assigned'::public.order_status else status end
   where id = o.id;
  update public.rider_status set availability = 'busy', active_delivery_id = r.id, last_seen_at = now() where user_id = v_uid;

  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'A rider is on the way to the kitchen',
     coalesce(nullif(split_part(btrim(p.full_name), ' ', 1), ''), 'Your rider') || ' is picking up order ' || o.order_number || '.',
     '/orders/' || o.id),
    (o.provider_user_id, 'order', 'Rider coming for ' || o.order_number,
     coalesce(nullif(btrim(p.full_name), ''), 'A rider') || ' accepted the pickup.',
     case when o.vendor_type = 'chef' then '/chef/orders?tab=ready' else '/vendor/orders' end);
  return 'rider_assigned';
end;
$$;

-- The delivery the caller is the rider for, locked.
create or replace function private.my_trip_for_update(p_request_id uuid)
returns public.delivery_requests language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.delivery_requests;
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  select * into r from public.delivery_requests where id = p_request_id for update;
  if not found or r.assigned_rider_id is distinct from (select auth.uid()) or not private.has_role('rider') then
    raise exception 'trip_missing';
  end if;
  return r;
end;
$$;

create or replace function public.rider_confirm_pickup(p_request_id uuid)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  r public.delivery_requests;
  o public.orders;
begin
  r := private.my_trip_for_update(p_request_id);
  if r.status in ('picked_up', 'on_the_way', 'delivered') then return r.status::text; end if;
  if r.status <> 'rider_assigned' then raise exception 'not_at_this_step'; end if;
  select * into o from public.orders where id = r.order_id for update;
  if o.status not in ('rider_assigned', 'ready_for_pickup') then raise exception 'not_at_this_step'; end if;

  update public.delivery_requests set status = 'picked_up', picked_up_at = now() where id = r.id;
  update public.orders set status = 'picked_up' where id = o.id;
  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'Order ' || o.order_number || ' is on the way',
     'Have your 4-digit delivery code ready. Your rider needs it to hand over the food.', '/orders/' || o.id);
  return 'picked_up';
end;
$$;

create or replace function public.rider_report_problem(p_request_id uuid, p_kind text, p_note text default null, p_hand_back boolean default false)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  r public.delivery_requests;
  o public.orders;
  v_note text := nullif(btrim(left(p_note, 500)), '');
  v_kinds text[] := array['kitchen_closed', 'food_not_ready', 'cant_reach_customer', 'wrong_address', 'vehicle_problem', 'other'];
begin
  r := private.my_trip_for_update(p_request_id);
  if p_kind is null or not (p_kind = any (v_kinds)) then raise exception 'bad_problem'; end if;
  if r.status not in ('rider_assigned', 'picked_up', 'on_the_way') then raise exception 'not_at_this_step'; end if;
  -- Once the rider has the food they can't hand it to someone else through the app.
  if p_hand_back and r.status <> 'rider_assigned' then raise exception 'cannot_hand_back'; end if;

  insert into public.delivery_problems (delivery_request_id, order_id, rider_id, kind, note, handed_back)
  values (r.id, r.order_id, v_uid, p_kind, v_note, coalesce(p_hand_back, false));

  perform private.notify_operations(
    case when p_hand_back then 'Rider handed back ' else 'Rider reported a problem on ' end || r.order_number,
    replace(initcap(replace(p_kind, '_', ' ')), 'Cant', 'Can''t') || coalesce(': ' || v_note, ''),
    '/admin/orders');

  if p_hand_back then
    update public.delivery_requests
       set status = 'finding_rider',
           assigned_rider_id = null, assigned_rider_name = null, rider_phone = null, rider_vehicle = null,
           rider_lat = null, rider_lng = null, rider_location_at = null, accepted_at = null,
           rejected_rider_ids = rejected_rider_ids || v_uid,
           attempt_number = attempt_number + 1, dispatched_at = now()
     where id = r.id;
    select * into o from public.orders where id = r.order_id for update;
    update public.orders
       set rider_id = null, rider_name = null,
           status = case when status = 'rider_assigned' then 'ready_for_pickup'::public.order_status else status end
     where id = o.id;
    update public.rider_status
       set active_delivery_id = null,
           availability = case when availability = 'busy' then 'available'::public.rider_availability else availability end
     where user_id = v_uid;
    insert into public.notifications (user_id, type, title, body, link) values
      (o.customer_id, 'order', 'Finding you another rider', 'Your first rider couldn''t make it. We''re finding another one for ' || o.order_number || '.', '/orders/' || o.id);
    perform private.run_dispatch();
    return 'handed_back';
  end if;
  return 'reported';
end;
$$;

-- "Busy area" tip on rider Home: the kitchen area with the most deliveries in the last hour (3+).
create or replace function public.rider_busy_area()
returns table (area text, requests int)
language sql stable security definer set search_path = '' as $$
  select a.area, count(*)::int
    from public.delivery_requests dr
    cross join lateral (
      select coalesce(
        (select nullif(c.service_areas[1], '') from public.chef_profiles c where c.user_id = dr.provider_user_id and dr.vendor_type = 'chef' limit 1),
        (select nullif(v.city, '') from public.vendor_profiles v where v.user_id = dr.provider_user_id and dr.vendor_type = 'fruit_and_blend' limit 1)
      ) as area
    ) a
   where private.has_role('rider') and dr.created_at > now() - interval '1 hour' and a.area is not null
   group by a.area
  having count(*) >= 3
   order by count(*) desc
   limit 1;
$$;

-- Grants -----------------------------------------------------------------------------------------
revoke execute on function private.distance_km(double precision, double precision, double precision, double precision) from public, anon, authenticated;
revoke execute on function private.offer_radius_km(int, public.dispatch_config) from public, anon, authenticated;
revoke execute on function private.rider_fee(numeric) from public, anon, authenticated;
revoke execute on function private.notify_operations(text, text, text) from public, anon, authenticated;
revoke execute on function private.my_rider_status() from public, anon, authenticated;
revoke execute on function private.run_dispatch() from public, anon, authenticated;
revoke execute on function private.my_trip_for_update(uuid) from public, anon, authenticated;
revoke execute on function private.check_location(double precision, double precision) from public, anon, authenticated;

revoke execute on function public.rider_set_online(boolean, double precision, double precision) from public, anon;
revoke execute on function public.rider_ping(double precision, double precision) from public, anon;
revoke execute on function public.rider_respond_to_offer(uuid, boolean) from public, anon;
revoke execute on function public.rider_confirm_pickup(uuid) from public, anon;
revoke execute on function public.rider_report_problem(uuid, text, text, boolean) from public, anon;
revoke execute on function public.rider_busy_area() from public, anon;
grant execute on function public.rider_set_online(boolean, double precision, double precision) to authenticated;
grant execute on function public.rider_ping(double precision, double precision) to authenticated;
grant execute on function public.rider_respond_to_offer(uuid, boolean) to authenticated;
grant execute on function public.rider_confirm_pickup(uuid) to authenticated;
grant execute on function public.rider_report_problem(uuid, text, text, boolean) to authenticated;
grant execute on function public.rider_busy_area() to authenticated;

-- Chef dashboard (task 9): accept/decline and ready-for-pickup, kitchen earnings with a commission
-- that is a setting, opening hours, and verification documents a chef can renew but never approve.
--
-- chef_respond_to_order  the order's chef. Accept (moves it to preparing, sets a ready-by time) or
--                        decline (cancels it, puts stock back, marks a paid order for refund).
-- chef_mark_ready        the order's chef. Moves a preparing order to ready_for_pickup and opens the
--                        delivery request the rider app (task 10) dispatches.
-- Earnings               when an order is delivered, a trigger writes the chef's ledger entry using
--                        the commission rate in public.commission_rates at that moment.
-- Self-approval          nobody can verify their own kitchen, shop or practice, review their own
--                        documents, or approve their own application, even if they are also a
--                        verification admin.

-- 1. Commission rates -------------------------------------------------------------------------
-- A setting, not a constant: finance admins change it (Fees & settings, task 14). 10% for chefs is
-- the figure from the design and is still unconfirmed, so it is stored with confirmed = false.
create table public.commission_rates (
  subject_type text primary key check (subject_type in ('chef', 'fruit_and_blend', 'dietitian')),
  rate_percent numeric(5,2) not null check (rate_percent between 0 and 100),
  confirmed boolean not null default false,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.commission_rates (subject_type, rate_percent, confirmed) values ('chef', 10, false);

create or replace function private.stamp_commission_change()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  new.updated_by := (select auth.uid());
  return new;
end;
$$;
create trigger commission_rates_stamp before update on public.commission_rates
  for each row execute function private.stamp_commission_change();

alter table public.commission_rates enable row level security;
create policy "commission_rates: signed-in reads" on public.commission_rates for select to authenticated using (true);
create policy "commission_rates: finance updates" on public.commission_rates for update to authenticated
  using (private.is_admin('finance')) with check (private.is_admin('finance'));
grant select on public.commission_rates to authenticated;
grant update (rate_percent, confirmed) on public.commission_rates to authenticated;

-- How long a kitchen has to answer a new order. Shown as the "Respond in 2:40" countdown.
-- Nothing cancels a late order automatically yet (that needs a scheduled job; operations can cancel).
alter table public.dispatch_config
  add column chef_response_mins int not null default 5 check (chef_response_mins between 1 and 60);
grant update (chef_response_mins) on public.dispatch_config to authenticated;

-- 2. Order timestamps the kitchen screens need ------------------------------------------------
alter table public.orders
  add column kitchen_notified_at timestamptz,
  add column accepted_at timestamptz,
  add column ready_by timestamptz,
  add column ready_at timestamptz,
  add column decline_reason text check (decline_reason is null or char_length(decline_reason) <= 200);

create or replace function private.stamp_order_status()
returns trigger language plpgsql set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'awaiting_chef' and new.kitchen_notified_at is null then new.kitchen_notified_at := now(); end if;
    if new.status in ('accepted', 'preparing') and new.accepted_at is null then new.accepted_at := now(); end if;
    if new.status = 'ready_for_pickup' and new.ready_at is null then new.ready_at := now(); end if;
  end if;
  return new;
end;
$$;
create trigger orders_stamp_status before update of status on public.orders
  for each row execute function private.stamp_order_status();

-- Orders already waiting when this ran.
update public.orders set kitchen_notified_at = updated_at where status = 'awaiting_chef' and kitchen_notified_at is null;

create index orders_kitchen_status_idx on public.orders (chef_profile_id, status);

-- 3. Opening hours ---------------------------------------------------------------------------
alter table public.chef_profiles
  add column opening_days text[] not null default '{}'
    check (opening_days <@ array['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun']),
  add column opens_at time,
  add column closes_at time,
  add constraint chef_profiles_hours_pair check ((opens_at is null) = (closes_at is null));
grant update (opening_days, opens_at, closes_at) on public.chef_profiles to authenticated;

-- 4. Nobody verifies themselves ---------------------------------------------------------------
-- Column grants already stop a chef changing verification_status. This also stops a chef who is
-- a verification admin as well from doing it to their own listing.
create or replace function private.guard_self_verification()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.verification_status is distinct from old.verification_status
     and (select auth.uid()) is not null and (select auth.uid()) = old.user_id then
    raise exception 'cannot_verify_self';
  end if;
  return new;
end;
$$;
create trigger chef_profiles_no_self_verification before update on public.chef_profiles
  for each row execute function private.guard_self_verification();
create trigger vendor_profiles_no_self_verification before update on public.vendor_profiles
  for each row execute function private.guard_self_verification();
create trigger dietitian_profiles_no_self_verification before update on public.dietitian_profiles
  for each row execute function private.guard_self_verification();

-- Applications: on their own application everyone follows the applicant rules, admins included.
create or replace function private.guard_application_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.role()) = 'authenticated' then
    if old.user_id = (select auth.uid()) then
      if new.review_note is distinct from old.review_note then
        raise exception 'review_note is set by reviewers only';
      end if;
      if new.status is distinct from old.status and new.status not in ('draft', 'submitted') then
        raise exception 'cannot_review_own_application';
      end if;
      if new.status = 'submitted' and old.status is distinct from 'submitted' then
        new.submitted_at := now();
      end if;
    elsif not private.is_admin('verification') then
      if new.review_note is distinct from old.review_note then
        raise exception 'review_note is set by reviewers only';
      end if;
    end if;
  end if;
  return new;
end;
$$;

-- 5. Verification documents --------------------------------------------------------------------
-- One row per uploaded document (ID, health certificate, kitchen photos...), so each can be
-- approved, rejected or renewed on its own. Files stay in the private-documents bucket under the
-- owner's folder. Only the owner and verification admins can read the rows; nobody else, not even
-- other admins. Owners add (renewals); only a verification admin who is not the owner reviews.
-- Approving an application (task 13) should copy its documents in here as approved.
create table public.verification_documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  role public.app_role not null check (role in ('chef', 'fruit_and_blend', 'rider', 'dietitian')),
  kind text not null check (kind ~ '^[a-z_]{2,40}$'),
  label text not null check (char_length(label) between 1 and 80),
  path text not null check (path ~ '^[0-9a-f-]{36}/(verification|applications/[0-9a-f-]{36})/[a-z_]+-[a-z0-9]{8,40}\.(jpg|jpeg|png|webp|pdf)$'),
  file_name text check (file_name is null or char_length(file_name) <= 80),
  status text not null default 'submitted' check (status in ('submitted', 'approved', 'rejected', 'expired')),
  expires_at date,
  review_note text check (review_note is null or char_length(review_note) <= 500),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (split_part(path, '/', 1) = user_id::text),
  check (reviewed_by is null or reviewed_by <> user_id)
);
create index verification_documents_owner_idx on public.verification_documents (user_id, role, kind, created_at desc);
create index verification_documents_status_idx on public.verification_documents (status);
create trigger verification_documents_updated_at before update on public.verification_documents
  for each row execute function private.set_updated_at();

create or replace function private.guard_document_review()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is not null and v_uid = old.user_id then raise exception 'cannot_review_own_document'; end if;
  if new.status is distinct from old.status or new.review_note is distinct from old.review_note then
    new.reviewed_by := v_uid;
    new.reviewed_at := now();
  end if;
  return new;
end;
$$;
create trigger verification_documents_review before update on public.verification_documents
  for each row execute function private.guard_document_review();

alter table public.verification_documents enable row level security;
create policy "verification_documents: owner reads" on public.verification_documents for select to authenticated
  using (user_id = (select auth.uid()));
create policy "verification_documents: verification admins read" on public.verification_documents for select to authenticated
  using (private.is_admin('verification'));
create policy "verification_documents: owner adds for a role they hold" on public.verification_documents for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'submitted' and private.has_role(role)
              and split_part(path, '/', 2) = 'verification');
create policy "verification_documents: verification admins review others" on public.verification_documents for update to authenticated
  using (private.is_admin('verification') and user_id <> (select auth.uid()))
  with check (private.is_admin('verification') and user_id <> (select auth.uid()));
grant select on public.verification_documents to authenticated;
grant insert (role, kind, label, path, file_name, expires_at) on public.verification_documents to authenticated;
grant update (status, review_note, expires_at) on public.verification_documents to authenticated;

-- 6. Kitchen earnings ledger --------------------------------------------------------------------
alter table public.ledger_entries
  add column fee_rate numeric(5,2) check (fee_rate between 0 and 100),
  add column is_test boolean not null default false;

-- Delivered chef order -> the chef's earning: food subtotal less the commission at that moment.
-- Delivery and service fees are not the chef's. Test orders are recorded with is_test so they can
-- never be withdrawn.
create or replace function private.record_kitchen_earning()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_rate numeric(5,2);
  v_fee numeric(12,2);
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' and new.vendor_type = 'chef' then
    select rate_percent into v_rate from public.commission_rates where subject_type = 'chef';
    v_rate := coalesce(v_rate, 0);
    v_fee := round(new.subtotal * v_rate / 100, 2);
    insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id,
        gross_amount, platform_fee, eligible_amount, status, fee_rate, is_test, note)
    values (new.provider_user_id, 'chef', new.provider_name, 'order', new.id,
        new.subtotal, v_fee, new.subtotal - v_fee, 'eligible', v_rate, new.is_test,
        'Order ' || new.order_number)
    on conflict (subject_user_id, source_type, source_id) do nothing;
  end if;
  return null;
end;
$$;
create trigger orders_record_kitchen_earning after update of status on public.orders
  for each row execute function private.record_kitchen_earning();

-- 7. Kitchen order actions -----------------------------------------------------------------------
-- Errors: not_signed_in, order_missing (also for someone else's order), order_not_new,
-- order_not_preparing. Both return the order's status afterwards, and a repeated tap is harmless.

create or replace function private.kitchen_order_for_update(p_order_id uuid)
returns public.orders language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.provider_user_id is distinct from (select auth.uid()) or o.vendor_type <> 'chef'
     or not private.has_role('chef') then
    raise exception 'order_missing';
  end if;
  return o;
end;
$$;
revoke execute on function private.kitchen_order_for_update(uuid) from public, anon, authenticated;

create or replace function public.chef_respond_to_order(p_order_id uuid, p_accept boolean, p_reason text default null)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
  v_prep int;
  v_ready timestamptz;
  v_reason text := nullif(btrim(left(p_reason, 200)), '');
begin
  o := private.kitchen_order_for_update(p_order_id);

  if p_accept then
    if o.status in ('accepted', 'preparing') then return o.status::text; end if;
    if o.status not in ('paid', 'awaiting_chef') then raise exception 'order_not_new'; end if;
    v_prep := coalesce(
      (select max(m.prep_minutes) from public.order_items i join public.menu_items m on m.id = i.menu_item_id where i.order_id = o.id),
      (select prep_time_mins from public.chef_profiles where id = o.chef_profile_id),
      30);
    v_ready := now() + make_interval(mins => v_prep);
    -- A scheduled order should be ready about 20 minutes before it is due, not straight away.
    if o.scheduled_for is not null and o.scheduled_for - interval '20 minutes' > v_ready then
      v_ready := o.scheduled_for - interval '20 minutes';
    end if;
    update public.orders set status = 'preparing', ready_by = v_ready where id = o.id;
    insert into public.notifications (user_id, type, title, body, link) values
      (o.customer_id, 'order', coalesce(o.provider_name, 'The kitchen') || ' accepted your order',
       'Order ' || o.order_number || ' is being prepared.', '/orders/' || o.id);
    return 'preparing';
  end if;

  if o.status = 'cancelled' then return 'cancelled'; end if;
  if o.status not in ('paid', 'awaiting_chef') then raise exception 'order_not_new'; end if;
  update public.orders
     set status = 'cancelled',
         decline_reason = v_reason,
         refund_status = case when payment_status = 'paid' then 'pending'::public.refund_status else refund_status end
   where id = o.id;
  -- Put back the stock confirm_order_payment took.
  update public.menu_items m set stock_quantity = m.stock_quantity + i.quantity
    from public.order_items i
   where i.order_id = o.id and i.menu_item_id = m.id and m.stock_quantity is not null;
  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'Order ' || o.order_number || ' was declined',
     coalesce(o.provider_name, 'The kitchen') || ' couldn''t take this order'
       || coalesce(': ' || v_reason, '') || '. '
       || case when o.payment_status = 'paid' then 'Your refund is on its way.'
               when o.is_test then 'Test order: no payment was taken.'
               else 'You have not been charged.' end,
     '/orders/' || o.id);
  return 'cancelled';
end;
$$;
revoke execute on function public.chef_respond_to_order(uuid, boolean, text) from public, anon;
grant execute on function public.chef_respond_to_order(uuid, boolean, text) to authenticated;

create or replace function public.chef_mark_ready(p_order_id uuid)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
  c public.chef_profiles;
begin
  o := private.kitchen_order_for_update(p_order_id);
  if o.status in ('ready_for_pickup', 'rider_assigned', 'picked_up', 'arriving', 'delivered') then
    return o.status::text;
  end if;
  if o.status not in ('accepted', 'preparing') then raise exception 'order_not_preparing'; end if;

  update public.orders set status = 'ready_for_pickup' where id = o.id;

  if o.order_type = 'delivery' then
    select * into c from public.chef_profiles where id = o.chef_profile_id;
    insert into public.delivery_requests (order_id, order_number, vendor_type, provider_user_id, provider_name,
        customer_id, pickup_address, pickup_lat, pickup_lng, delivery_address, delivery_lat, delivery_lng, city,
        distance_km, delivery_fee, status)
    values (o.id, o.order_number, 'chef', o.provider_user_id, coalesce(o.provider_name, c.full_name),
        o.customer_id, coalesce(o.pickup_address, c.pickup_address), c.pickup_lat, c.pickup_lng,
        o.delivery_address, o.delivery_lat, o.delivery_lng, o.city, o.distance_km, o.delivery_fee, 'finding_rider')
    on conflict (order_id) do nothing;
  end if;

  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'Order ' || o.order_number || ' is ready',
     case when o.order_type = 'delivery' then 'We''re finding a rider to bring it to you.' else 'It''s ready to collect.' end,
     '/orders/' || o.id);
  return 'ready_for_pickup';
end;
$$;
revoke execute on function public.chef_mark_ready(uuid) from public, anon;
grant execute on function public.chef_mark_ready(uuid) to authenticated;

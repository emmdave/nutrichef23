-- Checkout: turn the customer's cart into an order, and confirm payment for it.
--
-- place_order        customer (authenticated). Reads the saved cart and the chosen address,
--                    prices everything from the database and creates a pending_payment order.
--                    Nothing the browser sends can set a price.
-- confirm_order_payment
--                    server only (service_role). Called when a payment is confirmed: by the
--                    test payment stub today, by the Monnify webhook at launch. Moves the order
--                    to the kitchen, takes stock, issues the delivery code and empties the cart.
--
-- Test orders: while Monnify is not connected, the stub confirms orders with p_is_test = true.
-- They stay payment_status 'unpaid' and carry is_test = true so they can never be mistaken
-- for paid orders. system_control.allow_test_payments switches the stub off (turn it off
-- before launch).

alter table public.orders add column is_test boolean not null default false;
alter table public.system_control add column allow_test_payments boolean not null default true;

-- One order per checkout attempt, so a double tap or a retry never creates two orders.
create unique index orders_customer_checkout_uniq on public.orders (customer_id, checkout_reference);

-- The ₦500 service fee from the design. Finance admins can change it in Fees & settings.
insert into public.fee_configuration (service_type, fee_type, fee_value)
values ('food_order', 'fixed', 500)
on conflict (service_type) do nothing;

-- Delivery fee -------------------------------------------------------------------
-- Straight-line distance times the road multiplier; base fee covers included_km, then per_km_fee,
-- never below min_delivery_fee, rounded up to the next ₦50. Without coordinates on both ends the
-- base fee applies.
create or replace function private.delivery_quote(
  p_from_lat double precision, p_from_lng double precision,
  p_to_lat double precision, p_to_lng double precision,
  out distance_km numeric, out fee numeric)
language plpgsql stable set search_path = '' as $$
declare
  c public.dispatch_config;
  straight double precision;
begin
  select * into c from public.dispatch_config limit 1;
  if p_from_lat is null or p_from_lng is null or p_to_lat is null or p_to_lng is null then
    distance_km := null;
    fee := greatest(c.delivery_base_fee, c.min_delivery_fee);
    return;
  end if;
  straight := 2 * 6371 * asin(sqrt(
    power(sin(radians(p_to_lat - p_from_lat) / 2), 2)
    + cos(radians(p_from_lat)) * cos(radians(p_to_lat)) * power(sin(radians(p_to_lng - p_from_lng) / 2), 2)));
  distance_km := round((straight * c.road_distance_multiplier)::numeric, 2);
  fee := ceil(greatest(c.min_delivery_fee,
           c.delivery_base_fee + greatest(0, distance_km - c.included_km) * c.per_km_fee) / 50) * 50;
end;
$$;

-- quote_delivery: the delivery fee the checkout screen shows, for one of the caller's addresses
-- and a kitchen. Same sum place_order uses, so the screen and the order always agree.
create or replace function public.quote_delivery(p_address_id uuid, p_kitchen_type public.vendor_type, p_kitchen_id uuid)
returns table (distance_km numeric, fee numeric, too_far boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_addr public.addresses;
  v_lat double precision;
  v_lng double precision;
  q record;
begin
  select * into v_addr from public.addresses a where a.id = p_address_id and a.user_id = (select auth.uid());
  if not found then raise exception 'address_missing'; end if;
  if p_kitchen_type = 'chef' then
    select pickup_lat, pickup_lng into v_lat, v_lng from public.chef_profiles where id = p_kitchen_id;
  else
    select pickup_lat, pickup_lng into v_lat, v_lng from public.vendor_profiles where id = p_kitchen_id;
  end if;
  select * into q from private.delivery_quote(v_lat, v_lng, v_addr.lat, v_addr.lng);
  return query select q.distance_km, q.fee,
    coalesce(q.distance_km > (select max_delivery_distance_km from public.dispatch_config limit 1), false);
end;
$$;
revoke execute on function public.quote_delivery(uuid, public.vendor_type, uuid) from public, anon;
grant execute on function public.quote_delivery(uuid, public.vendor_type, uuid) to authenticated;

-- place_order --------------------------------------------------------------------
-- Errors are raised with a short code as the message (cart_empty, cart_changed, price_changed,
-- address_missing, kitchen_closed, too_far, bad_schedule, bad_payment_method, orders_paused,
-- not_signed_in); the app turns each into a sentence.
create or replace function public.place_order(
  p_address_id uuid,
  p_checkout_reference uuid,
  p_payment_method text default 'card',
  p_scheduled_for timestamptz default null,
  p_note text default null,
  p_expected_total numeric default null)
returns table (order_id uuid, order_number text, total numeric, is_new boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_existing public.orders;
  v_addr public.addresses;
  v_kitchens int;
  v_lines int;
  v_bad int;
  v_chef public.chef_profiles;
  v_vendor public.vendor_profiles;
  v_chef_id uuid;
  v_vendor_id uuid;
  v_provider_user uuid;
  v_provider_name text;
  v_pickup text;
  v_from_lat double precision;
  v_from_lng double precision;
  v_online boolean;
  v_subtotal numeric(12,2);
  v_service numeric(12,2);
  v_quote record;
  v_max_km numeric;
  v_total numeric(12,2);
  v_number text;
  v_order uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;

  -- Same checkout attempt again: hand back the order it already made.
  select * into v_existing from public.orders o
   where o.customer_id = v_uid and o.checkout_reference = p_checkout_reference::text;
  if found then
    return query select v_existing.id, v_existing.order_number, v_existing.total, false;
    return;
  end if;

  if (select pause_new_orders from public.system_control limit 1) then raise exception 'orders_paused'; end if;
  if p_payment_method is null or p_payment_method not in ('card', 'bank_transfer') then
    raise exception 'bad_payment_method';
  end if;
  if p_scheduled_for is not null
     and (p_scheduled_for < now() + interval '30 minutes' or p_scheduled_for > now() + interval '7 days') then
    raise exception 'bad_schedule';
  end if;

  select * into v_addr from public.addresses a where a.id = p_address_id and a.user_id = v_uid;
  if not found or coalesce(btrim(v_addr.full_address), '') = '' then raise exception 'address_missing'; end if;

  -- The saved cart, read defensively: the browser can write carts.items, so skip anything malformed.
  create temp table if not exists pg_temp.checkout_lines (
    menu_item_id uuid, quantity int, name text, price numeric(12,2),
    chef_id uuid, vendor_id uuid, live boolean, stock int, available boolean) on commit drop;
  truncate pg_temp.checkout_lines;
  insert into pg_temp.checkout_lines
  select l.menu_item_id, l.quantity, m.name, m.price, m.chef_profile_id, m.vendor_profile_id,
         coalesce(cp.verification_status = 'verified', vp.verification_status = 'verified', false),
         m.stock_quantity, coalesce(m.is_available, false)
    from (
      select (e ->> 'menu_item_id')::uuid as menu_item_id, sum((e ->> 'quantity')::numeric)::int as quantity
        from public.carts c, jsonb_array_elements(c.items) e
       where c.user_id = v_uid
         and jsonb_typeof(e) = 'object'
         and (e ->> 'menu_item_id') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
         and jsonb_typeof(e -> 'quantity') = 'number'
         and (e ->> 'quantity')::numeric between 1 and 20
         and (e ->> 'quantity')::numeric = trunc((e ->> 'quantity')::numeric)
       group by 1
    ) l
    left join public.menu_items m on m.id = l.menu_item_id
    left join public.chef_profiles cp on cp.id = m.chef_profile_id
    left join public.vendor_profiles vp on vp.id = m.vendor_profile_id;

  select count(*) into v_lines from pg_temp.checkout_lines;
  if v_lines = 0 then raise exception 'cart_empty'; end if;
  if v_lines > 30 then raise exception 'cart_changed'; end if;

  -- Every dish must still exist, be on sale, in stock, from a verified kitchen, at most 20 each.
  select count(*) into v_bad from pg_temp.checkout_lines
   where name is null or not live or not available or quantity > 20
      or (stock is not null and quantity > stock);
  if v_bad > 0 then raise exception 'cart_changed'; end if;

  select count(distinct coalesce(chef_id, vendor_id)) into v_kitchens from pg_temp.checkout_lines;
  if v_kitchens <> 1 then raise exception 'cart_changed'; end if;

  select chef_id, vendor_id into v_chef_id, v_vendor_id from pg_temp.checkout_lines limit 1;
  if v_chef_id is not null then
    select * into v_chef from public.chef_profiles where id = v_chef_id;
    v_provider_user := v_chef.user_id;
    v_provider_name := case when v_chef.full_name ~* '^chef\M' then btrim(v_chef.full_name) else 'Chef ' || btrim(v_chef.full_name) end;
    v_pickup := v_chef.pickup_address;
    v_from_lat := v_chef.pickup_lat; v_from_lng := v_chef.pickup_lng;
    v_online := v_chef.is_online;
  else
    select * into v_vendor from public.vendor_profiles where id = v_vendor_id;
    v_provider_user := v_vendor.user_id;
    v_provider_name := v_vendor.business_name;
    v_pickup := v_vendor.business_address;
    v_from_lat := v_vendor.pickup_lat; v_from_lng := v_vendor.pickup_lng;
    v_online := v_vendor.is_online;
  end if;
  -- A closed kitchen can still take orders scheduled for later.
  if not v_online and p_scheduled_for is null then raise exception 'kitchen_closed'; end if;

  select sum(price * quantity) into v_subtotal from pg_temp.checkout_lines;
  select coalesce(
           (select case when f.fee_type = 'fixed' then f.fee_value else round(v_subtotal * f.fee_value / 100) end
              from public.fee_configuration f where f.service_type = 'food_order' and f.active),
           0) into v_service;
  select * into v_quote from private.delivery_quote(v_from_lat, v_from_lng, v_addr.lat, v_addr.lng);
  select max_delivery_distance_km into v_max_km from public.dispatch_config limit 1;
  if v_quote.distance_km is not null and v_quote.distance_km > v_max_km then raise exception 'too_far'; end if;

  v_total := v_subtotal + v_service + v_quote.fee;
  if p_expected_total is not null and p_expected_total <> v_total then raise exception 'price_changed'; end if;

  loop
    v_number := 'NC-' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.orders o where o.order_number = v_number);
  end loop;

  select full_name into v_name from public.profiles where id = v_uid;

  insert into public.orders (
    order_number, checkout_reference, customer_id, vendor_type, chef_profile_id, vendor_profile_id,
    provider_user_id, provider_name, pickup_address, status, subtotal, service_fee, delivery_fee, total,
    distance_km, delivery_address, delivery_lat, delivery_lng, recipient_name, recipient_phone, landmark,
    delivery_instructions, scheduled_for, city, state, payment_method, payment_status, customer_note)
  values (
    v_number, p_checkout_reference::text, v_uid,
    case when v_chef_id is not null then 'chef' else 'fruit_and_blend' end::public.vendor_type,
    v_chef_id, v_vendor_id, v_provider_user, v_provider_name, v_pickup, 'pending_payment',
    v_subtotal, v_service, v_quote.fee, v_total, v_quote.distance_km,
    v_addr.full_address, v_addr.lat, v_addr.lng, coalesce(nullif(btrim(v_addr.recipient_name), ''), v_name),
    v_addr.recipient_phone, v_addr.landmark, v_addr.delivery_instructions, p_scheduled_for,
    v_addr.city, v_addr.state, p_payment_method, 'unpaid', nullif(btrim(left(p_note, 500)), ''))
  returning id into v_order;

  insert into public.order_items (order_id, menu_item_id, name, unit_price, quantity)
  select v_order, menu_item_id, name, price, quantity from pg_temp.checkout_lines;

  return query select v_order, v_number, v_total, true;
end;
$$;

revoke execute on function public.place_order(uuid, uuid, text, timestamptz, text, numeric) from public, anon;
grant execute on function public.place_order(uuid, uuid, text, timestamptz, text, numeric) to authenticated;
revoke execute on function private.delivery_quote(double precision, double precision, double precision, double precision) from public, anon, authenticated;

-- confirm_order_payment ------------------------------------------------------------
-- Server only. Idempotent: confirming an order that is already confirmed does nothing.
-- Errors: order_missing, order_not_pending, amount_mismatch, test_payments_off, out_of_stock.
create or replace function public.confirm_order_payment(
  p_order_id uuid, p_reference text, p_amount numeric, p_is_test boolean)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
  v_short int;
begin
  select * into o from public.orders where id = p_order_id for update;
  if not found then raise exception 'order_missing'; end if;
  if o.status <> 'pending_payment' then
    -- Already confirmed by the same kind of payment: a retried webhook or a double tap.
    if o.payment_reference = p_reference then return; end if;
    raise exception 'order_not_pending';
  end if;
  if p_amount is null or p_amount <> o.total then raise exception 'amount_mismatch'; end if;
  if p_is_test and not (select allow_test_payments from public.system_control limit 1) then
    raise exception 'test_payments_off';
  end if;

  -- Take stock now that the order is going ahead. Lock the dishes first.
  perform 1 from public.menu_items m where m.id in (select menu_item_id from public.order_items where order_id = o.id)
    order by m.id for update;
  select count(*) into v_short
    from public.order_items i join public.menu_items m on m.id = i.menu_item_id
   where i.order_id = o.id and m.stock_quantity is not null and m.stock_quantity < i.quantity;
  if v_short > 0 then raise exception 'out_of_stock'; end if;
  update public.menu_items m set stock_quantity = m.stock_quantity - i.quantity
    from public.order_items i
   where i.order_id = o.id and i.menu_item_id = m.id and m.stock_quantity is not null;

  update public.orders
     set status = 'awaiting_chef',
         payment_status = case when p_is_test then 'unpaid' else 'paid' end::public.payment_status,
         payment_reference = p_reference,
         is_test = p_is_test
   where id = o.id;

  insert into public.order_delivery_codes (order_id, code)
  values (o.id, lpad(((('x' || encode(extensions.gen_random_bytes(2), 'hex'))::bit(16)::int) % 10000)::text, 4, '0'))
  on conflict (order_id) do nothing;

  update public.carts set items = '[]'::jsonb where user_id = o.customer_id;

  insert into public.notifications (user_id, type, title, body, link) values
    (o.provider_user_id, 'order',
     case when p_is_test then 'New test order ' else 'New order ' end || o.order_number,
     case when p_is_test then 'Test order: no payment was taken. ' else '' end || 'Please accept or decline it.',
     case when o.vendor_type = 'chef' then '/chef/orders' else '/vendor/orders' end),
    (o.customer_id, 'order', 'Order ' || o.order_number || ' placed',
     case when p_is_test then 'Test order: no payment was taken. ' else '' end || 'We''ve sent it to ' || coalesce(o.provider_name, 'the kitchen') || '.',
     '/orders/' || o.id);
end;
$$;

revoke execute on function public.confirm_order_payment(uuid, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.confirm_order_payment(uuid, text, numeric, boolean) to service_role;

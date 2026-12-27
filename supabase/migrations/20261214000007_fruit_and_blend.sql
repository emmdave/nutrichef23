-- Fruit & Blend (task 11): the customer shop with "build your own" blends, and the vendor dashboard
-- with ingredient stock.
--
-- vendor_ingredients      a shop's ingredients with their stock (pieces, bunches, cups...). Customers
--                         see them only for verified shops (to build a blend).
-- menu_item_ingredients   how much of each ingredient one blend uses. When any ingredient runs short,
--                         menu_items.ingredients_short is set and the blend is hidden from customers;
--                         it comes back on its own when the vendor restocks.
-- Build your own          vendor_profiles.custom_blend_price (null = off) plus each ingredient's
--                         extra_price. A custom blend is one base, 1 to 4 fruits and at most one boost.
--                         The cart keeps only ingredient ids; place_order prices it from the database.
-- Stock                   confirm_order_payment takes ingredient stock (order_ingredient_use records
--                         what was taken), vendor_respond_to_order puts it back on decline.
-- Vendor orders           vendor_respond_to_order / vendor_mark_ready, the same flow as the chef's.
-- Commission              commission_rates row 'fruit_and_blend' (10%, confirmed = false: undecided).
--                         Delivered vendor orders write the vendor's ledger entry like chef orders.

-- 1. Commission is a setting --------------------------------------------------------------------
insert into public.commission_rates (subject_type, rate_percent, confirmed)
values ('fruit_and_blend', 10, false)
on conflict (subject_type) do nothing;

-- 2. Build your own price -------------------------------------------------------------------------
alter table public.vendor_profiles
  add column custom_blend_price numeric(12,2)
    check (custom_blend_price is null or custom_blend_price between 100 and 100000);
grant update (custom_blend_price) on public.vendor_profiles to authenticated;

-- 3. Ingredients ----------------------------------------------------------------------------------
create table public.vendor_ingredients (
  id uuid primary key default gen_random_uuid(),
  vendor_profile_id uuid not null references public.vendor_profiles (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  unit text not null default 'pieces' check (unit ~ '^[a-z][a-z ]{0,19}$'),
  stock numeric(10,2) not null default 0 check (stock between 0 and 100000),
  low_at numeric(10,2) not null default 3 check (low_at between 0 and 100000),
  full_at numeric(10,2) not null default 20 check (full_at > 0 and full_at <= 100000),
  kind text not null default 'fruit' check (kind in ('base', 'fruit', 'boost', 'other')),
  in_build_your_own boolean not null default true,
  -- How much of the stock one portion in a custom blend uses (e.g. 0.25 of a bunch).
  portion numeric(10,2) not null default 1 check (portion > 0 and portion <= 1000),
  extra_price numeric(12,2) not null default 0 check (extra_price between 0 and 50000),
  calories numeric(7,1) check (calories is null or calories between 0 and 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index vendor_ingredients_name_uniq on public.vendor_ingredients (vendor_profile_id, lower(btrim(name)));
create trigger vendor_ingredients_updated_at before update on public.vendor_ingredients
  for each row execute function private.set_updated_at();

create table public.menu_item_ingredients (
  menu_item_id uuid not null references public.menu_items (id) on delete cascade,
  ingredient_id uuid not null references public.vendor_ingredients (id) on delete cascade,
  amount numeric(10,2) not null default 1 check (amount > 0 and amount <= 1000),
  primary key (menu_item_id, ingredient_id)
);
create index menu_item_ingredients_ingredient_idx on public.menu_item_ingredients (ingredient_id);

-- A blend can only use its own shop's ingredients (never a chef dish, never another shop's stock).
create or replace function private.guard_blend_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.menu_items m join public.vendor_ingredients i on i.vendor_profile_id = m.vendor_profile_id
     where m.id = new.menu_item_id and i.id = new.ingredient_id) then
    raise exception 'ingredient_other_shop';
  end if;
  return new;
end;
$$;
create trigger menu_item_ingredients_same_shop before insert or update on public.menu_item_ingredients
  for each row execute function private.guard_blend_link();

-- Hidden when short --------------------------------------------------------------------------------
alter table public.menu_items add column ingredients_short boolean not null default false;

create or replace function private.blend_short(p_item uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.menu_item_ingredients l join public.vendor_ingredients i on i.id = l.ingredient_id
     where l.menu_item_id = p_item and i.stock < l.amount);
$$;
revoke execute on function private.blend_short(uuid) from public, anon, authenticated;

-- Always worked out here, whatever the browser sends.
create or replace function private.set_blend_short()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.ingredients_short := private.blend_short(new.id);
  return new;
end;
$$;
create trigger menu_items_blend_short before insert or update on public.menu_items
  for each row execute function private.set_blend_short();

create or replace function private.refresh_blend_short_from_link()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.menu_items set ingredients_short = ingredients_short
   where id in (coalesce(new.menu_item_id, old.menu_item_id), coalesce(old.menu_item_id, new.menu_item_id));
  return null;
end;
$$;
create trigger menu_item_ingredients_refresh after insert or update or delete on public.menu_item_ingredients
  for each row execute function private.refresh_blend_short_from_link();

create or replace function private.refresh_blend_short_from_stock()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.menu_items m set ingredients_short = m.ingredients_short
   where m.id in (select l.menu_item_id from public.menu_item_ingredients l where l.ingredient_id = new.id)
     and m.ingredients_short is distinct from private.blend_short(m.id);
  return null;
end;
$$;
create trigger vendor_ingredients_refresh after update of stock on public.vendor_ingredients
  for each row when (old.stock is distinct from new.stock)
  execute function private.refresh_blend_short_from_stock();

-- Access -----------------------------------------------------------------------------------------
alter table public.vendor_ingredients enable row level security;
alter table public.menu_item_ingredients enable row level security;

create policy "vendor_ingredients: public reads live shops" on public.vendor_ingredients for select to anon, authenticated
  using (private.listing_is_live(null, vendor_profile_id));
create policy "vendor_ingredients: owner reads" on public.vendor_ingredients for select to authenticated
  using (private.owns_vendor_profile(vendor_profile_id));
create policy "vendor_ingredients: admins read" on public.vendor_ingredients for select to authenticated
  using (private.is_admin('operations', 'verification', 'support'));
create policy "vendor_ingredients: owner adds" on public.vendor_ingredients for insert to authenticated
  with check (private.owns_vendor_profile(vendor_profile_id) and private.has_role('fruit_and_blend'));
create policy "vendor_ingredients: owner edits" on public.vendor_ingredients for update to authenticated
  using (private.owns_vendor_profile(vendor_profile_id)) with check (private.owns_vendor_profile(vendor_profile_id));
create policy "vendor_ingredients: owner removes" on public.vendor_ingredients for delete to authenticated
  using (private.owns_vendor_profile(vendor_profile_id));

create policy "menu_item_ingredients: public reads live" on public.menu_item_ingredients for select to anon, authenticated
  using (exists (select 1 from public.menu_items m where m.id = menu_item_id and private.listing_is_live(null, m.vendor_profile_id)));
create policy "menu_item_ingredients: owner reads" on public.menu_item_ingredients for select to authenticated
  using (exists (select 1 from public.menu_items m where m.id = menu_item_id and private.owns_vendor_profile(m.vendor_profile_id)));
create policy "menu_item_ingredients: owner manages" on public.menu_item_ingredients for all to authenticated
  using (exists (select 1 from public.menu_items m where m.id = menu_item_id and private.owns_vendor_profile(m.vendor_profile_id)))
  with check (exists (select 1 from public.menu_items m where m.id = menu_item_id and private.owns_vendor_profile(m.vendor_profile_id)));

grant select on public.vendor_ingredients, public.menu_item_ingredients to anon, authenticated;
grant insert (vendor_profile_id, name, unit, stock, low_at, full_at, kind, in_build_your_own, portion, extra_price, calories)
  on public.vendor_ingredients to authenticated;
grant update (name, unit, stock, low_at, full_at, kind, in_build_your_own, portion, extra_price, calories)
  on public.vendor_ingredients to authenticated;
grant delete on public.vendor_ingredients to authenticated;
grant insert, update (amount), delete on public.menu_item_ingredients to authenticated;

-- +1 / -1 on the stock screen. Relative, so it never overwrites stock an order just took.
-- Errors: not_signed_in, ingredient_missing (also someone else's), bad_amount.
create or replace function public.vendor_adjust_stock(p_ingredient_id uuid, p_delta numeric)
returns numeric
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_stock numeric;
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  if p_delta is null or p_delta = 0 or abs(p_delta) > 1000 then raise exception 'bad_amount'; end if;
  update public.vendor_ingredients i
     set stock = least(100000, greatest(0, i.stock + p_delta))
   where i.id = p_ingredient_id
     and private.has_role('fruit_and_blend')
     and exists (select 1 from public.vendor_profiles v where v.id = i.vendor_profile_id and v.user_id = (select auth.uid()))
  returning i.stock into v_stock;
  if not found then raise exception 'ingredient_missing'; end if;
  return v_stock;
end;
$$;
revoke execute on function public.vendor_adjust_stock(uuid, numeric) from public, anon;
grant execute on function public.vendor_adjust_stock(uuid, numeric) to authenticated;

-- 4. What an order takes ---------------------------------------------------------------------------
alter table public.order_items
  add column blend_ingredient_ids uuid[] check (blend_ingredient_ids is null or cardinality(blend_ingredient_ids) between 2 and 6);

-- Written by confirm_order_payment, read back when a declined order puts stock back. Functions only.
create table public.order_ingredient_use (
  order_id uuid not null references public.orders (id) on delete cascade,
  ingredient_id uuid not null references public.vendor_ingredients (id) on delete cascade,
  amount numeric(10,2) not null check (amount > 0),
  primary key (order_id, ingredient_id)
);
create index order_ingredient_use_ingredient_idx on public.order_ingredient_use (ingredient_id);
alter table public.order_ingredient_use enable row level security;
revoke all on public.order_ingredient_use from anon, authenticated;

create index orders_vendor_status_idx on public.orders (vendor_profile_id, status);

-- 5. place_order with blends ------------------------------------------------------------------------
-- Same as before (20261214000001_checkout.sql), plus:
--  * cart lines may be {"blend": {"vendor_id", "ingredient_ids": [...], "no_sugar"}, "quantity"}: a
--    custom blend, priced as the shop's custom_blend_price + each ingredient's extra_price;
--  * a blend whose ingredients ran short (ingredients_short) counts as unavailable;
--  * the ingredients the whole cart needs must be in stock, else 'ingredients_short'.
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
  v_uuid constant text := '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;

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

  create temp table if not exists pg_temp.checkout_lines (
    menu_item_id uuid, blend_ids uuid[], quantity int, name text, price numeric(12,2),
    chef_id uuid, vendor_id uuid, live boolean, stock int, available boolean, detail text) on commit drop;
  truncate pg_temp.checkout_lines;

  -- Dishes and shop blends.
  insert into pg_temp.checkout_lines (menu_item_id, quantity, name, price, chef_id, vendor_id, live, stock, available)
  select l.menu_item_id, l.quantity, m.name, m.price, m.chef_profile_id, m.vendor_profile_id,
         coalesce(cp.verification_status = 'verified', vp.verification_status = 'verified', false),
         m.stock_quantity, coalesce(m.is_available and not m.ingredients_short, false)
    from (
      select (e ->> 'menu_item_id')::uuid as menu_item_id, sum((e ->> 'quantity')::numeric)::int as quantity
        from public.carts c, jsonb_array_elements(c.items) e
       where c.user_id = v_uid
         and jsonb_typeof(e) = 'object'
         and (e ->> 'menu_item_id') ~* v_uuid
         and jsonb_typeof(e -> 'quantity') = 'number'
         and (e ->> 'quantity')::numeric between 1 and 20
         and (e ->> 'quantity')::numeric = trunc((e ->> 'quantity')::numeric)
       group by 1
    ) l
    left join public.menu_items m on m.id = l.menu_item_id
    left join public.chef_profiles cp on cp.id = m.chef_profile_id
    left join public.vendor_profiles vp on vp.id = m.vendor_profile_id;

  -- Custom blends: only ids come from the cart; the rules and prices come from the shop's rows.
  insert into pg_temp.checkout_lines (blend_ids, quantity, name, price, vendor_id, live, available, detail)
  select b.ids, b.quantity, 'Custom blend', vp.custom_blend_price + coalesce(agg.extra, 0), b.vendor_id,
         coalesce(vp.verification_status = 'verified', false),
         coalesce(vp.custom_blend_price is not null and agg.n = cardinality(b.ids) and agg.bases = 1
                  and agg.fruits between 1 and 4 and agg.boosts <= 1 and agg.others = 0 and agg.out_of_stock = 0, false),
         agg.names || case when b.no_sugar then ', no added sugar' else '' end
    from (
      select x.vendor_id, x.ids, x.no_sugar, sum(x.quantity)::int as quantity
        from (
          select (e -> 'blend' ->> 'vendor_id')::uuid as vendor_id,
                 (select array_agg(distinct (t #>> '{}')::uuid order by (t #>> '{}')::uuid)
                    from jsonb_array_elements(e -> 'blend' -> 'ingredient_ids') t) as ids,
                 coalesce(e -> 'blend' -> 'no_sugar' = 'true'::jsonb, false) as no_sugar,
                 (e ->> 'quantity')::numeric as quantity
            from public.carts c, jsonb_array_elements(c.items) e
           where c.user_id = v_uid
             and jsonb_typeof(e) = 'object'
             and jsonb_typeof(e -> 'blend') = 'object'
             and (e -> 'blend' ->> 'vendor_id') ~* v_uuid
             and jsonb_typeof(e -> 'blend' -> 'ingredient_ids') = 'array'
             and jsonb_array_length(e -> 'blend' -> 'ingredient_ids') between 2 and 6
             and not exists (select 1 from jsonb_array_elements(e -> 'blend' -> 'ingredient_ids') t
                              where jsonb_typeof(t) <> 'string' or (t #>> '{}') !~* v_uuid)
             and jsonb_typeof(e -> 'quantity') = 'number'
             and (e ->> 'quantity')::numeric between 1 and 20
             and (e ->> 'quantity')::numeric = trunc((e ->> 'quantity')::numeric)
        ) x
       group by 1, 2, 3
    ) b
    left join public.vendor_profiles vp on vp.id = b.vendor_id
    cross join lateral (
      select count(*) as n,
             count(*) filter (where i.kind = 'base' and i.in_build_your_own) as bases,
             count(*) filter (where i.kind = 'fruit' and i.in_build_your_own) as fruits,
             count(*) filter (where i.kind = 'boost' and i.in_build_your_own) as boosts,
             count(*) filter (where i.kind = 'other' or not i.in_build_your_own) as others,
             count(*) filter (where i.stock < i.portion) as out_of_stock,
             sum(i.extra_price) as extra,
             string_agg(i.name, ', ' order by case i.kind when 'base' then 0 when 'fruit' then 1 else 2 end, i.name) as names
        from public.vendor_ingredients i
       where i.id = any (b.ids) and i.vendor_profile_id = b.vendor_id
    ) agg;

  select count(*) into v_lines from pg_temp.checkout_lines;
  if v_lines = 0 then raise exception 'cart_empty'; end if;
  if v_lines > 30 then raise exception 'cart_changed'; end if;

  select count(*) into v_bad from pg_temp.checkout_lines
   where name is null or not live or not available or quantity > 20
      or (stock is not null and quantity > stock);
  if v_bad > 0 then raise exception 'cart_changed'; end if;

  select count(distinct coalesce(chef_id, vendor_id)) into v_kitchens from pg_temp.checkout_lines;
  if v_kitchens <> 1 then raise exception 'cart_changed'; end if;

  -- Enough of every ingredient for the whole cart (two blends can share a fruit).
  select count(*) into v_bad
    from (
      select u.ingredient_id, sum(u.need) as need
        from (
          select l.ingredient_id, l.amount * c.quantity as need
            from pg_temp.checkout_lines c join public.menu_item_ingredients l on l.menu_item_id = c.menu_item_id
          union all
          select i.id, i.portion * c.quantity
            from pg_temp.checkout_lines c join public.vendor_ingredients i on i.id = any (c.blend_ids)
        ) u
       group by u.ingredient_id
    ) n
    join public.vendor_ingredients i on i.id = n.ingredient_id
   where i.stock < n.need;
  if v_bad > 0 then raise exception 'ingredients_short'; end if;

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

  insert into public.order_items (order_id, menu_item_id, name, customizations, unit_price, quantity, blend_ingredient_ids)
  select v_order, menu_item_id, name, detail, price, quantity, blend_ids from pg_temp.checkout_lines;

  return query select v_order, v_number, v_total, true;
end;
$$;
revoke execute on function public.place_order(uuid, uuid, text, timestamptz, text, numeric) from public, anon;
grant execute on function public.place_order(uuid, uuid, text, timestamptz, text, numeric) to authenticated;

-- 6. confirm_order_payment takes ingredient stock too ------------------------------------------------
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
    if o.payment_reference = p_reference then return; end if;
    raise exception 'order_not_pending';
  end if;
  if p_amount is null or p_amount <> o.total then raise exception 'amount_mismatch'; end if;
  if p_is_test and not (select allow_test_payments from public.system_control limit 1) then
    raise exception 'test_payments_off';
  end if;

  perform 1 from public.menu_items m where m.id in (select menu_item_id from public.order_items where order_id = o.id)
    order by m.id for update;
  select count(*) into v_short
    from public.order_items i join public.menu_items m on m.id = i.menu_item_id
   where i.order_id = o.id and m.stock_quantity is not null and m.stock_quantity < i.quantity;
  if v_short > 0 then raise exception 'out_of_stock'; end if;

  -- Ingredients: what the shop's blends and any custom blends use, all together.
  insert into public.order_ingredient_use (order_id, ingredient_id, amount)
  select o.id, u.ingredient_id, sum(u.need)
    from (
      select l.ingredient_id, l.amount * i.quantity as need
        from public.order_items i join public.menu_item_ingredients l on l.menu_item_id = i.menu_item_id
       where i.order_id = o.id
      union all
      select g.id, g.portion * i.quantity
        from public.order_items i join public.vendor_ingredients g on g.id = any (i.blend_ingredient_ids)
       where i.order_id = o.id
    ) u
   group by u.ingredient_id
  on conflict do nothing;
  perform 1 from public.vendor_ingredients g
   where g.id in (select ingredient_id from public.order_ingredient_use where order_id = o.id)
   order by g.id for update;
  select count(*) into v_short
    from public.order_ingredient_use u join public.vendor_ingredients g on g.id = u.ingredient_id
   where u.order_id = o.id and g.stock < u.amount;
  if v_short > 0 then raise exception 'out_of_stock'; end if;

  update public.menu_items m set stock_quantity = m.stock_quantity - i.quantity
    from public.order_items i
   where i.order_id = o.id and i.menu_item_id = m.id and m.stock_quantity is not null;
  update public.vendor_ingredients g set stock = g.stock - u.amount
    from public.order_ingredient_use u
   where u.order_id = o.id and u.ingredient_id = g.id;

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

-- 7. Vendor order actions (same flow as the chef's) ---------------------------------------------------
create or replace function private.vendor_order_for_update(p_order_id uuid)
returns public.orders language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
begin
  if (select auth.uid()) is null then raise exception 'not_signed_in'; end if;
  select * into o from public.orders where id = p_order_id for update;
  if not found or o.provider_user_id is distinct from (select auth.uid()) or o.vendor_type <> 'fruit_and_blend'
     or not private.has_role('fruit_and_blend') then
    raise exception 'order_missing';
  end if;
  return o;
end;
$$;
revoke execute on function private.vendor_order_for_update(uuid) from public, anon, authenticated;

create or replace function public.vendor_respond_to_order(p_order_id uuid, p_accept boolean, p_reason text default null)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
  v_prep int;
  v_ready timestamptz;
  v_reason text := nullif(btrim(left(p_reason, 200)), '');
begin
  o := private.vendor_order_for_update(p_order_id);

  if p_accept then
    if o.status in ('accepted', 'preparing') then return o.status::text; end if;
    if o.status not in ('paid', 'awaiting_chef') then raise exception 'order_not_new'; end if;
    v_prep := coalesce(
      (select max(m.prep_minutes) from public.order_items i join public.menu_items m on m.id = i.menu_item_id where i.order_id = o.id),
      (select prep_time_mins from public.vendor_profiles where id = o.vendor_profile_id),
      10);
    v_ready := now() + make_interval(mins => v_prep);
    if o.scheduled_for is not null and o.scheduled_for - interval '20 minutes' > v_ready then
      v_ready := o.scheduled_for - interval '20 minutes';
    end if;
    update public.orders set status = 'preparing', ready_by = v_ready where id = o.id;
    insert into public.notifications (user_id, type, title, body, link) values
      (o.customer_id, 'order', coalesce(o.provider_name, 'The shop') || ' accepted your order',
       'Order ' || o.order_number || ' is being blended.', '/orders/' || o.id);
    return 'preparing';
  end if;

  if o.status = 'cancelled' then return 'cancelled'; end if;
  if o.status not in ('paid', 'awaiting_chef') then raise exception 'order_not_new'; end if;
  update public.orders
     set status = 'cancelled',
         decline_reason = v_reason,
         refund_status = case when payment_status = 'paid' then 'pending'::public.refund_status else refund_status end
   where id = o.id;
  update public.menu_items m set stock_quantity = m.stock_quantity + i.quantity
    from public.order_items i
   where i.order_id = o.id and i.menu_item_id = m.id and m.stock_quantity is not null;
  -- Put the ingredients back, once.
  update public.vendor_ingredients g set stock = least(100000, g.stock + u.amount)
    from public.order_ingredient_use u
   where u.order_id = o.id and u.ingredient_id = g.id;
  delete from public.order_ingredient_use where order_id = o.id;
  insert into public.notifications (user_id, type, title, body, link) values
    (o.customer_id, 'order', 'Order ' || o.order_number || ' was declined',
     coalesce(o.provider_name, 'The shop') || ' couldn''t take this order'
       || coalesce(': ' || v_reason, '') || '. '
       || case when o.payment_status = 'paid' then 'Your refund is on its way.'
               when o.is_test then 'Test order: no payment was taken.'
               else 'You have not been charged.' end,
     '/orders/' || o.id);
  return 'cancelled';
end;
$$;
revoke execute on function public.vendor_respond_to_order(uuid, boolean, text) from public, anon;
grant execute on function public.vendor_respond_to_order(uuid, boolean, text) to authenticated;

create or replace function public.vendor_mark_ready(p_order_id uuid)
returns text
language plpgsql volatile security definer set search_path = '' as $$
declare
  o public.orders;
  v public.vendor_profiles;
begin
  o := private.vendor_order_for_update(p_order_id);
  if o.status in ('ready_for_pickup', 'rider_assigned', 'picked_up', 'arriving', 'delivered') then
    return o.status::text;
  end if;
  if o.status not in ('accepted', 'preparing') then raise exception 'order_not_preparing'; end if;

  update public.orders set status = 'ready_for_pickup' where id = o.id;

  if o.order_type = 'delivery' then
    select * into v from public.vendor_profiles where id = o.vendor_profile_id;
    insert into public.delivery_requests (order_id, order_number, vendor_type, provider_user_id, provider_name,
        customer_id, pickup_address, pickup_lat, pickup_lng, delivery_address, delivery_lat, delivery_lng, city,
        distance_km, delivery_fee, status)
    values (o.id, o.order_number, 'fruit_and_blend', o.provider_user_id, coalesce(o.provider_name, v.business_name),
        o.customer_id, coalesce(o.pickup_address, v.business_address), v.pickup_lat, v.pickup_lng,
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
revoke execute on function public.vendor_mark_ready(uuid) from public, anon;
grant execute on function public.vendor_mark_ready(uuid) to authenticated;

-- 8. Earnings for both kinds of kitchen -------------------------------------------------------------
create or replace function private.record_kitchen_earning()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_rate numeric(5,2);
  v_fee numeric(12,2);
begin
  if new.status = 'delivered' and old.status is distinct from 'delivered' then
    select rate_percent into v_rate from public.commission_rates where subject_type = new.vendor_type::text;
    v_rate := coalesce(v_rate, 0);
    v_fee := round(new.subtotal * v_rate / 100, 2);
    insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id,
        gross_amount, platform_fee, eligible_amount, status, fee_rate, is_test, note)
    values (new.provider_user_id, new.vendor_type::text, new.provider_name, 'order', new.id,
        new.subtotal, v_fee, new.subtotal - v_fee, 'eligible', v_rate, new.is_test,
        'Order ' || new.order_number)
    on conflict (subject_user_id, source_type, source_id) do nothing;
  end if;
  return null;
end;
$$;

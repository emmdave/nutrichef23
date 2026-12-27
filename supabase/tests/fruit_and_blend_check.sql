-- Fruit & Blend check for NutriChef: ingredient stock hiding blends, who can change stock and
-- recipes, build-your-own pricing in place_order, ingredient stock taken on payment and put back on
-- decline, vendor accept / ready / dispatch, and the vendor commission setting on delivery.
-- Same pattern as the other checks: throwaway users and records in one transaction, acting as each
-- role. The block always ends by raising, with "FRUIT AND BLEND CHECK PASSED (n checks)" on success
-- or the first failing check otherwise, so nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_vendor uuid := gen_random_uuid();
  u_vendor2 uuid := gen_random_uuid();
  v_shop uuid;
  v_shop2 uuid;
  v_milk uuid; v_mango uuid; v_banana uuid; v_oats uuid; v_pine uuid; v_yog uuid;
  v_blend uuid;
  v_blend2 uuid;
  v_addr uuid;
  v_order uuid;
  v_order2 uuid;
  v_total numeric;
  v_status text;
  v_num numeric;
  o public.orders;
  l public.ledger_entries;
  n int;
  b boolean;
  t text;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'fb-customer@test.invalid'), (u_vendor, 'fb-vendor@test.invalid'), (u_vendor2, 'fb-vendor2@test.invalid');
  insert into public.user_roles (user_id, role) values (u_vendor, 'fruit_and_blend'), (u_vendor2, 'fruit_and_blend');
  insert into public.vendor_profiles (user_id, business_name, city, verification_status, is_online, custom_blend_price,
      business_address, pickup_lat, pickup_lng, prep_time_mins)
    values (u_vendor, 'Squeeze Blends', 'Lagos', 'verified', true, 1500, '4 Admiralty Way', 6.44, 3.47, 15) returning id into v_shop;
  insert into public.vendor_profiles (user_id, business_name, city) values (u_vendor2, 'Pending Juice', 'Lagos') returning id into v_shop2;

  insert into public.vendor_ingredients (vendor_profile_id, name, unit, stock, kind, calories) values
    (v_shop, 'Milk', 'cups', 10, 'base', 100) returning id into v_milk;
  insert into public.vendor_ingredients (vendor_profile_id, name, unit, stock, kind, extra_price, calories) values
    (v_shop, 'Mango', 'pieces', 5, 'fruit', 200, 60) returning id into v_mango;
  insert into public.vendor_ingredients (vendor_profile_id, name, unit, stock, kind, portion) values
    (v_shop, 'Banana', 'bunches', 1, 'fruit', 0.5) returning id into v_banana;
  insert into public.vendor_ingredients (vendor_profile_id, name, unit, stock, kind) values
    (v_shop, 'Oats', 'cups', 4, 'boost') returning id into v_oats;
  insert into public.vendor_ingredients (vendor_profile_id, name, unit, stock, kind) values
    (v_shop, 'Pineapple', 'pieces', 2, 'fruit') returning id into v_pine;
  insert into public.vendor_ingredients (vendor_profile_id, name, unit, stock, kind) values
    (v_shop2, 'Yoghurt', 'cups', 5, 'base') returning id into v_yog;
  insert into public.menu_items (vendor_profile_id, name, price, category) values (v_shop, 'Tropical green', 2500, 'Smoothies')
    returning id into v_blend;
  insert into public.menu_items (vendor_profile_id, name, price, category) values (v_shop2, 'Plain yoghurt', 1000, 'Smoothies')
    returning id into v_blend2;
  insert into public.menu_item_ingredients (menu_item_id, ingredient_id, amount) values (v_blend, v_pine, 1), (v_blend, v_mango, 1);

  -- Hidden when an ingredient runs short ------------------------------------------------------
  select ingredients_short into b from public.menu_items where id = v_blend;
  checks := checks + 1;
  if b then raise exception 'FAIL: blend short while every ingredient is in stock'; end if;
  update public.vendor_ingredients set stock = 0 where id = v_pine;
  select ingredients_short into b from public.menu_items where id = v_blend;
  checks := checks + 1;
  if not b then raise exception 'FAIL: blend not hidden when pineapple ran out'; end if;
  update public.vendor_ingredients set stock = 2 where id = v_pine;
  select ingredients_short into b from public.menu_items where id = v_blend;
  checks := checks + 1;
  if b then raise exception 'FAIL: blend not back after restocking'; end if;
  insert into public.menu_item_ingredients (menu_item_id, ingredient_id, amount) values (v_blend, v_banana, 2);
  select ingredients_short into b from public.menu_items where id = v_blend;
  checks := checks + 1;
  if not b then raise exception 'FAIL: adding an ingredient the shop lacks did not hide the blend'; end if;
  delete from public.menu_item_ingredients where menu_item_id = v_blend and ingredient_id = v_banana;
  select ingredients_short into b from public.menu_items where id = v_blend;
  checks := checks + 1;
  if b then raise exception 'FAIL: removing the ingredient did not bring the blend back'; end if;

  -- A blend can't use another shop's ingredient.
  msg := null;
  begin
    insert into public.menu_item_ingredients (menu_item_id, ingredient_id) values (v_blend2, v_mango);
  exception when others then msg := sqlerrm;
  end;
  checks := checks + 1;
  if msg is distinct from 'ingredient_other_shop' then raise exception 'FAIL: linked another shop''s ingredient (%)', msg; end if;

  -- Customer reads ------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.vendor_ingredients where vendor_profile_id = v_shop;
  checks := checks + 1;
  if n <> 5 then raise exception 'FAIL: customer sees % ingredients of a verified shop, expected 5', n; end if;
  select count(*) into n from public.vendor_ingredients where vendor_profile_id = v_shop2;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: customer sees ingredients of an unverified shop'; end if;
  update public.vendor_ingredients set stock = 99 where id = v_mango;
  reset role;
  select stock into v_num from public.vendor_ingredients where id = v_mango;
  checks := checks + 1;
  if v_num <> 5 then raise exception 'FAIL: customer changed stock'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null;
  begin
    perform public.vendor_adjust_stock(v_mango, 1);
  exception when others then msg := sqlerrm;
  end;
  reset role;
  checks := checks + 1;
  if msg is distinct from 'ingredient_missing' then raise exception 'FAIL: customer adjusted stock (%)', msg; end if;

  -- The other vendor ----------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_vendor2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.vendor_ingredients set stock = 0 where id = v_mango;
  delete from public.menu_item_ingredients where menu_item_id = v_blend;
  msg := null;
  begin
    perform public.vendor_adjust_stock(v_mango, -5);
  exception when others then msg := sqlerrm;
  end;
  checks := checks + 1;
  if msg is distinct from 'ingredient_missing' then raise exception 'FAIL: another vendor adjusted stock (%)', msg; end if;
  msg := null;
  begin
    insert into public.vendor_ingredients (vendor_profile_id, name, kind) values (v_shop, 'Sneaky', 'fruit');
  exception when others then msg := sqlerrm;
  end;
  checks := checks + 1;
  if msg is null then raise exception 'FAIL: another vendor added an ingredient to this shop'; end if;
  -- Their own shop isn't verified: they can still set up stock, and can't verify themselves.
  insert into public.vendor_ingredients (vendor_profile_id, name, kind) values (v_shop2, 'Apple', 'fruit');
  msg := null;
  begin
    update public.vendor_profiles set verification_status = 'verified' where id = v_shop2;
  exception when others then msg := sqlerrm;
  end;
  checks := checks + 1;
  if msg is null then raise exception 'FAIL: vendor verified their own shop'; end if;
  reset role;
  select stock into v_num from public.vendor_ingredients where id = v_mango;
  select count(*) into n from public.menu_item_ingredients where menu_item_id = v_blend;
  checks := checks + 1;
  if v_num <> 5 or n <> 2 then raise exception 'FAIL: another vendor changed this shop''s stock or recipe'; end if;
  select count(*) into n from public.vendor_ingredients where vendor_profile_id = v_shop2;
  checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: a pending vendor could not add their own ingredient'; end if;

  -- The owner ----------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_vendor, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_num := public.vendor_adjust_stock(v_oats, 1);
  checks := checks + 1;
  if v_num <> 5 then raise exception 'FAIL: +1 gave %', v_num; end if;
  v_num := public.vendor_adjust_stock(v_oats, -1);
  checks := checks + 1;
  if v_num <> 4 then raise exception 'FAIL: -1 gave %', v_num; end if;
  -- ingredients_short has no column grant, and the trigger would recompute it anyway.
  begin
    update public.menu_items set ingredients_short = true where id = v_blend;
  exception when others then null;
  end;
  select ingredients_short into b from public.menu_items where id = v_blend;
  checks := checks + 1;
  if b then raise exception 'FAIL: owner set ingredients_short by hand'; end if;
  reset role;

  -- place_order with a custom blend ----------------------------------------------------------------
  insert into public.addresses (user_id, full_address, lat, lng) values (u_customer, '12 Admiralty Way', 6.45, 3.48) returning id into v_addr;
  insert into public.carts (user_id, items) values (u_customer, jsonb_build_array(
      jsonb_build_object('menu_item_id', v_blend, 'quantity', 1),
      jsonb_build_object('blend', jsonb_build_object('vendor_id', v_shop, 'ingredient_ids', jsonb_build_array(v_oats, v_mango, v_milk), 'no_sugar', true), 'quantity', 2)))
    on conflict (user_id) do update set items = excluded.items;

  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select p.order_id, p.total into v_order, v_total from public.place_order(v_addr, gen_random_uuid()) p;
  reset role;
  select * into o from public.orders where id = v_order;
  checks := checks + 1;
  if o.subtotal <> 2500 + 2 * (1500 + 200) then raise exception 'FAIL: subtotal % (expected 5900)', o.subtotal; end if;
  checks := checks + 1;
  if o.vendor_type <> 'fruit_and_blend' or o.vendor_profile_id <> v_shop or o.provider_user_id <> u_vendor then
    raise exception 'FAIL: order not sent to the shop';
  end if;
  select customizations into t from public.order_items where order_id = v_order and menu_item_id is null;
  checks := checks + 1;
  if t is distinct from 'Milk, Mango, Oats, no added sugar' then raise exception 'FAIL: custom blend detail %', t; end if;
  select count(*) into n from public.order_items where order_id = v_order and cardinality(blend_ingredient_ids) = 3;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: custom blend ingredients not kept on the order line'; end if;

  -- Bad blends and too little stock are refused.
  update public.carts set items = jsonb_build_array(
      jsonb_build_object('blend', jsonb_build_object('vendor_id', v_shop, 'ingredient_ids', jsonb_build_array(v_milk, v_oats)), 'quantity', 1))
   where user_id = u_customer;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null;
  begin
    perform public.place_order(v_addr, gen_random_uuid());
  exception when others then msg := sqlerrm;
  end;
  reset role;
  checks := checks + 1;
  if msg is distinct from 'cart_changed' then raise exception 'FAIL: blend without fruit accepted (%)', msg; end if;

  update public.carts set items = jsonb_build_array(
      jsonb_build_object('blend', jsonb_build_object('vendor_id', v_shop, 'ingredient_ids', jsonb_build_array(v_milk, v_yog)), 'quantity', 1))
   where user_id = u_customer;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null;
  begin
    perform public.place_order(v_addr, gen_random_uuid());
  exception when others then msg := sqlerrm;
  end;
  reset role;
  checks := checks + 1;
  if msg is distinct from 'cart_changed' then raise exception 'FAIL: blend with another shop''s ingredient accepted (%)', msg; end if;

  update public.carts set items = jsonb_build_array(
      jsonb_build_object('menu_item_id', v_blend, 'quantity', 1),
      jsonb_build_object('blend', jsonb_build_object('vendor_id', v_shop, 'ingredient_ids', jsonb_build_array(v_milk, v_mango)), 'quantity', 5))
   where user_id = u_customer;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null;
  begin
    perform public.place_order(v_addr, gen_random_uuid());
  exception when others then msg := sqlerrm;
  end;
  reset role;
  checks := checks + 1;
  if msg is distinct from 'ingredients_short' then raise exception 'FAIL: 6 mangoes ordered with 5 in stock (%)', msg; end if;

  update public.carts set items = jsonb_build_array(
      jsonb_build_object('blend', jsonb_build_object('vendor_id', v_shop, 'ingredient_ids', jsonb_build_array(v_milk, v_banana)), 'quantity', 2))
   where user_id = u_customer;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select p.order_id into v_order2 from public.place_order(v_addr, gen_random_uuid()) p;
  reset role;
  checks := checks + 1;
  if v_order2 is null then raise exception 'FAIL: half-bunch portions not accepted'; end if;

  -- Payment takes stock ----------------------------------------------------------------------------
  perform public.confirm_order_payment(v_order, 'TEST-FB-1', v_total, true);
  select stock into v_num from public.vendor_ingredients where id = v_mango;
  checks := checks + 1;
  if v_num <> 2 then raise exception 'FAIL: mango stock % after order (expected 2)', v_num; end if;
  select stock into v_num from public.vendor_ingredients where id = v_milk;
  checks := checks + 1;
  if v_num <> 8 then raise exception 'FAIL: milk stock % after order (expected 8)', v_num; end if;
  select stock into v_num from public.vendor_ingredients where id = v_pine;
  checks := checks + 1;
  if v_num <> 1 then raise exception 'FAIL: pineapple stock % after order (expected 1)', v_num; end if;
  select total into v_total from public.orders where id = v_order2;
  perform public.confirm_order_payment(v_order2, 'TEST-FB-2', v_total, true);
  select stock into v_num from public.vendor_ingredients where id = v_banana;
  checks := checks + 1;
  if v_num <> 0 then raise exception 'FAIL: banana stock % after two half portions', v_num; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null;
  begin
    select count(*) into n from public.order_ingredient_use;
  exception when others then msg := sqlerrm;
  end;
  reset role;
  checks := checks + 1;
  if msg is null then raise exception 'FAIL: customer can read order_ingredient_use'; end if;

  -- Vendor order actions ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_vendor2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null;
  begin
    perform public.vendor_respond_to_order(v_order, true);
  exception when others then msg := sqlerrm;
  end;
  reset role;
  checks := checks + 1;
  if msg is distinct from 'order_missing' then raise exception 'FAIL: another vendor answered the order (%)', msg; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_vendor, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null;
  begin
    perform public.chef_respond_to_order(v_order, true);
  exception when others then msg := sqlerrm;
  end;
  checks := checks + 1;
  if msg is distinct from 'order_missing' then raise exception 'FAIL: chef function answered a shop order (%)', msg; end if;
  v_status := public.vendor_respond_to_order(v_order, true);
  checks := checks + 1;
  if v_status <> 'preparing' then raise exception 'FAIL: accept gave %', v_status; end if;
  v_status := public.vendor_respond_to_order(v_order2, false, 'Out of a fruit');
  checks := checks + 1;
  if v_status <> 'cancelled' then raise exception 'FAIL: decline gave %', v_status; end if;
  v_status := public.vendor_respond_to_order(v_order2, false, 'Out of a fruit');
  checks := checks + 1;
  if v_status <> 'cancelled' then raise exception 'FAIL: second decline tap gave %', v_status; end if;
  reset role;
  select stock into v_num from public.vendor_ingredients where id = v_banana;
  checks := checks + 1;
  if v_num <> 1 then raise exception 'FAIL: banana stock % after decline (expected 1, put back once)', v_num; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_vendor, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_status := public.vendor_mark_ready(v_order);
  reset role;
  checks := checks + 1;
  if v_status <> 'ready_for_pickup' then raise exception 'FAIL: ready gave %', v_status; end if;
  select count(*) into n from public.delivery_requests
   where order_id = v_order and vendor_type = 'fruit_and_blend' and pickup_lat = 6.44 and pickup_address = '4 Admiralty Way';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: no delivery request from the shop''s pickup point'; end if;

  -- Commission is a setting ------------------------------------------------------------------------
  select rate_percent into v_num from public.commission_rates where subject_type = 'fruit_and_blend';
  checks := checks + 1;
  if v_num is null then raise exception 'FAIL: no fruit_and_blend commission row'; end if;
  update public.commission_rates set rate_percent = 15 where subject_type = 'fruit_and_blend';
  update public.orders set status = 'delivered' where id = v_order;
  select * into l from public.ledger_entries where source_id = v_order and subject_type = 'fruit_and_blend';
  checks := checks + 1;
  if l.subject_type is distinct from 'fruit_and_blend' or l.subject_user_id <> u_vendor or l.fee_rate <> 15
     or l.platform_fee <> 885 or l.eligible_amount <> 5015 or not l.is_test then
    raise exception 'FAIL: vendor ledger entry wrong (% % % %)', l.subject_type, l.fee_rate, l.platform_fee, l.eligible_amount;
  end if;

  raise exception 'FRUIT AND BLEND CHECK PASSED (% checks)', checks;
end;
$$;

-- Checkout check for NutriChef: place_order and confirm_order_payment.
-- Same pattern as rls_check.sql: throwaway users and records in one transaction, acting as
-- each role. The block always ends by raising, with "CHECKOUT CHECK PASSED (n checks)" on
-- success or the first failing check otherwise, so nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_other uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_chef2 uuid := gen_random_uuid();
  v_chef uuid;
  v_chef2 uuid;
  v_jollof uuid;
  v_efo uuid;
  v_other_dish uuid;
  v_addr uuid;
  v_addr_far uuid;
  v_addr_near uuid;
  v_ref uuid := gen_random_uuid();
  r record;
  r2 record;
  q record;
  o public.orders;
  n int;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'co-customer@test.invalid'), (u_other, 'co-other@test.invalid'),
    (u_chef, 'co-chef@test.invalid'), (u_chef2, 'co-chef2@test.invalid');
  insert into public.user_roles (user_id, role) values (u_chef, 'chef'), (u_chef2, 'chef');
  insert into public.chef_profiles (user_id, full_name, city, verification_status, is_online, pickup_address, pickup_lat, pickup_lng)
    values (u_chef, 'Amara Obi', 'Lagos', 'verified', true, '12 Admiralty Way, Lekki', 6.4474, 3.4720) returning id into v_chef;
  insert into public.chef_profiles (user_id, full_name, city, verification_status, is_online)
    values (u_chef2, 'Tunde', 'Lagos', 'verified', true) returning id into v_chef2;
  insert into public.menu_items (chef_profile_id, name, price) values (v_chef, 'Jollof rice', 4500) returning id into v_jollof;
  insert into public.menu_items (chef_profile_id, name, price, stock_quantity) values (v_chef, 'Efo riro', 5200, 3) returning id into v_efo;
  insert into public.menu_items (chef_profile_id, name, price) values (v_chef2, 'Amala', 3000) returning id into v_other_dish;
  insert into public.addresses (user_id, label, full_address, city, recipient_phone)
    values (u_customer, 'Home', '5 Bourdillon Rd, Ikoyi', 'Lagos', '08012345678') returning id into v_addr;
  insert into public.addresses (user_id, label, full_address, city, lat, lng)
    values (u_customer, 'Abuja', '1 Aso Drive', 'Abuja', 9.07, 7.49) returning id into v_addr_far;
  insert into public.addresses (user_id, label, full_address, city, lat, lng)
    values (u_customer, 'Near', '3 Fola Osibo, Lekki', 'Lagos', 6.4400, 3.4650) returning id into v_addr_near;
  insert into public.carts (user_id, items) values (u_customer, jsonb_build_array(
    jsonb_build_object('menu_item_id', v_jollof, 'quantity', 1),
    jsonb_build_object('menu_item_id', v_efo, 'quantity', 2),
    jsonb_build_object('menu_item_id', 'not-a-uuid', 'quantity', 4),
    jsonb_build_object('menu_item_id', v_jollof, 'quantity', 1.5)));

  -- Customer -------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select * into r from public.place_order(v_addr, v_ref, 'card', null, '  extra pepper  ', 16400);
  checks := checks + 1;
  if not r.is_new or r.total <> 16400 then raise exception 'FAIL: total should be 14,900 + 500 + 1,000 = 16,400, got %', r.total; end if;
  reset role; -- reads every column, phone and address included (customers use order_delivery_details)
  select * into o from public.orders where id = r.order_id;
  set local role authenticated;
  checks := checks + 1;
  if o.status <> 'pending_payment' or o.payment_status <> 'unpaid' or o.is_test or o.delivery_fee <> 1000
     or o.service_fee <> 500 or o.provider_user_id <> u_chef or o.provider_name <> 'Chef Amara Obi'
     or o.customer_note <> 'extra pepper' or o.order_number !~ '^NC-[0-9]{6}$' then
    raise exception 'FAIL: order fields wrong: %', row_to_json(o);
  end if;
  select count(*) into n from public.order_items where order_id = r.order_id; checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: expected 2 order items (malformed lines skipped), got %', n; end if;

  select * into r2 from public.place_order(v_addr, v_ref, 'card', null, null, 16400); checks := checks + 1;
  if r2.is_new or r2.order_id <> r.order_id then raise exception 'FAIL: same checkout reference made a second order'; end if;

  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', null, null, 15000);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'price_changed' then raise exception 'FAIL: stale total accepted (%)', msg; end if;

  msg := null; begin perform public.place_order(v_addr_far, gen_random_uuid(), 'card', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'too_far' then raise exception 'FAIL: Abuja address accepted (%)', msg; end if;

  select * into r2 from public.place_order(v_addr_near, gen_random_uuid(), 'bank_transfer', null, null, null);
  reset role; select * into o from public.orders where id = r2.order_id; set local role authenticated; checks := checks + 1;
  if o.distance_km is null or o.delivery_fee < 1000 or o.delivery_fee::int % 50 <> 0 then
    raise exception 'FAIL: distance fee wrong: % km, ₦%', o.distance_km, o.delivery_fee;
  end if;
  select * into q from public.quote_delivery(v_addr_near, 'chef', v_chef); checks := checks + 1;
  if q.fee <> o.delivery_fee or q.distance_km <> o.distance_km or q.too_far then
    raise exception 'FAIL: quote_delivery (₦%) disagrees with the order (₦%)', q.fee, o.delivery_fee;
  end if;
  select * into q from public.quote_delivery(v_addr_far, 'chef', v_chef); checks := checks + 1;
  if not q.too_far then raise exception 'FAIL: quote_delivery should flag Abuja as too far'; end if;

  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', now() + interval '10 minutes', null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'bad_schedule' then raise exception 'FAIL: schedule 10 minutes ahead accepted (%)', msg; end if;

  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'cash', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'bad_payment_method' then raise exception 'FAIL: cash accepted (%)', msg; end if;

  msg := null; begin perform public.confirm_order_payment(r.order_id, 'TEST-x', 16400, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null or msg not like 'permission denied%' then raise exception 'FAIL: customer could confirm payment (%)', msg; end if;

  begin update public.orders set status = 'awaiting_chef' where id = r.order_id; msg := null;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: customer could change order status'; end if;
  reset role;

  -- Someone else can't use the customer's address --------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'address_missing' then raise exception 'FAIL: other user used the address (%)', msg; end if;
  msg := null; begin perform public.quote_delivery(v_addr, 'chef', v_chef);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'address_missing' then raise exception 'FAIL: other user quoted the address (%)', msg; end if;
  reset role;

  -- Visitor can't place orders ---------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: visitor could place an order'; end if;
  reset role;

  -- Server confirms a test payment -------------------------------------------------------
  set local role service_role;
  msg := null; begin perform public.confirm_order_payment(r.order_id, 'TEST-1', 16000, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'amount_mismatch' then raise exception 'FAIL: wrong amount accepted (%)', msg; end if;

  perform public.confirm_order_payment(r.order_id, 'TEST-1', 16400, true);
  perform public.confirm_order_payment(r.order_id, 'TEST-1', 16400, true); -- retry is a no-op
  reset role;
  select * into o from public.orders where id = r.order_id; checks := checks + 1;
  if o.status <> 'awaiting_chef' or o.payment_status <> 'unpaid' or not o.is_test then
    raise exception 'FAIL: test order should be awaiting_chef, unpaid, is_test: %', row_to_json(o);
  end if;
  select stock_quantity into n from public.menu_items where id = v_efo; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: stock should be 3 - 2 = 1, got %', n; end if;
  select count(*) into n from public.order_delivery_codes where order_id = r.order_id and code ~ '^[0-9]{4}$'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: no delivery code issued'; end if;
  select jsonb_array_length(items) into n from public.carts where user_id = u_customer; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: cart not emptied'; end if;
  select count(*) into n from public.notifications where user_id in (u_chef, u_customer) and body like 'Test order%'; checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: chef and customer should be notified, got %', n; end if;

  -- Empty cart now; a second order from the stock-limited dish fails at confirm ----------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'cart_empty' then raise exception 'FAIL: empty cart accepted (%)', msg; end if;

  update public.carts set items = jsonb_build_array(jsonb_build_object('menu_item_id', v_efo, 'quantity', 2));
  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'cart_changed' then raise exception 'FAIL: more than the stock accepted (%)', msg; end if;

  update public.carts set items = jsonb_build_array(jsonb_build_object('menu_item_id', v_jollof, 'quantity', 1),
                                                    jsonb_build_object('menu_item_id', v_other_dish, 'quantity', 1));
  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'cart_changed' then raise exception 'FAIL: two kitchens in one order (%)', msg; end if;
  reset role;

  update public.chef_profiles set is_online = false where id = v_chef;
  set local role authenticated;
  update public.carts set items = jsonb_build_array(jsonb_build_object('menu_item_id', v_jollof, 'quantity', 1));
  msg := null; begin perform public.place_order(v_addr, gen_random_uuid(), 'card', null, null, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'kitchen_closed' then raise exception 'FAIL: closed kitchen took an ASAP order (%)', msg; end if;
  select * into r2 from public.place_order(v_addr, gen_random_uuid(), 'card', now() + interval '3 hours', null, null); checks := checks + 1;
  if not r2.is_new then raise exception 'FAIL: closed kitchen should take a scheduled order'; end if;
  reset role;

  -- Test payments switched off (as at launch) ------------------------------------------
  update public.system_control set allow_test_payments = false;
  set local role service_role;
  msg := null; begin perform public.confirm_order_payment(r2.order_id, 'TEST-2', r2.total, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'test_payments_off' then raise exception 'FAIL: test payment accepted while switched off (%)', msg; end if;
  reset role;

  raise exception 'CHECKOUT CHECK PASSED (% checks)', checks;
end;
$$;

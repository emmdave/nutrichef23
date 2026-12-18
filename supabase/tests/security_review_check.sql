-- Security review check (task 17): who can read a customer's phone and address, a home cook's
-- pickup address, and what signed-out visitors can call. Same pattern as the other checks:
-- throwaway users and records in one transaction, acting as each role. The block always ends by
-- raising, with "SECURITY REVIEW CHECK PASSED (n checks)" on success or the first failing check
-- otherwise, so nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_rider uuid := gen_random_uuid();
  u_other_rider uuid := gen_random_uuid();
  u_stranger uuid := gen_random_uuid();
  u_ops uuid := gen_random_uuid();
  u_finance uuid := gen_random_uuid();
  v_chef uuid;
  v_order uuid;
  n int;
  t text;
  msg text;
  checks int := 0;
begin
  -- Grants on the API roles --------------------------------------------------------------------
  checks := checks + 1;
  if has_function_privilege('anon', 'public.rls_auto_enable()', 'execute')
     or has_function_privilege('authenticated', 'public.rls_auto_enable()', 'execute') then
    raise exception 'FAIL: rls_auto_enable can still be called through the API';
  end if;
  checks := checks + 1;
  if has_function_privilege('anon', 'public.order_delivery_details(uuid)', 'execute') then
    raise exception 'FAIL: signed-out visitors can call order_delivery_details';
  end if;
  foreach t in array array['pickup_address', 'pickup_lat', 'pickup_lng'] loop
    checks := checks + 1;
    if has_column_privilege('anon', 'public.chef_profiles', t, 'select')
       or has_column_privilege('authenticated', 'public.chef_profiles', t, 'select') then
      raise exception 'FAIL: chef_profiles.% is readable through the API', t;
    end if;
  end loop;
  foreach t in array array['recipient_phone', 'delivery_address', 'delivery_lat', 'delivery_lng', 'landmark', 'delivery_instructions'] loop
    checks := checks + 1;
    if has_column_privilege('authenticated', 'public.orders', t, 'select') then
      raise exception 'FAIL: orders.% is readable straight from the table', t;
    end if;
  end loop;
  foreach t in array array['delivery_address', 'delivery_lat', 'delivery_lng'] loop
    checks := checks + 1;
    if has_column_privilege('authenticated', 'public.delivery_requests', t, 'select') then
      raise exception 'FAIL: delivery_requests.% is readable straight from the table', t;
    end if;
  end loop;
  checks := checks + 1;
  if not has_column_privilege('anon', 'public.chef_profiles', 'kitchen_name', 'select')
     or not has_column_privilege('authenticated', 'public.orders', 'delivery_area', 'select')
     or not has_column_privilege('authenticated', 'public.delivery_requests', 'drop_area', 'select') then
    raise exception 'FAIL: a column the app needs is no longer readable';
  end if;
  checks := checks + 1;
  if has_column_privilege('authenticated', 'public.appointments', 'follow_up_note', 'update')
     or exists (select 1 from pg_policies where tablename = 'appointments' and policyname = 'appointments: dietitian adds notes') then
    raise exception 'FAIL: dietitians can still write notes into appointments (admins can read those)';
  end if;

  -- Neighbourhood only ---------------------------------------------------------------------------
  checks := checks + 1;
  if private.area_of('Plot 5, Admiralty Way, Lekki Phase 1, Lagos') is distinct from 'Lekki Phase 1'
     or private.area_of('12 Admiralty Way') is not null
     or private.area_of('Ikeja') is distinct from 'Ikeja'
     or private.area_of(null) is not null then
    raise exception 'FAIL: area_of does not match areaOf() in src/lib/rider/core.ts';
  end if;

  -- Records ----------------------------------------------------------------------------------------
  insert into auth.users (id, email) values
    (u_customer, 'sr-customer@test.invalid'), (u_chef, 'sr-chef@test.invalid'), (u_rider, 'sr-rider@test.invalid'),
    (u_other_rider, 'sr-rider2@test.invalid'), (u_stranger, 'sr-stranger@test.invalid'),
    (u_ops, 'sr-ops@test.invalid'), (u_finance, 'sr-finance@test.invalid');
  insert into public.user_roles (user_id, role) values (u_chef, 'chef'), (u_rider, 'rider'), (u_other_rider, 'rider');
  insert into public.user_roles (user_id, role, admin_role) values (u_ops, 'admin', 'operations'), (u_finance, 'admin', 'finance');
  insert into public.chef_profiles (user_id, full_name, city, verification_status, is_online, pickup_lat, pickup_lng, pickup_address)
    values (u_chef, 'Amara Obi', 'Lagos', 'verified', true, 6.4474, 3.4700, '5 Admiralty Way, Lekki') returning id into v_chef;
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, service_fee, delivery_fee, total, is_test, delivery_address, delivery_lat, delivery_lng,
      recipient_name, recipient_phone, rider_id)
    values ('NC-SR-1', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Amara''s Kitchen', 'picked_up',
      4500, 500, 1000, 6000, true, '14 Ikate Road, Ikate, Lagos', 6.4400, 3.4900, 'Tolu Ade', '+2348030000009', u_rider)
    returning id into v_order;
  checks := checks + 1;
  if (select delivery_area from public.orders where id = v_order) is distinct from 'Ikate' then
    raise exception 'FAIL: orders.delivery_area was not filled in';
  end if;

  -- Signed out: no home-cook address -------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  msg := null; begin perform pickup_address from public.chef_profiles where id = v_chef;
  exception when insufficient_privilege then msg := 'denied'; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a signed-out visitor read a home cook''s address'; end if;
  select count(*) into n from public.chef_profiles where id = v_chef; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: signed-out visitors can no longer see verified kitchens'; end if;
  reset role;

  -- Who gets the customer's phone and address ----------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order) where recipient_phone = '+2348030000009'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the customer cannot see their own delivery details'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.orders where id = v_order; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the kitchen can no longer see its order'; end if;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: the kitchen can read the customer''s phone and address'; end if;
  msg := null; begin perform recipient_phone from public.orders where id = v_order;
  exception when insufficient_privilege then msg := 'denied'; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: the kitchen read recipient_phone from the table'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the assigned rider cannot see where to deliver'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_other_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another rider can read the customer''s details'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_stranger, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: a stranger can read the customer''s details'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: operations cannot see delivery details'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: finance can read the customer''s phone and address'; end if;
  reset role;

  -- After delivery the rider loses them ----------------------------------------------------------
  update public.orders set status = 'delivered' where id = v_order;
  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: the rider still reads the customer''s details after delivery'; end if;
  select count(*) into n from public.orders where id = v_order and delivery_area = 'Ikate'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the rider lost the trip''s area for their history'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_details(v_order); checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the customer lost their delivery details after delivery'; end if;
  reset role;

  raise exception 'SECURITY REVIEW CHECK PASSED (% checks)', checks;
end;
$$;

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
  u_diet uuid := gen_random_uuid();
  v_diet uuid;
  v_appt uuid;
  ok boolean;
  v_chef uuid;
  v_order uuid;
  n int;
  t text;
  msg text;
  checks int := 0;
begin
  -- Grants on the API roles --------------------------------------------------------------------
  checks := checks + 1;
  -- Only hosted projects have this function.
  if to_regprocedure('public.rls_auto_enable()') is not null
     and (has_function_privilege('anon', to_regprocedure('public.rls_auto_enable()'), 'execute')
          or has_function_privilege('authenticated', to_regprocedure('public.rls_auto_enable()'), 'execute')) then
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
  -- Checkout saves the street line and the area (city) separately.
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, service_fee, delivery_fee, total, is_test, delivery_address, city)
    values ('NC-SR-2', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Amara''s Kitchen', 'paid',
      4500, 500, 1000, 6000, true, '12 Test Street', 'Lekki Phase 1') returning delivery_area into t;
  checks := checks + 1;
  if t is distinct from 'Lekki Phase 1' then
    raise exception 'FAIL: orders.delivery_area ignores the area typed at checkout (got %)', t;
  end if;
  insert into public.delivery_requests (order_id, order_number, customer_id, provider_user_id, provider_name, delivery_address, city, status)
    select id, order_number, customer_id, provider_user_id, provider_name, delivery_address, city, 'finding_rider' from public.orders where order_number = 'NC-SR-2'
    returning drop_area into t;
  checks := checks + 1;
  if t is distinct from 'Lekki Phase 1' then
    raise exception 'FAIL: delivery_requests.drop_area ignores the area typed at checkout (got %)', t;
  end if;
  delete from public.delivery_requests where order_number = 'NC-SR-2';
  delete from public.orders where order_number = 'NC-SR-2';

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

  -- A dietitian's access ends 90 days after the consultation (kobi, 18 Dec) ---------------------
  insert into auth.users (id, email) values (u_diet, 'sr-diet@test.invalid');
  insert into public.user_roles (user_id, role) values (u_diet, 'dietitian');
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status, fee_chat)
    values (u_diet, 'Ngozi Eze', 'Lagos', 'verified', 7500) returning id into v_diet;
  insert into public.appointments (booking_reference, patient_id, patient_name, dietitian_profile_id, dietitian_user_id,
      dietitian_name, consultation_type, scheduled_at, duration_minutes, status, consultation_fee, total, is_test, payment_status)
    values ('SR-000001', u_customer, 'Tolu Ade', v_diet, u_diet, 'Ngozi Eze', 'chat', now() - interval '100 days', 30,
      'completed', 7500, 7500, false, 'paid') returning id into v_appt;
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet, 'role', 'authenticated')::text, true);
  set local role authenticated;
  ok := private.is_dietitian_of(u_customer); checks := checks + 1;
  if ok then raise exception 'FAIL: a consultation 100 days ago still gives the dietitian access'; end if;
  msg := null; begin insert into public.patient_notes (patient_id, note) values (u_customer, 'Follow up');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a dietitian wrote notes 100 days after the consultation'; end if;
  reset role;
  update public.appointments set scheduled_at = now() - interval '10 days' where id = v_appt;
  set local role authenticated;
  ok := private.is_dietitian_of(u_customer); checks := checks + 1;
  if not ok then raise exception 'FAIL: a consultation 10 days ago gives no access'; end if;
  reset role;

  -- Support never reads consultation message text ---------------------------------------------------
  checks := checks + 1;
  if not exists (select 1 from pg_policies where tablename = 'chat_messages' and policyname = 'chat_messages: support reads'
                  and qual not like '%blocked%') then
    raise exception 'FAIL: support can still read blocked consultation messages';
  end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.support_blocked_messages(null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: a customer can list blocked messages (%)', msg; end if;
  reset role;

  raise exception 'SECURITY REVIEW CHECK PASSED (% checks)', checks;
end;
$$;

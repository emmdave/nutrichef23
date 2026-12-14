-- Delivery code check for NutriChef: who can read the code, verify_delivery_code and
-- reissue_delivery_code. Same pattern as checkout_check.sql: throwaway users and records in one
-- transaction, acting as each role. The block always ends by raising, with
-- "DELIVERY CODE CHECK PASSED (n checks)" on success or the first failing check otherwise, so
-- nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_rider uuid := gen_random_uuid();
  u_rider2 uuid := gen_random_uuid();
  u_ops uuid := gen_random_uuid();
  u_finance uuid := gen_random_uuid();
  v_chef uuid;
  v_order uuid;
  v_dr uuid;
  v_code text;
  v_wrong text;
  r record;
  o public.orders;
  n int;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'dc-customer@test.invalid'), (u_chef, 'dc-chef@test.invalid'),
    (u_rider, 'dc-rider@test.invalid'), (u_rider2, 'dc-rider2@test.invalid'),
    (u_ops, 'dc-ops@test.invalid'), (u_finance, 'dc-finance@test.invalid');
  insert into public.user_roles (user_id, role) values (u_chef, 'chef'), (u_rider, 'rider'), (u_rider2, 'rider');
  insert into public.user_roles (user_id, role, admin_role) values (u_ops, 'admin', 'operations'), (u_finance, 'admin', 'finance');
  insert into public.chef_profiles (user_id, full_name, city, verification_status, is_online)
    values (u_chef, 'Amara Obi', 'Lagos', 'verified', true) returning id into v_chef;
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id,
      provider_name, rider_id, rider_name, status, subtotal, total)
    values ('NC-DC-1', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Chef Amara', u_rider, 'Rider',
      'rider_assigned', 4500, 6000) returning id into v_order;
  insert into public.delivery_requests (order_id, order_number, provider_user_id, provider_name, customer_id,
      status, assigned_rider_id)
    values (v_order, 'NC-DC-1', u_chef, 'Chef Amara', u_customer, 'rider_assigned', u_rider) returning id into v_dr;
  insert into public.rider_status (user_id, availability, active_delivery_id) values (u_rider, 'busy', v_dr);
  insert into public.order_delivery_codes (order_id, code) values (v_order, private.new_delivery_code());
  select code into v_code from public.order_delivery_codes where order_id = v_order;
  v_wrong := lpad(((v_code::int + 1) % 10000)::text, 4, '0');

  -- Who can read the code ---------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_codes where order_id = v_order;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer cannot read their own delivery code'; end if;
  msg := null; begin perform public.verify_delivery_code(v_order, v_code);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_missing' then raise exception 'FAIL: customer could verify their own code (%)', msg; end if;
  msg := null; begin perform public.reissue_delivery_code(v_order);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: customer could reissue a code (%)', msg; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_codes;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: the rider can read the delivery code'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_codes;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: the chef can read the delivery code'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_codes;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: an operations admin can read the delivery code'; end if;
  reset role;

  -- Another rider ----------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_rider2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.verify_delivery_code(v_order, v_code);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_missing' then raise exception 'FAIL: another rider could verify the code (%)', msg; end if;
  reset role;

  -- The assigned rider ------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.verify_delivery_code(v_order, v_code);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_picked_up' then raise exception 'FAIL: delivered before pickup (%)', msg; end if;
  reset role;
  update public.orders set status = 'picked_up' where id = v_order;
  update public.delivery_requests set status = 'on_the_way' where id = v_dr;
  set local role authenticated;

  msg := null; begin perform public.verify_delivery_code(v_order, '12a4');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'bad_code' then raise exception 'FAIL: a non-digit code was accepted (%)', msg; end if;

  for i in 1..4 loop
    select * into r from public.verify_delivery_code(v_order, v_wrong);
    checks := checks + 1;
    if r.result <> 'wrong_code' or r.attempts_left <> 5 - i then
      raise exception 'FAIL: wrong code try % gave % / %', i, r.result, r.attempts_left;
    end if;
  end loop;
  select * into r from public.verify_delivery_code(v_order, v_wrong);
  checks := checks + 1;
  if r.result <> 'locked' then raise exception 'FAIL: fifth wrong code should lock, got %', r.result; end if;
  select * into r from public.verify_delivery_code(v_order, v_code);
  checks := checks + 1;
  if r.result <> 'locked' then raise exception 'FAIL: the right code worked after the lock (%)', r.result; end if;
  reset role;
  select count(*) into n from public.notifications where user_id = u_customer and title like 'Delivery code locked%';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer should get one "code locked" notification, got %', n; end if;

  -- Reissue ---------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.reissue_delivery_code(v_order);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: finance admin could reissue a code (%)', msg; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.reissue_delivery_code(v_order);
  reset role;
  select code, attempts into r from public.order_delivery_codes where order_id = v_order;
  checks := checks + 1;
  if r.attempts <> 0 then raise exception 'FAIL: reissue should reset the wrong-code count'; end if;
  v_code := r.code;

  -- Deliver -----------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select * into r from public.verify_delivery_code(v_order, v_code);
  checks := checks + 1;
  if r.result <> 'delivered' then raise exception 'FAIL: the right code gave %', r.result; end if;
  select * into r from public.verify_delivery_code(v_order, v_code);
  checks := checks + 1;
  if r.result <> 'already_delivered' then raise exception 'FAIL: a second tap gave %', r.result; end if;
  reset role;

  select * into o from public.orders where id = v_order;
  checks := checks + 1;
  if o.status <> 'delivered' then raise exception 'FAIL: order status is %', o.status; end if;
  select count(*) into n from public.delivery_requests where id = v_dr and status = 'delivered' and delivered_at is not null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: delivery request not marked delivered'; end if;
  select count(*) into n from public.rider_status where user_id = u_rider and active_delivery_id is null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: rider still has the delivery as active'; end if;
  select count(*) into n from public.notifications where title = 'Order NC-DC-1 delivered' and user_id in (u_customer, u_chef);
  checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: expected delivered notifications for customer and chef, got %', n; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.reissue_delivery_code(v_order);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_closed' then raise exception 'FAIL: reissued a code for a delivered order (%)', msg; end if;
  reset role;

  raise exception 'DELIVERY CODE CHECK PASSED (% checks)', checks;
end;
$$;

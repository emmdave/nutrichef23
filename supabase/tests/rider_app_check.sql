-- Rider app check for NutriChef: going online, dispatch and offers, accept/decline, pickup, the
-- delivery code finishing a trip, rider earnings with the rider-share setting, handing a delivery
-- back, the "no rider" alert and who can do what. Same pattern as the other checks: throwaway users
-- and records in one transaction, acting as each role. The block always ends by raising, with
-- "RIDER APP CHECK PASSED (n checks)" on success or the first failing check otherwise, so nothing
-- is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_near uuid := gen_random_uuid();   -- rider 1 km from the kitchen
  u_far uuid := gen_random_uuid();    -- rider about 8 km away
  u_stale uuid := gen_random_uuid();  -- rider online but not seen for 5 minutes
  u_stranger uuid := gen_random_uuid();
  u_ops uuid := gen_random_uuid();
  v_chef uuid;
  v_order uuid;
  v_order2 uuid;
  v_dr uuid;
  v_dr2 uuid;
  v_code text;
  v_result text;
  dr public.delivery_requests;
  rs public.rider_status;
  o public.orders;
  l public.ledger_entries;
  n int;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'ra-customer@test.invalid'), (u_chef, 'ra-chef@test.invalid'), (u_near, 'ra-near@test.invalid'),
    (u_far, 'ra-far@test.invalid'), (u_stale, 'ra-stale@test.invalid'), (u_stranger, 'ra-stranger@test.invalid'),
    (u_ops, 'ra-ops@test.invalid');
  update public.profiles set full_name = 'Musa Bello', phone = '+2348030000001' where id = u_near;
  insert into public.user_roles (user_id, role) values (u_chef, 'chef'), (u_near, 'rider'), (u_far, 'rider'), (u_stale, 'rider');
  insert into public.user_roles (user_id, role, admin_role) values (u_ops, 'admin', 'operations');
  insert into public.chef_profiles (user_id, full_name, city, verification_status, is_online, pickup_lat, pickup_lng, pickup_address)
    values (u_chef, 'Amara Obi', 'Lagos', 'verified', true, 6.4474, 3.4700, '5 Admiralty Way, Lekki') returning id into v_chef;
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, service_fee, delivery_fee, total, is_test, delivery_address, delivery_lat, delivery_lng, recipient_phone)
    values ('NC-RA-1', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Amara''s Kitchen', 'preparing',
      4500, 500, 1000, 6000, true, 'Ikate, Lekki', 6.4400, 3.4900, '+2348030000009') returning id into v_order;
  insert into public.order_delivery_codes (order_id, code) values (v_order, private.new_delivery_code());
  select code into v_code from public.order_delivery_codes where order_id = v_order;

  -- Only riders go online ---------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_stranger, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.rider_set_online(true, 6.45, 3.47);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_a_rider' then raise exception 'FAIL: a non-rider could go online (%)', msg; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_near, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.rider_set_online(true, 999, 3.47);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'bad_location' then raise exception 'FAIL: a bad position was accepted (%)', msg; end if;
  v_result := public.rider_set_online(true, 6.4500, 3.4750);
  checks := checks + 1;
  if v_result <> 'available' then raise exception 'FAIL: rider did not go online (%)', v_result; end if;
  msg := null; begin update public.rider_status set availability = 'busy' where user_id = u_near;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a rider could change their status directly'; end if;
  select count(*) into n from public.rider_shifts where user_id = u_near and ended_at is null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: going online did not open a shift'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_far, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.rider_set_online(true, 6.5000, 3.4300);
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_stale, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.rider_set_online(true, 6.4475, 3.4701);
  reset role;
  update public.rider_status set last_seen_at = now() - interval '5 minutes' where user_id = u_stale;

  -- Ready for pickup offers it to the nearest rider who is here --------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.chef_mark_ready(v_order);
  reset role;
  select * into dr from public.delivery_requests where order_id = v_order;
  v_dr := dr.id;
  checks := checks + 1;
  if dr.offered_rider_id is distinct from u_near then raise exception 'FAIL: offer went to % not the nearest rider', dr.offered_rider_id; end if;
  checks := checks + 1;
  if dr.rider_fee <> 800 or dr.offers_sent <> 1 then raise exception 'FAIL: rider fee % (want 800 = 80%% of 1000) or offers %', dr.rider_fee, dr.offers_sent; end if;
  checks := checks + 1;
  if dr.offer_expires_at <> now() + interval '25 seconds' then raise exception 'FAIL: offer should last 25 seconds'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_far, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.delivery_requests where id = v_dr;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: a rider without the offer can see it'; end if;
  msg := null; begin perform public.rider_respond_to_offer(v_dr, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'offer_missing' then raise exception 'FAIL: another rider could take the offer (%)', msg; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_near, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.delivery_requests where id = v_dr;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the offered rider cannot see the offer'; end if;
  select count(*) into n from public.orders where id = v_order;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: the offered rider can read the order (customer details) before accepting'; end if;
  v_result := public.rider_respond_to_offer(v_dr, false);
  reset role;
  select * into dr from public.delivery_requests where id = v_dr;
  checks := checks + 1;
  if v_result <> 'declined' or not (u_near = any (dr.rejected_rider_ids)) or dr.attempt_number <> 2 then
    raise exception 'FAIL: decline not recorded (%, attempt %)', v_result, dr.attempt_number;
  end if;
  checks := checks + 1;
  if dr.offered_rider_id is not null then raise exception 'FAIL: offer went to % although nobody else is in range or here', dr.offered_rider_id; end if;

  -- The search widens to the far rider -----------------------------------------------------
  update public.delivery_requests set attempt_number = 4 where id = v_dr;
  perform private.run_dispatch();
  select * into dr from public.delivery_requests where id = v_dr;
  checks := checks + 1;
  if dr.offered_rider_id is distinct from u_far then raise exception 'FAIL: wider search did not reach the far rider'; end if;

  -- An unanswered offer expires and counts --------------------------------------------------
  update public.delivery_requests set offer_expires_at = now() - interval '10 seconds' where id = v_dr;
  perform private.run_dispatch();
  select * into dr from public.delivery_requests where id = v_dr;
  checks := checks + 1;
  if dr.offered_rider_id is not null or not (u_far = any (dr.rejected_rider_ids)) then raise exception 'FAIL: expired offer not passed on'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_far, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.rider_respond_to_offer(v_dr, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'offer_gone' then raise exception 'FAIL: an expired offer could be accepted (%)', msg; end if;
  reset role;

  -- Accept -----------------------------------------------------------------------------------
  update public.delivery_requests set rejected_rider_ids = '{}', attempt_number = 1 where id = v_dr;
  perform private.run_dispatch();
  perform set_config('request.jwt.claims', json_build_object('sub', u_near, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_result := public.rider_respond_to_offer(v_dr, true);
  checks := checks + 1;
  if v_result <> 'rider_assigned' then raise exception 'FAIL: accept returned %', v_result; end if;
  v_result := public.rider_respond_to_offer(v_dr, true);
  checks := checks + 1;
  if v_result <> 'rider_assigned' then raise exception 'FAIL: a repeated accept tap failed (%)', v_result; end if;
  select count(*) into n from public.order_delivery_details(v_order) where recipient_phone is not null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the assigned rider cannot read the order'; end if;
  select count(*) into n from public.order_delivery_codes where order_id = v_order;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: the rider can read the delivery code'; end if;
  msg := null; begin perform public.verify_delivery_code(v_order, v_code);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_picked_up' then raise exception 'FAIL: delivery finished before pickup (%)', msg; end if;
  reset role;
  select * into o from public.orders where id = v_order;
  select * into rs from public.rider_status where user_id = u_near;
  checks := checks + 1;
  if o.status <> 'rider_assigned' or o.rider_id <> u_near or o.rider_name <> 'Musa Bello' then raise exception 'FAIL: order not assigned (%)', o.status; end if;
  checks := checks + 1;
  if rs.availability <> 'busy' or rs.active_delivery_id <> v_dr then raise exception 'FAIL: rider not marked busy on the trip'; end if;
  select count(*) into n from public.notifications where user_id = u_customer and title = 'A rider is on the way to the kitchen';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer not told a rider is coming'; end if;

  -- Pickup -----------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_far, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.rider_confirm_pickup(v_dr);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'trip_missing' then raise exception 'FAIL: another rider could confirm pickup (%)', msg; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_near, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_result := public.rider_confirm_pickup(v_dr);
  checks := checks + 1;
  if v_result <> 'picked_up' then raise exception 'FAIL: pickup returned %', v_result; end if;
  msg := null; begin perform public.rider_report_problem(v_dr, 'vehicle_problem', null, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'cannot_hand_back' then raise exception 'FAIL: rider could hand back food they already have (%)', msg; end if;
  perform public.rider_ping(6.4420, 3.4850);
  reset role;
  select * into dr from public.delivery_requests where id = v_dr;
  checks := checks + 1;
  if dr.rider_lat <> 6.4420 or dr.rider_location_at is null then raise exception 'FAIL: trip position not shared with tracking'; end if;
  select * into o from public.orders where id = v_order;
  checks := checks + 1;
  if o.status <> 'picked_up' then raise exception 'FAIL: order not picked up (%)', o.status; end if;

  -- The customer's code finishes it; the rider is paid their share -----------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_near, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select result into v_result from public.verify_delivery_code(v_order, v_code);
  checks := checks + 1;
  if v_result <> 'delivered' then raise exception 'FAIL: right code gave %', v_result; end if;
  select * into l from public.ledger_entries where subject_user_id = u_near and source_id = v_order;
  checks := checks + 1;
  if l.id is null then raise exception 'FAIL: the rider cannot read their earning'; end if;
  reset role;
  checks := checks + 1;
  if l.subject_type <> 'rider' or l.eligible_amount <> 800 or l.platform_fee <> 200 or not l.is_test or l.fee_rate <> 20 then
    raise exception 'FAIL: rider earning wrong (% / % / test %)', l.eligible_amount, l.platform_fee, l.is_test;
  end if;
  select * into rs from public.rider_status where user_id = u_near;
  checks := checks + 1;
  if rs.availability <> 'available' or rs.active_delivery_id is not null then raise exception 'FAIL: rider not free after delivery (%)', rs.availability; end if;

  -- Handing a delivery back before pickup ----------------------------------------------------
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, delivery_fee, total, is_test, delivery_address)
    values ('NC-RA-2', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Amara''s Kitchen', 'preparing',
      4500, 1500, 6000, true, 'Ikate, Lekki') returning id into v_order2;
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.chef_mark_ready(v_order2);
  reset role;
  select * into dr from public.delivery_requests where order_id = v_order2;
  v_dr2 := dr.id;
  checks := checks + 1;
  if dr.offered_rider_id is distinct from u_near or dr.rider_fee <> 1200 then raise exception 'FAIL: second offer % fee %', dr.offered_rider_id, dr.rider_fee; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_near, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.rider_respond_to_offer(v_dr2, true);
  msg := null; begin perform public.rider_report_problem(v_dr2, 'flat_tyre_and_more', null, false);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'bad_problem' then raise exception 'FAIL: unknown problem kind accepted (%)', msg; end if;
  v_result := public.rider_report_problem(v_dr2, 'vehicle_problem', 'Flat tyre', true);
  checks := checks + 1;
  if v_result <> 'handed_back' then raise exception 'FAIL: hand back returned %', v_result; end if;
  select count(*) into n from public.delivery_problems where delivery_request_id = v_dr2;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: rider cannot see their own report'; end if;
  select count(*) into n from public.orders where id = v_order2;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: rider still reads the order after handing it back'; end if;
  reset role;
  select * into dr from public.delivery_requests where id = v_dr2;
  select * into o from public.orders where id = v_order2;
  checks := checks + 1;
  if dr.status <> 'finding_rider' or dr.assigned_rider_id is not null or not (u_near = any (dr.rejected_rider_ids)) then
    raise exception 'FAIL: handed-back delivery not back in the search (%)', dr.status;
  end if;
  checks := checks + 1;
  if o.status <> 'ready_for_pickup' or o.rider_id is not null then raise exception 'FAIL: order still assigned (%)', o.status; end if;
  select count(*) into n from public.notifications where user_id = u_ops and title like 'Rider handed back%';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: operations not told about the hand back'; end if;
  select count(*) into n from public.notifications where user_id = u_customer and title = 'Finding you another rider';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer not told about the new rider search'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_stranger, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.delivery_problems;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: a stranger can read problem reports'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.delivery_problems where delivery_request_id = v_dr2;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: operations cannot read problem reports'; end if;
  reset role;

  -- Too many offers: operations are told once ----------------------------------------------
  update public.delivery_requests set offers_sent = 4 where id = v_dr2;
  perform private.run_dispatch();
  perform private.run_dispatch();
  select count(*) into n from public.notifications where user_id = u_ops and title = 'No rider yet for NC-RA-2';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: operations alert sent % times (want 1)', n; end if;

  -- The far rider gets it once they're free; going offline releases a waiting offer -------------
  update public.delivery_requests set attempt_number = 5 where id = v_dr2;
  perform private.run_dispatch();
  select * into dr from public.delivery_requests where id = v_dr2;
  checks := checks + 1;
  if dr.offered_rider_id is distinct from u_far then raise exception 'FAIL: the far rider was not offered it (%)', dr.offered_rider_id; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_far, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_result := public.rider_set_online(false);
  reset role;
  select * into dr from public.delivery_requests where id = v_dr2;
  checks := checks + 1;
  if v_result <> 'offline' or dr.offered_rider_id is not null then raise exception 'FAIL: going offline kept the offer'; end if;
  select count(*) into n from public.rider_shifts where user_id = u_far and ended_at is not null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: going offline did not close the shift'; end if;
  checks := checks + 1;
  if exists (select 1 from public.delivery_requests where offered_rider_id = u_stale) then
    raise exception 'FAIL: a rider not seen for 5 minutes got an offer';
  end if;

  -- Busy area needs the rider role ------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_stranger, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.rider_busy_area();
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: a non-rider sees demand data'; end if;
  reset role;

  raise exception 'RIDER APP CHECK PASSED (% checks)', checks;
end;
$$;

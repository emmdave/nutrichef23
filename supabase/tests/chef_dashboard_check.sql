-- Chef dashboard check for NutriChef: accept/decline, ready for pickup, kitchen earnings with the
-- commission setting, opening hours, verification documents and the no-self-approval rules.
-- Same pattern as the other checks: throwaway users and records in one transaction, acting as each
-- role. The block always ends by raising, with "CHEF DASHBOARD CHECK PASSED (n checks)" on success
-- or the first failing check otherwise, so nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_chef2 uuid := gen_random_uuid();
  u_chef_admin uuid := gen_random_uuid();
  u_verifier uuid := gen_random_uuid();
  u_ops uuid := gen_random_uuid();
  u_finance uuid := gen_random_uuid();
  v_chef uuid;
  v_chef_admin_profile uuid;
  v_dish uuid;
  v_dish_slow uuid;
  v_order uuid;
  v_order2 uuid;
  v_order3 uuid;
  v_doc uuid;
  v_app uuid;
  v_status text;
  o public.orders;
  l public.ledger_entries;
  n int;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'cd-customer@test.invalid'), (u_chef, 'cd-chef@test.invalid'), (u_chef2, 'cd-chef2@test.invalid'),
    (u_chef_admin, 'cd-chef-admin@test.invalid'), (u_verifier, 'cd-verifier@test.invalid'),
    (u_ops, 'cd-ops@test.invalid'), (u_finance, 'cd-finance@test.invalid');
  insert into public.user_roles (user_id, role) values (u_chef, 'chef'), (u_chef2, 'chef'), (u_chef_admin, 'chef');
  insert into public.user_roles (user_id, role, admin_role) values
    (u_chef_admin, 'admin', 'verification'), (u_verifier, 'admin', 'verification'),
    (u_ops, 'admin', 'operations'), (u_finance, 'admin', 'finance');
  insert into public.chef_profiles (user_id, full_name, city, verification_status, is_online, prep_time_mins, pickup_lat, pickup_lng)
    values (u_chef, 'Amara Obi', 'Lagos', 'verified', true, 25, 6.44, 3.47) returning id into v_chef;
  insert into public.chef_profiles (user_id, full_name, city) values (u_chef2, 'Tolu Ade', 'Lagos');
  insert into public.chef_profiles (user_id, full_name, city, verification_status)
    values (u_chef_admin, 'Kemi Admin', 'Lagos', 'pending') returning id into v_chef_admin_profile;
  insert into public.menu_items (chef_profile_id, name, price, prep_minutes, stock_quantity)
    values (v_chef, 'Jollof rice', 4500, 20, 8) returning id into v_dish;
  insert into public.menu_items (chef_profile_id, name, price, prep_minutes)
    values (v_chef, 'Ofada sauce', 2800, 40) returning id into v_dish_slow;

  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, service_fee, delivery_fee, total, is_test, delivery_address, delivery_lat, delivery_lng)
    values ('NC-CD-1', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Chef Amara', 'pending_payment',
      11800, 500, 1000, 13300, true, '12 Admiralty Way', 6.45, 3.48) returning id into v_order;
  insert into public.order_items (order_id, menu_item_id, name, unit_price, quantity) values
    (v_order, v_dish, 'Jollof rice', 4500, 2), (v_order, v_dish_slow, 'Ofada sauce', 2800, 1);
  update public.orders set status = 'awaiting_chef' where id = v_order;
  select * into o from public.orders where id = v_order;
  checks := checks + 1;
  if o.kitchen_notified_at is null then raise exception 'FAIL: kitchen_notified_at not stamped'; end if;

  -- Who can answer the order -------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.chef_respond_to_order(v_order, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_missing' then raise exception 'FAIL: another chef could accept the order (%)', msg; end if;
  select count(*) into n from public.orders where id = v_order;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another chef can read the order'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.chef_respond_to_order(v_order, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_missing' then raise exception 'FAIL: the customer could accept the order (%)', msg; end if;
  msg := null; begin perform public.chef_mark_ready(v_order);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_missing' then raise exception 'FAIL: the customer could mark it ready (%)', msg; end if;
  reset role;

  -- Accept, ready -------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.chef_mark_ready(v_order);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_not_preparing' then raise exception 'FAIL: marked ready before accepting (%)', msg; end if;
  v_status := public.chef_respond_to_order(v_order, true);
  checks := checks + 1;
  if v_status <> 'preparing' then raise exception 'FAIL: accept gave %', v_status; end if;
  v_status := public.chef_respond_to_order(v_order, true);
  checks := checks + 1;
  if v_status <> 'preparing' then raise exception 'FAIL: a second accept tap gave %', v_status; end if;
  msg := null; begin perform public.chef_respond_to_order(v_order, false, 'Too busy');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_not_new' then raise exception 'FAIL: declined an order already accepted (%)', msg; end if;
  reset role;

  select * into o from public.orders where id = v_order;
  checks := checks + 1;
  if o.accepted_at is null or o.ready_by is null then raise exception 'FAIL: accepted_at / ready_by not set'; end if;
  checks := checks + 1;
  if o.ready_by < now() + interval '39 minutes' or o.ready_by > now() + interval '41 minutes' then
    raise exception 'FAIL: ready_by should use the slowest dish (40 min), got %', o.ready_by - now();
  end if;
  select count(*) into n from public.notifications where user_id = u_customer and title = 'Chef Amara accepted your order';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer not told the order was accepted (%)', n; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_status := public.chef_mark_ready(v_order);
  checks := checks + 1;
  if v_status <> 'ready_for_pickup' then raise exception 'FAIL: mark ready gave %', v_status; end if;
  v_status := public.chef_mark_ready(v_order);
  checks := checks + 1;
  if v_status <> 'ready_for_pickup' then raise exception 'FAIL: a second ready tap gave %', v_status; end if;
  select count(*) into n from public.delivery_requests where order_id = v_order and status = 'finding_rider';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the chef cannot see one delivery request for the ready order (%)', n; end if;
  reset role;
  select * into o from public.orders where id = v_order;
  checks := checks + 1;
  if o.ready_at is null then raise exception 'FAIL: ready_at not stamped'; end if;
  select count(*) into n from public.delivery_requests
   where order_id = v_order and pickup_lat = 6.44 and delivery_lat = 6.45 and delivery_fee = 1000;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: delivery request is missing pickup/drop-off details'; end if;

  -- Earnings on delivery ------------------------------------------------------------
  update public.orders set status = 'delivered' where id = v_order;
  select * into l from public.ledger_entries where source_id = v_order;
  checks := checks + 1;
  if l.id is null then raise exception 'FAIL: no ledger entry on delivery'; end if;
  checks := checks + 1;
  if l.subject_user_id <> u_chef or l.gross_amount <> 11800 or l.platform_fee <> 1180 or l.eligible_amount <> 10620
     or l.fee_rate <> 10 or not l.is_test or l.status <> 'eligible' then
    raise exception 'FAIL: wrong ledger entry (gross %, fee %, net %, rate %, test %)', l.gross_amount, l.platform_fee, l.eligible_amount, l.fee_rate, l.is_test;
  end if;
  update public.orders set status = 'arriving' where id = v_order;
  update public.orders set status = 'delivered' where id = v_order;
  select count(*) into n from public.ledger_entries where source_id = v_order;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: delivering twice made % ledger entries', n; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_chef2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.ledger_entries where source_id = v_order;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another chef can read the earning'; end if;
  reset role;

  -- Commission is a setting ------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.commission_rates where subject_type = 'chef';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: a chef cannot read their commission rate'; end if;
  update public.commission_rates set rate_percent = 0 where subject_type = 'chef';
  reset role;
  select count(*) into n from public.commission_rates where subject_type = 'chef' and rate_percent = 10;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: a chef changed their own commission'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.commission_rates set rate_percent = 12.5 where subject_type = 'chef';
  reset role;
  select count(*) into n from public.commission_rates where subject_type = 'chef' and rate_percent = 12.5 and updated_by = u_finance;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: finance could not change the commission'; end if;

  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, total, payment_status)
    values ('NC-CD-2', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Chef Amara', 'arriving', 8000, 9500, 'paid')
    returning id into v_order2;
  update public.orders set status = 'delivered' where id = v_order2;
  select * into l from public.ledger_entries where source_id = v_order2;
  checks := checks + 1;
  if l.platform_fee <> 1000 or l.eligible_amount <> 7000 or l.fee_rate <> 12.5 or l.is_test then
    raise exception 'FAIL: new rate not used (fee %, rate %)', l.platform_fee, l.fee_rate;
  end if;
  select count(*) into n from public.ledger_entries where source_id = v_order and fee_rate = 10;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: changing the rate changed an old earning'; end if;

  -- Decline -----------------------------------------------------------------------------
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, total, payment_status)
    values ('NC-CD-3', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Chef Amara', 'awaiting_chef', 9000, 10500, 'paid')
    returning id into v_order3;
  insert into public.order_items (order_id, menu_item_id, name, unit_price, quantity) values (v_order3, v_dish, 'Jollof rice', 4500, 2);
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_status := public.chef_respond_to_order(v_order3, false, '  Out of rice  ');
  checks := checks + 1;
  if v_status <> 'cancelled' then raise exception 'FAIL: decline gave %', v_status; end if;
  v_status := public.chef_respond_to_order(v_order3, false);
  checks := checks + 1;
  if v_status <> 'cancelled' then raise exception 'FAIL: a second decline tap gave %', v_status; end if;
  msg := null; begin perform public.chef_respond_to_order(v_order3, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'order_not_new' then raise exception 'FAIL: accepted a declined order (%)', msg; end if;
  reset role;
  select * into o from public.orders where id = v_order3;
  checks := checks + 1;
  if o.refund_status <> 'pending' or o.decline_reason <> 'Out of rice' then
    raise exception 'FAIL: declined paid order should be refund pending with the reason (%, %)', o.refund_status, o.decline_reason;
  end if;
  select stock_quantity into n from public.menu_items where id = v_dish;
  checks := checks + 1;
  if n <> 10 then raise exception 'FAIL: decline should put 2 back in stock (8 -> 10), got %', n; end if;
  select count(*) into n from public.notifications where user_id = u_customer and title = 'Order NC-CD-3 was declined'
     and body like '%Out of rice%refund%';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer not told about the decline and refund'; end if;

  -- Kitchen settings ----------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.chef_profiles set opening_days = '{mon,tue,wed,thu,fri,sat}', opens_at = '10:00', closes_at = '20:00', is_online = false
   where id = v_chef;
  msg := null; begin update public.chef_profiles set verification_status = 'verified' where id = v_chef;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a chef could change their own verification status'; end if;
  msg := null; begin update public.chef_profiles set rating = 5 where id = v_chef;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a chef could change their own rating'; end if;
  reset role;
  select count(*) into n from public.chef_profiles where id = v_chef and opens_at = '10:00' and cardinality(opening_days) = 6 and not is_online;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the chef could not save opening hours / go offline'; end if;

  -- A chef who is also a verification admin cannot verify their own kitchen -------------------
  -- From the browser nobody can change verification_status (no column grant), admins included.
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin update public.chef_profiles set verification_status = 'verified' where id = v_chef_admin_profile;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: chef-admin verified their own kitchen from the browser'; end if;
  reset role;
  -- Server code acting for that admin (as approval in task 13 will) is stopped by the trigger.
  msg := null; begin update public.chef_profiles set verification_status = 'verified' where id = v_chef_admin_profile;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'cannot_verify_self' then raise exception 'FAIL: chef-admin verified their own kitchen via server code (%)', msg; end if;

  -- ...and cannot approve their own application.
  insert into public.role_applications (user_id, role, status, full_name, phone)
    values (u_chef_admin, 'fruit_and_blend', 'submitted', 'Kemi Admin', '+2348000000000') returning id into v_app;
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin update public.role_applications set status = 'approved' where id = v_app;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'cannot_review_own_application' then raise exception 'FAIL: admin approved their own application (%)', msg; end if;
  msg := null; begin update public.role_applications set review_note = 'Looks good' where id = v_app;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: admin wrote a review note on their own application'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_verifier, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.role_applications set status = 'under_review', review_note = 'Checking' where id = v_app;
  reset role;
  update public.chef_profiles set verification_status = 'verified' where id = v_chef_admin_profile;
  select count(*) into n from public.role_applications where id = v_app and status = 'under_review';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: another verification admin could not review the application'; end if;
  select count(*) into n from public.chef_profiles where id = v_chef_admin_profile and verification_status = 'verified';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: another verification admin could not verify the kitchen'; end if;

  -- Verification documents -------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.verification_documents (role, kind, label, path, file_name, expires_at)
    values ('chef', 'food_handler_certificate', 'Food handler''s health certificate',
            u_chef || '/verification/food_handler_certificate-abcdef1234.pdf', 'cert.pdf', current_date + 365)
    returning id into v_doc;
  select count(*) into n from public.verification_documents where id = v_doc and status = 'submitted';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: chef could not add a renewal document'; end if;
  msg := null; begin
    insert into public.verification_documents (role, kind, label, path, status)
    values ('chef', 'id_card', 'ID', u_chef || '/verification/id_card-abcdef1234.jpg', 'approved');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: chef added a document already approved'; end if;
  msg := null; begin
    insert into public.verification_documents (role, kind, label, path)
    values ('chef', 'id_card', 'ID', u_chef2 || '/verification/id_card-abcdef1234.jpg');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: chef added a document in someone else''s folder'; end if;
  msg := null; begin
    insert into public.verification_documents (role, kind, label, path)
    values ('rider', 'drivers_licence', 'Licence', u_chef || '/verification/drivers_licence-abcdef1234.jpg');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: chef added a document for a role they do not hold'; end if;
  update public.verification_documents set status = 'approved' where id = v_doc;
  reset role;
  select count(*) into n from public.verification_documents where id = v_doc and status = 'submitted';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: chef approved their own document'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_chef2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.verification_documents where user_id = u_chef;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another chef can see the documents'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.verification_documents where user_id = u_chef;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: a customer can see the documents'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.verification_documents where user_id = u_chef;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: an operations admin can see the documents'; end if;
  reset role;

  -- The chef-admin's own document: they can't review it; another verifier can.
  insert into public.verification_documents (user_id, role, kind, label, path)
    values (u_chef_admin, 'chef', 'id_card', 'ID', u_chef_admin || '/verification/id_card-abcdef1234.jpg');
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef_admin, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.verification_documents set status = 'approved' where user_id = u_chef_admin;
  update public.verification_documents set status = 'approved' where id = v_doc;
  reset role;
  select count(*) into n from public.verification_documents where user_id = u_chef_admin and status = 'approved';
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: chef-admin approved their own document'; end if;
  select count(*) into n from public.verification_documents where id = v_doc and status = 'approved' and reviewed_by = u_chef_admin;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: a verification admin could not approve another chef''s document'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_verifier, 'role', 'authenticated')::text, true);
  set local role authenticated;
  update public.verification_documents set status = 'rejected', review_note = 'Blurry' where user_id = u_chef_admin;
  reset role;
  select count(*) into n from public.verification_documents where user_id = u_chef_admin and status = 'rejected' and reviewed_by = u_verifier;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the other verifier could not review it'; end if;

  raise exception 'CHEF DASHBOARD CHECK PASSED (% checks)', checks;
end;
$$;

-- Admin operations check for NutriChef (task 13): verification approvals, document views, dispatch
-- (assign a rider, cancel an order, close a problem), the attention list, sidebar counts and the
-- overview, and who may do each. Same pattern as the other checks: throwaway users and records in
-- one transaction, acting as each role. The block always ends by raising, with
-- "ADMIN OPERATIONS CHECK PASSED (n checks)" on success or the first failing check otherwise, so
-- nothing is left behind.
do $$
declare
  u_applicant uuid := gen_random_uuid();
  u_dietitian uuid := gen_random_uuid();
  u_verifier uuid := gen_random_uuid();   -- verification admin who has also applied to be a chef
  u_ops uuid := gen_random_uuid();
  u_support uuid := gen_random_uuid();
  u_customer uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_rider uuid := gen_random_uuid();
  v_app uuid;
  v_app2 uuid;
  v_own_app uuid;
  v_chef uuid;
  v_order uuid;
  v_order2 uuid;
  v_dish uuid;
  v_dr uuid;
  v_problem uuid;
  v_doc uuid;
  v_path text;
  v_result text;
  v_json jsonb;
  a public.role_applications;
  o public.orders;
  dr public.delivery_requests;
  rs public.rider_status;
  n int;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_applicant, 'ao-applicant@test.invalid'), (u_dietitian, 'ao-dietitian@test.invalid'), (u_verifier, 'ao-verifier@test.invalid'),
    (u_ops, 'ao-ops@test.invalid'), (u_support, 'ao-support@test.invalid'), (u_customer, 'ao-customer@test.invalid'),
    (u_chef, 'ao-chef@test.invalid'), (u_rider, 'ao-rider@test.invalid');
  update public.profiles set full_name = 'Musa Bello', phone = '+2348030000001' where id = u_rider;
  insert into public.user_roles (user_id, role, admin_role) values
    (u_verifier, 'admin', 'verification'), (u_ops, 'admin', 'operations'), (u_support, 'admin', 'support');
  insert into public.user_roles (user_id, role) values (u_chef, 'chef'), (u_rider, 'rider');

  insert into public.role_applications (user_id, role, status, full_name, phone, operating_location, details, documents, submitted_at)
  values (u_applicant, 'chef', 'submitted', 'Amara Obi', '+2348030000002', 'Surulere, Lagos',
    jsonb_build_object('kitchen_name', 'Amara''s Kitchen', 'operating_location', 'Surulere, Lagos', 'cuisines', 'Soups, swallow',
      'years_experience', '6', 'payout', jsonb_build_object('bank_name', 'GTBank', 'account_number', '0123456789', 'account_name', 'Amara Obi')),
    jsonb_build_array(
      jsonb_build_object('kind', 'id_card', 'label', 'ID card', 'path', u_applicant || '/applications/APPID/id_card-abcdefgh12.jpg', 'name', 'nin.jpg', 'size', 1000, 'uploaded_at', now(), 'expires_at', null),
      jsonb_build_object('kind', 'food_handler_certificate', 'label', 'Health certificate', 'path', u_applicant || '/applications/APPID/food_handler_certificate-abcdefgh12.pdf', 'name', 'cert.pdf', 'size', 1000, 'uploaded_at', now(), 'expires_at', '2027-06-30')),
    now() - interval '2 days')
  returning id into v_app;
  -- Paths name the application id.
  update public.role_applications set documents = replace(documents::text, 'APPID', v_app::text)::jsonb where id = v_app;
  insert into public.role_applications (user_id, role, status, full_name, phone, details, submitted_at)
  values (u_dietitian, 'dietitian', 'submitted', 'Ngozi Eze', '+2348030000003',
    jsonb_build_object('licence_number', 'DRCN-1', 'licensing_authority', 'DRCN', 'years_experience', '4', 'operating_location', 'Ikeja'), now())
  returning id into v_app2;
  insert into public.role_applications (user_id, role, status, full_name, phone, submitted_at)
  values (u_verifier, 'chef', 'submitted', 'Vera Admin', '+2348030000004', now()) returning id into v_own_app;

  -- Verification: who may review ------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_review_application(v_app, 'approve', null, array['id_matches', 'certificate_valid', 'kitchen_safe']);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: an operations admin could approve (%)', msg; end if;
  msg := null; begin perform public.admin_document_path(v_app, (select documents -> 0 ->> 'path' from public.role_applications where id = v_app));
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: an operations admin could open a private document (%)', msg; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_verifier, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_review_application(v_own_app, 'approve', null, array['id_matches', 'certificate_valid', 'kitchen_safe']);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'cannot_review_own_application' then raise exception 'FAIL: a reviewer approved their own application (%)', msg; end if;
  select coalesce((public.admin_nav_counts() ->> 'verification')::int, 0) into n;
  checks := checks + 1;
  if n < 2 then raise exception 'FAIL: the verification badge is %', n; end if;
  msg := null; begin perform public.admin_review_application(v_app, 'approve', null, array['id_matches', 'certificate_valid']);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'checklist_incomplete' then raise exception 'FAIL: approved with an unticked checklist (%)', msg; end if;
  msg := null; begin perform public.admin_review_application(v_app2, 'reject', '  ');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'note_needed' then raise exception 'FAIL: rejected without a note (%)', msg; end if;

  -- Opening a document is logged; only the application's own paths open.
  v_path := public.admin_document_path(v_app, (select documents -> 0 ->> 'path' from public.role_applications where id = v_app));
  checks := checks + 1;
  if v_path not like u_applicant || '/applications/%' then raise exception 'FAIL: wrong document path %', v_path; end if;
  msg := null; begin perform public.admin_document_path(v_app, u_applicant || '/verification/other-abcdefgh12.jpg');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'document_missing' then raise exception 'FAIL: opened a path not on the application (%)', msg; end if;
  reset role;
  checks := checks + 1;
  if not exists (select 1 from public.audit_log where action = 'document.viewed' and actor_id = u_verifier and target_id = v_app::text) then
    raise exception 'FAIL: the document view was not logged';
  end if;

  -- Approve --------------------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_verifier, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_result := public.admin_review_application(v_app, 'approve', null, array['id_matches', 'certificate_valid', 'kitchen_safe', 'made_up']);
  checks := checks + 1;
  if v_result <> 'approved' then raise exception 'FAIL: approve returned %', v_result; end if;
  v_result := public.admin_review_application(v_app, 'approve', null, array['id_matches', 'certificate_valid', 'kitchen_safe']);
  checks := checks + 1;
  if v_result <> 'approved' then raise exception 'FAIL: a repeated approve failed (%)', v_result; end if;
  v_result := public.admin_review_application(v_app2, 'request_changes', 'Please upload your practising licence.');
  checks := checks + 1;
  if v_result <> 'more_information_required' then raise exception 'FAIL: request changes returned %', v_result; end if;
  reset role;

  select * into a from public.role_applications where id = v_app;
  checks := checks + 1;
  if a.details ? 'payout' then raise exception 'FAIL: bank details stayed on the approved application'; end if;
  checks := checks + 1;
  if a.history -> -1 -> 'checked' @> '"made_up"' then raise exception 'FAIL: an unknown checklist key was stored'; end if;
  checks := checks + 1;
  if not exists (select 1 from public.user_roles where user_id = u_applicant and role = 'chef' and granted_by = u_verifier) then
    raise exception 'FAIL: the chef role was not granted';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.chef_profiles where user_id = u_applicant and verification_status = 'verified'
                   and kitchen_name = 'Amara''s Kitchen' and service_areas = array['Surulere'] and years_experience = 6) then
    raise exception 'FAIL: the kitchen listing was not created';
  end if;
  select count(*) into n from public.verification_documents where user_id = u_applicant and status = 'approved' and reviewed_by = u_verifier;
  checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: % documents copied, expected 2', n; end if;
  checks := checks + 1;
  if not exists (select 1 from public.verification_documents where user_id = u_applicant and kind = 'food_handler_certificate' and expires_at = '2027-06-30') then
    raise exception 'FAIL: the certificate expiry was not copied';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.payout_settings where user_id = u_applicant and account_number = '0123456789' and bank_name = 'GTBank') then
    raise exception 'FAIL: payout settings were not created';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.notifications where user_id = u_applicant and type = 'verification' and link = '/chef') then
    raise exception 'FAIL: the applicant was not told';
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.audit_log where action = 'application.approved' and actor_id = u_verifier and target_id = v_app::text)
     or not exists (select 1 from public.audit_log where action = 'application.changes_requested' and target_id = v_app2::text) then
    raise exception 'FAIL: review decisions were not logged';
  end if;
  checks := checks + 1;
  if (select status from public.role_applications where id = v_app2) <> 'more_information_required'
     or (select review_note from public.role_applications where id = v_app2) is null then
    raise exception 'FAIL: the change request was not saved';
  end if;

  -- A renewal ------------------------------------------------------------------------------------------
  insert into public.verification_documents (user_id, role, kind, label, path, expires_at)
  values (u_chef, 'chef', 'food_handler_certificate', 'Health certificate', u_chef || '/verification/food_handler_certificate-abcdefgh12.pdf', '2028-01-31')
  returning id into v_doc;
  perform set_config('request.jwt.claims', json_build_object('sub', u_verifier, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_review_document(v_doc, false, null);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'note_needed' then raise exception 'FAIL: a document was rejected without a note (%)', msg; end if;
  v_result := public.admin_review_document(v_doc, true);
  checks := checks + 1;
  if v_result <> 'approved' then raise exception 'FAIL: renewal approve returned %', v_result; end if;
  v_path := public.admin_document_path(p_document_id => v_doc);
  checks := checks + 1;
  if v_path not like u_chef || '/verification/%' then raise exception 'FAIL: renewal path %', v_path; end if;
  reset role;
  checks := checks + 1;
  if (select reviewed_by from public.verification_documents where id = v_doc) is distinct from u_verifier then
    raise exception 'FAIL: the reviewer was not stamped on the renewal';
  end if;

  -- Dispatch ----------------------------------------------------------------------------------------------
  insert into public.chef_profiles (user_id, full_name, city, verification_status, is_online, pickup_lat, pickup_lng)
    values (u_chef, 'Tunde Ade', 'Lagos', 'verified', true, 6.4474, 3.4700) returning id into v_chef;
  insert into public.menu_items (chef_profile_id, name, price, stock_quantity)
    values (v_chef, 'Jollof', 3000, 5) returning id into v_dish;
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, service_fee, delivery_fee, total, payment_status, delivery_address, recipient_phone)
    values ('NC-AO-1', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Tunde''s Kitchen', 'ready_for_pickup',
      4500, 500, 1000, 6000, 'paid', 'Ikate, Lekki', '+2348030000009') returning id into v_order;
  insert into public.delivery_requests (order_id, order_number, provider_user_id, provider_name, customer_id, pickup_lat, pickup_lng,
      delivery_fee, offers_sent, created_at)
    values (v_order, 'NC-AO-1', u_chef, 'Tunde''s Kitchen', u_customer, 6.4474, 3.4700, 1000, 4, now() - interval '20 minutes')
    returning id into v_dr;
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, service_fee, delivery_fee, total, is_test, kitchen_notified_at)
    values ('NC-AO-2', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Tunde''s Kitchen', 'awaiting_chef',
      3000, 500, 1000, 4500, true, now() - interval '30 minutes') returning id into v_order2;
  insert into public.order_items (order_id, menu_item_id, name, unit_price, quantity) values (v_order2, v_dish, 'Jollof', 3000, 2);

  perform set_config('request.jwt.claims', json_build_object('sub', u_support, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_attention_orders(50) where order_id in (v_order, v_order2);
  checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: support sees % attention orders, expected 2', n; end if;
  msg := null; begin perform public.admin_cancel_order(v_order2, 'Kitchen closed');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: support could cancel an order (%)', msg; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_verifier, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_attention_orders(50);
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: a verification admin sees orders needing attention'; end if;
  v_json := public.admin_overview(now() - interval '1 day', now() + interval '1 minute');
  checks := checks + 1;
  if (v_json ->> 'test_orders')::int < 1 or (v_json -> 'queue') is null then raise exception 'FAIL: overview %', v_json; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_overview(now() - interval '1 day', now());
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: a customer read the overview (%)', msg; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  -- The rider is offline: can't be given the trip.
  msg := null; begin perform public.admin_assign_rider(v_dr, u_rider);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'rider_unavailable' then raise exception 'FAIL: assigned an offline rider (%)', msg; end if;
  reset role;
  insert into public.rider_status (user_id, availability, vehicle_type, lat, lng, location_updated_at, last_seen_at, online_since)
    values (u_rider, 'available', 'bike', 6.45, 3.47, now(), now(), now());
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_assign_rider(v_dr, u_customer);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'rider_unavailable' then raise exception 'FAIL: assigned a non-rider (%)', msg; end if;
  v_result := public.admin_assign_rider(v_dr, u_rider);
  checks := checks + 1;
  if v_result <> 'rider_assigned' then raise exception 'FAIL: assign returned %', v_result; end if;
  reset role;
  select * into dr from public.delivery_requests where id = v_dr;
  select * into o from public.orders where id = v_order;
  select * into rs from public.rider_status where user_id = u_rider;
  checks := checks + 1;
  if dr.assigned_rider_id is distinct from u_rider or dr.rider_fee is null or o.status <> 'rider_assigned' or o.rider_id is distinct from u_rider
     or rs.availability <> 'busy' or rs.active_delivery_id is distinct from v_dr then
    raise exception 'FAIL: assignment left things out of step (% % %)', dr.status, o.status, rs.availability;
  end if;
  checks := checks + 1;
  if not exists (select 1 from public.notifications where user_id = u_rider and link = '/rider/trip/' || v_dr) then
    raise exception 'FAIL: the rider was not told about the trip';
  end if;

  -- The rider reports a problem; operations closes it.
  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.rider_report_problem(v_dr, 'food_not_ready', 'Waiting at the kitchen');
  reset role;
  select id into v_problem from public.delivery_problems where delivery_request_id = v_dr;

  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_attention_orders(50) where problem_id = v_problem;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: the open problem is not on the attention list'; end if;
  perform public.admin_resolve_problem(v_problem);
  select count(*) into n from public.admin_attention_orders(50) where problem_id = v_problem;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: a closed problem is still on the attention list'; end if;

  -- Cancel -----------------------------------------------------------------------------------------------
  msg := null; begin perform public.admin_cancel_order(v_order, ' x ');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'reason_needed' then raise exception 'FAIL: cancelled without a reason (%)', msg; end if;
  v_result := public.admin_cancel_order(v_order, 'Customer asked to cancel');
  checks := checks + 1;
  if v_result <> 'cancelled' then raise exception 'FAIL: cancel returned %', v_result; end if;
  v_result := public.admin_cancel_order(v_order2, 'Kitchen not answering');
  reset role;
  select * into o from public.orders where id = v_order;
  select * into dr from public.delivery_requests where id = v_dr;
  select * into rs from public.rider_status where user_id = u_rider;
  checks := checks + 1;
  if o.status <> 'cancelled' or o.refund_status <> 'pending' or o.cancelled_by is distinct from u_ops or o.cancel_reason is null then
    raise exception 'FAIL: the paid order was not cancelled for refund (% %)', o.status, o.refund_status;
  end if;
  checks := checks + 1;
  if dr.status <> 'cancelled' or rs.availability <> 'available' or rs.active_delivery_id is not null then
    raise exception 'FAIL: the rider was not freed (% % %)', dr.status, rs.availability, rs.active_delivery_id;
  end if;
  select * into o from public.orders where id = v_order2;
  checks := checks + 1;
  if o.refund_status <> 'none' then raise exception 'FAIL: a test order was marked for refund'; end if;
  checks := checks + 1;
  if (select stock_quantity from public.menu_items where id = v_dish) <> 7 then
    raise exception 'FAIL: stock was not put back (%)', (select stock_quantity from public.menu_items where id = v_dish);
  end if;
  checks := checks + 1;
  if (select count(*) from public.audit_log where actor_id = u_ops and action in ('order.cancelled', 'delivery.rider_assigned', 'delivery.problem_resolved')) <> 4 then
    raise exception 'FAIL: dispatch actions were not all logged';
  end if;

  -- Nobody writes the audit log directly.
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin insert into public.audit_log (action) values ('fake');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: an admin wrote the audit log directly'; end if;
  reset role;

  raise exception 'ADMIN OPERATIONS CHECK PASSED (% checks)', checks;
end;
$$;

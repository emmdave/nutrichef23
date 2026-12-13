-- Row-level security check for NutriChef.
-- Creates throwaway users and records, acts as each one, and checks what they can
-- and cannot see or change. Everything runs in one transaction and is rolled back:
-- the block always ends by raising, with "RLS CHECK PASSED (n checks)" on success
-- or the first failing check otherwise. Nothing is left behind in the database.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_rider uuid := gen_random_uuid();
  u_dietitian uuid := gen_random_uuid();
  u_stranger uuid := gen_random_uuid();
  u_ops uuid := gen_random_uuid();
  u_verifier uuid := gen_random_uuid();
  v_chef_profile uuid;
  v_diet_profile uuid;
  v_order uuid;
  v_app uuid;
  v_appt uuid;
  n int;
  failed boolean;
  checks int := 0;
begin
  -- Setup as the database owner --------------------------------------------------
  insert into auth.users (id, email) values
    (u_customer, 'rls-customer@test.invalid'), (u_chef, 'rls-chef@test.invalid'),
    (u_rider, 'rls-rider@test.invalid'), (u_dietitian, 'rls-diet@test.invalid'),
    (u_stranger, 'rls-stranger@test.invalid'), (u_ops, 'rls-ops@test.invalid'),
    (u_verifier, 'rls-verifier@test.invalid');
  insert into public.user_roles (user_id, role, admin_role) values
    (u_chef, 'chef', null), (u_rider, 'rider', null), (u_dietitian, 'dietitian', null),
    (u_ops, 'admin', 'operations'), (u_verifier, 'admin', 'verification');

  insert into public.chef_profiles (user_id, full_name, city, verification_status)
    values (u_chef, 'Test Chef', 'Lagos', 'verified') returning id into v_chef_profile;
  insert into public.menu_items (chef_profile_id, name, price) values (v_chef_profile, 'Jollof', 3500);
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status)
    values (u_dietitian, 'Test Dietitian', 'Lagos', 'verified') returning id into v_diet_profile;

  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id,
                             rider_id, status, subtotal, total)
    values ('T-0001', 'CHK-T', u_customer, v_chef_profile, u_chef, u_rider, 'picked_up', 3500, 4500)
    returning id into v_order;
  insert into public.order_delivery_codes (order_id, code) values (v_order, '4821');

  insert into public.appointments (booking_reference, patient_id, dietitian_profile_id, dietitian_user_id,
                                   consultation_type, scheduled_at, consultation_fee, total, payment_status, status)
    values ('BK-T', u_customer, v_diet_profile, u_dietitian, 'chat', now() + interval '1 day', 10000, 10500, 'paid', 'booked')
    returning id into v_appt;
  insert into public.patient_notes (dietitian_user_id, patient_id, appointment_id, note, recommendations)
    values (u_dietitian, u_customer, v_appt, 'PRIVATE clinical note', 'Eat more vegetables');
  insert into public.health_profiles (user_id, goals) values (u_customer, '{lose_weight}');
  insert into public.food_scans (user_id, items) values (u_customer, '[]');
  insert into public.meal_plans (user_id, title) values (u_customer, 'My week');
  insert into public.assistant_messages (user_id, role, content) values (u_customer, 'user', 'hello');
  insert into public.role_applications (user_id, role, full_name, phone)
    values (u_stranger, 'chef', 'Stranger', '+2348000000000') returning id into v_app;

  -- Stranger ---------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_stranger, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.orders; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: stranger sees % orders', n; end if;
  select count(*) into n from public.order_delivery_codes; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: stranger sees delivery codes'; end if;
  select count(*) into n from public.health_profiles; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: stranger sees health profiles'; end if;
  select count(*) into n from public.patient_notes; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: stranger sees patient notes'; end if;
  select count(*) into n from public.chef_profiles; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: stranger should see 1 verified chef, sees %', n; end if;
  select count(*) into n from public.menu_items; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: stranger should see the live menu item, sees %', n; end if;

  failed := false; checks := checks + 1;
  begin
    insert into public.menu_items (chef_profile_id, name, price) values (v_chef_profile, 'Fake dish', 1);
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: stranger added a menu item to another chef'; end if;

  failed := false; checks := checks + 1;
  begin
    update public.role_applications set status = 'approved' where id = v_app;
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: applicant approved their own application'; end if;

  update public.role_applications set status = 'submitted' where id = v_app; checks := checks + 1;
  select count(*) into n from public.role_applications where id = v_app and status = 'submitted' and submitted_at is not null;
  if n <> 1 then raise exception 'FAIL: applicant could not submit their application'; end if;

  failed := false; checks := checks + 1;
  begin
    update public.role_applications set full_name = 'Changed after submit' where id = v_app;
    get diagnostics n = row_count;
    if n = 0 then failed := true; end if;
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: applicant edited a submitted application'; end if;

  failed := false; checks := checks + 1;
  begin
    update public.profiles set active_role = 'chef' where id = u_stranger;
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: user switched to a role they do not hold'; end if;

  failed := false; checks := checks + 1;
  begin
    insert into public.user_roles (user_id, role, admin_role) values (u_stranger, 'admin', 'super_admin');
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: user made themselves an admin'; end if;

  reset role;

  -- Chef -------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.orders; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: chef should see their order'; end if;
  select count(*) into n from public.order_delivery_codes; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: chef sees the delivery code'; end if;
  update public.chef_profiles set bio = 'Home cooking' where id = v_chef_profile; checks := checks + 1;
  failed := false; checks := checks + 1;
  begin
    update public.chef_profiles set rating = 5 where id = v_chef_profile;
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: chef set their own rating'; end if;
  failed := false; checks := checks + 1;
  begin
    update public.orders set total = 1 where id = v_order;
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: chef changed an order total'; end if;
  -- Role switching (lib/auth/actions.ts switchRole): a chef reads their roles and can move
  -- between the chef and customer apps; the last-used role is kept on the profile.
  select count(*) into n from public.user_roles where user_id = u_chef; checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: chef should read their own two roles (customer, chef), got %', n; end if;
  update public.profiles set active_role = 'chef' where id = u_chef;
  get diagnostics n = row_count; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: chef could not switch to the chef app'; end if;
  update public.profiles set active_role = 'customer' where id = u_chef;
  get diagnostics n = row_count; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: chef could not switch back to the customer app'; end if;
  update public.profiles set active_role = 'chef' where id = u_rider;
  get diagnostics n = row_count; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: chef changed another person''s last-used role'; end if;
  reset role;

  -- Rider ------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.orders; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: rider should see their delivery order'; end if;
  select count(*) into n from public.order_delivery_codes; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: rider sees the delivery code'; end if;
  reset role;

  -- Customer / patient -----------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.order_delivery_codes; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer cannot see their delivery code'; end if;
  select count(*) into n from public.patient_notes; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: patient reads the private clinical note'; end if;
  select count(*) into n from public.my_dietitian_recommendations(); checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: patient cannot see shared recommendations'; end if;
  select count(*) into n from public.health_profiles; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer cannot see own health profile'; end if;
  select count(*) into n from public.assistant_messages; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer cannot see own Nutri history'; end if;
  failed := false; checks := checks + 1;
  begin
    insert into public.assistant_messages (user_id, role, content) values (u_customer, 'assistant', 'fake');
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: customer wrote an assistant message'; end if;
  reset role;

  -- Dietitian --------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_dietitian, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.patient_notes; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: dietitian cannot see own note'; end if;
  select count(*) into n from public.food_scans; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: dietitian sees an unshared food scan'; end if;
  select count(*) into n from public.health_profiles; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: dietitian sees a health profile'; end if;
  reset role;

  -- Operations admin: sees orders, never health data -------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.orders; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: ops admin cannot see orders'; end if;
  select count(*) into n from public.health_profiles; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: admin sees health profiles'; end if;
  select count(*) into n from public.patient_notes; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: admin sees patient notes'; end if;
  select count(*) into n from public.food_scans; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: admin sees food scans'; end if;
  select count(*) into n from public.meal_plans; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: admin sees meal plans'; end if;
  select count(*) into n from public.assistant_messages; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: admin sees Nutri history'; end if;
  select count(*) into n from public.role_applications; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: ops admin sees applications'; end if;
  reset role;

  -- Verification admin ------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_verifier, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.role_applications; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: verification admin cannot see applications'; end if;
  select count(*) into n from public.orders; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: verification admin sees orders'; end if;
  reset role;

  -- Anonymous visitor ---------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  set local role anon;
  select count(*) into n from public.chef_profiles; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: visitor cannot browse verified chefs'; end if;
  failed := false; checks := checks + 1;
  begin
    select count(*) into n from public.orders;
  exception when others then failed := true; end;
  if not failed then raise exception 'FAIL: visitor can query orders'; end if;
  reset role;

  raise exception 'RLS CHECK PASSED (% checks)', checks;
end;
$$;

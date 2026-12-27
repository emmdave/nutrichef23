-- Onboarding check for NutriChef: health profiles stay private to their owner, delivery area,
-- goals list, and partner applications (one open per role, applicants can't approve themselves).
-- Same pattern as checkout_check.sql: throwaway users in one transaction, acting as each role.
-- The block always ends by raising, with "ONBOARDING CHECK PASSED (n checks)" on success or the
-- first failing check otherwise, so nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_other uuid := gen_random_uuid();
  u_dietitian uuid := gen_random_uuid();
  u_verify uuid := gen_random_uuid();
  u_super uuid := gen_random_uuid();
  v_dp uuid;
  v_app uuid;
  n int;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'ob-customer@test.invalid'), (u_other, 'ob-other@test.invalid'),
    (u_dietitian, 'ob-dietitian@test.invalid'), (u_verify, 'ob-verify@test.invalid'),
    (u_super, 'ob-super@test.invalid');
  insert into public.user_roles (user_id, role) values (u_dietitian, 'dietitian');
  insert into public.user_roles (user_id, role, admin_role) values (u_verify, 'admin', 'verification'), (u_super, 'admin', 'super_admin');
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status)
    values (u_dietitian, 'Dr Test', 'Lagos', 'verified') returning id into v_dp;
  -- A paid consultation, so the dietitian has the customer as a patient.
  insert into public.appointments (booking_reference, patient_id, dietitian_profile_id, dietitian_user_id,
      consultation_type, scheduled_at, consultation_fee, total, payment_status, status)
    values ('OB-TEST-1', u_customer, v_dp, u_dietitian, 'chat', now() + interval '1 day', 5000, 5000, 'paid', 'booked');

  -- Customer saves goals and area ------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.health_profiles (goals, avoided_foods, onboarded_at)
    values (array['eat_healthier', 'manage_blood_sugar'], array['Pork', 'Seafood'], now());
  select count(*) into n from public.health_profiles where user_id = u_customer;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer cannot read their own health profile'; end if;

  msg := null; begin update public.health_profiles set goals = array['cure_diabetes'] where user_id = u_customer;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: an unknown goal was accepted'; end if;

  msg := null; begin insert into public.health_profiles (user_id, goals) values (u_other, array['lose_weight']);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: customer wrote a health profile for someone else'; end if;

  update public.profiles set delivery_area = 'Yaba', delivery_lat = 6.5095, delivery_lng = 3.3711,
    onboarding_completed_at = now() where id = u_customer;
  select count(*) into n from public.profiles where id = u_customer and delivery_area = 'Yaba' and onboarding_completed_at is not null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer could not save their delivery area'; end if;

  msg := null; begin update public.profiles set delivery_lat = 6.5 , delivery_lng = null where id = u_customer;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: half a map point was accepted'; end if;
  reset role;

  -- Nobody else reads it: another customer, the dietitian, admins ------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.health_profiles where user_id = u_customer;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another customer read a health profile'; end if;
  update public.health_profiles set goals = '{}' where user_id = u_customer;
  reset role;
  select count(*) into n from public.health_profiles where user_id = u_customer and cardinality(goals) = 2;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: another customer changed a health profile'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_dietitian, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.health_profiles where user_id = u_customer;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: dietitian read a health profile without the customer sharing it'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_verify, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.health_profiles where user_id = u_customer;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: verification admin read a health profile'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.health_profiles where user_id = u_customer;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: super admin read a health profile'; end if;
  reset role;

  -- Partner applications ----------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.role_applications (role, full_name, phone) values ('chef', 'Test Chef', '+2348012345678')
    returning id into v_app;
  checks := checks + 1;

  msg := null; begin insert into public.role_applications (role, full_name, phone) values ('chef', 'Again', '+2348012345678');
  exception when unique_violation then msg := 'dup'; end; checks := checks + 1;
  if msg is distinct from 'dup' then raise exception 'FAIL: a second open chef application was allowed'; end if;

  msg := null; begin update public.role_applications set status = 'approved' where id = v_app;
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: applicant approved their own application'; end if;

  update public.role_applications set status = 'submitted' where id = v_app;
  select count(*) into n from public.role_applications where id = v_app and status = 'submitted' and submitted_at is not null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: applicant could not submit (or submitted_at not set)'; end if;

  update public.role_applications set full_name = 'Changed' where id = v_app;
  reset role;
  select count(*) into n from public.role_applications where id = v_app and full_name = 'Test Chef';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: applicant edited an application after sending it'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.role_applications where id = v_app;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another customer read an application'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_verify, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.role_applications where id = v_app;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: verification admin cannot read applications'; end if;
  update public.role_applications set status = 'rejected', review_note = 'Test' where id = v_app;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.role_applications (role, full_name, phone) values ('chef', 'Second try', '+2348012345678');
  checks := checks + 1;
  reset role;

  raise exception 'ONBOARDING CHECK PASSED (% checks)', checks;
end;
$$;

-- Dietitian dashboard check: patient access for test bookings, private notes, meal plans sent in the
-- chat, health sharing, chat privacy and contact-detail blocking, session actions and earnings. Same
-- pattern as the other checks: throwaway users in one transaction, acting as each role. The block
-- always ends by raising, with "DIETITIAN DASHBOARD CHECK PASSED (n checks)" on success or the first
-- failing check otherwise, so nothing is left behind.
do $$
declare
  u_patient uuid := gen_random_uuid();
  u_other uuid := gen_random_uuid();
  u_diet uuid := gen_random_uuid();
  u_diet2 uuid := gen_random_uuid();
  u_support uuid := gen_random_uuid();
  u_super uuid := gen_random_uuid();
  v_diet uuid;
  v_diet2 uuid;
  v_future uuid;
  v_past uuid;
  v_late uuid;
  v_other_appt uuid;
  v_thread uuid;
  v_plan uuid;
  v_msg uuid;
  v_blocked uuid;
  r record;
  n int;
  s text;
  st public.appointment_status;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_patient, 'dd-patient@test.invalid'), (u_other, 'dd-other@test.invalid'), (u_diet, 'dd-diet@test.invalid'),
    (u_diet2, 'dd-diet2@test.invalid'), (u_support, 'dd-support@test.invalid'), (u_super, 'dd-super@test.invalid');
  update public.profiles set full_name = 'Tobi Ade' where id = u_patient;
  insert into public.user_roles (user_id, role) values (u_diet, 'dietitian'), (u_diet2, 'dietitian');
  insert into public.user_roles (user_id, role, admin_role) values
    (u_support, 'admin', 'support'), (u_super, 'admin', 'super_admin');
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status, fee_chat)
    values (u_diet, 'Amara Obi', 'Lagos', 'verified', 7500) returning id into v_diet;
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status, fee_chat)
    values (u_diet2, 'Other Dietitian', 'Lagos', 'verified', 5000) returning id into v_diet2;
  update public.system_control set allow_test_payments = true;

  -- Test bookings (no payment taken), as confirm_appointment_payment leaves them.
  insert into public.appointments (booking_reference, patient_id, patient_name, dietitian_profile_id, dietitian_user_id,
      dietitian_name, consultation_type, scheduled_at, duration_minutes, status, consultation_fee, total, is_test)
  values ('DD-000001', u_patient, 'Tobi Ade', v_diet, u_diet, 'Amara Obi', 'chat', now() + interval '1 day', 30, 'booked', 7500, 7500, true)
  returning id into v_future;
  insert into public.appointments (booking_reference, patient_id, patient_name, dietitian_profile_id, dietitian_user_id,
      dietitian_name, consultation_type, scheduled_at, duration_minutes, status, consultation_fee, total, is_test)
  values ('DD-000002', u_patient, 'Tobi Ade', v_diet, u_diet, 'Amara Obi', 'chat', now() - interval '20 minutes', 30, 'booked', 7500, 7500, true)
  returning id into v_past;
  insert into public.appointments (booking_reference, patient_id, patient_name, dietitian_profile_id, dietitian_user_id,
      dietitian_name, consultation_type, scheduled_at, duration_minutes, status, consultation_fee, total, is_test)
  values ('DD-000003', u_patient, 'Tobi Ade', v_diet, u_diet, 'Amara Obi', 'chat', now() - interval '3 hours', 30, 'booked', 7500, 7500, true)
  returning id into v_late;
  -- A booking that never went through gives no access.
  insert into public.appointments (booking_reference, patient_id, patient_name, dietitian_profile_id, dietitian_user_id,
      dietitian_name, consultation_type, scheduled_at, duration_minutes, status, consultation_fee, total, is_test)
  values ('DD-000004', u_other, 'Other', v_diet, u_diet, 'Amara Obi', 'chat', now() + interval '2 days', 30, 'pending_payment', 7500, 7500, false)
  returning id into v_other_appt;
  insert into public.chat_threads (customer_id, customer_name, partner_type, partner_user_id, partner_profile_id, partner_name, appointment_id)
  values (u_patient, 'Tobi Ade', 'dietitian', u_diet, v_diet, 'Amara Obi', v_future) returning id into v_thread;
  insert into public.health_profiles (user_id, goals, avoided_foods, age) values (u_patient, array['manage_blood_sugar'], array['groundnuts'], 34);

  -- Dietitian: notes and draft meal plans for their own patient only --------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet, 'role', 'authenticated')::text, true);
  set local role authenticated;
  insert into public.patient_notes (patient_id, appointment_id, note) values (u_patient, v_future, 'Snacks late. Check HbA1c next time.');
  checks := checks + 1;
  msg := null; begin insert into public.patient_notes (patient_id, note) values (u_other, 'Not my patient yet');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: dietitian wrote a note about someone whose booking never went through'; end if;
  insert into public.meal_plans (user_id, assigned_by_dietitian_id, dietitian_name, source, status, title, calories_per_day, days)
    values (u_patient, u_diet, 'Amara Obi', 'dietitian', 'draft', 'Week 3', 1600, '[]') returning id into v_plan;
  checks := checks + 1;
  msg := null; begin
    insert into public.meal_plans (user_id, assigned_by_dietitian_id, source, status, title)
      values (u_patient, u_diet, 'dietitian', 'shared', 'Skipping the chat');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: dietitian created a plan that skipped the draft stage'; end if;
  select shared into r from public.patient_health_for_dietitian(u_patient); checks := checks + 1;
  if r.shared then raise exception 'FAIL: health shown before the patient shared it'; end if;
  msg := null; begin perform public.patient_health_for_dietitian(u_other);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_your_patient' then raise exception 'FAIL: health lookup for a non-patient (%)', msg; end if;
  reset role;

  -- Test bookings count only while test payments are allowed.
  update public.system_control set allow_test_payments = false;
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin insert into public.patient_notes (patient_id, note) values (u_patient, 'After launch');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a test booking still gave access with test payments off'; end if;
  reset role;
  update public.system_control set allow_test_payments = true;

  -- Patient: drafts are hidden; notes are never visible --------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_patient, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.meal_plans where id = v_plan; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: patient saw a draft plan'; end if;
  select count(*) into n from public.patient_notes; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: patient read private notes'; end if;
  select m.message_id, m.status into v_msg, s from public.send_chat_message(v_thread, 'Good morning! Still snacking late.') m;
  checks := checks + 1;
  if s <> 'sent' then raise exception 'FAIL: plain message not sent (%)', s; end if;
  select m.message_id, m.status into v_blocked, s from public.send_chat_message(v_thread, 'Call me on 0803 123 4567') m;
  checks := checks + 1;
  if s <> 'blocked' then raise exception 'FAIL: phone number not kept back'; end if;
  select m.status into s from public.send_chat_message(v_thread, 'or tobi.ade@example.com') m; checks := checks + 1;
  if s <> 'blocked' then raise exception 'FAIL: email address not kept back'; end if;
  select m.status into s from public.send_chat_message(v_thread, 'I eat 2 meals and 1,600 kcal, 10 biscuits') m; checks := checks + 1;
  if s <> 'sent' then raise exception 'FAIL: ordinary numbers were kept back'; end if;
  msg := null; begin perform public.send_chat_message(v_thread, '   ');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'message_empty' then raise exception 'FAIL: empty message (%)', msg; end if;
  msg := null; begin perform public.send_chat_message(v_thread, 'here', v_plan);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'plan_missing' then raise exception 'FAIL: patient attached a plan (%)', msg; end if;
  insert into public.health_shares (dietitian_user_id) values (u_diet); checks := checks + 1;
  msg := null; begin insert into public.health_shares (dietitian_user_id) values (u_diet2);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: shared health with a dietitian never booked'; end if;
  reset role;

  -- Dietitian: sees the patient's sent messages only, sends the plan, sees shared health ------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.chat_messages where thread_id = v_thread; checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: dietitian sees % messages, expected the 2 sent ones', n; end if;
  select m.status into s from public.send_chat_message(v_thread, '', v_plan) m; checks := checks + 1;
  if s <> 'sent' then raise exception 'FAIL: meal plan not sent'; end if;
  select r2.shared, r2.goals, r2.age into r from public.patient_health_for_dietitian(u_patient) r2; checks := checks + 1;
  if not r.shared or r.goals <> array['manage_blood_sugar'] or r.age <> 34 then raise exception 'FAIL: shared health not readable'; end if;
  reset role;

  -- Other dietitian: nothing ----------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.send_chat_message(v_thread, 'hello');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'thread_missing' then raise exception 'FAIL: another dietitian wrote in the chat (%)', msg; end if;
  select (select count(*) from public.patient_notes) + (select count(*) from public.meal_plans)
       + (select count(*) from public.chat_messages) + (select count(*) from public.health_shares) into n;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another dietitian read % private rows', n; end if;
  msg := null; begin perform public.dietitian_update_session(v_past, 'complete');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'appointment_missing' then raise exception 'FAIL: another dietitian closed a session (%)', msg; end if;
  reset role;

  -- Patient now sees the sent plan, and the chat card links it ------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_patient, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.meal_plans where id = v_plan and status = 'shared'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: patient cannot see the sent plan'; end if;
  select count(*) into n from public.chat_messages where thread_id = v_thread and meal_plan_id = v_plan; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: plan message missing its plan'; end if;
  select count(*) into n from public.notifications where user_id = u_patient and type = 'chat' and body not like '%Week 3%';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: expected one chat notice without content, got %', n; end if;
  reset role;

  -- Admins: no notes, plans, health or consultation chat; support sees only that messages were kept back -----
  foreach s in array array[u_support::text, u_super::text] loop
    perform set_config('request.jwt.claims', json_build_object('sub', s, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select (select count(*) from public.patient_notes) + (select count(*) from public.meal_plans)
         + (select count(*) from public.health_profiles) + (select count(*) from public.health_shares) into n;
    checks := checks + 1;
    if n <> 0 then raise exception 'FAIL: an admin read % private health rows', n; end if;
    select count(*) into n from public.chat_messages where thread_id = v_thread and status = 'sent'; checks := checks + 1;
    if n <> 0 then raise exception 'FAIL: an admin read % consultation messages', n; end if;
    select count(*) into n from public.chat_messages where thread_id = v_thread and status = 'blocked'; checks := checks + 1;
    if n <> 0 then raise exception 'FAIL: an admin read the text of % kept-back consultation messages', n; end if;
    select count(*) into n from public.support_blocked_messages(v_thread) where flag_reason is not null; checks := checks + 1;
    if n <> 2 then raise exception 'FAIL: support cannot see that messages were kept back, and why (%)', n; end if;
    select count(*) into n from public.chat_threads where id = v_thread and last_message_text is not null; checks := checks + 1;
    if n <> 0 then raise exception 'FAIL: consultation chat preview visible to admins'; end if;
    reset role;
  end loop;

  -- Sessions and earnings ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.dietitian_update_session(v_future, 'start');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'too_early' then raise exception 'FAIL: started a session a day early (%)', msg; end if;
  msg := null; begin perform public.dietitian_update_session(v_future, 'no_show');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'too_early' then raise exception 'FAIL: no-show before the start (%)', msg; end if;
  st := public.dietitian_update_session(v_past, 'start'); checks := checks + 1;
  if st <> 'in_progress' then raise exception 'FAIL: start gave %', st; end if;
  st := public.dietitian_update_session(v_past, 'complete'); checks := checks + 1;
  if st <> 'completed' then raise exception 'FAIL: complete gave %', st; end if;
  st := public.dietitian_update_session(v_past, 'complete'); checks := checks + 1;
  if st <> 'completed' then raise exception 'FAIL: repeated complete gave %', st; end if;
  msg := null; begin perform public.dietitian_update_session(v_past, 'no_show');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'appointment_closed' then raise exception 'FAIL: no-show after completing (%)', msg; end if;
  st := public.dietitian_update_session(v_late, 'no_show'); checks := checks + 1;
  if st <> 'no_show' then raise exception 'FAIL: no_show gave %', st; end if;
  msg := null; begin perform public.dietitian_update_session(v_other_appt, 'complete');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'appointment_closed' then raise exception 'FAIL: completed an unpaid booking (%)', msg; end if;
  select count(*), sum(eligible_amount), min(fee_rate), bool_and(is_test) into r from public.ledger_entries
   where subject_user_id = u_diet and subject_type = 'dietitian';
  checks := checks + 1;
  if r.count <> 2 or r.sum <> 13500 or r.min <> 10 or not r.bool_and then
    raise exception 'FAIL: expected 2 test earnings of 6,750 at 10%%, got % / % / %', r.count, r.sum, r.min;
  end if;
  msg := null; begin update public.appointments set status = 'completed' where id = v_future;
  exception when others then msg := sqlerrm; end;
  select count(*) into n from public.appointments where id = v_future and status = 'completed'; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: dietitian set a status directly'; end if;
  msg := null; begin update public.dietitian_profiles set verification_status = 'verified', accepting_bookings = false where id = v_diet;
  exception when others then msg := sqlerrm; end;
  reset role;
  select count(*) into n from public.dietitian_profiles where id = v_diet and accepting_bookings = true; checks := checks + 1;
  if msg is null or n <> 1 then raise exception 'FAIL: dietitian changed their own verification'; end if;

  -- Removing the health profile stops every share ------------------------------------------------------
  delete from public.health_profiles where user_id = u_patient;
  select count(*) into n from public.health_shares where patient_id = u_patient; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: share left after the health profile was removed'; end if;

  raise exception 'DIETITIAN DASHBOARD CHECK PASSED (% checks)', checks;
end;
$$;

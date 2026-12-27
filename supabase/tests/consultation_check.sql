-- Consultation and delete-account check for NutriChef: dietitian_open_slots, book_consultation,
-- confirm_appointment_payment, cancel_my_appointment and delete_my_account. Same pattern as
-- checkout_check.sql: throwaway users and records in one transaction, acting as each role. The block
-- always ends by raising, with "CONSULTATION CHECK PASSED (n checks)" on success or the first failing
-- check otherwise, so nothing is left behind.
do $$
declare
  u_patient uuid := gen_random_uuid();
  u_patient2 uuid := gen_random_uuid();
  u_diet uuid := gen_random_uuid();
  u_diet_unverified uuid := gen_random_uuid();
  u_diet_expired uuid := gen_random_uuid();
  u_leaver uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  v_diet uuid;
  v_unverified uuid;
  v_expired uuid;
  v_slot timestamptz;
  v_slot2 timestamptz;
  v_ref uuid := gen_random_uuid();
  v_appt uuid;
  v_appt2 uuid;
  v_soon uuid;
  r record;
  n int;
  b boolean;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_patient, 'cc-patient@test.invalid'), (u_patient2, 'cc-patient2@test.invalid'),
    (u_diet, 'cc-diet@test.invalid'), (u_diet_unverified, 'cc-diet2@test.invalid'),
    (u_diet_expired, 'cc-diet3@test.invalid'), (u_leaver, 'cc-leaver@test.invalid'),
    (u_chef, 'cc-chef@test.invalid');
  update public.profiles set full_name = 'Tobi Ade' where id = u_patient;
  insert into public.user_roles (user_id, role) values
    (u_diet, 'dietitian'), (u_diet_unverified, 'dietitian'), (u_diet_expired, 'dietitian'), (u_chef, 'chef');
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status, available_days,
      working_hours_start, working_hours_end, consultation_duration, booking_notice_hours, fee_chat)
    values (u_diet, 'Amara Obi', 'Lagos', 'verified', array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
      '08:00', '20:00', 30, 0, 7500) returning id into v_diet;
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status, available_days,
      working_hours_start, working_hours_end, fee_chat)
    values (u_diet_unverified, 'Pending Person', 'Lagos', 'pending', array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
      '08:00', '20:00', 5000) returning id into v_unverified;
  insert into public.dietitian_profiles (user_id, full_name, city, verification_status, available_days,
      working_hours_start, working_hours_end, fee_chat, licence_expiry)
    values (u_diet_expired, 'Expired Person', 'Lagos', 'verified', array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'],
      '08:00', '20:00', 5000, current_date - 1) returning id into v_expired;

  -- Visitors (not signed in) can't see times ---------------------------------------------
  set local role anon;
  msg := null; begin perform public.dietitian_open_slots(v_diet, 7);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a visitor could read open times'; end if;
  reset role;

  -- Patient: open times, booking -----------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_patient, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.dietitian_open_slots(v_diet, 7); checks := checks + 1;
  if n < 100 then raise exception 'FAIL: expected a week of open times, got %', n; end if;
  select count(*) into n from public.dietitian_open_slots(v_unverified, 7); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: unverified dietitian has open times'; end if;
  select count(*) into n from public.dietitian_open_slots(v_expired, 7); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: dietitian with an expired licence has open times'; end if;
  select count(*) into n from public.dietitian_open_slots(v_diet, 7)
   where extract(minute from starts_at at time zone 'Africa/Lagos')::int not in (0, 30)
      or (starts_at at time zone 'Africa/Lagos')::time < '08:00' or (starts_at at time zone 'Africa/Lagos')::time > '19:30';
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: % open times fall outside working hours or the 30-minute grid', n; end if;

  select starts_at into v_slot from public.dietitian_open_slots(v_diet, 7) where starts_at > now() + interval '1 day' limit 1;
  select starts_at into v_slot2 from public.dietitian_open_slots(v_diet, 7) where starts_at > now() + interval '2 days' limit 1;

  msg := null; begin perform public.book_consultation(v_unverified, v_slot, gen_random_uuid());
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'dietitian_missing' then raise exception 'FAIL: booked an unverified dietitian (%)', msg; end if;
  msg := null; begin perform public.book_consultation(v_diet, v_slot + interval '7 minutes', gen_random_uuid());
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'slot_taken' then raise exception 'FAIL: booked a time that is not an open slot (%)', msg; end if;
  msg := null; begin perform public.book_consultation(v_diet, v_slot, gen_random_uuid(), 'video');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'type_unavailable' then raise exception 'FAIL: booked a video consultation (%)', msg; end if;
  msg := null; begin perform public.book_consultation(v_diet, v_slot, gen_random_uuid(), 'chat', 100);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'price_changed' then raise exception 'FAIL: wrong expected total accepted (%)', msg; end if;

  select * into r from public.book_consultation(v_diet, v_slot, v_ref, 'chat', 7500);
  v_appt := r.appointment_id; checks := checks + 1;
  if not r.is_new or r.total <> 7500 or r.booking_reference !~ '^DC-[0-9]{6}$' then
    raise exception 'FAIL: unexpected booking result %', row_to_json(r);
  end if;
  select * into r from public.book_consultation(v_diet, v_slot, v_ref, 'chat', 7500); checks := checks + 1;
  if r.is_new or r.appointment_id <> v_appt then raise exception 'FAIL: retry made a second booking'; end if;
  select count(*) into n from public.appointments where id = v_appt and status = 'pending_payment'
     and patient_name = 'Tobi Ade' and dietitian_name = 'Amara Obi' and goal is null and patient_note is null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: booking not saved as expected'; end if;
  select count(*) into n from public.dietitian_open_slots(v_diet, 7) where starts_at = v_slot; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: unpaid booking does not hold its slot'; end if;
  msg := null; begin perform public.confirm_appointment_payment(v_appt, 'X', 7500, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: a customer could confirm their own payment'; end if;
  reset role;

  -- Second patient: same slot is taken ------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_patient2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.book_consultation(v_diet, v_slot, gen_random_uuid());
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'slot_taken' then raise exception 'FAIL: two patients got the same slot (%)', msg; end if;
  select count(*) into n from public.appointments where id = v_appt; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another patient can read the booking'; end if;
  msg := null; begin perform public.cancel_my_appointment(v_appt);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'appointment_missing' then raise exception 'FAIL: another patient could cancel (%)', msg; end if;
  reset role;

  -- Dietitian can't book themselves ---------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.book_consultation(v_diet, v_slot2, gen_random_uuid());
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'own_profile' then raise exception 'FAIL: dietitian booked themselves (%)', msg; end if;
  reset role;

  -- Server confirms the (test) payment --------------------------------------------------------
  set local role service_role;
  msg := null; begin perform public.confirm_appointment_payment(v_appt, 'TEST-1', 1, true);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'amount_mismatch' then raise exception 'FAIL: wrong amount accepted (%)', msg; end if;
  perform public.confirm_appointment_payment(v_appt, 'TEST-1', 7500, true);
  perform public.confirm_appointment_payment(v_appt, 'TEST-1', 7500, true); -- retried: no error
  reset role;
  select count(*) into n from public.appointments where id = v_appt and status = 'booked' and is_test
     and payment_status = 'unpaid' and payment_reference = 'TEST-1';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: test payment did not book the consultation'; end if;
  select count(*) into n from public.chat_threads where customer_id = u_patient and partner_user_id = u_diet
     and partner_type = 'dietitian' and appointment_id = v_appt;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: expected one chat with the dietitian, got %', n; end if;
  select count(*) into n from public.notifications where type = 'appointment' and user_id in (u_patient, u_diet);
  checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: expected 2 booking notifications, got %', n; end if;
  -- Test bookings never give the dietitian access to health data (only paid ones do).
  perform set_config('request.jwt.claims', json_build_object('sub', u_diet, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select private.is_dietitian_of(u_patient) into b; checks := checks + 1;
  if b then raise exception 'FAIL: a test booking made the dietitian the patient''s dietitian'; end if;
  select count(*) into n from public.appointments where id = v_appt; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: dietitian cannot see the booking'; end if;
  reset role;

  -- Account deletion refused while a consultation is upcoming; cancelling frees the slot ------
  perform set_config('request.jwt.claims', json_build_object('sub', u_patient, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.delete_my_account();
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'upcoming_appointments' then raise exception 'FAIL: deleted with an upcoming consultation (%)', msg; end if;
  perform public.cancel_my_appointment(v_appt, 'Travelling');
  select count(*) into n from public.appointments where id = v_appt and status = 'cancelled' and cancellation_reason = 'Travelling'
     and refund_status = 'none';
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: cancel did not cancel'; end if;
  select count(*) into n from public.dietitian_open_slots(v_diet, 7) where starts_at = v_slot; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: cancelled slot is not free again'; end if;
  reset role;

  -- Too late to cancel ------------------------------------------------------------------------
  insert into public.appointments (booking_reference, patient_id, dietitian_profile_id, dietitian_user_id,
      consultation_type, scheduled_at, status, consultation_fee, total)
    values ('DC-CC-SOON', u_patient2, v_diet, u_diet, 'chat', now() + interval '1 hour', 'booked', 7500, 7500)
    returning id into v_soon;
  perform set_config('request.jwt.claims', json_build_object('sub', u_patient2, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.cancel_my_appointment(v_soon);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'too_late' then raise exception 'FAIL: cancelled less than 2 hours before (%)', msg; end if;
  reset role;

  -- Delete account ---------------------------------------------------------------------------
  -- Partners are refused.
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.delete_my_account();
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'professional_account' then raise exception 'FAIL: partner account deleted itself (%)', msg; end if;
  reset role;

  -- A customer with no orders or consultations: everything goes, profile included.
  insert into public.health_profiles (user_id, goals, age) values (u_leaver, array['weight loss'], 30);
  insert into public.addresses (user_id, full_address, city) values (u_leaver, '1 Test Street', 'Lagos');
  insert into public.notifications (user_id, title) values (u_leaver, 'Hello');
  perform set_config('request.jwt.claims', json_build_object('sub', u_leaver, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select kept_profile into b from public.delete_my_account(); checks := checks + 1;
  if b then raise exception 'FAIL: kept the profile of a customer with no records'; end if;
  reset role;
  select (select count(*) from public.profiles where id = u_leaver) + (select count(*) from public.health_profiles where user_id = u_leaver)
       + (select count(*) from public.addresses where user_id = u_leaver) + (select count(*) from public.notifications where user_id = u_leaver)
    into n;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: % rows left after deleting an account', n; end if;
  select count(*) into n from public.audit_log where action = 'account.deleted' and target_id = u_leaver::text; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: account deletion not in the audit log'; end if;

  -- A customer with a (cancelled) consultation: the record stays, with no name left on it.
  insert into public.health_profiles (user_id, goals) values (u_patient, array['diabetes']);
  perform set_config('request.jwt.claims', json_build_object('sub', u_patient, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select kept_profile into b from public.delete_my_account(); checks := checks + 1;
  if not b then raise exception 'FAIL: removed a profile that consultation records point at'; end if;
  reset role;
  select count(*) into n from public.profiles where id = u_patient and full_name = 'Deleted account' and deleted_at is not null;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: kept profile not anonymised'; end if;
  select count(*) into n from public.appointments where id = v_appt and patient_name = 'Deleted account'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: consultation record still carries the name'; end if;
  select (select count(*) from public.health_profiles where user_id = u_patient)
       + (select count(*) from public.chat_threads where customer_id = u_patient) into n;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: health data or chats left after deleting the account'; end if;

  raise exception 'CONSULTATION CHECK PASSED (% checks)', checks;
end;
$$;

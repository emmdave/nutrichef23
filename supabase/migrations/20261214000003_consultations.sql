-- Dietitian consultations (customer side) and delete account.
--
-- dietitian_open_slots      customer. Free start times for one verified, licensed dietitian over the
--                           next days, from their working days and hours, minus booked times.
-- book_consultation         customer. Creates a pending_payment appointment for an open slot. Prices
--                           come from the database only; one booking per checkout attempt. No health
--                           details are taken at booking: appointments are readable by operations,
--                           finance and support admins, so goals and notes belong in the private chat.
-- confirm_appointment_payment
--                           server only (service_role). Test stub today, Monnify webhook at launch.
--                           Moves the appointment to booked and opens the chat with the dietitian.
-- cancel_my_appointment     customer. Up to 2 hours before the start.
-- delete_my_account         customer. Erases health data, addresses, chats and notifications, strips
--                           names and contact details from kept order/consultation records, and removes
--                           the profile when nothing has to be kept. The app then deletes the sign-in.
--
-- Times: Lagos (Africa/Lagos, UTC+1 all year). available_days holds day names ("Mon", "monday", ...);
-- the first three letters are matched.

alter table public.appointments add column is_test boolean not null default false;
alter table public.appointments add column checkout_reference text;
create unique index appointments_patient_checkout_uniq on public.appointments (patient_id, checkout_reference);
-- One live booking per dietitian per start time, even under a race.
create unique index appointments_live_slot_uniq on public.appointments (dietitian_profile_id, scheduled_at)
  where status in ('pending_payment', 'booked', 'confirmed', 'in_progress');

alter table public.profiles add column deleted_at timestamptz;

-- A dietitian customers may book: verified, accepting bookings, licence not expired.
create or replace function private.dietitian_bookable(d public.dietitian_profiles)
returns boolean language sql stable set search_path = '' as $$
  select d.verification_status = 'verified'
     and d.accepting_bookings
     and (d.licence_expiry is null or d.licence_expiry >= (now() at time zone 'Africa/Lagos')::date);
$$;

-- Unpaid bookings hold their slot for 20 minutes; after that the slot is free again.
create or replace function private.appointment_holds_slot(a public.appointments)
returns boolean language sql stable set search_path = '' as $$
  select a.status in ('booked', 'confirmed', 'in_progress')
      or (a.status = 'pending_payment' and a.created_at > now() - interval '20 minutes');
$$;

-- dietitian_open_slots ---------------------------------------------------------------
create or replace function public.dietitian_open_slots(p_dietitian_profile_id uuid, p_days int default 14)
returns table (starts_at timestamptz, duration_minutes int)
language sql stable security definer set search_path = '' as $$
  with d as (
    select * from public.dietitian_profiles dp
     where dp.id = p_dietitian_profile_id
       and private.dietitian_bookable(dp)
       and dp.working_hours_start is not null and dp.working_hours_end is not null
       and dp.working_hours_end > dp.working_hours_start
  ),
  days as (
    select ((now() at time zone 'Africa/Lagos')::date + i) as day
      from generate_series(0, least(greatest(coalesce(p_days, 14), 1), 30) - 1) i
  ),
  slots as (
    select (t at time zone 'Africa/Lagos') as starts_at, d.consultation_duration as dur, d.booking_notice_hours as notice
      from d
      join days on exists (select 1 from unnest(d.available_days) a
                            where lower(left(btrim(a), 3)) = lower(to_char(days.day, 'dy')))
      cross join lateral generate_series(
        days.day + d.working_hours_start,
        days.day + d.working_hours_end - make_interval(mins => d.consultation_duration),
        make_interval(mins => d.consultation_duration)) t
  )
  select s.starts_at, s.dur
    from slots s
   where s.starts_at >= now() + make_interval(hours => s.notice)
     and not exists (
       select 1 from public.appointments a
        where a.dietitian_profile_id = p_dietitian_profile_id
          and private.appointment_holds_slot(a)
          and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_minutes))
              && tstzrange(s.starts_at, s.starts_at + make_interval(mins => s.dur)))
   order by s.starts_at;
$$;
revoke execute on function public.dietitian_open_slots(uuid, int) from public, anon;
grant execute on function public.dietitian_open_slots(uuid, int) to authenticated;

-- book_consultation -----------------------------------------------------------------
-- Errors (short codes the app turns into sentences): not_signed_in, bookings_paused, dietitian_missing,
-- own_profile, type_unavailable, fee_missing, slot_taken, clash, price_changed.
create or replace function public.book_consultation(
  p_dietitian_profile_id uuid,
  p_scheduled_at timestamptz,
  p_checkout_reference uuid,
  p_consultation_type public.consultation_type default 'chat',
  p_expected_total numeric default null)
returns table (appointment_id uuid, booking_reference text, total numeric, is_new boolean)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  v_existing public.appointments;
  d public.dietitian_profiles;
  v_fee numeric(12,2);
  v_service numeric(12,2);
  v_total numeric(12,2);
  v_ref text;
  v_id uuid;
  v_name text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;

  select * into v_existing from public.appointments a
   where a.patient_id = v_uid and a.checkout_reference = p_checkout_reference::text;
  if found then
    return query select v_existing.id, v_existing.booking_reference, v_existing.total, false;
    return;
  end if;

  if (select pause_new_orders from public.system_control limit 1) then raise exception 'bookings_paused'; end if;

  -- One booking at a time per dietitian, so two people can't take the same slot.
  perform pg_advisory_xact_lock(hashtextextended(p_dietitian_profile_id::text, 7));

  select * into d from public.dietitian_profiles where id = p_dietitian_profile_id;
  if not found or not private.dietitian_bookable(d) then raise exception 'dietitian_missing'; end if;
  if d.user_id = v_uid then raise exception 'own_profile'; end if;
  -- Consultations run by chat for now (design: "Voice and video are coming soon").
  if p_consultation_type is distinct from 'chat' then raise exception 'type_unavailable'; end if;

  v_fee := coalesce(d.fee_chat, d.fee_initial);
  if v_fee is null then raise exception 'fee_missing'; end if;

  -- Free slots whose payment never finished.
  update public.appointments a set status = 'cancelled', cancellation_reason = 'Payment not completed'
   where a.dietitian_profile_id = d.id and a.status = 'pending_payment' and not private.appointment_holds_slot(a);

  if not exists (select 1 from public.dietitian_open_slots(d.id, 30) s where s.starts_at = p_scheduled_at) then
    raise exception 'slot_taken';
  end if;
  if exists (select 1 from public.appointments a
              where a.patient_id = v_uid and private.appointment_holds_slot(a)
                and tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_minutes))
                    && tstzrange(p_scheduled_at, p_scheduled_at + make_interval(mins => d.consultation_duration))) then
    raise exception 'clash';
  end if;

  select coalesce(
           (select case when f.fee_type = 'fixed' then f.fee_value else round(v_fee * f.fee_value / 100) end
              from public.fee_configuration f where f.service_type = 'consultation' and f.active),
           0) into v_service;
  v_total := v_fee + v_service;
  if p_expected_total is not null and p_expected_total <> v_total then raise exception 'price_changed'; end if;

  loop
    v_ref := 'DC-' || lpad((floor(random() * 1000000))::int::text, 6, '0');
    exit when not exists (select 1 from public.appointments a where a.booking_reference = v_ref);
  end loop;
  select full_name into v_name from public.profiles where id = v_uid;

  insert into public.appointments (
    booking_reference, checkout_reference, patient_id, patient_name, dietitian_profile_id, dietitian_user_id,
    dietitian_name, consultation_type, scheduled_at, duration_minutes, status, consultation_fee,
    service_fee, total, payment_status)
  values (
    v_ref, p_checkout_reference::text, v_uid, v_name, d.id, d.user_id, d.full_name, 'chat', p_scheduled_at,
    d.consultation_duration, 'pending_payment', v_fee, v_service, v_total, 'unpaid')
  returning id into v_id;

  return query select v_id, v_ref, v_total, true;
end;
$$;
revoke execute on function public.book_consultation(uuid, timestamptz, uuid, public.consultation_type, numeric) from public, anon;
grant execute on function public.book_consultation(uuid, timestamptz, uuid, public.consultation_type, numeric) to authenticated;

-- confirm_appointment_payment ----------------------------------------------------------
-- Server only, idempotent. Errors: appointment_missing, appointment_not_pending, amount_mismatch,
-- test_payments_off, slot_taken.
create or replace function public.confirm_appointment_payment(
  p_appointment_id uuid, p_reference text, p_amount numeric, p_is_test boolean)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  a public.appointments;
  v_when text;
  v_thread uuid;
begin
  select * into a from public.appointments where id = p_appointment_id for update;
  if not found then raise exception 'appointment_missing'; end if;
  if a.status <> 'pending_payment' then
    if a.payment_reference = p_reference then return; end if;
    raise exception 'appointment_not_pending';
  end if;
  if p_amount is null or p_amount <> a.total then raise exception 'amount_mismatch'; end if;
  if p_is_test and not (select allow_test_payments from public.system_control limit 1) then
    raise exception 'test_payments_off';
  end if;
  -- A late payment for a slot someone else has taken since.
  if exists (select 1 from public.appointments o
              where o.dietitian_profile_id = a.dietitian_profile_id and o.id <> a.id
                and o.status in ('booked', 'confirmed', 'in_progress')
                and tstzrange(o.scheduled_at, o.scheduled_at + make_interval(mins => o.duration_minutes))
                    && tstzrange(a.scheduled_at, a.scheduled_at + make_interval(mins => a.duration_minutes))) then
    raise exception 'slot_taken';
  end if;

  update public.appointments
     set status = 'booked',
         payment_status = case when p_is_test then 'unpaid' else 'paid' end::public.payment_status,
         payment_reference = p_reference,
         is_test = p_is_test
   where id = a.id;

  -- One chat per patient and dietitian; it follows their latest consultation.
  select id into v_thread from public.chat_threads
   where customer_id = a.patient_id and partner_user_id = a.dietitian_user_id and partner_type = 'dietitian'
   order by created_at desc limit 1;
  if v_thread is null then
    insert into public.chat_threads (customer_id, customer_name, partner_type, partner_user_id, partner_profile_id,
        partner_name, appointment_id)
    values (a.patient_id, a.patient_name, 'dietitian', a.dietitian_user_id, a.dietitian_profile_id,
        a.dietitian_name, a.id);
  else
    update public.chat_threads set appointment_id = a.id, status = 'active' where id = v_thread;
  end if;

  v_when := to_char(a.scheduled_at at time zone 'Africa/Lagos', 'Dy FMDD Mon, FMHH12:MI AM');
  insert into public.notifications (user_id, type, title, body, link) values
    (a.dietitian_user_id, 'appointment',
     case when p_is_test then 'New test consultation ' else 'New consultation ' end || a.booking_reference,
     case when p_is_test then 'Test booking: no payment was taken. ' else '' end
       || coalesce(a.patient_name, 'A patient') || ', ' || v_when || ' (chat).',
     '/dietitian/calendar'),
    (a.patient_id, 'appointment', 'Consultation booked',
     case when p_is_test then 'Test booking: no payment was taken. ' else '' end
       || coalesce(a.dietitian_name, 'Your dietitian') || ', ' || v_when || '.',
     '/appointments/' || a.id);
end;
$$;
revoke execute on function public.confirm_appointment_payment(uuid, text, numeric, boolean) from public, anon, authenticated;
grant execute on function public.confirm_appointment_payment(uuid, text, numeric, boolean) to service_role;

-- cancel_my_appointment -------------------------------------------------------------
-- Errors: appointment_missing, appointment_closed, too_late.
create or replace function public.cancel_my_appointment(p_appointment_id uuid, p_reason text default null)
returns void
language plpgsql volatile security definer set search_path = '' as $$
declare
  a public.appointments;
begin
  select * into a from public.appointments where id = p_appointment_id and patient_id = (select auth.uid()) for update;
  if not found then raise exception 'appointment_missing'; end if;
  if a.status = 'cancelled' then return; end if;
  if a.status not in ('pending_payment', 'booked', 'confirmed') then raise exception 'appointment_closed'; end if;
  if a.status <> 'pending_payment' and a.scheduled_at < now() + interval '2 hours' then raise exception 'too_late'; end if;

  update public.appointments
     set status = 'cancelled',
         cancellation_reason = coalesce(nullif(btrim(left(p_reason, 300)), ''), 'Cancelled by patient'),
         refund_status = case when a.payment_status = 'paid' then 'pending' else refund_status end
   where id = a.id;

  if a.status <> 'pending_payment' then
    insert into public.notifications (user_id, type, title, body, link) values
      (a.dietitian_user_id, 'appointment', 'Consultation ' || a.booking_reference || ' cancelled',
       coalesce(a.patient_name, 'The patient') || ' cancelled '
         || to_char(a.scheduled_at at time zone 'Africa/Lagos', 'Dy FMDD Mon, FMHH12:MI AM') || '.',
       '/dietitian/calendar');
  end if;
end;
$$;
revoke execute on function public.cancel_my_appointment(uuid, text) from public, anon;
grant execute on function public.cancel_my_appointment(uuid, text) to authenticated;

-- delete_my_account -----------------------------------------------------------------
-- Errors: not_signed_in, professional_account, active_orders, upcoming_appointments.
-- Returns kept_profile = true when orders or consultations had to be kept (names and contact details
-- removed); the app then soft-deletes the sign-in instead of removing it.
create or replace function public.delete_my_account()
returns table (kept_profile boolean)
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_keep boolean;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if exists (select 1 from public.user_roles where user_id = v_uid and role <> 'customer') then
    raise exception 'professional_account';
  end if;
  if exists (select 1 from public.orders where customer_id = v_uid
              and status not in ('pending_payment', 'delivered', 'cancelled', 'refunded')) then
    raise exception 'active_orders';
  end if;
  if exists (select 1 from public.appointments where patient_id = v_uid
              and status in ('booked', 'confirmed', 'in_progress', 'disputed')) then
    raise exception 'upcoming_appointments';
  end if;

  update public.orders set status = 'cancelled' where customer_id = v_uid and status = 'pending_payment';
  update public.appointments set status = 'cancelled', cancellation_reason = 'Account deleted'
   where patient_id = v_uid and status = 'pending_payment';

  -- Personal and health data: erased.
  delete from public.health_profiles where user_id = v_uid;
  delete from public.food_scans where user_id = v_uid;
  delete from public.meal_plans where user_id = v_uid;
  delete from public.assistant_messages where user_id = v_uid;
  delete from public.patient_notes where patient_id = v_uid;
  delete from public.chat_threads where customer_id = v_uid;
  delete from public.chef_reviews where customer_id = v_uid;
  delete from public.addresses where user_id = v_uid;
  delete from public.carts where user_id = v_uid;
  delete from public.notifications where user_id = v_uid;
  delete from public.role_applications where user_id = v_uid;
  delete from public.payout_settings where user_id = v_uid;

  -- Records the business must keep (money, disputes): no name, address or notes left on them.
  update public.orders
     set recipient_name = null, recipient_phone = null, delivery_address = null, landmark = null,
         delivery_instructions = null, delivery_lat = null, delivery_lng = null, customer_note = null
   where customer_id = v_uid;
  update public.delivery_requests set delivery_address = null, delivery_lat = null, delivery_lng = null
   where customer_id = v_uid;
  update public.appointments
     set patient_name = 'Deleted account', goal = null, patient_note = null, follow_up_note = null,
         requested_time_note = null
   where patient_id = v_uid;

  v_keep := exists (select 1 from public.orders where customer_id = v_uid)
         or exists (select 1 from public.appointments where patient_id = v_uid)
         or exists (select 1 from public.delivery_requests where customer_id = v_uid)
         or exists (select 1 from public.ledger_entries where subject_user_id = v_uid)
         or exists (select 1 from public.withdrawals where subject_user_id = v_uid);

  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (case when v_keep then v_uid end, 'account.deleted', 'profile', v_uid::text,
          jsonb_build_object('kept_records', v_keep));

  if v_keep then
    update public.profiles set full_name = 'Deleted account', phone = null, avatar_path = null,
        onboarding_step = null, deleted_at = now()
     where id = v_uid;
  else
    delete from public.profiles where id = v_uid;
  end if;
  return query select v_keep;
end;
$$;
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Only the security definer functions above call these.
revoke execute on function private.dietitian_bookable(public.dietitian_profiles) from public, anon, authenticated;
revoke execute on function private.appointment_holds_slot(public.appointments) from public, anon, authenticated;

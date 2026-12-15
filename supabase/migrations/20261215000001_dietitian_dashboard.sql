-- Dietitian dashboard (task 12): sessions, chat, private notes, meal plans, health sharing, earnings.
--
-- is_dietitian_of          Now also true for a test booking that went through, while test payments are
--                          allowed, so dietitians can try notes, plans and chat before Monnify is live.
-- health_shares            The patient chooses to show their health goals to one dietitian. Off by
--                          default. No admin can read it or the health profile.
-- patient_health_for_dietitian
--                          dietitian. Their patient's health profile, only while the patient shares it.
-- send_chat_message        either side of a chat. Messages with a phone number or email are kept back
--                          (status blocked: visible to the sender and support only), so bookings and
--                          payments stay on NutriChef. A dietitian can attach a meal plan they wrote.
-- dietitian_update_session the appointment's dietitian. start, complete, no_show.
-- Earnings                 completed or no-show consultation -> ledger entry, using commission_rates
--                          row 'dietitian' (10%, confirmed = false: still undecided).
-- Privacy                  support admins no longer read consultation chats, except messages that were
--                          kept back. Patients only see a dietitian's meal plan once it is sent.

-- 1. Commission -----------------------------------------------------------------------------------
insert into public.commission_rates (subject_type, rate_percent, confirmed) values ('dietitian', 10, false)
  on conflict (subject_type) do nothing;

-- 2. Who counts as the patient's dietitian ---------------------------------------------------------
create or replace function private.is_dietitian_of(p_patient uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.appointments a
    where a.patient_id = p_patient and a.dietitian_user_id = (select auth.uid())
      and (a.payment_status = 'paid'
           or (a.is_test
               and a.status in ('booked', 'confirmed', 'in_progress', 'completed', 'no_show')
               and coalesce((select s.allow_test_payments from public.system_control s limit 1), false)))
  );
$$;

-- 3. Health sharing ---------------------------------------------------------------------------------
create table public.health_shares (
  patient_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  dietitian_user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (patient_id, dietitian_user_id),
  check (patient_id <> dietitian_user_id)
);
create index health_shares_dietitian_idx on public.health_shares (dietitian_user_id);
alter table public.health_shares enable row level security;
create policy "health_shares: patient reads own" on public.health_shares for select to authenticated
  using (patient_id = (select auth.uid()));
create policy "health_shares: dietitian reads own" on public.health_shares for select to authenticated
  using (dietitian_user_id = (select auth.uid()));
create policy "health_shares: patient shares with a dietitian they booked" on public.health_shares for insert to authenticated
  with check (patient_id = (select auth.uid())
              and exists (select 1 from public.appointments a
                           where a.patient_id = (select auth.uid()) and a.dietitian_user_id = health_shares.dietitian_user_id
                             and a.status <> 'pending_payment'));
create policy "health_shares: patient stops sharing" on public.health_shares for delete to authenticated
  using (patient_id = (select auth.uid()));
grant select, delete on public.health_shares to authenticated;
grant insert (dietitian_user_id) on public.health_shares to authenticated;

-- Removing the health profile (or the account) also stops every share.
create or replace function private.drop_health_shares()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.health_shares where patient_id = old.user_id;
  return null;
end;
$$;
create trigger health_profiles_drop_shares after delete on public.health_profiles
  for each row execute function private.drop_health_shares();

-- Errors: not_your_patient. Returns one row; shared = false means every other column is null.
create or replace function public.patient_health_for_dietitian(p_patient uuid)
returns table (shared boolean, goals text[], avoided_foods text[], age int, sex text, height_cm numeric,
               weight_kg numeric, activity_level text, updated_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_dietitian_of(p_patient) then raise exception 'not_your_patient'; end if;
  if not exists (select 1 from public.health_shares s
                  where s.patient_id = p_patient and s.dietitian_user_id = (select auth.uid())) then
    return query select false, null::text[], null::text[], null::int, null::text, null::numeric, null::numeric,
                        null::text, null::timestamptz;
    return;
  end if;
  return query
    select true, h.goals, h.avoided_foods, h.age, h.sex, h.height_cm, h.weight_kg, h.activity_level, h.updated_at
      from (select 1) one left join public.health_profiles h on h.user_id = p_patient;
end;
$$;
revoke execute on function public.patient_health_for_dietitian(uuid) from public, anon;
grant execute on function public.patient_health_for_dietitian(uuid) to authenticated;

-- 4. Meal plans ---------------------------------------------------------------------------------------
alter table public.meal_plans
  add column calories_per_day int check (calories_per_day is null or calories_per_day between 800 and 6000);
grant insert (calories_per_day) on public.meal_plans to authenticated;
grant update (calories_per_day) on public.meal_plans to authenticated;

-- A dietitian's plan reaches the patient when it is sent in the chat, not while it is a draft.
drop policy "meal_plans: owner reads" on public.meal_plans;
create policy "meal_plans: owner reads" on public.meal_plans for select to authenticated
  using (user_id = (select auth.uid()) and (source = 'ai' or status = 'shared'));
-- Dietitian plans start as drafts; send_chat_message shares them.
drop policy "meal_plans: dietitian assigns to own patient" on public.meal_plans;
create policy "meal_plans: dietitian assigns to own patient" on public.meal_plans for insert to authenticated
  with check (source = 'dietitian' and status = 'draft' and assigned_by_dietitian_id = (select auth.uid())
              and private.is_dietitian_of(user_id));
drop policy "meal_plans: dietitian edits plans they assigned" on public.meal_plans;
create policy "meal_plans: dietitian edits plans they assigned" on public.meal_plans for update to authenticated
  using (assigned_by_dietitian_id = (select auth.uid()))
  with check (assigned_by_dietitian_id = (select auth.uid()) and source = 'dietitian' and private.is_dietitian_of(user_id));

-- 5. Chat -------------------------------------------------------------------------------------------
alter table public.chat_messages add column meal_plan_id uuid references public.meal_plans (id) on delete set null;

-- Consultation chats are between patient and dietitian. Support sees only messages kept back for
-- containing contact details, and the threads they sit in.
drop policy "chat_messages: support reads" on public.chat_messages;
create policy "chat_messages: support reads" on public.chat_messages for select to authenticated
  using (private.is_admin('support')
         and (status = 'blocked'
              or exists (select 1 from public.chat_threads t where t.id = thread_id and t.partner_type <> 'dietitian')));
drop policy "chat_threads: support reads" on public.chat_threads;
create policy "chat_threads: support reads" on public.chat_threads for select to authenticated
  using (private.is_admin('support') and (partner_type <> 'dietitian' or blocked_count > 0));

-- Contact details: a Nigerian phone number (any spacing) or an email address.
create or replace function private.has_contact_details(p_body text)
returns boolean language sql immutable set search_path = '' as $$
  select regexp_replace(p_body, '[\s().-]', '', 'g') ~ '(\+?234|0)[789][01][0-9]{8}'
      or p_body ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}';
$$;

-- Errors: not_signed_in, thread_missing (also someone else's chat), chat_closed, message_empty,
-- message_too_long, plan_missing.
create or replace function public.send_chat_message(p_thread_id uuid, p_body text, p_meal_plan_id uuid default null)
returns table (message_id uuid, status text)
language plpgsql volatile security definer set search_path = '' as $$
#variable_conflict use_column
declare
  v_uid uuid := (select auth.uid());
  t public.chat_threads;
  v_body text := btrim(coalesce(p_body, ''));
  v_role text;
  v_name text;
  v_status text := 'sent';
  v_plan public.meal_plans;
  v_id uuid;
  v_to uuid;
  v_link text;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into t from public.chat_threads where id = p_thread_id for update;
  if not found or v_uid not in (t.customer_id, t.partner_user_id) then raise exception 'thread_missing'; end if;
  if t.status <> 'active' then raise exception 'chat_closed'; end if;
  v_role := case when v_uid = t.customer_id then 'customer' else t.partner_type end;

  if p_meal_plan_id is not null then
    select * into v_plan from public.meal_plans m
     where m.id = p_meal_plan_id and m.assigned_by_dietitian_id = v_uid and m.user_id = t.customer_id;
    if not found or v_role <> 'dietitian' then raise exception 'plan_missing'; end if;
    if v_body = '' then v_body := 'Meal plan: ' || v_plan.title; end if;
  end if;
  if v_body = '' then raise exception 'message_empty'; end if;
  if char_length(v_body) > 2000 then raise exception 'message_too_long'; end if;

  if private.has_contact_details(v_body) then v_status := 'blocked'; end if;
  v_name := case when v_role = 'customer' then t.customer_name else t.partner_name end;

  insert into public.chat_messages (thread_id, sender_id, sender_name, sender_role, body, status, flag_reason, meal_plan_id)
  values (t.id, v_uid, v_name, v_role, v_body, v_status,
          case when v_status = 'blocked' then 'contact_details' end,
          case when v_status = 'sent' then p_meal_plan_id end)
  returning id into v_id;

  if v_status = 'blocked' then
    update public.chat_threads set blocked_count = blocked_count + 1 where id = t.id;
    return query select v_id, v_status;
    return;
  end if;

  -- Consultation chats keep no preview on the thread: support can list threads.
  update public.chat_threads
     set last_message_text = case when t.partner_type = 'dietitian' then null else left(v_body, 120) end,
         last_message_at = now()
   where id = t.id;

  if p_meal_plan_id is not null then
    update public.meal_plans set status = 'shared', active = true where id = p_meal_plan_id;
    update public.meal_plans set active = false
     where user_id = t.customer_id and assigned_by_dietitian_id = v_uid and id <> p_meal_plan_id and active;
  end if;

  -- One unread "new message" notice per chat at a time, with no message text in it.
  v_to := case when v_uid = t.customer_id then t.partner_user_id else t.customer_id end;
  v_link := case when v_to = t.customer_id then '/messages/' || t.id
                 when t.partner_type = 'dietitian' then '/dietitian/patients/' || t.customer_id
                 else null end;
  if not exists (select 1 from public.notifications n
                  where n.user_id = v_to and n.type = 'chat' and not n.read and n.link is not distinct from v_link) then
    insert into public.notifications (user_id, type, title, body, link)
    values (v_to, 'chat',
            case when p_meal_plan_id is not null then 'New meal plan' else 'New message' end,
            'From ' || coalesce(v_name, 'NutriChef') || '.', v_link);
  end if;

  return query select v_id, v_status;
end;
$$;
revoke execute on function public.send_chat_message(uuid, text, uuid) from public, anon;
grant execute on function public.send_chat_message(uuid, text, uuid) to authenticated;
revoke execute on function private.has_contact_details(text) from public, anon, authenticated;

-- 6. Sessions -----------------------------------------------------------------------------------------
-- start     from 15 minutes before the start time, booked/confirmed -> in_progress
-- complete  from the start time, booked/confirmed/in_progress -> completed
-- no_show   15 minutes after the start time, booked/confirmed -> no_show
-- Errors: not_signed_in, appointment_missing (also someone else's), appointment_closed, too_early,
-- unknown_action. A repeated tap returns the current status.
create or replace function public.dietitian_update_session(p_appointment_id uuid, p_action text)
returns public.appointment_status
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  a public.appointments;
  v_next public.appointment_status;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into a from public.appointments where id = p_appointment_id and dietitian_user_id = v_uid for update;
  if not found then raise exception 'appointment_missing'; end if;

  v_next := case p_action when 'start' then 'in_progress' when 'complete' then 'completed' when 'no_show' then 'no_show' end;
  if v_next is null then raise exception 'unknown_action'; end if;
  if a.status = v_next then return a.status; end if;

  if p_action = 'start' then
    if a.status not in ('booked', 'confirmed') then raise exception 'appointment_closed'; end if;
    if now() < a.scheduled_at - interval '15 minutes' then raise exception 'too_early'; end if;
  elsif p_action = 'complete' then
    if a.status not in ('booked', 'confirmed', 'in_progress') then raise exception 'appointment_closed'; end if;
    if now() < a.scheduled_at then raise exception 'too_early'; end if;
  else
    if a.status not in ('booked', 'confirmed') then raise exception 'appointment_closed'; end if;
    if now() < a.scheduled_at + interval '15 minutes' then raise exception 'too_early'; end if;
  end if;

  update public.appointments
     set status = v_next,
         completed_at = case when v_next in ('completed', 'no_show') then now() else completed_at end
   where id = a.id;

  if v_next = 'completed' then
    insert into public.notifications (user_id, type, title, body, link)
    values (a.patient_id, 'appointment', 'Consultation complete',
            coalesce(a.dietitian_name, 'Your dietitian') || ' marked your consultation as done. You can keep chatting in Messages.',
            '/appointments/' || a.id);
  elsif v_next = 'no_show' then
    insert into public.notifications (user_id, type, title, body, link)
    values (a.patient_id, 'appointment', 'Missed consultation',
            coalesce(a.dietitian_name, 'Your dietitian') || ' waited, but the session was missed. Book again when you are ready.',
            '/appointments/' || a.id);
  end if;
  return v_next;
end;
$$;
revoke execute on function public.dietitian_update_session(uuid, text) from public, anon;
grant execute on function public.dietitian_update_session(uuid, text) to authenticated;

-- 7. Earnings -----------------------------------------------------------------------------------------
-- Completed or missed (patient no-show) consultation -> the dietitian's earning: the consultation fee
-- less the commission at that moment. Service fees are not the dietitian's. Test bookings are recorded
-- with is_test so they can never be withdrawn.
create or replace function private.record_consultation_earning()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_rate numeric(5,2);
  v_fee numeric(12,2);
begin
  if new.status in ('completed', 'no_show') and old.status not in ('completed', 'no_show')
     and (new.payment_status = 'paid' or new.is_test) then
    select rate_percent into v_rate from public.commission_rates where subject_type = 'dietitian';
    v_rate := coalesce(v_rate, 0);
    v_fee := round(new.consultation_fee * v_rate / 100, 2);
    insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id,
        gross_amount, platform_fee, eligible_amount, status, fee_rate, is_test, note)
    values (new.dietitian_user_id, 'dietitian', new.dietitian_name, 'appointment', new.id,
        new.consultation_fee, v_fee, new.consultation_fee - v_fee, 'eligible', v_rate, new.is_test,
        'Consultation ' || new.booking_reference)
    on conflict (subject_user_id, source_type, source_id) do nothing;
  end if;
  return null;
end;
$$;
create trigger appointments_record_earning after update of status on public.appointments
  for each row execute function private.record_consultation_earning();

revoke execute on function private.drop_health_shares() from public, anon, authenticated;
revoke execute on function private.record_consultation_earning() from public, anon, authenticated;

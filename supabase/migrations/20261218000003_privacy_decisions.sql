-- Privacy decisions from the security review (kobi, 18 Dec 2026). Access changes only: no rows are
-- changed or removed.
--
-- 1. Support no longer reads the text of messages in dietitian consultation chats, blocked ones
--    included (a blocked message can hold health details). They can still see that a message was
--    blocked and why, through support_blocked_messages(), which returns no message text.
-- 2. A dietitian counts as "your dietitian" (private.is_dietitian_of) only from a booking up to 90
--    days after the consultation. After that they can no longer write notes or meal plans for the
--    patient or read health info the patient shared; a new booking opens it again. The patient's
--    sharing choice is kept, so it applies again on the next booking.

-- 1. Support and consultation chats -------------------------------------------------------------------
drop policy if exists "chat_messages: support reads" on public.chat_messages;
create policy "chat_messages: support reads" on public.chat_messages
  for select to authenticated
  using (
    private.is_admin('support')
    and exists (select 1 from public.chat_threads t
                 where t.id = chat_messages.thread_id and t.partner_type <> 'dietitian')
  );

create or replace function public.support_blocked_messages(p_thread_id uuid default null)
returns table (id uuid, thread_id uuid, sender_role text, flag_reason text, reviewed boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin('support') then raise exception 'not_allowed'; end if;
  return query
    select m.id, m.thread_id, m.sender_role, m.flag_reason, m.reviewed, m.created_at
      from public.chat_messages m
     where m.status = 'blocked'
       and (p_thread_id is null or m.thread_id = p_thread_id)
     order by m.created_at desc
     limit 500;
end;
$$;
revoke execute on function public.support_blocked_messages(uuid) from public, anon;
grant execute on function public.support_blocked_messages(uuid) to authenticated, service_role;

-- 2. Dietitian access ends 90 days after the consultation -------------------------------------------------
create or replace function private.is_dietitian_of(p_patient uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.appointments a
    where a.patient_id = p_patient and a.dietitian_user_id = (select auth.uid())
      and a.scheduled_at > now() - interval '90 days'
      and (a.payment_status = 'paid'
           or (a.is_test
               and a.status in ('booked', 'confirmed', 'in_progress', 'completed', 'no_show')
               and coalesce((select s.allow_test_payments from public.system_control s limit 1), false)))
  );
$$;

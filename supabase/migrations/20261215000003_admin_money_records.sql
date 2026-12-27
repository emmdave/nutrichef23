-- Admin money and records (task 14): Payouts, Audit log, Customers, Fees & settings.
--
-- Payouts        partners ask for a withdrawal of their released earnings (request_withdrawal); a
--                finance admin approves, holds or releases it (admin_review_withdrawal); the transfer
--                is settled by server code with complete_withdrawal (test stub now, Monnify at launch).
--                Nobody can approve their own withdrawal, and a request is only approvable while the
--                ledger entries it covers still add up to its amount ("Matches earnings").
-- Audit log      private.write_audit writes rows as the signed-in admin; admin_audit_entries reads
--                them with search, filters and paging. Earnings released on delivery are logged as
--                System rows. Settings tables log every change, whoever makes it.
-- Customers      admin_customers / admin_customer_detail for operations and support. They return
--                account, order and complaint facts only: never health profiles, goals, shares or
--                dietitian notes. Operations can suspend a customer, which stops new orders and
--                bookings.
-- Fees/settings  admin_settings / admin_update_settings (super admin) change commission rates, the
--                service fee, delivery and dispatch settings and verification settings in one audited
--                save. admin_team / admin_grant_admin / admin_remove_admin manage the admin team.

-- 1. Audit helper ------------------------------------------------------------------------------------

create or replace function private.write_audit(p_action text, p_target_type text, p_target_id text, p_details jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
begin
  insert into public.audit_log (actor_id, actor_email, action, target_type, target_id, details)
  values (v_uid, (select email from auth.users where id = v_uid), p_action, p_target_type, p_target_id,
          coalesce(p_details, '{}'::jsonb));
end;
$$;
revoke execute on function private.write_audit(text, text, text, jsonb) from public, anon, authenticated;

create index audit_log_action_idx on public.audit_log (action, created_at desc);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);

-- 2. Withdrawals ------------------------------------------------------------------------------------
-- New states: requested (waiting for a finance admin) and on_hold. Existing: processing (approved,
-- transfer on its way), completed, failed. The new values are only used inside function bodies, so
-- adding them in this migration is safe.
alter type public.withdrawal_status add value if not exists 'requested' before 'processing';
alter type public.withdrawal_status add value if not exists 'on_hold' before 'processing';

alter table public.withdrawals
  add column is_test boolean not null default false,
  add column reviewed_by uuid references public.profiles (id) on delete set null,
  add column reviewed_at timestamptz,
  add column review_note text check (review_note is null or char_length(review_note) <= 300),
  add column failure_reason text check (failure_reason is null or char_length(failure_reason) <= 300),
  add column paid_at timestamptz;
create index withdrawals_status_idx on public.withdrawals (status, created_at desc);

-- Ledger entry ids a withdrawal covers, as uuids.
create or replace function private.withdrawal_entry_ids(p_covered jsonb)
returns uuid[] language sql immutable set search_path = '' as $$
  select coalesce(array_agg(value::uuid), '{}') from jsonb_array_elements_text(coalesce(p_covered, '[]'::jsonb));
$$;

-- True while every ledger entry the withdrawal covers belongs to the payee, is still released and
-- unpaid, is not claimed by another live withdrawal, and together they add up to the amount.
create or replace function private.withdrawal_ledger_ok(p_id uuid)
returns boolean language plpgsql stable security definer set search_path = '' as $$
declare
  w public.withdrawals;
  v_ids uuid[];
  v_sum numeric(12,2);
  v_count int;
begin
  select * into w from public.withdrawals where id = p_id;
  if not found then return false; end if;
  v_ids := private.withdrawal_entry_ids(w.covered_entries);
  if cardinality(v_ids) = 0 then return false; end if;
  select count(*), coalesce(sum(l.eligible_amount - l.paid_amount), 0) into v_count, v_sum
    from public.ledger_entries l
   where l.id = any (v_ids) and l.subject_user_id = w.subject_user_id and l.subject_type = w.subject_type
     and l.status = 'eligible' and l.is_test = w.is_test;
  if v_count <> cardinality(v_ids) or v_sum < w.amount then return false; end if;
  if exists (
    select 1 from public.withdrawals o
     where o.id <> w.id and o.subject_user_id = w.subject_user_id
       and o.status::text in ('requested', 'on_hold', 'processing', 'completed')
       and private.withdrawal_entry_ids(o.covered_entries) && v_ids) then
    return false;
  end if;
  return true;
end;
$$;
revoke execute on function private.withdrawal_ledger_ok(uuid) from public, anon, authenticated;

-- A partner asks for everything released and not yet claimed, for one of their partner roles.
-- Errors: not_signed_in, not_partner, payouts_paused, request_open, nothing_to_withdraw,
-- no_payout_account.
create or replace function public.request_withdrawal(p_subject_type text)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_ids uuid[];
  v_sum numeric(12,2);
  v_bank text;
  v_number text;
  v_name text;
  v_payout jsonb;
  v_id uuid;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  if p_subject_type not in ('chef', 'fruit_and_blend', 'rider', 'dietitian')
     or not private.has_role(p_subject_type::public.app_role) then
    raise exception 'not_partner';
  end if;
  if (select pause_payouts from public.system_control limit 1) then raise exception 'payouts_paused'; end if;

  -- One open request per role keeps the arithmetic simple for partners and finance.
  perform 1 from public.profiles where id = v_uid for update;
  if exists (select 1 from public.withdrawals where subject_user_id = v_uid and subject_type = p_subject_type
              and status::text in ('requested', 'on_hold', 'processing')) then
    raise exception 'request_open';
  end if;

  -- Real money only: test earnings can never be withdrawn.
  select coalesce(array_agg(l.id), '{}'), coalesce(sum(l.eligible_amount - l.paid_amount), 0) into v_ids, v_sum
    from public.ledger_entries l
   where l.subject_user_id = v_uid and l.subject_type = p_subject_type and l.status = 'eligible'
     and not l.is_test and l.eligible_amount > l.paid_amount
     and not exists (
       select 1 from public.withdrawals o
        where o.subject_user_id = v_uid and o.status::text in ('requested', 'on_hold', 'processing', 'completed')
          and l.id = any (private.withdrawal_entry_ids(o.covered_entries)));
  if v_sum <= 0 then raise exception 'nothing_to_withdraw'; end if;

  select bank_name, account_number, account_name into v_bank, v_number, v_name
    from public.payout_settings where user_id = v_uid and account_number is not null;
  if v_number is null then
    select a.details -> 'payout' into v_payout
      from public.role_applications a
     where a.user_id = v_uid and a.role = p_subject_type::public.app_role and a.status::text in ('approved', 'activated')
     order by a.updated_at desc limit 1;
    v_bank := v_payout ->> 'bank_name';
    v_number := v_payout ->> 'account_number';
    v_name := v_payout ->> 'account_name';
  end if;
  if coalesce(v_number, '') = '' then raise exception 'no_payout_account'; end if;

  insert into public.withdrawals (subject_user_id, subject_type, subject_name, amount, bank_name, account_number,
      account_name, status, reference, covered_entries, is_test)
  values (v_uid, p_subject_type, (select full_name from public.profiles where id = v_uid), v_sum, v_bank, v_number,
      v_name, 'requested', 'WD-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
      to_jsonb(v_ids), false)
  returning id into v_id;

  perform private.write_audit('withdrawal.requested', 'withdrawal', v_id::text,
    jsonb_build_object('amount', v_sum, 'role', p_subject_type));
  return v_id;
end;
$$;
revoke execute on function public.request_withdrawal(text) from public, anon;
grant execute on function public.request_withdrawal(text) to authenticated;

-- Payout queue for the admin screen. p_tab: waiting, on_hold, paid (processing + completed), failed.
create or replace function public.admin_payouts(p_tab text)
returns table (
  id uuid, payee_id uuid, payee_name text, role text, amount numeric, bank_name text, account_last4 text,
  status text, requested_at timestamptz, reviewed_at timestamptz, reviewer_name text, note text,
  failure_reason text, paid_at timestamptz, reference text, is_test boolean, ledger_ok boolean, own boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin('finance') then raise exception 'not_allowed'; end if;
  return query
  select w.id, w.subject_user_id, coalesce(w.subject_name, p.full_name, 'Partner'), w.subject_type, w.amount,
         w.bank_name, right(coalesce(w.account_number, ''), 4), w.status::text, w.created_at, w.reviewed_at,
         r.full_name, w.review_note, w.failure_reason, w.paid_at, w.reference, w.is_test,
         private.withdrawal_ledger_ok(w.id), w.subject_user_id = (select auth.uid())
    from public.withdrawals w
    left join public.profiles p on p.id = w.subject_user_id
    left join public.profiles r on r.id = w.reviewed_by
   where case p_tab
           when 'waiting' then w.status::text = 'requested'
           when 'on_hold' then w.status::text = 'on_hold'
           when 'paid' then w.status::text in ('processing', 'completed')
           when 'failed' then w.status::text = 'failed'
           else false
         end
   order by case when p_tab = 'waiting' then w.created_at end asc,
            coalesce(w.paid_at, w.reviewed_at, w.created_at) desc
   limit 200;
end;
$$;
revoke execute on function public.admin_payouts(text) from public, anon;
grant execute on function public.admin_payouts(text) to authenticated;

create or replace function public.admin_payout_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_week timestamptz := date_trunc('week', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
begin
  if not private.is_admin('finance') then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'waiting_count', (select count(*) from public.withdrawals where status::text = 'requested'),
    'waiting_amount', (select coalesce(sum(amount), 0) from public.withdrawals where status::text in ('requested', 'on_hold')),
    'on_hold_count', (select count(*) from public.withdrawals where status::text = 'on_hold'),
    'paid_week', (select coalesce(sum(amount), 0) from public.withdrawals where status = 'completed' and paid_at >= v_week and not is_test),
    'failed_count', (select count(*) from public.withdrawals where status = 'failed'),
    'payouts_paused', (select pause_payouts from public.system_control limit 1)
  );
end;
$$;
revoke execute on function public.admin_payout_stats() from public, anon;
grant execute on function public.admin_payout_stats() to authenticated;

-- approve: requested -> processing (the transfer is then sent by server code).
-- hold:    requested -> on_hold, with a note.     release: on_hold -> requested.
-- retry:   failed -> processing, after the partner's account was checked.
-- Errors: not_allowed, withdrawal_missing, own_withdrawal, wrong_state, ledger_mismatch,
-- payouts_paused, note_needed.
create or replace function public.admin_review_withdrawal(p_id uuid, p_action text, p_note text default null)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  w public.withdrawals;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
  v_next public.withdrawal_status;
begin
  if not private.is_admin('finance') then raise exception 'not_allowed'; end if;
  select * into w from public.withdrawals where id = p_id for update;
  if not found then raise exception 'withdrawal_missing'; end if;
  if w.subject_user_id = (select auth.uid()) then raise exception 'own_withdrawal'; end if;
  if v_note is not null and char_length(v_note) > 300 then v_note := left(v_note, 300); end if;

  if p_action = 'approve' then
    if w.status::text <> 'requested' then raise exception 'wrong_state'; end if;
    if (select pause_payouts from public.system_control limit 1) then raise exception 'payouts_paused'; end if;
    if not private.withdrawal_ledger_ok(w.id) then raise exception 'ledger_mismatch'; end if;
    v_next := 'processing';
  elsif p_action = 'hold' then
    if w.status::text <> 'requested' then raise exception 'wrong_state'; end if;
    if v_note is null then raise exception 'note_needed'; end if;
    v_next := 'on_hold';
  elsif p_action = 'release' then
    if w.status::text <> 'on_hold' then raise exception 'wrong_state'; end if;
    v_next := 'requested';
  elsif p_action = 'retry' then
    if w.status <> 'failed' then raise exception 'wrong_state'; end if;
    if (select pause_payouts from public.system_control limit 1) then raise exception 'payouts_paused'; end if;
    if not private.withdrawal_ledger_ok(w.id) then raise exception 'ledger_mismatch'; end if;
    v_next := 'processing';
  else
    raise exception 'wrong_state';
  end if;

  update public.withdrawals
     set status = v_next, reviewed_by = (select auth.uid()), reviewed_at = now(),
         review_note = coalesce(v_note, case when p_action = 'release' then null else review_note end),
         failure_reason = case when p_action = 'retry' then null else failure_reason end
   where id = w.id;

  perform private.write_audit(
    case p_action when 'approve' then 'withdrawal.approved' when 'hold' then 'withdrawal.held'
                  when 'release' then 'withdrawal.released' else 'withdrawal.retried' end,
    'withdrawal', w.id::text,
    jsonb_strip_nulls(jsonb_build_object('payee', w.subject_name, 'role', w.subject_type, 'amount', w.amount, 'note', v_note)));
  return v_next::text;
end;
$$;
revoke execute on function public.admin_review_withdrawal(uuid, text, text) from public, anon;
grant execute on function public.admin_review_withdrawal(uuid, text, text) to authenticated;

-- Server code only (service role): the transfer went through or failed. A paid withdrawal marks
-- the ledger entries it covers as paid. Test transfers are refused for real withdrawals and once
-- test payments are switched off. Errors: withdrawal_missing, wrong_state, test_payments_off.
create or replace function public.complete_withdrawal(p_id uuid, p_reference text, p_ok boolean, p_reason text, p_is_test boolean)
returns text language plpgsql volatile security definer set search_path = '' as $$
declare
  w public.withdrawals;
  v_ids uuid[];
begin
  select * into w from public.withdrawals where id = p_id for update;
  if not found then raise exception 'withdrawal_missing'; end if;
  if w.status = 'completed' and p_ok then return 'completed'; end if; -- repeated webhook
  if w.status <> 'processing' then raise exception 'wrong_state'; end if;
  if p_is_test and (not w.is_test or not (select allow_test_payments from public.system_control limit 1)) then
    raise exception 'test_payments_off';
  end if;

  if p_ok then
    v_ids := private.withdrawal_entry_ids(w.covered_entries);
    update public.ledger_entries
       set status = 'paid', paid_amount = eligible_amount, payout_reference = coalesce(p_reference, w.reference)
     where id = any (v_ids) and subject_user_id = w.subject_user_id;
    update public.withdrawals set status = 'completed', paid_at = now(), reference = coalesce(p_reference, reference)
     where id = w.id;
    perform private.write_audit('withdrawal.paid', 'withdrawal', w.id::text,
      jsonb_build_object('payee', w.subject_name, 'amount', w.amount, 'reference', coalesce(p_reference, w.reference), 'test', p_is_test));
    return 'completed';
  end if;

  update public.withdrawals set status = 'failed', failure_reason = left(coalesce(p_reason, 'Transfer failed'), 300)
   where id = w.id;
  perform private.write_audit('withdrawal.failed', 'withdrawal', w.id::text,
    jsonb_build_object('payee', w.subject_name, 'amount', w.amount, 'reason', left(coalesce(p_reason, 'Transfer failed'), 300)));
  return 'failed';
end;
$$;
revoke execute on function public.complete_withdrawal(uuid, text, boolean, text, boolean) from public, anon, authenticated;
grant execute on function public.complete_withdrawal(uuid, text, boolean, text, boolean) to service_role;

-- Released earnings are logged as System rows ("Released earnings · #NC-1031 · ₦6,300 after fee").
create or replace function private.audit_earning_released()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor_id, action, target_type, target_id, details)
  values (null, 'earnings.released', new.source_type, new.source_id::text,
          jsonb_build_object('payee', new.subject_name, 'role', new.subject_type, 'net', new.eligible_amount,
                             'fee', new.platform_fee, 'note', new.note, 'test', new.is_test));
  return null;
end;
$$;
create trigger ledger_entries_audit_release after insert on public.ledger_entries
  for each row execute function private.audit_earning_released();

-- 3. Customers --------------------------------------------------------------------------------------

alter table public.profiles
  add column suspended_at timestamptz,
  add column suspended_reason text check (suspended_reason is null or char_length(suspended_reason) <= 300);

-- A suspended customer can't place orders or book consultations.
create or replace function private.block_suspended_customer()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_who uuid;
begin
  -- Separate statements: a field of the other table can't be named on this row.
  if tg_table_name = 'orders' then
    v_who := new.customer_id;
  else
    v_who := new.patient_id;
  end if;
  if exists (select 1 from public.profiles where id = v_who and suspended_at is not null) then
    raise exception 'account_suspended';
  end if;
  return new;
end;
$$;
create trigger orders_block_suspended before insert on public.orders
  for each row execute function private.block_suspended_customer();
create trigger appointments_block_suspended before insert on public.appointments
  for each row execute function private.block_suspended_customer();

-- Customer list. Search matches name, phone or email. Only account and order facts.
create or replace function public.admin_customers(p_search text default null, p_limit int default 25, p_offset int default 0)
returns table (
  id uuid, full_name text, phone text, email text, area text, orders_count bigint, last_order_at timestamptz,
  open_complaints bigint, suspended boolean, joined_at timestamptz, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
  v_digits text;
begin
  if not private.is_admin('operations', 'support') then raise exception 'not_allowed'; end if;
  v_digits := nullif(regexp_replace(coalesce(v_q, ''), '\D', '', 'g'), '');
  if v_digits like '0%' then v_digits := substr(v_digits, 2); end if;
  return query
  with base as (
    select p.id, p.full_name, p.phone, u.email::text as email, p.delivery_area, p.suspended_at, p.created_at
      from public.profiles p
      join public.user_roles ur on ur.user_id = p.id and ur.role = 'customer'
      left join auth.users u on u.id = p.id
     where p.deleted_at is null
       and (v_q is null
            or p.full_name ilike '%' || v_q || '%'
            or u.email ilike '%' || v_q || '%'
            or (v_digits is not null and char_length(v_digits) >= 4 and p.phone like '%' || v_digits || '%'))
  ), stats as (
    select o.customer_id,
           count(*) filter (where o.payment_status = 'paid' or o.is_test) as n,
           max(o.created_at) filter (where o.payment_status = 'paid' or o.is_test) as last_at,
           count(*) filter (where o.dispute_state in ('open', 'under_review')) as complaints
      from public.orders o
     where o.customer_id in (select b.id from base b)
     group by o.customer_id
  )
  select b.id, b.full_name, b.phone, b.email, b.delivery_area, coalesce(s.n, 0), s.last_at,
         coalesce(s.complaints, 0), b.suspended_at is not null, b.created_at, count(*) over ()
    from base b left join stats s on s.customer_id = b.id
   order by coalesce(s.complaints, 0) > 0 desc, s.last_at desc nulls last, b.created_at desc
   limit least(greatest(coalesce(p_limit, 25), 1), 100) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke execute on function public.admin_customers(text, int, int) from public, anon;
grant execute on function public.admin_customers(text, int, int) to authenticated;

create or replace function public.admin_customer_stats()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_week timestamptz := date_trunc('week', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
  v_buyers bigint;
  v_repeat bigint;
begin
  if not private.is_admin('operations', 'support') then raise exception 'not_allowed'; end if;
  -- "Ordered again within 30 days": of customers whose first order was 30+ days ago, the share who
  -- ordered again within 30 days of it.
  with firsts as (
    select customer_id, min(created_at) as first_at from public.orders
     where payment_status = 'paid' or is_test group by customer_id
  )
  select count(*) filter (where f.first_at <= now() - interval '30 days'),
         count(*) filter (where f.first_at <= now() - interval '30 days' and exists (
           select 1 from public.orders o where o.customer_id = f.customer_id and (o.payment_status = 'paid' or o.is_test)
              and o.created_at > f.first_at and o.created_at <= f.first_at + interval '30 days'))
    into v_buyers, v_repeat
    from firsts f;
  return jsonb_build_object(
    'total', (select count(*) from public.profiles p join public.user_roles ur on ur.user_id = p.id and ur.role = 'customer'
               where p.deleted_at is null),
    'new_this_week', (select count(*) from public.profiles p join public.user_roles ur on ur.user_id = p.id and ur.role = 'customer'
               where p.deleted_at is null and p.created_at >= v_week),
    'repeat_percent', case when v_buyers > 0 then round(v_repeat * 100.0 / v_buyers) end,
    'open_complaints', (select count(*) from public.orders where dispute_state in ('open', 'under_review'))
  );
end;
$$;
revoke execute on function public.admin_customer_stats() from public, anon;
grant execute on function public.admin_customer_stats() to authenticated;

-- One customer: account facts, complaints and recent orders. Deliberately no health profile, goals,
-- health shares, consultations or dietitian notes.
create or replace function public.admin_customer_detail(p_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v jsonb;
begin
  if not private.is_admin('operations', 'support') then raise exception 'not_allowed'; end if;
  select jsonb_build_object(
      'id', p.id, 'full_name', p.full_name, 'phone', p.phone, 'email', u.email, 'area', p.delivery_area,
      'joined_at', p.created_at, 'suspended_at', p.suspended_at, 'suspended_reason', p.suspended_reason,
      'is_admin', exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'admin'),
      'complaints', coalesce((
        select jsonb_agg(jsonb_build_object('order_id', o.id, 'order_number', o.order_number, 'provider', o.provider_name,
                 'state', o.dispute_state, 'note', o.reconciliation_note, 'at', o.updated_at) order by o.updated_at desc)
          from public.orders o where o.customer_id = p.id and o.dispute_state in ('open', 'under_review')), '[]'::jsonb),
      'recent_orders', coalesce((
        select jsonb_agg(x order by x ->> 'created_at' desc) from (
          select jsonb_build_object('order_id', o.id, 'order_number', o.order_number, 'provider', o.provider_name,
                   'total', o.total, 'status', o.status, 'refund_status', o.refund_status, 'is_test', o.is_test,
                   'created_at', o.created_at) as x
            from public.orders o where o.customer_id = p.id and o.status <> 'pending_payment'
           order by o.created_at desc limit 5) t), '[]'::jsonb))
    into v
    from public.profiles p left join auth.users u on u.id = p.id
   where p.id = p_id and p.deleted_at is null
     and exists (select 1 from public.user_roles r where r.user_id = p.id and r.role = 'customer');
  if v is null then raise exception 'customer_missing'; end if;
  return v;
end;
$$;
revoke execute on function public.admin_customer_detail(uuid) from public, anon;
grant execute on function public.admin_customer_detail(uuid) to authenticated;

-- Operations suspends or restores a customer. Errors: not_allowed, customer_missing, own_account,
-- admin_account, reason_needed.
create or replace function public.admin_set_customer_suspended(p_id uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_reason text := left(nullif(btrim(coalesce(p_reason, '')), ''), 300);
begin
  if not private.is_admin('operations') then raise exception 'not_allowed'; end if;
  if p_id = (select auth.uid()) then raise exception 'own_account'; end if;
  if not exists (select 1 from public.profiles where id = p_id and deleted_at is null) then raise exception 'customer_missing'; end if;
  if exists (select 1 from public.user_roles where user_id = p_id and role = 'admin') then raise exception 'admin_account'; end if;
  if p_suspend and v_reason is null then raise exception 'reason_needed'; end if;
  update public.profiles
     set suspended_at = case when p_suspend then coalesce(suspended_at, now()) end,
         suspended_reason = case when p_suspend then v_reason end
   where id = p_id;
  perform private.write_audit(case when p_suspend then 'customer.suspended' else 'customer.restored' end,
    'profile', p_id::text, jsonb_strip_nulls(jsonb_build_object('reason', v_reason)));
end;
$$;
revoke execute on function public.admin_set_customer_suspended(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_customer_suspended(uuid, boolean, text) to authenticated;

-- 4. Audit log reading --------------------------------------------------------------------------------
-- p_who: 'everyone', 'system' (no actor) or 'admins'. p_action: an action name, an 'area.' prefix,
-- or null. p_days: 1, 7, 30, 90 or null for all time.
create or replace function public.admin_audit_entries(
  p_search text default null, p_who text default 'everyone', p_action text default null, p_days int default 7,
  p_limit int default 25, p_offset int default 0)
returns table (
  id bigint, created_at timestamptz, actor_id uuid, actor_name text, actor_email text, action text,
  target_type text, target_id text, details jsonb, total_count bigint
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_q text := nullif(btrim(coalesce(p_search, '')), '');
begin
  if not private.is_admin('operations', 'verification', 'finance') then raise exception 'not_allowed'; end if;
  return query
  select a.id, a.created_at, a.actor_id, p.full_name, a.actor_email, a.action, a.target_type, a.target_id, a.details,
         count(*) over ()
    from public.audit_log a
    left join public.profiles p on p.id = a.actor_id
   where (p_days is null or a.created_at >= now() - make_interval(days => p_days))
     and (coalesce(p_who, 'everyone') = 'everyone'
          or (p_who = 'system' and a.actor_id is null)
          or (p_who = 'admins' and a.actor_id is not null
              and exists (select 1 from public.user_roles r where r.user_id = a.actor_id and r.role = 'admin')))
     and (p_action is null
          or (right(p_action, 1) = '.' and a.action like p_action || '%')
          or a.action = p_action)
     and (v_q is null
          or p.full_name ilike '%' || v_q || '%'
          or a.actor_email ilike '%' || v_q || '%'
          or a.target_id ilike '%' || v_q || '%'
          or a.details::text ilike '%' || v_q || '%')
   order by a.created_at desc, a.id desc
   limit least(greatest(coalesce(p_limit, 25), 1), 5000) offset greatest(coalesce(p_offset, 0), 0);
end;
$$;
revoke execute on function public.admin_audit_entries(text, text, text, int, int, int) from public, anon;
grant execute on function public.admin_audit_entries(text, text, text, int, int, int) to authenticated;

-- Server code logs an export of the audit log (who downloaded what).
create or replace function public.admin_log_audit_export(p_filters jsonb, p_rows int)
returns void language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_admin('operations', 'verification', 'finance') then raise exception 'not_allowed'; end if;
  perform private.write_audit('audit.exported', 'audit_log', null,
    jsonb_build_object('filters', coalesce(p_filters, '{}'::jsonb), 'rows', p_rows));
end;
$$;
revoke execute on function public.admin_log_audit_export(jsonb, int) from public, anon;
grant execute on function public.admin_log_audit_export(jsonb, int) to authenticated;

-- 5. Fees & settings ----------------------------------------------------------------------------------

-- Verification settings. Stored here for the Fees & settings screen; the reminder job and hiding a
-- store when its documents expire are not built yet.
create table public.verification_config (
  id boolean primary key default true check (id),
  reminder_days int not null default 14 check (reminder_days between 1 and 90),
  hide_on_expiry boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.verification_config default values;
create trigger verification_config_updated_at before update on public.verification_config
  for each row execute function private.set_updated_at();
alter table public.verification_config enable row level security;
create policy "verification_config: signed-in reads" on public.verification_config for select to authenticated using (true);
grant select on public.verification_config to authenticated;

-- Any change to a settings table is logged, whoever makes it and however. admin_update_settings
-- writes one combined row instead (it sets nutrichef.settings_batch for its transaction).
create or replace function private.audit_settings_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := to_jsonb(old) - 'updated_at' - 'updated_by';
  v_new jsonb := to_jsonb(new) - 'updated_at' - 'updated_by';
  v_changes jsonb := '{}'::jsonb;
  k text;
begin
  if coalesce(current_setting('nutrichef.settings_batch', true), '') = 'on' then return null; end if;
  for k in select jsonb_object_keys(v_new) loop
    if v_old -> k is distinct from v_new -> k then
      v_changes := v_changes || jsonb_build_object(tg_table_name || '.' || k, jsonb_build_array(v_old -> k, v_new -> k));
    end if;
  end loop;
  if v_changes <> '{}'::jsonb then
    perform private.write_audit('settings.changed', 'settings', tg_table_name, jsonb_build_object('changes', v_changes));
  end if;
  return null;
end;
$$;
create trigger commission_rates_audit after update on public.commission_rates
  for each row execute function private.audit_settings_change();
create trigger fee_configuration_audit after update on public.fee_configuration
  for each row execute function private.audit_settings_change();
create trigger dispatch_config_audit after update on public.dispatch_config
  for each row execute function private.audit_settings_change();
create trigger verification_config_audit after update on public.verification_config
  for each row execute function private.audit_settings_change();
create trigger system_control_audit after update on public.system_control
  for each row execute function private.audit_settings_change();

create or replace function public.admin_settings()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  return jsonb_build_object(
    'chef_rate', (select rate_percent from public.commission_rates where subject_type = 'chef'),
    'fruit_and_blend_rate', (select rate_percent from public.commission_rates where subject_type = 'fruit_and_blend'),
    'dietitian_rate', (select rate_percent from public.commission_rates where subject_type = 'dietitian'),
    'rider_platform_rate', (select rate_percent from public.commission_rates where subject_type = 'rider'),
    'unconfirmed', coalesce((select jsonb_agg(subject_type order by subject_type) from public.commission_rates where not confirmed), '[]'::jsonb),
    'service_fee', (select fee_value from public.fee_configuration where service_type = 'food_order'),
    'service_fee_type', (select fee_type from public.fee_configuration where service_type = 'food_order'),
    'delivery_base_fee', (select delivery_base_fee from public.dispatch_config limit 1),
    'rider_offer_secs', (select rider_offer_secs from public.dispatch_config limit 1),
    'alert_after_offers', (select alert_after_offers from public.dispatch_config limit 1),
    'reminder_days', (select reminder_days from public.verification_config limit 1),
    'hide_on_expiry', (select hide_on_expiry from public.verification_config limit 1)
  );
end;
$$;
revoke execute on function public.admin_settings() from public, anon;
grant execute on function public.admin_settings() to authenticated;

-- Save the Fees & settings screen. Only keys present are changed. Percent keys 0-100 (rider_share is
-- the rider's share of the delivery fee; NutriChef keeps the rest). confirm_rates marks all four
-- commission rates as agreed. Errors: not_allowed, bad_value.
create or replace function public.admin_update_settings(p jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  v_before jsonb;
  v_after jsonb;
  v_changes jsonb := '{}'::jsonb;
  k text;
  v_num numeric;
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  v_before := public.admin_settings();
  perform set_config('nutrichef.settings_batch', 'on', true);

  -- Validate every value before changing anything.
  for k in select jsonb_object_keys(p) loop
    if k in ('chef_rate', 'fruit_and_blend_rate', 'dietitian_rate', 'rider_share') then
      v_num := (p ->> k)::numeric;
      if v_num is null or v_num < 0 or v_num > 100 then raise exception 'bad_value'; end if;
    elsif k = 'service_fee' then
      v_num := (p ->> k)::numeric;
      if v_num is null or v_num < 0 or v_num > 10000 then raise exception 'bad_value'; end if;
    elsif k = 'delivery_base_fee' then
      v_num := (p ->> k)::numeric;
      if v_num is null or v_num < 0 or v_num > 20000 then raise exception 'bad_value'; end if;
    elsif k = 'rider_offer_secs' then
      v_num := (p ->> k)::numeric;
      if v_num is null or v_num < 10 or v_num > 120 or v_num <> trunc(v_num) then raise exception 'bad_value'; end if;
    elsif k = 'alert_after_offers' then
      v_num := (p ->> k)::numeric;
      if v_num is null or v_num < 1 or v_num > 20 or v_num <> trunc(v_num) then raise exception 'bad_value'; end if;
    elsif k = 'reminder_days' then
      v_num := (p ->> k)::numeric;
      if v_num is null or v_num < 1 or v_num > 90 or v_num <> trunc(v_num) then raise exception 'bad_value'; end if;
    elsif k in ('hide_on_expiry', 'confirm_rates') then
      if jsonb_typeof(p -> k) <> 'boolean' then raise exception 'bad_value'; end if;
    else
      raise exception 'bad_value';
    end if;
  end loop;

  if p ? 'chef_rate' then
    update public.commission_rates set rate_percent = (p ->> 'chef_rate')::numeric where subject_type = 'chef' and rate_percent <> (p ->> 'chef_rate')::numeric;
  end if;
  if p ? 'fruit_and_blend_rate' then
    update public.commission_rates set rate_percent = (p ->> 'fruit_and_blend_rate')::numeric where subject_type = 'fruit_and_blend' and rate_percent <> (p ->> 'fruit_and_blend_rate')::numeric;
  end if;
  if p ? 'dietitian_rate' then
    update public.commission_rates set rate_percent = (p ->> 'dietitian_rate')::numeric where subject_type = 'dietitian' and rate_percent <> (p ->> 'dietitian_rate')::numeric;
  end if;
  if p ? 'rider_share' then
    update public.commission_rates set rate_percent = 100 - (p ->> 'rider_share')::numeric where subject_type = 'rider' and rate_percent <> 100 - (p ->> 'rider_share')::numeric;
  end if;
  if coalesce((p ->> 'confirm_rates')::boolean, false) then
    update public.commission_rates set confirmed = true where not confirmed;
  end if;
  if p ? 'service_fee' then
    update public.fee_configuration set fee_value = (p ->> 'service_fee')::numeric
     where service_type = 'food_order' and fee_value <> (p ->> 'service_fee')::numeric;
  end if;
  if p ? 'delivery_base_fee' then
    -- The base fee is also the floor, so a short trip costs exactly the base fee.
    update public.dispatch_config set delivery_base_fee = (p ->> 'delivery_base_fee')::numeric,
        min_delivery_fee = (p ->> 'delivery_base_fee')::numeric
     where delivery_base_fee <> (p ->> 'delivery_base_fee')::numeric or min_delivery_fee <> (p ->> 'delivery_base_fee')::numeric;
  end if;
  if p ? 'rider_offer_secs' then
    update public.dispatch_config set rider_offer_secs = (p ->> 'rider_offer_secs')::int where rider_offer_secs <> (p ->> 'rider_offer_secs')::int;
  end if;
  if p ? 'alert_after_offers' then
    update public.dispatch_config set alert_after_offers = (p ->> 'alert_after_offers')::int where alert_after_offers <> (p ->> 'alert_after_offers')::int;
  end if;
  if p ? 'reminder_days' then
    update public.verification_config set reminder_days = (p ->> 'reminder_days')::int where reminder_days <> (p ->> 'reminder_days')::int;
  end if;
  if p ? 'hide_on_expiry' then
    update public.verification_config set hide_on_expiry = (p ->> 'hide_on_expiry')::boolean where hide_on_expiry <> (p ->> 'hide_on_expiry')::boolean;
  end if;

  v_after := public.admin_settings();
  for k in select jsonb_object_keys(v_after) loop
    if v_before -> k is distinct from v_after -> k then
      v_changes := v_changes || jsonb_build_object(k, jsonb_build_array(v_before -> k, v_after -> k));
    end if;
  end loop;
  if v_changes <> '{}'::jsonb then
    perform private.write_audit('settings.changed', 'settings', 'fees_and_settings', jsonb_build_object('changes', v_changes));
  end if;
  perform set_config('nutrichef.settings_batch', '', true);
  return v_changes;
end;
$$;
revoke execute on function public.admin_update_settings(jsonb) from public, anon;
grant execute on function public.admin_update_settings(jsonb) to authenticated;

-- 6. Admin team ---------------------------------------------------------------------------------------

create or replace function public.admin_team()
returns table (user_id uuid, full_name text, email text, admin_role text, granted_at timestamptz, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  return query
  select r.user_id, p.full_name, u.email::text, r.admin_role::text, r.granted_at, r.user_id = (select auth.uid())
    from public.user_roles r
    join public.profiles p on p.id = r.user_id
    left join auth.users u on u.id = r.user_id
   where r.role = 'admin'
   order by r.admin_role = 'super_admin' desc, r.granted_at;
end;
$$;
revoke execute on function public.admin_team() from public, anon;
grant execute on function public.admin_team() to authenticated;

-- Give an existing NutriChef account an admin role, or change it. Errors: not_allowed,
-- account_missing (they must sign up first), own_account, last_super_admin.
create or replace function public.admin_grant_admin(p_email text, p_role public.admin_role)
returns uuid language plpgsql volatile security definer set search_path = '' as $$
declare
  v_id uuid;
  v_old public.admin_role;
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  select id into v_id from auth.users where lower(email) = lower(btrim(coalesce(p_email, '')));
  if v_id is null or not exists (select 1 from public.profiles where id = v_id and deleted_at is null) then
    raise exception 'account_missing';
  end if;
  if v_id = (select auth.uid()) then raise exception 'own_account'; end if;
  select admin_role into v_old from public.user_roles where user_id = v_id and role = 'admin';
  if v_old = p_role then return v_id; end if;
  if v_old = 'super_admin' and (select count(*) from public.user_roles where role = 'admin' and admin_role = 'super_admin') <= 1 then
    raise exception 'last_super_admin';
  end if;
  insert into public.user_roles (user_id, role, admin_role, granted_by)
  values (v_id, 'admin', p_role, (select auth.uid()))
  on conflict (user_id, role) do update set admin_role = excluded.admin_role, granted_by = excluded.granted_by, granted_at = now();
  perform private.write_audit(case when v_old is null then 'admin.added' else 'admin.role_changed' end, 'profile', v_id::text,
    jsonb_strip_nulls(jsonb_build_object('email', lower(btrim(p_email)), 'from', v_old, 'to', p_role)));
  return v_id;
end;
$$;
revoke execute on function public.admin_grant_admin(text, public.admin_role) from public, anon;
grant execute on function public.admin_grant_admin(text, public.admin_role) to authenticated;

-- Errors: not_allowed, own_account, admin_missing, last_super_admin.
create or replace function public.admin_remove_admin(p_user_id uuid)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare
  v_old public.admin_role;
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
  if p_user_id = (select auth.uid()) then raise exception 'own_account'; end if;
  select admin_role into v_old from public.user_roles where user_id = p_user_id and role = 'admin' for update;
  if v_old is null then raise exception 'admin_missing'; end if;
  if v_old = 'super_admin' and (select count(*) from public.user_roles where role = 'admin' and admin_role = 'super_admin') <= 1 then
    raise exception 'last_super_admin';
  end if;
  -- Someone using the admin app is moved back to the customer app.
  update public.profiles set active_role = 'customer' where id = p_user_id and active_role = 'admin';
  delete from public.user_roles where user_id = p_user_id and role = 'admin';
  perform private.write_audit('admin.removed', 'profile', p_user_id::text, jsonb_build_object('role', v_old));
end;
$$;
revoke execute on function public.admin_remove_admin(uuid) from public, anon;
grant execute on function public.admin_remove_admin(uuid) to authenticated;

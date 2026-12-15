-- Admin money and records check (task 14): withdrawals and the payout review, customers without
-- health data, suspension, the audit log, Fees & settings and the admin team. Same pattern as the
-- other checks: throwaway users in one transaction, acting as each role. The block always ends by
-- raising, with "ADMIN MONEY RECORDS CHECK PASSED (n checks)" on success or the first failing check
-- otherwise, so nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_chef uuid := gen_random_uuid();
  u_rider uuid := gen_random_uuid();
  u_finance uuid := gen_random_uuid();
  u_ops uuid := gen_random_uuid();
  u_support uuid := gen_random_uuid();
  u_super uuid := gen_random_uuid();
  v_chef uuid;
  v_e1 uuid;
  v_e2 uuid;
  v_w uuid;
  v_own uuid;
  v_order uuid;
  v jsonb;
  n int;
  s text;
  num numeric;
  ok boolean;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'am-customer@test.invalid'), (u_chef, 'am-chef@test.invalid'), (u_rider, 'am-rider@test.invalid'),
    (u_finance, 'am-finance@test.invalid'), (u_ops, 'am-ops@test.invalid'), (u_support, 'am-support@test.invalid'),
    (u_super, 'am-super@test.invalid');
  update public.profiles set full_name = 'Ngozi Test', phone = '+2348031234567', delivery_area = 'Yaba' where id = u_customer;
  update public.profiles set full_name = 'Amara Kitchen Test' where id = u_chef;
  insert into public.user_roles (user_id, role) values (u_chef, 'chef'), (u_rider, 'rider'), (u_finance, 'chef');
  insert into public.user_roles (user_id, role, admin_role) values
    (u_finance, 'admin', 'finance'), (u_ops, 'admin', 'operations'), (u_support, 'admin', 'support'),
    (u_super, 'admin', 'super_admin');
  insert into public.chef_profiles (user_id, full_name, city, verification_status)
    values (u_chef, 'Amara Kitchen Test', 'Lagos', 'verified') returning id into v_chef;
  insert into public.role_applications (user_id, role, status, full_name, phone, details)
    values (u_chef, 'chef', 'approved', 'Amara Kitchen Test', '+2348000000001',
            jsonb_build_object('payout', jsonb_build_object('bank_name', 'GTBank', 'account_number', '0123456789', 'account_name', 'Amara Test')));
  insert into public.health_profiles (user_id, goals, avoided_foods, age)
    values (u_customer, array['manage_blood_sugar'], array['groundnuts'], 41);
  update public.system_control set pause_payouts = false, allow_test_payments = true;

  -- Earnings: two real, one test. Each is logged as a System row.
  insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id, gross_amount,
      platform_fee, eligible_amount, status, is_test, note)
  values (u_chef, 'chef', 'Amara Kitchen Test', 'order', gen_random_uuid(), 6600, 600, 6000, 'eligible', false, 'Order A')
  returning id into v_e1;
  insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id, gross_amount,
      platform_fee, eligible_amount, status, is_test, note)
  values (u_chef, 'chef', 'Amara Kitchen Test', 'order', gen_random_uuid(), 4400, 400, 4000, 'eligible', false, 'Order B')
  returning id into v_e2;
  insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id, gross_amount,
      platform_fee, eligible_amount, status, is_test, note)
  values (u_chef, 'chef', 'Amara Kitchen Test', 'order', gen_random_uuid(), 1100, 100, 999, 'eligible', true, 'Order T');
  insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id, gross_amount,
      platform_fee, eligible_amount, status, is_test, note)
  values (u_rider, 'rider', 'Rider Test', 'order', gen_random_uuid(), 1000, 200, 800, 'eligible', false, 'Delivery');
  select count(*) into n from public.audit_log where action = 'earnings.released' and actor_id is null
     and details ->> 'payee' in ('Amara Kitchen Test', 'Rider Test'); checks := checks + 1;
  if n <> 4 then raise exception 'FAIL: released earnings not logged as System rows (%)', n; end if;

  -- Partner asks for a withdrawal ------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_w := public.request_withdrawal('chef');
  msg := null; begin perform public.request_withdrawal('chef'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'request_open' then raise exception 'FAIL: second open request allowed (%)', msg; end if;
  msg := null; begin perform public.request_withdrawal('rider'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_partner' then raise exception 'FAIL: withdrawal for a role not held (%)', msg; end if;
  msg := null; begin perform public.admin_payouts('waiting'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: partner read the payout queue'; end if;
  msg := null; begin perform public.admin_review_withdrawal(v_w, 'approve'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: partner approved a withdrawal'; end if;
  reset role;
  select amount, status::text into num, s from public.withdrawals where id = v_w; checks := checks + 1;
  if num <> 10000 or s <> 'requested' then raise exception 'FAIL: request amount/status % % (test earnings must be left out)', num, s; end if;
  select count(*) into n from public.withdrawals where id = v_w and account_number = '0123456789' and bank_name = 'GTBank'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: payout account not copied from the application'; end if;

  -- A rider with earnings but no payout account can't ask yet.
  perform set_config('request.jwt.claims', json_build_object('sub', u_rider, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.request_withdrawal('rider'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'no_payout_account' then raise exception 'FAIL: withdrawal without an account (%)', msg; end if;
  reset role;

  -- The finance admin's own withdrawal (they are also a chef) can't be approved by them.
  insert into public.ledger_entries (subject_user_id, subject_type, subject_name, source_type, source_id, gross_amount,
      platform_fee, eligible_amount, status, is_test)
  values (u_finance, 'chef', 'Finance Chef', 'order', gen_random_uuid(), 1000, 100, 900, 'eligible', false) returning id into v_e1;
  insert into public.withdrawals (subject_user_id, subject_type, subject_name, amount, status, covered_entries, account_number)
  values (u_finance, 'chef', 'Finance Chef', 900, 'requested', jsonb_build_array(v_e1), '1111111111') returning id into v_own;

  -- Finance reviews ----------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*), bool_and(ledger_ok) into n, ok from public.admin_payouts('waiting') where id = v_w; checks := checks + 1;
  if n <> 1 or not ok then raise exception 'FAIL: waiting request missing or ledger check wrong'; end if;
  select account_last4 into s from public.admin_payouts('waiting') where id = v_w; checks := checks + 1;
  if s <> '6789' then raise exception 'FAIL: account number not cut to the last 4'; end if;
  v := public.admin_payout_stats(); checks := checks + 1;
  if (v ->> 'waiting_count')::int < 2 then raise exception 'FAIL: stats waiting count %', v; end if;
  msg := null; begin perform public.admin_review_withdrawal(v_own, 'approve'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'own_withdrawal' then raise exception 'FAIL: finance approved their own withdrawal (%)', msg; end if;
  msg := null; begin perform public.admin_review_withdrawal(v_w, 'hold'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'note_needed' then raise exception 'FAIL: hold without a note (%)', msg; end if;
  s := public.admin_review_withdrawal(v_w, 'hold', 'Checking the bank name'); checks := checks + 1;
  if s <> 'on_hold' then raise exception 'FAIL: hold gave %', s; end if;
  msg := null; begin perform public.admin_review_withdrawal(v_w, 'approve'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'wrong_state' then raise exception 'FAIL: approved a held request (%)', msg; end if;
  s := public.admin_review_withdrawal(v_w, 'release'); checks := checks + 1;
  if s <> 'requested' then raise exception 'FAIL: release gave %', s; end if;
  msg := null; begin update public.withdrawals set status = 'completed' where id = v_w; exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: finance changed a withdrawal directly'; end if;
  reset role;

  -- Ledger no longer matches -> not approvable.
  update public.ledger_entries set status = 'reversed' where id = v_e2;
  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select bool_and(ledger_ok) into ok from public.admin_payouts('waiting') where id = v_w; checks := checks + 1;
  if ok then raise exception 'FAIL: ledger check passed after an entry was reversed'; end if;
  msg := null; begin perform public.admin_review_withdrawal(v_w, 'approve'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'ledger_mismatch' then raise exception 'FAIL: approved more than the balance (%)', msg; end if;
  reset role;
  update public.ledger_entries set status = 'eligible' where id = v_e2;

  -- Paused payouts block approval.
  update public.system_control set pause_payouts = true;
  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_review_withdrawal(v_w, 'approve'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'payouts_paused' then raise exception 'FAIL: approved while payouts paused (%)', msg; end if;
  reset role;
  update public.system_control set pause_payouts = false;

  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  s := public.admin_review_withdrawal(v_w, 'approve'); checks := checks + 1;
  if s <> 'processing' then raise exception 'FAIL: approve gave %', s; end if;
  msg := null; begin perform public.complete_withdrawal(v_w, 'X', true, null, false); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: an admin settled a transfer from the browser'; end if;
  reset role;
  select count(*) into n from public.audit_log where action = 'withdrawal.approved' and target_id = v_w::text and actor_id = u_finance
     and actor_email = 'am-finance@test.invalid'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: approval not in the audit log with the admin'; end if;
  select count(*) into n from public.audit_log where action in ('withdrawal.held', 'withdrawal.released', 'withdrawal.requested') and target_id = v_w::text; checks := checks + 1;
  if n <> 3 then raise exception 'FAIL: request/hold/release not all logged (%)', n; end if;

  -- Transfer result (server code, service role) ---------------------------------------------------------
  set local role service_role;
  msg := null; begin perform public.complete_withdrawal(v_w, 'TEST-1', true, null, true); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'test_payments_off' then raise exception 'FAIL: a test transfer settled real money (%)', msg; end if;
  s := public.complete_withdrawal(v_w, null, false, 'Account name mismatch', false); checks := checks + 1;
  if s <> 'failed' then raise exception 'FAIL: failed transfer gave %', s; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_payouts('failed') where id = v_w and failure_reason = 'Account name mismatch'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: failed tab'; end if;
  s := public.admin_review_withdrawal(v_w, 'retry'); checks := checks + 1;
  if s <> 'processing' then raise exception 'FAIL: retry gave %', s; end if;
  reset role;
  set local role service_role;
  s := public.complete_withdrawal(v_w, 'MNFY-123', true, null, false); checks := checks + 1;
  if s <> 'completed' then raise exception 'FAIL: completed gave %', s; end if;
  s := public.complete_withdrawal(v_w, 'MNFY-123', true, null, false); checks := checks + 1;
  if s <> 'completed' then raise exception 'FAIL: repeated webhook not harmless'; end if;
  reset role;
  select count(*) into n from public.ledger_entries where subject_user_id = u_chef and status = 'paid' and paid_amount = eligible_amount
     and payout_reference = 'MNFY-123'; checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: ledger entries not marked paid (%)', n; end if;
  select count(*) into n from public.ledger_entries where subject_user_id = u_chef and is_test and status = 'eligible'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: test earning was paid out'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_chef, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.request_withdrawal('chef'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'nothing_to_withdraw' then raise exception 'FAIL: paid earnings withdrawable again (%)', msg; end if;
  select count(*) into n from public.withdrawals where id = v_w and status = 'completed'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: partner cannot see their paid withdrawal'; end if;
  reset role;

  -- Customers: support reads, nothing about health ------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_support, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_customers('0803 123 4567') where id = u_customer and email = 'am-customer@test.invalid'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: phone search did not find the customer'; end if;
  select count(*) into n from public.admin_customers('am-customer@') where id = u_customer; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: email search did not find the customer'; end if;
  v := public.admin_customer_detail(u_customer); checks := checks + 1;
  if v::text ilike '%blood_sugar%' or v::text ilike '%groundnut%' or v ? 'goals' or v ? 'health' then
    raise exception 'FAIL: customer detail leaked health data';
  end if;
  v := public.admin_customer_stats(); checks := checks + 1;
  if (v ->> 'total')::int < 1 then raise exception 'FAIL: customer stats %', v; end if;
  msg := null; begin perform public.admin_set_customer_suspended(u_customer, true, 'Abuse'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: support suspended a customer (%)', msg; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_customers(null); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: finance listed customers'; end if;
  reset role;

  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_set_customer_suspended(u_customer, true, ''); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'reason_needed' then raise exception 'FAIL: suspension without a reason (%)', msg; end if;
  msg := null; begin perform public.admin_set_customer_suspended(u_support, true, 'x'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'admin_account' then raise exception 'FAIL: suspended an admin (%)', msg; end if;
  perform public.admin_set_customer_suspended(u_customer, true, 'Repeated chargebacks');
  reset role;
  msg := null;
  begin
    insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
        status, subtotal, total)
    values ('NC-AM-1', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Amara', 'pending_payment', 1000, 1000);
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'account_suspended' then raise exception 'FAIL: suspended customer placed an order (%)', msg; end if;
  select count(*) into n from public.audit_log where action = 'customer.suspended' and target_id = u_customer::text and actor_id = u_ops; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: suspension not logged'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  perform public.admin_set_customer_suspended(u_customer, false);
  reset role;
  insert into public.orders (order_number, checkout_reference, customer_id, chef_profile_id, provider_user_id, provider_name,
      status, subtotal, total, dispute_state, payment_status)
  values ('NC-AM-2', gen_random_uuid()::text, u_customer, v_chef, u_chef, 'Amara', 'delivered', 1000, 1000, 'open', 'paid')
  returning id into v_order;
  checks := checks + 1;
  perform set_config('request.jwt.claims', json_build_object('sub', u_support, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select open_complaints, orders_count into n, num from public.admin_customers('Ngozi Test') where id = u_customer; checks := checks + 1;
  if n <> 1 or num <> 1 then raise exception 'FAIL: complaint/order counts % %', n, num; end if;
  v := public.admin_customer_detail(u_customer); checks := checks + 1;
  if jsonb_array_length(v -> 'complaints') <> 1 or v -> 'suspended_at' <> 'null'::jsonb then raise exception 'FAIL: detail complaints/suspension %', v; end if;
  reset role;

  -- Audit log reading ----------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) filter (where actor_id is not null) into n from public.admin_audit_entries(null, 'system', null, 7, 100, 0); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: System filter returned admin rows'; end if;
  select count(*) filter (where action not like 'withdrawal.%') into n from public.admin_audit_entries(null, 'everyone', 'withdrawal.', 7, 100, 0); checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: action prefix filter'; end if;
  select count(*) into n from public.admin_audit_entries('Repeated chargebacks', 'admins', null, 1, 100, 0); checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: search in details (%)', n; end if;
  select max(total_count) into n from public.admin_audit_entries(null, 'everyone', 'withdrawal.', 7, 2, 0); checks := checks + 1;
  if n < 6 then raise exception 'FAIL: total count with paging (%)', n; end if;
  perform public.admin_log_audit_export('{"days":7}'::jsonb, 12);
  reset role;
  select count(*) into n from public.audit_log where action = 'audit.exported' and actor_id = u_super; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: export not logged'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', u_support, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_audit_entries(); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: support read the audit log'; end if;
  reset role;

  -- Fees & settings --------------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_finance, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_update_settings('{"chef_rate": 12}'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: finance used the super admin save'; end if;
  -- A direct change still lands in the audit log, one row per table.
  update public.commission_rates set rate_percent = 11 where subject_type = 'chef';
  reset role;
  select count(*) into n from public.audit_log where action = 'settings.changed' and target_id = 'commission_rates' and actor_id = u_finance
     and details -> 'changes' ? 'commission_rates.rate_percent'; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: direct commission change not logged'; end if;

  perform set_config('request.jwt.claims', json_build_object('sub', u_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_update_settings('{"chef_rate": 150}'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'bad_value' then raise exception 'FAIL: 150%% accepted'; end if;
  msg := null; begin perform public.admin_update_settings('{"made_up": 1}'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'bad_value' then raise exception 'FAIL: unknown key accepted'; end if;
  v := public.admin_update_settings('{"chef_rate": 12, "rider_share": 75, "service_fee": 400, "delivery_base_fee": 1200,
        "rider_offer_secs": 30, "alert_after_offers": 5, "reminder_days": 7, "hide_on_expiry": false, "confirm_rates": true}');
  checks := checks + 1;
  if not (v ? 'chef_rate' and v ? 'rider_platform_rate' and v ? 'service_fee') then raise exception 'FAIL: changes returned %', v; end if;
  v := public.admin_settings(); checks := checks + 1;
  if (v ->> 'chef_rate')::numeric <> 12 or (v ->> 'rider_platform_rate')::numeric <> 25 or (v ->> 'service_fee')::numeric <> 400
     or (v ->> 'delivery_base_fee')::numeric <> 1200 or (v ->> 'rider_offer_secs')::int <> 30 or (v ->> 'alert_after_offers')::int <> 5
     or (v ->> 'reminder_days')::int <> 7 or (v ->> 'hide_on_expiry')::boolean or jsonb_array_length(v -> 'unconfirmed') <> 0 then
    raise exception 'FAIL: settings not saved %', v;
  end if;
  reset role;
  select count(*) into n from public.dispatch_config where min_delivery_fee = 1200; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: minimum delivery fee not moved with the base fee'; end if;
  select count(*) into n from public.audit_log where action = 'settings.changed' and actor_id = u_super; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: one save should be one audit row (%)', n; end if;
  -- Saving the same values again changes and logs nothing.
  perform set_config('request.jwt.claims', json_build_object('sub', u_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v := public.admin_update_settings('{"chef_rate": 12, "service_fee": 400}'); checks := checks + 1;
  if v <> '{}'::jsonb then raise exception 'FAIL: unchanged save reported changes %', v; end if;
  reset role;

  -- Admin team -----------------------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_ops, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.admin_grant_admin('am-customer@test.invalid', 'finance'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'not_allowed' then raise exception 'FAIL: operations granted admin'; end if;
  reset role;
  perform set_config('request.jwt.claims', json_build_object('sub', u_super, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.admin_team() where user_id in (u_finance, u_ops, u_support, u_super); checks := checks + 1;
  if n <> 4 then raise exception 'FAIL: admin team list (%)', n; end if;
  msg := null; begin perform public.admin_grant_admin('nobody@test.invalid', 'finance'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'account_missing' then raise exception 'FAIL: unknown email (%)', msg; end if;
  msg := null; begin perform public.admin_grant_admin('am-super@test.invalid', 'support'); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'own_account' then raise exception 'FAIL: changed own admin role (%)', msg; end if;
  perform public.admin_grant_admin('AM-Customer@test.invalid', 'support');
  perform public.admin_grant_admin('am-customer@test.invalid', 'finance');
  select count(*) into n from public.user_roles where user_id = u_customer and role = 'admin' and admin_role = 'finance' and granted_by = u_super; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: admin not added/changed'; end if;
  perform public.admin_remove_admin(u_customer);
  msg := null; begin perform public.admin_remove_admin(u_super); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'own_account' then raise exception 'FAIL: removed self (%)', msg; end if;
  reset role;
  select count(*) into n from public.user_roles where user_id = u_customer and role = 'admin'; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: admin not removed'; end if;
  select count(*) into n from public.audit_log where actor_id = u_super and target_id = u_customer::text
     and action in ('admin.added', 'admin.role_changed', 'admin.removed'); checks := checks + 1;
  if n <> 3 then raise exception 'FAIL: team changes not logged (%)', n; end if;

  raise exception 'ADMIN MONEY RECORDS CHECK PASSED (% checks)', checks;
end;
$$;

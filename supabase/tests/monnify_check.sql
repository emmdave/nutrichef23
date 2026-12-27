-- Monnify check (task 15b): report_payment_problem. Same pattern as the other checks: throwaway
-- rows in one transaction; the block always ends by raising, with "MONNIFY CHECK PASSED (n checks)"
-- on success or the first failing check otherwise, so nothing is left behind.
do $$
declare
  u_ops uuid := gen_random_uuid();
  u_customer uuid := gen_random_uuid();
  v_target uuid := gen_random_uuid();
  n int;
  ok boolean;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values (u_ops, 'mn-ops@test.invalid'), (u_customer, 'mn-customer@test.invalid');
  insert into public.user_roles (user_id, role, admin_role) values (u_ops, 'admin', 'operations');

  -- Only server code (service role) may call it.
  checks := checks + 1;
  if has_function_privilege('authenticated', 'public.report_payment_problem(text, uuid, text, text, numeric)', 'execute')
     or has_function_privilege('anon', 'public.report_payment_problem(text, uuid, text, text, numeric)', 'execute') then
    raise exception 'FAIL: browsers can report payment problems';
  end if;
  checks := checks + 1;
  if not has_function_privilege('service_role', 'public.report_payment_problem(text, uuid, text, text, numeric)', 'execute') then
    raise exception 'FAIL: service role cannot report payment problems';
  end if;

  -- First report is recorded and tells operations; a repeat is ignored.
  ok := public.report_payment_problem('order', v_target, 'MNFY|TEST|000001', 'order_not_pending', 4650);
  checks := checks + 1;
  if not ok then raise exception 'FAIL: first report not recorded'; end if;
  ok := public.report_payment_problem('order', v_target, 'MNFY|TEST|000001', 'order_not_pending', 4650);
  checks := checks + 1;
  if ok then raise exception 'FAIL: repeated report recorded again'; end if;
  select count(*) into n from public.audit_log where action = 'payment.problem' and target_id = v_target::text
     and details ->> 'reference' = 'MNFY|TEST|000001' and (details ->> 'amount')::numeric = 4650;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: audit rows %', n; end if;
  select count(*) into n from public.notifications where user_id = u_ops and title = 'Payment needs a refund or check'
     and body like '%MNFY|TEST|000001%' and link = '/admin/orders?order=' || v_target::text;
  checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: operations told % times', n; end if;
  select count(*) into n from public.notifications where user_id = u_customer;
  checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: customer was notified'; end if;

  -- A different reason for the same payment is a new problem; amount is optional.
  ok := public.report_payment_problem('withdrawal', v_target, 'NCW-TEST', 'reversed_after_paid');
  checks := checks + 1;
  if not ok then raise exception 'FAIL: withdrawal report not recorded'; end if;

  msg := null; begin perform public.report_payment_problem('refund', v_target, 'X', 'x'); exception when others then msg := sqlerrm; end;
  checks := checks + 1;
  if msg is distinct from 'bad_problem' then raise exception 'FAIL: unknown kind accepted (%)', msg; end if;
  msg := null; begin perform public.report_payment_problem('order', v_target, '  ', 'x'); exception when others then msg := sqlerrm; end;
  checks := checks + 1;
  if msg is distinct from 'bad_problem' then raise exception 'FAIL: empty reference accepted (%)', msg; end if;

  raise exception 'MONNIFY CHECK PASSED (% checks)', checks;
end;
$$;

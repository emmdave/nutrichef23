-- Nutri check for NutriChef: the daily limit, who can read Nutri data, and who can change the
-- counter. Same pattern as the other checks: throwaway users in one transaction, acting as each
-- role. The block always ends by raising, with "NUTRI CHECK PASSED (n checks)" on success or the
-- first failing check otherwise, so nothing is left behind.
do $$
declare
  u_customer uuid := gen_random_uuid();
  u_other uuid := gen_random_uuid();
  u_super uuid := gen_random_uuid();
  u_support uuid := gen_random_uuid();
  v_scan uuid;
  v_left int;
  v_limit int;
  n int;
  msg text;
  checks int := 0;
begin
  insert into auth.users (id, email) values
    (u_customer, 'nutri-customer@test.invalid'), (u_other, 'nutri-other@test.invalid'),
    (u_super, 'nutri-super@test.invalid'), (u_support, 'nutri-support@test.invalid');
  insert into public.user_roles (user_id, role, admin_role) values (u_super, 'admin', 'super_admin'), (u_support, 'admin', 'support');
  update public.nutri_config set daily_limit = 3, enabled = true;
  insert into public.assistant_messages (user_id, role, content) values (u_customer, 'user', 'Is garri okay?');

  -- Daily limit ---------------------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  v_left := public.nutri_take_turn(); checks := checks + 1;
  if v_left <> 2 then raise exception 'FAIL: first turn should leave 2, left %', v_left; end if;
  perform public.nutri_take_turn();
  v_left := public.nutri_take_turn(); checks := checks + 1;
  if v_left <> 0 then raise exception 'FAIL: third turn should leave 0, left %', v_left; end if;

  msg := null; begin perform public.nutri_take_turn(); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'nutri_daily_limit' then raise exception 'FAIL: fourth turn not refused (%)', msg; end if;

  select used, daily_limit into n, v_limit from public.nutri_status(); checks := checks + 1;
  if n <> 3 or v_limit <> 3 then raise exception 'FAIL: nutri_status shows % of %', n, v_limit; end if;

  -- The customer can't reset or raise their own counter.
  msg := null; begin perform public.nutri_give_back(u_customer); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: customer gave a turn back to themselves'; end if;
  msg := null; begin update public.nutri_usage set used = 0 where user_id = u_customer; get diagnostics n = row_count;
  exception when others then msg := sqlerrm; n := 0; end; checks := checks + 1;
  if msg is null and n > 0 then raise exception 'FAIL: customer reset their counter'; end if;
  msg := null; begin delete from public.nutri_usage where user_id = u_customer; get diagnostics n = row_count;
  exception when others then msg := sqlerrm; n := 0; end; checks := checks + 1;
  if msg is null and n > 0 then raise exception 'FAIL: customer deleted their counter'; end if;
  msg := null; begin update public.nutri_config set daily_limit = 500; get diagnostics n = row_count;
  exception when others then msg := sqlerrm; n := 0; end; checks := checks + 1;
  if msg is null and n > 0 then raise exception 'FAIL: customer changed the daily limit'; end if;

  -- Assistant messages: owner reads, nobody writes from the app.
  select count(*) into n from public.assistant_messages where user_id = u_customer; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer cannot read their Nutri chat'; end if;
  msg := null; begin insert into public.assistant_messages (user_id, role, content) values (u_customer, 'assistant', 'Fake reply');
  exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is null then raise exception 'FAIL: customer wrote a Nutri reply'; end if;

  -- Scans: owner keeps their own log.
  insert into public.food_scans (status, items, total_calories, description) values ('ready', '[]', 760, 'Jollof rice')
    returning id into v_scan;
  update public.food_scans set logged_at = now() where id = v_scan; get diagnostics n = row_count; checks := checks + 1;
  if n <> 1 then raise exception 'FAIL: customer cannot log their scan'; end if;
  reset role;

  -- Server gives a turn back after a failed AI call.
  set local role service_role;
  perform public.nutri_give_back(u_customer);
  reset role;
  select used into n from public.nutri_usage where user_id = u_customer; checks := checks + 1;
  if n <> 2 then raise exception 'FAIL: give back left % used', n; end if;

  -- Nobody else reads it -----------------------------------------------------------------
  perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*) into n from public.assistant_messages where user_id = u_customer; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another customer read a Nutri chat'; end if;
  select count(*) into n from public.food_scans where user_id = u_customer; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another customer read a scan'; end if;
  select count(*) into n from public.nutri_usage where user_id = u_customer; checks := checks + 1;
  if n <> 0 then raise exception 'FAIL: another customer read Nutri usage'; end if;
  v_left := public.nutri_take_turn(); checks := checks + 1;
  if v_left <> 2 then raise exception 'FAIL: limit is not per person (left %)', v_left; end if;
  reset role;

  foreach u_other in array array[u_super, u_support] loop
    perform set_config('request.jwt.claims', json_build_object('sub', u_other, 'role', 'authenticated')::text, true);
    set local role authenticated;
    select count(*) into n from public.assistant_messages where user_id = u_customer; checks := checks + 1;
    if n <> 0 then raise exception 'FAIL: an admin read a Nutri chat'; end if;
    select count(*) into n from public.food_scans where user_id = u_customer; checks := checks + 1;
    if n <> 0 then raise exception 'FAIL: an admin read a food scan'; end if;
    reset role;
  end loop;

  -- Switched off ---------------------------------------------------------------------------
  update public.nutri_config set enabled = false;
  perform set_config('request.jwt.claims', json_build_object('sub', u_customer, 'role', 'authenticated')::text, true);
  set local role authenticated;
  msg := null; begin perform public.nutri_take_turn(); exception when others then msg := sqlerrm; end; checks := checks + 1;
  if msg is distinct from 'nutri_off' then raise exception 'FAIL: Nutri off not enforced (%)', msg; end if;
  reset role;

  -- Settings changes are audited.
  select count(*) into n from public.audit_log where action = 'settings.changed' and details::text like '%nutri_config.enabled%';
  checks := checks + 1;
  if n < 1 then raise exception 'FAIL: Nutri setting change not in the audit log'; end if;

  raise exception 'NUTRI CHECK PASSED (% checks)', checks;
end;
$$;

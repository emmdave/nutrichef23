-- Nutri, the AI food assistant: daily limit, usage counter, and the extra columns its screens need.
--
-- * nutri_config: one row. daily_limit = how many Nutri turns (a question, a photo scan or a new
--   meal plan) each customer gets per Lagos day; enabled = switch Nutri off for everyone. Signed-in
--   people can read it (the app shows "n left today"); only the owner changes it, in the Supabase
--   dashboard for now. Every change is written to the audit log like the other settings tables.
-- * nutri_usage: turns used per person per Lagos day. Owner reads; nobody writes directly.
--   nutri_take_turn() counts one turn or refuses (nutri_daily_limit / nutri_off) in one statement,
--   so two quick taps can't both slip past the limit. nutri_give_back() returns a turn when the AI
--   call failed; only the server (service role) may call it, or people could reset their own count.
-- * assistant_messages: kind ('text', 'scan', 'plan') + data (tips, referral, scan or plan id) so
--   the chat can show cards. Still written by server code only (service role).
-- * food_scans: description, tip, logged_at ("Log this meal"). Photos are NOT kept: the image is
--   sent to the AI for the estimate and then dropped, so image_path stays empty.
-- Health data stays owner-only: no admin, support or dietitian reads any of this.

create table public.nutri_config (
  id boolean primary key default true check (id),
  enabled boolean not null default true,
  daily_limit int not null default 30 check (daily_limit between 1 and 500),
  updated_at timestamptz not null default now()
);
insert into public.nutri_config default values;
create trigger nutri_config_updated_at before update on public.nutri_config
  for each row execute function private.set_updated_at();
create trigger nutri_config_audit after update on public.nutri_config
  for each row execute function private.audit_settings_change();
alter table public.nutri_config enable row level security;
create policy "nutri_config: signed-in reads" on public.nutri_config for select to authenticated using (true);
grant select on public.nutri_config to authenticated;

create table public.nutri_usage (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  used int not null default 0 check (used >= 0),
  primary key (user_id, day)
);
alter table public.nutri_usage enable row level security;
create policy "nutri_usage: owner reads" on public.nutri_usage for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.nutri_usage to authenticated;

-- Count one Nutri turn for the signed-in person. Returns the turns left today after this one.
-- Errors: not_signed_in, nutri_off, nutri_daily_limit.
create or replace function public.nutri_take_turn()
returns int language plpgsql volatile security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_cfg public.nutri_config;
  v_used int;
begin
  if v_uid is null then raise exception 'not_signed_in'; end if;
  select * into v_cfg from public.nutri_config limit 1;
  if v_cfg is null or not v_cfg.enabled then raise exception 'nutri_off'; end if;
  insert into public.nutri_usage as u (user_id, day, used)
    values (v_uid, (now() at time zone 'Africa/Lagos')::date, 1)
  on conflict (user_id, day) do update set used = u.used + 1 where u.used < v_cfg.daily_limit
  returning u.used into v_used;
  if v_used is null then raise exception 'nutri_daily_limit'; end if;
  return greatest(v_cfg.daily_limit - v_used, 0);
end;
$$;
revoke execute on function public.nutri_take_turn() from public, anon;
grant execute on function public.nutri_take_turn() to authenticated;

-- Give back today's last turn after the AI call failed. Server only.
create or replace function public.nutri_give_back(p_user uuid)
returns void language sql volatile security definer set search_path = '' as $$
  update public.nutri_usage set used = used - 1
   where user_id = p_user and day = (now() at time zone 'Africa/Lagos')::date and used > 0;
$$;
revoke execute on function public.nutri_give_back(uuid) from public, anon, authenticated;
grant execute on function public.nutri_give_back(uuid) to service_role;

-- Limit, turns used today and whether Nutri is on, for the signed-in person.
create or replace function public.nutri_status()
returns table (enabled boolean, daily_limit int, used int)
language sql stable security definer set search_path = '' as $$
  select c.enabled, c.daily_limit,
         coalesce((select u.used from public.nutri_usage u
                    where u.user_id = (select auth.uid()) and u.day = (now() at time zone 'Africa/Lagos')::date), 0)
    from public.nutri_config c limit 1;
$$;
revoke execute on function public.nutri_status() from public, anon;
grant execute on function public.nutri_status() to authenticated;

alter table public.assistant_messages
  add column kind text not null default 'text' check (kind in ('text', 'scan', 'plan')),
  add column data jsonb not null default '{}'::jsonb;

alter table public.food_scans
  add column description text check (char_length(description) <= 500),
  add column tip text check (char_length(tip) <= 500),
  add column logged_at timestamptz;
-- Column grants (see lock_down_default_grants): the owner writes their own scan rows.
grant insert (description, tip, logged_at) on public.food_scans to authenticated;
grant update (description, tip, logged_at) on public.food_scans to authenticated;
create index food_scans_logged_idx on public.food_scans (user_id, logged_at desc) where logged_at is not null;

-- Delete account already erases assistant_messages, food_scans and meal_plans. nutri_usage holds
-- only daily counts (no health data) and goes when the profile row itself is removed.

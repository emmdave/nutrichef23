-- Chat, notifications, money (ledger, withdrawals, payout settings), platform settings and audit log.
-- Everything here is written by server code; the browser only reads its own rows.

-- Chat -------------------------------------------------------------------------

create table public.chat_threads (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.profiles (id) on delete cascade,
  customer_name text,
  partner_type text not null check (partner_type in ('chef', 'fruit_and_blend', 'dietitian')),
  partner_user_id uuid not null references public.profiles (id) on delete cascade,
  partner_profile_id uuid not null,
  partner_name text,
  order_id uuid references public.orders (id) on delete set null,
  appointment_id uuid references public.appointments (id) on delete set null,
  last_message_text text,
  last_message_at timestamptz,
  blocked_count int not null default 0,
  status text not null default 'active' check (status in ('active', 'closed')),
  created_at timestamptz not null default now()
);
create index chat_threads_customer_idx on public.chat_threads (customer_id, last_message_at desc);
create index chat_threads_partner_idx on public.chat_threads (partner_user_id, last_message_at desc);

create table public.chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references public.chat_threads (id) on delete cascade,
  sender_id uuid not null references public.profiles (id) on delete cascade,
  sender_name text,
  sender_role text not null check (sender_role in ('customer', 'chef', 'fruit_and_blend', 'dietitian', 'admin')),
  body text not null,
  status text not null default 'sent' check (status in ('sent', 'blocked')),
  flag_reason text,
  reviewed boolean not null default false,
  review_note text,
  created_at timestamptz not null default now()
);
create index chat_messages_thread_idx on public.chat_messages (thread_id, created_at);

alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
create policy "chat_threads: participants read" on public.chat_threads for select to authenticated
  using ((select auth.uid()) in (customer_id, partner_user_id));
create policy "chat_threads: support reads" on public.chat_threads for select to authenticated
  using (private.is_admin('support'));
-- Blocked messages are visible to their sender and support only.
create policy "chat_messages: participants read" on public.chat_messages for select to authenticated
  using (
    (status = 'sent' or sender_id = (select auth.uid()))
    and exists (select 1 from public.chat_threads t where t.id = thread_id
                and (select auth.uid()) in (t.customer_id, t.partner_user_id))
  );
create policy "chat_messages: support reads" on public.chat_messages for select to authenticated
  using (private.is_admin('support'));
grant select on public.chat_threads, public.chat_messages to authenticated;

-- Notifications ------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type text not null default 'system' check (type in ('order', 'appointment', 'verification', 'payment', 'chat', 'system')),
  title text not null,
  body text,
  link text,
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications (user_id, created_at desc);
alter table public.notifications enable row level security;
create policy "notifications: owner reads" on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "notifications: owner marks read" on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "notifications: owner deletes" on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;

-- Money --------------------------------------------------------------------------

create type public.ledger_status as enum ('holding', 'eligible', 'paid', 'reversed');
create type public.withdrawal_status as enum ('processing', 'completed', 'failed');

create table public.ledger_entries (
  id uuid primary key default gen_random_uuid(),
  subject_user_id uuid not null references public.profiles (id) on delete restrict,
  subject_type text not null check (subject_type in ('chef', 'fruit_and_blend', 'rider', 'dietitian')),
  subject_name text,
  source_type text not null check (source_type in ('order', 'appointment')),
  source_id uuid not null,
  gross_amount numeric(12,2) not null,
  platform_fee numeric(12,2) not null default 0,
  delivery_fee numeric(12,2) not null default 0,
  held_amount numeric(12,2) not null default 0,
  eligible_amount numeric(12,2) not null default 0,
  paid_amount numeric(12,2) not null default 0,
  refunded_amount numeric(12,2) not null default 0,
  reversed_amount numeric(12,2) not null default 0,
  status public.ledger_status not null default 'holding',
  payout_reference text,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (subject_user_id, source_type, source_id)
);
create index ledger_entries_subject_idx on public.ledger_entries (subject_user_id, status);
create trigger ledger_entries_updated_at before update on public.ledger_entries for each row execute function private.set_updated_at();

create table public.withdrawals (
  id uuid primary key default gen_random_uuid(),
  subject_user_id uuid not null references public.profiles (id) on delete restrict,
  subject_type text not null check (subject_type in ('chef', 'fruit_and_blend', 'rider', 'dietitian')),
  subject_name text,
  amount numeric(12,2) not null check (amount > 0),
  bank_name text,
  account_number text,
  account_name text,
  status public.withdrawal_status not null default 'processing',
  reference text unique,
  covered_entries jsonb not null default '[]'::jsonb,
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index withdrawals_subject_idx on public.withdrawals (subject_user_id, created_at desc);
create trigger withdrawals_updated_at before update on public.withdrawals for each row execute function private.set_updated_at();

create table public.payout_settings (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  pin_hash text,            -- never readable from the browser (see grants)
  bank_name text,
  account_number text,
  account_name text,
  account_verified boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger payout_settings_updated_at before update on public.payout_settings for each row execute function private.set_updated_at();

alter table public.ledger_entries enable row level security;
alter table public.withdrawals enable row level security;
alter table public.payout_settings enable row level security;
create policy "ledger: provider reads own" on public.ledger_entries for select to authenticated
  using (subject_user_id = (select auth.uid()));
create policy "ledger: finance reads" on public.ledger_entries for select to authenticated
  using (private.is_admin('finance'));
create policy "withdrawals: provider reads own" on public.withdrawals for select to authenticated
  using (subject_user_id = (select auth.uid()));
create policy "withdrawals: finance reads" on public.withdrawals for select to authenticated
  using (private.is_admin('finance'));
create policy "payout_settings: owner reads" on public.payout_settings for select to authenticated
  using (user_id = (select auth.uid()));
create policy "payout_settings: finance reads" on public.payout_settings for select to authenticated
  using (private.is_admin('finance'));
grant select on public.ledger_entries, public.withdrawals to authenticated;
grant select (user_id, bank_name, account_number, account_name, account_verified, updated_at)
  on public.payout_settings to authenticated;

-- Platform settings --------------------------------------------------------------

create table public.fee_configuration (
  id uuid primary key default gen_random_uuid(),
  service_type text not null unique check (service_type in ('food_order', 'consultation')),
  fee_type text not null check (fee_type in ('fixed', 'percentage')),
  fee_value numeric(12,2) not null check (fee_value >= 0),
  active boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Single-row tables: id is always true.
create table public.dispatch_config (
  id boolean primary key default true check (id),
  initial_radius_km numeric(5,2) not null default 3,
  max_radius_km numeric(5,2) not null default 10,
  auto_expand_radius boolean not null default true,
  acceptance_window_mins int not null default 5,
  max_attempts int not null default 5,
  stale_location_mins int not null default 30,
  road_distance_multiplier numeric(4,2) not null default 1.4,
  delivery_base_fee numeric(12,2) not null default 1000,
  included_km numeric(5,2) not null default 3,
  per_km_fee numeric(12,2) not null default 150,
  min_delivery_fee numeric(12,2) not null default 1000,
  max_delivery_distance_km numeric(5,2) not null default 25,
  updated_at timestamptz not null default now()
);

create table public.system_control (
  id boolean primary key default true check (id),
  pause_new_orders boolean not null default false,
  pause_payouts boolean not null default false,
  payments_disabled boolean not null default false,
  incident_note text,
  updated_at timestamptz not null default now()
);

create table public.discount_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code = upper(code)),
  description text,
  discount_type text not null check (discount_type in ('percentage', 'fixed')),
  value numeric(12,2) not null check (value > 0),
  min_order_value numeric(12,2),
  max_discount numeric(12,2),
  chef_profile_id uuid references public.chef_profiles (id) on delete cascade,
  vendor_profile_id uuid references public.vendor_profiles (id) on delete cascade,
  first_order_only boolean not null default false,
  expires_at timestamptz,
  usage_limit int,
  per_customer_limit int not null default 1,
  used_count int not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create trigger fee_configuration_updated_at before update on public.fee_configuration for each row execute function private.set_updated_at();
create trigger dispatch_config_updated_at before update on public.dispatch_config for each row execute function private.set_updated_at();
create trigger system_control_updated_at before update on public.system_control for each row execute function private.set_updated_at();

alter table public.fee_configuration enable row level security;
alter table public.dispatch_config enable row level security;
alter table public.system_control enable row level security;
alter table public.discount_codes enable row level security;

create policy "fees: everyone reads" on public.fee_configuration for select to anon, authenticated using (true);
create policy "fees: finance manages" on public.fee_configuration for all to authenticated
  using (private.is_admin('finance')) with check (private.is_admin('finance'));
create policy "dispatch_config: everyone reads" on public.dispatch_config for select to anon, authenticated using (true);
create policy "dispatch_config: ops manages" on public.dispatch_config for update to authenticated
  using (private.is_admin('operations')) with check (private.is_admin('operations'));
create policy "system_control: signed-in reads" on public.system_control for select to authenticated using (true);
create policy "system_control: ops manages" on public.system_control for update to authenticated
  using (private.is_admin('operations')) with check (private.is_admin('operations'));
-- Codes are checked by server code at checkout; customers never list them.
create policy "discount_codes: finance manages" on public.discount_codes for all to authenticated
  using (private.is_admin('finance')) with check (private.is_admin('finance'));

grant select on public.fee_configuration, public.dispatch_config to anon, authenticated;
grant insert, update, delete on public.fee_configuration to authenticated;
grant update on public.dispatch_config to authenticated;
grant select, update on public.system_control to authenticated;
grant select, insert, update, delete on public.discount_codes to authenticated;

insert into public.dispatch_config default values;
insert into public.system_control default values;

-- Audit log: insert-only, written by server code.
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles (id) on delete set null,
  actor_email text,
  action text not null,
  target_type text,
  target_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_idx on public.audit_log (created_at desc);
alter table public.audit_log enable row level security;
create policy "audit_log: admins read" on public.audit_log for select to authenticated
  using (private.is_admin('operations', 'verification', 'finance'));
grant select on public.audit_log to authenticated;

create or replace function private.audit_log_is_append_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  raise exception 'audit_log rows cannot be changed or deleted';
end;
$$;
create trigger audit_log_append_only before update or delete on public.audit_log
  for each row execute function private.audit_log_is_append_only();

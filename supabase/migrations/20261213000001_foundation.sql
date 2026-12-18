-- NutriChef foundation: roles, profiles and helper functions.
-- Rule of thumb for this schema: the browser (anon / authenticated) only gets the
-- privileges it needs. Status, money, verification and rating fields are written
-- by server code (service role) or admins, never by the person they describe.

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, anon;

-- Enums ----------------------------------------------------------------------

create type public.app_role as enum ('customer', 'chef', 'fruit_and_blend', 'rider', 'dietitian', 'admin');
create type public.admin_role as enum ('super_admin', 'operations', 'verification', 'finance', 'support');
create type public.verification_status as enum ('pending', 'verified', 'rejected', 'expired', 'suspended');

-- updated_at ---------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Profiles (one per auth user) ---------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  phone text check (phone is null or phone ~ '^\+234[0-9]{10}$'),
  avatar_path text,
  active_role public.app_role not null default 'customer',
  onboarding_step text,
  onboarding_completed_at timestamptz,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger profiles_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();

-- Roles: a person can hold several. Customer is always present.
create table public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.app_role not null,
  admin_role public.admin_role,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, role),
  check ((role = 'admin') = (admin_role is not null))
);

-- Helper functions (security definer so policies can call them without recursion)

create or replace function private.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid()) and role = p_role
  );
$$;

-- True for a super_admin, or an admin holding any of the given sub-roles.
create or replace function private.is_admin(variadic p_roles public.admin_role[] default '{}')
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.user_roles
    where user_id = (select auth.uid())
      and role = 'admin'
      and (admin_role = 'super_admin' or admin_role = any (p_roles))
  );
$$;

grant execute on function private.has_role(public.app_role) to authenticated;
grant execute on function private.is_admin(public.admin_role[]) to authenticated;

-- Keep active_role to a role the person actually holds.
create or replace function private.check_active_role()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.active_role <> 'customer' and not exists (
    select 1 from public.user_roles where user_id = new.id and role = new.active_role
  ) then
    raise exception 'active_role % is not granted to this user', new.active_role;
  end if;
  return new;
end;
$$;
create trigger profiles_check_active_role before insert or update of active_role on public.profiles
  for each row execute function private.check_active_role();

-- New sign-up: create the profile and the customer role.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'));
  insert into public.user_roles (user_id, role) values (new.id, 'customer');
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- RLS ------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create policy "profiles: read own" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "profiles: admins read" on public.profiles for select to authenticated
  using (private.is_admin('operations', 'verification', 'finance', 'support'));
create policy "profiles: update own" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "user_roles: read own" on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "user_roles: admins read" on public.user_roles for select to authenticated
  using (private.is_admin('operations', 'verification', 'finance', 'support'));
create policy "user_roles: super admin manages" on public.user_roles for all to authenticated
  using (private.is_admin()) with check (private.is_admin());

grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_path, active_role, onboarding_step, onboarding_completed_at)
  on public.profiles to authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;

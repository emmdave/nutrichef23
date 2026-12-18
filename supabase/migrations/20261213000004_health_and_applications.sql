-- Partner applications, dietitian credentials, appointments and private health data.
-- Health data (health_profiles, food_scans, meal_plans, patient_notes, assistant_messages)
-- is never readable by admins. Dietitian documents are readable by verification admins
-- only through short-lived signed links created by server code, which logs each view.

create type public.application_status as enum ('draft', 'submitted', 'under_review', 'more_information_required',
  'professional_verification_pending', 'health_verification_pending', 'approved', 'rejected', 'activated',
  'suspended', 'expired');
create type public.appointment_status as enum ('pending_payment', 'booked', 'confirmed', 'in_progress',
  'completed', 'cancelled', 'no_show', 'disputed', 'refunded');
create type public.consultation_type as enum ('chat', 'voice', 'video');

-- Applications ------------------------------------------------------------------

create table public.role_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  role public.app_role not null check (role in ('chef', 'fruit_and_blend', 'rider', 'dietitian')),
  reference text not null unique default ('APP-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8))),
  status public.application_status not null default 'draft',
  full_name text not null,
  phone text not null,
  email text,
  date_of_birth date,
  address text,
  state text,
  operating_location text,
  vehicle_type public.vehicle_type,
  -- Role-specific answers (experience, qualifications, licence numbers, fees, hours...).
  details jsonb not null default '{}'::jsonb,
  -- [{kind, label, path, uploaded_at, expires_at}] : paths in the private-documents bucket.
  documents jsonb not null default '[]'::jsonb,
  agreements jsonb not null default '[]'::jsonb,
  review_note text,
  history jsonb not null default '[]'::jsonb,
  submitted_at timestamptz,
  activated_at timestamptz,
  activated_by uuid references public.profiles (id),
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index role_applications_user_idx on public.role_applications (user_id);
create index role_applications_status_idx on public.role_applications (status);
create trigger role_applications_updated_at before update on public.role_applications for each row execute function private.set_updated_at();

alter table public.role_applications enable row level security;
create policy "applications: applicant reads own" on public.role_applications for select to authenticated
  using (user_id = (select auth.uid()));
create policy "applications: verification admins read" on public.role_applications for select to authenticated
  using (private.is_admin('verification'));
create policy "applications: applicant starts draft" on public.role_applications for insert to authenticated
  with check (user_id = (select auth.uid()) and status = 'draft');
-- Applicants edit only while it is theirs to edit, and can only move it to submitted.
create policy "applications: applicant edits draft" on public.role_applications for update to authenticated
  using (user_id = (select auth.uid()) and status in ('draft', 'more_information_required'))
  with check (user_id = (select auth.uid()) and status in ('draft', 'more_information_required', 'submitted'));
create policy "applications: applicant deletes draft" on public.role_applications for delete to authenticated
  using (user_id = (select auth.uid()) and status = 'draft');
create policy "applications: verification admins review" on public.role_applications for update to authenticated
  using (private.is_admin('verification')) with check (private.is_admin('verification'));

grant select, delete on public.role_applications to authenticated;
grant insert (role, full_name, phone, email, date_of_birth, address, state, operating_location, vehicle_type,
  details, documents, agreements) on public.role_applications to authenticated;
grant update (status, full_name, phone, email, date_of_birth, address, state, operating_location, vehicle_type,
  details, documents, agreements, submitted_at, review_note) on public.role_applications to authenticated;
-- review_note is in the grant for reviewing admins; the applicant policy above keeps applicants
-- to their own drafts, and a trigger stops applicants writing reviewer-only fields.
create or replace function private.guard_application_update()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin('verification') and (select auth.role()) = 'authenticated' then
    if new.review_note is distinct from old.review_note then
      raise exception 'review_note is set by reviewers only';
    end if;
    if new.status = 'submitted' then
      new.submitted_at := now();
    end if;
  end if;
  return new;
end;
$$;
create trigger role_applications_guard before update on public.role_applications
  for each row execute function private.guard_application_update();

-- Dietitian credentials: private document paths kept off the public listing.
create table public.dietitian_credentials (
  dietitian_profile_id uuid primary key references public.dietitian_profiles (id) on delete cascade,
  licence_number text,
  licensing_authority text,
  licence_expiry date,
  licence_document_path text,
  health_verification_status text not null default 'not_submitted'
    check (health_verification_status in ('not_submitted', 'submitted', 'verified', 'expired')),
  health_verified_at date,
  health_expires_at date,
  health_document_path text,
  updated_at timestamptz not null default now()
);
create trigger dietitian_credentials_updated_at before update on public.dietitian_credentials for each row execute function private.set_updated_at();
alter table public.dietitian_credentials enable row level security;
create policy "dietitian_credentials: owner reads" on public.dietitian_credentials for select to authenticated
  using (exists (select 1 from public.dietitian_profiles d where d.id = dietitian_profile_id and d.user_id = (select auth.uid())));
create policy "dietitian_credentials: verification admins read" on public.dietitian_credentials for select to authenticated
  using (private.is_admin('verification'));
grant select on public.dietitian_credentials to authenticated;

-- Appointments --------------------------------------------------------------------

create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  booking_reference text not null unique,
  patient_id uuid not null references public.profiles (id) on delete restrict,
  patient_name text,
  dietitian_profile_id uuid not null references public.dietitian_profiles (id) on delete restrict,
  dietitian_user_id uuid not null references public.profiles (id) on delete restrict,
  dietitian_name text,
  consultation_type public.consultation_type not null,
  scheduled_at timestamptz not null,
  duration_minutes int not null default 30 check (duration_minutes > 0),
  goal text,
  status public.appointment_status not null default 'pending_payment',
  consultation_fee numeric(12,2) not null check (consultation_fee >= 0),
  service_fee numeric(12,2) not null default 0 check (service_fee >= 0),
  total numeric(12,2) not null check (total >= 0),
  payment_status public.payment_status not null default 'unpaid',
  payment_reference text,
  payment_currency char(3) not null default 'NGN',
  refund_status public.refund_status not null default 'none',
  dispute_state public.dispute_state not null default 'none',
  reconciliation_note text,
  patient_note text,
  follow_up_note text,
  requested_time_note text,
  cancellation_reason text,
  completed_at timestamptz,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index appointments_patient_idx on public.appointments (patient_id, scheduled_at desc);
create index appointments_dietitian_idx on public.appointments (dietitian_user_id, scheduled_at);
create trigger appointments_updated_at before update on public.appointments for each row execute function private.set_updated_at();

alter table public.appointments enable row level security;
create policy "appointments: patient and dietitian read" on public.appointments for select to authenticated
  using ((select auth.uid()) in (patient_id, dietitian_user_id));
create policy "appointments: admins read" on public.appointments for select to authenticated
  using (private.is_admin('operations', 'finance', 'support'));
create policy "appointments: dietitian adds notes" on public.appointments for update to authenticated
  using (dietitian_user_id = (select auth.uid())) with check (dietitian_user_id = (select auth.uid()));
grant select on public.appointments to authenticated;
grant update (follow_up_note, requested_time_note) on public.appointments to authenticated;

-- Is the current user a dietitian who has (or had) a paid consultation with this patient?
create or replace function private.is_dietitian_of(p_patient uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.appointments a
    where a.patient_id = p_patient and a.dietitian_user_id = (select auth.uid())
      and a.payment_status = 'paid'
  );
$$;
grant execute on function private.is_dietitian_of(uuid) to authenticated;

-- Private health data -------------------------------------------------------------

create table public.health_profiles (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  goals text[] not null default '{}',
  avoided_foods text[] not null default '{}',
  age int check (age between 1 and 120),
  sex text check (sex in ('female', 'male', 'other', 'prefer_not_to_say')),
  height_cm numeric(5,1) check (height_cm > 0),
  weight_kg numeric(5,1) check (weight_kg > 0),
  activity_level text check (activity_level in ('sedentary', 'light', 'moderate', 'active', 'very_active')),
  onboarded_at timestamptz,
  updated_at timestamptz not null default now()
);
create trigger health_profiles_updated_at before update on public.health_profiles for each row execute function private.set_updated_at();

create table public.food_scans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  image_path text,
  status text not null default 'draft' check (status in ('draft', 'ready', 'low_confidence', 'manual', 'failed')),
  confidence text check (confidence in ('low', 'medium', 'high')),
  items jsonb not null default '[]'::jsonb,
  total_calories numeric, total_protein numeric, total_carbs numeric, total_fat numeric,
  note text,
  shared_with_dietitian_profile_id uuid references public.dietitian_profiles (id) on delete set null,
  shared_at timestamptz,
  created_at timestamptz not null default now()
);
create index food_scans_user_idx on public.food_scans (user_id, created_at desc);

create table public.meal_plans (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  assigned_by_dietitian_id uuid references public.profiles (id) on delete set null,
  dietitian_name text,
  source text not null default 'ai' check (source in ('ai', 'dietitian')),
  status text not null default 'shared' check (status in ('draft', 'shared')),
  title text not null,
  goals text[] not null default '{}',
  preferences text,
  allergies text[] not null default '{}',
  dislikes text[] not null default '{}',
  budget_per_day numeric(12,2),
  schedule_note text,
  start_date date,
  end_date date,
  dietary_instructions text,
  days jsonb not null default '[]'::jsonb,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((source = 'dietitian') = (assigned_by_dietitian_id is not null))
);
create index meal_plans_user_idx on public.meal_plans (user_id);
create trigger meal_plans_updated_at before update on public.meal_plans for each row execute function private.set_updated_at();

create table public.patient_notes (
  id uuid primary key default gen_random_uuid(),
  dietitian_user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  patient_id uuid not null references public.profiles (id) on delete cascade,
  appointment_id uuid references public.appointments (id) on delete set null,
  note text not null,                 -- private to the dietitian
  recommendations text,               -- shared with the patient
  follow_up text,                     -- shared with the patient
  goals text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index patient_notes_patient_idx on public.patient_notes (patient_id);
create trigger patient_notes_updated_at before update on public.patient_notes for each row execute function private.set_updated_at();

-- Nutri conversation history. Written by server code only.
create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  referred_to_dietitian boolean not null default false,
  created_at timestamptz not null default now()
);
create index assistant_messages_user_idx on public.assistant_messages (user_id, created_at desc);

alter table public.health_profiles enable row level security;
alter table public.food_scans enable row level security;
alter table public.meal_plans enable row level security;
alter table public.patient_notes enable row level security;
alter table public.assistant_messages enable row level security;

create policy "health_profiles: owner only" on public.health_profiles for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "food_scans: owner only" on public.food_scans for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "food_scans: shared dietitian reads" on public.food_scans for select to authenticated
  using (exists (select 1 from public.dietitian_profiles d
                 where d.id = shared_with_dietitian_profile_id and d.user_id = (select auth.uid())));

create policy "meal_plans: owner reads" on public.meal_plans for select to authenticated
  using (user_id = (select auth.uid()));
create policy "meal_plans: assigning dietitian reads" on public.meal_plans for select to authenticated
  using (assigned_by_dietitian_id = (select auth.uid()));
create policy "meal_plans: owner manages own AI plans" on public.meal_plans for insert to authenticated
  with check (user_id = (select auth.uid()) and source = 'ai');
create policy "meal_plans: owner updates own AI plans" on public.meal_plans for update to authenticated
  using (user_id = (select auth.uid()) and source = 'ai') with check (user_id = (select auth.uid()) and source = 'ai');
create policy "meal_plans: owner deletes" on public.meal_plans for delete to authenticated
  using (user_id = (select auth.uid()));
create policy "meal_plans: dietitian assigns to own patient" on public.meal_plans for insert to authenticated
  with check (source = 'dietitian' and assigned_by_dietitian_id = (select auth.uid()) and private.is_dietitian_of(user_id));
create policy "meal_plans: dietitian edits plans they assigned" on public.meal_plans for update to authenticated
  using (assigned_by_dietitian_id = (select auth.uid()))
  with check (assigned_by_dietitian_id = (select auth.uid()) and source = 'dietitian');

create policy "patient_notes: author only" on public.patient_notes for select to authenticated
  using (dietitian_user_id = (select auth.uid()));
create policy "patient_notes: dietitian writes for own patient" on public.patient_notes for insert to authenticated
  with check (dietitian_user_id = (select auth.uid()) and private.is_dietitian_of(patient_id));
create policy "patient_notes: author edits" on public.patient_notes for update to authenticated
  using (dietitian_user_id = (select auth.uid())) with check (dietitian_user_id = (select auth.uid()));
create policy "patient_notes: author deletes" on public.patient_notes for delete to authenticated
  using (dietitian_user_id = (select auth.uid()));

create policy "assistant_messages: owner reads" on public.assistant_messages for select to authenticated
  using (user_id = (select auth.uid()));

-- Patients see only the shared parts of notes written about them.
create or replace function public.my_dietitian_recommendations()
returns table (id uuid, dietitian_name text, appointment_id uuid, recommendations text, follow_up text,
               goals text[], created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select n.id, p.full_name, n.appointment_id, n.recommendations, n.follow_up, n.goals, n.created_at
  from public.patient_notes n
  join public.profiles p on p.id = n.dietitian_user_id
  where n.patient_id = (select auth.uid())
    and (n.recommendations is not null or n.follow_up is not null)
  order by n.created_at desc;
$$;
revoke execute on function public.my_dietitian_recommendations() from public, anon;
grant execute on function public.my_dietitian_recommendations() to authenticated;

grant select, insert, update, delete on public.health_profiles, public.food_scans to authenticated;
grant select, insert, update, delete on public.meal_plans to authenticated;
grant select, insert, update, delete on public.patient_notes to authenticated;
grant select on public.assistant_messages to authenticated;

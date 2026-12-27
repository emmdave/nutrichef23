-- Marketplace: chefs, Fruit & Blend vendors, dietitians (public listings), menu items,
-- addresses and carts. Listings are created by server code when an application is
-- approved. Owners edit their listing text; verification and ratings are admin/server only.

create table public.chef_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  full_name text not null,
  kitchen_name text,
  bio text,
  cuisine text,
  city text not null,
  service_areas text[] not null default '{}',
  specialties text[] not null default '{}',
  years_experience int check (years_experience >= 0),
  image_url text,
  cover_url text,
  kitchen_gallery text[] not null default '{}',
  pickup_address text,
  pickup_lat double precision,
  pickup_lng double precision,
  prep_time_mins int check (prep_time_mins > 0),
  is_online boolean not null default false,
  verification_status public.verification_status not null default 'pending',
  rating numeric(3,2) check (rating between 0 and 5),
  review_count int not null default 0,
  awarded_rating numeric(3,2) check (awarded_rating between 0 and 5),
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.vendor_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  business_name text not null,
  owner_name text,
  phone text,
  email text,
  business_address text,
  city text not null,
  description text,
  business_types text[] not null default '{}',
  opening_time time,
  closing_time time,
  delivery_available boolean not null default true,
  pickup_available boolean not null default true,
  logo_url text,
  cover_url text,
  store_photos text[] not null default '{}',
  pickup_lat double precision,
  pickup_lng double precision,
  prep_time_mins int check (prep_time_mins > 0),
  is_online boolean not null default false,
  verification_status public.verification_status not null default 'pending',
  rating numeric(3,2) check (rating between 0 and 5),
  review_count int not null default 0,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.dietitian_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  full_name text not null,
  photo_url text,
  specialty text,
  credentials text,
  bio text,
  experience_years int check (experience_years >= 0),
  specializations text[] not null default '{}',
  languages text[] not null default '{}',
  goals text[] not null default '{}',
  service_types text[] not null default '{}'
    check (service_types <@ array['chat', 'voice', 'video']),
  fee_initial numeric(12,2) check (fee_initial >= 0),
  fee_followup numeric(12,2) check (fee_followup >= 0),
  fee_chat numeric(12,2) check (fee_chat >= 0),
  fee_voice numeric(12,2) check (fee_voice >= 0),
  fee_video numeric(12,2) check (fee_video >= 0),
  consultation_duration int not null default 30 check (consultation_duration > 0),
  available_days text[] not null default '{}',
  working_hours_start time,
  working_hours_end time,
  booking_notice_hours int not null default 2 check (booking_notice_hours >= 0),
  city text not null,
  service_areas text[] not null default '{}',
  accepting_bookings boolean not null default true,
  is_online boolean not null default false,
  verification_status public.verification_status not null default 'pending',
  licence_expiry date,
  health_verification_expiry date,
  rating numeric(3,2) check (rating between 0 and 5),
  review_count int not null default 0,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.menu_items (
  id uuid primary key default gen_random_uuid(),
  chef_profile_id uuid references public.chef_profiles (id) on delete cascade,
  vendor_profile_id uuid references public.vendor_profiles (id) on delete cascade,
  name text not null,
  description text,
  price numeric(12,2) not null check (price >= 0),
  category text,
  size text,
  size_options jsonb not null default '[]'::jsonb,
  image_url text,
  additional_images text[] not null default '{}',
  ingredients text[] not null default '{}',
  dietary_info text,
  portion_info text,
  prep_minutes int check (prep_minutes > 0),
  calories numeric, protein numeric, carbs numeric, fat numeric, sugar numeric, fiber numeric,
  stock_quantity int check (stock_quantity >= 0),
  is_available boolean not null default true,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(chef_profile_id, vendor_profile_id) = 1)
);
create index menu_items_chef_idx on public.menu_items (chef_profile_id);
create index menu_items_vendor_idx on public.menu_items (vendor_profile_id);

create table public.addresses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  label text,
  recipient_name text,
  recipient_phone text,
  full_address text not null,
  city text,
  state text,
  landmark text,
  delivery_instructions text,
  is_default boolean not null default false,
  lat double precision,
  lng double precision,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index addresses_user_idx on public.addresses (user_id);

-- One cart per customer; prices are re-checked by the server at checkout.
create table public.carts (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  items jsonb not null default '[]'::jsonb check (jsonb_typeof(items) = 'array'),
  updated_at timestamptz not null default now()
);

create trigger chef_profiles_updated_at before update on public.chef_profiles for each row execute function private.set_updated_at();
create trigger vendor_profiles_updated_at before update on public.vendor_profiles for each row execute function private.set_updated_at();
create trigger dietitian_profiles_updated_at before update on public.dietitian_profiles for each row execute function private.set_updated_at();
create trigger menu_items_updated_at before update on public.menu_items for each row execute function private.set_updated_at();
create trigger addresses_updated_at before update on public.addresses for each row execute function private.set_updated_at();
create trigger carts_updated_at before update on public.carts for each row execute function private.set_updated_at();

-- Ownership helpers ----------------------------------------------------------

create or replace function private.owns_chef_profile(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.chef_profiles where id = p_id and user_id = (select auth.uid()));
$$;
create or replace function private.owns_vendor_profile(p_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.vendor_profiles where id = p_id and user_id = (select auth.uid()));
$$;
create or replace function private.listing_is_live(p_chef uuid, p_vendor uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select verification_status = 'verified' from public.chef_profiles where id = p_chef),
    (select verification_status = 'verified' from public.vendor_profiles where id = p_vendor),
    false);
$$;
grant execute on function private.owns_chef_profile(uuid), private.owns_vendor_profile(uuid),
  private.listing_is_live(uuid, uuid) to authenticated, anon;

-- RLS ------------------------------------------------------------------------

alter table public.chef_profiles enable row level security;
alter table public.vendor_profiles enable row level security;
alter table public.dietitian_profiles enable row level security;
alter table public.menu_items enable row level security;
alter table public.addresses enable row level security;
alter table public.carts enable row level security;

-- Public listings: anyone sees verified ones; owners and admins see their own / all.
create policy "chef_profiles: public reads verified" on public.chef_profiles for select to anon, authenticated
  using (verification_status = 'verified');
create policy "chef_profiles: owner reads" on public.chef_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "chef_profiles: admins read" on public.chef_profiles for select to authenticated
  using (private.is_admin('operations', 'verification', 'support'));
create policy "chef_profiles: owner edits" on public.chef_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "chef_profiles: verification admins manage" on public.chef_profiles for update to authenticated
  using (private.is_admin('verification')) with check (private.is_admin('verification'));

create policy "vendor_profiles: public reads verified" on public.vendor_profiles for select to anon, authenticated
  using (verification_status = 'verified');
create policy "vendor_profiles: owner reads" on public.vendor_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "vendor_profiles: admins read" on public.vendor_profiles for select to authenticated
  using (private.is_admin('operations', 'verification', 'support'));
create policy "vendor_profiles: owner edits" on public.vendor_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "vendor_profiles: verification admins manage" on public.vendor_profiles for update to authenticated
  using (private.is_admin('verification')) with check (private.is_admin('verification'));

create policy "dietitian_profiles: public reads verified" on public.dietitian_profiles for select to anon, authenticated
  using (verification_status = 'verified');
create policy "dietitian_profiles: owner reads" on public.dietitian_profiles for select to authenticated
  using (user_id = (select auth.uid()));
create policy "dietitian_profiles: admins read" on public.dietitian_profiles for select to authenticated
  using (private.is_admin('operations', 'verification', 'support'));
create policy "dietitian_profiles: owner edits" on public.dietitian_profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "dietitian_profiles: verification admins manage" on public.dietitian_profiles for update to authenticated
  using (private.is_admin('verification')) with check (private.is_admin('verification'));

create policy "menu_items: public reads live listings" on public.menu_items for select to anon, authenticated
  using (private.listing_is_live(chef_profile_id, vendor_profile_id));
create policy "menu_items: owner reads" on public.menu_items for select to authenticated
  using (private.owns_chef_profile(chef_profile_id) or private.owns_vendor_profile(vendor_profile_id));
create policy "menu_items: admins read" on public.menu_items for select to authenticated
  using (private.is_admin('operations', 'verification', 'support'));
create policy "menu_items: owner inserts" on public.menu_items for insert to authenticated
  with check (private.owns_chef_profile(chef_profile_id) or private.owns_vendor_profile(vendor_profile_id));
create policy "menu_items: owner updates" on public.menu_items for update to authenticated
  using (private.owns_chef_profile(chef_profile_id) or private.owns_vendor_profile(vendor_profile_id))
  with check (private.owns_chef_profile(chef_profile_id) or private.owns_vendor_profile(vendor_profile_id));
create policy "menu_items: owner deletes" on public.menu_items for delete to authenticated
  using (private.owns_chef_profile(chef_profile_id) or private.owns_vendor_profile(vendor_profile_id));
create policy "menu_items: admins remove" on public.menu_items for delete to authenticated
  using (private.is_admin('operations'));

create policy "addresses: owner only" on public.addresses for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "carts: owner only" on public.carts for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Column privileges: owners can only change listing text, never status or ratings.
grant select on public.chef_profiles, public.vendor_profiles, public.dietitian_profiles, public.menu_items to anon, authenticated;

grant update (full_name, kitchen_name, bio, cuisine, city, service_areas, specialties, years_experience,
  image_url, cover_url, kitchen_gallery, pickup_address, pickup_lat, pickup_lng, prep_time_mins, is_online)
  on public.chef_profiles to authenticated;
grant update (business_name, owner_name, phone, email, business_address, city, description, business_types,
  opening_time, closing_time, delivery_available, pickup_available, logo_url, cover_url, store_photos,
  pickup_lat, pickup_lng, prep_time_mins, is_online)
  on public.vendor_profiles to authenticated;
grant update (full_name, photo_url, specialty, bio, specializations, languages, goals, service_types,
  fee_initial, fee_followup, fee_chat, fee_voice, fee_video, consultation_duration, available_days,
  working_hours_start, working_hours_end, booking_notice_hours, city, service_areas, accepting_bookings, is_online)
  on public.dietitian_profiles to authenticated;

grant insert, update, delete on public.menu_items to authenticated;
grant select, insert, update, delete on public.addresses, public.carts to authenticated;

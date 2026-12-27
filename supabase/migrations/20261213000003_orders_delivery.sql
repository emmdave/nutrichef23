-- Orders, order items, delivery codes, dispatch and riders.
-- Orders and their money/status fields are written only by server code (checkout,
-- Monnify, dispatch). Parties to an order can read it; nobody edits it from the browser.

create type public.vendor_type as enum ('chef', 'fruit_and_blend');
create type public.order_status as enum ('pending_payment', 'paid', 'awaiting_chef', 'accepted', 'preparing',
  'ready_for_pickup', 'rider_assigned', 'picked_up', 'arriving', 'delivered', 'cancelled', 'disputed', 'refunded');
create type public.payment_status as enum ('unpaid', 'paid', 'refunded');
create type public.refund_status as enum ('none', 'pending', 'partial', 'full');
create type public.dispute_state as enum ('none', 'open', 'under_review', 'resolved');
create type public.delivery_status as enum ('finding_rider', 'rider_assigned', 'picked_up', 'on_the_way',
  'delivered', 'cancelled', 'no_rider_available');
create type public.vehicle_type as enum ('bike', 'bicycle', 'car');
create type public.rider_availability as enum ('available', 'busy', 'offline');

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  checkout_reference text not null,
  customer_id uuid not null references public.profiles (id) on delete restrict,
  vendor_type public.vendor_type not null default 'chef',
  chef_profile_id uuid references public.chef_profiles (id) on delete restrict,
  vendor_profile_id uuid references public.vendor_profiles (id) on delete restrict,
  provider_user_id uuid not null references public.profiles (id) on delete restrict,
  provider_name text,
  order_type text not null default 'delivery' check (order_type in ('delivery', 'pickup')),
  pickup_address text,
  rider_id uuid references public.profiles (id) on delete set null,
  rider_name text,
  status public.order_status not null default 'pending_payment',
  subtotal numeric(12,2) not null check (subtotal >= 0),
  service_fee numeric(12,2) not null default 0 check (service_fee >= 0),
  delivery_fee numeric(12,2) not null default 0 check (delivery_fee >= 0),
  discount_code text,
  discount_amount numeric(12,2) not null default 0 check (discount_amount >= 0),
  total numeric(12,2) not null check (total >= 0),
  distance_km numeric(6,2),
  delivery_address text,
  delivery_lat double precision,
  delivery_lng double precision,
  recipient_name text,
  recipient_phone text,
  landmark text,
  delivery_instructions text,
  scheduled_for timestamptz,
  city text,
  state text,
  payment_method text not null default 'card' check (payment_method in ('card', 'bank_transfer')),
  payment_status public.payment_status not null default 'unpaid',
  payment_reference text,
  payment_currency char(3) not null default 'NGN',
  refund_status public.refund_status not null default 'none',
  dispute_state public.dispute_state not null default 'none',
  reconciliation_note text,
  customer_note text,
  legacy_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(chef_profile_id, vendor_profile_id) = 1),
  check ((vendor_type = 'chef') = (chef_profile_id is not null))
);
create index orders_customer_idx on public.orders (customer_id, created_at desc);
create index orders_provider_idx on public.orders (provider_user_id, created_at desc);
create index orders_rider_idx on public.orders (rider_id);
create index orders_checkout_idx on public.orders (checkout_reference);
create trigger orders_updated_at before update on public.orders for each row execute function private.set_updated_at();

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  menu_item_id uuid references public.menu_items (id) on delete set null,
  name text not null,
  size text,
  customizations text,
  instructions text,
  unit_price numeric(12,2) not null check (unit_price >= 0),
  quantity int not null check (quantity > 0)
);
create index order_items_order_idx on public.order_items (order_id);

-- The 4-digit delivery code lives apart from the order so riders and vendors
-- (who can read the order) can never read it. Only the customer sees it.
create table public.order_delivery_codes (
  order_id uuid primary key references public.orders (id) on delete cascade,
  code char(4) not null check (code ~ '^[0-9]{4}$'),
  attempts int not null default 0 check (attempts >= 0),
  issued_at timestamptz not null default now()
);

create table public.delivery_requests (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  order_number text not null,
  vendor_type public.vendor_type not null default 'chef',
  provider_user_id uuid not null references public.profiles (id),
  provider_name text not null,
  customer_id uuid not null references public.profiles (id),
  pickup_address text,
  pickup_lat double precision,
  pickup_lng double precision,
  delivery_address text,
  delivery_lat double precision,
  delivery_lng double precision,
  city text,
  distance_km numeric(6,2),
  delivery_fee numeric(12,2) check (delivery_fee >= 0),
  status public.delivery_status not null default 'finding_rider',
  attempt_number int not null default 1,
  search_radius_km numeric(5,2),
  offered_rider_id uuid references public.profiles (id) on delete set null,
  assigned_rider_id uuid references public.profiles (id) on delete set null,
  assigned_rider_name text,
  rider_phone text,
  rider_vehicle public.vehicle_type,
  rider_lat double precision,
  rider_lng double precision,
  rider_location_at timestamptz,
  rejected_rider_ids uuid[] not null default '{}',
  offer_expires_at timestamptz,
  no_rider_notified_at timestamptz,
  dispatched_at timestamptz,
  accepted_at timestamptz,
  picked_up_at timestamptz,
  on_the_way_at timestamptz,
  delivered_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index delivery_requests_status_idx on public.delivery_requests (status);
create index delivery_requests_offered_idx on public.delivery_requests (offered_rider_id);
create index delivery_requests_assigned_idx on public.delivery_requests (assigned_rider_id);
create trigger delivery_requests_updated_at before update on public.delivery_requests for each row execute function private.set_updated_at();

create table public.rider_status (
  user_id uuid primary key default auth.uid() references public.profiles (id) on delete cascade,
  availability public.rider_availability not null default 'offline',
  vehicle_type public.vehicle_type not null default 'bike',
  lat double precision,
  lng double precision,
  location_updated_at timestamptz,
  active_delivery_id uuid references public.delivery_requests (id) on delete set null,
  updated_at timestamptz not null default now()
);
create trigger rider_status_updated_at before update on public.rider_status for each row execute function private.set_updated_at();

create table public.chef_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references public.orders (id) on delete cascade,
  customer_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  chef_profile_id uuid not null references public.chef_profiles (id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);
create index chef_reviews_chef_idx on public.chef_reviews (chef_profile_id);

-- Access helper: is the current user a party to this order?
create or replace function private.can_see_order(p_order uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.orders o
    where o.id = p_order
      and ((select auth.uid()) in (o.customer_id, o.provider_user_id, o.rider_id)
           or private.is_admin('operations', 'finance', 'support'))
  );
$$;
grant execute on function private.can_see_order(uuid) to authenticated;

alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.order_delivery_codes enable row level security;
alter table public.delivery_requests enable row level security;
alter table public.rider_status enable row level security;
alter table public.chef_reviews enable row level security;

create policy "orders: parties read" on public.orders for select to authenticated
  using ((select auth.uid()) in (customer_id, provider_user_id, rider_id));
create policy "orders: admins read" on public.orders for select to authenticated
  using (private.is_admin('operations', 'finance', 'support'));

create policy "order_items: parties read" on public.order_items for select to authenticated
  using (private.can_see_order(order_id));

create policy "delivery_codes: customer reads" on public.order_delivery_codes for select to authenticated
  using (exists (select 1 from public.orders o where o.id = order_id and o.customer_id = (select auth.uid())));

create policy "delivery_requests: parties read" on public.delivery_requests for select to authenticated
  using ((select auth.uid()) in (provider_user_id, customer_id, assigned_rider_id, offered_rider_id));
create policy "delivery_requests: ops admins read" on public.delivery_requests for select to authenticated
  using (private.is_admin('operations', 'support'));

create policy "rider_status: rider reads own" on public.rider_status for select to authenticated
  using (user_id = (select auth.uid()));
create policy "rider_status: ops admins read" on public.rider_status for select to authenticated
  using (private.is_admin('operations'));
create policy "rider_status: rider creates own" on public.rider_status for insert to authenticated
  with check (user_id = (select auth.uid()) and private.has_role('rider'));
create policy "rider_status: rider updates own" on public.rider_status for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "chef_reviews: public reads" on public.chef_reviews for select to anon, authenticated using (true);
create policy "chef_reviews: customer reviews own delivered order" on public.chef_reviews for insert to authenticated
  with check (
    customer_id = (select auth.uid())
    and exists (select 1 from public.orders o
                where o.id = order_id and o.customer_id = (select auth.uid())
                  and o.status = 'delivered' and o.chef_profile_id = chef_reviews.chef_profile_id)
  );
create policy "chef_reviews: customer edits own" on public.chef_reviews for update to authenticated
  using (customer_id = (select auth.uid())) with check (customer_id = (select auth.uid()));
create policy "chef_reviews: author or admin deletes" on public.chef_reviews for delete to authenticated
  using (customer_id = (select auth.uid()) or private.is_admin('support'));

grant select on public.orders, public.order_items, public.order_delivery_codes, public.delivery_requests to authenticated;
grant select, insert on public.rider_status to authenticated;
grant update (availability, vehicle_type, lat, lng, location_updated_at) on public.rider_status to authenticated;
grant select on public.chef_reviews to anon, authenticated;
grant insert (order_id, chef_profile_id, rating, comment) on public.chef_reviews to authenticated;
grant update (rating, comment) on public.chef_reviews to authenticated;
grant delete on public.chef_reviews to authenticated;

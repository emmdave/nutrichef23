-- Onboarding (task 8): the customer's delivery area, health goals kept to the known list,
-- and one open partner application per role.
--
-- Health data stays where it was: public.health_profiles is readable and writable by its owner
-- only. No admin and no dietitian can read it (dietitian access, if wanted, is a later decision).

-- 1. Delivery area picked during onboarding ("Where should we deliver?"). This is not a delivery
--    address: checkout still asks for the full street address and a phone number. It is the area
--    used to show nearby kitchens and to pre-fill the first address.
alter table public.profiles
  add column delivery_area text check (delivery_area is null or char_length(delivery_area) between 2 and 80),
  add column delivery_lat double precision check (delivery_lat is null or delivery_lat between -90 and 90),
  add column delivery_lng double precision check (delivery_lng is null or delivery_lng between -180 and 180),
  add constraint profiles_delivery_point_pair check ((delivery_lat is null) = (delivery_lng is null));

grant update (delivery_area, delivery_lat, delivery_lng) on public.profiles to authenticated;

-- 2. Health goals: only the goals the app offers, and short lists.
alter table public.health_profiles
  add constraint health_profiles_known_goals check (goals <@ array[
    'eat_healthier', 'lose_weight', 'manage_blood_sugar', 'build_muscle', 'save_time',
    'gain_weight', 'heart_health']::text[]),
  add constraint health_profiles_avoided_foods_size check (
    cardinality(avoided_foods) <= 20 and char_length(array_to_string(avoided_foods, ',')) <= 600);

-- 3. One open application per person per role. A rejected or expired one can be followed by a new one.
create unique index role_applications_one_open_per_role on public.role_applications (user_id, role)
  where status not in ('rejected', 'expired');

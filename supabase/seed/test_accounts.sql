-- Test sign-ins for the DEV database only, one per role, for trying a preview deployment.
-- Never run this on production. Remove everything with supabase/seed/remove_test_accounts.sql.
--
-- Run it with the password set first (the password is never committed):
--   select set_config('nutrichef.test_password', '<password>', false);
--   \i supabase/seed/test_accounts.sql
-- The preview's sign-in screen shows a "Test accounts" box when TEST_SIGN_IN=true
-- (src/lib/auth/test-accounts.ts). Emails end @test.nutrichef.invalid and can't receive mail.
--
-- Each professional gets its own verified listing, so orders can be followed from both sides:
--   chef      -> "Test Kitchen (Demo)" with 3 dishes
--   vendor    -> "Test Fruit & Blend (Demo)" with 8 ingredients, 2 blends, build-your-own on
--   dietitian -> "Test Dietitian (Demo)", chat consultations
--   rider     -> rider role (status row is made when they first go online)
--   admin     -> super admin
-- Safe to run twice: it also resets the password.

begin;

do $$ begin
  if coalesce(current_setting('nutrichef.test_password', true), '') = '' then
    raise exception 'Set nutrichef.test_password first';
  end if;
end $$;

create temp table test_accounts (
  key text primary key, email text not null, full_name text not null, role public.app_role not null,
  admin_role public.admin_role, id uuid not null default gen_random_uuid()
) on commit drop;

insert into test_accounts (key, email, full_name, role, admin_role) values
  ('customer',  'customer@test.nutrichef.invalid',  'Test Customer',            'customer',        null),
  ('chef',      'chef@test.nutrichef.invalid',      'Test Chef (Demo)',         'chef',            null),
  ('vendor',    'vendor@test.nutrichef.invalid',    'Test Vendor (Demo)',       'fruit_and_blend', null),
  ('rider',     'rider@test.nutrichef.invalid',     'Test Rider',               'rider',           null),
  ('dietitian', 'dietitian@test.nutrichef.invalid', 'Test Dietitian (Demo)',    'dietitian',       null),
  ('admin',     'admin@test.nutrichef.invalid',     'Test Admin',               'admin',           'super_admin');

update test_accounts t set id = u.id from auth.users u where u.email = t.email;

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', t.id, 'authenticated', 'authenticated', t.email,
  extensions.crypt(current_setting('nutrichef.test_password'), extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"],"test_account":true}'::jsonb,
  jsonb_build_object('full_name', t.full_name), '', '', '', '', now(), now()
from test_accounts t
where not exists (select 1 from auth.users u where u.email = t.email);

update auth.users u
   set encrypted_password = extensions.crypt(current_setting('nutrichef.test_password'), extensions.gen_salt('bf')),
       email_confirmed_at = coalesce(u.email_confirmed_at, now()), updated_at = now()
  from test_accounts t where u.id = t.id;

-- Password sign-in needs an email identity row.
insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
select gen_random_uuid(), t.id, t.id::text, 'email',
  jsonb_build_object('sub', t.id::text, 'email', t.email, 'email_verified', true), now(), now(), now()
from test_accounts t
where not exists (select 1 from auth.identities i where i.user_id = t.id and i.provider = 'email');

insert into public.user_roles (user_id, role, admin_role)
select id, role, admin_role from test_accounts
on conflict (user_id, role) do update set admin_role = excluded.admin_role;

-- Skip onboarding; customers deliver to Lekki.
update public.profiles p
   set full_name = t.full_name, active_role = t.role, onboarding_completed_at = coalesce(p.onboarding_completed_at, now()),
       delivery_area = 'Lekki Phase 1', delivery_lat = 6.4474, delivery_lng = 3.4723
  from test_accounts t where p.id = t.id;

-- Kitchen ------------------------------------------------------------------------------------
insert into public.chef_profiles (
  user_id, full_name, bio, cuisine, city, service_areas, specialties, pickup_address, pickup_lat, pickup_lng,
  prep_time_mins, is_online, verification_status, rating, review_count, opening_days, opens_at, closes_at, legacy_id)
select t.id, 'Test Kitchen (Demo)', 'Test kitchen for trying the preview. Not a real business.', 'Nigerian', 'Lagos',
  array['Lagos'], array['Jollof', 'Soups'], 'Admiralty Way, Lekki Phase 1', 6.4489, 3.4701, 20, true, 'verified', 5.0, 1,
  array['mon','tue','wed','thu','fri','sat','sun'], '00:00', '23:59', 'test:kitchen'
from test_accounts t where t.key = 'chef'
on conflict do nothing;

insert into public.menu_items (chef_profile_id, name, description, price, category, prep_minutes, is_available, legacy_id)
select c.id, v.name, v.description, v.price, v.category, v.prep, true, v.legacy
from (values
  ('test:dish:jollof', 'Test Jollof & Chicken', 'Smoky jollof rice with grilled chicken. Test dish.', 3500, 'Mains', 20),
  ('test:dish:egusi', 'Test Egusi & Pounded Yam', 'Melon seed soup with pounded yam. Test dish.', 4000, 'Soups', 25),
  ('test:dish:plantain', 'Test Fried Plantain', 'Sweet fried plantain. Test dish.', 1200, 'Sides', 10)
) as v(legacy, name, description, price, category, prep)
cross join public.chef_profiles c where c.legacy_id = 'test:kitchen'
on conflict do nothing;

-- Fruit & Blend shop -------------------------------------------------------------------------
insert into public.vendor_profiles (
  user_id, business_name, owner_name, city, business_address, description, business_types, opening_time, closing_time,
  delivery_available, pickup_available, pickup_lat, pickup_lng, prep_time_mins, is_online, verification_status,
  rating, review_count, custom_blend_price, legacy_id)
select t.id, 'Test Fruit & Blend (Demo)', 'Test Vendor', 'Lagos', 'Admiralty Way, Lekki Phase 1',
  'Test smoothie shop for trying the preview. Not a real business.', array['Smoothies', 'Fruit bowls'], '00:00', '23:59',
  true, true, 6.4462, 3.4740, 10, true, 'verified', 5.0, 1, 2000, 'test:shop'
from test_accounts t where t.key = 'vendor'
on conflict do nothing;

insert into public.vendor_ingredients (vendor_profile_id, name, unit, stock, kind, in_build_your_own, extra_price, calories)
select s.id, v.name, v.unit, v.stock, v.kind, true, v.extra, v.cal
from (values
  ('Milk', 'cups', 30, 'base', 0, 100), ('Yoghurt', 'cups', 30, 'base', 200, 120),
  ('Mango', 'pieces', 20, 'fruit', 0, 60), ('Banana', 'pieces', 30, 'fruit', 0, 90),
  ('Pineapple', 'pieces', 10, 'fruit', 0, 50), ('Watermelon', 'slices', 20, 'fruit', 0, 30),
  ('Oats', 'cups', 20, 'boost', 300, 150), ('Chia seeds', 'spoons', 40, 'boost', 300, 60)
) as v(name, unit, stock, kind, extra, cal)
cross join public.vendor_profiles s
where s.legacy_id = 'test:shop'
  and not exists (select 1 from public.vendor_ingredients i where i.vendor_profile_id = s.id and i.name = v.name);

insert into public.menu_items (vendor_profile_id, name, description, price, category, is_available, legacy_id)
select s.id, v.name, v.description, v.price, 'Smoothies', true, v.legacy
from (values
  ('test:blend:tropical', 'Test Tropical Blend', 'Mango, pineapple and milk. Test blend.', 2500),
  ('test:blend:banana', 'Test Banana Oat Smoothie', 'Banana, oats and yoghurt. Test blend.', 2800)
) as v(legacy, name, description, price)
cross join public.vendor_profiles s where s.legacy_id = 'test:shop'
on conflict do nothing;

insert into public.menu_item_ingredients (menu_item_id, ingredient_id, amount)
select m.id, i.id, 1
from public.menu_items m
join public.vendor_ingredients i on i.vendor_profile_id = m.vendor_profile_id
where (m.legacy_id = 'test:blend:tropical' and i.name in ('Mango', 'Pineapple', 'Milk'))
   or (m.legacy_id = 'test:blend:banana' and i.name in ('Banana', 'Oats', 'Yoghurt'))
on conflict do nothing;

-- Dietitian ----------------------------------------------------------------------------------
insert into public.dietitian_profiles (
  user_id, full_name, specialty, credentials, bio, experience_years, specializations, languages, goals, service_types,
  fee_initial, fee_followup, fee_chat, consultation_duration, available_days, working_hours_start, working_hours_end,
  booking_notice_hours, city, service_areas, accepting_bookings, is_online, verification_status, licence_expiry,
  rating, review_count, legacy_id)
select t.id, 'Test Dietitian (Demo)', 'Weight management', 'Test profile, not a real dietitian',
  'Test dietitian for trying the preview.', 5, array['Weight management'], array['English'],
  array['Weight management', 'Healthy lifestyle'], array['chat'], 5000, 5000, 5000, 30,
  array['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], '07:00', '22:00', 0, 'Lagos', array['Lagos'], true, true, 'verified',
  date '2027-12-31', 5.0, 1, 'test:dietitian'
from test_accounts t where t.key = 'dietitian'
on conflict do nothing;

commit;

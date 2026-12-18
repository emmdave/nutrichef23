-- Demo listings for the DEV database only. Never run this on production.
--
-- Copied from the old Base44 app on 18 Dec 2026 (kobi chose "Demo listings, dev only"):
-- the 5 sample kitchens with their 14 dishes and the 3 sample dietitians. They were seeded
-- samples there too, not real businesses, so here they are marked as demo:
--   * names end in "(Demo)"; dietitian credentials say "Demo profile, not a real dietitian"
--   * legacy_id = 'demo:<Base44 id>' on every listing and dish
--   * each listing belongs to its own demo account (a listing needs one owner account), with an
--     email at demo.nutrichef.invalid, no password and an undeliverable address, so nobody can
--     sign in as them
--   * all moved to Lagos (launch city) with Lagos pickup points; Base44 had some in Abuja and
--     Port Harcourt
--   * no photos (the Base44 ones were stock photos); the app shows its placeholders
-- Ratings and review counts are the made-up Base44 numbers, kept so lists sort and show stars.
--
-- Safe to run twice: rows that already exist are skipped. Remove everything with
-- supabase/seed/remove_demo_listings.sql.

begin;

create temp table demo_accounts (
  key text primary key, email text not null, full_name text not null, role public.app_role not null,
  id uuid not null default gen_random_uuid()
) on commit drop;

insert into demo_accounts (key, email, full_name, role) values
  ('chef_amara',  'demo-chef-amara@demo.nutrichef.invalid',  'Chef Amara Obi (Demo)',      'chef'),
  ('chef_tunde',  'demo-chef-tunde@demo.nutrichef.invalid',  'Chef Tunde Bakare (Demo)',   'chef'),
  ('chef_zainab', 'demo-chef-zainab@demo.nutrichef.invalid', 'Chef Zainab Yusuf (Demo)',   'chef'),
  ('chef_emeka',  'demo-chef-emeka@demo.nutrichef.invalid',  'Chef Emeka Nwosu (Demo)',    'chef'),
  ('chef_boma',   'demo-chef-boma@demo.nutrichef.invalid',   'Chef Boma Iyabo (Demo)',     'chef'),
  ('diet_amara',  'demo-dietitian-amara@demo.nutrichef.invalid',  'Amara Okafor (Demo)',   'dietitian'),
  ('diet_tunde',  'demo-dietitian-tunde@demo.nutrichef.invalid',  'Tunde Balogun (Demo)',  'dietitian'),
  ('diet_chidi',  'demo-dietitian-chidinma@demo.nutrichef.invalid', 'Chidinma Eze (Demo)', 'dietitian');

-- Reuse accounts made by an earlier run.
update demo_accounts d set id = u.id from auth.users u where u.email = d.email;

-- Accounts (the on_auth_user_created trigger adds the profile and the customer role).
insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, raw_app_meta_data, raw_user_meta_data,
  confirmation_token, recovery_token, email_change_token_new, email_change, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', d.id, 'authenticated', 'authenticated', d.email, '',
  '{"provider":"email","providers":["email"],"demo":true}'::jsonb,
  jsonb_build_object('full_name', d.full_name), '', '', '', '', now(), now()
from demo_accounts d
where not exists (select 1 from auth.users u where u.email = d.email);

insert into public.user_roles (user_id, role)
select id, role from demo_accounts
on conflict do nothing;

-- Kitchens -----------------------------------------------------------------------------------
insert into public.chef_profiles (
  user_id, full_name, bio, cuisine, city, service_areas, specialties, pickup_address, pickup_lat, pickup_lng,
  prep_time_mins, is_online, verification_status, rating, review_count, opening_days, opens_at, closes_at, legacy_id)
select d.id, d.full_name, v.bio, v.cuisine, 'Lagos', array['Lagos'], v.specialties, v.address, v.lat, v.lng,
  v.prep, v.online, 'verified', v.rating, v.reviews,
  array['mon','tue','wed','thu','fri','sat','sun'], '08:00', '21:00', 'demo:' || v.base44_id
from (values
  ('chef_amara', '6ab3c62613b9e3dc4de43944', 'Home-style Nigerian cooking: jollof, suya and rich soups made with market-fresh ingredients.',
   'Nigerian', array['Jollof', 'Soups'], 'Admiralty Way, Lekki Phase 1', 6.4474, 3.4723, 35, true, 4.9, 128),
  ('chef_tunde', '6ab3c62613b9e3dc4de43945', 'Flame-grilled meats and continental classics, cooked over real charcoal.',
   'Grills', array['Continental', 'Burgers'], 'Adeola Odeku Street, Victoria Island', 6.4281, 3.4219, 40, true, 4.7, 86),
  ('chef_zainab', '6ab3c62613b9e3dc4de43946', 'Colourful vegan bowls and clean-eating plates: healthy food that still tastes amazing.',
   'Healthy', array['Vegan', 'Bowls'], 'Herbert Macaulay Way, Yaba', 6.5095, 3.3711, 25, true, 4.8, 64),
  ('chef_emeka', '6ab3c62613b9e3dc4de43947', 'Fine dining at home: expertly seared, sauced and plated intercontinental dishes.',
   'Intercontinental', array['Pasta', 'Seafood'], 'Allen Avenue, Ikeja', 6.6018, 3.3515, 45, false, 4.6, 52),
  ('chef_boma', '6ab3c62613b9e3dc4de43948', 'Fresh seafood and coastal Nigerian favourites.',
   'Seafood', array['Pepper soup', 'Nigerian'], 'Adeniran Ogunsanya Street, Surulere', 6.4926, 3.3561, 38, true, 4.5, 41)
) as v(key, base44_id, bio, cuisine, specialties, address, lat, lng, prep, online, rating, reviews)
join demo_accounts d on d.key = v.key
on conflict do nothing;

-- Dishes -------------------------------------------------------------------------------------
insert into public.menu_items (chef_profile_id, name, description, price, category, prep_minutes, is_available, legacy_id)
select c.id, v.name, v.description, v.price, v.category, v.prep, true, 'demo:' || v.base44_id
from (values
  ('6ab3c62613b9e3dc4de43944', '6ab3c63613b9e3dc4de43954', 'Jollof Rice & Grilled Chicken', 'Party-style smoky jollof with grilled chicken and fried plantain.', 4500, 'Mains', 30),
  ('6ab3c62613b9e3dc4de43944', '6ab3c63613b9e3dc4de43955', 'Suya Beef Platter', 'Spicy beef suya with onions, tomatoes and yaji seasoning.', 4200, 'Mains', 25),
  ('6ab3c62613b9e3dc4de43944', '6ab3c63613b9e3dc4de43956', 'Egusi Soup & Pounded Yam', 'Rich melon seed soup served with soft pounded yam.', 4800, 'Soups', 35),
  ('6ab3c62613b9e3dc4de43945', '6ab3c63613b9e3dc4de43957', 'Flame-Grilled Ribeye', 'Charcoal-flame ribeye with herb butter and grilled vegetables.', 8500, 'Grills', 40),
  ('6ab3c62613b9e3dc4de43945', '6ab3c63613b9e3dc4de43958', 'Classic Beef Burger', 'Smoky double beef burger with house BBQ sauce.', 3800, 'Burgers', 20),
  ('6ab3c62613b9e3dc4de43945', '6ab3c63613b9e3dc4de43959', 'Smoky BBQ Ribs', 'Rack of slow-cooked ribs glazed in smoky barbecue sauce.', 9500, 'Grills', 40),
  ('6ab3c62613b9e3dc4de43946', '6ab3c63613b9e3dc4de4395a', 'Garden Buddha Bowl', 'Quinoa, roasted chickpeas, greens and tahini drizzle.', 5200, 'Bowls', 20),
  ('6ab3c62613b9e3dc4de43946', '6ab3c63613b9e3dc4de4395b', 'Vegan Salad Plate', 'Fresh greens, avocado, seeds and lemon-olive oil dressing.', 4200, 'Salads', 15),
  ('6ab3c62613b9e3dc4de43946', '6ab3c63613b9e3dc4de4395c', 'Berry Parfait', 'Layers of Greek yoghurt, berries, honey and granola.', 3000, 'Sweets', 10),
  ('6ab3c62613b9e3dc4de43947', '6ab3c63613b9e3dc4de4395d', 'Pan-Seared Salmon', 'Pan-seared salmon with lemon butter sauce and greens.', 12000, 'Mains', 35),
  ('6ab3c62613b9e3dc4de43947', '6ab3c63613b9e3dc4de4395e', 'Pasta Primavera', 'Fresh pasta tossed with seasonal vegetables and olive oil.', 7500, 'Pasta', 25),
  ('6ab3c62613b9e3dc4de43947', '6ab3c63613b9e3dc4de4395f', 'Chef''s Tasting Plate', 'A curated tasting plate of today''s finest creations.', 15000, 'Chef''s specials', 45),
  ('6ab3c62613b9e3dc4de43948', '6ab3c63613b9e3dc4de43960', 'Seafood Feast Platter', 'Grilled fish, prawns and periwinkle in spicy pepper sauce.', 11000, 'Seafood', 38),
  ('6ab3c62613b9e3dc4de43948', '6ab3c63613b9e3dc4de43961', 'Fisherman Pepper Soup', 'Traditional fisherman pepper soup with fresh catch.', 5500, 'Mains', 30)
) as v(chef_base44_id, base44_id, name, description, price, category, prep)
join public.chef_profiles c on c.legacy_id = 'demo:' || v.chef_base44_id
on conflict do nothing;

-- Dietitians ---------------------------------------------------------------------------------
insert into public.dietitian_profiles (
  user_id, full_name, specialty, credentials, bio, experience_years, specializations, languages, goals, service_types,
  fee_initial, fee_followup, fee_chat, consultation_duration, available_days, working_hours_start, working_hours_end,
  booking_notice_hours, city, service_areas, accepting_bookings, is_online, verification_status, licence_expiry,
  rating, review_count, legacy_id)
select d.id, d.full_name, v.specialty, 'Demo profile, not a real dietitian', v.bio, v.years, v.specializations,
  array['English'], v.goals, v.services, v.fee, v.fee, v.fee, 30,
  array['Mon','Tue','Wed','Thu','Fri','Sat'], '09:00', '17:00', 2, 'Lagos', array['Lagos'], true, true, 'verified',
  date '2027-12-31', v.rating, v.reviews, 'demo:' || v.base44_id
from (values
  ('diet_amara', '6ab79b091fdafc7585603194', 'Clinical and diabetes nutrition',
   'I help clients build sustainable, real-life nutrition habits, no crash diets. Special interest in diabetes-friendly and family meal planning.',
   9, array['Diabetes nutrition', 'Family meal planning'], array['Weight management', 'Diabetes nutrition', 'Healthy lifestyle'],
   array['chat', 'voice', 'video'], 8000, 4.9, 132),
  ('diet_tunde', '6ab79b091fdafc7585603195', 'Sports and performance nutrition',
   'Sports nutritionist working with amateur and professional athletes on performance fuelling, recovery meals and supplement-free meal plans.',
   6, array['Sports nutrition'], array['Sports nutrition', 'Weight management'],
   array['chat', 'video'], 6500, 4.7, 89),
  ('diet_chidi', '6ab79b091fdafc7585603196', 'Weight management',
   'Weight management specialist. I focus on portion-smart Nigerian meals so you never feel like you are on a diet.',
   12, array['Weight management'], array['Weight management', 'Healthy lifestyle'],
   array['chat', 'voice', 'video'], 9500, 4.8, 204)
) as v(key, base44_id, specialty, bio, years, specializations, goals, services, fee, rating, reviews)
join demo_accounts d on d.key = v.key
on conflict do nothing;

commit;

-- Supabase grants every privilege on new public tables to anon and authenticated by
-- default, which would make the column-level grants in earlier migrations meaningless
-- (row-level security still applied, but any column of a permitted row could be changed).
-- Remove those defaults, stop them applying to future tables, and grant back only
-- what each table needs. New tables must now grant their own privileges explicitly.

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated, public;

-- Profiles and roles
grant select on public.profiles to authenticated;
grant update (full_name, phone, avatar_path, active_role, onboarding_step, onboarding_completed_at)
  on public.profiles to authenticated;
grant select, insert, update, delete on public.user_roles to authenticated;

-- Marketplace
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
grant insert (chef_profile_id, vendor_profile_id, name, description, price, category, size, size_options, image_url,
  additional_images, ingredients, dietary_info, portion_info, prep_minutes, calories, protein, carbs, fat, sugar,
  fiber, stock_quantity, is_available) on public.menu_items to authenticated;
grant update (name, description, price, category, size, size_options, image_url, additional_images, ingredients,
  dietary_info, portion_info, prep_minutes, calories, protein, carbs, fat, sugar, fiber, stock_quantity, is_available)
  on public.menu_items to authenticated;
grant delete on public.menu_items to authenticated;
grant select, delete on public.addresses, public.carts to authenticated;
grant insert (label, recipient_name, recipient_phone, full_address, city, state, landmark, delivery_instructions,
  is_default, lat, lng) on public.addresses to authenticated;
grant update (label, recipient_name, recipient_phone, full_address, city, state, landmark, delivery_instructions,
  is_default, lat, lng) on public.addresses to authenticated;
grant insert (items) on public.carts to authenticated;
grant update (items) on public.carts to authenticated;

-- Orders and delivery
grant select on public.orders, public.order_items, public.order_delivery_codes, public.delivery_requests to authenticated;
grant select on public.rider_status to authenticated;
grant insert (availability, vehicle_type, lat, lng, location_updated_at) on public.rider_status to authenticated;
grant update (availability, vehicle_type, lat, lng, location_updated_at) on public.rider_status to authenticated;
grant select on public.chef_reviews to anon, authenticated;
grant insert (order_id, chef_profile_id, rating, comment) on public.chef_reviews to authenticated;
grant update (rating, comment) on public.chef_reviews to authenticated;
grant delete on public.chef_reviews to authenticated;

-- Applications, appointments and health
grant select, delete on public.role_applications to authenticated;
grant insert (role, full_name, phone, email, date_of_birth, address, state, operating_location, vehicle_type,
  details, documents, agreements) on public.role_applications to authenticated;
grant update (status, full_name, phone, email, date_of_birth, address, state, operating_location, vehicle_type,
  details, documents, agreements, review_note) on public.role_applications to authenticated;
grant select on public.dietitian_credentials to authenticated;
grant select on public.appointments to authenticated;
grant update (follow_up_note, requested_time_note) on public.appointments to authenticated;
grant select, delete on public.health_profiles to authenticated;
grant insert (goals, avoided_foods, age, sex, height_cm, weight_kg, activity_level, onboarded_at) on public.health_profiles to authenticated;
grant update (goals, avoided_foods, age, sex, height_cm, weight_kg, activity_level, onboarded_at) on public.health_profiles to authenticated;
grant select, delete on public.food_scans to authenticated;
grant insert (image_path, status, confidence, items, total_calories, total_protein, total_carbs, total_fat, note,
  shared_with_dietitian_profile_id, shared_at) on public.food_scans to authenticated;
grant update (status, confidence, items, total_calories, total_protein, total_carbs, total_fat, note,
  shared_with_dietitian_profile_id, shared_at) on public.food_scans to authenticated;
grant select, delete on public.meal_plans to authenticated;
grant insert (user_id, assigned_by_dietitian_id, dietitian_name, source, status, title, goals, preferences, allergies,
  dislikes, budget_per_day, schedule_note, start_date, end_date, dietary_instructions, days, notes, active)
  on public.meal_plans to authenticated;
grant update (status, title, goals, preferences, allergies, dislikes, budget_per_day, schedule_note, start_date,
  end_date, dietary_instructions, days, notes, active) on public.meal_plans to authenticated;
grant select, delete on public.patient_notes to authenticated;
grant insert (patient_id, appointment_id, note, recommendations, follow_up, goals) on public.patient_notes to authenticated;
grant update (note, recommendations, follow_up, goals) on public.patient_notes to authenticated;
grant select on public.assistant_messages to authenticated;

-- Chat, notifications, money, settings, audit
grant select on public.chat_threads, public.chat_messages to authenticated;
grant select, delete on public.notifications to authenticated;
grant update (read) on public.notifications to authenticated;
grant select on public.ledger_entries, public.withdrawals to authenticated;
grant select (user_id, bank_name, account_number, account_name, account_verified, updated_at)
  on public.payout_settings to authenticated;
grant select on public.fee_configuration, public.dispatch_config to anon, authenticated;
grant insert, update, delete on public.fee_configuration to authenticated;
grant update (initial_radius_km, max_radius_km, auto_expand_radius, acceptance_window_mins, max_attempts,
  stale_location_mins, road_distance_multiplier, delivery_base_fee, included_km, per_km_fee, min_delivery_fee,
  max_delivery_distance_km) on public.dispatch_config to authenticated;
grant select on public.system_control to authenticated;
grant update (pause_new_orders, pause_payouts, payments_disabled, incident_note) on public.system_control to authenticated;
grant select, insert, update, delete on public.discount_codes to authenticated;
grant select on public.audit_log to authenticated;

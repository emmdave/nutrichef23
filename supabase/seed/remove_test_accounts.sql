-- Removes everything supabase/seed/test_accounts.sql made (DEV only). Orders and bookings the test
-- accounts made are removed with them where the foreign keys cascade; check before running.
begin;
delete from public.menu_items where legacy_id like 'test:%';
delete from public.chef_profiles where legacy_id like 'test:%';
delete from public.vendor_profiles where legacy_id like 'test:%';
delete from public.dietitian_profiles where legacy_id like 'test:%';
delete from auth.users where email like '%@test.nutrichef.invalid';
commit;

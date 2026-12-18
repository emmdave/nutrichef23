-- Removes everything supabase/seed/demo_listings.sql added. Dev database only.
-- Deleting the demo accounts removes their profiles, roles, listings and dishes (cascade).
-- Test orders, bookings or chats made with a demo kitchen or dietitian can block the delete;
-- if it fails, remove those test rows first, then run this again.
begin;
delete from auth.users where email like '%@demo.nutrichef.invalid';
commit;

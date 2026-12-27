-- Storage buckets. Every upload goes under a folder named after the uploader's user id:
--   <bucket>/<user id>/<file>
-- public-media is world-readable (food, storefront and profile photos for listings).
-- private-documents (licences, ID, health records), food-scans and avatars are private:
-- only the owner reads them; verification admins read private-documents through
-- signed links that server code creates and logs.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('public-media', 'public-media', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('private-documents', 'private-documents', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('food-scans', 'food-scans', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']),
  ('avatars', 'avatars', false, 2097152, array['image/jpeg', 'image/png', 'image/webp']);

create policy "own folder: upload" on storage.objects for insert to authenticated
  with check (bucket_id in ('public-media', 'private-documents', 'food-scans', 'avatars')
              and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder: read" on storage.objects for select to authenticated
  using (bucket_id in ('public-media', 'private-documents', 'food-scans', 'avatars')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder: replace" on storage.objects for update to authenticated
  using (bucket_id in ('public-media', 'food-scans', 'avatars')
         and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "own folder: delete" on storage.objects for delete to authenticated
  using (bucket_id in ('public-media', 'food-scans', 'avatars')
         and (storage.foldername(name))[1] = (select auth.uid())::text);

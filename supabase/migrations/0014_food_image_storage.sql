-- Image storage for restaurant covers and menu item photos.
-- Run in Supabase SQL Editor after the existing migrations.

insert into storage.buckets (id, name, public)
values ('food-images', 'food-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Food images are publicly readable" on storage.objects;
create policy "Food images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'food-images');

drop policy if exists "Partners can upload their food images" on storage.objects;
create policy "Partners can upload their food images"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'food-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Partners can update their food images" on storage.objects;
create policy "Partners can update their food images"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'food-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'food-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists "Partners can delete their food images" on storage.objects;
create policy "Partners can delete their food images"
  on storage.objects for delete to authenticated
  using (
    bucket_id = 'food-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

begin;

-- Insert staf dulu hanya boleh status `menunggu` (jalur formulir publik).
-- Admin kini juga menambah ulasan Google yang langsung `disetujui`, jadi
-- konsistensi status vs moderated_by/at diserahkan ke constraint tabel
-- testimonials_moderation_consistent (migrasi 001).
drop policy if exists testimonials_insert_staff on public.testimonials;
create policy testimonials_insert_staff on public.testimonials
  for insert to authenticated
  with check (public.has_permission('testimonials', 'manage'));

commit;

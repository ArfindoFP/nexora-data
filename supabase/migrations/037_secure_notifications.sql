-- =============================================================================
-- Nexora Data — Tahap 37: kunci RPC notifikasi dan policy insert
-- Jalankan SETELAH 036_optional_warranty.sql.
--
-- Trigger tetap membuat notifikasi untuk semua staf aktif lewat fungsi
-- security definer. Klien hanya boleh membaca/menandai notifikasinya sendiri.
-- =============================================================================

begin;

revoke all on function public.create_notification(
  uuid,
  public.notification_type,
  text,
  text,
  public.notification_priority,
  jsonb,
  text
) from public, anon, authenticated;

revoke all on function public.create_notification_for_all_staff(
  public.notification_type,
  text,
  text,
  public.notification_priority,
  jsonb,
  text
) from public, anon, authenticated;

revoke all on function public.cleanup_old_notifications(integer)
  from public, anon, authenticated;
grant execute on function public.cleanup_old_notifications(integer) to service_role;

revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

drop policy if exists notifications_insert_system on public.notifications;
revoke insert on public.notifications from authenticated;

notify pgrst, 'reload schema';

commit;

-- =============================================================================
-- Nexora Data — 055: realtime audit_logs untuk dashboard keamanan
-- Jalankan SETELAH 054_fix_security_monitor.sql.
--
-- Tambahkan tabel audit_logs ke publication supabase_realtime agar halaman
-- /admin/keamanan ter-update otomatis saat cron insert security.alert baru.
-- =============================================================================

begin;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'audit_logs'
  ) then
    alter publication supabase_realtime add table public.audit_logs;
  end if;
end $$;

commit;

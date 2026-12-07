-- =============================================================================
-- Nexora Data — 026: agregat tagihan belum lunas untuk dashboard
-- Jalankan SETELAH 025_auto_invoice_on_order.sql.
--
-- Dashboard sebelumnya menarik SEMUA invoice draft/terkirim lalu menjumlahkan
-- di Node; query itu tumbuh tanpa batas. Fungsi ini menghitung di database.
-- security invoker: RLS invoices (izin modul) tetap berlaku per staf.
-- =============================================================================

begin;

create or replace function public.invoice_outstanding()
returns table (unpaid_count integer, unpaid_total bigint)
language sql
stable
security invoker
set search_path = public, pg_temp
as $$
  select
    count(*)::integer,
    coalesce(sum(greatest(total_amount - paid_amount, 0)), 0)::bigint
  from public.invoices
  where status in ('draft', 'terkirim');
$$;

revoke all on function public.invoice_outstanding() from public, anon;
grant execute on function public.invoice_outstanding() to authenticated;

notify pgrst, 'reload schema';

commit;

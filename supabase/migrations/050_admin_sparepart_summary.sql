-- 050: ringkasan kartu statistik Sparepart untuk seluruh data sesuai RLS.
begin;

create or replace function public.admin_sparepart_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'active', count(*) filter (where is_active),
    'low_stock', count(*) filter (where is_active and stock_quantity <= min_stock),
    'total_units', coalesce(sum(stock_quantity), 0),
    'stock_value', coalesce(sum(sell_price * stock_quantity), 0)
  )
  from public.spareparts;
$$;

revoke all on function public.admin_sparepart_summary() from public, anon;
grant execute on function public.admin_sparepart_summary() to authenticated;

notify pgrst, 'reload schema';

commit;

begin;

-- Pesan SKU otomatis berformat NXD-{KODE}-{0001}, nomor per kode kategori.
-- Nomor yang dipesan tapi form dibatalkan boleh terlewat (gap).
create or replace function public.reserve_sparepart_sku(p_code text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text := upper(btrim(coalesce(p_code, 'LAIN')));
  v_seq bigint;
  v_sku text;
begin
  if not public.has_permission('spareparts', 'manage') then
    raise exception 'SPAREPART_SKU_FORBIDDEN' using errcode = '42501';
  end if;

  if v_code !~ '^[A-Z]{2,6}$' then
    v_code := 'LAIN';
  end if;

  loop
    v_seq := public.next_counter('sparepart:sku:' || v_code);
    v_sku := 'NXD-' || v_code || '-' || lpad(v_seq::text, 4, '0');
    exit when not exists (select 1 from public.spareparts where sku = v_sku);
  end loop;

  return v_sku;
end;
$$;

revoke all on function public.reserve_sparepart_sku(text) from public, anon;
grant execute on function public.reserve_sparepart_sku(text) to authenticated;

notify pgrst, 'reload schema';

commit;

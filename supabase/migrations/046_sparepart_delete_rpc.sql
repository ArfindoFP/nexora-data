begin;

-- Izinkan delete stock_movements hanya lewat RPC di bawah (flag lokal transaksi).
create or replace function public.prevent_stock_movement_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'DELETE'
     and coalesce(current_setting('nexora.allow_stock_delete', true), '') = '1' then
    return old;
  end if;
  raise exception 'ROW_IMMUTABLE' using errcode = '42501';
end;
$$;

drop trigger if exists stock_movements_immutable on public.stock_movements;
create trigger stock_movements_immutable
before update or delete on public.stock_movements
for each row execute function public.prevent_stock_movement_mutation();

-- Hapus sparepart beserta riwayat stoknya dalam satu transaksi.
create or replace function public.delete_sparepart(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.has_permission('spareparts', 'delete') then
    raise exception 'AKSES_DITOLAK' using errcode = '42501';
  end if;

  if not exists (select 1 from public.spareparts where id = p_id) then
    return false;
  end if;

  perform set_config('nexora.allow_stock_delete', '1', true);
  delete from public.stock_movements where sparepart_id = p_id;
  perform set_config('nexora.allow_stock_delete', '0', true);

  delete from public.spareparts where id = p_id;
  return true;
end;
$$;

-- Hapus kategori; bila masih dipakai, pindahkan sparepart dulu ke p_move_to.
-- Kategori terakhir tidak boleh dihapus.
create or replace function public.delete_sparepart_category(
  p_id uuid,
  p_move_to uuid default null
)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old public.sparepart_categories%rowtype;
  v_target public.sparepart_categories%rowtype;
  v_total integer;
  v_used integer;
begin
  if not public.has_permission('spareparts', 'delete') then
    raise exception 'AKSES_DITOLAK' using errcode = '42501';
  end if;

  select * into v_old
  from public.sparepart_categories
  where id = p_id
  for update;
  if not found then
    raise exception 'KATEGORI_TIDAK_DITEMUKAN' using errcode = 'P0002';
  end if;

  select count(*) into v_total from public.sparepart_categories;
  if v_total <= 1 then
    raise exception 'KATEGORI_TERAKHIR' using errcode = 'P0001';
  end if;

  select count(*) into v_used
  from public.spareparts
  where category = v_old.name;

  if v_used > 0 then
    if not public.has_permission('spareparts', 'manage') then
      raise exception 'AKSES_DITOLAK' using errcode = '42501';
    end if;
    if p_move_to is null or p_move_to = p_id then
      raise exception 'KATEGORI_MASIH_DIPAKAI' using errcode = 'P0001';
    end if;
    select * into v_target
    from public.sparepart_categories
    where id = p_move_to;
    if not found then
      raise exception 'KATEGORI_TUJUAN_TIDAK_VALID' using errcode = 'P0001';
    end if;
    update public.spareparts
    set category = v_target.name
    where category = v_old.name;
  end if;

  delete from public.sparepart_categories where id = p_id;
  return v_used;
end;
$$;

revoke all on function public.delete_sparepart(uuid) from public;
revoke all on function public.delete_sparepart_category(uuid, uuid) from public;
grant execute on function public.delete_sparepart(uuid) to authenticated;
grant execute on function public.delete_sparepart_category(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

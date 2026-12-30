-- =============================================================================
-- Nexora Data — 051: tracking alasan pembatalan order
-- Jalankan SETELAH 050_admin_sparepart_summary.sql.
--
-- Owner wajib pilih alasan pembatalan (enum + catatan opsional) saat
-- membatalkan order mulai dari migrasi ini. Order lama berstatus 'batal'
-- tetap boleh tanpa alasan (backward compatible).
-- =============================================================================

begin;

-- Enum alasan pembatalan
create type public.cancellation_reason_type as enum (
  'customer_cancelled',
  'cost_too_high',
  'part_unavailable',
  'unrepairable',
  'unit_not_picked_up',
  'input_error',
  'other'
);

-- Kolom baru di service_orders
alter table public.service_orders
  add column if not exists cancellation_reason public.cancellation_reason_type,
  add column if not exists cancellation_note text;

-- Constraint: catatan maksimal 500 karakter bila diisi
alter table public.service_orders
  drop constraint if exists service_orders_cancellation_note_chk;

alter table public.service_orders
  add constraint service_orders_cancellation_note_chk check (
    cancellation_note is null
    or char_length(btrim(cancellation_note)) between 1 and 500
  );

-- Constraint: alasan wajib untuk pembatalan baru (setelah migrasi ini)
-- Hanya berlaku saat status BERUBAH ke 'batal' dan bukan dari pengajuan staf.
-- Order lama yang sudah 'batal' tidak terpengaruh.
create or replace function public.validate_cancellation_reason()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  -- Hanya cek saat status berubah ke 'batal'
  if new.status = 'batal' and (old.status is null or old.status != 'batal') then
    -- Pembatalan langsung owner (bukan dari pengajuan staf)
    if new.cancel_requested_at is null and new.cancellation_reason is null then
      raise exception 'Alasan pembatalan wajib diisi saat membatalkan order.' using errcode = 'P0001';
    end if;
    
    -- Validasi "other" wajib punya catatan minimal 10 karakter
    if new.cancellation_reason = 'other' then
      if new.cancellation_note is null or char_length(btrim(new.cancellation_note)) < 10 then
        raise exception 'Catatan wajib diisi minimal 10 karakter untuk alasan "Lainnya".' using errcode = 'P0001';
      end if;
    end if;
  end if;
  
  return new;
end;
$$;

create trigger service_orders_validate_cancellation
before update on public.service_orders
for each row execute function public.validate_cancellation_reason();

-- Update RPC change_order_status untuk terima alasan pembatalan
drop function if exists public.change_order_status(uuid, public.service_status, text, integer, text, text[], text[], text);

create or replace function public.change_order_status(
  p_order_id uuid,
  p_new_status public.service_status,
  p_note text default null,
  p_warranty_days integer default null,
  p_warranty_terms text default null,
  p_returned_equipment text[] default null,
  p_equipment_snapshot text[] default null,
  p_public_note text default null,
  p_cancellation_reason public.cancellation_reason_type default null,
  p_cancellation_note text default null
)
returns public.service_orders
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_result public.service_orders;
begin
  -- Ambil status lama
  select status into v_old_status
  from public.service_orders
  where id = p_order_id;

  if v_old_status is null then
    raise exception 'ORDER_NOT_FOUND' using errcode = '42704';
  end if;

  -- Update order
  update public.service_orders
  set
    status = p_new_status,
    diagnosis = case
      when p_new_status = 'menunggu_persetujuan' and diagnosis is null
      then coalesce(nullif(btrim(p_note), ''), diagnosis)
      else diagnosis
    end,
    total_amount = case
      when p_new_status = 'menunggu_persetujuan' and total_amount is null
      then 0
      else total_amount
    end,
    public_note = case
      when p_public_note is not null then nullif(btrim(p_public_note), '')
      else public_note
    end,
    cancellation_reason = case
      when p_new_status = 'batal' then p_cancellation_reason
      else cancellation_reason
    end,
    cancellation_note = case
      when p_new_status = 'batal' then nullif(btrim(p_cancellation_note), '')
      else cancellation_note
    end
  where id = p_order_id
  returning * into v_result;

  -- Catat riwayat status
  insert into public.service_status_history
    (order_id, from_status, to_status, note, changed_by)
  values
    (p_order_id, v_old_status, p_new_status, nullif(btrim(p_note), ''), auth.uid());

  -- Penyerahan unit (status diambil)
  if p_new_status = 'diambil' then
    if p_warranty_days is not null and p_warranty_days > 0 then
      insert into public.service_warranties
        (order_id, warranty_days, warranty_terms)
      values
        (p_order_id, p_warranty_days, nullif(btrim(p_warranty_terms), ''))
      on conflict (order_id) do update
      set
        warranty_days = excluded.warranty_days,
        warranty_terms = excluded.warranty_terms,
        issued_at = now();
    end if;

    if p_returned_equipment is not null and p_equipment_snapshot is not null then
      update public.service_orders
      set equipment = (
        select jsonb_agg(
          jsonb_build_object(
            'label', label,
            'returned', label = any(p_returned_equipment)
          )
        )
        from unnest(p_equipment_snapshot) as label
      )
      where id = p_order_id;
    end if;
  end if;

  return v_result;
end;
$$;

-- RPC untuk tren pembatalan 12 bulan
create or replace function public.get_cancellation_trend(p_start_month text)
returns table(month text, count bigint)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  return query
  select
    to_char(h.created_at, 'YYYY-MM') as month,
    count(*) as count
  from public.service_status_history h
  join public.service_orders o on o.id = h.order_id
  where
    h.to_status = 'batal'
    and to_char(h.created_at, 'YYYY-MM') >= p_start_month
  group by to_char(h.created_at, 'YYYY-MM')
  order by month;
end;
$$;

notify pgrst, 'reload schema';

commit;

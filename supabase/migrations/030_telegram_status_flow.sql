begin;

-- 1. Sesi laporan bot: langkah aktif, jawaban, dan foto yang menunggu.
alter table public.telegram_pending
  add column if not exists step text,
  add column if not exists data jsonb not null default '{}'::jsonb,
  add column if not exists media jsonb not null default '[]'::jsonb;

-- 2. RPC laporan bot yang mengikuti isian popup dashboard:
--    diagnosa, estimasi selesai, biaya, kelengkapan, catatan internal + publik.
drop function if exists public.telegram_apply_order_status_v2(
  uuid, public.service_status, text, text, bigint,
  text, timestamptz, bigint, jsonb
);

create function public.telegram_apply_order_status_v2(
  p_order_id uuid,
  p_new_status public.service_status,
  p_public_note text,
  p_note text,
  p_update_id bigint,
  p_diagnosis text default null,
  p_estimated_finish_at timestamptz default null,
  p_total_amount bigint default null,
  p_equipment jsonb default null
)
returns public.service_orders
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_actor_id uuid;
  v_row public.service_orders;
begin
  select status, assigned_technician_id
  into v_old_status, v_actor_id
  from public.service_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Idempotensi: update_id sudah pernah dipakai.
  if exists (
    select 1 from public.service_status_history
    where telegram_update_id = p_update_id
  ) then
    select * into v_row from public.service_orders where id = p_order_id;
    return v_row;
  end if;

  -- Bot hanya untuk order yang punya teknisi.
  if v_actor_id is null then
    raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
  end if;

  -- Penyerahan unit dan pembatalan tetap di dashboard.
  if p_new_status in ('diambil', 'batal') then
    raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
  end if;

  if v_old_status = p_new_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '22023';
  end if;

  update public.service_orders
  set status = p_new_status,
      diagnosis = coalesce(p_diagnosis, diagnosis),
      estimated_finish_at = coalesce(p_estimated_finish_at, estimated_finish_at),
      total_amount = coalesce(p_total_amount, total_amount),
      equipment = coalesce(p_equipment, equipment),
      started_at = case
        when p_new_status = 'dikerjakan' and started_at is null then now()
        else started_at
      end,
      completed_at = case
        when p_new_status = 'selesai' and completed_at is null then now()
        else completed_at
      end
  where id = p_order_id
  returning * into v_row;

  insert into public.service_status_history
    (order_id, from_status, to_status, note, public_note, changed_by, telegram_update_id)
  values
    (p_order_id, v_old_status, p_new_status, p_note, p_public_note, v_actor_id, p_update_id);

  return v_row;
end;
$$;

revoke all on function public.telegram_apply_order_status_v2(
  uuid, public.service_status, text, text, bigint,
  text, timestamptz, bigint, jsonb
) from public, anon, authenticated;
grant execute on function public.telegram_apply_order_status_v2(
  uuid, public.service_status, text, text, bigint,
  text, timestamptz, bigint, jsonb
) to service_role;

notify pgrst, 'reload schema';

commit;

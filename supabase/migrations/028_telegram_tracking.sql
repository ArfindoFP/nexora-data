begin;

-- 1. Kolom catatan publik & idempotensi update Telegram
alter table public.service_status_history
  add column if not exists public_note text;

alter table public.service_status_history
  add column if not exists telegram_update_id bigint;

create unique index if not exists service_status_history_telegram_update_uidx
  on public.service_status_history (telegram_update_id)
  where telegram_update_id is not null;

-- 2. Tabel binding staff ↔ Telegram
create table if not exists public.staff_telegram (
  profile_id uuid primary key references public.profiles (id) on delete cascade,
  telegram_user_id bigint not null unique,
  telegram_chat_id bigint,
  created_at timestamptz not null default now()
);

alter table public.staff_telegram enable row level security;
revoke all on public.staff_telegram from anon, authenticated;
grant select, insert, update, delete on public.staff_telegram to authenticated;

drop policy if exists staff_telegram_owner_all on public.staff_telegram;
create policy staff_telegram_owner_all
  on public.staff_telegram for all
  using (public.current_user_role() = 'owner')
  with check (public.current_user_role() = 'owner');

-- 3. Tabel antrean laporan yang menunggu catatan (hanya service role)
create table if not exists public.telegram_pending (
  telegram_user_id bigint primary key,
  order_id uuid not null references public.service_orders (id) on delete cascade,
  status public.service_status not null,
  created_at timestamptz not null default now()
);

alter table public.telegram_pending enable row level security;
revoke all on public.telegram_pending from anon, authenticated;
grant select, insert, update, delete on public.telegram_pending to service_role;

-- 4. RPC khusus bot Telegram (security definer, dipanggil service role)
drop function if exists public.telegram_apply_order_status(
  uuid, public.service_status, text, bigint
);

create function public.telegram_apply_order_status(
  p_order_id uuid,
  p_new_status public.service_status,
  p_public_note text,
  p_update_id bigint
)
returns public.service_orders
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_row public.service_orders;
  v_actor_id uuid;
begin
  -- Lock order
  select status, assigned_technician_id
  into v_old_status, v_actor_id
  from public.service_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  -- Idempotency: update_id sudah dipakai?
  if exists (
    select 1 from public.service_status_history
    where telegram_update_id = p_update_id
  ) then
    select * into v_row from public.service_orders where id = p_order_id;
    return v_row;
  end if;

  -- Hanya teknisi yang di-assign boleh menulis
  if v_actor_id is null then
    raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
  end if;

  -- Status terlarang untuk bot
  if p_new_status in ('diambil', 'batal', 'menunggu_persetujuan') then
    raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
  end if;

  -- Transisi tidak boleh meloncat
  if v_old_status = p_new_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '22023';
  end if;

  -- Validasi transisi tetap di app layer (lib/admin/status-flow.ts).

  -- Update order dengan aturan waktu sama seperti change_order_status
  update public.service_orders
  set status = p_new_status,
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

  -- Riwayat status
  insert into public.service_status_history
    (order_id, from_status, to_status, note, public_note, changed_by, telegram_update_id)
  values
    (p_order_id, v_old_status, p_new_status, 'Laporan via Telegram', p_public_note, v_actor_id, p_update_id);

  return v_row;
end;
$$;

revoke all on function public.telegram_apply_order_status(uuid, public.service_status, text, bigint)
  from public, anon, authenticated;
grant execute on function public.telegram_apply_order_status(uuid, public.service_status, text, bigint)
  to service_role;

notify pgrst, 'reload schema';
commit;
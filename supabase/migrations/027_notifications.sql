-- =============================================================================
-- Nexora Data — Notifikasi Admin
-- Jalankan SETELAH migrasi sebelumnya.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. TABEL NOTIFICATIONS
-- ---------------------------------------------------------------------------
create type public.notification_type as enum (
  'order_baru',
  'order_status',
  'testimoni_menunggu',
  'stok_rendah',
  'booking_baru',
  'pembayaran',
  'sistem'
);

create type public.notification_priority as enum ('low', 'normal', 'high', 'urgent');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  type public.notification_type not null,
  priority public.notification_priority not null default 'normal',
  title text not null,
  message text not null,
  data jsonb,
  link text,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index notifications_user_id_idx on public.notifications (user_id, created_at desc);
create index notifications_user_unread_idx on public.notifications (user_id, is_read, created_at desc)
  where is_read = false;
create index notifications_type_idx on public.notifications (type);

-- RLS
alter table public.notifications enable row level security;

revoke all on public.notifications from anon;

grant select, insert, update on public.notifications to authenticated;

create policy notifications_select_own
on public.notifications
for select
to authenticated
using (user_id = auth.uid());

create policy notifications_insert_system
on public.notifications
for insert
to authenticated
with check (true); -- dipanggil lewat trigger/service role

create policy notifications_update_own
on public.notifications
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- 2. FUNGSI BANTU
-- ---------------------------------------------------------------------------

-- Buat notifikasi untuk user tertentu
create or replace function public.create_notification(
  p_user_id uuid,
  p_type public.notification_type,
  p_title text,
  p_message text,
  p_priority public.notification_priority default 'normal',
  p_data jsonb default null,
  p_link text default null
)
returns public.notifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_notification public.notifications;
begin
  insert into public.notifications (user_id, type, title, message, priority, data, link)
  values (p_user_id, p_type, p_title, p_message, p_priority, p_data, p_link)
  returning * into v_notification;

  return v_notification;
end;
$$;

-- Buat notifikasi untuk semua staf (owner + admin + teknisi)
create or replace function public.create_notification_for_all_staff(
  p_type public.notification_type,
  p_title text,
  p_message text,
  p_priority public.notification_priority default 'normal',
  p_data jsonb default null,
  p_link text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.notifications (user_id, type, title, message, priority, data, link)
  select id, p_type, p_title, p_message, p_priority, p_data, p_link
  from public.profiles
  where is_active = true;
end;
$$;

-- Tandai notifikasi dibaca
create or replace function public.mark_notification_read(p_id uuid)
returns public.notifications
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_notification public.notifications;
begin
  update public.notifications
  set is_read = true, read_at = now()
  where id = p_id and user_id = auth.uid()
  returning * into v_notification;

  return v_notification;
end;
$$;

-- Tandai semua notifikasi user dibaca
create or replace function public.mark_all_notifications_read()
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count bigint;
begin
  update public.notifications
  set is_read = true, read_at = now()
  where user_id = auth.uid() and is_read = false;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Hapus notifikasi lama (cleanup, bisa dipanggil cron)
create or replace function public.cleanup_old_notifications(p_older_than_days integer default 30)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count bigint;
begin
  delete from public.notifications
  where is_read = true
    and created_at < now() - make_interval(days => p_older_than_days);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. TRIGGER OTOMATIS
-- ---------------------------------------------------------------------------

-- Notifikasi order baru (untuk owner/admin, bukan teknisi yg di-assign)
create or replace function public.notify_order_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  -- Kirim ke owner dan admin (bukan teknisi)
  perform public.create_notification_for_all_staff(
    'order_baru',
    'Order Baru: ' || new.ticket_number,
    'Pelanggan baru mengajukan servis: ' || (
      select full_name from public.customers where id = new.customer_id
    ),
    'high',
    jsonb_build_object('order_id', new.id, 'ticket_number', new.ticket_number),
    '/admin/order/' || new.id
  );
  return new;
end;
$$;

create trigger notify_order_created
after insert on public.service_orders
for each row execute function public.notify_order_created();

-- Notifikasi testimoni menunggu moderasi
create or replace function public.notify_testimonial_pending()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.status = 'menunggu' then
    perform public.create_notification_for_all_staff(
      'testimoni_menunggu',
      'Testimoni Baru Perlu Moderasi',
      new.customer_name || ' memberikan rating ' || new.rating || '/5',
      'normal',
      jsonb_build_object('testimonial_id', new.id),
      '/admin/testimoni'
    );
  end if;
  return new;
end;
$$;

create trigger notify_testimonial_pending
after insert on public.testimonials
for each row execute function public.notify_testimonial_pending();

-- Notifikasi stok rendah
create or replace function public.notify_low_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if new.stock_quantity <= new.min_stock and new.min_stock > 0 then
    perform public.create_notification_for_all_staff(
      'stok_rendah',
      'Stok Rendah: ' || new.name,
      'Sisa stok ' || new.stock_quantity || ' ' || new.unit || ' (minimum: ' || new.min_stock || ')',
      'high',
      jsonb_build_object('sparepart_id', new.id, 'sku', new.sku),
      '/admin/sparepart'
    );
  end if;
  return new;
end;
$$;

create trigger notify_low_stock
after update of stock_quantity on public.spareparts
for each row execute function public.notify_low_stock();

-- Notifikasi booking baru
create or replace function public.notify_booking_created()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  perform public.create_notification_for_all_staff(
    'booking_baru',
    'Booking Baru',
    'Booking baru dari ' || new.full_name || ' (' ||
    coalesce(
      to_char(new.scheduled_at at time zone 'Asia/Jakarta', 'DD MMM YYYY HH24:MI'),
      'belum dijadwalkan'
    ) || ')',
    'normal',
    jsonb_build_object('booking_id', new.id),
    '/admin/booking'
  );
  return new;
end;
$$;

-- Cek apakah tabel service_bookings ada sebelum buat trigger
do $$
begin
  if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'service_bookings') then
    execute 'create trigger notify_booking_created after insert on public.service_bookings for each row execute function public.notify_booking_created();';
  end if;
end
$$;

commit;

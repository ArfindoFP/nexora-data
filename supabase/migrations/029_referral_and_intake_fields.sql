-- =============================================================================
-- Nexora Data — Tahap 29: field intake, kode referral, peta post channel
-- Jalankan SETELAH 028_telegram_tracking.sql.
--
-- Semua field intake opsional. Referral menyimpan diskon (%/nominal) dan masa
-- aktif; diskon diterapkan manual di invoice draft, bukan lewat trigger.
-- order_channel_posts memetakan satu order ke satu post channel + grup komentar.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Kode referral
-- ---------------------------------------------------------------------------
create table public.referral_codes (
  id uuid primary key default gen_random_uuid(),
  code text not null check (char_length(btrim(code)) between 2 and 40),
  owner_name text check (owner_name is null or char_length(owner_name) <= 120),
  description text check (description is null or char_length(description) <= 500),
  discount_type text not null check (discount_type in ('percent', 'amount')),
  discount_value bigint not null check (discount_value > 0),
  starts_at timestamptz,
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint referral_codes_percent_max
    check (discount_type <> 'percent' or discount_value <= 100),
  constraint referral_codes_period
    check (ends_at is null or starts_at is null or ends_at > starts_at)
);

create unique index referral_codes_code_uidx
  on public.referral_codes (upper(code));

drop trigger if exists referral_codes_set_updated_at on public.referral_codes;
create trigger referral_codes_set_updated_at
before update on public.referral_codes
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Peta post channel ↔ order
-- ---------------------------------------------------------------------------
create table public.order_channel_posts (
  order_id uuid primary key references public.service_orders (id) on delete cascade,
  channel_chat_id bigint not null,
  channel_message_id bigint,
  discussion_chat_id bigint,
  discussion_thread_id bigint,
  discussion_message_id bigint,
  created_at timestamptz not null default now(),
  constraint order_channel_posts_message_unique
    unique (channel_chat_id, channel_message_id)
);

-- ---------------------------------------------------------------------------
-- 3. Kolom order & invoice
-- ---------------------------------------------------------------------------
alter table public.service_orders
  add column action_plan text,
  add column device_password text,
  add column customer_note text,
  add column pickup_scheduled_at timestamptz,
  add column referral_code_id uuid references public.referral_codes (id);

alter table public.invoices
  add column referral_code text,
  add column referral_code_id uuid;

alter table public.invoices
  add constraint invoices_referral_code_id_fkey
  foreign key (referral_code_id)
  references public.referral_codes (id)
  on delete restrict;

-- ---------------------------------------------------------------------------
-- 4. RLS
-- ---------------------------------------------------------------------------
alter table public.referral_codes enable row level security;
revoke all on public.referral_codes from anon;
grant select, insert, update, delete on public.referral_codes to authenticated;

drop policy if exists referral_codes_select_staff on public.referral_codes;
create policy referral_codes_select_staff
on public.referral_codes
for select
to authenticated
using (public.has_permission('referrals', 'view'));

drop policy if exists referral_codes_insert_staff on public.referral_codes;
create policy referral_codes_insert_staff
on public.referral_codes
for insert
to authenticated
with check (public.has_permission('referrals', 'manage'));

drop policy if exists referral_codes_update_staff on public.referral_codes;
create policy referral_codes_update_staff
on public.referral_codes
for update
to authenticated
using (public.has_permission('referrals', 'manage'))
with check (public.has_permission('referrals', 'manage'));

drop policy if exists referral_codes_delete_staff on public.referral_codes;
create policy referral_codes_delete_staff
on public.referral_codes
for delete
to authenticated
using (public.has_permission('referrals', 'delete'));

alter table public.order_channel_posts enable row level security;
revoke all on public.order_channel_posts from anon, authenticated;
grant select, insert, update, delete on public.order_channel_posts to service_role;

-- ---------------------------------------------------------------------------
-- 5. Modul izin "referrals"
-- ---------------------------------------------------------------------------
alter table public.staff_permissions
  drop constraint if exists staff_permissions_module_check;
alter table public.staff_permissions
  add constraint staff_permissions_module_check
  check (module in (
    'dashboard', 'orders', 'customers', 'devices',
    'invoices', 'spareparts', 'warranties', 'testimonials',
    'bookings', 'rates', 'content', 'referrals'
  ));

-- ---------------------------------------------------------------------------
-- 6. convert_booking: salin catatan pelanggan ke order
-- ---------------------------------------------------------------------------
create or replace function public.convert_booking(p_booking_id uuid)
returns table (order_id uuid, ticket_number text)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  v_booking public.service_bookings%rowtype;
  v_customer_id uuid;
  v_device_id uuid;
  v_order_id uuid;
  v_ticket text;
begin
  select *
  into v_booking
  from public.service_bookings
  where id = p_booking_id
  for update;

  if not found then
    raise exception 'Booking tidak ditemukan' using errcode = 'P0002';
  end if;
  if v_booking.order_id is not null then
    raise exception 'Booking ini sudah menjadi tiket.' using errcode = 'P0001';
  end if;
  if v_booking.status = 'dibatalkan' then
    raise exception 'Booking sudah dibatalkan.' using errcode = 'P0001';
  end if;
  if v_booking.status not in ('dikonfirmasi', 'dijadwalkan') then
    raise exception 'Booking harus dikonfirmasi dulu.' using errcode = 'P0001';
  end if;

  select c.id
  into v_customer_id
  from public.customers c
  where c.phone = v_booking.phone
  limit 1;

  if v_customer_id is null then
    insert into public.customers (full_name, phone, address)
    values (v_booking.full_name, v_booking.phone, v_booking.address)
    returning id into v_customer_id;
  elsif v_booking.address is not null then
    -- Alamat booking tidak boleh hilang; hanya isi yang masih kosong.
    update public.customers
    set address = v_booking.address
    where id = v_customer_id
      and address is null;
  end if;

  insert into public.devices (customer_id, device_type, brand, model)
  values (
    v_customer_id,
    v_booking.device_type,
    coalesce(nullif(btrim(v_booking.brand), ''), '—'),
    coalesce(v_booking.model, '')
  )
  returning id into v_device_id;

  insert into public.service_orders (customer_id, device_id, complaint, customer_note)
  values (v_customer_id, v_device_id, v_booking.complaint, v_booking.note)
  returning id, ticket_number into v_order_id, v_ticket;

  update public.service_bookings
  set order_id = v_order_id
  where id = p_booking_id;

  return query select v_order_id, v_ticket;
end;
$$;

revoke all on function public.convert_booking(uuid) from public;
grant execute on function public.convert_booking(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 7. Invoice otomatis: simpan snapshot kode referral
-- ---------------------------------------------------------------------------
create or replace function public.create_invoice_for_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.invoices (
    order_id,
    status,
    created_by,
    referral_code,
    referral_code_id
  )
  values (
    new.id,
    'draft',
    auth.uid(),
    (
      select rc.code
      from public.referral_codes rc
      where rc.id = new.referral_code_id
    ),
    new.referral_code_id
  )
  on conflict (order_id) do nothing;
  return new;
end;
$$;

drop trigger if exists service_orders_auto_invoice on public.service_orders;
create trigger service_orders_auto_invoice
after insert on public.service_orders
for each row execute function public.create_invoice_for_order();

revoke all on function public.create_invoice_for_order() from public, anon, authenticated;

notify pgrst, 'reload schema';

commit;

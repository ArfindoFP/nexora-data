-- =============================================================================
-- Nexora Data — Skema lengkap (gabungan migrasi 001–038)
-- Untuk deploy project Supabase baru: jalankan file ini sekali di SQL Editor.
-- Urutan asli migrasi dipertahankan per bagian.
-- =============================================================================

-- ############################################################################
-- # 001_nexora_core_schema.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 1: skema inti
-- Jalankan file ini SEBELUM 20261107000200_nexora_rls.sql di Supabase SQL Editor.
-- Semua waktu memakai timestamptz (tampilan Asia/Jakarta diatur di aplikasi).
-- Semua uang disimpan sebagai bigint Rupiah (tanpa desimal).
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. ENUM
-- ---------------------------------------------------------------------------
create type public.staff_role as enum ('owner', 'teknisi');
create type public.device_type as enum ('hp', 'laptop', 'pc', 'printer');
create type public.service_status as enum (
  'masuk',
  'diagnosa',
  'menunggu_persetujuan',
  'dikerjakan',
  'menunggu_sparepart',
  'selesai',
  'diambil',
  'batal'
);
create type public.invoice_status as enum ('draft', 'terkirim', 'lunas', 'batal');
create type public.payment_method as enum ('tunai', 'transfer', 'qris', 'kartu', 'lainnya');
create type public.stock_movement_type as enum ('masuk', 'keluar', 'penyesuaian');
create type public.testimonial_status as enum ('menunggu', 'disetujui', 'ditolak');

-- ---------------------------------------------------------------------------
-- 2. FUNGSI UTILITAS
-- ---------------------------------------------------------------------------

-- updated_at otomatis untuk semua tabel yang punya kolom updated_at.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Penghitung internal (nomor tiket & nomor invoice). Tidak dapat diakses klien.
create table public.counters (
  name text primary key,
  value bigint not null default 0 check (value >= 0),
  updated_at timestamptz not null default now()
);

create or replace function public.next_counter(p_name text)
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_value bigint;
begin
  insert into public.counters as c (name, value)
  values (p_name, 1)
  on conflict (name) do update
    set value = c.value + 1,
        updated_at = now()
  returning value into v_value;

  return v_value;
end;
$$;

-- Format: NXD-YYMM-XXXX (periode mengikuti Asia/Jakarta).
create or replace function public.next_ticket_number()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period text := to_char((now() at time zone 'Asia/Jakarta'), 'YYMM');
  v_seq bigint;
begin
  v_seq := public.next_counter('ticket:' || v_period);
  return 'NXD-' || v_period || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- Format: NXD-INV-YYMM-XXXX (periode mengikuti Asia/Jakarta).
create or replace function public.next_invoice_number()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period text := to_char((now() at time zone 'Asia/Jakarta'), 'YYMM');
  v_seq bigint;
begin
  v_seq := public.next_counter('invoice:' || v_period);
  return 'NXD-INV-' || v_period || '-' || lpad(v_seq::text, 4, '0');
end;
$$;

-- Nomor tiket selalu dibuat database, bukan dari input klien.
create or replace function public.set_ticket_number()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.ticket_number := public.next_ticket_number();
  return new;
end;
$$;

create or replace function public.set_invoice_number()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.invoice_number := public.next_invoice_number();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- 3. PROFIL ADMIN (terhubung ke auth.users)
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  role public.staff_role not null default 'teknisi',
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_full_name_length check (char_length(btrim(full_name)) <= 120)
);

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function public.set_updated_at();

-- Setiap user auth baru otomatis menjadi teknisi. Promosi ke owner hanya
-- lewat SQL manual oleh pemilik proyek (tidak bisa dari aplikasi).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'teknisi'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Fungsi bantu role dipakai oleh RLS (file Tahap 2) dan route handler.
-- Dibuat setelah public.profiles ada agar body SQL tervalidasi.
create or replace function public.current_user_role()
returns public.staff_role
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid()
    and p.is_active = true;
$$;

create or replace function public.is_staff()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_user_role() is not null;
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_user_role() = 'owner';
$$;

-- ---------------------------------------------------------------------------
-- 4. PELANGGAN & PERANGKAT
-- ---------------------------------------------------------------------------
create table public.customers (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  phone text not null,
  email text,
  address text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint customers_full_name_length check (char_length(btrim(full_name)) between 2 and 120),
  -- Nomor disimpan sebagai digit saja; normalisasi dilakukan route handler.
  constraint customers_phone_format check (phone ~ '^[0-9]{8,15}$'),
  constraint customers_phone_unique unique (phone)
);

create trigger customers_set_updated_at
before update on public.customers
for each row execute function public.set_updated_at();

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references public.customers (id) on delete restrict,
  device_type public.device_type not null,
  brand text not null,
  model text not null default '',
  serial_number text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint devices_brand_length check (char_length(btrim(brand)) between 1 and 80),
  constraint devices_id_customer_unique unique (id, customer_id)
);

create index devices_customer_id_idx on public.devices (customer_id);
create index devices_device_type_idx on public.devices (device_type);

create trigger devices_set_updated_at
before update on public.devices
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. ORDER SERVIS & RIWAYAT STATUS
-- ---------------------------------------------------------------------------
create table public.service_orders (
  id uuid primary key default gen_random_uuid(),
  ticket_number text not null default '',
  customer_id uuid not null references public.customers (id) on delete restrict,
  device_id uuid not null,
  complaint text not null,
  diagnosis text,
  status public.service_status not null default 'masuk',
  estimated_finish_at timestamptz,
  total_amount bigint not null default 0,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  started_at timestamptz,
  completed_at timestamptz,
  picked_up_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_orders_ticket_unique unique (ticket_number),
  constraint service_orders_ticket_format check (ticket_number ~ '^NXD-[0-9]{4}-[0-9]{4,}$'),
  constraint service_orders_complaint_length check (char_length(btrim(complaint)) >= 3),
  constraint service_orders_total_non_negative check (total_amount >= 0),
  constraint service_orders_device_customer_fkey
    foreign key (device_id, customer_id)
    references public.devices (id, customer_id)
    on delete restrict
);

create index service_orders_customer_id_idx on public.service_orders (customer_id);
create index service_orders_device_id_idx on public.service_orders (device_id, customer_id);
create index service_orders_status_idx on public.service_orders (status);
create index service_orders_created_at_idx on public.service_orders (created_at desc);

create trigger service_orders_set_ticket_number
before insert on public.service_orders
for each row execute function public.set_ticket_number();

create trigger service_orders_set_updated_at
before update on public.service_orders
for each row execute function public.set_updated_at();

create table public.service_status_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references public.service_orders (id) on delete restrict,
  from_status public.service_status,
  to_status public.service_status not null,
  note text,
  changed_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create index service_status_history_order_idx
  on public.service_status_history (order_id, created_at desc);

-- Riwayat tidak boleh diubah/dihapus (append-only).
create or replace function public.prevent_row_mutation()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  raise exception 'ROW_IMMUTABLE' using errcode = '42501';
end;
$$;

create trigger service_status_history_immutable
before update or delete on public.service_status_history
for each row execute function public.prevent_row_mutation();

-- Perubahan status + riwayat dalam satu transaksi.
create or replace function public.change_order_status(
  p_order_id uuid,
  p_new_status public.service_status,
  p_note text default null
)
returns public.service_orders
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_row public.service_orders;
begin
  select status into v_old_status
  from public.service_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_old_status = p_new_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '22023';
  end if;

  update public.service_orders
  set status = p_new_status,
      started_at = case
        when p_new_status = 'dikerjakan' and started_at is null then now()
        else started_at
      end,
      completed_at = case
        when p_new_status = 'selesai' and completed_at is null then now()
        else completed_at
      end,
      picked_up_at = case
        when p_new_status = 'diambil' and picked_up_at is null then now()
        else picked_up_at
      end
  where id = p_order_id
  returning * into v_row;

  insert into public.service_status_history
    (order_id, from_status, to_status, note, changed_by)
  values
    (p_order_id, v_old_status, p_new_status, p_note, auth.uid());

  return v_row;
end;
$$;

-- ---------------------------------------------------------------------------
-- 6. SPAREPART & STOK
-- ---------------------------------------------------------------------------
create table public.spareparts (
  id uuid primary key default gen_random_uuid(),
  sku text not null,
  name text not null,
  category text,
  unit text not null default 'pcs',
  cost_price bigint not null default 0,
  sell_price bigint not null default 0,
  stock_quantity integer not null default 0,
  min_stock integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint spareparts_sku_unique unique (sku),
  constraint spareparts_name_length check (char_length(btrim(name)) >= 2),
  constraint spareparts_cost_non_negative check (cost_price >= 0),
  constraint spareparts_sell_non_negative check (sell_price >= 0),
  constraint spareparts_stock_non_negative check (stock_quantity >= 0),
  constraint spareparts_min_stock_non_negative check (min_stock >= 0)
);

create index spareparts_active_idx on public.spareparts (is_active);
create index spareparts_name_idx on public.spareparts (lower(name));

create trigger spareparts_set_updated_at
before update on public.spareparts
for each row execute function public.set_updated_at();

create table public.stock_movements (
  id bigint generated always as identity primary key,
  sparepart_id uuid not null references public.spareparts (id) on delete restrict,
  movement_type public.stock_movement_type not null,
  quantity integer not null,
  order_id uuid references public.service_orders (id) on delete set null,
  note text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  -- masuk/keluar memakai jumlah positif; penyesuaian memakai selisih bertanda.
  constraint stock_movements_quantity_check check (
    (movement_type = 'masuk' and quantity > 0)
    or (movement_type = 'keluar' and quantity > 0)
    or (movement_type = 'penyesuaian' and quantity <> 0)
  )
);

create index stock_movements_sparepart_idx
  on public.stock_movements (sparepart_id, created_at desc);
create index stock_movements_order_idx on public.stock_movements (order_id);

create or replace function public.apply_stock_movement()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_stock integer;
  v_delta integer;
begin
  v_delta := case new.movement_type
    when 'masuk' then new.quantity
    when 'keluar' then -new.quantity
    else new.quantity
  end;

  select stock_quantity into v_stock
  from public.spareparts
  where id = new.sparepart_id
  for update;

  if v_stock is null then
    raise exception 'SPAREPART_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_stock + v_delta < 0 then
    raise exception 'STOK_TIDAK_CUKUP' using errcode = '23514';
  end if;

  -- Penanda transaksi agar guard di bawah mengizinkan perubahan stok ini.
  perform set_config('nexora.stock_apply', '1', true);

  update public.spareparts
  set stock_quantity = v_stock + v_delta
  where id = new.sparepart_id;

  perform set_config('nexora.stock_apply', '0', true);

  return new;
end;
$$;

create trigger stock_movements_apply
before insert on public.stock_movements
for each row execute function public.apply_stock_movement();

-- Kolom stok hanya boleh berubah lewat trigger stock_movements.
create or replace function public.guard_sparepart_stock()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.stock_quantity is distinct from old.stock_quantity
     and coalesce(current_setting('nexora.stock_apply', true), '') <> '1' then
    raise exception 'STOCK_MUTATION_FORBIDDEN' using errcode = '42501';
  end if;

  return new;
end;
$$;

create trigger spareparts_guard_stock
before update on public.spareparts
for each row execute function public.guard_sparepart_stock();

-- Buku stok bersifat append-only; koreksi dilakukan lewat 'penyesuaian'.
create trigger stock_movements_immutable
before update or delete on public.stock_movements
for each row execute function public.prevent_row_mutation();

-- ---------------------------------------------------------------------------
-- 7. INVOICE, ITEM, PEMBAYARAN
-- ---------------------------------------------------------------------------
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number text not null default '',
  order_id uuid not null references public.service_orders (id) on delete restrict,
  status public.invoice_status not null default 'draft',
  subtotal bigint not null default 0,
  discount_amount bigint not null default 0,
  total_amount bigint not null default 0,
  paid_amount bigint not null default 0,
  issued_at timestamptz not null default now(),
  due_at timestamptz,
  notes text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint invoices_number_unique unique (invoice_number),
  constraint invoices_number_format check (invoice_number ~ '^NXD-INV-[0-9]{4}-[0-9]{4,}$'),
  constraint invoices_order_unique unique (order_id),
  constraint invoices_subtotal_non_negative check (subtotal >= 0),
  constraint invoices_discount_non_negative check (discount_amount >= 0),
  constraint invoices_total_non_negative check (total_amount >= 0),
  constraint invoices_paid_non_negative check (paid_amount >= 0)
);

create index invoices_status_idx on public.invoices (status);
create index invoices_issued_at_idx on public.invoices (issued_at desc);

create trigger invoices_set_number
before insert on public.invoices
for each row execute function public.set_invoice_number();

create or replace function public.set_invoice_total()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.total_amount := greatest(new.subtotal - new.discount_amount, 0);
  return new;
end;
$$;

create trigger invoices_set_total
before insert or update on public.invoices
for each row execute function public.set_invoice_total();

create trigger invoices_set_updated_at
before update on public.invoices
for each row execute function public.set_updated_at();

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  sparepart_id uuid references public.spareparts (id) on delete set null,
  description text not null,
  quantity integer not null,
  unit_price bigint not null,
  line_total bigint generated always as ((quantity::bigint) * unit_price) stored,
  created_at timestamptz not null default now(),
  constraint invoice_items_description_length check (char_length(btrim(description)) >= 1),
  constraint invoice_items_quantity_positive check (quantity > 0),
  constraint invoice_items_unit_price_non_negative check (unit_price >= 0)
);

create index invoice_items_invoice_idx on public.invoice_items (invoice_id);
create index invoice_items_sparepart_idx on public.invoice_items (sparepart_id);

create or replace function public.recalc_invoice_totals()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_subtotal bigint;
begin
  select coalesce(sum(line_total), 0)
  into v_subtotal
  from public.invoice_items
  where invoice_id = v_invoice_id;

  update public.invoices
  set subtotal = v_subtotal,
      total_amount = greatest(v_subtotal - discount_amount, 0),
      status = case
        when status in ('draft', 'terkirim')
             and v_subtotal - discount_amount > 0
             and paid_amount >= greatest(v_subtotal - discount_amount, 0)
          then 'lunas'::public.invoice_status
        when status = 'lunas'
             and paid_amount < greatest(v_subtotal - discount_amount, 0)
          then 'terkirim'::public.invoice_status
        else status
      end
  where id = v_invoice_id;

  return null;
end;
$$;

create trigger invoice_items_recalc_totals
after insert or update or delete on public.invoice_items
for each row execute function public.recalc_invoice_totals();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete restrict,
  amount bigint not null,
  method public.payment_method not null default 'tunai',
  reference text,
  paid_at timestamptz not null default now(),
  received_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint payments_amount_positive check (amount > 0)
);

create index payments_invoice_idx on public.payments (invoice_id, paid_at desc);

create or replace function public.recalc_invoice_paid()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_paid bigint;
begin
  select coalesce(sum(amount), 0)
  into v_paid
  from public.payments
  where invoice_id = v_invoice_id;

  update public.invoices
  set paid_amount = v_paid,
      status = case
        when status in ('draft', 'terkirim')
             and total_amount > 0
             and v_paid >= total_amount
          then 'lunas'::public.invoice_status
        when status = 'lunas' and v_paid < total_amount
          then 'terkirim'::public.invoice_status
        else status
      end
  where id = v_invoice_id;

  return null;
end;
$$;

create trigger payments_recalc_invoice
after insert or update or delete on public.payments
for each row execute function public.recalc_invoice_paid();

-- ---------------------------------------------------------------------------
-- 8. GARANSI SERVIS
-- ---------------------------------------------------------------------------
create table public.service_warranties (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  duration_days integer not null,
  starts_at timestamptz not null default now(),
  expires_at timestamptz not null default now(),
  terms text,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_warranties_order_unique unique (order_id),
  constraint service_warranties_duration_check check (duration_days between 1 and 3650)
);

create index service_warranties_expires_idx on public.service_warranties (expires_at);

create or replace function public.set_warranty_expiry()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  new.expires_at := new.starts_at + make_interval(days => new.duration_days);
  return new;
end;
$$;

create trigger service_warranties_set_expiry
before insert or update on public.service_warranties
for each row execute function public.set_warranty_expiry();

create trigger service_warranties_set_updated_at
before update on public.service_warranties
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 9. TESTIMONI (dimoderasi admin)
-- ---------------------------------------------------------------------------
create table public.testimonials (
  id uuid primary key default gen_random_uuid(),
  order_id uuid references public.service_orders (id) on delete set null,
  customer_name text not null,
  phone text,
  rating smallint not null,
  message text not null,
  status public.testimonial_status not null default 'menunggu',
  moderated_by uuid references public.profiles (id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint testimonials_name_length check (char_length(btrim(customer_name)) between 2 and 80),
  constraint testimonials_phone_format check (phone is null or phone ~ '^[0-9]{8,15}$'),
  constraint testimonials_rating_range check (rating between 1 and 5),
  constraint testimonials_message_length check (char_length(btrim(message)) between 10 and 2000),
  constraint testimonials_moderation_consistent check (
    (status = 'menunggu' and moderated_by is null and moderated_at is null)
    or (status <> 'menunggu' and moderated_by is not null and moderated_at is not null)
  )
);

create index testimonials_status_idx on public.testimonials (status, created_at desc);
create index testimonials_order_idx on public.testimonials (order_id);

create trigger testimonials_set_updated_at
before update on public.testimonials
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 10. HAK EKSEKUSI FUNGSI INTERNAL
-- ---------------------------------------------------------------------------
-- Generator nomor & penghitung hanya dipanggil oleh trigger (security definer).
revoke all on function public.next_counter(text) from public, anon, authenticated;
revoke all on function public.next_ticket_number() from public, anon, authenticated;
revoke all on function public.next_invoice_number() from public, anon, authenticated;
revoke all on function public.set_ticket_number() from public, anon, authenticated;
revoke all on function public.set_invoice_number() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.apply_stock_movement() from public, anon, authenticated;

-- Perubahan status dipanggil dari Route Handler dengan sesi admin (RLS aktif).
revoke all on function public.change_order_status(uuid, public.service_status, text) from public, anon;
grant execute on function public.change_order_status(uuid, public.service_status, text) to authenticated;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_staff() to authenticated;
grant execute on function public.is_owner() to authenticated;

commit;

-- ############################################################################
-- # 002_nexora_rls.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 2: Row Level Security
-- Jalankan SETELAH 20261107000100_nexora_core_schema.sql.
--
-- Prinsip:
--   * anon tidak punya akses langsung ke tabel mana pun.
--   * authenticated hanya boleh mengakses data bila punya baris profiles
--     dengan is_active = true (owner atau teknisi).
--   * semua DELETE data keuangan hanya untuk owner.
--   * service_role (dipakai Route Handler publik) melewati RLS, tetapi
--     Route Handler tetap membatasi field yang dikembalikan.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. AKTIFKAN RLS DI SEMUA TABEL PUBLIC
-- ---------------------------------------------------------------------------
alter table public.counters enable row level security;
alter table public.profiles enable row level security;
alter table public.customers enable row level security;
alter table public.devices enable row level security;
alter table public.service_orders enable row level security;
alter table public.service_status_history enable row level security;
alter table public.spareparts enable row level security;
alter table public.stock_movements enable row level security;
alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.payments enable row level security;
alter table public.service_warranties enable row level security;
alter table public.testimonials enable row level security;

-- ---------------------------------------------------------------------------
-- 2. CABUT AKSES ANON
-- ---------------------------------------------------------------------------
revoke all on public.counters from anon;
revoke all on public.profiles from anon;
revoke all on public.customers from anon;
revoke all on public.devices from anon;
revoke all on public.service_orders from anon;
revoke all on public.service_status_history from anon;
revoke all on public.spareparts from anon;
revoke all on public.stock_movements from anon;
revoke all on public.invoices from anon;
revoke all on public.invoice_items from anon;
revoke all on public.payments from anon;
revoke all on public.service_warranties from anon;
revoke all on public.testimonials from anon;

-- ---------------------------------------------------------------------------
-- 3. COUNTERS — internal, tidak boleh diakses klien
-- ---------------------------------------------------------------------------
revoke all on public.counters from authenticated;

create policy counters_deny_clients
on public.counters
for all
to anon, authenticated
using (false)
with check (false);

-- ---------------------------------------------------------------------------
-- 4. PROFILES — baca diri sendiri/owner, ubah hanya owner
-- ---------------------------------------------------------------------------
grant select, insert, update on public.profiles to authenticated;

create policy profiles_select_self_or_owner
on public.profiles
for select
to authenticated
using (id = auth.uid() or public.is_owner());

create policy profiles_insert_owner
on public.profiles
for insert
to authenticated
with check (public.is_owner());

create policy profiles_update_owner
on public.profiles
for update
to authenticated
using (public.is_owner())
with check (public.is_owner());

-- Tidak ada policy DELETE: profil hanya terhapus lewat auth.users.

-- ---------------------------------------------------------------------------
-- 5. CUSTOMERS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.customers to authenticated;

create policy customers_select_staff
on public.customers
for select
to authenticated
using (public.is_staff());

create policy customers_insert_staff
on public.customers
for insert
to authenticated
with check (public.is_staff());

create policy customers_update_staff
on public.customers
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

create policy customers_delete_owner
on public.customers
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 6. DEVICES
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.devices to authenticated;

create policy devices_select_staff
on public.devices
for select
to authenticated
using (public.is_staff());

create policy devices_insert_staff
on public.devices
for insert
to authenticated
with check (public.is_staff());

create policy devices_update_staff
on public.devices
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

create policy devices_delete_owner
on public.devices
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 7. SERVICE ORDERS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.service_orders to authenticated;

create policy service_orders_select_staff
on public.service_orders
for select
to authenticated
using (public.is_staff());

create policy service_orders_insert_staff
on public.service_orders
for insert
to authenticated
with check (public.is_staff());

create policy service_orders_update_staff
on public.service_orders
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

create policy service_orders_delete_owner
on public.service_orders
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 8. SERVICE STATUS HISTORY — append-only
-- ---------------------------------------------------------------------------
grant select, insert on public.service_status_history to authenticated;

create policy service_status_history_select_staff
on public.service_status_history
for select
to authenticated
using (public.is_staff());

create policy service_status_history_insert_staff
on public.service_status_history
for insert
to authenticated
with check (public.is_staff());

-- Tidak ada policy UPDATE/DELETE; trigger juga menolaknya.

-- ---------------------------------------------------------------------------
-- 9. SPAREPARTS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.spareparts to authenticated;

create policy spareparts_select_staff
on public.spareparts
for select
to authenticated
using (public.is_staff());

create policy spareparts_insert_staff
on public.spareparts
for insert
to authenticated
with check (public.is_staff());

create policy spareparts_update_staff
on public.spareparts
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

-- cost_price dianggap data keuangan: hapus hanya owner.
create policy spareparts_delete_owner
on public.spareparts
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 10. STOCK MOVEMENTS — append-only, stok berubah lewat trigger
-- ---------------------------------------------------------------------------
grant select, insert on public.stock_movements to authenticated;

create policy stock_movements_select_staff
on public.stock_movements
for select
to authenticated
using (public.is_staff());

create policy stock_movements_insert_staff
on public.stock_movements
for insert
to authenticated
with check (public.is_staff());

-- Tidak ada policy UPDATE/DELETE; trigger juga menolaknya.

-- ---------------------------------------------------------------------------
-- 11. INVOICES
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.invoices to authenticated;

create policy invoices_select_staff
on public.invoices
for select
to authenticated
using (public.is_staff());

create policy invoices_insert_staff
on public.invoices
for insert
to authenticated
with check (public.is_staff());

create policy invoices_update_staff
on public.invoices
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

create policy invoices_delete_owner
on public.invoices
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 12. INVOICE ITEMS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.invoice_items to authenticated;

create policy invoice_items_select_staff
on public.invoice_items
for select
to authenticated
using (public.is_staff());

create policy invoice_items_insert_staff
on public.invoice_items
for insert
to authenticated
with check (public.is_staff());

create policy invoice_items_update_staff
on public.invoice_items
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

create policy invoice_items_delete_owner
on public.invoice_items
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 13. PAYMENTS
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.payments to authenticated;

create policy payments_select_staff
on public.payments
for select
to authenticated
using (public.is_staff());

create policy payments_insert_staff
on public.payments
for insert
to authenticated
with check (public.is_staff());

-- Koreksi nominal pembayaran hanya owner.
create policy payments_update_owner
on public.payments
for update
to authenticated
using (public.is_owner())
with check (public.is_owner());

create policy payments_delete_owner
on public.payments
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 14. SERVICE WARRANTIES
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.service_warranties to authenticated;

create policy service_warranties_select_staff
on public.service_warranties
for select
to authenticated
using (public.is_staff());

create policy service_warranties_insert_staff
on public.service_warranties
for insert
to authenticated
with check (public.is_staff());

create policy service_warranties_update_staff
on public.service_warranties
for update
to authenticated
using (public.is_staff())
with check (public.is_staff());

create policy service_warranties_delete_owner
on public.service_warranties
for delete
to authenticated
using (public.is_owner());

-- ---------------------------------------------------------------------------
-- 15. TESTIMONIALS — staf boleh baca & moderasi, hapus hanya owner
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on public.testimonials to authenticated;

create policy testimonials_select_staff
on public.testimonials
for select
to authenticated
using (public.is_staff());

create policy testimonials_insert_staff
on public.testimonials
for insert
to authenticated
with check (
  public.is_staff()
  and status = 'menunggu'
  and moderated_by is null
  and moderated_at is null
);

create policy testimonials_update_staff
on public.testimonials
for update
to authenticated
using (public.is_staff())
with check (
  public.is_staff()
  and (
    (status = 'menunggu' and moderated_by is null and moderated_at is null)
    or (
      status in ('disetujui', 'ditolak')
      and moderated_by is not null
      and moderated_at is not null
    )
  )
);

create policy testimonials_delete_owner
on public.testimonials
for delete
to authenticated
using (public.is_owner());

commit;

-- ############################################################################
-- # 003_rename_teknisi_to_admin.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 3: Ganti nama role "teknisi" menjadi "admin"
-- Jalankan SETELAH 002_nexora_rls.sql.
--
-- Akses TIDAK berubah: "admin" tetap staf biasa (setara teknisi sebelumnya),
-- "owner" tetap memegang akses penuh. Yang berubah hanya label role.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Ganti nilai enum. Baris profiles yang sudah ada ikut berubah otomatis,
--    begitu juga default kolom profiles.role.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (
    select 1
    from pg_enum e
    join pg_type t on t.oid = e.enumtypid
    join pg_namespace n on n.oid = t.typnamespace
    where n.nspname = 'public'
      and t.typname = 'staff_role'
      and e.enumlabel = 'teknisi'
  ) then
    alter type public.staff_role rename value 'teknisi' to 'admin';
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- 2. Trigger pembuatan user baru harus memakai label baru. Kalau masih
--    memakai 'teknisi', insert akan gagal setelah enum diubah.
-- ---------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', ''),
    'admin'
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

commit;

-- ############################################################################
-- # 004_sparepart_costs.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 4: Pisahkan harga modal sparepart (khusus owner)
-- Jalankan SETELAH 003_rename_teknisi_to_admin.sql.
--
-- Sebelumnya cost_price ada di public.spareparts dan bisa dibaca semua staf.
-- Sekarang dipindah ke tabel sendiri dengan RLS owner-only, sehingga admin
-- tidak bisa melihatnya sama sekali — termasuk lewat REST API langsung.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Tabel harga modal, hanya boleh diakses owner.
-- ---------------------------------------------------------------------------
create table public.sparepart_costs (
  sparepart_id uuid primary key references public.spareparts (id) on delete cascade,
  cost_price bigint not null default 0,
  updated_at timestamptz not null default now(),
  constraint sparepart_costs_cost_non_negative check (cost_price >= 0)
);

create trigger sparepart_costs_set_updated_at
before update on public.sparepart_costs
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Pindahkan data yang sudah ada, lalu hapus kolom lama.
-- ---------------------------------------------------------------------------
insert into public.sparepart_costs (sparepart_id, cost_price)
select id, cost_price
from public.spareparts
on conflict (sparepart_id) do nothing;

alter table public.spareparts drop column cost_price;

-- ---------------------------------------------------------------------------
-- 3. RLS: anon tidak boleh, staf biasa tidak boleh, owner penuh.
-- ---------------------------------------------------------------------------
alter table public.sparepart_costs enable row level security;
revoke all on public.sparepart_costs from anon;
grant select, insert, update, delete on public.sparepart_costs to authenticated;

create policy sparepart_costs_owner_all
on public.sparepart_costs
for all
to authenticated
using (public.is_owner())
with check (public.is_owner());

-- Segarkan cache skema PostgREST agar kolom/tabel baru langsung dikenali.
notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 005_status_flow_and_stock.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 5: alur status berurutan + potong stok otomatis
-- Jalankan SETELAH 004_sparepart_costs.sql.
--
-- Perubahan:
--   1. Trigger transisi status order dan invoice (tidak bisa meloncat).
--   2. Batal order hanya owner.
--   3. Konsistensi status invoice dengan jumlah pembayaran.
--   4. Pembayaran hanya boleh dicatat setelah invoice terkirim.
--   5. Item invoice memakai sparepart otomatis memotong/mengembalikan stok.
--   6. Normalisasi data invoice lama yang tidak konsisten.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. ORDER: transisi berurutan
-- ---------------------------------------------------------------------------
create or replace function public.enforce_service_status_transition()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_allowed text[];
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  v_allowed := case old.status
    when 'masuk' then array['diagnosa', 'batal']
    when 'diagnosa' then array['menunggu_persetujuan', 'dikerjakan', 'batal']
    when 'menunggu_persetujuan' then array['dikerjakan', 'batal']
    when 'dikerjakan' then array['menunggu_sparepart', 'selesai', 'batal']
    when 'menunggu_sparepart' then array['dikerjakan', 'batal']
    when 'selesai' then array['diambil']
    else array[]::text[]
  end;

  if not (new.status::text = any (v_allowed)) then
    raise exception 'TRANSISI_STATUS_TIDAK_VALID: % ke %', old.status, new.status
      using errcode = '22023';
  end if;

  if new.status = 'batal' and not public.is_owner() then
    raise exception 'BATAL_ORDER_KHUSUS_OWNER' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists service_orders_status_flow on public.service_orders;
create trigger service_orders_status_flow
before update of status on public.service_orders
for each row execute function public.enforce_service_status_transition();

-- ---------------------------------------------------------------------------
-- 2. INVOICE: transisi + konsistensi pembayaran
-- ---------------------------------------------------------------------------
create or replace function public.enforce_invoice_status_transition()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_allowed text[];
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  v_allowed := case old.status
    when 'draft' then array['terkirim', 'lunas', 'batal']
    when 'terkirim' then array['lunas', 'batal']
    when 'lunas' then array['terkirim']
    else array[]::text[]
  end;

  if not (new.status::text = any (v_allowed)) then
    raise exception 'TRANSISI_STATUS_TIDAK_VALID: % ke %', old.status, new.status
      using errcode = '22023';
  end if;

  if new.status = 'batal' and not public.is_owner() then
    raise exception 'BATAL_INVOICE_KHUSUS_OWNER' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists invoices_status_flow on public.invoices;
create trigger invoices_status_flow
before update of status on public.invoices
for each row execute function public.enforce_invoice_status_transition();

-- Nama diawali zz agar berjalan setelah invoices_set_total menghitung ulang
-- total_amount pada statement yang sama.
create or replace function public.enforce_invoice_status_consistency()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if new.status = 'draft' and new.paid_amount <> 0 then
    raise exception 'INVOICE_DRAFT_TIDAK_BOLEH_PUNYA_PEMBAYARAN'
      using errcode = '22023';
  end if;

  if new.status = 'terkirim'
     and new.total_amount > 0
     and new.paid_amount >= new.total_amount then
    raise exception 'INVOICE_TERKIRIM_SUDAH_LUNAS' using errcode = '22023';
  end if;

  if new.status = 'lunas'
     and (new.total_amount <= 0 or new.paid_amount < new.total_amount) then
    raise exception 'INVOICE_LUNAS_BELUM_DIBAYAR_PENUH' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists zz_invoices_status_consistency on public.invoices;
create trigger zz_invoices_status_consistency
before update of status, paid_amount, total_amount, subtotal, discount_amount
on public.invoices
for each row execute function public.enforce_invoice_status_consistency();

-- Pembayaran hanya untuk invoice yang sudah dikirim.
create or replace function public.guard_payment_invoice_status()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_status public.invoice_status;
begin
  select status into v_status
  from public.invoices
  where id = new.invoice_id;

  if v_status is distinct from 'terkirim' then
    raise exception 'INVOICE_BELUM_TERKIRIM' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists payments_require_sent_invoice on public.payments;
create trigger payments_require_sent_invoice
before insert on public.payments
for each row execute function public.guard_payment_invoice_status();

-- ---------------------------------------------------------------------------
-- 3. STOK OTOMATIS DARI ITEM INVOICE
-- ---------------------------------------------------------------------------
alter table public.stock_movements
  add column if not exists invoice_item_id uuid;

create index if not exists stock_movements_invoice_item_idx
  on public.stock_movements (invoice_item_id);

create or replace function public.apply_invoice_item_stock()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_order_id uuid;
  v_invoice_number text;
begin
  if tg_op = 'INSERT' then
    if new.sparepart_id is null then
      return new;
    end if;

    select order_id, invoice_number
      into v_order_id, v_invoice_number
    from public.invoices
    where id = new.invoice_id;

    insert into public.stock_movements
      (sparepart_id, movement_type, quantity, order_id, invoice_item_id, note, created_by)
    values
      (new.sparepart_id, 'keluar', new.quantity, v_order_id, new.id,
       'Pemakaian item invoice ' || coalesce(v_invoice_number, ''), auth.uid());

    return new;
  end if;

  if tg_op = 'UPDATE' then
    if old.sparepart_id is not distinct from new.sparepart_id
       and old.quantity = new.quantity then
      return new;
    end if;

    select order_id, invoice_number
      into v_order_id, v_invoice_number
    from public.invoices
    where id = new.invoice_id;

    if old.sparepart_id is not null then
      insert into public.stock_movements
        (sparepart_id, movement_type, quantity, order_id, invoice_item_id, note, created_by)
      values
        (old.sparepart_id, 'masuk', old.quantity, v_order_id, old.id,
         'Koreksi item invoice ' || coalesce(v_invoice_number, ''), auth.uid());
    end if;

    if new.sparepart_id is not null then
      insert into public.stock_movements
        (sparepart_id, movement_type, quantity, order_id, invoice_item_id, note, created_by)
      values
        (new.sparepart_id, 'keluar', new.quantity, v_order_id, new.id,
         'Pemakaian item invoice ' || coalesce(v_invoice_number, ''), auth.uid());
    end if;

    return new;
  end if;

  -- DELETE: kembalikan stok. Parent invoice mungkin sudah dihapus (cascade),
  -- jadi nomor invoice boleh kosong.
  if old.sparepart_id is null then
    return old;
  end if;

  select order_id, invoice_number
    into v_order_id, v_invoice_number
  from public.invoices
  where id = old.invoice_id;

  insert into public.stock_movements
    (sparepart_id, movement_type, quantity, order_id, invoice_item_id, note, created_by)
  values
    (old.sparepart_id, 'masuk', old.quantity, v_order_id, old.id,
     'Pengembalian item invoice ' || coalesce(v_invoice_number, ''), auth.uid());

  return old;
end;
$$;

drop trigger if exists invoice_items_stock on public.invoice_items;
create trigger invoice_items_stock
after insert or update or delete on public.invoice_items
for each row execute function public.apply_invoice_item_stock();

-- Item invoice pada invoice batal tidak boleh diubah.
create or replace function public.guard_invoice_item_mutable()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_status public.invoice_status;
begin
  select status into v_status
  from public.invoices
  where id = coalesce(new.invoice_id, old.invoice_id);

  if v_status = 'batal' then
    raise exception 'INVOICE_BATAL_TIDAK_BOLEH_DIUBAH' using errcode = '22023';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists invoice_items_mutable on public.invoice_items;
create trigger invoice_items_mutable
before insert or update on public.invoice_items
for each row execute function public.guard_invoice_item_mutable();

-- ---------------------------------------------------------------------------
-- 4. NORMALISASI DATA LAMA
-- ---------------------------------------------------------------------------
update public.invoices
set status = 'terkirim'
where status = 'lunas'
  and (total_amount = 0 or paid_amount < total_amount);

update public.invoices
set status = 'terkirim'
where status = 'draft'
  and paid_amount > 0;

update public.invoices
set status = 'lunas'
where status in ('draft', 'terkirim')
  and total_amount > 0
  and paid_amount >= total_amount;

commit;

-- ############################################################################
-- # 006_staff_permissions.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 6: izin staf per modul
-- Jalankan SETELAH 005_status_flow_and_stock.sql.
--
-- Owner selalu penuh. Staf admin memakai baris staff_permissions per modul.
-- Modul "staf" tidak ada di daftar: halaman Staf tetap owner-only.
-- =============================================================================

begin;

create table if not exists public.staff_permissions (
  profile_id uuid not null references public.profiles (id) on delete cascade,
  module text not null check (module in (
    'dashboard', 'orders', 'customers', 'devices',
    'invoices', 'spareparts', 'warranties', 'testimonials'
  )),
  can_view boolean not null default false,
  can_manage boolean not null default false,
  can_delete boolean not null default false,
  can_view_cost boolean not null default false,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null,
  primary key (profile_id, module)
);

alter table public.staff_permissions enable row level security;

grant select, insert, update, delete on public.staff_permissions to authenticated;

drop policy if exists staff_permissions_select on public.staff_permissions;
create policy staff_permissions_select
on public.staff_permissions
for select
to authenticated
using (profile_id = auth.uid() or public.is_owner());

drop policy if exists staff_permissions_owner_write on public.staff_permissions;
create policy staff_permissions_owner_write
on public.staff_permissions
for all
to authenticated
using (public.is_owner())
with check (public.is_owner());

create or replace function public.has_permission(p_module text, p_action text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select case
    when public.current_user_role() = 'owner' then true
    when public.current_user_role() is null then false
    else exists (
      select 1
      from public.staff_permissions sp
      where sp.profile_id = auth.uid()
        and sp.module = p_module
        and case p_action
          when 'view' then sp.can_view
          when 'manage' then sp.can_manage and sp.can_view
          when 'delete' then sp.can_delete and sp.can_view
          else false
        end
    )
  end;
$$;

create or replace function public.can_view_costs()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select public.current_user_role() = 'owner'
    or exists (
      select 1
      from public.staff_permissions sp
      where sp.profile_id = auth.uid()
        and sp.module = 'spareparts'
        and sp.can_view_cost
        and sp.can_view
    );
$$;

grant execute on function public.has_permission(text, text) to authenticated;
grant execute on function public.can_view_costs() to authenticated;

-- ---------------------------------------------------------------------------
-- Ganti policy tulis: dari "semua staf" menjadi izin modul.
-- SELECT tetap is_staff() agar join antar tabel tidak rusak.
-- ---------------------------------------------------------------------------

-- customers
drop policy if exists customers_insert_staff on public.customers;
create policy customers_insert_staff on public.customers for insert to authenticated
with check (public.has_permission('customers', 'manage'));
drop policy if exists customers_update_staff on public.customers;
create policy customers_update_staff on public.customers for update to authenticated
using (public.has_permission('customers', 'manage'))
with check (public.has_permission('customers', 'manage'));
drop policy if exists customers_delete_owner on public.customers;
create policy customers_delete_owner on public.customers for delete to authenticated
using (public.is_owner() or public.has_permission('customers', 'delete'));

-- devices
drop policy if exists devices_insert_staff on public.devices;
create policy devices_insert_staff on public.devices for insert to authenticated
with check (public.has_permission('devices', 'manage'));
drop policy if exists devices_update_staff on public.devices;
create policy devices_update_staff on public.devices for update to authenticated
using (public.has_permission('devices', 'manage'))
with check (public.has_permission('devices', 'manage'));
drop policy if exists devices_delete_owner on public.devices;
create policy devices_delete_owner on public.devices for delete to authenticated
using (public.is_owner() or public.has_permission('devices', 'delete'));

-- service_orders
drop policy if exists service_orders_insert_staff on public.service_orders;
create policy service_orders_insert_staff on public.service_orders for insert to authenticated
with check (public.has_permission('orders', 'manage'));
drop policy if exists service_orders_update_staff on public.service_orders;
create policy service_orders_update_staff on public.service_orders for update to authenticated
using (public.has_permission('orders', 'manage'))
with check (public.has_permission('orders', 'manage'));
drop policy if exists service_orders_delete_owner on public.service_orders;
create policy service_orders_delete_owner on public.service_orders for delete to authenticated
using (public.is_owner() or public.has_permission('orders', 'delete'));

-- service_status_history
drop policy if exists service_status_history_insert_staff on public.service_status_history;
create policy service_status_history_insert_staff on public.service_status_history for insert to authenticated
with check (public.has_permission('orders', 'manage'));

-- spareparts
drop policy if exists spareparts_insert_staff on public.spareparts;
create policy spareparts_insert_staff on public.spareparts for insert to authenticated
with check (public.has_permission('spareparts', 'manage'));
drop policy if exists spareparts_update_staff on public.spareparts;
create policy spareparts_update_staff on public.spareparts for update to authenticated
using (public.has_permission('spareparts', 'manage'))
with check (public.has_permission('spareparts', 'manage'));
drop policy if exists spareparts_delete_owner on public.spareparts;
create policy spareparts_delete_owner on public.spareparts for delete to authenticated
using (public.is_owner() or public.has_permission('spareparts', 'delete'));

-- stock_movements
drop policy if exists stock_movements_insert_staff on public.stock_movements;
create policy stock_movements_insert_staff on public.stock_movements for insert to authenticated
with check (public.has_permission('spareparts', 'manage'));

-- invoices
drop policy if exists invoices_insert_staff on public.invoices;
create policy invoices_insert_staff on public.invoices for insert to authenticated
with check (public.has_permission('invoices', 'manage'));
drop policy if exists invoices_update_staff on public.invoices;
create policy invoices_update_staff on public.invoices for update to authenticated
using (public.has_permission('invoices', 'manage'))
with check (public.has_permission('invoices', 'manage'));
drop policy if exists invoices_delete_owner on public.invoices;
create policy invoices_delete_owner on public.invoices for delete to authenticated
using (public.is_owner() or public.has_permission('invoices', 'delete'));

-- invoice_items
drop policy if exists invoice_items_insert_staff on public.invoice_items;
create policy invoice_items_insert_staff on public.invoice_items for insert to authenticated
with check (public.has_permission('invoices', 'manage'));
drop policy if exists invoice_items_update_staff on public.invoice_items;
create policy invoice_items_update_staff on public.invoice_items for update to authenticated
using (public.has_permission('invoices', 'manage'))
with check (public.has_permission('invoices', 'manage'));
drop policy if exists invoice_items_delete_owner on public.invoice_items;
create policy invoice_items_delete_owner on public.invoice_items for delete to authenticated
using (public.is_owner() or public.has_permission('invoices', 'delete'));

-- payments (insert ikut izin invoice; update/hapus tetap owner)
drop policy if exists payments_insert_staff on public.payments;
create policy payments_insert_staff on public.payments for insert to authenticated
with check (public.has_permission('invoices', 'manage'));

-- service_warranties
drop policy if exists service_warranties_insert_staff on public.service_warranties;
create policy service_warranties_insert_staff on public.service_warranties for insert to authenticated
with check (public.has_permission('warranties', 'manage'));
drop policy if exists service_warranties_update_staff on public.service_warranties;
create policy service_warranties_update_staff on public.service_warranties for update to authenticated
using (public.has_permission('warranties', 'manage'))
with check (public.has_permission('warranties', 'manage'));
drop policy if exists service_warranties_delete_owner on public.service_warranties;
create policy service_warranties_delete_owner on public.service_warranties for delete to authenticated
using (public.is_owner() or public.has_permission('warranties', 'delete'));

-- testimonials
drop policy if exists testimonials_insert_staff on public.testimonials;
create policy testimonials_insert_staff on public.testimonials for insert to authenticated
with check (
  public.has_permission('testimonials', 'manage')
  and status = 'menunggu'
  and moderated_by is null
  and moderated_at is null
);
drop policy if exists testimonials_update_staff on public.testimonials;
create policy testimonials_update_staff on public.testimonials for update to authenticated
using (public.has_permission('testimonials', 'manage'))
with check (
  public.has_permission('testimonials', 'manage')
  and (
    (status = 'menunggu' and moderated_by is null and moderated_at is null)
    or (
      status in ('disetujui', 'ditolak')
      and moderated_by is not null
      and moderated_at is not null
    )
  )
);
drop policy if exists testimonials_delete_owner on public.testimonials;
create policy testimonials_delete_owner on public.testimonials for delete to authenticated
using (public.is_owner() or public.has_permission('testimonials', 'delete'));

-- ---------------------------------------------------------------------------
-- Backfill: staf lama tetap punya akses seperti sebelumnya.
-- view + manage semua modul, tanpa hapus, tanpa harga modal.
-- ---------------------------------------------------------------------------
insert into public.staff_permissions
  (profile_id, module, can_view, can_manage, can_delete, can_view_cost)
select
  p.id,
  m.module,
  true,
  true,
  false,
  false
from public.profiles p
cross join unnest(array[
  'dashboard', 'orders', 'customers', 'devices',
  'invoices', 'spareparts', 'warranties', 'testimonials'
]) as m(module)
where p.role = 'admin'
  and p.is_active
on conflict (profile_id, module) do nothing;

commit;

-- ############################################################################
-- # 007_ticket_code_format.sql
-- ############################################################################

begin;

-- Token 4 karakter dari RNG kuat PostgreSQL (gen_random_uuid), tanpa huruf/angka ambigu.
create or replace function public.ticket_token()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_hex text := replace(gen_random_uuid()::text, '-', '');
  v_token text := '';
  i int;
  b int;
begin
  for i in 0..3 loop
    b := ('x' || substr(v_hex, 25 + i * 2, 2))::bit(8)::int;
    v_token := v_token || substr(v_alphabet, (b % 32) + 1, 1);
  end loop;
  return v_token;
end;
$$;

revoke all on function public.ticket_token() from public, anon, authenticated;

-- Format baru: NXD-YYMM-XXX-YYYY (periode Asia/Jakarta).
create or replace function public.next_ticket_number()
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period text := to_char((now() at time zone 'Asia/Jakarta'), 'YYMM');
  v_seq bigint;
begin
  v_seq := public.next_counter('ticket:' || v_period);
  if v_seq > 999 then
    raise exception 'TICKET_SEQUENCE_EXHAUSTED' using errcode = '22003';
  end if;
  return 'NXD-' || v_period || '-' || lpad(v_seq::text, 3, '0')
    || '-' || public.ticket_token();
end;
$$;

-- Tiket lama berformat NXD-YYMM-XXXX tetap valid.
alter table public.service_orders
  drop constraint service_orders_ticket_format;

alter table public.service_orders
  add constraint service_orders_ticket_format
  check (
    ticket_number ~ '^NXD-[0-9]{4}-(?:[0-9]{4,}|[0-9]{3,}-[A-HJ-NP-Z2-9]{4})$'
  );

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 008_staff_role_technician.sql
-- ############################################################################

begin;

-- Nilai enum baru tidak boleh dipakai di transaksi yang sama.
alter type public.staff_role add value if not exists 'teknisi';

commit;

-- ############################################################################
-- # 009_technician_assignment.sql
-- ############################################################################

begin;

alter table public.service_orders
  add column if not exists assigned_technician_id uuid
  references public.profiles (id) on delete set null;

create index if not exists service_orders_technician_idx
  on public.service_orders (assigned_technician_id);

create or replace function public.is_admin_or_owner()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select public.current_user_role() in ('owner', 'admin');
$$;
grant execute on function public.is_admin_or_owner() to authenticated;

-- Profil: admin/owner boleh membaca nama staf untuk penugasan.
drop policy if exists profiles_select_self_or_owner on public.profiles;
create policy profiles_select_self_or_owner on public.profiles
for select to authenticated
using (id = auth.uid() or public.is_admin_or_owner());

-- Order: teknisi hanya yang ditugaskan.
drop policy if exists service_orders_select_staff on public.service_orders;
create policy service_orders_select_staff on public.service_orders
for select to authenticated
using (
  public.has_permission('orders', 'view')
  and (
    public.is_admin_or_owner()
    or assigned_technician_id = auth.uid()
  )
);

drop policy if exists service_orders_insert_staff on public.service_orders;
create policy service_orders_insert_staff on public.service_orders
for insert to authenticated
with check (
  public.is_admin_or_owner()
  and public.has_permission('orders', 'manage')
);

drop policy if exists service_orders_update_staff on public.service_orders;
create policy service_orders_update_staff on public.service_orders
for update to authenticated
using (
  public.has_permission('orders', 'manage')
  and (public.is_admin_or_owner() or assigned_technician_id = auth.uid())
)
with check (
  public.has_permission('orders', 'manage')
  and (public.is_admin_or_owner() or assigned_technician_id = auth.uid())
);

-- Histori: ikut cakupan order.
drop policy if exists service_status_history_select_staff on public.service_status_history;
create policy service_status_history_select_staff on public.service_status_history
for select to authenticated
using (
  public.has_permission('orders', 'view')
  and exists (
    select 1 from public.service_orders so
    where so.id = service_status_history.order_id
      and (public.is_admin_or_owner() or so.assigned_technician_id = auth.uid())
  )
);

-- Pelanggan & perangkat: teknisi hanya yang terkait order-nya.
drop policy if exists customers_select_staff on public.customers;
create policy customers_select_staff on public.customers
for select to authenticated
using (
  public.has_permission('customers', 'view')
  and (
    public.is_admin_or_owner()
    or exists (
      select 1 from public.service_orders so
      where so.customer_id = customers.id
        and so.assigned_technician_id = auth.uid()
    )
  )
);

drop policy if exists devices_select_staff on public.devices;
create policy devices_select_staff on public.devices
for select to authenticated
using (
  public.has_permission('devices', 'view')
  and (
    public.is_admin_or_owner()
    or exists (
      select 1 from public.service_orders so
      where so.device_id = devices.id
        and so.assigned_technician_id = auth.uid()
    )
  )
);

drop policy if exists service_warranties_select_staff on public.service_warranties;
create policy service_warranties_select_staff on public.service_warranties
for select to authenticated
using (
  public.has_permission('warranties', 'view')
  and (
    public.is_admin_or_owner()
    or exists (
      select 1 from public.service_orders so
      where so.id = service_warranties.order_id
        and so.assigned_technician_id = auth.uid()
    )
  )
);

-- Tabel sensitif: ikut izin modul, bukan sekadar staf.
drop policy if exists invoices_select_staff on public.invoices;
create policy invoices_select_staff on public.invoices
for select to authenticated
using (public.has_permission('invoices', 'view'));

drop policy if exists invoice_items_select_staff on public.invoice_items;
create policy invoice_items_select_staff on public.invoice_items
for select to authenticated
using (public.has_permission('invoices', 'view'));

drop policy if exists payments_select_staff on public.payments;
create policy payments_select_staff on public.payments
for select to authenticated
using (public.has_permission('invoices', 'view'));

drop policy if exists spareparts_select_staff on public.spareparts;
create policy spareparts_select_staff on public.spareparts
for select to authenticated
using (public.has_permission('spareparts', 'view'));

drop policy if exists stock_movements_select_staff on public.stock_movements;
create policy stock_movements_select_staff on public.stock_movements
for select to authenticated
using (public.has_permission('spareparts', 'view'));

drop policy if exists testimonials_select_staff on public.testimonials;
create policy testimonials_select_staff on public.testimonials
for select to authenticated
using (public.has_permission('testimonials', 'view'));

-- Teknisi tidak boleh mengubah identitas order/biaya/penugasan.
create or replace function public.guard_order_technician_update()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if public.current_user_role() = 'teknisi' then
    if new.assigned_technician_id is distinct from old.assigned_technician_id
      or new.customer_id is distinct from old.customer_id
      or new.device_id is distinct from old.device_id
      or new.complaint is distinct from old.complaint
      or new.total_amount is distinct from old.total_amount then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists service_orders_guard_technician on public.service_orders;
create trigger service_orders_guard_technician
before update on public.service_orders
for each row execute function public.guard_order_technician_update();

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 010_shared_rate_limit.sql
-- ############################################################################

begin;

-- Disimpan di database supaya batas berlaku di semua instance server.
create table if not exists public.rate_limits (
  key text primary key,
  count integer not null default 0 check (count >= 0),
  reset_at timestamptz not null
);
create index if not exists rate_limits_reset_idx on public.rate_limits (reset_at);

alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_ms integer
)
returns table (allowed boolean, retry_after_seconds integer)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_count integer;
  v_reset timestamptz;
begin
  insert into public.rate_limits as r (key, count, reset_at)
  values (p_key, 1, now() + make_interval(secs => p_window_ms / 1000.0))
  on conflict (key) do update
    set count = case when r.reset_at <= now() then 1 else r.count + 1 end,
        reset_at = case
          when r.reset_at <= now() then now() + make_interval(secs => p_window_ms / 1000.0)
          else r.reset_at
        end
  returning r.count, r.reset_at into v_count, v_reset;

  -- Bersihkan baris kedaluwarsa sesekali tanpa job terjadwal.
  if random() < 0.01 then
    delete from public.rate_limits where reset_at < now() - interval '1 hour';
  end if;

  return query
    select
      v_count <= p_limit,
      greatest(0, ceil(extract(epoch from (v_reset - now())))::int);
end;
$$;

grant execute on function public.consume_rate_limit(text, integer, integer)
  to anon, authenticated;

commit;

-- ############################################################################
-- # 011_audit_log.sql
-- ############################################################################

begin;

create table if not exists public.audit_logs (
  id bigint generated always as identity primary key,
  actor_id uuid default auth.uid() references public.profiles (id) on delete set null,
  action text not null,
  entity text not null,
  entity_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);

alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from anon;
grant select, insert on public.audit_logs to authenticated;

create policy audit_logs_select_owner on public.audit_logs
for select to authenticated using (public.is_owner());

create policy audit_logs_insert_staff on public.audit_logs
for insert to authenticated with check (actor_id = auth.uid());

-- Perubahan status order otomatis tercatat.
create or replace function public.audit_order_status()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status then
    insert into public.audit_logs (actor_id, action, entity, entity_id, metadata)
    values (
      auth.uid(),
      'order.status',
      'service_orders',
      new.id::text,
      jsonb_build_object('from', old.status, 'to', new.status)
    );
  end if;
  return new;
end;
$$;

drop trigger if exists service_orders_audit_status on public.service_orders;
create trigger service_orders_audit_status
after update of status on public.service_orders
for each row execute function public.audit_order_status();

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 012_order_equipment.sql
-- ############################################################################

begin;

alter table public.service_orders
  add column if not exists equipment jsonb not null default '[]'::jsonb;

alter table public.service_orders
  drop constraint if exists service_orders_equipment_shape;
alter table public.service_orders
  add constraint service_orders_equipment_shape
  check (jsonb_typeof(equipment) = 'array' and jsonb_array_length(equipment) <= 10);

-- Teknisi tidak boleh mengubah daftar bawaan.
create or replace function public.guard_order_technician_update()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  if public.current_user_role() = 'teknisi' then
    if new.assigned_technician_id is distinct from old.assigned_technician_id
      or new.customer_id is distinct from old.customer_id
      or new.device_id is distinct from old.device_id
      or new.complaint is distinct from old.complaint
      or new.total_amount is distinct from old.total_amount
      or new.equipment is distinct from old.equipment then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 013_service_photos.sql
-- ############################################################################

begin;

create table if not exists public.service_attachments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.service_orders (id) on delete cascade,
  kind text not null check (kind in ('before', 'after')),
  storage_path text not null unique,
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint service_attachments_path_shape
    check (storage_path like order_id::text || '/' || kind || '/%')
);

create index if not exists service_attachments_order_idx
  on public.service_attachments (order_id);

alter table public.service_attachments enable row level security;
revoke all on public.service_attachments from anon;
grant select, insert, delete on public.service_attachments to authenticated;

drop policy if exists service_attachments_select_staff on public.service_attachments;
create policy service_attachments_select_staff on public.service_attachments
for select to authenticated
using (
  public.has_permission('orders', 'view')
  and exists (
    select 1 from public.service_orders so
    where so.id = service_attachments.order_id
      and (public.is_admin_or_owner() or so.assigned_technician_id = auth.uid())
  )
);

drop policy if exists service_attachments_insert_staff on public.service_attachments;
create policy service_attachments_insert_staff on public.service_attachments
for insert to authenticated
with check (
  public.has_permission('orders', 'manage')
  and exists (
    select 1 from public.service_orders so
    where so.id = service_attachments.order_id
      and (public.is_admin_or_owner() or so.assigned_technician_id = auth.uid())
  )
);

drop policy if exists service_attachments_delete_admin on public.service_attachments;
create policy service_attachments_delete_admin on public.service_attachments
for delete to authenticated
using (public.has_permission('orders', 'manage') and public.is_admin_or_owner());

-- Bucket privat; berkas diunggah lewat Route Handler dengan sesi staf.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'service-photos',
  'service-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists service_photos_select_staff on storage.objects;
create policy service_photos_select_staff on storage.objects
for select to authenticated
using (
  bucket_id = 'service-photos'
  and exists (
    select 1 from public.service_attachments a
    join public.service_orders so on so.id = a.order_id
    where a.storage_path = storage.objects.name
      and public.has_permission('orders', 'view')
      and (public.is_admin_or_owner() or so.assigned_technician_id = auth.uid())
  )
);

drop policy if exists service_photos_insert_staff on storage.objects;
create policy service_photos_insert_staff on storage.objects
for insert to authenticated
with check (
  bucket_id = 'service-photos'
  and public.has_permission('orders', 'manage')
  and exists (
    select 1 from public.service_orders so
    where so.id::text = split_part(storage.objects.name, '/', 1)
      and (public.is_admin_or_owner() or so.assigned_technician_id = auth.uid())
  )
);

drop policy if exists service_photos_delete_admin on storage.objects;
create policy service_photos_delete_admin on storage.objects
for delete to authenticated
using (
  bucket_id = 'service-photos'
  and public.has_permission('orders', 'manage')
  and public.is_admin_or_owner()
);

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 014_warranty_on_pickup.sql
-- ############################################################################

begin;

-- Ganti fungsi status: penyerahan unit wajib menyertakan durasi garansi dan
-- hanya boleh dilakukan owner/admin. Garansi dibuat di transaksi yang sama.
drop function if exists public.change_order_status(uuid, public.service_status, text);

create function public.change_order_status(
  p_order_id uuid,
  p_new_status public.service_status,
  p_note text default null,
  p_warranty_days integer default null,
  p_warranty_terms text default null
)
returns public.service_orders
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_row public.service_orders;
begin
  select status into v_old_status
  from public.service_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_old_status = p_new_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '22023';
  end if;

  if p_new_status = 'diambil' then
    if public.current_user_role() = 'teknisi' then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;
    if p_warranty_days is null or p_warranty_days < 1 or p_warranty_days > 3650 then
      raise exception 'WARRANTY_DURATION_REQUIRED' using errcode = '22023';
    end if;
  end if;

  update public.service_orders
  set status = p_new_status,
      started_at = case
        when p_new_status = 'dikerjakan' and started_at is null then now()
        else started_at
      end,
      completed_at = case
        when p_new_status = 'selesai' and completed_at is null then now()
        else completed_at
      end,
      picked_up_at = case
        when p_new_status = 'diambil' and picked_up_at is null then now()
        else picked_up_at
      end
  where id = p_order_id
  returning * into v_row;

  insert into public.service_status_history
    (order_id, from_status, to_status, note, changed_by)
  values
    (p_order_id, v_old_status, p_new_status, p_note, auth.uid());

  if p_new_status = 'diambil' then
    insert into public.service_warranties
      (order_id, duration_days, starts_at, terms, created_by)
    values
      (p_order_id, p_warranty_days, v_row.picked_up_at, p_warranty_terms, auth.uid())
    on conflict (order_id) do nothing;
  end if;

  return v_row;
end;
$$;

revoke all on function public.change_order_status(
  uuid, public.service_status, text, integer, text
) from public, anon;
grant execute on function public.change_order_status(
  uuid, public.service_status, text, integer, text
) to authenticated;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 015_service_bookings.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 15: booking publik
-- Jalankan SETELAH 014_warranty_on_pickup.sql.
--
-- Booking adalah permintaan sebelum unit diterima; belum menjadi order servis.
-- Konversi booking → order dilakukan staf dan mengisi order_id.
-- =============================================================================

begin;

create table if not exists public.service_bookings (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  full_name text not null,
  phone text not null,
  device_type public.device_type not null,
  brand text,
  model text,
  complaint text not null,
  method text not null check (method in ('datang', 'panggil', 'jemput')),
  status text not null default 'baru'
    check (status in ('baru', 'dikonfirmasi', 'dijadwalkan', 'dibatalkan')),
  note text,
  order_id uuid unique references public.service_orders (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_bookings_name_length
    check (char_length(btrim(full_name)) between 2 and 80),
  constraint service_bookings_phone_format
    check (phone ~ '^[0-9]{8,15}$'),
  constraint service_bookings_complaint_length
    check (char_length(btrim(complaint)) between 10 and 2000)
);

create index if not exists service_bookings_status_idx
  on public.service_bookings (status, created_at desc);

-- Referensi publik BKG-YYMM-XXX; counter terpisah dari tiket servis.
create or replace function public.set_booking_reference()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_period text := to_char(now() at time zone 'Asia/Jakarta', 'YYMM');
  v_seq bigint;
begin
  if new.reference is not null then
    return new;
  end if;

  v_seq := public.next_counter('booking:' || v_period);
  new.reference := 'BKG-' || v_period || '-' || lpad(v_seq::text, 3, '0');
  return new;
end;
$$;

drop trigger if exists service_bookings_set_reference on public.service_bookings;
create trigger service_bookings_set_reference
before insert on public.service_bookings
for each row execute function public.set_booking_reference();

drop trigger if exists service_bookings_set_updated_at on public.service_bookings;
create trigger service_bookings_set_updated_at
before update on public.service_bookings
for each row execute function public.set_updated_at();

alter table public.service_bookings enable row level security;

-- Pengunjung hanya bisa menulis lewat Route Handler (service role).
revoke all on public.service_bookings from anon;
grant select, insert, update, delete on public.service_bookings to authenticated;

drop policy if exists service_bookings_select_staff on public.service_bookings;
create policy service_bookings_select_staff
on public.service_bookings
for select
to authenticated
using (public.has_permission('bookings', 'view'));

drop policy if exists service_bookings_insert_staff on public.service_bookings;
create policy service_bookings_insert_staff
on public.service_bookings
for insert
to authenticated
with check (public.has_permission('bookings', 'manage'));

drop policy if exists service_bookings_update_staff on public.service_bookings;
create policy service_bookings_update_staff
on public.service_bookings
for update
to authenticated
using (public.has_permission('bookings', 'manage'))
with check (public.has_permission('bookings', 'manage'));

drop policy if exists service_bookings_delete_staff on public.service_bookings;
create policy service_bookings_delete_staff
on public.service_bookings
for delete
to authenticated
using (public.is_owner() or public.has_permission('bookings', 'delete'));

-- Daftarkan modul izin baru.
alter table public.staff_permissions
  drop constraint if exists staff_permissions_module_check;
alter table public.staff_permissions
  add constraint staff_permissions_module_check
  check (module in (
    'dashboard', 'orders', 'customers', 'devices',
    'invoices', 'spareparts', 'warranties', 'testimonials', 'bookings'
  ));

-- Staf admin yang sudah ada: beri akses booking, sama dengan preset
-- operasional. Owner bisa mencabutnya lewat halaman Staf.
insert into public.staff_permissions (
  profile_id, module, can_view, can_manage, can_delete, can_view_cost
)
select p.id, 'bookings', true, true, false, false
from public.profiles p
where p.role = 'admin'
  and p.is_active
on conflict (profile_id, module) do nothing;

commit;

-- ############################################################################
-- # 016_report_integrity.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 16: integritas laporan
-- Jalankan SETELAH 015_service_bookings.sql.
--
-- 1. Modal sparepart dikunci saat item invoice dibuat (snapshot), bukan
--    dihitung ulang dari harga modal yang berlaku sekarang.
-- 2. Konversi booking → tiket dalam satu transaksi, agar dua staf yang
--    mengonversi bersamaan tidak menghasilkan dua order.
-- 3. Indeks untuk filter laporan bulanan.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Snapshot modal per item invoice
-- ---------------------------------------------------------------------------
alter table public.invoice_items
  add column if not exists unit_cost bigint;

alter table public.invoice_items
  drop constraint if exists invoice_items_unit_cost_non_negative;
alter table public.invoice_items
  add constraint invoice_items_unit_cost_non_negative
  check (unit_cost is null or unit_cost >= 0);

-- Baris lama sengaja dibiarkan NULL: modal historis tidak bisa direkonstruksi
-- dari harga saat ini, dan angka karangan lebih buruk daripada data kosong.
create or replace function public.set_invoice_item_cost()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    if new.sparepart_id is null then
      new.unit_cost := 0;
    else
      select sc.cost_price
      into new.unit_cost
      from public.sparepart_costs sc
      where sc.sparepart_id = new.sparepart_id;
    end if;
  elsif new.sparepart_id is distinct from old.sparepart_id then
    if new.sparepart_id is null then
      new.unit_cost := 0;
    else
      select sc.cost_price
      into new.unit_cost
      from public.sparepart_costs sc
      where sc.sparepart_id = new.sparepart_id;
    end if;
  end if;

  return new;
end;
$$;

-- Fungsi trigger tidak perlu dieksekusi langsung oleh klien.
revoke all on function public.set_invoice_item_cost() from public;

drop trigger if exists invoice_items_set_cost on public.invoice_items;
create trigger invoice_items_set_cost
before insert or update on public.invoice_items
for each row execute function public.set_invoice_item_cost();

-- ---------------------------------------------------------------------------
-- 2. Konversi booking dalam satu transaksi
-- ---------------------------------------------------------------------------
create or replace function public.convert_booking(p_booking_id uuid)
returns table (order_id uuid, ticket_number text)
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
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

  select c.id
  into v_customer_id
  from public.customers c
  where c.phone = v_booking.phone
  limit 1;

  if v_customer_id is null then
    insert into public.customers (full_name, phone)
    values (v_booking.full_name, v_booking.phone)
    returning id into v_customer_id;
  end if;

  insert into public.devices (customer_id, device_type, brand, model)
  values (
    v_customer_id,
    v_booking.device_type,
    coalesce(nullif(btrim(v_booking.brand), ''), '—'),
    coalesce(v_booking.model, '')
  )
  returning id into v_device_id;

  insert into public.service_orders (customer_id, device_id, complaint)
  values (v_customer_id, v_device_id, v_booking.complaint)
  returning id, ticket_number into v_order_id, v_ticket;

  update public.service_bookings
  set order_id = v_order_id,
      status = 'dikonfirmasi'
  where id = p_booking_id;

  return query select v_order_id, v_ticket;
end;
$$;

revoke all on function public.convert_booking(uuid) from public;
grant execute on function public.convert_booking(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Indeks filter laporan bulanan
-- ---------------------------------------------------------------------------
create index if not exists invoices_issued_at_idx
  on public.invoices (issued_at desc);

create index if not exists payments_paid_at_idx
  on public.payments (paid_at desc);

create index if not exists service_orders_completed_at_idx
  on public.service_orders (completed_at desc)
  where completed_at is not null;

commit;

-- ############################################################################
-- # 017_service_rates.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 17: tarif layanan & persetujuan owner
-- Jalankan SETELAH 016_report_integrity.sql.
--
-- Tarif publik dipindah dari lib/content.ts ke database. Admin mengusulkan
-- perubahan lewat aplikasi; owner menyetujui. Perubahan owner langsung berlaku.
-- Harga disimpan sebagai teks tampilan (mis. "Rp200 rb – Rp1,2 jt") supaya
-- salinan tarif yang sudah dipakai pelanggan tidak berubah saat migrasi.
--
-- shortcut: rentang harga tidak divalidasi sebagai angka, hanya panjang teks.
-- Validasi min/max bisa ditambahkan saat tarif perlu dihitung otomatis.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Tabel tarif dan pengajuan
-- ---------------------------------------------------------------------------
create table public.service_rates (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('keluhan', 'tabel')),
  device_type text not null check (device_type in ('hp', 'laptop', 'pc', 'printer')),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  price_label text not null check (char_length(btrim(price_label)) between 1 and 60),
  detail text check (detail is null or char_length(detail) <= 400),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint service_rates_unique unique (kind, device_type, label)
);

create index service_rates_public_idx
  on public.service_rates (kind, device_type, sort_order)
  where is_active;

drop trigger if exists service_rates_set_updated_at on public.service_rates;
create trigger service_rates_set_updated_at
before update on public.service_rates
for each row execute function public.set_updated_at();

create table public.rate_proposals (
  id uuid primary key default gen_random_uuid(),
  rate_id uuid references public.service_rates (id) on delete set null,
  kind text not null check (kind in ('keluhan', 'tabel')),
  device_type text not null check (device_type in ('hp', 'laptop', 'pc', 'printer')),
  label text not null check (char_length(btrim(label)) between 1 and 120),
  price_label text not null check (char_length(btrim(price_label)) between 1 and 60),
  detail text check (detail is null or char_length(detail) <= 400),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  is_active boolean not null default true,
  status text not null default 'menunggu'
    check (status in ('menunggu', 'disetujui', 'ditolak')),
  requested_by uuid references public.profiles (id) on delete set null,
  reviewed_by uuid references public.profiles (id) on delete set null,
  review_note text check (review_note is null or char_length(review_note) <= 300),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- Satu tarif hanya boleh punya satu pengajuan yang belum diproses.
create unique index rate_proposals_pending_unique
  on public.rate_proposals (rate_id)
  where status = 'menunggu' and rate_id is not null;

create index rate_proposals_status_idx
  on public.rate_proposals (status, created_at desc);

-- ---------------------------------------------------------------------------
-- 2. RLS
-- ---------------------------------------------------------------------------
alter table public.service_rates enable row level security;
alter table public.rate_proposals enable row level security;

revoke all on public.service_rates from anon;
revoke all on public.rate_proposals from anon;
grant select on public.service_rates to authenticated;
grant select, insert, update on public.rate_proposals to authenticated;

drop policy if exists service_rates_select_staff on public.service_rates;
create policy service_rates_select_staff
on public.service_rates
for select
to authenticated
using (public.has_permission('rates', 'view'));

-- Pengajuan boleh dibaca staf yang punya akses tarif.
drop policy if exists rate_proposals_select_staff on public.rate_proposals;
create policy rate_proposals_select_staff
on public.rate_proposals
for select
to authenticated
using (public.has_permission('rates', 'view'));

-- Staf dengan izin manage boleh mengusulkan; hanya sebagai dirinya sendiri.
drop policy if exists rate_proposals_insert_staff on public.rate_proposals;
create policy rate_proposals_insert_staff
on public.rate_proposals
for insert
to authenticated
with check (
  public.has_permission('rates', 'manage')
  and requested_by = auth.uid()
  and status = 'menunggu'
);

-- Hanya owner yang boleh mengubah status pengajuan.
drop policy if exists rate_proposals_update_owner on public.rate_proposals;
create policy rate_proposals_update_owner
on public.rate_proposals
for update
to authenticated
using (public.is_owner())
with check (public.is_owner());

-- service_rates tidak punya policy insert/update/delete: satu-satunya jalan
-- menulis adalah fungsi transaksi di bawah (owner saja).

-- ---------------------------------------------------------------------------
-- 3. Fungsi transaksi
-- ---------------------------------------------------------------------------
create or replace function public.approve_rate_proposal(p_proposal_id uuid)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_proposal public.rate_proposals%rowtype;
  v_rate_id uuid;
begin
  if not public.is_owner() then
    raise exception 'Hanya owner yang boleh menyetujui tarif.' using errcode = '42501';
  end if;

  select *
  into v_proposal
  from public.rate_proposals
  where id = p_proposal_id
  for update;

  if not found then
    raise exception 'Pengajuan tidak ditemukan' using errcode = 'P0002';
  end if;
  if v_proposal.status <> 'menunggu' then
    raise exception 'Pengajuan ini sudah diproses.' using errcode = 'P0001';
  end if;

  begin
    if v_proposal.rate_id is null then
      insert into public.service_rates (
        kind, device_type, label, price_label, detail, sort_order, is_active
      )
      values (
        v_proposal.kind,
        v_proposal.device_type,
        v_proposal.label,
        v_proposal.price_label,
        v_proposal.detail,
        v_proposal.sort_order,
        v_proposal.is_active
      )
      returning id into v_rate_id;
    else
      update public.service_rates
      set kind = v_proposal.kind,
          device_type = v_proposal.device_type,
          label = v_proposal.label,
          price_label = v_proposal.price_label,
          detail = v_proposal.detail,
          sort_order = v_proposal.sort_order,
          is_active = v_proposal.is_active
      where id = v_proposal.rate_id
      returning id into v_rate_id;

      if v_rate_id is null then
        raise exception 'Tarif sudah tidak ada.' using errcode = 'P0002';
      end if;
    end if;

    update public.rate_proposals
    set rate_id = v_rate_id,
        status = 'disetujui',
        reviewed_by = auth.uid(),
        reviewed_at = now()
    where id = p_proposal_id;
  exception
    when unique_violation then
      raise exception 'Label tarif untuk perangkat ini sudah dipakai.'
        using errcode = 'P0001';
  end;

  return v_rate_id;
end;
$$;

-- Mengajukan perubahan (staf) sekaligus menerapkannya bila yang mengajukan
-- owner. Satu transaksi, supaya tidak ada pengajuan yatim saat penerapan gagal.
create or replace function public.submit_rate_change(
  p_kind text,
  p_device_type text,
  p_label text,
  p_price_label text,
  p_detail text default null,
  p_sort_order integer default 0,
  p_is_active boolean default true,
  p_rate_id uuid default null
)
returns table (proposal_id uuid, rate_id uuid, applied boolean)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_proposal_id uuid;
  v_rate_id uuid;
  v_applied boolean := false;
begin
  if not (public.is_owner() or public.has_permission('rates', 'manage')) then
    raise exception 'Anda tidak punya akses mengubah tarif.' using errcode = '42501';
  end if;

  -- Tolak lebih awal bila label sudah dipakai tarif lain.
  if exists (
    select 1
    from public.service_rates r
    where r.kind = p_kind
      and r.device_type = p_device_type
      and r.label = btrim(p_label)
      and (p_rate_id is null or r.id <> p_rate_id)
  ) then
    raise exception 'Label tarif untuk perangkat ini sudah dipakai.'
      using errcode = 'P0001';
  end if;

  insert into public.rate_proposals (
    rate_id, kind, device_type, label, price_label,
    detail, sort_order, is_active, requested_by
  )
  values (
    p_rate_id, p_kind, p_device_type, btrim(p_label), btrim(p_price_label),
    nullif(btrim(coalesce(p_detail, '')), ''), p_sort_order, p_is_active,
    auth.uid()
  )
  returning id into v_proposal_id;

  if public.is_owner() then
    select public.approve_rate_proposal(v_proposal_id) into v_rate_id;
    v_applied := true;
  end if;

  return query select v_proposal_id, v_rate_id, v_applied;
exception
  when unique_violation then
    raise exception 'Sudah ada pengajuan menunggu untuk tarif ini.'
      using errcode = 'P0001';
end;
$$;

revoke all on function public.approve_rate_proposal(uuid) from public;
revoke all on function public.submit_rate_change(
  text, text, text, text, text, integer, boolean, uuid
) from public;
grant execute on function public.approve_rate_proposal(uuid) to authenticated;
grant execute on function public.submit_rate_change(
  text, text, text, text, text, integer, boolean, uuid
) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. Modul izin "rates"
-- ---------------------------------------------------------------------------
alter table public.staff_permissions
  drop constraint if exists staff_permissions_module_check;
alter table public.staff_permissions
  add constraint staff_permissions_module_check
  check (module in (
    'dashboard', 'orders', 'customers', 'devices',
    'invoices', 'spareparts', 'warranties', 'testimonials',
    'bookings', 'rates'
  ));

insert into public.staff_permissions (
  profile_id, module, can_view, can_manage, can_delete, can_view_cost
)
select p.id, 'rates', true, true, false, false
from public.profiles p
where p.role = 'admin'
  and p.is_active
on conflict (profile_id, module) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Seed tarif yang saat ini tampil di situs
-- ---------------------------------------------------------------------------
insert into public.service_rates (
  kind, device_type, label, price_label, detail, sort_order
)
values
  -- Estimasi keluhan per perangkat.
  ('keluhan', 'hp', 'Layar pecah atau blank', 'Rp200 rb – Rp1,2 jt',
   'Tergantung tipe panel dan apakah touchscreen ikut diganti.', 10),
  ('keluhan', 'hp', 'Baterai cepat habis', 'Rp150 rb – Rp450 rb',
   'Baterai pengganti berkapasitas setara, dites pemakaian 30 menit.', 20),
  ('keluhan', 'hp', 'Tidak mau mengisi daya', 'Rp100 rb – Rp350 rb',
   'Dari konektor, flex, sampai IC charger di board.', 30),
  ('keluhan', 'hp', 'Kena air atau mati total', 'Rp150 rb – Rp500 rb',
   'Cuci board dan pengecekan jalur yang terkena korosi.', 40),
  ('keluhan', 'hp', 'Kamera atau sensor', 'Rp200 rb – Rp600 rb',
   'Kamera depan, belakang, dan modul yang terhubung dengannya.', 50),
  ('keluhan', 'hp', 'Bootloop atau software', 'Rp100 rb – Rp250 rb',
   'Instalasi ulang, pemulihan data, dan cek kesehatan hardware.', 60),

  ('keluhan', 'laptop', 'Layar pecah atau bergaris', 'Rp700 rb – Rp2 jt',
   'Panel 11–15 inci; harga ikut ukuran dan tipe panel.', 10),
  ('keluhan', 'laptop', 'Baterai drop', 'Rp300 rb – Rp800 rb',
   'Baterai baru, dites sampai indikator pengisian normal.', 20),
  ('keluhan', 'laptop', 'Keyboard tidak berfungsi', 'Rp250 rb – Rp700 rb',
   'Ganti keyboard atau perbaikan jalur pada board.', 30),
  ('keluhan', 'laptop', 'Upgrade RAM & SSD', 'Rp250 rb – Rp900 rb',
   'Termasuk cloning data dari drive lama ke drive baru.', 40),
  ('keluhan', 'laptop', 'Mati total atau kena air', 'Rp500 rb – Rp2,5 jt',
   'Diagnosa motherboard dan perbaikan komponen yang rusak.', 50),
  ('keluhan', 'laptop', 'Engsel atau casing patah', 'Rp250 rb – Rp700 rb',
   'Perbaikan rangka dan pemasangan ulang seluruh komponen.', 60),

  ('keluhan', 'pc', 'Tidak mau menyala', 'Rp150 rb – Rp500 rb',
   'Cek PSU, RAM, dan jalur power secara berurutan.', 10),
  ('keluhan', 'pc', 'Bersih debu & repasta', 'Rp150 rb – Rp300 rb',
   'Untuk PC dan laptop, termasuk pengecekan suhu setelahnya.', 20),
  ('keluhan', 'pc', 'Upgrade RAM & SSD', 'Rp250 rb – Rp1,2 jt',
   'Termasuk instalasi dan cloning sistem operasi.', 30),
  ('keluhan', 'pc', 'Ganti PSU atau casing', 'Rp300 rb – Rp900 rb',
   'Part disesuaikan dengan kebutuhan daya dan ukuran board.', 40),
  ('keluhan', 'pc', 'Rakit PC baru', 'Rp200 rb – Rp750 rb',
   'Jasa rakit, instalasi sistem, dan tes beban sebelum diserahkan.', 50),
  ('keluhan', 'pc', 'Recovery data', 'Rp300 rb – Rp1,5 jt',
   'Tergantung kondisi drive dan jumlah data yang diselamatkan.', 60),

  ('keluhan', 'printer', 'Hasil cetak bergaris atau pudar', 'Rp100 rb – Rp300 rb',
   'Head cleaning sampai flushing; bila head rusak, penggantian dibahas terpisah.', 10),
  ('keluhan', 'printer', 'Kertas macet atau tidak tertarik', 'Rp100 rb – Rp300 rb',
   'Roller, paper feed, dan sensor kertas dibersihkan atau diganti.', 20),
  ('keluhan', 'printer', 'Printer tidak terdeteksi', 'Rp100 rb – Rp300 rb',
   'Cek kabel, port, driver, dan koneksi Wi-Fi sebelum menyentuh hardware.', 30),
  ('keluhan', 'printer', 'Isi tinta atau refill toner', 'Rp50 rb – Rp250 rb',
   'Jasa isi dan bersih-bersih; harga tinta atau toner dihitung terpisah.', 40),
  ('keluhan', 'printer', 'Reset waste ink pad', 'Rp100 rb – Rp300 rb',
   'Reset counter dan ganti pad bila sudah jenuh, supaya tidak bocor.', 50),
  ('keluhan', 'printer', 'Ganti print head', 'Rp400 rb – Rp1,5 jt',
   'Part original atau OEM, dites nozzle check sebelum diserahkan.', 60),
  ('keluhan', 'printer', 'Mati total atau board', 'Rp300 rb – Rp2 jt',
   'Adaptor/PSU diperiksa dulu; penggantian mainboard dikonfirmasi sebelum dikerjakan.', 70),

  -- Tabel tarif ringkas. Sel yang tidak punya baris akan tampil sebagai "—".
  ('tabel', 'hp', 'Ganti layar', '350 rb – 1,2 jt', null, 10),
  ('tabel', 'laptop', 'Ganti layar', '700 rb – 2 jt', null, 10),
  ('tabel', 'pc', 'Ganti layar', '600 rb – 1,8 jt', null, 10),

  ('tabel', 'hp', 'Ganti baterai', '150 – 450 rb', null, 20),
  ('tabel', 'laptop', 'Ganti baterai', '300 – 800 rb', null, 20),

  ('tabel', 'hp', 'Servis kena air', '150 – 500 rb', null, 30),
  ('tabel', 'laptop', 'Servis kena air', '500 rb – 2 jt', null, 30),
  ('tabel', 'pc', 'Servis kena air', '300 – 800 rb', null, 30),

  ('tabel', 'hp', 'Upgrade RAM & SSD', '250 – 700 rb', null, 40),
  ('tabel', 'laptop', 'Upgrade RAM & SSD', '250 – 900 rb', null, 40),
  ('tabel', 'pc', 'Upgrade RAM & SSD', '250 rb – 1,2 jt', null, 40),

  ('tabel', 'hp', 'Bersih debu & repasta', '100 – 200 rb', null, 50),
  ('tabel', 'laptop', 'Bersih debu & repasta', '150 – 300 rb', null, 50),
  ('tabel', 'pc', 'Bersih debu & repasta', '150 – 300 rb', null, 50),
  ('tabel', 'printer', 'Bersih debu & repasta', '100 – 300 rb', null, 50),

  ('tabel', 'hp', 'Recovery data', '300 rb – 1,5 jt', null, 60),
  ('tabel', 'laptop', 'Recovery data', '300 rb – 1,5 jt', null, 60),
  ('tabel', 'pc', 'Recovery data', '300 rb – 1,5 jt', null, 60),

  ('tabel', 'printer', 'Servis head & flushing', '75 – 450 rb', null, 70),
  ('tabel', 'printer', 'Kertas macet', '100 – 300 rb', null, 80),
  ('tabel', 'printer', 'Isi tinta / toner', '50 – 250 rb', null, 90),
  ('tabel', 'printer', 'Ganti print head / board', '400 rb – 2 jt', null, 100)
on conflict (kind, device_type, label) do nothing;

commit;

-- ############################################################################
-- # 018_site_content.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 18: konten situs publik (hero, layanan, galeri)
-- Jalankan SETELAH 017_service_rates.sql.
--
-- Isi beranda dan /layanan yang sebelumnya hardcoded di komponen pindah ke
-- database supaya owner/admin bisa mengubahnya tanpa deploy. Berbeda dari
-- tarif (017) yang menulis lewat fungsi transaksi + persetujuan owner, konten
-- disimpan langsung: staf dengan izin manage menulis, izin delete menghapus.
--
-- shortcut: regex URL hanya membedakan path lokal ("/...") dari https. Host
-- bucket galeri tidak bisa dicek di DB karena env tidak dikenal; validasi itu
-- ada di zod (lib/supabase/schemas.ts).
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Tabel konten
-- ---------------------------------------------------------------------------
-- Singleton hero. Satu baris, id selalu true.
create table public.site_hero (
  id boolean primary key default true check (id),
  eyebrow text not null check (char_length(btrim(eyebrow)) between 1 and 80),
  title text not null check (char_length(btrim(title)) between 1 and 90),
  subtitle text not null check (char_length(btrim(subtitle)) between 1 and 300),
  badge_1 text check (badge_1 is null or char_length(btrim(badge_1)) between 1 and 60),
  badge_2 text check (badge_2 is null or char_length(btrim(badge_2)) between 1 and 60),
  badge_3 text check (badge_3 is null or char_length(btrim(badge_3)) between 1 and 60),
  image_url text not null check (image_url ~ '^(/|https://)'),
  image_alt text not null check (char_length(btrim(image_alt)) between 1 and 160),
  updated_at timestamptz not null default now()
);

create table public.service_offerings (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('utama', 'tambahan', 'detail')),
  slug text not null check (slug ~ '^[a-z0-9-]{1,40}$'),
  title text not null check (char_length(btrim(title)) between 1 and 80),
  description text check (description is null or char_length(description) <= 300),
  href text check (href is null or href ~ '^(/|https://)'),
  image_url text check (image_url is null or image_url ~ '^(/|https://)'),
  image_alt text check (image_alt is null or char_length(btrim(image_alt)) between 1 and 160),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, slug),
  -- blok /layanan wajib punya foto + alt; kartu beranda wajib punya tautan
  check (kind <> 'detail' or (image_url is not null and image_alt is not null)),
  check (kind <> 'utama' or href is not null),
  -- slug terikat ke perangkat, karena /layanan memakai estimates[slug]
  check (kind = 'tambahan' or slug in ('hp', 'laptop', 'pc', 'printer'))
);

create table public.gallery_items (
  id uuid primary key default gen_random_uuid(),
  device text not null check (device in ('hp', 'laptop', 'pc', 'printer')),
  device_model text not null check (char_length(btrim(device_model)) between 1 and 60),
  title text not null check (char_length(btrim(title)) between 1 and 90),
  complaint text not null check (char_length(btrim(complaint)) between 1 and 300),
  solution text not null check (char_length(btrim(solution)) between 1 and 300),
  duration text not null check (char_length(btrim(duration)) between 1 and 30),
  before_url text not null check (before_url ~ '^(/|https://)'),
  before_alt text not null check (char_length(btrim(before_alt)) between 1 and 160),
  after_url text not null check (after_url ~ '^(/|https://)'),
  after_alt text not null check (char_length(btrim(after_alt)) between 1 and 160),
  sort_order integer not null default 0 check (sort_order between 0 and 9999),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Urutan tampil publik.
create index service_offerings_public_idx
  on public.service_offerings (kind, sort_order);

create index gallery_items_public_idx
  on public.gallery_items (sort_order)
  where is_active;

drop trigger if exists site_hero_set_updated_at on public.site_hero;
create trigger site_hero_set_updated_at
before update on public.site_hero
for each row execute function public.set_updated_at();

drop trigger if exists service_offerings_set_updated_at on public.service_offerings;
create trigger service_offerings_set_updated_at
before update on public.service_offerings
for each row execute function public.set_updated_at();

drop trigger if exists gallery_items_set_updated_at on public.gallery_items;
create trigger gallery_items_set_updated_at
before update on public.gallery_items
for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. RLS
-- ---------------------------------------------------------------------------
alter table public.site_hero enable row level security;
alter table public.service_offerings enable row level security;
alter table public.gallery_items enable row level security;

-- Halaman publik membaca lewat loader dengan service role, bukan anon.
revoke all on public.site_hero from anon;
revoke all on public.service_offerings from anon;
revoke all on public.gallery_items from anon;

grant select, insert, update, delete on public.site_hero to authenticated;
grant select, insert, update, delete on public.service_offerings to authenticated;
grant select, insert, update, delete on public.gallery_items to authenticated;

drop policy if exists site_hero_select_staff on public.site_hero;
create policy site_hero_select_staff
on public.site_hero
for select
to authenticated
using (public.has_permission('content', 'view'));

drop policy if exists site_hero_insert_staff on public.site_hero;
create policy site_hero_insert_staff
on public.site_hero
for insert
to authenticated
with check (public.has_permission('content', 'manage'));

drop policy if exists site_hero_update_staff on public.site_hero;
create policy site_hero_update_staff
on public.site_hero
for update
to authenticated
using (public.has_permission('content', 'manage'))
with check (public.has_permission('content', 'manage'));

drop policy if exists site_hero_delete_staff on public.site_hero;
create policy site_hero_delete_staff
on public.site_hero
for delete
to authenticated
using (public.has_permission('content', 'delete'));

drop policy if exists service_offerings_select_staff on public.service_offerings;
create policy service_offerings_select_staff
on public.service_offerings
for select
to authenticated
using (public.has_permission('content', 'view'));

drop policy if exists service_offerings_insert_staff on public.service_offerings;
create policy service_offerings_insert_staff
on public.service_offerings
for insert
to authenticated
with check (public.has_permission('content', 'manage'));

drop policy if exists service_offerings_update_staff on public.service_offerings;
create policy service_offerings_update_staff
on public.service_offerings
for update
to authenticated
using (public.has_permission('content', 'manage'))
with check (public.has_permission('content', 'manage'));

drop policy if exists service_offerings_delete_staff on public.service_offerings;
create policy service_offerings_delete_staff
on public.service_offerings
for delete
to authenticated
using (public.has_permission('content', 'delete'));

drop policy if exists gallery_items_select_staff on public.gallery_items;
create policy gallery_items_select_staff
on public.gallery_items
for select
to authenticated
using (public.has_permission('content', 'view'));

drop policy if exists gallery_items_insert_staff on public.gallery_items;
create policy gallery_items_insert_staff
on public.gallery_items
for insert
to authenticated
with check (public.has_permission('content', 'manage'));

drop policy if exists gallery_items_update_staff on public.gallery_items;
create policy gallery_items_update_staff
on public.gallery_items
for update
to authenticated
using (public.has_permission('content', 'manage'))
with check (public.has_permission('content', 'manage'));

drop policy if exists gallery_items_delete_staff on public.gallery_items;
create policy gallery_items_delete_staff
on public.gallery_items
for delete
to authenticated
using (public.has_permission('content', 'delete'));

-- ---------------------------------------------------------------------------
-- 3. Bucket galeri (publik)
-- ---------------------------------------------------------------------------
-- Publik disengaja: foto galeri memang tampil ke pengunjung dan harus bisa
-- dioptimasi next/image. Unggah/hapus lewat Route Handler dengan service role
-- setelah cek sesi & izin, jadi tidak ada policy tulis untuk staf di sini.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'gallery',
  'gallery',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

-- ---------------------------------------------------------------------------
-- 4. Modul izin "content"
-- ---------------------------------------------------------------------------
alter table public.staff_permissions
  drop constraint if exists staff_permissions_module_check;
alter table public.staff_permissions
  add constraint staff_permissions_module_check
  check (module in (
    'dashboard', 'orders', 'customers', 'devices',
    'invoices', 'spareparts', 'warranties', 'testimonials',
    'bookings', 'rates', 'content'
  ));

insert into public.staff_permissions (
  profile_id, module, can_view, can_manage, can_delete, can_view_cost
)
select p.id, 'content', true, true, false, false
from public.profiles p
where p.role = 'admin'
  and p.is_active
on conflict (profile_id, module) do nothing;

-- ---------------------------------------------------------------------------
-- 5. Seed konten yang saat ini tampil di situs
-- ---------------------------------------------------------------------------
insert into public.site_hero (
  id, eyebrow, title, subtitle, badge_1, badge_2, badge_3, image_url, image_alt
)
values (
  true,
  'Servis perangkat · Pulo Gebang, Jakarta Timur',
  'Servis HP, Laptop, PC & Printer',
  'Perbaikan, perawatan, dan pemulihan data dengan teknisi berpengalaman. Perangkat diperiksa dulu, biaya disepakati, baru dikerjakan.',
  'Diagnosa gratis',
  'Harga disepakati dulu',
  'Garansi Panjang',
  '/images/hero-devices.jpg',
  'Laptop, handphone, PC, dan printer yang kami servis'
)
on conflict (id) do nothing;

insert into public.service_offerings (
  kind, slug, title, description, href, image_url, image_alt, sort_order
)
values
  -- Kartu "Layanan utama" di beranda.
  ('utama', 'hp', 'Servis HP',
   'Layar, baterai, konektor, sampai perbaikan board.', '/layanan#hp',
   null, null, 10),
  ('utama', 'laptop', 'Servis Laptop',
   'Layar, keyboard, engsel, upgrade RAM dan SSD.', '/layanan#laptop',
   null, null, 20),
  ('utama', 'pc', 'Servis PC',
   'Tidak menyala, panas berlebih, rakit, dan upgrade.', '/layanan#pc',
   null, null, 30),
  ('utama', 'printer', 'Servis Printer',
   'Head bergaris, kertas macet, tinta, dan board.', '/layanan#printer',
   null, null, 40),

  -- Tautan "layanan tambahan" di bawah kartu utama.
  ('tambahan', 'pemulihan-data', 'Pemulihan data', null, '/layanan',
   null, null, 10),
  ('tambahan', 'jaringan', 'Jaringan & network', null, '/kontak',
   null, null, 20),
  ('tambahan', 'maintenance', 'Maintenance & upgrade', null, '/layanan',
   null, null, 30),
  ('tambahan', 'it-support', 'IT support kantor', null, '/kontak',
   null, null, 40),

  -- Blok per perangkat di /layanan.
  ('detail', 'hp', 'Servis HP',
   'Dari layar pecah sampai ponsel yang tidak mau menyala setelah kena air. Pengerjaan board dikerjakan di tempat, bukan dikirim ke pihak ketiga.',
   null, '/images/repair-lab.webp',
   'Teknisi membuka cangkang ponsel dengan alat presisi di meja kerja', 10),
  ('detail', 'laptop', 'Servis Laptop',
   'Laptop lambat, layar bergaris, engsel patah, atau mati total. Kami cek dulu apakah perbaikannya masih sepadan dengan harga perangkat.',
   null, '/images/laptop-repair-tall.webp',
   'Bagian dalam laptop terbuka memperlihatkan baterai, kipas, dan slot memori', 20),
  ('detail', 'pc', 'Servis PC',
   'PC rakitan yang tidak menyala, panas berlebih, atau butuh upgrade. Untuk rakit baru, kami bantu pilih part sesuai budget dan kebutuhan.',
   null, '/images/motherboard-6.webp',
   'Motherboard komputer dengan soket prosesor dan slot memori terlihat dari dekat', 30),
  ('detail', 'printer', 'Servis Printer',
   'Cetakan bergaris, kertas macet, tinta tidak keluar, atau printer yang tidak terdeteksi. Kami tangani inkjet, laser, dan multifungsi.',
   null, '/images/printer-repair.webp',
   'Teknisi memeriksa bagian dalam printer yang sudah dibuka', 40)
on conflict (kind, slug) do nothing;

-- gallery_items tidak punya kunci unik alami (judul kasus boleh sama), jadi
-- seed hanya jalan saat tabel kosong: migrasi tetap idempoten dan isi buatan
-- owner tidak pernah ditimpa atau digandakan.
insert into public.gallery_items (
  device, device_model, title, complaint, solution, duration,
  before_url, before_alt, after_url, after_alt, sort_order
)
select
  seed.device, seed.device_model, seed.title, seed.complaint, seed.solution,
  seed.duration, seed.before_url, seed.before_alt, seed.after_url,
  seed.after_alt, seed.sort_order
from (values
  ('laptop', 'Asus ROG Strix G15', 'Pembersihan Thermal Paste & Fan Macet',
   'Laptop mati mendadak saat rendering video, suhu CPU menembus 98°C dan kipas bising berderit.',
   'Pembersihan kerak debu exhaust, penggantian pasta thermal grizzly, dan pelumasan bearing kipas pendingin.',
   '2 jam',
   '/images/laptop-repair-tall.webp',
   'Kondisi exhaust dan pendingin laptop kotor tertutup kerak debu tebal',
   '/images/laptop-repair-wide.webp',
   'Komponen pendingin laptop bersih setelah dibersihkan dan pasta thermal baru', 10),
  ('hp', 'Samsung Galaxy A54 5G', 'Penggantian Layar & Touchscreen Retak',
   'Layar retak seribu akibat jatuh dari motor, sentuhan ghost touch dan garis hijau vertikal.',
   'Pemasangan panel OLED original baru, kalibrasi sensor sentuh, dan pemasangan pelindung hydrogel presisi.',
   '90 menit',
   '/images/hero-devices.jpg',
   'Layar smartphone retak parah dengan garis artefak sebelum diservis',
   '/images/repair-lab.webp',
   'Layar smartphone kembali mulus dan menyala tajam setelah diganti panel baru', 20),
  ('pc', 'Custom PC Ryzen 5 / B450M', 'Restorasi Motherboard Korosi Lembap',
   'PC tidak menyala sama sekali (no power), lampu indikator mati setelah lama disimpan di ruangan lembap.',
   'Pembersihan jalur korosi ultrasonic, penggantian kapasitor SMD bocor, dan pelapisan isolator protektif.',
   '1 hari',
   '/images/motherboard-6.webp',
   'Jalur motherboard kotor oleh oksidasi dan jamur korosi',
   '/images/motherboard-11.webp',
   'Jalur motherboard bersih mengilap setelah restorasi komponen', 30),
  ('printer', 'Epson EcoTank L3210', 'Perbaikan Paper Jam & Roller Haus',
   'Kertas selalu tersangkut (paper jam) saat menarik kertas kedua, lampu indikator merah berkedip.',
   'Penggantian pickup roller karet aus, pembersihan sensor kertas optik, dan realignment tray penarik.',
   '1 jam',
   '/images/printer-repair.webp',
   'Mekanisme penarik kertas printer macet berdebu tinta kering',
   '/images/repair-lab.webp',
   'Mekanisme printer berfungsi lancar menarik kertas tanpa macet', 40)
) as seed (
  device, device_model, title, complaint, solution, duration,
  before_url, before_alt, after_url, after_alt, sort_order
)
where not exists (select 1 from public.gallery_items);

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 019_order_cancel_requests.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — 019: pengajuan pembatalan order oleh admin/teknisi
-- Jalankan SETELAH 018_site_content.sql.
--
-- Status order tidak berubah saat pengajuan dibuat. Owner tetap satu-satunya
-- yang boleh memindahkan status ke `batal` (trigger 005). Penolakan cukup
-- mengosongkan kolom pengajuan.
-- =============================================================================

begin;

alter table public.service_orders
  add column if not exists cancel_requested_at timestamptz,
  add column if not exists cancel_requested_by uuid
    references public.profiles (id) on delete set null,
  add column if not exists cancel_request_reason text;

alter table public.service_orders
  drop constraint if exists service_orders_cancel_request_chk;

alter table public.service_orders
  add constraint service_orders_cancel_request_chk check (
    (cancel_requested_at is null and cancel_request_reason is null)
    or (
      cancel_requested_at is not null
      and char_length(btrim(cancel_request_reason)) between 1 and 500
    )
  );

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 020_realtime_admin_refresh.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — 020: realtime refresh dashboard admin
-- Jalankan SETELAH 019_order_cancel_requests.sql.
--
-- Halaman admin (server component) mendengarkan perubahan dua tabel ini lalu
-- memanggil router.refresh(). RLS tetap berlaku untuk event realtime.
-- =============================================================================

begin;

do $$
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'service_orders'
  ) then
    alter publication supabase_realtime add table public.service_orders;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'service_bookings'
  ) then
    alter publication supabase_realtime add table public.service_bookings;
  end if;
end $$;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 021_fix_convert_booking.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 21: perbaiki konversi booking
-- Jalankan SETELAH 020_realtime_admin_refresh.sql.
--
-- `convert_booking` punya kolom OUT `ticket_number`, sehingga
-- `returning id, ticket_number` ambigu (SQLSTATE 42702) dan setiap konversi
-- booking gagal. Direktif di bawah menyuruh PL/pgSQL memilih kolom.
-- =============================================================================

begin;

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

  select c.id
  into v_customer_id
  from public.customers c
  where c.phone = v_booking.phone
  limit 1;

  if v_customer_id is null then
    insert into public.customers (full_name, phone)
    values (v_booking.full_name, v_booking.phone)
    returning id into v_customer_id;
  end if;

  insert into public.devices (customer_id, device_type, brand, model)
  values (
    v_customer_id,
    v_booking.device_type,
    coalesce(nullif(btrim(v_booking.brand), ''), '—'),
    coalesce(v_booking.model, '')
  )
  returning id into v_device_id;

  insert into public.service_orders (customer_id, device_id, complaint)
  values (v_customer_id, v_device_id, v_booking.complaint)
  returning id, ticket_number into v_order_id, v_ticket;

  update public.service_bookings
  set order_id = v_order_id,
      status = 'dikonfirmasi'
  where id = p_booking_id;

  return query select v_order_id, v_ticket;
end;
$$;

revoke all on function public.convert_booking(uuid) from public;
grant execute on function public.convert_booking(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 022_booking_schedule_address.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 22: alur status booking, jadwal, alamat
-- Jalankan SETELAH 021_fix_convert_booking.sql.
--
-- Booking kini bergerak maju saja (baru → dikonfirmasi → dijadwalkan), wajib
-- punya tanggal saat dijadwalkan, dan metode panggil/jemput wajib beralamat.
-- =============================================================================

begin;

alter table public.service_bookings
  add column if not exists address text;

alter table public.service_bookings
  add column if not exists scheduled_at timestamptz;

alter table public.service_bookings
  drop constraint if exists service_bookings_address_length;
alter table public.service_bookings
  add constraint service_bookings_address_length
  check (address is null or char_length(btrim(address)) between 10 and 300);

alter table public.service_bookings
  drop constraint if exists service_bookings_address_required;
alter table public.service_bookings
  add constraint service_bookings_address_required
  check (
    method = 'datang'
    or (address is not null and char_length(btrim(address)) between 10 and 300)
  );

-- Booking lama yang sudah 'dijadwalkan' sebelum ada kolom tanggal tidak boleh
-- menggagalkan migrasi; constraint tetap berlaku untuk baris yang diubah.
alter table public.service_bookings
  drop constraint if exists service_bookings_scheduled_required;
alter table public.service_bookings
  add constraint service_bookings_scheduled_required
  check (status <> 'dijadwalkan' or scheduled_at is not null) not valid;

-- Transisi status booking: hanya maju, batal boleh dari status mana pun yang
-- belum final.
create or replace function public.enforce_booking_status_transition()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_allowed text[];
begin
  if new.status is not distinct from old.status then
    return new;
  end if;

  v_allowed := case old.status
    when 'baru' then array['dikonfirmasi', 'dibatalkan']
    when 'dikonfirmasi' then array['dijadwalkan', 'dibatalkan']
    when 'dijadwalkan' then array['dibatalkan']
    else array[]::text[]
  end;

  if not (new.status::text = any (v_allowed)) then
    raise exception 'TRANSISI_STATUS_TIDAK_VALID: % ke %', old.status, new.status
      using errcode = '22023';
  end if;

  if new.status = 'dijadwalkan' and new.scheduled_at is null then
    raise exception 'JADWAL_WAJIB_DIISI' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists service_bookings_status_flow on public.service_bookings;
create trigger service_bookings_status_flow
before update of status on public.service_bookings
for each row execute function public.enforce_booking_status_transition();

-- Konversi hanya untuk booking yang sudah dikonfirmasi (atau dijadwalkan) dan
-- tidak lagi mengubah status, karena 'dijadwalkan' tidak bisa mundur.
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

  insert into public.service_orders (customer_id, device_id, complaint)
  values (v_customer_id, v_device_id, v_booking.complaint)
  returning id, ticket_number into v_order_id, v_ticket;

  update public.service_bookings
  set order_id = v_order_id
  where id = p_booking_id;

  return query select v_order_id, v_ticket;
end;
$$;

revoke all on function public.convert_booking(uuid) from public;
grant execute on function public.convert_booking(uuid) to authenticated;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 023_invoice_pph21.sql
-- ############################################################################

-- PPh 21 (2,5%) dipotong dari tagihan: total invoice = (subtotal - diskon) - PPh.
-- Hanya berlaku untuk invoice yang ditandai klien pemotong pajak (perusahaan/instansi).

alter table public.invoices
  add column if not exists pph21_amount bigint not null default 0,
  add column if not exists pph21_enabled boolean not null default false;

alter table public.invoices
  add constraint invoices_pph21_non_negative check (pph21_amount >= 0);

create or replace function public.set_invoice_total()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_base bigint := greatest(new.subtotal - new.discount_amount, 0);
begin
  new.pph21_amount := case
    when new.pph21_enabled then round(v_base * 0.025)::bigint
    else 0
  end;
  new.total_amount := v_base - new.pph21_amount;
  return new;
end;
$$;

-- Total dihitung trigger set_invoice_total, jadi fungsi ini cukup memperbarui
-- subtotal lalu membaca total bersih untuk menentukan status.
create or replace function public.recalc_invoice_totals()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_subtotal bigint;
  v_total bigint;
begin
  select coalesce(sum(line_total), 0)
  into v_subtotal
  from public.invoice_items
  where invoice_id = v_invoice_id;

  update public.invoices
  set subtotal = v_subtotal
  where id = v_invoice_id;

  select total_amount
  into v_total
  from public.invoices
  where id = v_invoice_id;

  update public.invoices
  set status = case
        when status in ('draft', 'terkirim')
             and v_total > 0
             and paid_amount >= v_total
          then 'lunas'::public.invoice_status
        when status = 'lunas'
             and paid_amount < v_total
          then 'terkirim'::public.invoice_status
        else status
      end
  where id = v_invoice_id;

  return null;
end;
$$;

-- ############################################################################
-- # 024_merge_service_kinds.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 24: gabung "kartu utama" ke "blok /layanan"
-- Jalankan SETELAH 023_*.sql.
-- "Kartu utama" (utama) dihapus sebagai jenis; blok per perangkat (detail)
-- menjadi kartu utama di beranda. Sisa 2 jenis: detail + tambahan.
-- =============================================================================

begin;

-- 1. Migrasikan baris utama yang belum punya pasangan detail: isi foto fallback.
update public.service_offerings
set kind = 'detail',
    image_url = coalesce(image_url, case slug
      when 'hp' then '/images/repair-lab.webp'
      when 'laptop' then '/images/laptop-repair-tall.webp'
      when 'pc' then '/images/motherboard-6.webp'
      when 'printer' then '/images/printer-repair.webp'
    end),
    image_alt = coalesce(image_alt, title)
where kind = 'utama'
  and not exists (
    select 1 from public.service_offerings d
    where d.kind = 'detail' and d.slug = public.service_offerings.slug
  );

-- 2. Hapus baris utama yang sudah punya pasangan detail (hindari duplikat).
delete from public.service_offerings u
where u.kind = 'utama'
  and exists (
    select 1 from public.service_offerings d
    where d.kind = 'detail' and d.slug = u.slug
  );

-- 3. Sisa baris utama (slug tidak standar) → hapus, karena detail wajib slug perangkat.
delete from public.service_offerings where kind = 'utama';

-- 4. Perbarui constraint kind.
alter table public.service_offerings
  drop constraint if exists service_offerings_kind_check;
alter table public.service_offerings
  add constraint service_offerings_kind_check
  check (kind in ('tambahan', 'detail'));

-- 5. Aturan foto: hanya detail yang wajib foto.
alter table public.service_offerings
  drop constraint if exists service_offerings_detail_photo_check;
alter table public.service_offerings
  add constraint service_offerings_detail_photo_check
  check (kind <> 'detail' or (image_url is not null and image_alt is not null));

notify pgrst, 'reload schema';
commit;

-- ############################################################################
-- # 025_auto_invoice_on_order.sql
-- ############################################################################

-- Invoice draft dibuat otomatis setiap kali order servis baru masuk.
-- Menutup semua jalur pembuatan order: API POST /admin/orders dan RPC convert_booking.

create or replace function public.create_invoice_for_order()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  insert into public.invoices (order_id, status, created_by)
  values (new.id, 'draft', auth.uid())
  on conflict (order_id) do nothing;
  return new;
end;
$$;

drop trigger if exists service_orders_auto_invoice on public.service_orders;
create trigger service_orders_auto_invoice
after insert on public.service_orders
for each row execute function public.create_invoice_for_order();

revoke all on function public.create_invoice_for_order() from public, anon, authenticated;

-- ############################################################################
-- # 026_invoice_outstanding.sql
-- ############################################################################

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

-- ############################################################################
-- # 027_notifications.sql
-- ############################################################################

﻿-- =============================================================================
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

-- ############################################################################
-- # 028_telegram_tracking.sql
-- ############################################################################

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

-- ############################################################################
-- # 029_referral_and_intake_fields.sql
-- ############################################################################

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

-- ############################################################################
-- # 030_telegram_status_flow.sql
-- ############################################################################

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

-- ############################################################################
-- # 031_recalculate_invoice_referral_discount.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 31: hitung ulang diskon referral persen saat item berubah
-- Jalankan SETELAH 030_telegram_status_flow.sql.
-- Hitung total langsung agar trigger sebelum status konsistensi melihat nilai terbaru.
-- =============================================================================

begin;

create or replace function public.recalc_invoice_totals()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid := coalesce(new.invoice_id, old.invoice_id);
  v_subtotal bigint;
  v_discount_type text;
  v_discount_value bigint;
  v_discount_amount bigint;
  v_paid_amount bigint;
  v_status public.invoice_status;
  v_pph21_enabled boolean;
  v_base bigint;
  v_total bigint;
begin
  select coalesce(sum(line_total), 0)
  into v_subtotal
  from public.invoice_items
  where invoice_id = v_invoice_id;

  select rc.discount_type, rc.discount_value
  into v_discount_type, v_discount_value
  from public.invoices i
  left join public.referral_codes rc on rc.id = i.referral_code_id
  where i.id = v_invoice_id;

  if v_discount_type = 'percent' then
    v_discount_amount := least(
      v_subtotal,
      greatest(0, round(v_subtotal::numeric * v_discount_value / 100)::bigint)
    );
  else
    select discount_amount
    into v_discount_amount
    from public.invoices
    where id = v_invoice_id;
  end if;

  select pph21_enabled, paid_amount, status
  into v_pph21_enabled, v_paid_amount, v_status
  from public.invoices
  where id = v_invoice_id;

  v_base := greatest(v_subtotal - v_discount_amount, 0);
  v_total := v_base - case
    when v_pph21_enabled then round(v_base * 0.025)::bigint
    else 0
  end;

  update public.invoices
  set subtotal = v_subtotal,
      discount_amount = v_discount_amount,
      total_amount = v_total,
      pph21_amount = case
        when v_pph21_enabled then round(v_base * 0.025)::bigint
        else 0
      end,
      status = case
        when v_status in ('draft', 'terkirim')
             and v_total > 0
             and v_paid_amount >= v_total
          then 'lunas'::public.invoice_status
        when v_status = 'lunas'
             and v_paid_amount < v_total
          then 'terkirim'::public.invoice_status
        else v_status
      end
  where id = v_invoice_id;

  return null;
end;
$$;

commit;

-- ############################################################################
-- # 032_order_equipment_pickup.sql
-- ############################################################################

begin;

drop function if exists public.change_order_status(
  uuid, public.service_status, text, integer, text
);
drop function if exists public.change_order_status(
  uuid, public.service_status, text, integer, text, text[]
);

create function public.change_order_status(
  p_order_id uuid,
  p_new_status public.service_status,
  p_note text default null,
  p_warranty_days integer default null,
  p_warranty_terms text default null,
  p_returned_equipment text[] default null,
  p_equipment_snapshot text[] default null
)
returns public.service_orders
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_equipment jsonb;
  v_row public.service_orders;
begin
  select status, equipment into v_old_status, v_equipment
  from public.service_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_old_status = p_new_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '22023';
  end if;

  if p_new_status = 'diambil' then
    if p_equipment_snapshot is not null and (
      exists (
        select 1
        from jsonb_array_elements(v_equipment) as current_item(item)
        where not ((item ->> 'label') = any(p_equipment_snapshot))
      ) or exists (
        select 1
        from unnest(p_equipment_snapshot) as snapshot_label(label)
        where not exists (
          select 1
          from jsonb_array_elements(v_equipment) as current_item(item)
          where item ->> 'label' = snapshot_label.label
        )
      )
    ) then
      raise exception 'EQUIPMENT_CHANGED' using errcode = '22023';
    end if;
    if public.current_user_role() = 'teknisi' then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;
    if p_warranty_days is null or p_warranty_days < 1 or p_warranty_days > 3650 then
      raise exception 'WARRANTY_DURATION_REQUIRED' using errcode = '22023';
    end if;
  end if;

  update public.service_orders
  set status = p_new_status,
      equipment = case
        when p_new_status = 'diambil' and p_returned_equipment is not null then (
          select coalesce(
            jsonb_agg(
              case
                when equipment_item ->> 'label' = any(p_returned_equipment)
                  then jsonb_set(equipment_item, '{returned}', 'true'::jsonb, true)
                else jsonb_set(equipment_item, '{returned}', 'false'::jsonb, true)
              end
              order by item_ordinality
            ),
            '[]'::jsonb
          )
          from jsonb_array_elements(service_orders.equipment) with ordinality
            as stored_item(equipment_item, item_ordinality)
        )
        else equipment
      end,
      started_at = case
        when p_new_status = 'dikerjakan' and started_at is null then now()
        else started_at
      end,
      completed_at = case
        when p_new_status = 'selesai' and completed_at is null then now()
        else completed_at
      end,
      picked_up_at = case
        when p_new_status = 'diambil' and picked_up_at is null then now()
        else picked_up_at
      end
  where id = p_order_id
  returning * into v_row;

  insert into public.service_status_history
    (order_id, from_status, to_status, note, changed_by)
  values
    (p_order_id, v_old_status, p_new_status, p_note, auth.uid());

  if p_new_status = 'diambil' then
    insert into public.service_warranties
      (order_id, duration_days, starts_at, terms, created_by)
    values
      (p_order_id, p_warranty_days, v_row.picked_up_at, p_warranty_terms, auth.uid())
    on conflict (order_id) do nothing;
  end if;

  return v_row;
end;
$$;

revoke all on function public.change_order_status(
  uuid, public.service_status, text, integer, text, text[], text[]
) from public, anon;
grant execute on function public.change_order_status(
  uuid, public.service_status, text, integer, text, text[], text[]
) to authenticated;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 033_testimonial_source_featured.sql
-- ############################################################################

begin;

-- Sumber ulasan: dari formulir situs atau disalin admin dari Google Maps.
alter table public.testimonials
  add column source text not null default 'situs',
  add column source_url text,
  add column featured boolean not null default false;

alter table public.testimonials
  add constraint testimonials_source_check
    check (source in ('situs', 'google_maps')),
  add constraint testimonials_source_url_https
    check (source_url is null or source_url ~ '^https://'),
  -- Tautan hanya masuk akal untuk ulasan Google.
  add constraint testimonials_source_url_google
    check (source_url is null or source = 'google_maps');

-- Satu ulasan Google hanya boleh masuk sekali.
create unique index testimonials_source_url_key
  on public.testimonials (source_url)
  where source_url is not null;

-- Sorotan tampil di carousel beranda; daftarnya kecil, index parsial cukup.
create index testimonials_featured_idx
  on public.testimonials (created_at desc)
  where featured and status = 'disetujui';

commit;

-- ############################################################################
-- # 034_testimonial_insert_policy.sql
-- ############################################################################

begin;

-- Insert staf dulu hanya boleh status `menunggu` (jalur formulir publik).
-- Admin kini juga menambah ulasan Google yang langsung `disetujui`, jadi
-- konsistensi status vs moderated_by/at diserahkan ke constraint tabel
-- testimonials_moderation_consistent (migrasi 001).
drop policy if exists testimonials_insert_staff on public.testimonials;
create policy testimonials_insert_staff on public.testimonials
  for insert to authenticated
  with check (public.has_permission('testimonials', 'manage'));

commit;

-- ############################################################################
-- # 035_testimonial_avatar.sql
-- ############################################################################

begin;

alter table public.testimonials
  add column if not exists avatar_url text;

alter table public.testimonials
  add constraint testimonials_avatar_url_length
  check (avatar_url is null or char_length(avatar_url) between 1 and 500);

commit;

-- ############################################################################
-- # 036_optional_warranty.sql
-- ############################################################################

begin;

-- Garansi saat penyerahan unit kini opsional: durasi kosong berarti order
-- diserahkan tanpa catatan garansi. Garansi bisa ditambahkan belakangan lewat
-- menu Garansi. Signature fungsi sama seperti 032, jadi grant lama tetap.
create or replace function public.change_order_status(
  p_order_id uuid,
  p_new_status public.service_status,
  p_note text default null,
  p_warranty_days integer default null,
  p_warranty_terms text default null,
  p_returned_equipment text[] default null,
  p_equipment_snapshot text[] default null
)
returns public.service_orders
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_equipment jsonb;
  v_row public.service_orders;
begin
  select status, equipment into v_old_status, v_equipment
  from public.service_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_old_status = p_new_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '22023';
  end if;

  if p_new_status = 'diambil' then
    if p_equipment_snapshot is not null and (
      exists (
        select 1
        from jsonb_array_elements(v_equipment) as current_item(item)
        where not ((item ->> 'label') = any(p_equipment_snapshot))
      ) or exists (
        select 1
        from unnest(p_equipment_snapshot) as snapshot_label(label)
        where not exists (
          select 1
          from jsonb_array_elements(v_equipment) as current_item(item)
          where item ->> 'label' = snapshot_label.label
        )
      )
    ) then
      raise exception 'EQUIPMENT_CHANGED' using errcode = '22023';
    end if;
    if public.current_user_role() = 'teknisi' then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;
  end if;

  update public.service_orders
  set status = p_new_status,
      equipment = case
        when p_new_status = 'diambil' and p_returned_equipment is not null then (
          select coalesce(
            jsonb_agg(
              case
                when equipment_item ->> 'label' = any(p_returned_equipment)
                  then jsonb_set(equipment_item, '{returned}', 'true'::jsonb, true)
                else jsonb_set(equipment_item, '{returned}', 'false'::jsonb, true)
              end
              order by item_ordinality
            ),
            '[]'::jsonb
          )
          from jsonb_array_elements(service_orders.equipment) with ordinality
            as stored_item(equipment_item, item_ordinality)
        )
        else equipment
      end,
      started_at = case
        when p_new_status = 'dikerjakan' and started_at is null then now()
        else started_at
      end,
      completed_at = case
        when p_new_status = 'selesai' and completed_at is null then now()
        else completed_at
      end,
      picked_up_at = case
        when p_new_status = 'diambil' and picked_up_at is null then now()
        else picked_up_at
      end
  where id = p_order_id
  returning * into v_row;

  insert into public.service_status_history
    (order_id, from_status, to_status, note, changed_by)
  values
    (p_order_id, v_old_status, p_new_status, p_note, auth.uid());

  if p_new_status = 'diambil' and p_warranty_days is not null then
    insert into public.service_warranties
      (order_id, duration_days, starts_at, terms, created_by)
    values
      (p_order_id, p_warranty_days, v_row.picked_up_at, p_warranty_terms, auth.uid())
    on conflict (order_id) do nothing;
  end if;

  return v_row;
end;
$$;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 037_secure_notifications.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 37: kunci RPC notifikasi dan policy insert
-- Jalankan SETELAH 036_optional_warranty.sql.
--
-- Trigger tetap membuat notifikasi untuk semua staf aktif lewat fungsi
-- security definer. Klien hanya boleh membaca/menandai notifikasinya sendiri.
-- =============================================================================

begin;

revoke all on function public.create_notification(
  uuid,
  public.notification_type,
  text,
  text,
  public.notification_priority,
  jsonb,
  text
) from public, anon, authenticated;

revoke all on function public.create_notification_for_all_staff(
  public.notification_type,
  text,
  text,
  public.notification_priority,
  jsonb,
  text
) from public, anon, authenticated;

revoke all on function public.cleanup_old_notifications(integer)
  from public, anon, authenticated;
grant execute on function public.cleanup_old_notifications(integer) to service_role;

revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

revoke all on function public.mark_all_notifications_read() from public, anon;
grant execute on function public.mark_all_notifications_read() to authenticated;

drop policy if exists notifications_insert_system on public.notifications;
revoke insert on public.notifications from authenticated;

notify pgrst, 'reload schema';

commit;

-- ############################################################################
-- # 038_enforce_order_handover.sql
-- ############################################################################

-- =============================================================================
-- Nexora Data — Tahap 38: tegakkan aturan serah terima order di database
-- Jalankan SETELAH 037_secure_notifications.sql.
--
-- Perubahan status hanya lewat RPC change_order_status. Update kolom status
-- langsung via REST ditolak untuk authenticated/anon, sehingga pengecekan
-- izin, invoice lunas, riwayat, dan garansi tidak bisa dilewati.
-- =============================================================================

begin;

create or replace function public.guard_order_status_write()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
begin
  if new.status is distinct from old.status
     and current_user in ('authenticated', 'anon') then
    raise exception 'ORDER_STATUS_DIRECT_WRITE_FORBIDDEN' using errcode = '42501';
  end if;

  return new;
end;
$$;

drop trigger if exists service_orders_guard_status_write on public.service_orders;
create trigger service_orders_guard_status_write
before update of status on public.service_orders
for each row execute function public.guard_order_status_write();

create or replace function public.change_order_status(
  p_order_id uuid,
  p_new_status public.service_status,
  p_note text default null,
  p_warranty_days integer default null,
  p_warranty_terms text default null,
  p_returned_equipment text[] default null,
  p_equipment_snapshot text[] default null
)
returns public.service_orders
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_old_status public.service_status;
  v_equipment jsonb;
  v_assigned_technician_id uuid;
  v_role public.staff_role;
  v_invoice_status public.invoice_status;
  v_row public.service_orders;
begin
  v_role := public.current_user_role();

  if v_role is null or not public.has_permission('orders', 'manage') then
    raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
  end if;

  select status, equipment, assigned_technician_id
  into v_old_status, v_equipment, v_assigned_technician_id
  from public.service_orders
  where id = p_order_id
  for update;

  if not found then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_role = 'teknisi'
     and v_assigned_technician_id is distinct from auth.uid() then
    raise exception 'ORDER_NOT_FOUND' using errcode = 'P0002';
  end if;

  if v_old_status = p_new_status then
    raise exception 'STATUS_UNCHANGED' using errcode = '22023';
  end if;

  if p_new_status = 'diambil' then
    if p_equipment_snapshot is not null and (
      exists (
        select 1
        from jsonb_array_elements(v_equipment) as current_item(item)
        where not ((item ->> 'label') = any(p_equipment_snapshot))
      ) or exists (
        select 1
        from unnest(p_equipment_snapshot) as snapshot_label(label)
        where not exists (
          select 1
          from jsonb_array_elements(v_equipment) as current_item(item)
          where item ->> 'label' = snapshot_label.label
        )
      )
    ) then
      raise exception 'EQUIPMENT_CHANGED' using errcode = '22023';
    end if;

    if v_role = 'teknisi' then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;

    select status into v_invoice_status
    from public.invoices
    where order_id = p_order_id;

    if v_invoice_status is distinct from 'lunas' then
      raise exception 'INVOICE_NOT_PAID' using errcode = '22023';
    end if;
  end if;

  update public.service_orders
  set status = p_new_status,
      equipment = case
        when p_new_status = 'diambil' and p_returned_equipment is not null then (
          select coalesce(
            jsonb_agg(
              case
                when equipment_item ->> 'label' = any(p_returned_equipment)
                  then jsonb_set(equipment_item, '{returned}', 'true'::jsonb, true)
                else jsonb_set(equipment_item, '{returned}', 'false'::jsonb, true)
              end
              order by item_ordinality
            ),
            '[]'::jsonb
          )
          from jsonb_array_elements(service_orders.equipment) with ordinality
            as stored_item(equipment_item, item_ordinality)
        )
        else equipment
      end,
      started_at = case
        when p_new_status = 'dikerjakan' and started_at is null then now()
        else started_at
      end,
      completed_at = case
        when p_new_status = 'selesai' and completed_at is null then now()
        else completed_at
      end,
      picked_up_at = case
        when p_new_status = 'diambil' and picked_up_at is null then now()
        else picked_up_at
      end
  where id = p_order_id
  returning * into v_row;

  insert into public.service_status_history
    (order_id, from_status, to_status, note, changed_by)
  values
    (p_order_id, v_old_status, p_new_status, p_note, auth.uid());

  if p_new_status = 'diambil' and p_warranty_days is not null then
    insert into public.service_warranties
      (order_id, duration_days, starts_at, terms, created_by)
    values
      (p_order_id, p_warranty_days, v_row.picked_up_at, p_warranty_terms, auth.uid())
    on conflict (order_id) do nothing;
  end if;

  return v_row;
end;
$$;

revoke all on function public.change_order_status(
  uuid, public.service_status, text, integer, text, text[], text[]
) from public, anon;
grant execute on function public.change_order_status(
  uuid, public.service_status, text, integer, text, text[], text[]
) to authenticated;

notify pgrst, 'reload schema';

commit;

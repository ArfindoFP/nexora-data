begin;

-- Master kategori sparepart. Kategori wajib dipilih di form sparepart dan
-- punya kode awalan SKU sendiri (NXD-{KODE}-{0001}).
create table public.sparepart_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint sparepart_categories_name_unique unique (name),
  constraint sparepart_categories_code_unique unique (code),
  constraint sparepart_categories_name_length check (char_length(btrim(name)) between 1 and 80),
  constraint sparepart_categories_code_format check (code ~ '^[A-Z]{2,6}$')
);

create unique index sparepart_categories_name_lower_idx
  on public.sparepart_categories (lower(btrim(name)));

create trigger sparepart_categories_set_updated_at
before update on public.sparepart_categories
for each row execute function public.set_updated_at();

insert into public.sparepart_categories (name, code) values
  ('LCD / Layar', 'LCD'),
  ('Baterai', 'BAT'),
  ('Keyboard', 'KBD'),
  ('RAM', 'RAM'),
  ('SSD', 'SSD'),
  ('Konektor', 'KON'),
  ('Mesin', 'MSN'),
  ('Aksesori', 'AKS')
on conflict do nothing;

-- Samakan nilai kategori lama dengan nama kanonik kategori bawaan.
update public.spareparts
set category = case lower(btrim(category))
  when 'lcd' then 'LCD / Layar'
  when 'layar' then 'LCD / Layar'
  when 'lcd / layar' then 'LCD / Layar'
  when 'lcd/layar' then 'LCD / Layar'
  when 'baterai' then 'Baterai'
  when 'bat' then 'Baterai'
  when 'keyboard' then 'Keyboard'
  when 'kbd' then 'Keyboard'
  when 'ram' then 'RAM'
  when 'ssd' then 'SSD'
  when 'konektor' then 'Konektor'
  when 'kon' then 'Konektor'
  when 'mesin' then 'Mesin'
  when 'msn' then 'Mesin'
  when 'aksesori' then 'Aksesori'
  when 'aksesoris' then 'Aksesori'
  when 'aks' then 'Aksesori'
  else btrim(category)
end
where category is not null;

alter table public.spareparts
  alter column category set not null,
  add constraint spareparts_category_fkey
    foreign key (category)
    references public.sparepart_categories (name)
    on update cascade
    on delete restrict;

create index spareparts_category_idx on public.spareparts (category);

alter table public.sparepart_categories enable row level security;
revoke all on public.sparepart_categories from anon;
grant select, insert, update, delete on public.sparepart_categories to authenticated;

drop policy if exists sparepart_categories_select_staff on public.sparepart_categories;
create policy sparepart_categories_select_staff
on public.sparepart_categories
for select
to authenticated
using (public.has_permission('spareparts', 'view'));

drop policy if exists sparepart_categories_insert_staff on public.sparepart_categories;
create policy sparepart_categories_insert_staff
on public.sparepart_categories
for insert
to authenticated
with check (public.has_permission('spareparts', 'manage'));

drop policy if exists sparepart_categories_update_staff on public.sparepart_categories;
create policy sparepart_categories_update_staff
on public.sparepart_categories
for update
to authenticated
using (public.has_permission('spareparts', 'manage'))
with check (public.has_permission('spareparts', 'manage'));

drop policy if exists sparepart_categories_delete_staff on public.sparepart_categories;
create policy sparepart_categories_delete_staff
on public.sparepart_categories
for delete
to authenticated
using (public.has_permission('spareparts', 'delete'));

notify pgrst, 'reload schema';

commit;

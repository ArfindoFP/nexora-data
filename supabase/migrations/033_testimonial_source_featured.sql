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

begin;

alter table public.testimonials
  add column if not exists avatar_url text;

alter table public.testimonials
  add constraint testimonials_avatar_url_length
  check (avatar_url is null or char_length(avatar_url) between 1 and 500);

commit;
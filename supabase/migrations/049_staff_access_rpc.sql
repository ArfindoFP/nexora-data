-- 049: update profil + izin staf dalam satu transaksi.
-- p_permissions null = izin tidak disentuh; [] = hapus semua baris (owner).
begin;

create or replace function public.update_staff_access(
  p_profile_id uuid,
  p_role public.staff_role default null,
  p_is_active boolean default null,
  p_permissions jsonb default null,
  p_updated_by uuid default null
)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
begin
  update public.profiles
  set role = coalesce(p_role, role),
      is_active = coalesce(p_is_active, is_active)
  where id = p_profile_id
  returning * into v_profile;

  if not found then
    raise exception 'STAF_TIDAK_DITEMUKAN' using errcode = 'P0002';
  end if;

  if p_permissions is not null then
    delete from public.staff_permissions where profile_id = p_profile_id;

    insert into public.staff_permissions
      (profile_id, module, can_view, can_manage, can_delete, can_view_cost, updated_by)
    select
      p_profile_id,
      x.module,
      x.can_view,
      x.can_manage,
      x.can_delete,
      coalesce(x.can_view_cost, false),
      p_updated_by
    from jsonb_to_recordset(p_permissions) as x(
      module text,
      can_view boolean,
      can_manage boolean,
      can_delete boolean,
      can_view_cost boolean
    );
  end if;

  return v_profile;
end;
$$;

revoke all on function public.update_staff_access(uuid, public.staff_role, boolean, jsonb, uuid)
  from public, anon, authenticated;
grant execute on function public.update_staff_access(uuid, public.staff_role, boolean, jsonb, uuid)
  to service_role;

notify pgrst, 'reload schema';

commit;

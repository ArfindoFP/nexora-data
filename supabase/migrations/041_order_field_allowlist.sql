begin;

-- Allowlist: update langsung oleh teknisi hanya boleh menyentuh kolom yang
-- juga diizinkan aplikasi (lib/admin/order-access.ts). RPC change_order_status
-- (security definer) tetap boleh mengisi kolom waktu sistem.
create or replace function public.guard_order_technician_update()
returns trigger
language plpgsql
security invoker
set search_path = public, pg_temp
as $$
declare
  v_allowed text[];
begin
  if public.current_user_role() = 'teknisi' then
    v_allowed := case
      when current_user in ('authenticated', 'anon') then
        array['diagnosis', 'estimated_finish_at', 'status', 'updated_at']
      else
        array[
          'diagnosis',
          'estimated_finish_at',
          'status',
          'started_at',
          'completed_at',
          'updated_at'
        ]
    end;

    if (to_jsonb(new) - v_allowed) is distinct from (to_jsonb(old) - v_allowed) then
      raise exception 'ORDER_FIELD_FORBIDDEN' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

notify pgrst, 'reload schema';
commit;

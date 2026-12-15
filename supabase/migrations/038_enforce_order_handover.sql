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

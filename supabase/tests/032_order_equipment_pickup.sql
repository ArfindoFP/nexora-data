-- Uji regresi untuk migrasi 032.
-- Jalankan pada database disposable yang sudah menerapkan migrasi sampai 031
-- sebagai postgres, dengan psql -v ON_ERROR_STOP=1.
-- Seluruh fixture di-rollback saat skrip selesai.

begin;

create function pg_temp.create_test_pickup_order(
  p_status public.service_status default 'selesai',
  p_equipment jsonb default '[{"label":"Charger","returned":true},{"label":"Tas/case","returned":false}]'::jsonb
)
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_customer_id uuid;
  v_device_id uuid;
  v_order_id uuid;
begin
  insert into public.customers (full_name, phone)
  values (
    'Uji SpringCheck ' || gen_random_uuid()::text,
    '0' || lpad((floor(random() * 10000000000000))::bigint::text, 13, '0')
  )
  returning id into v_customer_id;

  insert into public.devices (customer_id, device_type, brand, model)
  values (v_customer_id, 'hp', 'Uji', 'SpringCheck')
  returning id into v_device_id;

  insert into public.service_orders (customer_id, device_id, complaint, status, equipment)
  values (v_customer_id, v_device_id, 'Uji pengembalian perlengkapan', p_status, p_equipment)
  returning id into v_order_id;

  return v_order_id;
end;
$$;

create function pg_temp.reject_test_warranty()
returns trigger
language plpgsql
as $$
begin
  if new.terms = 'UJI_GAGAL' then
    raise exception 'UJI_GAGAL';
  end if;
  return new;
end;
$$;

create trigger test_reject_pickup_warranty
before insert on public.service_warranties
for each row execute function pg_temp.reject_test_warranty();

do $$
declare
  v_order_id uuid;
  v_equipment jsonb;
  v_status public.service_status;
  v_history_before integer;
  v_warranty_count integer;
  v_failed boolean;
  v_stale_snapshot text[];
begin
  v_order_id := pg_temp.create_test_pickup_order();
  perform public.change_order_status(
    v_order_id, 'diambil', null, 7, null, array['Charger'], array['Charger', 'Tas/case']
  );

  select equipment, status into v_equipment, v_status
  from public.service_orders where id = v_order_id;
  if v_status <> 'diambil' or v_equipment <> '[{"label":"Charger","returned":true},{"label":"Tas/case","returned":false}]'::jsonb then
    raise exception 'CHECKLIST_TERPILIH_TIDAK_SESUAI: %, %', v_status, v_equipment;
  end if;
  if not exists (select 1 from public.service_warranties where order_id = v_order_id and duration_days = 7)
     or not exists (select 1 from public.service_status_history where order_id = v_order_id and to_status = 'diambil') then
    raise exception 'PICKUP_TIDAK_ATOMIK_DENGAN_GARANSI_DAN_RIWAYAT';
  end if;

  v_order_id := pg_temp.create_test_pickup_order();
  perform public.change_order_status(
    v_order_id, 'diambil', null, 7, null, array[]::text[], array['Charger', 'Tas/case']
  );
  select equipment into v_equipment from public.service_orders where id = v_order_id;
  if v_equipment <> '[{"label":"Charger","returned":false},{"label":"Tas/case","returned":false}]'::jsonb then
    raise exception 'CHECKLIST_KOSONG_TIDAK_MEMPERTAHANKAN_ITEM: %', v_equipment;
  end if;

  v_order_id := pg_temp.create_test_pickup_order();
  perform public.change_order_status(
    v_order_id, 'diambil', null, 7, null, array['Tas/case'], array['Charger', 'Tas/case']
  );
  select equipment into v_equipment from public.service_orders where id = v_order_id;
  if v_equipment <> '[{"label":"Charger","returned":false},{"label":"Tas/case","returned":true}]'::jsonb then
    raise exception 'CHECKLIST_TIDAK_MENGUBAH_BOOLEAN_ITEM_SAJA: %', v_equipment;
  end if;

  v_order_id := pg_temp.create_test_pickup_order();
  perform public.change_order_status(
    v_order_id, 'diambil', null, 7, null, null, array['Charger', 'Tas/case']
  );
  select equipment into v_equipment from public.service_orders where id = v_order_id;
  if v_equipment <> '[{"label":"Charger","returned":true},{"label":"Tas/case","returned":false}]'::jsonb then
    raise exception 'PEMANGGIL_LAMA_MENGUBAH_CHECKLIST: %', v_equipment;
  end if;

  v_order_id := pg_temp.create_test_pickup_order('dikerjakan');
  perform public.change_order_status(v_order_id, 'menunggu_sparepart', null, null, null, array['Charger']);
  select equipment into v_equipment from public.service_orders where id = v_order_id;
  if v_equipment <> '[{"label":"Charger","returned":true},{"label":"Tas/case","returned":false}]'::jsonb then
    raise exception 'STATUS_NON_PICKUP_MENGUBAH_CHECKLIST: %', v_equipment;
  end if;

  v_order_id := pg_temp.create_test_pickup_order();
  v_stale_snapshot := array['Charger'];
  update public.service_orders
  set equipment = equipment || '[{"label":"Adaptor","returned":false}]'::jsonb
  where id = v_order_id;
  v_failed := false;
  begin
    perform public.change_order_status(
      v_order_id, 'diambil', null, 7, null, array['Charger'], v_stale_snapshot
    );
  exception when sqlstate '22023' then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'SNAPSHOT_STALE_TIDAK_DITOLAK';
  end if;
  if (select status from public.service_orders where id = v_order_id) <> 'selesai'
     or (select equipment from public.service_orders where id = v_order_id)
       <> '[{"label":"Charger","returned":true},{"label":"Tas/case","returned":false},{"label":"Adaptor","returned":false}]'::jsonb then
    raise exception 'SNAPSHOT_STALE_MENGUBAH_ORDER';
  end if;

  v_order_id := pg_temp.create_test_pickup_order();
  select count(*) into v_history_before
  from public.service_status_history where order_id = v_order_id;
  v_failed := false;
  begin
    perform public.change_order_status(
      v_order_id, 'diambil', null, 7, 'UJI_GAGAL', array['Charger'], array['Charger', 'Tas/case']
    );
  exception when others then
    v_failed := true;
  end;
  if not v_failed then
    raise exception 'PICKUP_TIDAK_GAGAL_SAAT_GARANSI_DITOLAK';
  end if;

  select status, equipment into v_status, v_equipment
  from public.service_orders where id = v_order_id;
  select count(*) into v_warranty_count
  from public.service_warranties where order_id = v_order_id;
  if v_status <> 'selesai'
     or v_equipment <> '[{"label":"Charger","returned":true},{"label":"Tas/case","returned":false}]'::jsonb
     or (select count(*) from public.service_status_history where order_id = v_order_id) <> v_history_before
     or v_warranty_count <> 0 then
    raise exception 'PICKUP_GAGAL_TIDAK_ROLLBACK: %, %, %, %', v_status, v_equipment, v_history_before, v_warranty_count;
  end if;
end;
$$;

rollback;

-- Uji regresi untuk migrasi 031.
-- Jalankan pada database disposable yang sudah menerapkan migrasi sampai 030,
-- lalu ulangi sesudah 031. Jalankan dengan psql -v ON_ERROR_STOP=1.
-- Sebelum 031, pemeriksaan referral persen harus gagal; sesudah 031 semua lulus.
-- Seluruh fixture di-rollback saat skrip selesai.

begin;

create temporary table _test_session_init (id integer) on commit drop;

create function pg_temp.create_test_invoice()
returns uuid
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_customer_id uuid;
  v_device_id uuid;
  v_order_id uuid;
  v_invoice_id uuid;
begin
  insert into public.customers (full_name, phone)
  values (
    'Uji diskon referral ' || gen_random_uuid()::text,
    '7' || lpad((floor(random() * 10000000000000))::bigint::text, 13, '0')
  )
  returning id into v_customer_id;

  insert into public.devices (customer_id, device_type, brand, model)
  values (v_customer_id, 'hp', 'Uji', 'Referral')
  returning id into v_device_id;

  insert into public.service_orders (customer_id, device_id, complaint)
  values (v_customer_id, v_device_id, 'Uji hitung ulang diskon referral')
  returning id into v_order_id;

  select id into v_invoice_id
  from public.invoices
  where order_id = v_order_id;

  return v_invoice_id;
end;
$$;

do $$
declare
  v_percent_invoice uuid := pg_temp.create_test_invoice();
  v_amount_invoice uuid := pg_temp.create_test_invoice();
  v_manual_invoice uuid := pg_temp.create_test_invoice();
  v_percent_referral uuid;
  v_amount_referral uuid;
  v_second_item uuid;
  v_subtotal bigint;
  v_discount bigint;
  v_total bigint;
  v_pph21 bigint;
  v_status public.invoice_status;
begin
  insert into public.referral_codes (code, discount_type, discount_value)
  values ('UJI-PERSEN-' || substr(gen_random_uuid()::text, 1, 8), 'percent', 10)
  returning id into v_percent_referral;

  insert into public.referral_codes (code, discount_type, discount_value)
  values ('UJI-NOMINAL-' || substr(gen_random_uuid()::text, 1, 8), 'amount', 25000)
  returning id into v_amount_referral;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price)
  values (v_percent_invoice, 'Item awal referral persen', 1, 100000);

  update public.invoices
  set discount_amount = 10000,
      referral_code = (select code from public.referral_codes where id = v_percent_referral),
      referral_code_id = v_percent_referral,
      pph21_enabled = true
  where id = v_percent_invoice;

  update public.invoices
  set status = 'terkirim'
  where id = v_percent_invoice;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price)
  values (v_percent_invoice, 'Item tambahan referral persen', 1, 50000)
  returning id into v_second_item;

  select subtotal, discount_amount, total_amount, pph21_amount, status
  into v_subtotal, v_discount, v_total, v_pph21, v_status
  from public.invoices
  where id = v_percent_invoice;

  if row(v_subtotal, v_discount, v_total, v_pph21, v_status)
     is distinct from row(150000::bigint, 15000::bigint, 131625::bigint, 3375::bigint, 'terkirim'::public.invoice_status) then
    raise exception 'REGRESI_REFERRAL_PERSEN_INSERT: %, %, %, %, %',
      v_subtotal, v_discount, v_total, v_pph21, v_status;
  end if;

  update public.invoice_items
  set quantity = 2
  where id = v_second_item;

  select subtotal, discount_amount, total_amount, pph21_amount
  into v_subtotal, v_discount, v_total, v_pph21
  from public.invoices
  where id = v_percent_invoice;

  if row(v_subtotal, v_discount, v_total, v_pph21)
     is distinct from row(200000::bigint, 20000::bigint, 175500::bigint, 4500::bigint) then
    raise exception 'REGRESI_REFERRAL_PERSEN_UPDATE: %, %, %, %',
      v_subtotal, v_discount, v_total, v_pph21;
  end if;

  delete from public.invoice_items where id = v_second_item;

  select subtotal, discount_amount, total_amount, pph21_amount
  into v_subtotal, v_discount, v_total, v_pph21
  from public.invoices
  where id = v_percent_invoice;

  if row(v_subtotal, v_discount, v_total, v_pph21)
     is distinct from row(100000::bigint, 10000::bigint, 87750::bigint, 2250::bigint) then
    raise exception 'REGRESI_REFERRAL_PERSEN_DELETE: %, %, %, %',
      v_subtotal, v_discount, v_total, v_pph21;
  end if;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price)
  values (v_amount_invoice, 'Item awal referral nominal', 1, 100000);

  update public.invoices
  set discount_amount = 25000,
      referral_code = (select code from public.referral_codes where id = v_amount_referral),
      referral_code_id = v_amount_referral
  where id = v_amount_invoice;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price)
  values (v_amount_invoice, 'Item tambahan referral nominal', 1, 50000);

  select subtotal, discount_amount
  into v_subtotal, v_discount
  from public.invoices
  where id = v_amount_invoice;

  if row(v_subtotal, v_discount) is distinct from row(150000::bigint, 25000::bigint) then
    raise exception 'REGRESI_REFERRAL_NOMINAL: %, %', v_subtotal, v_discount;
  end if;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price)
  values (v_manual_invoice, 'Item awal diskon manual', 1, 100000);

  update public.invoices
  set discount_amount = 12000
  where id = v_manual_invoice;

  insert into public.invoice_items (invoice_id, description, quantity, unit_price)
  values (v_manual_invoice, 'Item tambahan diskon manual', 1, 50000);

  select subtotal, discount_amount
  into v_subtotal, v_discount
  from public.invoices
  where id = v_manual_invoice;

  if row(v_subtotal, v_discount) is distinct from row(150000::bigint, 12000::bigint) then
    raise exception 'REGRESI_DISKON_MANUAL: %, %', v_subtotal, v_discount;
  end if;
end;
$$;

rollback;

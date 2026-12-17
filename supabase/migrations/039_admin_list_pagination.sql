-- 039: RPC ringkasan & kandidat dropdown untuk paginasi server dashboard admin.
-- Semua fungsi security invoker agar RLS (termasuk batas teknisi) tetap berlaku.
begin;

-- Ringkasan kartu statistik Order Servis.
create or replace function public.admin_order_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'active', count(*) filter (where status not in ('selesai', 'diambil', 'batal')),
    'pending_approval', count(*) filter (where status = 'menunggu_persetujuan'),
    'total_amount', coalesce(sum(total_amount), 0)
  )
  from public.service_orders;
$$;

-- Ringkasan kartu statistik Perangkat.
create or replace function public.admin_device_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'with_serial', count(*) filter (where nullif(btrim(serial_number), '') is not null),
    'without_serial', count(*) filter (where nullif(btrim(serial_number), '') is null),
    'unique_customers', count(distinct customer_id)
  )
  from public.devices;
$$;

-- Ringkasan kartu statistik Invoice.
create or replace function public.admin_invoice_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'draft', count(*) filter (where status = 'draft'),
    'unpaid', count(*) filter (where status in ('draft', 'terkirim')),
    'outstanding', coalesce(sum(greatest(total_amount - paid_amount, 0)), 0)
  )
  from public.invoices;
$$;

-- Ringkasan kartu statistik Garansi.
create or replace function public.admin_warranty_summary()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', count(*),
    'active', count(*) filter (where expires_at > now()),
    'expired', count(*) filter (where expires_at <= now()),
    'without_warranty', (
      select count(*)
      from public.service_orders o
      where not exists (
        select 1 from public.service_warranties w where w.order_id = o.id
      )
    )
  )
  from public.service_warranties;
$$;

-- Kandidat order untuk form invoice: order yang belum punya invoice.
create or replace function public.list_invoice_candidate_orders(
  p_search text default '',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with search as (
    select case
      when coalesce(btrim(p_search), '') = '' then null
      else '%' || replace(replace(btrim(p_search), '%', '\%'), '_', '\_') || '%'
    end as pattern
  ),
  filtered as (
    select o.id, o.ticket_number, c.full_name, o.created_at
    from public.service_orders o
    left join public.customers c on c.id = o.customer_id
    cross join search s
    where not exists (
        select 1 from public.invoices i where i.order_id = o.id
      )
      and (
        s.pattern is null
        or o.ticket_number ilike s.pattern
        or c.full_name ilike s.pattern
      )
  ),
  limited as (
    select *
    from filtered
    order by created_at desc, id desc
    limit greatest(least(coalesce(p_limit, 50), 100), 1)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', l.id,
            'ticket_number', l.ticket_number,
            'customer', case when l.full_name is null then null
              else jsonb_build_object('full_name', l.full_name) end
          )
          order by l.created_at desc, l.id desc
        )
        from limited l
      ),
      '[]'::jsonb
    ),
    'total', (select count(*) from filtered)
  );
$$;

-- Kandidat order untuk form garansi: order yang belum punya garansi.
create or replace function public.list_warranty_candidate_orders(
  p_search text default '',
  p_limit integer default 50,
  p_offset integer default 0
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with search as (
    select case
      when coalesce(btrim(p_search), '') = '' then null
      else '%' || replace(replace(btrim(p_search), '%', '\%'), '_', '\_') || '%'
    end as pattern
  ),
  filtered as (
    select o.id, o.ticket_number, c.full_name, o.created_at
    from public.service_orders o
    left join public.customers c on c.id = o.customer_id
    cross join search s
    where not exists (
        select 1 from public.service_warranties w where w.order_id = o.id
      )
      and (
        s.pattern is null
        or o.ticket_number ilike s.pattern
        or c.full_name ilike s.pattern
      )
  ),
  limited as (
    select *
    from filtered
    order by created_at desc, id desc
    limit greatest(least(coalesce(p_limit, 50), 100), 1)
    offset greatest(coalesce(p_offset, 0), 0)
  )
  select jsonb_build_object(
    'items', coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'id', l.id,
            'ticket_number', l.ticket_number,
            'customer', case when l.full_name is null then null
              else jsonb_build_object('full_name', l.full_name) end
          )
          order by l.created_at desc, l.id desc
        )
        from limited l
      ),
      '[]'::jsonb
    ),
    'total', (select count(*) from filtered)
  );
$$;

revoke all on function public.admin_order_summary() from public, anon;
revoke all on function public.admin_device_summary() from public, anon;
revoke all on function public.admin_invoice_summary() from public, anon;
revoke all on function public.admin_warranty_summary() from public, anon;
revoke all on function public.list_invoice_candidate_orders(text, integer, integer) from public, anon;
revoke all on function public.list_warranty_candidate_orders(text, integer, integer) from public, anon;

grant execute on function public.admin_order_summary() to authenticated;
grant execute on function public.admin_device_summary() to authenticated;
grant execute on function public.admin_invoice_summary() to authenticated;
grant execute on function public.admin_warranty_summary() to authenticated;
grant execute on function public.list_invoice_candidate_orders(text, integer, integer) to authenticated;
grant execute on function public.list_warranty_candidate_orders(text, integer, integer) to authenticated;

commit;

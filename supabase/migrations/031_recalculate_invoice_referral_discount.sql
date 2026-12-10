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

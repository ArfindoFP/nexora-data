-- 047: tolak pembayaran yang melebihi sisa tagihan invoice.
-- Baris invoice dikunci FOR UPDATE agar insert paralel tidak lolos bersamaan.
begin;

create or replace function public.guard_payment_invoice_status()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_invoice public.invoices%rowtype;
  v_available bigint;
begin
  select * into v_invoice
  from public.invoices
  where id = new.invoice_id
  for update;

  if not found then
    raise exception 'INVOICE_BELUM_TERKIRIM' using errcode = '22023';
  end if;

  if tg_op = 'INSERT' then
    if v_invoice.status is distinct from 'terkirim' then
      raise exception 'INVOICE_BELUM_TERKIRIM' using errcode = '22023';
    end if;
    v_available := v_invoice.total_amount - v_invoice.paid_amount;
  elsif new.invoice_id is distinct from old.invoice_id then
    if v_invoice.status is distinct from 'terkirim' then
      raise exception 'INVOICE_BELUM_TERKIRIM' using errcode = '22023';
    end if;
    v_available := v_invoice.total_amount - v_invoice.paid_amount;
  else
    -- Koreksi nominal oleh owner: sisa dihitung tanpa nominal lama baris ini.
    v_available := v_invoice.total_amount - v_invoice.paid_amount + old.amount;
  end if;

  if new.amount > v_available then
    raise exception 'PEMBAYARAN_MELEBIHI_SISA' using errcode = '22023';
  end if;

  return new;
end;
$$;

drop trigger if exists payments_require_sent_invoice on public.payments;
create trigger payments_require_sent_invoice
before insert or update of amount, invoice_id on public.payments
for each row execute function public.guard_payment_invoice_status();

commit;

-- 048: item invoice hanya boleh berubah saat draft/terkirim.
-- Termasuk DELETE; cascade hapus invoice (baris induk sudah tidak ada saat
-- trigger anak jalan) tidak boleh ikut terblokir.
begin;

create or replace function public.guard_invoice_item_mutable()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_invoice_id uuid;
  v_status public.invoice_status;
begin
  v_invoice_id := case
    when tg_op = 'DELETE' then old.invoice_id
    else new.invoice_id
  end;

  select status into v_status
  from public.invoices
  where id = v_invoice_id;

  if v_status = 'batal' then
    raise exception 'INVOICE_BATAL_TIDAK_BOLEH_DIUBAH' using errcode = '22023';
  end if;

  if v_status = 'lunas' then
    raise exception 'INVOICE_LUNAS_TIDAK_BOLEH_DIUBAH' using errcode = '22023';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;

  return new;
end;
$$;

drop trigger if exists invoice_items_mutable on public.invoice_items;
create trigger invoice_items_mutable
before insert or update or delete on public.invoice_items
for each row execute function public.guard_invoice_item_mutable();

commit;

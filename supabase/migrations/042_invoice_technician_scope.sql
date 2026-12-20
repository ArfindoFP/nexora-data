begin;

drop policy if exists invoices_select_staff on public.invoices;
create policy invoices_select_staff on public.invoices
for select to authenticated
using (
  public.has_permission('invoices', 'view')
  and (
    public.is_admin_or_owner()
    or exists (
      select 1
      from public.service_orders so
      where so.id = invoices.order_id
        and so.assigned_technician_id = auth.uid()
    )
  )
);

drop policy if exists invoice_items_select_staff on public.invoice_items;
create policy invoice_items_select_staff on public.invoice_items
for select to authenticated
using (
  public.has_permission('invoices', 'view')
  and (
    public.is_admin_or_owner()
    or exists (
      select 1
      from public.invoices i
      join public.service_orders so on so.id = i.order_id
      where i.id = invoice_items.invoice_id
        and so.assigned_technician_id = auth.uid()
    )
  )
);

drop policy if exists payments_select_staff on public.payments;
create policy payments_select_staff on public.payments
for select to authenticated
using (
  public.has_permission('invoices', 'view')
  and (
    public.is_admin_or_owner()
    or exists (
      select 1
      from public.invoices i
      join public.service_orders so on so.id = i.order_id
      where i.id = payments.invoice_id
        and so.assigned_technician_id = auth.uid()
    )
  )
);

notify pgrst, 'reload schema';
commit;

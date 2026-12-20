begin;

drop policy if exists audit_logs_insert_staff on public.audit_logs;
create policy audit_logs_insert_staff on public.audit_logs
for insert to authenticated
with check (actor_id = auth.uid() and public.is_staff());

notify pgrst, 'reload schema';
commit;

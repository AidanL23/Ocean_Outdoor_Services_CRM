-- 011_past_client_wording.sql
-- Phase 8b: the status is shown as "Past client" (sentence case) everywhere in the app, so
-- delete_client()'s refusal messages say "Past client" too. The function is otherwise the
-- same as in 008_estimates_and_documents.sql.
--
-- Needs 008_estimates_and_documents.sql. Safe to re-run. Re-running 008 after this file
-- brings back the old wording: run this file again after it.

begin;

create or replace function public.delete_client(p_client_id uuid) returns void
language plpgsql
set search_path = ''
as $$
declare
  v_job_ids uuid[];
begin
  perform 1 from public.clients where id = p_client_id for update;
  if not found then
    raise exception 'This client no longer exists.';
  end if;

  select coalesce(array_agg(id), '{}') into v_job_ids
  from public.jobs where client_id = p_client_id;

  if exists (
    select 1 from public.invoices
    where document_type = 'invoice' and (client_id = p_client_id or job_id = any (v_job_ids))
  ) then
    raise exception 'This client has invoices, so they can''t be deleted. Set their status to Past client instead.';
  end if;

  if exists (
    select 1 from public.payments p
    join public.invoices i on i.id = p.invoice_id
    where i.client_id = p_client_id or i.job_id = any (v_job_ids)
  ) then
    raise exception 'This client has an estimate with a payment recorded, so they can''t be deleted. Set their status to Past client instead.';
  end if;

  delete from public.invoices where client_id = p_client_id or job_id = any (v_job_ids);
  delete from public.activity_logs where client_id = p_client_id or job_id = any (v_job_ids);
  delete from public.service_agreements where client_id = p_client_id;
  delete from public.jobs where id = any (v_job_ids);
  delete from public.properties where client_id = p_client_id;
  delete from public.clients where id = p_client_id;
end;
$$;

-- Only the app (service role) may call it (as in 005).
revoke execute on function public.delete_client(uuid) from public, anon, authenticated;
grant execute on function public.delete_client(uuid) to service_role;

commit;

-- 005_edit_delete.sql
-- Phase 4: edit and delete across the CRM.
--
-- 1. jobs.status: a CHECK on the allowed list (adds 'archived') and NOT NULL.
-- 2. invoices.status: a CHECK on the allowed list (adds 'void' and 'uncollectible'),
--    plus status_reason and status_date, which a void or uncollectible invoice must have.
-- 3. delete_client(), delete_job(), delete_agreement(): each deletes a row and what hangs
--    off it in one transaction, after checking the delete rule, so nothing is half-deleted.
--
-- Safe to re-run. If any job or invoice has a status outside the new lists (or a job has
-- none), it raises an error listing those values and changes nothing.

begin;

-- 1. Job statuses ------------------------------------------------------------------------
-- Allowed values match JOB_STATUSES in lib/jobs/status.ts.
do $$
declare
  bad text;
begin
  select string_agg(coalesce(quote_literal(status), 'NULL') || ' (' || n || ')', ', ')
  into bad
  from (
    select status, count(*) as n
    from public.jobs
    where status is null
       or status not in ('estimate', 'scheduled', 'in_progress', 'completed', 'invoiced', 'archived')
    group by status
  ) s;

  if bad is not null then
    raise exception 'Unexpected job statuses: %. Nothing was changed. Decide what these should become, then re-run.', bad;
  end if;
end $$;

alter table public.jobs
  alter column status set default 'estimate',
  alter column status set not null;
alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs
  add constraint jobs_status_check
  check (status in ('estimate', 'scheduled', 'in_progress', 'completed', 'invoiced', 'archived'));

-- 2. Invoice statuses ----------------------------------------------------------------------
-- Allowed values match INVOICE_STATUSES in lib/invoices/status.ts.
do $$
declare
  bad text;
begin
  select string_agg(quote_literal(status) || ' (' || n || ')', ', ')
  into bad
  from (
    select status, count(*) as n
    from public.invoices
    where status not in ('unpaid', 'paid', 'void', 'uncollectible')
    group by status
  ) s;

  if bad is not null then
    raise exception 'Unexpected invoice statuses: %. Nothing was changed. Decide what these should become, then re-run.', bad;
  end if;
end $$;

alter table public.invoices drop constraint if exists invoices_status_check;
alter table public.invoices
  add constraint invoices_status_check
  check (status in ('unpaid', 'paid', 'void', 'uncollectible'));

-- Why and when an invoice was voided or marked uncollectible. Cleared when it goes back
-- to unpaid or paid (only uncollectible can: void is final).
alter table public.invoices add column if not exists status_reason text;
alter table public.invoices add column if not exists status_date date;
alter table public.invoices drop constraint if exists invoices_status_reason_check;
alter table public.invoices
  add constraint invoices_status_reason_check
  check (
    status not in ('void', 'uncollectible')
    or (status_reason is not null and btrim(status_reason) <> '' and status_date is not null)
  );

-- 3. Deletes ---------------------------------------------------------------------------------
-- The messages are shown to the user as they are.

-- Deletes a client with their properties, jobs, notes and agreements (an agreement's
-- schedule, tasks, visits and extras cascade). Refused if the client has any invoice.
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
    where client_id = p_client_id or job_id = any (v_job_ids)
  ) then
    raise exception 'This client has invoices, so they can''t be deleted. Set their status to Past Client instead.';
  end if;

  delete from public.activity_logs where client_id = p_client_id or job_id = any (v_job_ids);
  delete from public.service_agreements where client_id = p_client_id;
  delete from public.jobs where id = any (v_job_ids);
  delete from public.properties where client_id = p_client_id;
  delete from public.clients where id = p_client_id;
end;
$$;

-- Deletes a job. Its notes stay on the client (no longer linked to the job), so Last
-- Contact doesn't change. Refused if an invoice uses the job: archive it instead.
-- Returns the job's client id.
create or replace function public.delete_job(p_job_id uuid) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_client_id uuid;
begin
  select client_id into v_client_id from public.jobs where id = p_job_id for update;
  if not found then
    raise exception 'This job no longer exists.';
  end if;

  if exists (select 1 from public.invoices where job_id = p_job_id) then
    raise exception 'This job has an invoice, so it can''t be deleted. Archive it instead.';
  end if;

  update public.activity_logs
  set job_id = null, client_id = coalesce(client_id, v_client_id)
  where job_id = p_job_id;
  delete from public.jobs where id = p_job_id;
  return v_client_id;
end;
$$;

-- Deletes an agreement with its schedule, tasks and visits. Refused once work is
-- recorded on it (a visit marked done, or any extra): end it instead.
-- Returns the agreement's client id.
create or replace function public.delete_agreement(p_agreement_id uuid) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_client_id uuid;
begin
  select client_id into v_client_id
  from public.service_agreements where id = p_agreement_id for update;
  if not found then
    raise exception 'This agreement no longer exists.';
  end if;

  if exists (
    select 1 from public.agreement_visits where agreement_id = p_agreement_id and status = 'done'
  ) or exists (
    select 1 from public.agreement_extras where agreement_id = p_agreement_id
  ) then
    raise exception 'This agreement has visits marked done or extras logged, so it can''t be deleted. End it instead.';
  end if;

  delete from public.service_agreements where id = p_agreement_id;
  return v_client_id;
end;
$$;

-- Only the app (service role) may call them.
revoke execute on function public.delete_client(uuid) from public, anon, authenticated;
revoke execute on function public.delete_job(uuid) from public, anon, authenticated;
revoke execute on function public.delete_agreement(uuid) from public, anon, authenticated;
grant execute on function public.delete_client(uuid) to service_role;
grant execute on function public.delete_job(uuid) to service_role;
grant execute on function public.delete_agreement(uuid) to service_role;

commit;

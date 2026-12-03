-- 008_estimates_and_documents.sql
-- Phase 6a: estimates, payments, standard wording and stored PDFs.
--
-- 1. invoices holds estimates too: document_type is 'estimate' or 'invoice' (every
--    existing row is an invoice). An estimate always belongs to a project and is numbered
--    after it like an invoice (P1061, P1061-2), so a number is unique per document type.
--    Estimate statuses: draft, sent, accepted, declined, expired. On an estimate, due_date
--    is the "good until" date.
-- 2. New document fields: title, summary, allowance, deposit (amount and what it covers),
--    the standard wording copied from settings (editable per document), and estimate_id:
--    the estimate an invoice was created from.
-- 3. payments: date, amount, method and note. A deposit is a payment recorded on the
--    estimate; it moves to the invoice created from the estimate.
-- 4. document_pdfs: the PDFs saved as sent, kept in the private "documents" Storage bucket.
-- 5. Standard wording in app_settings (allowance paragraph, payment terms, approval and
--    scheduling, invoice message), with {placeholders} filled in from each document.
-- 6. create_invoice_from_estimate() and delete_estimate(); delete_client() and delete_job()
--    count only real invoices, and delete a project's estimates with it (refused if one
--    has a payment).
--
-- Safe to re-run. Stops (and changes nothing) on unexpected data.

begin;

-- 1. Document type, numbering per type, statuses ------------------------------------------
alter table public.invoices
  add column if not exists document_type text not null default 'invoice';

alter table public.invoices drop constraint if exists invoices_document_type_check;
alter table public.invoices
  add constraint invoices_document_type_check check (document_type in ('estimate', 'invoice'));

alter table public.invoices drop constraint if exists invoices_estimate_job_check;
alter table public.invoices
  add constraint invoices_estimate_job_check check (document_type = 'invoice' or job_id is not null);

-- Allowed values match INVOICE_STATUSES and ESTIMATE_STATUSES in lib/invoices/status.ts.
alter table public.invoices drop constraint if exists invoices_status_check;
alter table public.invoices
  add constraint invoices_status_check check (
    case document_type
      when 'invoice' then status in ('unpaid', 'paid', 'void', 'uncollectible')
      else status in ('draft', 'sent', 'accepted', 'declined', 'expired')
    end
  );

-- An estimate and an invoice of the same project share its number.
alter table public.invoices drop constraint if exists invoices_number_key;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'invoices_document_number_key') then
    alter table public.invoices
      add constraint invoices_document_number_key unique (document_type, number);
  end if;
end $$;

-- 2. Document fields -------------------------------------------------------------------------
alter table public.invoices
  add column if not exists title text,
  add column if not exists summary text,
  add column if not exists allowance_amount numeric(10, 2),
  add column if not exists deposit_amount numeric(10, 2),
  add column if not exists deposit_description text,
  add column if not exists allowance_text text,
  add column if not exists payment_terms_text text,
  add column if not exists approval_text text,
  add column if not exists payment_method_text text,
  add column if not exists estimate_id uuid references public.invoices (id);

alter table public.invoices drop constraint if exists invoices_amounts_check;
alter table public.invoices
  add constraint invoices_amounts_check check (
    (allowance_amount is null or allowance_amount > 0)
    and (deposit_amount is null or deposit_amount > 0)
  );

alter table public.invoices drop constraint if exists invoices_estimate_id_check;
alter table public.invoices
  add constraint invoices_estimate_id_check check (estimate_id is null or document_type = 'invoice');

create index if not exists invoices_job_id_idx on public.invoices (job_id);
create index if not exists invoices_estimate_id_idx on public.invoices (estimate_id);

-- Numbering (from 006): now per document type, and an estimate must have a project.
-- The type and source estimate can't change either.
create or replace function public.invoices_number()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  project integer;
  candidate text;
  n integer;
begin
  if tg_op = 'UPDATE' then
    if new.number is distinct from old.number
      or new.client_id is distinct from old.client_id
      or new.job_id is distinct from old.job_id
      or new.document_type is distinct from old.document_type
      or new.estimate_id is distinct from old.estimate_id then
      raise exception 'A document''s number, type, client and project can''t be changed (%).', old.number;
    end if;
    return new;
  end if;

  if new.document_type = 'estimate' and new.job_id is null then
    raise exception 'An estimate must belong to a project.';
  end if;

  if new.number is null then
    if new.job_id is not null then
      -- Locks the project, so two documents for it at once can't get the same number.
      select project_number into project from public.jobs where id = new.job_id for update;
      if project is null then
        raise exception 'Project % not found.', new.job_id;
      end if;
      -- P1087 for the first estimate (or invoice), then P1087-2, P1087-3, ... (skipping any taken).
      select count(*) + 1 into n
      from public.invoices
      where job_id = new.job_id and document_type = new.document_type and number like 'P%';
      loop
        candidate := 'P' || project || case when n > 1 then '-' || n else '' end;
        exit when not exists (
          select 1 from public.invoices where document_type = new.document_type and number = candidate
        );
        n := n + 1;
      end loop;
      new.number := candidate;
    else
      update public.app_settings
      set next_maintenance_number = next_maintenance_number + 1
      where id
      returning 'M' || (next_maintenance_number - 1) into new.number;
      if new.number is null then
        raise exception 'The app_settings row is missing.';
      end if;
    end if;
  elsif new.document_type = 'invoice' and new.number ~ '^M[0-9]+$' then
    -- An M number given on insert (an import): later ones start after it.
    update public.app_settings
    set next_maintenance_number = greatest(next_maintenance_number, substr(new.number, 2)::integer + 1)
    where id;
  end if;
  return new;
end;
$$;

-- 3. Payments --------------------------------------------------------------------------------
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  payment_date date not null,
  amount numeric(10, 2) not null constraint payments_amount_check check (amount > 0),
  method text,
  note text,
  is_deposit boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists payments_invoice_id_idx on public.payments (invoice_id);
alter table public.payments enable row level security;

-- 4. Stored PDFs -----------------------------------------------------------------------------
create table if not exists public.document_pdfs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  created_at timestamptz not null default now()
);
create index if not exists document_pdfs_invoice_id_idx on public.document_pdfs (invoice_id);
alter table public.document_pdfs enable row level security;

-- Private: the app reads and writes it with the service-role key.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 10485760, array['application/pdf'])
on conflict (id) do nothing;

-- 5. Standard wording ------------------------------------------------------------------------
alter table public.app_settings
  add column if not exists estimate_allowance_text text not null default
    'The expected project price is {expected_price}, based on the site conditions currently known. If unforeseen conditions are discovered during the work, we will explain the issue and receive your approval before proceeding with any additional work.' || E'\n\n' ||
    'Only actual, approved contingency costs will be added, up to a maximum of {allowance}. Any unused contingency will not be charged. The project will not exceed {max_price} unless a separate written change order is approved.',
  add column if not exists estimate_payment_terms_text text not null default
    'A {deposit} scheduling deposit is due upon acceptance. This allows {company_name} to reserve the schedule and secure the items needed to begin work.' || E'\n\n' ||
    'The remaining base balance of {balance} is due upon project completion, along with any contingency costs approved during the project.',
  add column if not exists estimate_approval_text text not null default
    'To approve this estimate, reply by email or text confirming your approval. Once approved, please send the {deposit} deposit by {payment_method}. We will then confirm the project schedule and coordinate the next steps.',
  add column if not exists invoice_message text not null default 'Thank you for working with us!';

-- 6. Functions -------------------------------------------------------------------------------
-- The messages are shown to the user as they are.

-- An invoice from an estimate: copies its title, summary, tax rate, payment method and lines,
-- moves its payments (the deposit) to the invoice, and marks it accepted. Returns the invoice id.
create or replace function public.create_invoice_from_estimate(
  p_estimate_id uuid,
  p_invoice_date date,
  p_due_date date
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  e public.invoices;
  v_invoice_id uuid;
begin
  select * into e from public.invoices where id = p_estimate_id for update;
  if not found or e.document_type <> 'estimate' then
    raise exception 'This estimate no longer exists.';
  end if;
  if e.status = 'declined' then
    raise exception 'This estimate was declined. Mark it accepted first if the work is going ahead.';
  end if;
  -- One invoice per estimate: a second invoice for the project is made with New Invoice.
  if exists (select 1 from public.invoices where estimate_id = p_estimate_id) then
    raise exception 'An invoice was already created from this estimate.';
  end if;
  if p_due_date is not null and p_due_date < p_invoice_date then
    raise exception 'The due date can''t be before the invoice date.';
  end if;

  insert into public.invoices (
    document_type, status, client_id, job_id, estimate_id, invoice_date, due_date,
    title, summary, tax_rate, payment_method_text, message
  )
  select
    'invoice', 'unpaid', e.client_id, e.job_id, e.id, p_invoice_date, p_due_date,
    e.title, e.summary, e.tax_rate, e.payment_method_text, nullif(s.invoice_message, '')
  from public.app_settings s
  where s.id
  returning id into v_invoice_id;
  if v_invoice_id is null then
    raise exception 'The app_settings row is missing.';
  end if;

  insert into public.invoice_line_items (
    invoice_id, line_date, description, action, qty, unit_price, discount_pct, sort_order
  )
  select v_invoice_id, line_date, description, action, qty, unit_price, discount_pct, sort_order
  from public.invoice_line_items
  where invoice_id = p_estimate_id;

  update public.payments
  set invoice_id = v_invoice_id, is_deposit = true
  where invoice_id = p_estimate_id;

  update public.invoices
  set status = 'accepted'
  where id = p_estimate_id and status in ('draft', 'sent', 'expired');

  return v_invoice_id;
end;
$$;

-- Deletes an estimate with its lines and stored PDF records. Refused once it has a payment
-- or an invoice was created from it: decline it instead. Returns its client id.
create or replace function public.delete_estimate(p_estimate_id uuid) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  e public.invoices;
begin
  select * into e from public.invoices where id = p_estimate_id for update;
  if not found or e.document_type <> 'estimate' then
    raise exception 'This estimate no longer exists.';
  end if;
  if exists (select 1 from public.payments where invoice_id = p_estimate_id) then
    raise exception 'This estimate has a payment recorded, so it can''t be deleted. Mark it declined instead.';
  end if;
  if exists (select 1 from public.invoices where estimate_id = p_estimate_id) then
    raise exception 'An invoice was created from this estimate, so it can''t be deleted.';
  end if;

  delete from public.invoices where id = p_estimate_id;
  return e.client_id;
end;
$$;

-- As in 005, but estimates don't count as invoices: they are deleted with the client,
-- unless one has a payment.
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
    raise exception 'This client has invoices, so they can''t be deleted. Set their status to Past Client instead.';
  end if;

  if exists (
    select 1 from public.payments p
    join public.invoices i on i.id = p.invoice_id
    where i.client_id = p_client_id or i.job_id = any (v_job_ids)
  ) then
    raise exception 'This client has an estimate with a payment recorded, so they can''t be deleted. Set their status to Past Client instead.';
  end if;

  delete from public.invoices where client_id = p_client_id or job_id = any (v_job_ids);
  delete from public.activity_logs where client_id = p_client_id or job_id = any (v_job_ids);
  delete from public.service_agreements where client_id = p_client_id;
  delete from public.jobs where id = any (v_job_ids);
  delete from public.properties where client_id = p_client_id;
  delete from public.clients where id = p_client_id;
end;
$$;

-- As in 006, but a project's estimates are deleted with it, unless one has a payment.
create or replace function public.delete_job(p_job_id uuid) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_client_id uuid;
begin
  select client_id into v_client_id from public.jobs where id = p_job_id for update;
  if not found then
    raise exception 'This project no longer exists.';
  end if;

  if exists (select 1 from public.invoices where job_id = p_job_id and document_type = 'invoice') then
    raise exception 'This project has an invoice, so it can''t be deleted. Archive it instead.';
  end if;

  if exists (
    select 1 from public.payments p
    join public.invoices i on i.id = p.invoice_id
    where i.job_id = p_job_id
  ) then
    raise exception 'This project has an estimate with a payment recorded, so it can''t be deleted. Archive it instead.';
  end if;

  delete from public.invoices where job_id = p_job_id;
  update public.activity_logs
  set job_id = null, client_id = coalesce(client_id, v_client_id)
  where job_id = p_job_id;
  delete from public.jobs where id = p_job_id;
  return v_client_id;
end;
$$;

-- Only the app (service role) may call them.
revoke execute on function public.create_invoice_from_estimate(uuid, date, date) from public, anon, authenticated;
revoke execute on function public.delete_estimate(uuid) from public, anon, authenticated;
grant execute on function public.create_invoice_from_estimate(uuid, date, date) to service_role;
grant execute on function public.delete_estimate(uuid) to service_role;

commit;

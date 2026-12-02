-- 006_company_and_numbering.sql
-- Phase 5: company profile in settings, P/M numbering.
--
-- 1. app_settings gains the company profile (name, address, phone, email, sender email,
--    payment instructions, logo), document defaults (default tax rate, estimate valid
--    days, invoice due days) and the next project (P) and maintenance (M) numbers.
-- 2. jobs.project_number: every project gets one (shown as P1087). Existing projects are
--    numbered in the order they were created, starting at the next project number.
--    A new project gets the next number automatically; the number never changes.
-- 3. invoices.number: an invoice for a project is numbered after it (P1087, then P1087-2,
--    P1087-3, ...); one with no project is a maintenance invoice and gets the next
--    M number (M11001). Invoices that already exist keep their plain number ("12").
--    An invoice's client, project and number can't change once it's created.
--    A number supplied on insert (an import) is kept, and the next numbers move past it.
-- 4. A private Storage bucket "branding" for the logo (read and written by the app
--    with the service-role key only).
-- 5. delete_job() (from 005) says "project" in its messages: Jobs are called Projects on
--    screen from Phase 5. Otherwise unchanged.
--
-- Safe to re-run: every step checks whether it has already been done. Stops (and
-- changes nothing) if a number would clash with one already used.

begin;

-- 1. Company profile and numbering settings -----------------------------------
insert into public.app_settings (id) values (true)
on conflict (id) do nothing;

alter table public.app_settings
  add column if not exists company_name text not null default '',
  add column if not exists company_address text not null default '',
  add column if not exists company_phone text not null default '',
  add column if not exists company_email text not null default '',
  add column if not exists sender_email text not null default '',
  add column if not exists payment_instructions text not null default '',
  add column if not exists logo_path text,
  add column if not exists default_tax_rate numeric not null default 0,
  add column if not exists estimate_valid_days integer not null default 15,
  add column if not exists invoice_due_days integer not null default 10,
  add column if not exists next_project_number integer not null default 1001,
  add column if not exists next_maintenance_number integer not null default 11001;

alter table public.app_settings
  drop constraint if exists app_settings_documents_check;
alter table public.app_settings
  add constraint app_settings_documents_check check (
    default_tax_rate >= 0 and default_tax_rate <= 1
    and estimate_valid_days >= 0
    and invoice_due_days >= 0
    and next_project_number >= 1
    and next_maintenance_number >= 1
  );

-- 2. Project numbers ---------------------------------------------------------------
alter table public.jobs
  add column if not exists project_number integer;

-- Existing projects, oldest first, from the next project number on.
with numbered as (
  select
    j.id,
    s.next_project_number + row_number() over (order by j.created_at nulls first, j.id) - 1 as n
  from public.jobs j
  cross join public.app_settings s
  where j.project_number is null
)
update public.jobs j
set project_number = numbered.n
from numbered
where j.id = numbered.id;

update public.app_settings
set next_project_number = greatest(
  next_project_number,
  (select coalesce(max(project_number), 0) + 1 from public.jobs)
);

alter table public.jobs
  alter column project_number set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'jobs_project_number_key') then
    -- Fails (and rolls back) if two projects share a number.
    alter table public.jobs add constraint jobs_project_number_key unique (project_number);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'jobs_project_number_check') then
    alter table public.jobs add constraint jobs_project_number_check check (project_number >= 1);
  end if;
end $$;

create or replace function public.jobs_project_number()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.project_number is distinct from old.project_number then
      raise exception 'A project''s number can''t be changed (P%).', old.project_number;
    end if;
    return new;
  end if;

  if new.project_number is null then
    update public.app_settings
    set next_project_number = next_project_number + 1
    where id
    returning next_project_number - 1 into new.project_number;
    if new.project_number is null then
      raise exception 'The app_settings row is missing.';
    end if;
  else
    -- A number given on insert (an import): later projects start after it.
    update public.app_settings
    set next_project_number = greatest(next_project_number, new.project_number + 1)
    where id;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_project_number on public.jobs;
create trigger jobs_project_number
  before insert or update on public.jobs
  for each row execute function public.jobs_project_number();

-- 3. Invoice numbers -----------------------------------------------------------------
alter table public.invoices
  add column if not exists number text;

-- Existing invoices keep their plain number.
update public.invoices
set number = invoice_number::text
where number is null;

alter table public.invoices
  alter column number set not null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'invoices_number_key') then
    -- Fails (and rolls back) if two invoices share a number.
    alter table public.invoices add constraint invoices_number_key unique (number);
  end if;
end $$;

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
      or new.job_id is distinct from old.job_id then
      raise exception 'An invoice''s number, client and project can''t be changed (invoice %).', old.number;
    end if;
    return new;
  end if;

  if new.number is null then
    if new.job_id is not null then
      -- Locks the project, so two invoices for it at once can't get the same number.
      select project_number into project from public.jobs where id = new.job_id for update;
      if project is null then
        raise exception 'Project % not found.', new.job_id;
      end if;
      -- P1087 for the first invoice, then P1087-2, P1087-3, ... (skipping any taken).
      select count(*) + 1 into n
      from public.invoices
      where job_id = new.job_id and number like 'P%';
      loop
        candidate := 'P' || project || case when n > 1 then '-' || n else '' end;
        exit when not exists (select 1 from public.invoices where number = candidate);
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
  elsif new.number ~ '^M[0-9]+$' then
    -- An M number given on insert (an import): later ones start after it.
    update public.app_settings
    set next_maintenance_number = greatest(next_maintenance_number, substr(new.number, 2)::integer + 1)
    where id;
  end if;
  return new;
end;
$$;

drop trigger if exists invoices_number on public.invoices;
create trigger invoices_number
  before insert or update on public.invoices
  for each row execute function public.invoices_number();

-- 4. Logo storage --------------------------------------------------------------------
-- Private: the app reads the logo with the service-role key and serves it itself.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('branding', 'branding', false, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

-- 5. delete_job() wording -------------------------------------------------------------
-- Same as in 005 apart from the messages. Replacing it keeps its grants.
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

  if exists (select 1 from public.invoices where job_id = p_job_id) then
    raise exception 'This project has an invoice, so it can''t be deleted. Archive it instead.';
  end if;

  update public.activity_logs
  set job_id = null, client_id = coalesce(client_id, v_client_id)
  where job_id = p_job_id;
  delete from public.jobs where id = p_job_id;
  return v_client_id;
end;
$$;

commit;

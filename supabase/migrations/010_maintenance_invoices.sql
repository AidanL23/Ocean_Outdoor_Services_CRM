-- 010_maintenance_invoices.sql
-- Phase 7: drafted monthly maintenance invoices.
--
-- 1. A maintenance invoice (no project) can be a draft: no number until it is finalised
--    (draft -> unpaid), when it gets the next M number. A draft can be deleted, so deleted
--    drafts leave no gaps. invoices.billing_month is the month a drafted invoice bills.
-- 2. invoice_line_items says what each line bills: a flat-monthly agreement's month
--    (agreement_id + billing_month), a per-visit visit (visit_id) or an extra (extra_id).
--    Unique indexes stop anything being billed twice. Voiding an invoice releases its lines
--    (billing_released), so they can be billed again.
-- 3. What is on a finalised invoice can't be removed or changed underneath it; what is on a
--    draft comes off the draft (a visit or extra moved within its month stays, with the new
--    date). Once billed, an agreement's start month and billing type can't change, nor can its
--    billing months drop below a month already billed.
-- 4. service_agreements.ended_on: a flat-monthly agreement bills no month after the one it
--    ended in.
-- 5. add_to_maintenance_draft(): adds the lines not yet billed to a client's draft for a
--    month, creating the draft only if there is something to add.
--
-- Needs 009_contracts.sql. Safe to re-run.

begin;

-- 1. Draft invoices ----------------------------------------------------------------------
alter table public.invoices add column if not exists billing_month date;
alter table public.invoices alter column number drop not null;

-- Allowed values match INVOICE_STATUSES and ESTIMATE_STATUSES in lib/invoices/status.ts.
alter table public.invoices drop constraint if exists invoices_status_check;
alter table public.invoices
  add constraint invoices_status_check check (
    case document_type
      when 'invoice' then status in ('draft', 'unpaid', 'paid', 'void', 'uncollectible')
      else status in ('draft', 'sent', 'accepted', 'declined', 'expired')
    end
  );

-- Only a draft invoice has no number (estimates always have one, drafts included), and a
-- draft invoice is always a maintenance one.
alter table public.invoices drop constraint if exists invoices_draft_check;
alter table public.invoices
  add constraint invoices_draft_check check (
    case
      when document_type = 'invoice' and status = 'draft' then number is null and job_id is null
      else number is not null
    end
  );

alter table public.invoices drop constraint if exists invoices_billing_month_check;
alter table public.invoices
  add constraint invoices_billing_month_check check (
    billing_month is null
    or (document_type = 'invoice' and job_id is null and extract(day from billing_month) = 1)
  );

-- One open draft per client and month.
create unique index if not exists invoices_draft_month_key
  on public.invoices (client_id, billing_month)
  where status = 'draft' and billing_month is not null;

-- Numbering (from 008): a draft invoice gets no number, and takes the next M number when it
-- is finalised. A draft can only become unpaid, and nothing goes back to draft.
create or replace function public.invoices_number()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  project integer;
  candidate text;
  n integer;
  finalising boolean := false;
begin
  if tg_op = 'UPDATE' then
    if old.document_type = 'invoice' and old.status is distinct from new.status then
      if new.status = 'draft' then
        raise exception 'A finalised invoice can''t go back to a draft.';
      end if;
      if old.status = 'draft' then
        if new.status <> 'unpaid' then
          raise exception 'A draft invoice can only be finalised or deleted.';
        end if;
        finalising := true;
      end if;
    end if;

    if (new.number is distinct from old.number and not finalising)
      or new.client_id is distinct from old.client_id
      or new.job_id is distinct from old.job_id
      or new.document_type is distinct from old.document_type
      or new.estimate_id is distinct from old.estimate_id then
      raise exception 'A document''s number, type, client and project can''t be changed (%).',
        coalesce(old.number, 'draft');
    end if;

    if finalising then
      update public.app_settings
      set next_maintenance_number = next_maintenance_number + 1
      where id
      returning 'M' || (next_maintenance_number - 1) into new.number;
      if new.number is null then
        raise exception 'The app_settings row is missing.';
      end if;
    end if;
    return new;
  end if;

  if new.document_type = 'estimate' and new.job_id is null then
    raise exception 'An estimate must belong to a project.';
  end if;

  if new.document_type = 'invoice' and new.status = 'draft' then
    -- invoices_draft_check refuses a number or a project on it.
    return new;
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

-- 2. What a line bills -------------------------------------------------------------------
alter table public.invoice_line_items
  add column if not exists agreement_id uuid references public.service_agreements (id) on delete set null,
  add column if not exists billing_month date,
  add column if not exists visit_id uuid references public.agreement_visits (id) on delete set null,
  add column if not exists extra_id uuid references public.agreement_extras (id) on delete set null,
  add column if not exists billing_released boolean not null default false;

alter table public.invoice_line_items drop constraint if exists invoice_line_items_source_check;
alter table public.invoice_line_items
  add constraint invoice_line_items_source_check check (
    num_nonnulls(agreement_id, visit_id, extra_id) <= 1
    and (agreement_id is null or billing_month is not null)
  );

create unique index if not exists invoice_line_items_month_key
  on public.invoice_line_items (agreement_id, billing_month)
  where agreement_id is not null and not billing_released;
create unique index if not exists invoice_line_items_visit_key
  on public.invoice_line_items (visit_id)
  where visit_id is not null and not billing_released;
create unique index if not exists invoice_line_items_extra_key
  on public.invoice_line_items (extra_id)
  where extra_id is not null and not billing_released;

-- Voiding releases what the invoice billed. Void is final, so it is never taken back.
create or replace function public.invoice_release_billing()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.invoice_line_items set billing_released = true where invoice_id = new.id;
  return new;
end;
$$;

drop trigger if exists invoices_release_billing on public.invoices;
create trigger invoices_release_billing
  after update of status on public.invoices
  for each row
  when (new.status = 'void' and old.status is distinct from new.status)
  execute function public.invoice_release_billing();

-- 3. Billed items stay put ---------------------------------------------------------------
-- A line that bills something can't be removed from a finalised invoice (void it instead).
-- When the whole invoice is deleted, its row is already gone and the lines go with it.
create or replace function public.invoice_line_billed_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not old.billing_released
    and num_nonnulls(old.agreement_id, old.visit_id, old.extra_id) > 0
    and exists (
      select 1 from public.invoices
      where id = old.invoice_id and document_type = 'invoice' and status <> 'draft'
    ) then
    raise exception 'This line bills agreement work, so it can''t be removed from a finalised invoice. Void the invoice instead.';
  end if;
  return old;
end;
$$;

drop trigger if exists invoice_line_items_billed_guard on public.invoice_line_items;
create trigger invoice_line_items_billed_guard
  before delete on public.invoice_line_items
  for each row execute function public.invoice_line_billed_guard();

-- Whether a line bills this visit, extra or flat-monthly agreement. p_column says which.
create or replace function public.line_bills(l public.invoice_line_items, p_column text, p_id uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select not l.billing_released and case p_column
    when 'visit' then l.visit_id = p_id
    when 'extra' then l.extra_id = p_id
    else l.agreement_id = p_id
  end;
$$;

-- Refuses a change to something on a finalised invoice.
create or replace function public.refuse_if_finalised(p_column text, p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_number text;
begin
  select i.number into v_number
  from public.invoice_line_items l
  join public.invoices i on i.id = l.invoice_id
  where public.line_bills(l, p_column, p_id) and i.status <> 'draft'
  limit 1;
  if found then
    raise exception 'This is billed on invoice %, so it can''t be removed or changed. Void that invoice first.', v_number;
  end if;
end;
$$;

-- Before something billed is removed or changes what it bills: refused if it is on a
-- finalised invoice; otherwise its line comes off the draft.
create or replace function public.release_from_drafts(p_column text, p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.refuse_if_finalised(p_column, p_id);
  delete from public.invoice_line_items l where public.line_bills(l, p_column, p_id);
end;
$$;

-- Before a billed visit or extra moves within its month: the draft line stays, with any
-- price typed on it, and takes the new date.
create or replace function public.redate_on_drafts(p_column text, p_id uuid, p_date date)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform public.refuse_if_finalised(p_column, p_id);
  update public.invoice_line_items l set line_date = p_date where public.line_bills(l, p_column, p_id);
end;
$$;

create or replace function public.billed_visit_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.release_from_drafts('visit', old.id);
    return old;
  end if;
  if old.status = 'done' and new.status <> 'done' then
    perform public.release_from_drafts('visit', old.id);
  elsif new.visit_date is distinct from old.visit_date then
    if date_trunc('month', new.visit_date) = date_trunc('month', old.visit_date) then
      perform public.redate_on_drafts('visit', old.id, new.visit_date);
    else
      perform public.release_from_drafts('visit', old.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists agreement_visits_billed_guard on public.agreement_visits;
create trigger agreement_visits_billed_guard
  before update of visit_date, status or delete on public.agreement_visits
  for each row execute function public.billed_visit_guard();

create or replace function public.billed_extra_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    perform public.release_from_drafts('extra', old.id);
    return old;
  end if;
  if new.price is distinct from old.price
    or date_trunc('month', new.extra_date) <> date_trunc('month', old.extra_date) then
    perform public.release_from_drafts('extra', old.id);
  elsif new.extra_date is distinct from old.extra_date then
    perform public.redate_on_drafts('extra', old.id, new.extra_date);
  end if;
  return new;
end;
$$;

drop trigger if exists agreement_extras_billed_guard on public.agreement_extras;
create trigger agreement_extras_billed_guard
  before update of extra_date, price or delete on public.agreement_extras
  for each row execute function public.billed_extra_guard();

-- An agreement edited after billing. Its start month fixes which months it charges, and its
-- billing type whether it charges months or visits, so neither changes once that is on a
-- finalised invoice, and its billing months can't be cut back past a month that is. When any
-- billing detail changes, its lines come off drafts, to be
-- added again as the agreement now is.
create or replace function public.billed_agreement_change()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  type_changed boolean := new.billing_type is distinct from old.billing_type;
  start_moved boolean := date_trunc('month', new.start_date) <> date_trunc('month', old.start_date);
  v_number text;
  v_months integer;
begin
  if not (
    type_changed or start_moved
    or new.billing_months is distinct from old.billing_months
    or new.monthly_price is distinct from old.monthly_price
  ) then
    return new;
  end if;

  if type_changed or start_moved then
    select i.number into v_number
    from public.invoice_line_items l
    join public.invoices i on i.id = l.invoice_id
    where not l.billing_released and i.status <> 'draft'
      and (
        l.agreement_id = old.id
        or (type_changed and l.visit_id in (select id from public.agreement_visits where agreement_id = old.id))
      )
    limit 1;
    if found then
      raise exception 'This agreement is billed on invoice %, so its % can''t change. Void that invoice first, or end the agreement and make a new one.',
        v_number, case when type_changed then 'billing type' else 'start month' end;
    end if;
  end if;

  -- The latest month on a finalised invoice, counted from the start month (the first is 1).
  if new.billing_months < old.billing_months then
    select i.number,
      (extract(year from l.billing_month) - extract(year from old.start_date)) * 12
        + extract(month from l.billing_month) - extract(month from old.start_date) + 1
    into v_number, v_months
    from public.invoice_line_items l
    join public.invoices i on i.id = l.invoice_id
    where not l.billing_released and i.status <> 'draft' and l.agreement_id = old.id
    order by l.billing_month desc
    limit 1;
    if v_months > new.billing_months then
      raise exception 'This agreement is billed on invoice %, so it needs at least % billing months. Void that invoice first.',
        v_number, v_months;
    end if;
  end if;

  delete from public.invoice_line_items l
  using public.invoices i
  where i.id = l.invoice_id and i.status = 'draft' and not l.billing_released
    and (
      l.agreement_id = old.id
      or (type_changed and l.visit_id in (select id from public.agreement_visits where agreement_id = old.id))
    );
  return new;
end;
$$;

drop trigger if exists service_agreements_billed_change on public.service_agreements;
create trigger service_agreements_billed_change
  before update of billing_type, start_date, billing_months, monthly_price on public.service_agreements
  for each row execute function public.billed_agreement_change();

create or replace function public.billed_agreement_guard()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  -- Its visits and extras are checked by their own triggers as they cascade.
  perform public.release_from_drafts('agreement', old.id);
  return old;
end;
$$;

drop trigger if exists service_agreements_billed_guard on public.service_agreements;
create trigger service_agreements_billed_guard
  before delete on public.service_agreements
  for each row execute function public.billed_agreement_guard();

-- 4. When an agreement ended -------------------------------------------------------------
-- Agreements ended before this migration have no date and are billed to their end date.
alter table public.service_agreements add column if not exists ended_on date;

-- 5. Drafting ----------------------------------------------------------------------------
-- p_lines: [{agreement_id | visit_id | extra_id, line_date, description, price}], worked
-- out by lib/invoices/maintenance.ts. Lines already billed are left out. With p_create false
-- (something just logged) lines are only added to a draft that already exists.
-- Returns {"invoice_id": uuid | null, "created": boolean, "added": integer}.
create or replace function public.add_to_maintenance_draft(
  p_client_id uuid,
  p_month date,
  p_invoice_date date,
  p_due_date date,
  p_title text,
  p_lines jsonb,
  p_create boolean
) returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_invoice_id uuid;
  v_created boolean := false;
  v_new jsonb;
  v_sort integer;
  v_added integer;
begin
  -- Locks the client, so two runs at once can't make two drafts or bill a line twice.
  perform 1 from public.clients where id = p_client_id for update;
  if not found then
    raise exception 'This client no longer exists.';
  end if;

  select coalesce(jsonb_agg(l order by ord), '[]'::jsonb) into v_new
  from jsonb_array_elements(p_lines) with ordinality as t(l, ord)
  where not exists (
    select 1 from public.invoice_line_items x
    where not x.billing_released
      and (
        (x.agreement_id = (l->>'agreement_id')::uuid and x.billing_month = p_month)
        or x.visit_id = (l->>'visit_id')::uuid
        or x.extra_id = (l->>'extra_id')::uuid
      )
  );

  select id into v_invoice_id
  from public.invoices
  where client_id = p_client_id and billing_month = p_month and status = 'draft'
  for update;

  if jsonb_array_length(v_new) = 0 or (v_invoice_id is null and not p_create) then
    return jsonb_build_object('invoice_id', v_invoice_id, 'created', false, 'added', 0);
  end if;

  if v_invoice_id is null then
    insert into public.invoices (
      document_type, status, client_id, billing_month, invoice_date, due_date, title,
      tax_rate, message, payment_method_text
    )
    select
      'invoice', 'draft', p_client_id, p_month, p_invoice_date, p_due_date, p_title,
      s.default_tax_rate, nullif(s.invoice_message, ''), nullif(s.payment_instructions, '')
    from public.app_settings s
    where s.id
    returning id into v_invoice_id;
    if v_invoice_id is null then
      raise exception 'The app_settings row is missing.';
    end if;
    v_created := true;
  end if;

  select coalesce(max(sort_order), -1) into v_sort
  from public.invoice_line_items where invoice_id = v_invoice_id;

  insert into public.invoice_line_items (
    invoice_id, line_date, description, qty, unit_price, sort_order,
    agreement_id, billing_month, visit_id, extra_id
  )
  select
    v_invoice_id,
    (l->>'line_date')::date,
    l->>'description',
    1,
    (l->>'price')::numeric,
    v_sort + ord::integer,
    (l->>'agreement_id')::uuid,
    case when l->>'agreement_id' is null then null else p_month end,
    (l->>'visit_id')::uuid,
    (l->>'extra_id')::uuid
  from jsonb_array_elements(v_new) with ordinality as t(l, ord);
  get diagnostics v_added = row_count;

  return jsonb_build_object('invoice_id', v_invoice_id, 'created', v_created, 'added', v_added);
end;
$$;

-- Only the app (service role) may call them.
revoke execute on function public.add_to_maintenance_draft(uuid, date, date, date, text, jsonb, boolean)
  from public, anon, authenticated;
grant execute on function public.add_to_maintenance_draft(uuid, date, date, date, text, jsonb, boolean)
  to service_role;
revoke execute on function public.line_bills(public.invoice_line_items, text, uuid) from public, anon, authenticated;
grant execute on function public.line_bills(public.invoice_line_items, text, uuid) to service_role;
revoke execute on function public.refuse_if_finalised(text, uuid) from public, anon, authenticated;
grant execute on function public.refuse_if_finalised(text, uuid) to service_role;
revoke execute on function public.release_from_drafts(text, uuid) from public, anon, authenticated;
grant execute on function public.release_from_drafts(text, uuid) to service_role;
revoke execute on function public.redate_on_drafts(text, uuid, date) from public, anon, authenticated;
grant execute on function public.redate_on_drafts(text, uuid, date) to service_role;

commit;

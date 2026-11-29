-- 004_visits_and_extras.sql
-- Phase 3b: record what happened on each visit, and extras billed on top of an agreement.
--
-- 1. agreement_visits gains status (planned | done | skipped) and notes. Existing
--    visits become 'planned'.
-- 2. extra_services: the extras list edited on /settings (deactivated, never deleted).
--    Seeded only while empty, so a re-run never brings back a renamed or removed entry.
-- 3. agreement_extras: an extra added to an agreement, optionally at a visit. An extra
--    at a visit takes the visit's date, and moves with it when the visit is moved.
-- 4. save_service_agreement() no longer replaces every visit: visits whose date is
--    still in the schedule keep their status, notes and extras, and a save that would
--    drop a visit marked done or skipped fails.
--
-- Needs 003_service_agreements.sql. Safe to re-run: every step checks whether it has
-- already been done. If 003 is ever run again, run this again after it: 003 puts back
-- the old save_service_agreement(), which replaces every visit.

begin;

-- 1. Visit status and notes ---------------------------------------------------------
-- Allowed values match VISIT_STATUSES in lib/agreements/constants.ts.
alter table public.agreement_visits add column if not exists status text not null default 'planned';
alter table public.agreement_visits add column if not exists notes text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'agreement_visits_status_check'
      and conrelid = 'public.agreement_visits'::regclass
  ) then
    alter table public.agreement_visits
      add constraint agreement_visits_status_check check (status in ('planned', 'done', 'skipped'));
  end if;
end $$;

-- 2. Extras list -----------------------------------------------------------------------
create table if not exists public.extra_services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  -- Pre-fills the price when the extra is added; null means "type it each time".
  default_price numeric(10, 2),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint extra_services_name_check check (btrim(name) <> ''),
  constraint extra_services_price_check check (default_price is null or default_price >= 0)
);

create unique index if not exists extra_services_name_key
  on public.extra_services (lower(btrim(name)));

insert into public.extra_services (name, default_price, sort_order)
select v.name, v.default_price, v.sort_order
from (values
  ('Hedge trimming', null::numeric, 1),
  ('Pet waste cleaning fee', 20::numeric, 2)
) as v(name, default_price, sort_order)
where not exists (select 1 from public.extra_services);

-- 3. Extras on an agreement ----------------------------------------------------------
-- description and price are copied from the list when added, so renaming or
-- repricing an entry later doesn't change extras already logged.
create table if not exists public.agreement_extras (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.service_agreements (id) on delete cascade,
  -- Set when added at a visit. If the visit is removed, the extra stays on the agreement.
  visit_id uuid references public.agreement_visits (id) on delete set null,
  extra_date date not null,
  description text not null,
  price numeric(10, 2) not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint agreement_extras_description_check check (btrim(description) <> ''),
  constraint agreement_extras_price_check check (price >= 0)
);

create index if not exists agreement_extras_agreement_id_idx
  on public.agreement_extras (agreement_id);
create index if not exists agreement_extras_visit_id_idx
  on public.agreement_extras (visit_id);

-- When a visit is moved (weather), its extras move with it, so they are billed in the
-- month the visit actually happened.
-- A stored extra_date kept in step by this trigger, rather than one derived in a view:
-- an extra outlives its visit (visit_id goes null when the visit is removed) and must
-- keep a date, and every extra then has one date column to bill by month in Phase 7.
create or replace function public.agreement_visit_moved()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  update public.agreement_extras set extra_date = new.visit_date where visit_id = new.id;
  return new;
end;
$$;

drop trigger if exists agreement_visits_moved on public.agreement_visits;
create trigger agreement_visits_moved
  after update of visit_date on public.agreement_visits
  for each row
  when (old.visit_date is distinct from new.visit_date)
  execute function public.agreement_visit_moved();

-- The app reads and writes with the service-role key, which bypasses RLS.
-- With RLS on and no policies, the public anon key cannot read or change these.
alter table public.extra_services enable row level security;
alter table public.agreement_extras enable row level security;

-- 4. Save without losing recorded visits -------------------------------------------------
-- As in 003, except on update: visits are matched by date. A visit whose date is still
-- in p_visits keeps its row (status, notes, extras) and gets its part and price from
-- p_visits; one whose date isn't is deleted (its extras stay on the agreement). The app
-- always sends back the visits marked done or skipped, with their own price; if one is
-- missing (another tab, a stale page), the whole save fails and nothing changes.
create or replace function public.save_service_agreement(
  p_id uuid,
  p_agreement jsonb,
  p_parts jsonb,
  p_task_ids uuid[],
  p_visits jsonb
) returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_dates date[];
begin
  select coalesce(array_agg((v->>'visit_date')::date), '{}')
  into v_dates
  from jsonb_array_elements(coalesce(p_visits, '[]'::jsonb)) as t(v);

  if v_id is null then
    insert into public.service_agreements (
      client_id, property_id, service_type_id, billing_type, status, start_date, end_date,
      billing_months, monthly_price, price_per_visit, service_areas, notes, renewed_from_id
    ) values (
      (p_agreement->>'client_id')::uuid,
      (p_agreement->>'property_id')::uuid,
      (p_agreement->>'service_type_id')::uuid,
      p_agreement->>'billing_type',
      p_agreement->>'status',
      (p_agreement->>'start_date')::date,
      (p_agreement->>'end_date')::date,
      (p_agreement->>'billing_months')::integer,
      (p_agreement->>'monthly_price')::numeric,
      (p_agreement->>'price_per_visit')::numeric,
      p_agreement->>'service_areas',
      p_agreement->>'notes',
      (p_agreement->>'renewed_from_id')::uuid
    )
    returning id into v_id;
  else
    update public.service_agreements set
      property_id = (p_agreement->>'property_id')::uuid,
      service_type_id = (p_agreement->>'service_type_id')::uuid,
      billing_type = p_agreement->>'billing_type',
      status = p_agreement->>'status',
      start_date = (p_agreement->>'start_date')::date,
      end_date = (p_agreement->>'end_date')::date,
      billing_months = (p_agreement->>'billing_months')::integer,
      monthly_price = (p_agreement->>'monthly_price')::numeric,
      price_per_visit = (p_agreement->>'price_per_visit')::numeric,
      service_areas = p_agreement->>'service_areas',
      notes = p_agreement->>'notes'
    where id = v_id;

    if not found then
      raise exception 'Service agreement % not found', v_id;
    end if;

    if exists (
      select 1 from public.agreement_visits
      where agreement_id = v_id and status <> 'planned' and visit_date <> all (v_dates)
    ) then
      raise exception 'A visit marked done or skipped would be removed. Reload the page and try again.';
    end if;

    delete from public.agreement_visits where agreement_id = v_id and visit_date <> all (v_dates);
    -- Kept visits' schedule_part_id goes null here and is set again below.
    delete from public.agreement_schedule_parts where agreement_id = v_id;
    delete from public.agreement_tasks where agreement_id = v_id;
  end if;

  insert into public.agreement_schedule_parts (
    agreement_id, start_date, end_date, interval_weeks, price_per_visit, sort_order
  )
  select
    v_id,
    (p->>'start_date')::date,
    (p->>'end_date')::date,
    (p->>'interval_weeks')::smallint,
    (p->>'price_per_visit')::numeric,
    (ord - 1)::integer
  from jsonb_array_elements(coalesce(p_parts, '[]'::jsonb)) with ordinality as t(p, ord);

  insert into public.agreement_tasks (agreement_id, task_id)
  select distinct v_id, task_id
  from unnest(coalesce(p_task_ids, '{}'::uuid[])) as t(task_id);

  insert into public.agreement_visits (agreement_id, schedule_part_id, visit_date, price)
  select v_id, sp.id, (v->>'visit_date')::date, (v->>'price')::numeric
  from jsonb_array_elements(coalesce(p_visits, '[]'::jsonb)) as t(v)
  left join public.agreement_schedule_parts sp
    on sp.agreement_id = v_id
   and sp.sort_order = (v->>'part_index')::integer
  on conflict (agreement_id, visit_date) do update set
    schedule_part_id = excluded.schedule_part_id,
    price = excluded.price;

  return v_id;
end;
$$;

-- Only the app (service role) may call it.
revoke execute on function public.save_service_agreement(uuid, jsonb, jsonb, uuid[], jsonb)
  from public, anon, authenticated;
grant execute on function public.save_service_agreement(uuid, jsonb, jsonb, uuid[], jsonb)
  to service_role;

commit;

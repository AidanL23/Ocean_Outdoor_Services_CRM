-- robbie_CRM schema, reconstructed from information_schema and pg_constraint
-- exports of the live Supabase project. Structure only, no data.
-- Current as of supabase/migrations/012_accent_colour.sql. Every migration is
-- safe to re-run, so a database built from this file can still have them all applied.
-- Not captured: RLS settings, functions and triggers (app uses the service-role key).
-- save_service_agreement() is defined in migration 003 and replaced in 004; 004 also adds
-- the trigger that moves a visit's extras with it (agreement_visits_moved). 005 adds
-- delete_client(), delete_job() and delete_agreement(). 006 adds the triggers that number
-- projects and invoices (jobs_project_number, invoices_number) and the "branding" Storage bucket.
-- 007 adds the trigger that keeps the next P/M numbers above every number used
-- (app_settings_next_numbers); it changes no table. 008 replaces the invoices_number trigger
-- (numbers per document type), delete_client() and delete_job(), adds
-- create_invoice_from_estimate() and delete_estimate(), and the "documents" Storage bucket.
-- 010 replaces invoices_number (a draft maintenance invoice has no number until finalised),
-- adds add_to_maintenance_draft() and the triggers that protect billed visits, extras,
-- agreements and lines, and releases a void invoice's lines. 011 rewords delete_client().

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text,
  email text,
  status text not null default 'lead'
    constraint clients_status_check check (status in ('lead', 'active', 'declined', 'past')),
  created_at timestamptz default now()
);
-- ^ as of supabase/migrations/001_client_status.sql

create table public.properties (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients (id),
  address text not null,
  site_instructions text,
  created_at timestamptz default now()
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references public.clients (id),
  property_id uuid references public.properties (id),
  title text not null,
  status text not null default 'estimate'
    constraint jobs_status_check
    check (status in ('estimate', 'scheduled', 'in_progress', 'completed', 'invoiced', 'archived')),
  scope_of_work text,
  created_at timestamptz default now(),
  project_number integer not null unique check (project_number >= 1)
);
-- ^ status NOT NULL and CHECK as of supabase/migrations/005_edit_delete.sql;
--   project_number as of supabase/migrations/006_company_and_numbering.sql

create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  job_id uuid references public.jobs (id),
  client_id uuid references public.clients (id),
  content text not null,
  author text,
  created_at timestamptz default now(),
  contact_date timestamptz not null default now()
);
-- ^ contact_date as of supabase/migrations/002_last_contact.sql

create index activity_logs_client_id_contact_date_idx
  on public.activity_logs (client_id, contact_date);

-- invoice_number is an identity column (generation mode inferred as ALWAYS,
-- since the generated types forbid supplying it on insert/update).
-- Since 008 the table holds estimates too (document_type); on an estimate due_date is the
-- "good until" date.
create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  invoice_number integer generated always as identity unique,
  client_id uuid not null references public.clients (id),
  job_id uuid references public.jobs (id),
  invoice_date date not null default current_date,
  due_date date,
  message text,
  tax_rate numeric not null default 0.07,
  status text not null default 'unpaid',
  created_at timestamptz not null default now(),
  status_reason text,
  status_date date,
  -- Null only on a draft maintenance invoice (010).
  number text,
  document_type text not null default 'invoice'
    constraint invoices_document_type_check check (document_type in ('estimate', 'invoice')),
  title text,
  summary text,
  allowance_amount numeric(10, 2),
  deposit_amount numeric(10, 2),
  deposit_description text,
  allowance_text text,
  payment_terms_text text,
  approval_text text,
  payment_method_text text,
  estimate_id uuid references public.invoices (id),
  -- The month a drafted maintenance invoice bills (010).
  billing_month date,
  constraint invoices_draft_check check (
    case
      when document_type = 'invoice' and status = 'draft' then number is null and job_id is null
      else number is not null
    end
  ),
  constraint invoices_billing_month_check check (
    billing_month is null
    or (document_type = 'invoice' and job_id is null and extract(day from billing_month) = 1)
  ),
  constraint invoices_document_number_key unique (document_type, number),
  constraint invoices_status_check check (
    case document_type
      when 'invoice' then status in ('draft', 'unpaid', 'paid', 'void', 'uncollectible')
      else status in ('draft', 'sent', 'accepted', 'declined', 'expired')
    end
  ),
  constraint invoices_status_reason_check check (
    status not in ('void', 'uncollectible')
    or (status_reason is not null and btrim(status_reason) <> '' and status_date is not null)
  ),
  constraint invoices_estimate_job_check check (document_type = 'invoice' or job_id is not null),
  constraint invoices_amounts_check check (
    (allowance_amount is null or allowance_amount > 0)
    and (deposit_amount is null or deposit_amount > 0)
  ),
  constraint invoices_estimate_id_check check (estimate_id is null or document_type = 'invoice')
);
create index invoices_job_id_idx on public.invoices (job_id);
create index invoices_estimate_id_idx on public.invoices (estimate_id);
create unique index invoices_draft_month_key on public.invoices (client_id, billing_month)
  where status = 'draft' and billing_month is not null;
-- ^ status_reason and status_date as of supabase/migrations/005_edit_delete.sql;
--   number as of supabase/migrations/006_company_and_numbering.sql;
--   document_type, the status CHECK per type, the document fields and number unique per
--   type as of supabase/migrations/008_estimates_and_documents.sql

create table public.invoice_line_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  line_date date,
  description text not null,
  action text,
  qty numeric not null default 1,
  unit_price numeric not null default 0,
  discount_pct numeric not null default 0,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

-- Phase 2 (002_last_contact.sql) ---------------------------------------------------

create table public.app_settings (
  id boolean primary key default true check (id),
  last_contact_green_days integer not null default 14,
  last_contact_yellow_days integer not null default 30,
  updated_at timestamptz not null default now(),
  company_name text not null default '',
  company_address text not null default '',
  company_phone text not null default '',
  company_email text not null default '',
  sender_email text not null default '',
  payment_instructions text not null default '',
  logo_path text,
  -- The company colour (012).
  accent_color text not null default '#1d4ed8'
    constraint app_settings_accent_color_check check (accent_color ~ '^#[0-9a-f]{6}$'),
  default_tax_rate numeric not null default 0,
  estimate_valid_days integer not null default 15,
  invoice_due_days integer not null default 10,
  next_project_number integer not null default 1001,
  next_maintenance_number integer not null default 11001,
  -- Standard wording (008).
  estimate_allowance_text text not null default
    'The expected project price is {expected_price}, based on the site conditions currently known. If unforeseen conditions are discovered during the work, we will explain the issue and receive your approval before proceeding with any additional work.' || E'\n\n' ||
    'Only actual, approved contingency costs will be added, up to a maximum of {allowance}. Any unused contingency will not be charged. The project will not exceed {max_price} unless a separate written change order is approved.',
  estimate_payment_terms_text text not null default
    'A {deposit} scheduling deposit is due upon acceptance. This allows {company_name} to reserve the schedule and secure the items needed to begin work.' || E'\n\n' ||
    'The remaining base balance of {balance} is due upon project completion, along with any contingency costs approved during the project.',
  estimate_approval_text text not null default
    'To approve this estimate, reply by email or text confirming your approval. Once approved, please send the {deposit} deposit by {payment_method}. We will then confirm the project schedule and coordinate the next steps.',
  invoice_message text not null default 'Thank you for working with us!',
  -- Contract wording (009).
  contract_overview_text text not null default
    '{company_name} is pleased to submit this proposal for {service_type} services. Our goal is to keep your property healthy, well-manicured, and visually appealing throughout the year. We will provide service visits in alignment with the season in Eastern North Carolina. Each visit will include mowing, edging, trimming, and blowing to ensure your lawn and surrounding areas are neat and well-maintained.',
  contract_objective_text text not null default
    '- To maintain a natural, healthy, and clean property',
  contract_billing_text text not null default
    '*Billing occurs at the end of the month for the per month amount and any other services or materials provided',
  contract_additional_services_text text not null default
    '10% discount rate of normal service cost:' || E'\n' ||
    '- Planting' || E'\n' || '- Sod Installation' || E'\n' || '- Tree Work' || E'\n' || '- Mulch' || E'\n' ||
    '- Shrub Removal/Installation' || E'\n' || '- Interior or Outside Structure Demolition' || E'\n' ||
    '- Junk Removal' || E'\n' || '- General Service Work' || E'\n' || '- Storm Damage',
  contract_pet_waste_text text not null default
    'For the health and safety of our team, as well as the cleanliness of our equipment and materials, we respectfully require that all pet waste be removed from the service area prior to our arrival. In the event that a crew member steps in or equipment comes into contact with pet waste during service, a $20 Pet Waste Cleaning Fee will be applied to the invoice. Pet waste not only creates an unsanitary work environment, but can also transfer onto our tools, machinery, and vehicles, potentially spreading to other properties we service. While we hope to never have to apply this fee, it is necessary to maintain a clean, safe, and professional standard for all our clients and staff.',
  contract_contact_text text not null default
    '(Contact with any questions or recommended changes with proposal)' || E'\n' ||
    '{company_name}' || E'\n' || '{company_phone}' || E'\n' || '{company_email}',
  contract_footer_text text not null default
    'This quote is good for 7 days.' || E'\n' ||
    'If signed, the contract is valid for 12 months/1 Year.' || E'\n' ||
    'A fee of 10% will be added each month to any bill not paid within 15 days.',
  contract_calendar_note_text text not null default
    '*Weather permitting, services will be within one or two days of the highlighted scheduled day',
  constraint app_settings_last_contact_thresholds_check check (
    last_contact_green_days >= 0
    and last_contact_yellow_days > last_contact_green_days
  ),
  constraint app_settings_documents_check check (
    default_tax_rate >= 0 and default_tax_rate <= 1
    and estimate_valid_days >= 0
    and invoice_due_days >= 0
    and next_project_number >= 1
    and next_maintenance_number >= 1
  )
);
-- ^ company profile, document defaults and next numbers as of
--   supabase/migrations/006_company_and_numbering.sql; wording as of 008 and 009

create view public.client_last_contact
with (security_invoker = true) as
select client_id, max(contact_date) as last_contact_at
from public.activity_logs
where client_id is not null
group by client_id;

-- Phase 3a (003_service_agreements.sql) ----------------------------------------------

create table public.service_types (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_start_month smallint,
  default_end_month smallint,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint service_types_name_check check (btrim(name) <> ''),
  constraint service_types_season_check check (
    (default_start_month is null and default_end_month is null)
    or (default_start_month between 1 and 12 and default_end_month between 1 and 12)
  )
);
create unique index service_types_name_key on public.service_types (lower(btrim(name)));

create table public.service_tasks (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint service_tasks_name_check check (btrim(name) <> '')
);
create unique index service_tasks_name_key on public.service_tasks (lower(btrim(name)));

create table public.service_agreements (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id),
  property_id uuid references public.properties (id),
  service_type_id uuid not null references public.service_types (id),
  billing_type text not null
    constraint service_agreements_billing_type_check
    check (billing_type in ('flat_monthly', 'per_visit')),
  status text not null default 'draft'
    constraint service_agreements_status_check
    check (status in ('draft', 'active', 'ended')),
  start_date date not null,
  end_date date not null,
  billing_months integer,
  monthly_price numeric(10, 2),
  price_per_visit numeric(10, 2),
  service_areas text,
  notes text,
  renewed_from_id uuid references public.service_agreements (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint service_agreements_dates_check check (end_date >= start_date),
  constraint service_agreements_billing_months_check
    check (billing_months is null or billing_months > 0),
  constraint service_agreements_prices_check check (
    (monthly_price is null or monthly_price >= 0)
    and (price_per_visit is null or price_per_visit >= 0)
  ),
  constraint service_agreements_flat_monthly_check check (
    case billing_type
      when 'flat_monthly' then
        billing_months is not null and monthly_price is not null and price_per_visit is null
      else billing_months is null and monthly_price is null
    end
  )
);
create index service_agreements_client_id_idx on public.service_agreements (client_id);

create table public.agreement_schedule_parts (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.service_agreements (id) on delete cascade,
  start_date date not null,
  end_date date not null,
  interval_weeks smallint not null
    constraint agreement_schedule_parts_interval_check check (interval_weeks between 1 and 4),
  price_per_visit numeric(10, 2) not null
    constraint agreement_schedule_parts_price_check check (price_per_visit >= 0),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint agreement_schedule_parts_dates_check check (end_date >= start_date)
);
create index agreement_schedule_parts_agreement_id_idx
  on public.agreement_schedule_parts (agreement_id);

create table public.agreement_tasks (
  agreement_id uuid not null references public.service_agreements (id) on delete cascade,
  task_id uuid not null references public.service_tasks (id),
  primary key (agreement_id, task_id)
);

create table public.agreement_visits (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.service_agreements (id) on delete cascade,
  schedule_part_id uuid references public.agreement_schedule_parts (id) on delete set null,
  visit_date date not null,
  price numeric(10, 2) not null
    constraint agreement_visits_price_check check (price >= 0),
  created_at timestamptz not null default now(),
  status text not null default 'planned'
    constraint agreement_visits_status_check check (status in ('planned', 'done', 'skipped')),
  notes text,
  constraint agreement_visits_agreement_date_key unique (agreement_id, visit_date)
);
-- ^ status and notes as of supabase/migrations/004_visits_and_extras.sql

create table public.extra_services (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  default_price numeric(10, 2),
  sort_order integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  constraint extra_services_name_check check (btrim(name) <> ''),
  constraint extra_services_price_check check (default_price is null or default_price >= 0)
);

create unique index extra_services_name_key on public.extra_services (lower(btrim(name)));

create table public.agreement_extras (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.service_agreements (id) on delete cascade,
  visit_id uuid references public.agreement_visits (id) on delete set null,
  extra_date date not null,
  description text not null,
  price numeric(10, 2) not null,
  notes text,
  created_at timestamptz not null default now(),
  constraint agreement_extras_description_check check (btrim(description) <> ''),
  constraint agreement_extras_price_check check (price >= 0)
);

create index agreement_extras_agreement_id_idx on public.agreement_extras (agreement_id);
create index agreement_extras_visit_id_idx on public.agreement_extras (visit_id);
-- ^ extra_services and agreement_extras as of supabase/migrations/004_visits_and_extras.sql

-- Phase 6a (008_estimates_and_documents.sql) -----------------------------------------

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  payment_date date not null,
  amount numeric(10, 2) not null constraint payments_amount_check check (amount > 0),
  method text,
  note text,
  is_deposit boolean not null default false,
  created_at timestamptz not null default now()
);
create index payments_invoice_id_idx on public.payments (invoice_id);

-- Phase 6b (009_contracts.sql) ------------------------------------------------------------

create table public.agreement_contracts (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.service_agreements (id) on delete cascade,
  version integer not null constraint agreement_contracts_version_check check (version >= 1),
  status text not null default 'draft'
    constraint agreement_contracts_status_check check (status in ('draft', 'sent', 'accepted', 'declined')),
  overview_text text not null default '',
  objective_text text not null default '',
  billing_text text not null default '',
  additional_services_text text not null default '',
  pet_waste_text text not null default '',
  contact_text text not null default '',
  footer_text text not null default '',
  calendar_note_text text not null default '',
  created_at timestamptz not null default now(),
  constraint agreement_contracts_version_key unique (agreement_id, version)
);

-- An estimate's or invoice's PDF, or (009) a contract's.
create table public.document_pdfs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid references public.invoices (id) on delete cascade,
  contract_id uuid references public.agreement_contracts (id) on delete cascade,
  file_name text not null,
  storage_path text not null unique,
  created_at timestamptz not null default now(),
  constraint document_pdfs_owner_check check (num_nonnulls(invoice_id, contract_id) = 1)
);
create index document_pdfs_invoice_id_idx on public.document_pdfs (invoice_id);
create index document_pdfs_contract_id_idx on public.document_pdfs (contract_id);

-- Phase 7 (010_maintenance_invoices.sql) --------------------------------------------------

alter table public.service_agreements add column ended_on date;

-- What a line bills: a flat-monthly agreement's month, a visit or an extra.
alter table public.invoice_line_items
  add column agreement_id uuid references public.service_agreements (id) on delete set null,
  add column billing_month date,
  add column visit_id uuid references public.agreement_visits (id) on delete set null,
  add column extra_id uuid references public.agreement_extras (id) on delete set null,
  add column billing_released boolean not null default false,
  add constraint invoice_line_items_source_check check (
    num_nonnulls(agreement_id, visit_id, extra_id) <= 1
    and (agreement_id is null or billing_month is not null)
  );
create unique index invoice_line_items_month_key on public.invoice_line_items (agreement_id, billing_month)
  where agreement_id is not null and not billing_released;
create unique index invoice_line_items_visit_key on public.invoice_line_items (visit_id)
  where visit_id is not null and not billing_released;
create unique index invoice_line_items_extra_key on public.invoice_line_items (extra_id)
  where extra_id is not null and not billing_released;

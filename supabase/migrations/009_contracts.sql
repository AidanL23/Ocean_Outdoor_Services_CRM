-- Phase 6b: maintenance contracts generated from service agreements.
--
-- 1. agreement_contracts: a contract (proposal) for an agreement, V1, V2, ... Status draft,
--    sent, accepted or declined (CONTRACT_STATUSES in lib/contracts/status.ts). Each keeps
--    its own copy of the standard wording; the prices, visits and calendar come from the
--    agreement whenever it is shown.
-- 2. document_pdfs: a stored PDF is now an estimate's or invoice's (invoice_id) or a
--    contract's (contract_id), exactly one of the two.
-- 3. Contract wording in app_settings, with {placeholders}.
--
-- Safe to re-run. Stops (and changes nothing) on unexpected data.

begin;

-- 1. Contracts --------------------------------------------------------------------------------
create table if not exists public.agreement_contracts (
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
alter table public.agreement_contracts enable row level security;

-- 2. Stored PDFs of contracts ----------------------------------------------------------------
alter table public.document_pdfs
  add column if not exists contract_id uuid references public.agreement_contracts (id) on delete cascade;
alter table public.document_pdfs alter column invoice_id drop not null;
create index if not exists document_pdfs_contract_id_idx on public.document_pdfs (contract_id);

do $$
begin
  if exists (select 1 from public.document_pdfs where num_nonnulls(invoice_id, contract_id) <> 1) then
    raise exception 'A stored PDF belongs to no document or to two; fix it before running this migration.';
  end if;
end $$;
alter table public.document_pdfs drop constraint if exists document_pdfs_owner_check;
alter table public.document_pdfs
  add constraint document_pdfs_owner_check check (num_nonnulls(invoice_id, contract_id) = 1);

-- 3. Contract wording ------------------------------------------------------------------------
-- A line starting with "- " prints as a bullet. Defaults follow the 702 Orange St contract.
alter table public.app_settings
  add column if not exists contract_overview_text text not null default
    '{company_name} is pleased to submit this proposal for {service_type} services. Our goal is to keep your property healthy, well-manicured, and visually appealing throughout the year. We will provide service visits in alignment with the season in Eastern North Carolina. Each visit will include mowing, edging, trimming, and blowing to ensure your lawn and surrounding areas are neat and well-maintained.',
  add column if not exists contract_objective_text text not null default
    '- To maintain a natural, healthy, and clean property',
  add column if not exists contract_billing_text text not null default
    '*Billing occurs at the end of the month for the per month amount and any other services or materials provided',
  add column if not exists contract_additional_services_text text not null default
    '10% discount rate of normal service cost:' || E'\n' ||
    '- Planting' || E'\n' || '- Sod Installation' || E'\n' || '- Tree Work' || E'\n' || '- Mulch' || E'\n' ||
    '- Shrub Removal/Installation' || E'\n' || '- Interior or Outside Structure Demolition' || E'\n' ||
    '- Junk Removal' || E'\n' || '- General Service Work' || E'\n' || '- Storm Damage',
  add column if not exists contract_pet_waste_text text not null default
    'For the health and safety of our team, as well as the cleanliness of our equipment and materials, we respectfully require that all pet waste be removed from the service area prior to our arrival. In the event that a crew member steps in or equipment comes into contact with pet waste during service, a $20 Pet Waste Cleaning Fee will be applied to the invoice. Pet waste not only creates an unsanitary work environment, but can also transfer onto our tools, machinery, and vehicles, potentially spreading to other properties we service. While we hope to never have to apply this fee, it is necessary to maintain a clean, safe, and professional standard for all our clients and staff.',
  add column if not exists contract_contact_text text not null default
    '(Contact with any questions or recommended changes with proposal)' || E'\n' ||
    '{company_name}' || E'\n' || '{company_phone}' || E'\n' || '{company_email}',
  add column if not exists contract_footer_text text not null default
    'This quote is good for 7 days.' || E'\n' ||
    'If signed, the contract is valid for 12 months/1 Year.' || E'\n' ||
    'A fee of 10% will be added each month to any bill not paid within 15 days.',
  add column if not exists contract_calendar_note_text text not null default
    '*Weather permitting, services will be within one or two days of the highlighted scheduled day';

commit;

# Ocean Outdoor Services CRM

A CRM for Ocean Outdoor Services, a landscaping and outdoor services business: clients, properties, projects, maintenance agreements, activity notes, estimates and invoices, in one place. It is also being built as a **template** for similar businesses, so company-specific details (name, logo, contact details, numbering) live in settings rather than code.

## Status

Work follows a phased change brief (kept outside this repo). Phases 1–6a are done; Phase 6b is being built.

| Phase | What | Status |
|---|---|---|
| 1 | Client statuses and list filter | Done |
| 2 | Last Contact column, colours and settings | Done |
| 3a | Maintenance agreements and pricing | Done |
| 3b | Visits and extras | Done |
| 4 | Edit and delete across the CRM | Done |
| 5 | Company settings, P/M numbering, "Jobs" → "Projects" rename | Done |
| 6a | Estimates and invoices as PDFs | Done |
| 6b | Maintenance contracts as PDFs, one pattern for documents | In progress |
| 7 | Auto-drafted monthly maintenance invoices | Planned |
| 8 | Cloud hosting and login | Planned |
| 9 | Emailing documents | Planned |

There is **no login yet** (Phase 8), so only run the app where you trust everyone who can reach it.

## What it does (as of Phase 6b)

**Dashboard** (`/`): counts of active projects (not completed, invoiced or archived), active clients, and unpaid invoices (void and uncollectible ones aren't counted).

**Clients** (`/clients`)
- Statuses: Lead, Active Client, Declined, Past Client, with filter chips and sorting by name or Last Contact.
- Last Contact: the newest note date per client, coloured green, yellow or red for Leads and Active Clients (thresholds on `/settings`).
- Client page: properties, maintenance agreements, projects, estimates, invoices, saved PDFs and the activity log.
- Edit a client. **Delete** a client with everything under them (properties, projects, estimates, notes, agreements), behind a confirmation that lists what goes. Blocked if the client has any invoice, or an estimate with a deposit: set them to Past Client instead.

**Properties**: added on the client page; **edit** (address, site instructions) and **delete**, which is blocked while a project or agreement uses the property.

**Activity notes**: on clients and projects, with author and contact date and time (America/New_York). **Edit** and **delete** inline; Last Contact follows automatically.

**Projects** (`/projects`; called Jobs before Phase 5, and old `/jobs` links redirect)
- Every project gets the next **P number** (P1087), set in settings.
- Statuses: Estimate, Scheduled, In Progress, Completed, Invoiced, Archived.
- **Archive** hides a project from the projects list (a "Show archived" link brings them back); it stays on the client page and its invoices. **Unarchive** sets it back to Completed.
- **Delete** keeps the project's notes on the client and deletes its estimates. It's blocked if an invoice uses the project, or an estimate has a deposit: archive it instead.

**Maintenance agreements** (opened from the client page)
- Schedule parts (date range, every 1–4 weeks, price per visit), flat monthly or per-visit billing, tasks and service areas, draft → active → ended, and renew for the next year.
- Visits marked done or skipped, moved, or added one-off; **extras** (e.g. hedge trimming, pet waste fee) logged on top without changing the price.
- **Delete** (a card at the bottom of the page, which says why when it isn't allowed) while nothing is recorded on it (no visit marked done, no extras) and no contract is accepted; otherwise end it. Its other contracts and their saved PDFs go with it, and the confirmation says so (as does a client's).

**Maintenance contracts** (made from an agreement page: **New contract**)
- Versions V1, V2, … per agreement, styled after Robbie's 702 Orange St contract: overview, objective, a pricing table with the tasks, service areas and timeline ($/visit × visits = total ÷ months = monthly price), billing note, additional services, pet waste policy, acceptance and signature line, contact block, a footer with the page number and terms on every page, and a calendar page per year with the visit dates highlighted.
- The prices, visits and calendar come from the agreement as it is now (skipped visits left out). The wording is copied from settings and can be changed per contract, with {placeholders}; a line starting with "- " prints as a bullet.
- Statuses: Draft, Sent, Accepted, Declined. **Accepting** a contract activates a draft agreement. **Download PDF** (`Maintenance Contract for 702 Orange St 2026 V1.pdf`) and **Save sent copy** work as for estimates; saved copies show on the contract, agreement and client pages.
- **Delete** a contract unless it is accepted.

**Estimates** (`/estimates`; made from a project's page)
- Numbered after the project like its invoice (P1087, then P1087-2). Title and summary start as the project's; the wording (allowance paragraph, payment terms, approval and scheduling) is copied from settings and can be changed per estimate, with {placeholders} filled in from its numbers.
- Lines, an optional tax rate, an optional unforeseen-conditions allowance (shown as a project range), and a deposit to begin work. Statuses: Draft, Sent, Accepted, Declined, Expired.
- A **deposit** received is recorded on the estimate. **Create invoice** copies the title, summary and lines, moves the deposit to the invoice (shown as "Deposit Paid on … Minus $…") and marks the estimate accepted.
- **Delete** an estimate unless it has a deposit or an invoice was made from it (decline it instead).

**Invoices** (`/invoices`)
- **New Invoice** asks only for the client and, optionally, one of the client's projects (they set the number). The date starts as today, the due date the set number of days out, and the tax rate and message as in settings; it then opens the invoice's edit page.
- **Numbering:** an invoice for a project takes its number (P1087, then P1087-2, P1087-3); an invoice with no project is a maintenance invoice and gets the next **M number** (M11001). Invoices from before Phase 5 keep their plain number (#12). An invoice's client and project can't change once it exists, so its number never does.
- Line items with date, action, quantity, unit price and discount; totals with tax, rounded to cents. **Payments** (date, amount, method, note) are subtracted from the amount due.
- **Edit** the details (title, summary, dates, tax rate, payment method, message) and the lines (inline, saved as you go), with validation. Changing the invoice date moves the due date with it, unless the due date was set by hand (the same for an estimate's good-until date).
- Invoices are **never deleted**. Mark Paid or Unpaid; **Void** (final: the invoice is locked) or mark **Uncollectible** (can still be marked paid later), each with a reason and a date.
**Estimate and invoice documents**: each page links back to its project (or client), has one row of buttons (Edit, Download PDF, Save sent copy, Mark as …, and Create invoice on an estimate), then payments and totals, saved PDFs and a preview of the document, styled after Robbie's V4 documents (blue band, logo and company details from settings). **Download PDF** saves it under his file naming (`P1061 Estimate - Fire Pit Area Installation 1 Cowrie Lane 9-15-2026.pdf`). **Save sent copy** stores the PDF as it is now in a private Supabase Storage bucket; saved copies open from the document, client and project pages (a draft estimate becomes Sent). PDFs are made on the server with a Chromium-based browser (Microsoft Edge or Chrome on Windows; set `CHROME_PATH` to use another).

**Settings** (`/settings`)
- **Company:** name, address, phone, email, sender email and payment instructions. The name shows in the page header and title.
- **Logo:** PNG, JPEG or WebP up to 2 MB, stored in a private Supabase Storage bucket and shown in the header.
- **Documents and numbering:** default tax rate, estimate valid days, invoice due days, and the next P and M numbers (which can't go back to a number already used).
- **Standard wording** for estimates and the invoice message, and **contract wording**, copied to each new document.
- Last Contact colour thresholds, and the lists of service types, service tasks and extras.

Every delete asks for confirmation first. The delete rules and the allowed statuses are enforced in the database as well as in the app.

## Stack

Next.js 16 (App Router, server actions), React 19, Tailwind CSS v4, Supabase (Postgres), Vitest. The app talks to Supabase from the server only, with the service-role key.

## Getting started

1. Install: `npm install`
2. Environment: copy `.env.example` to `.env.local` and fill in your Supabase project's URL and service-role key (Project Settings → API). `.env*` files are git-ignored.
3. Database: in the Supabase **SQL Editor**:
   - **New project:** run `supabase/schema.sql`, then `supabase/migrations/003_service_agreements.sql`, `004_visits_and_extras.sql`, `005_edit_delete.sql`, `006_company_and_numbering.sql`, `007_next_number_guard.sql` and `008_estimates_and_documents.sql`, in that order (`schema.sql` holds the tables but not the database functions, triggers and Storage bucket those migrations define).
   - **Existing project:** run each migration in `supabase/migrations/` it hasn't had yet, in number order. Every migration is safe to re-run, and stops without changing anything if it finds data it doesn't expect.
4. Run: `npm run dev` and open http://localhost:3000.
5. On `/settings`, enter the company name and details, upload a logo, and set the next project (P) and maintenance (M) numbers.

Schema changes are always a new numbered file in `supabase/migrations/`, run by hand in the SQL Editor; `lib/supabase/types.ts` is kept in step with them.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm test` | Unit tests (pure logic, no database) |
| `npm run test:int` | Integration tests against the **test** Supabase project (see below) |
| `npm run lint` | ESLint |
| `npm run build` | Production build |
| `npm run backup` | Exports the data of the database in `.env.local` to a backup folder |
| `npm run backup:sql -- <backup-dir>` | Turns a backup into one `data.sql` to load into another Supabase project |

## Tests

- **Unit tests** sit next to the code (`*.test.ts`) and cover money, dates, scheduling, statuses and form parsing.
- **Integration tests** (`tests/integration/*.int.test.ts`) run the real server actions against a separate Supabase project used only for tests. Put its values in `.env.test.local`:

  ```
  TEST_SUPABASE_URL=https://<test-project-ref>.supabase.co
  TEST_SUPABASE_SERVICE_ROLE_KEY=<its service-role or secret key>
  ```

  A safety guard (`tests/integration/guard.ts`) refuses to run unless the project is on its allow-list and differs from the app's own database. Test rows are named `TEST-…` and cleaned up after each test. Build the test project's schema the same way as a new project (step 3 above).
- **CI** (GitHub Actions, `.github/workflows/ci.yml`) runs unit tests, integration tests, lint and build on every pull request into `master`. The integration tests read the repository secrets `TEST_SUPABASE_URL` and `TEST_SUPABASE_SERVICE_ROLE_KEY`. `master` is protected: changes go in through a pull request, and that check must pass.

See `docs/test-plan.md` for the full plan.

## Project layout

```
app/                 Pages and server actions (app/<area>/actions.ts)
components/          Shared components; UI primitives in components/ui/
lib/                 Pure logic (with unit tests) and data helpers
lib/supabase/        Supabase client and generated database types
supabase/            schema.sql and numbered migrations
tests/integration/   Integration tests, test-data helpers and the safety guard
scripts/             Backup scripts
docs/                Test plan
```

`CLAUDE.md` holds the working conventions for this repo (how phases are planned, database rules, code conventions, Git workflow).

## Background

The original summary from the business, which set the direction for the first version:

> We want to build a CRM / operations system for a landscaping-style service business. We do not need the full dream system on day one. We do need a working MVP as soon as possible that starts consolidating our operations.
>
> The immediate focus should be: client database; property/job relationships; job/work order pages; historical notes/logs; basic internal operational use.
>
> We are okay with: rough first version; reasonable default dropdowns/fields; delaying advanced integrations and user-facing portals.
>
> We want the programmer to help guide what is realistic for the first version while keeping future expansion in mind.

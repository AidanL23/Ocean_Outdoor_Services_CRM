# Ocean Outdoor Services CRM

A CRM for Ocean Outdoor Services, a landscaping and outdoor services business: clients, properties, projects, maintenance agreements, activity notes, estimates and invoices, in one place. It is also being built as a **template** for similar businesses, so company-specific details (name, logo, contact details, numbering) live in settings rather than code.

## Status

Work follows a phased change brief (kept outside this repo). Phases 1–8 are done; Phase 8d is in progress.

| Phase | What | Status |
|---|---|---|
| 1 | Client statuses and list filter | Done |
| 2 | Last Contact column, colours and settings | Done |
| 3a | Maintenance agreements and pricing | Done |
| 3b | Visits and extras | Done |
| 4 | Edit and delete across the CRM | Done |
| 5 | Company settings, P/M numbering, "Jobs" → "Projects" rename | Done |
| 6a | Estimates and invoices as PDFs | Done |
| 6b | Maintenance contracts as PDFs, one pattern for documents | Done |
| 7 | Auto-drafted monthly maintenance invoices | Done |
| 8 | UI revamp | Done |
| 8d | Company colour, client search, dashboard | Done |
| 8e | Refined look: sidebar in the company colour, clearer pages, amounts and overdue on invoices | In progress |
| 9 | Online hosting on Netlify, with login and backups | Planned |
| 10 | Emailing documents | Planned |
| Later | Moving to AWS or GCP | Possible |

There is **no login yet** (it comes with Phase 9), so only run the app where you trust everyone who can reach it.

## What it does (as of Phase 7)

**Dashboard** (`/`)
- **Today:** the planned visits of active agreements for today, at the top.
- **Not marked yet:** past visits not yet marked done or skipped. **Coming up:** the planned visits of the next 6 days.
- **Unpaid invoices:** what is still owed after payments and how much of it is overdue, overdue ones first (drafts, void and uncollectible ones aren't counted).
- **Due for contact:** leads and active clients whose last contact is yellow or red, longest ago first. Clients never contacted aren't listed.
- Every row is one link: a visit opens its agreement (where it is marked done or skipped), an invoice opens the invoice.
- Counts of active clients and active projects (not completed, invoiced or archived), under the title.

**Clients** (`/clients`)
- **Search** by part of a name, phone number (any format), email or property address; it works with the status and agreement filters and stays in the page's address.
- Statuses: Lead, Active client, Declined, Past client, with filter chips and sorting by name or Last contact.
- Last Contact: the newest note date per client, coloured green, yellow or red for Leads and Active Clients (thresholds on `/settings`).
- Client page: the amount the client owes (and since when it is overdue) at the top, then maintenance agreements, projects, estimates and invoices (with their amounts, dates and status), saved PDFs, properties and the activity log.
- Edit a client. **Delete** a client with everything under them (properties, projects, estimates, notes, agreements), behind a confirmation that lists what goes. Blocked if the client has any invoice, or an estimate with a deposit: set them to Past client instead (if draft invoices are all that block it, delete them first).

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
- Visits, extras and months that are on an invoice are marked, with a link to it (“on a draft invoice” or “billed on M11001”).
- **Delete** (a card at the bottom of the page, which says why when it isn't allowed) while nothing is recorded on it (no visit marked done, no extras), no contract is accepted and no monthly charge is on a finalised invoice; otherwise end it. Its other contracts and their saved PDFs go with it, and the confirmation says so (as does a client's).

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
- **Numbering:** an invoice for a project takes its number (P1087, then P1087-2, P1087-3); an invoice with no project is a maintenance invoice: a **draft** until it is finalised, when it gets the next **M number** (M11001). Invoices from before Phase 5 keep their plain number (#12). An invoice's client and project can't change once it exists, so its number never does.
- Line items with date, action, quantity, unit price and discount; totals with tax, rounded to cents. **Payments** (date, amount, method, note) are subtracted from the amount due.
- **Edit** the details (title, summary, dates, tax rate, payment method, message) and the lines (inline, saved as you go), with validation. Changing the invoice date moves the due date with it, unless the due date was set by hand (the same for an estimate's good-until date).
- The list shows what is owed and overdue at the top, then each invoice's client, date, due date, total and what is still due (stacked rows on a phone).
- **Overdue:** an unpaid invoice past its due date that payments don't cover. It says Overdue on the Invoices list, the invoice page, the client and project pages and the dashboard (one rule: `lib/invoices/owed.ts`).
- Finalised invoices are **never deleted**. Mark Paid or Unpaid; **Void** (final: the invoice is locked) or mark **Uncollectible** (can still be marked paid later), each with a reason and a date.
**Monthly maintenance invoices**
- **Draft maintenance invoices** (under **Monthly maintenance** on the Invoices page) makes one draft per client for a month (last month unless you pick another; not a future one): each flat-monthly agreement's charge, each visit marked done on a per-visit agreement, and each extra dated in that month up to today.
- A flat-monthly agreement charges for its first billing months, counted from the start month, and for no month after the one it was ended in.
- Nothing is billed twice: running it again only adds what isn't billed yet, and something logged afterwards joins the open draft.
- A **draft** has no number and can't be downloaded, saved as sent or paid. It can be edited or deleted; a billed line can't be removed from it (set its price to 0 to waive it).
- **Finalise** gives it the next M number, dated today (a due date set by hand is kept).
- **Changes after drafting:** a visit or extra moved within its month keeps its line, and any price typed on it; changing an agreement's price or billing details rebuilds its draft lines.
- **What a finalised invoice protects:** its visits and extras can't be changed or removed, the agreement's start month and billing type can't change, and its billing months can't drop below a month already billed. **Void** the invoice to free what it billed.
- The invoice is addressed to the property its lines share, otherwise the client's first, and is headed “Pricing” with a “Total”.

**Estimate and invoice documents**: each page links back to its project (or client), has one toolbar of buttons (Mark as paid, Create invoice or Finalise first, then Edit, Download PDF and Save sent copy, with the status buttons on the right), then payments and totals, saved PDFs and a preview of the document, styled after Robbie's V4 documents (band in the company colour, logo and company details from settings). **Download PDF** saves it under his file naming (`P1061 Estimate - Fire Pit Area Installation 1 Cowrie Lane 9-15-2026.pdf`). **Save sent copy** stores the PDF as it is now in a private Supabase Storage bucket; saved copies open from the document, client and project pages (a draft estimate becomes Sent). PDFs are made on the server with a Chromium-based browser (Microsoft Edge or Chrome on Windows; set `CHROME_PATH` to use another).

**Settings** (`/settings`)
- **Company:** name, address, phone, email, sender email and payment instructions. The name shows in the menu (down the side on a laptop, behind a Menu button on a phone) and the browser tab title.
- **Logo:** PNG, JPEG or WebP up to 2 MB, stored in a private Supabase Storage bucket and shown in that menu.
- **Company colour:** one colour for buttons, links, the current menu item and the focus ring, and on estimates, invoices and contracts. A colour too pale for white text is refused; hover and link shades, the dark menu and the pale panel at the top of some pages are worked out from it. Saved PDFs keep the colour they were made with.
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
   - **New project:** run `supabase/schema.sql`, then `supabase/migrations/003_service_agreements.sql`, `004_visits_and_extras.sql`, `005_edit_delete.sql`, `006_company_and_numbering.sql`, `007_next_number_guard.sql`, `008_estimates_and_documents.sql`, `009_contracts.sql`, `010_maintenance_invoices.sql` and `011_past_client_wording.sql`, in that order (`schema.sql` holds the tables but not the database functions, triggers and Storage bucket those migrations define).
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
| `npm run backup` | Exports every table, and every stored file (saved PDFs, logo), of the Supabase project in `.env.local` to a backup folder |
| `npm run backup:sql -- <backup-dir>` | Turns a backup into one `data.sql` to load into another Supabase project. **Out of date:** it loads only the original six tables and two settings; to be rewritten in Phase 9 |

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

# Robbie CRM — Test Plan (Phases 1–4)

Status: **stage 1 (unit tests) done** — Vitest is set up (`npm test`), covering `lib/invoices/calc.ts`, `lib/invoices/format.ts`, `lib/clients/status.ts`, (Phase 2) `lib/contact/last-contact.ts` and (Phases 3a–3b) `lib/agreements/*`. Gap G1 was recorded as an `it.fails` test in `calc.test.ts` until Phase 6a fixed it (`lib/documents/totals.test.ts`). **Stage 3 (integration) started in Phase 4:** the test project, safety guard and `npm run test:int` are in place, with a first client test in `tests/integration/`. Stage 4 (E2E) not started.

Phases 1, 2, 3a, 3b and 4 are built.

## 1. Goals and what is out of scope

**Protect, in this order:**
1. Client data integrity: nothing is deleted or orphaned by accident (Phase 4).
2. Money: invoice totals, tax and numbering are correct.
3. Rules the client asked for: statuses, Last Contact colours, service agreements.
4. Pages and forms load and submit.

**Out of scope:** Next.js and Supabase internals, Tailwind styling, trivial getters, one-off scripts (`scripts/*.mjs` get a smoke test only), visual design.

## 2. Test layers

| Layer | Tool | Needs | Speed | Target |
|---|---|---|---|---|
| Unit | Vitest | nothing | under 1 s | ≥ 90% line coverage on `lib/**` pure logic; every branch of money and date maths |
| Integration | Vitest + `@supabase/supabase-js` | a **test** Supabase project | seconds | every server action: one happy path and one test per guard or rule; every migration |
| End-to-end | Playwright | running app + test project | tens of seconds | 5 key flows (section 7); no more |

Rule of thumb: if a rule can be tested at a lower layer, test it there. E2E tests only prove the pages are wired to the rules.

## 3. Test environment

- **A second Supabase project, used only for tests.** Never run integration or E2E tests against the personal dev project once it holds real data, and never against Robbie's project.
- Env vars live in `.env.test.local` (git-ignored, like `.env.local`): `TEST_SUPABASE_URL`, `TEST_SUPABASE_SERVICE_ROLE_KEY`. In CI, where the file doesn't exist, they come from repository secrets. `vitest.integration.config.mts` hands them to the app's code as `NEXT_PUBLIC_SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY`, so server actions run unchanged against the test project. `.env.local` is read only to compare against.
- **Safety guard** (`tests/integration/guard.ts`, unit-tested in `guard.test.ts`): the integration config refuses to start if the URL or key is missing, the URL isn't `https://<ref>.supabase.co`, the ref isn't on `ALLOWED_TEST_PROJECT_REFS` (the test project, `hhuurggodtlqfjqnowzo`), or the URL or key equals the app's own (`.env.local` or the environment). A wrong key fails loudly rather than wiping data.
- **Schema:** build the test project from `supabase/schema.sql` once (it notes which migration it is current as of), and apply each newer `supabase/migrations/NNN_*.sql` after it. Migrations are safe to re-run. `schema.sql` leaves out functions, so also run `003_service_agreements.sql`, `004_visits_and_extras.sql` and `005_edit_delete.sql`, in that order (004 replaces 003's `save_service_agreement()` and adds the `agreement_visits_moved` trigger; 005 adds the delete functions). A migration test (section 6) checks the live schema matches what the code expects.
- **Isolation:** each test file calls `setupTestData()` (`tests/integration/helpers.ts`), which gives it a `TEST-<random>-` prefix for client names and, after each test, deletes those clients and everything under them (invoices, notes, agreements, jobs, properties), children before parents, because most foreign keys do not cascade. After each file, any `TEST-` client over an hour old is swept too (left by a crashed run; newer ones may belong to a run in progress elsewhere). Files run one at a time (`fileParallelism: false`) since they share one database.
- Server actions call `redirect()` and `revalidatePath()`. `tests/integration/setup.ts` mocks `next/cache` as no-ops and makes `redirect()` throw a `TestRedirect`; `expectRedirect(action)` returns the URL it redirected to. `server-only` is aliased to its empty module.
- Integration test files are named `*.int.test.ts` and live in `tests/integration/`; `npm test` excludes them.
- Scripts: `npm test` (unit), `npm run test:int` (integration); `npm run test:e2e` to add with stage 4.

## 4. Gaps found in the existing code

These are the first things tests should pin down, and some are likely bugs.

| # | Where | Observation | Suggested test or fix |
|---|---|---|---|
| G1 | `lib/invoices/calc.ts` | No rounding to cents. Tax and discounts are floating-point and unrounded. The document shows each line rounded, so displayed lines can add up to a different total than shown. | **Fixed in Phase 6a:** estimates and invoices use `documentTotals` (`lib/documents/totals.ts`), which rounds each line to cents before adding them up, then rounds tax and totals to cents, so the lines shown add up to the total shown. Unit tests. |
| G2 | `app/invoices/actions.ts` `createInvoice` | `Number("")` is 0, so a blank tax-rate field silently means 0% tax. A non-number gives NaN. | **Fixed in Phase 5:** creating and editing an invoice reject a blank, non-numeric or out-of-range tax rate (now `parseDocumentDetailsForm`); since Phase 6b a new invoice takes the default tax rate from settings and the rate is edited on its edit page. Unit and integration tests. |
| G3 | `addLineItem` | `qty`, `unit_price`, `discount_pct` are not validated. NaN, negatives and discounts over 100 are accepted. | **Fixed in Phase 4:** `parseLineItemForm` (qty above 0, price 0 or more with at most 2 decimals, discount 0–100). Unit and integration tests. |
| G4 | `updateInvoiceStatus` | Accepts any string. `invoices.status` has no CHECK constraint. Phase 4 adds `void`. | **Fixed in Phase 4:** replaced by `changeInvoiceStatus` with the rules in `lib/invoices/status.ts`; migration 005 adds the CHECK. |
| G5 | `deleteLineItem` | Does not check the line belongs to the invoice passed in. | **Fixed in Phase 4:** delete and edit match on both ids. Integration test. |
| G6 | `lib/invoices/format.ts` `splitAddress` | Address split on the first comma. A job with no property gives a blank address. | Unit test `splitAddress` edge cases. Since Phase 6a an invoice with no project uses the client's first property (`lib/documents/load.ts`). |
| G7 | Whole app | No authentication. Every server action is reachable by anyone who can reach the app. | Not testable yet. Flagged in brief Phase 6. Add an auth test when auth exists. |

## 5. Unit tests (stage 1)

Pure functions, no database. Extract `splitAddress`, `formatPlain` and the date formatters from `generate.ts` into an importable module so they can be tested without `server-only`.

**`lib/invoices/calc.ts`**
- `lineComputations`: qty 1 × price 100, 0% discount gives gross 100, discount 0, total 100.
- 2 × 50 with 10% discount gives gross 100, discount 10, total 90.
- Zero qty, zero price, 100% discount all give total 0; no negative zero shown.
- `invoiceTotals`: empty list gives all zeros; tax at 0, 0.07, 1 (100%).
- Several lines: `netPrice` is the sum of line totals, `discountTotal` the sum of line discounts, `amountDue` equals `totalPrice`.
- G1 values: sum of displayed lines equals displayed net price.
- `formatCurrency`: 0, 1234.5, 1e6, negatives.

**`lib/clients/status.ts`**
- `isClientStatus` true for the four values; false for `""`, `null`, `inactive`, `Active`, `"lead "`.
- `parseClientStatus` returns the value, and throws on anything else, including null.
- `CLIENT_STATUSES` has unique values, and the default is a member.

**Formatters from `generate.ts`**
- `formatLongDate` / `formatShortDate`: null gives `""`; `2026-01-31` has no timezone drift.
- `splitAddress`: null, no comma, one comma, many commas, surrounding spaces.

**Phase 2 (built):** `lib/contact/last-contact.test.ts`
- `contactLevel`: 0, 14, 15, 30, 31 days map to green, green, yellow, yellow, red; `null` (never contacted) is grey; custom thresholds respected.
- `validateThresholds` / `parseThresholds`: yellow ≤ green, negatives, fractions, blanks and absurd values rejected.
- `daysSince` counts calendar days in the business time zone (America/New_York, `lib/time-zone.ts`): 11 pm yesterday is 1 day; DST change; future is 0.
- "12 days ago" wording for 0, 1, 2, 30, 400 days; never negative.
- Declined and Past clients keep the text but get neutral grey (`tracksLastContact`).
- `parseContactDateTime` (date and time on the note form): blank or untouched default means now; Eastern wall-clock time in standard and daylight time; future rejected; invalid values rejected.
- `sortByLastContact`: never-contacted first when sorting by longest since contact.

**Phase 3a (built):** `lib/agreements/*.test.ts`
- `schedule.ts`: a part's dates start on its start date and repeat every 1–4 weeks on that weekday up to and including the end date; bad intervals or dates give none; no drift across DST, month or year ends.
- 702 Orange St (every other Tuesday, Mar 3 – Oct 31 2026, $65): 18 visits, $1,170, 8 billing months, $146/month, $2 under the visits.
- A three-part agreement from October into January: visits, prices per part, 4 billing months across the year end, month labels with the year.
- Monthly price rounds to whole dollars; cents are summed exactly; manual date changes (remove, add, no duplicates) and recovering them from saved dates.
- Default season: next occurrence (this year while the start month is ahead; today during the start month, never a past date), Oct–Jan ends the next year, end of February in leap years.
- `addYears` keeps the calendar date (Feb 29 becomes Feb 28).
- `input.ts`: preview and validation of the form, including an on-call agreement with no schedule, per-visit with a schedule, parts entered out of order, and every rejection (term over two years, parts outside the term or overlapping, bad interval or price, added date outside the term, no visits, billing months outside 1–36). Saved rows convert back to the same form data. `withTerm` moves a single matching part with the agreement dates (not once dates were changed by hand); `newPart` defaults. Editing an active flat-monthly agreement keeps the agreed price (`agreedPrice`, `keepAgreedPrice`) unless recalculating.
- `format.ts`: "$146/month", "$65/visit", "$60–$80/visit", "$65/visit, on call", and the clients-list summary. `currentPerType`: one agreement per service type (running today, else next to start, else last ended).
- `renewalInput`: Renew moves the agreement and part dates one calendar year and drops dates changed by hand; four renewals in a row stay Mar 3 – Oct 31 at $146/month (the earlier 52-week shift slid to Feb 29 2028 and $130).
- `service-lists.ts`: names required and under 60 characters, both season months or neither, order 0–9999, duplicate names explained, and a rejected row keeps what was typed (`submittedListValues`).
- `constants.ts`: drafts can be saved or activated; active and ended agreements keep their status on save.

**Phase 3b (built):** `lib/agreements/*.test.ts`
- `schedule.ts` `keepRecordedVisits`: a visit marked done or skipped stays at its saved price, on its part if the schedule still has its date, otherwise as a date added by hand.
- `input.ts` with recorded visits: the form can't remove one; changing the schedule (e.g. Tuesdays to Wednesdays) or the price per visit keeps it at its own price; the agreement's dates must still include it, and every extra; skipping a visit or adding a one-off one keeps $146/month; an on-call agreement keeps its booked visits at the on-call price.
- `visits.ts`: visit form (date within the term, ends included; blank notes), `checkVisitStatus` (a future visit can be skipped but not marked done; unknown statuses rejected), extra form (at a visit it takes the visit's date; on the agreement its own date within the term; price 0 allowed; description and price required), grouping by month with done, skipped and the extras total (a month with only extras still shows), and `removedAttachedVisits` (the planned visits with notes or extras a save would remove, which the edit form asks about first).
- `service-lists.ts` `parseExtraServiceForm`: optional default price, bad prices rejected.

## 6. Integration tests (stage 3, with Phase 4)

Run server actions and queries against the test project.

**Migrations and schema**
- `001_client_status`: on a seeded table with `active`, `inactive`, `Active `, NULL: the run with NULL fails with the listed message and changes nothing; without NULL it maps `inactive` to `past`, sets the default `lead`, NOT NULL, and the CHECK. Inserting `status = 'prospect'` is rejected.
- Schema smoke test: every table and foreign key in `schema.sql`, identity on `invoices.invoice_number`, RLS enabled on every table.

**Phase 1**
- `createClient` with no status stores `lead`; with each valid status stores it; with `bogus` throws and inserts nothing.
- `updateClient` changes status; invalid status throws and leaves the row unchanged.
- The clients query with `?status=` returns only that status; the dashboard count includes only `active`.

**Phase 2**
- The Last Contact view returns the newest `contact_date` per client, including notes attached to a job of that client.
- A note with an earlier `contact_date` added after a later one does not move Last Contact backwards.
- Deleting or editing a note recomputes Last Contact; a client with no notes returns null.
- Settings: saving thresholds persists; the single-row table cannot get a second row.
- The index on `activity_logs(client_id, contact_date)` exists.

**Phase 3a**
- Migration 003 seeds the four service types and four tasks once; re-running it adds nothing, even after an entry is renamed.
- `save_service_agreement` creates an agreement with its parts, tasks and visits; saving again replaces the parts and tasks (visits are matched by date since Phase 3b, below); a failing visit (e.g. negative price) rolls back the whole save.
- The flat-monthly check rejects a flat agreement without billing months or price, and a per-visit agreement with them.
- `saveAgreement` rejects a `property_id` from another client, and never moves an existing agreement to another client.
- Drafts don't appear in the clients list Agreement column; active ones do; ended ones don't.
- Renew creates a draft with `renewed_from_id` set and every date one calendar year later; renewing the same agreement again opens that renewal instead of creating a second. End only changes an active agreement.
- Saving an active flat-monthly agreement with a visit removed keeps `monthly_price` and `billing_months`; with `recalculatePrice` it stores the new price.
- Settings: adding a duplicate service type or task name (any case) is rejected; deactivating keeps the label on existing agreements.

**Phase 3b**
- Migration 004 adds `status` (existing visits become `planned`) and `notes`, seeds the two extras once, and re-running it changes nothing.
- `save_service_agreement` on an existing agreement keeps the row (status, notes, extras) of every visit whose date is still sent; deletes the others (their extras stay, with `visit_id` null); fails and changes nothing if a done or skipped visit's date is missing.
- Moving a visit moves its extras' `extra_date` (trigger); a move onto another visit's date is rejected with the "already a visit" message.
- `setVisitStatus`: done on a future visit is rejected; any change on a draft agreement is rejected. `removeVisit` removes only planned visits.
- `addVisit` prices a one-off visit from the covering schedule part, or at the on-call price; `monthly_price` is unchanged by adding, completing or skipping visits and by adding extras.
- `addExtra` with a visit of another agreement is rejected.

**Phase 4 (highest priority, data-loss rules)**
- Client with invoices: delete is blocked with the "set to Past client" message (wording from migration 011); nothing removed.
- Client without invoices: delete removes the client and its properties, jobs, notes and agreements, and no other client's rows.
- Job referenced by an invoice: delete is blocked and Archive is offered instead; archiving hides it from active lists, and the job and invoice survive.
- Invoice void and uncollectible: status changes with a reason and date, and it is excluded from unpaid totals and the dashboard. The row and its line items remain.
- Invoices are never hard-deleted: there is no delete action, and the next new invoice number continues.
- Invoice edit: header fields update; line item edit recomputes totals.
- Note edit and delete work and trigger Last Contact recompute.
- G3, G4, G5 tests: invalid line values, unknown status, mismatched ids.
- Every delete action tested twice: once on the intended row, once to prove a neighbour row is untouched.
- `createJob` and `updateJob` refuse another client's property (`tests/integration/deletes.int.test.ts`). That New and Edit Project list only the client's own properties is a manual check (section 8).
- Built in `tests/integration/deletes.int.test.ts` (deletes, archive, migration 005 constraints) and `edits.int.test.ts` (notes, invoice status, header and line items). Property edit/delete and agreement delete (blocked by a done visit or any extra) are covered there too.

**Phase 5 (company settings and numbering)**
- New projects get the next P number, one after another, and the next number moves on; a number given on insert (an import) is kept and the next number moves past it; a project's number can't change.
- A project's invoices are P1087, P1087-2, P1087-3 (a void one keeps its number); an invoice with no project gets the next M number (since Phase 7, when finalised); an imported M number moves the next one past it.
- An invoice's number, client and project can't change (database trigger); editing the header leaves them alone.
- New and edited invoices reject a blank or invalid tax rate (G2).
- Settings: a next P or M number at or below one already used is refused, by the database itself (migration 007, so no row limit or timing gap); a settings form left open while numbers were used saves its other fields without moving a next number back; the company profile saves and shows in the side menu; a logo uploads to the private `branding` bucket, and removing it deletes the file; a non-image logo is refused.
- Built in `tests/integration/numbering.int.test.ts` (and the G2 cases in `edits.int.test.ts`).

**Phase 6a (estimates, payments, documents)**
- Estimates are drafts numbered after their project (P1087, P1087-2), share the number with the project's invoice, must belong to a project and can't take an invoice status (migration 008 CHECK and trigger).
- Editing an estimate saves its allowance, deposit and wording, and rejects an unknown {placeholder}; an estimate can move to any status.
- Create invoice from estimate copies the title, summary and lines, moves the deposit (as a deposit payment) to the invoice, links the estimate and marks it accepted; refused for a declined estimate, and a second time (one invoice per estimate). Once invoiced, the estimate takes no more payments (they go on the invoice).
- Deleting an estimate deletes its lines; refused once it has a payment or an invoice was made from it. A project or client with only estimates can be deleted (estimates go with it), unless an estimate has a payment; a client with an invoice still can't. The client edit page's counts (`clientUsage`) match those rules.
- Save sent copy makes a real PDF with the installed Edge or Chrome, stores it, records it, marks a draft estimate sent and keeps earlier copies; the stored-copy route serves it back as a PDF download; deleting the client removes the stored file. (Needs a Chromium-based browser where the tests run: GitHub's Ubuntu runners have Chrome.)
- Built in `tests/integration/documents.int.test.ts`. The document itself (HTML and its numbers, the 1061 estimate and invoice) is unit tested in `lib/documents/*.test.ts`. What the PDF looks like, and the buttons on the pages, are checked by hand (section 8).
- The Round 1 header alignment task was dropped (Phase 6a replaced the Word template with PDFs).

**Phase 6b (maintenance contracts)**
- New contracts are drafts numbered V1, V2, … per agreement, with the wording copied from settings; editing keeps the contract's own wording and rejects an unknown {placeholder}.
- The preview route renders the agreement's address and prices.
- Accepting a contract activates a draft agreement and leaves an active or ended one as it is; an unknown or unchanged status is refused.
- Save sent copy makes a real PDF, stores and records it, names it `Maintenance Contract for {street} {year} V{n}.pdf` and marks a draft contract sent; deleting the agreement or the client removes the contracts and their stored files.
- Deleting a contract removes its saved-PDF rows and opens the agreement; an accepted contract can't be deleted, and neither can an agreement with one (`deleteAgreement`). Contracts made at the same moment get different versions. The client delete confirmation counts the client's contracts (`clientUsage`). A saved PDF must belong to exactly one estimate, invoice or contract (migration 009 CHECK).
- Built in `tests/integration/contracts.int.test.ts`. The contract itself (pricing lines, timeline, calendar, wording, HTML, the 702 Orange St numbers and calendar) is unit tested in `lib/contracts/*.test.ts`.

**Phase 6b run 2 (same page pattern for every document)**
- New Invoice takes only the client and project: the invoice starts with today's date, the due date, tax rate and message from settings, and opens its edit page; a project of another client and a missing client are refused (`tests/integration/edits.int.test.ts`, `parseNewInvoiceForm` unit tests).
- On the edit page the due (good-until) date moves with the document date while it is still the settings' number of days after it, and stays once set by hand (`lib/documents/due-date.test.ts`).
- The view and edit page layouts (button order, the Lines card on the edit page, the agreement's Delete card) are checked by hand (section 8).

**Phase 7 (monthly maintenance invoices)**
- Drafting a month makes one draft per client: the flat charge and the month's extras (October at 702 Orange St: $146 plus extras), per-visit visits marked done only; running again adds nothing; a future month is refused.
- An extra logged or a visit marked done afterwards joins the open draft, and comes off when removed or undone.
- Finalising gives the next M number; what is then billed can't be removed or changed (visit, extra, line); something logged late goes on a new draft.
- Deleting a draft frees its items and uses up no number; voiding frees them; uncollectible keeps them billed; a draft can only be finalised or deleted, and nothing goes back to draft (database).
- A visit moved within its month keeps the price typed on its draft line; a changed agreement price rebuilds draft lines; once billed, the start month and billing type can't change, the billing months can't drop below a billed month and the agreement can't be deleted; Finalise keeps a due date set by hand.
- Built in `tests/integration/maintenance.int.test.ts`. Which months bill and what lines they make are unit tested in `lib/invoices/maintenance.test.ts`. The buttons and “billed on” links are checked by hand.

**Phase 8d (company colour, search, dashboard)**
- The company colour saves in lower case; one too pale for white text or not a hex colour is refused, by the database too for the format (`numbering.int.test.ts`, `lib/company/accent.test.ts`).
- Search finds a client by name, phone digits or any property's address (`lib/clients/search.test.ts`, `dashboard.int.test.ts`).
- The dashboard shows unpaid invoices with what is still owed (one paid in full is labelled so, never overdue and not in the totals), the planned visits of active agreements (the coming week, and past ones not marked) and of ended ones up to the day they ended, also past 1,000 unmarked visits, and clients overdue for contact (`lib/dashboard/summary.test.ts`, `dashboard.int.test.ts`).

## 7. End-to-end tests (stage 4, last)

Playwright against `next dev` or a build pointed at the test project. (A build fixes `NEXT_PUBLIC_SUPABASE_URL` when it is **made**: build with the test project's values, not only start with them.) Start each flow from a clean database. Keep to five flows:

1. **Client lifecycle:** create a client (defaults to Lead) → edit status → appears under the right filter chip → refresh keeps the filter.
2. **Filter and dashboard:** with one client per status, each chip shows the right rows and counts; the count under the dashboard's title equals the number of active clients.
3. **Project to invoice:** create a property and project → create an estimate with two lines → create the invoice from it → totals on screen match the expected values → download the PDF and check it opens.
4. **Last Contact (Phase 2):** add a note on a client and on a project → the list shows "today" with the right colour → change the thresholds on `/settings` → the colour changes.
5. **Deletes (Phase 4):** blocked client delete shows the message; confirmed delete of a test client removes it; void and delete an invoice, each behind its confirmation.

Plus a **smoke test:** every route returns 200 with an empty database (the `/clients?status=bogus` case falls back to All).

## 8. Manual checks that stay manual

- The logo and company name in the side menu (Phase 5; side menu since Phase 8a): a wide, tall and small logo all fit on its white plate.
- Colour contrast of the Last Contact cells.
- Anything involving the client's real Supabase project.
- Estimate and invoice PDFs (Phase 6a): they match Robbie's V4 examples (the 1061 estimate on one page), the logo fits the header band, a long document breaks across pages cleanly, the downloaded file name follows his style, and the Download PDF, Save sent copy and Saved PDFs links work on the estimate, invoice, client and project pages.
- Page pattern (Phase 6b run 2): estimate, invoice and contract pages have the back link and one toolbar of buttons under the title (since Phase 8b: Mark as paid / Create invoice / Finalise first, then Edit, Download PDF, Save sent copy, and on the right the quiet Void, Mark uncollectible or "Mark as" status buttons); lines are added and changed on the edit page; the agreement page's Delete card says why when deleting isn't allowed.
- Contract PDFs (Phase 6b): the 702 Orange St contract matches Robbie's (logo on pages 1 and 2, the footer with page number and terms on every page, the calendar page with the 18 visit dates highlighted), an agreement spanning two years gets two calendar pages, and the buttons on the contract, agreement and client pages work.
- Look (Phase 8a): at browser widths 1280, 1366, 1440, 1536 and 1920px no page scrolls sideways or cuts anything off (wide tables scroll inside their box); the side menu highlights the section you're in; Tab shows a focus ring on every link, button and field (the company colour; white on the dark menu); buttons and fields are at least 44px tall, except the small buttons inside a row (Done, Skip, Edit, Add extra, Remove, Save visit; 32px on a laptop, 44px on a phone since Phase 8c); Delete, Void and Mark uncollectible are quiet grey text and still ask first; agreement and contract pages highlight Clients; status badges use the five tones of the style list.
- Screens (Phase 8b): the dashboard, clients list, client page, invoice page and agreement form match the approved mockups at 1280px; every page has the 28px title (with a back link where it belongs to another page) and sentence-case labels; the client and project pages are two columns on a laptop (properties and activity on the right); a client's phone and email are links (calling app, new email) on the client page and the clients list, unless the value isn't one plain number or address (e.g. "555-123-4567 ext 12" or two emails), which stays plain text; closing an "+ Add …" form puts the keyboard focus back on its "+ Add …"; Cancel on a refused Void clears its error; Add property, Add note and Record payment open from "+ …" in their card with Cancel and close after saving (Add property stays open, empty, so another can be added); at 390 and 768px no page scrolls sideways (the settings lists scroll inside their box).
- Phone screens (Phase 8c): at 360, 390 and 430px wide, and on a real phone, no page scrolls sideways and no date field is cut off; buttons and fields are at least 44px high; the Menu button opens the page links and they close on picking a page, on Escape and on going back; the clients list shows cards, with Name and Last contact sorting above them; a phone number, email and property address are links (calling app, new email, map); on an agreement page the visits come first, each visit's buttons are on their own row (Done and Skip first; since Phase 8e a future visit has only a quiet Skip); on a client page Properties comes right after the agreements and Activity is last; and marking done or skipped, editing a visit and adding an extra work; typing in a field on an iPhone doesn't zoom the page. The document preview on estimate, invoice and contract pages scrolls inside its box.
- Polish (Phase 8, after the 2026-12-05 critique): on a laptop the agreement page shows Visits and extras right after Price and What's included, with Contracts below; a planned visit's Done and Skip are the prominent buttons and Edit, Add extra and Remove are quiet text; the clients table keeps names and emails on one line (the Agreement column wraps instead); on the client page an empty Estimates, Invoices or Saved PDFs section is one compact line.
- New and Edit Project offer only the chosen client's properties, and changing the client on New Project clears the property. Edit Project warns when the project is linked to a property that isn't its client's.
- Company colour (Phase 8d): in Settings the picker and the text box follow each other; a pale colour (e.g. `#38bdf8`) shows why it's refused and Save is off; after saving, buttons, links, the current menu item and the focus ring change on every page, as do the estimate, invoice and contract previews and new PDFs, while PDFs saved before keep their colour; green, amber and red badges and the green visit days don't change. Rules: `lib/company/accent.test.ts`, `numbering.int.test.ts`.
- Search and dashboard (Phase 8d), on a laptop and a phone: typing on the clients list narrows it after a short pause and keeps the filters and sort; an address match shows the address under the name; refresh keeps the search, and the menu's Clients link clears it; a filter or client clicked straight after typing isn't lost, and Clear while a search loads stays clear; no match says what was searched. On the dashboard every row opens its client, invoice or agreement (since Phase 8e a visit's whole row is the link), and a past visit leaves "Not marked yet" once marked done or skipped. On an invoice, Payments and Totals are the same height.
- Refined look (Phase 8e), at 1280px and 390px, against the approved mockups (design canvas page "Phase 8e: refined look"): the menu is a very dark shade of the company colour, with an icon beside each link and the logo above the name on a laptop; change the colour in Settings (try `#4567e4`, `#047857`, `#9a3412` and a near-black) and the menu follows and its text stays readable. Client names and titles are bold dark text and phone numbers and emails grey, and all of them still underline on hover and with Tab. Each page has one lead: Today's visits on the dashboard, Amount due on a client page that owes something (with "Overdue since …" and "Open invoice …" when there is one unpaid invoice), and what is owed and overdue on the Invoices list. On the dashboard a visit row (Today, Not marked yet, Coming up) opens its agreement and an unpaid invoice row opens the invoice. The Invoices list shows Total, Still due and the due date (stacked rows on a phone), and "Monthly maintenance" opens the drafting form. An unpaid invoice past its due date says Overdue on the Invoices list, the invoice page, the client and project pages and the dashboard; one due today, or one whose payments cover it, doesn't. On an agreement page Done and Skip stand out only on visits that are due (today or earlier), a past visit not marked says "Not marked", and a future visit has only a quiet Skip. Dates read "Dec 14, 2026" everywhere (day labels in visit lists keep the weekday). Rule: `lib/invoices/owed.test.ts`, `lib/company/accent.test.ts`.

## 9. Build order and exit criteria

| Stage | When | Exit criteria |
|---|---|---|
| 1. Unit | next, before Phase 2 | Vitest installed; section 5 tests for existing code pass; G1 rounding decision made |
| 2. Plan upkeep | each phase | This file updated when a phase changes the rules |
| 3. Integration | with Phase 4 (Phase 1 and 2 cases can start earlier) | Test project exists; safety guard in place; every Phase 4 rule has a passing test |
| 4. E2E | last | Five flows and the smoke test pass locally |

Run lint, build and the unit tests before every commit. Run integration tests before merging a phase. E2E before handing a build to Robbie.

**CI (GitHub Actions):** `.github/workflows/ci.yml` runs the unit tests, the integration tests, lint and build on every PR into `master` and every push to `master`. The build uses placeholder Supabase env vars, because it only needs them to exist and never queries the database. The integration tests step (added at the end of Phase 4) reads the test project's URL and key from the GitHub repository secrets `TEST_SUPABASE_URL` and `TEST_SUPABASE_SERVICE_ROLE_KEY` (never the dev or client project); without them it fails loudly. E2E stays local for now.

## 10. Open items

- ~~Rounding rule for money (G1)~~ fixed in Phase 6a. ~~Tax-rate validation (G2)~~ fixed in Phase 5.
- Which `invoices.status` values are allowed (G4).
- ~~Name and project ref of the second Supabase project, to put in the safety allow-list.~~ Done: `hhuurggodtlqfjqnowzo`, in `tests/integration/guard.ts`.
- ~~Whether to run tests automatically on push (GitHub Actions) once the repo is hosted.~~ Decided: yes. Unit tests, lint and build run in CI (see section 9).

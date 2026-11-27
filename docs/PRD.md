# HOne BEO — Product Requirements (v0.1, draft)

Status: draft · 2026-11-26 · License: MIT

## 1. What it is

Open-source Banquet Event Order (BEO) and event operations app for hotels, resorts, venues and caterers. Tagline: **One Event. Every Department. One Control Center.**

Sales records the customer and the event once. Everyone else works from that same record: the coordinator builds the BEO, each department reads its own jobs, Finance sees the money, the GM approves. The printed Main BEO is a single page that looks like the form hotels already use. Rundowns, rooming lists and other detail are files the user uploads as optional attachments after it; the app does not create them.

It is a portfolio project. All demo data is synthetic: a fictional resort group with two properties. No names, phone numbers, signatures or prices from real BEOs go into the repo.

## 2. Goals and non-goals

**Goals**
- A coordinator can turn a confirmed event into a printable Main BEO in under 10 minutes.
- The Main BEO always prints on exactly one A4 portrait page.
- An issued BEO version is never changed. A change creates a new version, and every department it affects must acknowledge it.
- A department user sees their own jobs and the attachments shared with them, and cannot read the financial summary through the UI or the API.
- Anyone can clone the repo, deploy to Vercel + Supabase, and sign in to a seeded demo in under 15 minutes.

**Non-goals (Phase 1)**
- Quotations, contracts, payment collection, invoices (only Total / Down Payment / Outstanding is recorded).
- Venue and resource conflict detection, automatic task generation, readiness checklists, live event control.
- Vendor and client portals, notifications by email/WhatsApp.
- Hosted SaaS billing or a platform admin panel.
- Designing, generating or editing attachment pages (rundown, rooming list, guest list, menu, layout). Attachments are uploaded files only.
- Converting XLSX/DOCX attachments to PDF.
- Drawn or certificate-based digital signatures (approvals are recorded by name and time; the print leaves space for a wet signature).

## 3. Users and access

Access = **role** (what you can do) + **property scope** (where) + **department** (whose jobs and attachments you see).

| Role | Scope | Can do |
|---|---|---|
| Org owner | Whole organisation | Everything, including creating properties and members |
| Property admin | One property | Property settings (logo, footer, paper size, BEO numbering), departments, members |
| Sales | One property | Customers, events, create and edit BEO drafts, issue BEOs (the issuer signs slot 1, "Prepared by") |
| Event coordinator | One property | Same as Sales; the day-to-day BEO owner |
| Finance | One property | Read all BEOs, edit the FA line items and down payment on drafts |
| Department head | One property + one department | Read BEOs (without financials), acknowledge revisions for the department, sign any signature slot set to their department (e.g. F&B Manager) |
| Department staff | One property + one department | Read BEOs (without financials) and the department's attachments |
| General Manager | One property | Read everything, sign the General Manager slot |

A user can hold different roles at different properties. Financial figures live in their own table so Row-Level Security can hide them; the UI hiding them is not the guard.

## 4. Scope

### P0 — Phase 1 MVP

| Area | Requirement |
|---|---|
| Auth | Email login (Supabase Auth). The first sign-up creates an organisation and its first property and becomes the org owner. The owner adds members by email and assigns role, property and department |
| Organisation & property | One organisation, one or more properties. Per property: name, logo, address, phone, email, optional website and legal line (printed in the footer), BEO number prefix, signature slots (ordered list of up to 6, each a printed title plus the role and department allowed to sign it), currency code (`IDR` in Phase 1) |
| Departments | Configurable per property: name, short code (e.g. F&B, ME, IT, FA, SEC & HR, HK), print order, active flag. Seeded with the reference set, editable afterwards |
| Customers | Company, guest contact (PIC), address, phone, email, notes |
| Events | Customer, name, start and end date, status (tentative, confirmed, cancelled, completed). One event can have several BEOs (for example a gala dinner and a day trip) |
| BEO builder | Prepared By; event & customer (Guest Contact, Event Company, Address, Phone); event details (Day / Date of Event, Package, Venue, Set Up, Time of Event, Guaranteed Pax); Department Jobs (one instruction block per department, empty departments are left off the print); the FA row: line items (description, qty, unit price; amount computed), Total computed from the lines, Down Payment, Outstanding computed, optional payment note; signatures. Layout in §7 |
| Versioning | A BEO has versions. Only the current draft can be edited. **Issue** freezes the version and gives it its number and issue date; **Revise** copies the latest issued version into a new draft. The version list shows who changed what and when. Older versions stay readable and printable, marked "Superseded" |
| Revision acknowledgement | When version 2+ is issued, each department whose jobs changed (and any department the issuer ticks) must acknowledge it. The BEO page shows who has and has not acknowledged |
| Signatures | Issuing copies the property's signature slots onto the version and signs slot 1 with the issuer. Each other slot is signed in the app by a member holding that slot's role and department; each records who and when. A new version needs its own signatures; changing the slots later never alters an issued version |
| Attachments | Uploaded files only: the app stores them, orders them, controls who sees them and appends them to exports, but never creates or edits their content. Optional, any number. Upload PDF, image, XLSX, DOCX and other common files (size limit set per install). Category (Rundown, Rooming List, Guest List, Menu Detail, Venue Layout, Technical Request, Transportation, Special Request, Vendor Document, Supporting Document, Other), editable name, manual order, visibility (everyone at the property, or selected departments; financial documents can be limited to Sales/Finance/GM). Linked to the BEO version it was added in. Replacing a file keeps the old one in history |
| Main BEO print | One page. Header: the **property's** logo centred, then "BANQUET EVENT ORDER", BEO No., Date of Issue. Body: Prepared by line, information block, Department Jobs (incl. the FA row), signature row (§7). Footer: property name, address, phone, email from settings. Browser print to PDF. Draft prints carry a "DRAFT" watermark; superseded versions say so |
| Export | (1) Main BEO only; (2) Main BEO + selected PDF/image attachments as one print job (browser "Save as PDF" gives one file), in attachment order; (3) download attachments separately in their original format |
| Demo | Seed script: fictional organisation, 2 properties, members for every role, 3 events (a one-page lunch without attachments, a multi-day corporate event with two uploaded attachments (synthetic PDF and image), one revised twice) |

### P1 — Phase 2
Department checklists and readiness status, venue and resource booking with conflict detection, automatic department jobs from rules, notification centre, Indonesian/English UI toggle.

### P2 — Phase 3+
Live event control, vendor and client portals, quotations and payment tracking, HOne Spend integration (purchase requests from an event), public API and webhooks, multi-property group dashboard.

## 5. Data rules (non-negotiable)

1. **Money is `numeric(14,2)`**, never float. Line amounts and the total are computed by the database from qty and unit price; a total sent by the client is ignored. Outstanding = Total − Down Payment, computed by the database.
2. **Issued BEO versions are append-only.** A trigger rejects updates and deletes on an issued version and its jobs, financials, line items and signatures. Changes go into a new version.
3. **BEO numbers** are gap-free per property per year (`DPR-2026-0001`), assigned by the database when the first version is issued. Revisions keep the number and add the version (`… Rev. 2`).
4. **Row-Level Security on every table**, keyed by property membership, role and department. Storage objects for logos and attachments are covered by the same rules.
5. **Every row carries `organization_id` and `property_id`** (where it applies) so RLS stays a simple membership lookup.
6. **Client-generated UUIDs** for rows the UI creates, so a retried save is a no-op.
7. **Attachments are never overwritten.** Replace = new row pointing at the one it replaces; the old file stays in storage.
8. Print content comes from the stored version, not from the current customer or property record, except the header logo and footer, which always use the property's current settings.

## 6. Core entities

See [ERD.md](ERD.md): 16 tables, 5 RPCs, RLS on every table and on storage, covered by a PGlite test suite.

## 7. Main BEO layout

Always **one A4 portrait page**. Template: [main-beo.html](wireframes/main-beo.html) ([PDF](wireframes/main-beo.pdf), [PNG](wireframes/main-beo.png)); italic text marks the placeholders the app fills in.

```
                      [ property logo, centred ]
                        BANQUET EVENT ORDER
             BEO No. : TKR-2026-0012     Date of Issue : DD/MM/YYYY
 Prepared by : …
 ┌──────────────────────────────────┬──────────────────────────────────┐
 │ GUEST CONTACT   : …              │ DAY / DATE OF EVENT : …          │
 │ EVENT COMPANY   : …              │ PACKAGE             : …          │
 │ ADDRESS         : …              │ VENUE               : …          │
 │ PHONE           : …              │ SET UP              : …          │
 │                                  │ TIME OF EVENT       : …          │
 │                                  │ GUARANTEED PAX      : …          │
 ├──────────────────────────────────┴──────────────────────────────────┤
 │                          DEPARTMENT JOBS                            │
 │ FOOD & BEVERAGE │ instructions, menu per session (takes spare room) │
 │ ME              │ …                                                 │
 │ IT              │ …                                                 │
 │ FA              │ item  qty × unit price  amount … TOTAL / DOWN     │
 │                 │ PAYMENT / OUTSTANDING                             │
 │ SECURITY & HR   │ …                                                 │
 │ HOUSEKEEPING    │ …                                                 │
 ├──────────────────────┬──────────────────────┬───────────────────────┤
 │ Prepared by │ Approved by │ Approved by │ Approved by │ Approved by │ Approved by │
 │ _________   │ _________   │ _________   │ _________   │ _________   │ _________   │
 │ name        │ name        │ name        │ name        │ name        │ name        │
 │ Sales       │ F&B Manager │ Head Chef   │ Accounting  │ Operational │ General     │
 │             │             │             │             │ Manager     │ Manager     │
 └──────────────────────┴──────────────────────┴───────────────────────┘
   property name · address · phone · email        Generated by H'ONE BEO
```

**Taken from the reference BEOs** (page 1 of five paper BEOs of one resort, Nov 2026; structure only, no content copied). Their pages 2+ are uploaded attachments (rundown, rooming list) and are not designed or generated by the app:

- "Prepared by" sits on its own line above the information block.
- Information block: customer fields on the left (Guest Contact, Event Company, Address, Phone), event fields on the right (Day / Date of Event, Package, Venue, Set Up, Time of Event, Guarantee Pax). Labels in capitals.
- A full-width "DEPARTMENT JOBS" bar, then one row per department: department label in a left column, free-text instructions on the right. F&B is usually the longest (set-up notes plus the menu for each session).
- There is no separate financial section: the money sits in the **FA** row as line items (item, qty × unit price = amount), then TOTAL, DP and the balance due. Printed as Total / Down Payment / Outstanding.
- Signature row at the bottom: "Prepared by" (sales) and "Acknowledged by" for each signer, with a blank space for the wet signature above the name and title.
- Department order varies by BEO; ours comes from each department's print order setting. Departments with nothing to do may print "N/A" or be left off.

**Changed on purpose:**

- Portrait, not landscape (the references are landscape; the user chose portrait). The F&B row absorbs the spare height.
- The property logo is centred in the header (references put it top right).
- Payment proofs pasted onto the page in the references become a "Supporting Document" attachment.
- Footer with the property's name, address, phone and email from settings, plus a small "Generated by H'ONE BEO" lockup bottom right (black, wordmark 20 mm wide, the minimum print size in hone-brand/BRAND.md).

**Resolved from the references** (decisions in §11): signers are a per-property list of up to 6 slots, seeded with the references' set (Sales, F&B Manager, Head Chef, Accounting, Operational Manager, General Manager); FA line items are structured and summed by the database.

If department jobs are too long for one page, the builder warns before issue and suggests moving detail to an attachment; it never spills onto page 2. A department role printing a BEO sees the FA row without amounts (RLS hides the financials).

## 8. Stack

Matches the other H One repos (H One FoodBiz).

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, server actions), TypeScript, Tailwind v4 |
| Data / auth / files | Supabase: Postgres, RLS, Auth, Storage (property logos, attachments) |
| Print | Browser print with A4 portrait print CSS |
| Attachments in the export | `pdfjs-dist` renders PDF attachments to page images in the browser, so the Main BEO and its attachments print as one document. Chosen over `pdf-lib` merging, which needs the Main BEO as a PDF file first (headless Chrome on the server) |
| Tests | Node test runner + PGlite for migrations and RLS (no Docker); unit tests for numbering and money |
| Deploy | Vercel + Supabase, deploy button in README; self-hosted Supabase also works |

## 9. Acceptance criteria (Phase 1 done)

- [ ] Main BEO with all six reference departments filled prints on exactly one A4 portrait page, nothing clipped, property logo centred, footer from settings, H'ONE BEO lockup in the footer.
- [ ] Department staff querying `beo_version_financials` through the Supabase API with their own session get 0 rows; Finance and GM get the rows.
- [ ] A user at Property A gets 0 rows from every table and 0 storage objects for Property B.
- [ ] Updating or deleting an issued version, its jobs, financials, line items or signatures is refused by the database, even for the org owner.
- [ ] Changing a line item moves Total and Outstanding; a client-sent total is ignored.
- [ ] Only a member holding a slot's role and department can sign it, once, on the latest issued version only.
- [ ] Revise → change F&B jobs → issue: F&B (and only the departments whose jobs changed, plus any ticked) are asked to acknowledge; the BEO shows the pending list until they do.
- [ ] Two BEOs issued at the same moment at the same property get consecutive numbers, no duplicates, no gaps.
- [ ] Replacing an attachment keeps the old file downloadable from history; an attachment limited to Finance is invisible to Kitchen staff, including the storage URL.
- [x] Export "Main BEO + attachments" produces one print document: Main BEO first, then the selected PDF/image attachments in order. (Live: BEO + 1-page rundown PDF + layout PNG = 3 A4 pages.)
- [ ] Fresh clone → deploy → seeded demo login in ≤ 15 minutes following the README.

## 10. Milestones

| # | Deliverable |
|---|---|
| M0 | PRD (this) ✅, ERD + SQL migrations with RLS + PGlite tests ✅, [Main BEO print template](wireframes/main-beo.html) ✅ (A4 portrait, structure from the reference BEOs) |
| M1 | Auth, organisation/property settings (logo, footer, numbering, signature slots), departments, members and roles, customers. ✅ Live-tested on the hone-beo Supabase project: sign-in, onboarding, property info, logo upload, signature slots RPC, customers. Not yet live: adding members (needs `SUPABASE_SERVICE_ROLE_KEY` on the server) |
| M2 | Events, BEO builder (all fields in §7), draft print with watermark, one-page fit check. ✅ Live-tested: event → BEO draft pre-filled from event and customer → jobs → FA lines (total computed by the database) → A4 portrait print with fit check |
| M3 | Issue/revise versioning, BEO numbering, signatures, revision acknowledgements, version history. ✅ Live-tested with owner, F&B head and GM logins: issue → TKR-2026-0001, slot signing (only the slot holder sees the button; FA hidden from the F&B head), revise → Rev. 2 asks F&B (job changed) and the ticked HK to acknowledge, Rev. 1 prints as SUPERSEDED |
| M4 | Attachments (storage, categories, order, visibility, replace history), exports incl. merged PDF, demo seed, README with screenshots, deploy button. ✅ Live-tested: upload PDF/PNG/CSV straight to private storage (10 MB, type list enforced by the bucket), reorder, per-department visibility, replace with history, hide, download via short-lived signed URL, BEO + attachments print; `supabase/seed.sql` run on the demo project |

## 11. Decisions (2026-11-26)

| Question | Decision |
|---|---|
| BEO number | `<PREFIX>-YYYY-NNNN`, prefix set per property (e.g. `DPR`), sequence per property per year, assigned when a BEO is first issued, never at draft, so there are no gaps. The number is built in one database function so a configurable pattern can replace it later if a property's existing format differs |
| Who signs | A configurable, ordered list of up to 6 signature slots per property (more would not fit the one-page BEO). Each slot has a printed title and the role, plus department where it applies, of who may sign it. Slot 1 is always Sales ("Prepared by"), signed by whoever issues. Default set from the reference BEOs: Sales, F&B Manager, Head Chef, Accounting, Operational Manager, General Manager. Replaces the earlier three fixed slots |
| FA breakdown | Structured line items (description, qty, unit price). Line amounts, Total and Outstanding are computed in the database, never trusted from the client (as in H One FoodBiz). Free-text payment note. Same access rule as the other financials: Finance, GM, Sales, coordinators and admins only; department roles get 0 rows |
| Print labels | English only. Department job text and other free text stay in whatever language the user types |
| Currency | IDR only in Phase 1, but each property stores a currency code (default `IDR`) so multi-currency needs no migration later |

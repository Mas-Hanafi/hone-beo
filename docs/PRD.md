# HOne BEO — Product Requirements (v0.1, draft)

Status: draft · 2026-11-26 · License: MIT

## 1. What it is

Open-source Banquet Event Order (BEO) and event operations app for hotels, resorts, venues and caterers. Tagline: **One Event. Every Department. One Control Center.**

Sales records the customer and the event once. Everyone else works from that same record: the coordinator builds the BEO, each department reads its own jobs, Finance sees the money, the GM approves. The printed Main BEO is a single page that looks like the form hotels already use. Rundowns, rooming lists and other detail go in optional attachments after it.

It is a portfolio project. All demo data is synthetic: a fictional resort group with two properties. No names, phone numbers, signatures or prices from real BEOs go into the repo.

## 2. Goals and non-goals

**Goals**
- A coordinator can turn a confirmed event into a printable Main BEO in under 10 minutes.
- The Main BEO always prints on exactly one A4 page (landscape by default, portrait optional).
- An issued BEO version is never changed. A change creates a new version, and every department it affects must acknowledge it.
- A department user sees their own jobs and the attachments shared with them, and cannot read the financial summary through the UI or the API.
- Anyone can clone the repo, deploy to Vercel + Supabase, and sign in to a seeded demo in under 15 minutes.

**Non-goals (Phase 1)**
- Quotations, contracts, payment collection, invoices (only Total / Down Payment / Outstanding is recorded).
- Venue and resource conflict detection, automatic task generation, readiness checklists, live event control.
- Vendor and client portals, notifications by email/WhatsApp.
- Hosted SaaS billing or a platform admin panel.
- Converting XLSX/DOCX attachments to PDF.
- Drawn or certificate-based digital signatures (approvals are recorded by name and time; the print leaves space for a wet signature).

## 3. Users and access

Access = **role** (what you can do) + **property scope** (where) + **department** (whose jobs and attachments you see).

| Role | Scope | Can do |
|---|---|---|
| Org owner | Whole organisation | Everything, including creating properties and members |
| Property admin | One property | Property settings (logo, footer, paper size, BEO numbering), departments, members |
| Sales | One property | Customers, events, create and edit BEO drafts, issue BEOs, sign "Prepared by" |
| Event coordinator | One property | Same as Sales; the day-to-day BEO owner |
| Finance | One property | Read all BEOs, edit the financial summary on drafts |
| Department head | One property + one department | Read BEOs (without financials), acknowledge revisions for the department. The head of the property's approving department (default Banquet / F&B) signs "Approved by Department Head" |
| Department staff | One property + one department | Read BEOs (without financials) and the department's attachments |
| General Manager | One property | Read everything, sign "Approved by General Manager" |

A user can hold different roles at different properties. Financial figures live in their own table so Row-Level Security can hide them; the UI hiding them is not the guard.

## 4. Scope

### P0 — Phase 1 MVP

| Area | Requirement |
|---|---|
| Auth | Email login (Supabase Auth). The first sign-up creates an organisation and its first property and becomes the org owner. The owner adds members by email and assigns role, property and department |
| Organisation & property | One organisation, one or more properties. Per property: name, logo, address, phone, email, optional website and legal line (printed in the footer), default paper orientation, BEO number prefix, approving department, currency code (`IDR` in Phase 1) |
| Departments | Configurable per property: name, short code (e.g. F&B, ME, IT, FA, SEC & HR, HK), print order, active flag. Seeded with the reference set, editable afterwards |
| Customers | Company, guest contact (PIC), address, phone, email, notes |
| Events | Customer, name, start and end date, status (tentative, confirmed, cancelled, completed). One event can have several BEOs (for example a gala dinner and a day trip) |
| BEO builder | Section A Event & Customer (Prepared By, Guest Contact, Event Company, Address, Phone), B Event Details (Day/Date, Package, Venue, Set Up, Time, Guaranteed Pax), C Department Jobs (one instruction block per department, empty departments are left off the print), D Financial Summary (Total, Down Payment, Outstanding computed), E Approval & Signature |
| Versioning | A BEO has versions. Only the current draft can be edited. **Issue** freezes the version and gives it its number and issue date; **Revise** copies the latest issued version into a new draft. The version list shows who changed what and when. Older versions stay readable and printable, marked "Superseded" |
| Revision acknowledgement | When version 2+ is issued, each department whose jobs changed (and any department the issuer ticks) must acknowledge it. The BEO page shows who has and has not acknowledged |
| Approval | On an issued version: Prepared by (Sales or coordinator), Approved by the head of the property's approving department, Approved by General Manager. Each records user, role and time. A new version needs its own approvals |
| Attachments | Optional, any number. Upload PDF, image, XLSX, DOCX and other common files (size limit set per install). Category (Rundown, Rooming List, Guest List, Menu Detail, Venue Layout, Technical Request, Transportation, Special Request, Vendor Document, Supporting Document, Other), editable name, manual order, visibility (everyone at the property, or selected departments; financial documents can be limited to Sales/Finance/GM). Linked to the BEO version it was added in. Replacing a file keeps the old one in history |
| Main BEO print | One page. Header: the **property's** logo centred, then "BANQUET EVENT ORDER", BEO No., Date of Issue. Body: sections A–E. Footer: property name, address, phone, email from settings. Browser print to PDF. Draft prints carry a "DRAFT" watermark; superseded versions say so |
| Export | (1) Main BEO only; (2) Main BEO + selected PDF/image attachments merged into one PDF, in attachment order; (3) download attachments separately in their original format |
| Demo | Seed script: fictional organisation, 2 properties, members for every role, 3 events (a one-page lunch without attachments, a multi-day corporate event with rundown and rooming list, one revised twice) |

### P1 — Phase 2
Event rundown as structured data (not only an attachment), department checklists and readiness status, venue and resource booking with conflict detection, automatic department jobs from rules, notification centre, Indonesian/English UI toggle.

### P2 — Phase 3+
Live event control, vendor and client portals, quotations and payment tracking, HOne Spend integration (purchase requests from an event), public API and webhooks, multi-property group dashboard.

## 5. Data rules (non-negotiable)

1. **Money is `numeric(14,2)`**, never float. Outstanding = Total − Down Payment, computed by the database.
2. **Issued BEO versions are append-only.** A trigger rejects updates and deletes on an issued version and its jobs, financials and approvals. Changes go into a new version.
3. **BEO numbers** are gap-free per property per year (`DPR-2026-0001`), assigned by the database when the first version is issued. Revisions keep the number and add the version (`… Rev. 2`).
4. **Row-Level Security on every table**, keyed by property membership, role and department. Storage objects for logos and attachments are covered by the same rules.
5. **Every row carries `organization_id` and `property_id`** (where it applies) so RLS stays a simple membership lookup.
6. **Client-generated UUIDs** for rows the UI creates, so a retried save is a no-op.
7. **Attachments are never overwritten.** Replace = new row pointing at the one it replaces; the old file stays in storage.
8. Print content comes from the stored version, not from the current customer or property record, except the header logo and footer, which always use the property's current settings.

## 6. Core entities

Details and RLS in [ERD.md](ERD.md) (next step). Draft list:

`organizations`, `properties`, `members` (user × property × role × department), `departments`, `customers`, `events`, `beos`, `beo_versions`, `beo_version_jobs`, `beo_version_financials`, `beo_approvals`, `beo_acknowledgements`, `beo_attachments`, `beo_number_counters`.

## 7. Main BEO layout

```
                 [ property logo, centred ]
                  BANQUET EVENT ORDER
        BEO No. BEO-2026-0012 Rev. 2   Date of Issue 25/11/2026
 A. EVENT & CUSTOMER            B. EVENT DETAILS
 Prepared By   …                Day / Date      …
 Guest Contact …                Package         …
 Event Company …                Venue           …
 Address       …                Set Up          …
 Phone         …                Time            …
                                Guaranteed Pax  …
 C. DEPARTMENT JOBS
 F&B │ …          ME │ …          IT │ …
 FA  │ …          SEC & HR │ …    HK │ …
 D. FINANCIAL SUMMARY      E. APPROVAL & SIGNATURE
 Total        Rp …          Prepared by   Approved by   Approved by
 Down Payment Rp …          Sales         Dept. Head    General Manager
 Outstanding  Rp …
 ─────────────────────────────────────────────────────────────
     Property name · address · phone · email
```

The exact column split is settled in the wireframe step against the reference BEOs. If department jobs are too long for one page, the builder warns before issue and suggests moving detail to an attachment; it never spills onto page 2.

## 8. Stack

Matches the other H One repos (H One FoodBiz).

| Layer | Choice |
|---|---|
| App | Next.js 16 (App Router, server actions), TypeScript, Tailwind v4 |
| Data / auth / files | Supabase: Postgres, RLS, Auth, Storage (property logos, attachments) |
| Print | Browser print with A4 landscape/portrait print CSS |
| PDF merge | `pdf-lib` in the browser for Main BEO + attachments |
| Tests | Node test runner + PGlite for migrations and RLS (no Docker); unit tests for numbering and money |
| Deploy | Vercel + Supabase, deploy button in README; self-hosted Supabase also works |

## 9. Acceptance criteria (Phase 1 done)

- [ ] Main BEO with all six reference departments filled prints on exactly one A4 landscape page and one A4 portrait page, nothing clipped, logo centred, footer from settings.
- [ ] Department staff querying `beo_version_financials` through the Supabase API with their own session get 0 rows; Finance and GM get the rows.
- [ ] A user at Property A gets 0 rows from every table and 0 storage objects for Property B.
- [ ] Updating or deleting an issued version, its jobs, financials or approvals is refused by the database, even for the org owner.
- [ ] Revise → change F&B jobs → issue: F&B (and only the departments whose jobs changed, plus any ticked) are asked to acknowledge; the BEO shows the pending list until they do.
- [ ] Two BEOs issued at the same moment at the same property get consecutive numbers, no duplicates, no gaps.
- [ ] Replacing an attachment keeps the old file downloadable from history; an attachment limited to Finance is invisible to Kitchen staff, including the storage URL.
- [ ] Export "Main BEO + attachments" produces one PDF: Main BEO first, then the selected PDF/image attachments in order.
- [ ] Fresh clone → deploy → seeded demo login in ≤ 15 minutes following the README.

## 10. Milestones

| # | Deliverable |
|---|---|
| M0 | PRD (this), ERD + SQL migrations with RLS + PGlite tests, Main BEO print wireframe |
| M1 | Auth, organisation/property settings (logo, footer, numbering), departments, members and roles, customers |
| M2 | Events, BEO builder (sections A–E), draft print with watermark, one-page fit check |
| M3 | Issue/revise versioning, BEO numbering, approvals, revision acknowledgements, version history |
| M4 | Attachments (storage, categories, order, visibility, replace history), exports incl. merged PDF, demo seed, README with screenshots, deploy button |

## 11. Decisions (2026-11-26)

| Question | Decision |
|---|---|
| BEO number | `<PREFIX>-YYYY-NNNN`, prefix set per property (e.g. `DPR`), sequence per property per year, assigned when a BEO is first issued, never at draft, so there are no gaps. The number is built in one database function so a configurable pattern can replace it later if a property's existing format differs |
| Who signs | Each property designates one approving department (setting, default Banquet / F&B). The Main BEO has three fixed signature slots: Prepared by (Sales or coordinator), Approved by the head of that department, Approved by General Manager. Other departments take part through revision acknowledgements, not signatures |
| Print labels | English only. Department job text and other free text stay in whatever language the user types |
| Currency | IDR only in Phase 1, but each property stores a currency code (default `IDR`) so multi-currency needs no migration later |

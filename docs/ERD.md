# HOne BEO — Data Model

Source of truth: [`supabase/migrations/20261126000000_init.sql`](../supabase/migrations/20261126000000_init.sql).
Tested by [`supabase/tests/schema.test.mjs`](../supabase/tests/schema.test.mjs) (PGlite, no Docker needed).

## Diagram

```mermaid
erDiagram
  organizations ||--o{ properties : has
  organizations ||--o{ members : has
  properties    ||--o{ members : "scopes (null = owner, all properties)"
  properties    ||--o{ departments : has
  departments   ||--o{ members : "dept_head / dept_staff"
  properties    |o--o| departments : "approving department"

  properties ||--o{ customers : has
  customers  ||--o{ events : books
  events     ||--o{ beos : "one or more BEOs"
  beos       ||--|{ beo_versions : "v1, v2, ..."
  beo_versions ||--o{ beo_version_jobs : "C. department jobs"
  beo_versions ||--o| beo_version_financials : "D. financial summary"
  beo_versions ||--o{ beo_approvals : "E. prepared / dept head / GM"
  beo_versions ||--o{ beo_acknowledgements : "revision read receipts"
  beos       ||--o{ beo_attachments : "uploaded files, pages 2+"
  beo_attachments |o--o| beo_attachments : "replaces"
  properties ||--o{ beo_number_counters : "per year"
```

## Tables

| Group | Table | Notes |
|---|---|---|
| Organisation | `organizations` | Top level. Every row elsewhere carries `organization_id` |
| | `properties` | Hotel, resort or venue. Code = BEO number prefix. Logo path, footer fields (address, phone, email, website, legal line), timezone, currency code (`IDR`), approving department |
| | `departments` | Per property, configurable. A trigger seeds F&B, ME, IT, FA, SEC & HR, HK on every new property and makes F&B the approving department |
| | `members` | user × organisation × property × role (× department for `dept_head` / `dept_staff`). Owner rows have `property_id = null`. A user can hold several rows |
| Sales | `customers` | Per property. Company, guest contact, address, phone, email |
| | `events` | Customer, name, date range, status (tentative, confirmed, cancelled, completed) |
| BEO | `beos` | Belongs to an event. `number` is null until the first issue, then fixed for every revision |
| | `beo_number_counters` | Last sequence per property per year. RLS on, no policies: only `issue_beo` touches it |
| | `beo_versions` | Sections A and B as a snapshot. `draft` or `issued`. At most one draft per BEO. "Superseded" is derived: an issued version with a newer issued version |
| | `beo_version_jobs` | Section C. One instruction block per department; department code and name are copied in so renaming a department never changes an issued BEO |
| | `beo_version_financials` | Section D. Total, down payment, `outstanding` (generated column), free-text breakdown, currency. Own table so RLS can hide it |
| | `beo_approvals` | Section E. Slots `prepared`, `dept_head`, `gm`, one each per version, with signer name and role snapshot |
| | `beo_acknowledgements` | Departments that must confirm they read a revision, and who did when |
| | `beo_attachments` | An uploaded file (pages 2+); the app never generates attachment content. Category, name, file metadata, storage path, order, visibility, version it was added in. Replace = new row with `replaces_id`; remove = `removed_at` |

## Write paths

| RPC | What it does |
|---|---|
| `create_organization(name, property_name, property_code, display_name)` | Organisation + owner membership for the caller + first property (with its default departments) |
| `issue_beo(version_id, notify_department_ids)` | Sales, coordinator, property admin or owner. Freezes the draft, sets issue date in the property's timezone, assigns the BEO number on first issue, records the issuer as "Prepared by". For version 2+, creates an acknowledgement for every department whose job text changed, plus the ones passed in `notify_department_ids` |
| `revise_beo(beo_id)` | New draft copied from the latest issued version (sections A–D) |
| `approve_beo(version_id, slot)` | `dept_head`: head of the property's approving department. `gm`: a GM of the property. Latest issued version only, once per slot |
| `acknowledge_beo(version_id, department_id)` | Head of that department, once |
| `format_beo_number(prefix, year, seq)` | The one place the number format lives: `TKR-2026-0001` |

Direct writes allowed: properties (owner adds, admins edit), departments and members (owner, property admin within their property), customers, events, BEOs, version 1 drafts, draft edits, jobs, attachments metadata (sales, coordinator, property admin, owner), financials (those plus finance).

## Immutability

Policies only stop clients. Triggers stop everyone, including the owner and the service role:

- `beo_versions`: update or delete of an issued row raises. Deleting a BEO, event, property or organisation that has an issued version therefore fails too; cancel the event instead.
- `beo_version_jobs`, `beo_version_financials`: insert, update or delete raises unless the version is a draft.
- `beo_approvals`: update and delete always raise.
- `beo_attachments`: only name, category, order, visibility and removal fields may change; file fields are fixed. No delete policy.

## Access model

| Role | Reads | Writes |
|---|---|---|
| owner | every property of the organisation | everything |
| property_admin | own property, all members there | property settings, departments, members (not owners), BEOs |
| sales, coordinator | own property incl. financials and all attachments | customers, events, BEO drafts, jobs, financials, attachments; issue and revise |
| finance | own property incl. financials and all attachments | financials on drafts |
| gm | own property incl. financials and all attachments | GM approval |
| dept_head | own property, no financials; attachments shared with the property or their department | acknowledgements for their department; dept head approval if theirs is the approving department |
| dept_staff | same reads as dept_head | nothing |

Attachment visibility: `property` = everyone at the property; `departments` = commercial roles + members of the listed departments; `commercial` = owner, property admin, sales, coordinator, finance, GM.

Storage: buckets `property-logos` and `beo-attachments` (both private). Object paths start with the property id. A logo is readable by anyone at the property and written by owner/admin. An attachment file is readable only if its `beo_attachments` row is readable (same policy), uploadable by BEO editors, and never updated or deleted by clients.

Helpers `has_org_role`, `has_property_role`, `in_departments` are `security definer` so policies don't recurse into `members` RLS.

## Decisions taken while modelling

1. **Number at first issue, not at draft.** Drafts get deleted; issued BEOs never do, so the sequence has no gaps. The counter row is incremented inside `issue_beo`'s transaction, so a failed issue rolls it back.
2. **"Prepared by" is the issuer**, recorded automatically. The free-text `prepared_by_name` in section A is what prints next to "Prepared By"; the signature slot shows the approval.
3. **Acknowledgements only for version 2+.** Version 1 is the first time a department sees the BEO; there is nothing to compare.
4. **A changed department = its job text differs** (added, removed or edited) from the previous issued version. Other changes (pax, venue) are caught by the issuer ticking departments.
5. **Financial breakdown is free text** in Phase 1. Line items can be added later without touching the summary columns.
6. **Customers are per property.** Group-wide customer sharing can come with the multi-property dashboard.
7. **Client-generated UUIDs** are accepted on every insert, so a retried save hits the primary key instead of creating a duplicate.

## Known limits

- Concurrent issue numbering is safe by construction (row lock on the counter via `insert … on conflict do update`), but PGlite runs on one connection, so the test checks sequence and no gaps, not true parallelism.
- A draft's `version_no` or `beo_id` could be edited by a BEO editor through the API; the unique constraints stop collisions but not a confusing edit. Lock these columns with a trigger if it matters.
- Attachment `department_ids` are not checked against the property's departments; a wrong id only hides the file from more people.
- File size and type limits are set on the Storage bucket per install, not in SQL.

## Running the tests

```bash
npm install
npm test
```

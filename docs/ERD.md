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
  properties    ||--o{ signature_slots : "up to 6, in print order"
  departments   ||--o{ signature_slots : "who may sign"

  properties ||--o{ customers : has
  customers  ||--o{ events : books
  events     ||--o{ beos : "one or more BEOs"
  beos       ||--|{ beo_versions : "v1, v2, ..."
  beo_versions ||--o{ beo_version_jobs : "C. department jobs"
  beo_versions ||--o| beo_version_financials : "FA row: DP, total, outstanding"
  beo_version_financials ||--o{ beo_version_financial_lines : "FA line items"
  beo_versions ||--o{ beo_signatures : "copy of the slots at issue"
  beo_versions ||--o{ beo_acknowledgements : "revision read receipts"
  beos       ||--o{ beo_attachments : "uploaded files, pages 2+"
  beo_attachments |o--o| beo_attachments : "replaces"
  properties ||--o{ beo_number_counters : "per year"
```

## Tables

| Group | Table | Notes |
|---|---|---|
| Organisation | `organizations` | Top level. Every row elsewhere carries `organization_id` |
| | `properties` | Hotel, resort or venue. Code = BEO number prefix. Logo path, footer fields (address, phone, email, website, legal line), timezone, currency code (`IDR`) |
| | `departments` | Per property, configurable. A trigger seeds F&B, ME, IT, FA, SEC & HR, HK (the Department Jobs rows of the reference BEOs) plus KIT and OPS (they only sign). The name is the printed label |
| | `signature_slots` | Per property, positions 1–6 in print order: printed title, role, department (for department roles). Position 1 must be `sales`. Unique position is deferrable so a reorder fits in one transaction. Seeded: Sales, F&B Manager (F&B head), Head Chef (KIT head), Accounting (FA head), Operational Manager (OPS head), General Manager (gm) |
| | `members` | user × organisation × property × role (× department for `dept_head` / `dept_staff`). Owner rows have `property_id = null`. A user can hold several rows |
| Sales | `customers` | Per property. Company, guest contact, address, phone, email |
| | `events` | Customer, name, date range, status (tentative, confirmed, cancelled, completed) |
| BEO | `beos` | Belongs to an event. `number` is null until the first issue, then fixed for every revision |
| | `beo_number_counters` | Last sequence per property per year. RLS on, no policies: only `issue_beo` touches it |
| | `beo_versions` | Sections A and B as a snapshot. `draft` or `issued`. At most one draft per BEO. "Superseded" is derived: an issued version with a newer issued version |
| | `beo_version_jobs` | Section C. One instruction block per department; department code and name are copied in so renaming a department never changes an issued BEO |
| | `beo_version_financials` | FA row. `total` is overwritten by a trigger with the sum of the lines on every write; `down_payment`; `outstanding` generated (negative = overpaid); payment note; currency. Own table so RLS can hide it |
| | `beo_version_financial_lines` | Description, qty, unit price, `amount` generated (`round(qty × unit_price, 2)`). Any insert, update or delete re-touches the financials row so the total follows. Same RLS as financials |
| | `beo_signatures` | The property's slots copied at issue (position, title, role, department), plus signer, name and time once signed. Write-once: an empty slot may be filled, nothing else changes, no delete |
| | `beo_acknowledgements` | Departments that must confirm they read a revision, and who did when |
| | `beo_attachments` | An uploaded file (pages 2+); the app never generates attachment content. Category, name, file metadata, storage path, order, visibility, version it was added in. Replace = new row with `replaces_id`; remove = `removed_at` |

## Write paths

| RPC | What it does |
|---|---|
| `create_organization(name, property_name, property_code, display_name)` | Organisation + owner membership for the caller + first property (with its default departments) |
| `issue_beo(version_id, notify_department_ids)` | Sales, coordinator, property admin or owner. Freezes the draft, sets issue date in the property's timezone, assigns the BEO number on first issue, copies the property's signature slots onto the version and signs slot 1 with the issuer. For version 2+, creates an acknowledgement for every department whose job text changed, plus the ones passed in `notify_department_ids` |
| `revise_beo(beo_id)` | New draft copied from the latest issued version: content, jobs, financials and line items |
| `approve_beo(version_id, position)` | Signs slot 2–6 of the latest issued version. The caller must hold the slot's role (and department) at the property. Once per slot |
| `acknowledge_beo(version_id, department_id)` | Head of that department, once |
| `format_beo_number(prefix, year, seq)` | The one place the number format lives: `TKR-2026-0001` |

Direct writes allowed: properties (owner adds, admins edit), departments, signature slots and members (owner, property admin within their property), customers, events, BEOs, version 1 drafts, draft edits, jobs, attachments metadata (sales, coordinator, property admin, owner), financials and line items (those plus finance).

## Immutability

Policies only stop clients. Triggers stop everyone, including the owner and the service role:

- `beo_versions`: update or delete of an issued row raises. Deleting a BEO, event, property or organisation that has an issued version therefore fails too; cancel the event instead.
- `beo_version_jobs`, `beo_version_financials`, `beo_version_financial_lines`: insert, update or delete raises unless the version is a draft.
- `beo_signatures`: delete always raises; update raises once a slot is signed or if anything but the signer fields changes.
- `beo_attachments`: only name, category, order, visibility and removal fields may change; file fields are fixed. No delete policy.

## Access model

| Role | Reads | Writes |
|---|---|---|
| owner | every property of the organisation | everything |
| property_admin | own property, all members there | property settings, departments, members (not owners), BEOs |
| sales, coordinator | own property incl. financials and all attachments | customers, events, BEO drafts, jobs, financials, line items, attachments; issue (signs slot 1) and revise |
| finance | own property incl. financials and all attachments | financials and line items on drafts; signs any slot set to `finance` |
| gm | own property incl. financials and all attachments | signs the GM slot |
| dept_head | own property, no financials; attachments shared with the property or their department | acknowledgements for their department; signs slots set to their department |
| dept_staff | same reads as dept_head | nothing |

Attachment visibility: `property` = everyone at the property; `departments` = commercial roles + members of the listed departments; `commercial` = owner, property admin, sales, coordinator, finance, GM.

Storage: buckets `property-logos` (800 KB, PNG/JPG/WebP) and `beo-attachments` (10 MB; PDF, images, Excel, Word, CSV), both private, limits enforced by Storage itself. Object paths start with the property id. A logo is readable by anyone at the property and written by owner/admin. An attachment file is readable only if its `beo_attachments` row is readable (same policy), uploadable by BEO editors, and never updated or deleted by clients.

Helpers `has_org_role`, `has_property_role`, `in_departments` are `security definer` so policies don't recurse into `members` RLS.

## Decisions taken while modelling

1. **Number at first issue, not at draft.** Drafts get deleted; issued BEOs never do, so the sequence has no gaps. The counter row is incremented inside `issue_beo`'s transaction, so a failed issue rolls it back.
2. **"Prepared by" is the issuer**, recorded automatically in slot 1. The free-text `prepared_by_name` is what prints on the "Prepared by" line above the information block.
3. **Signature slots are copied at issue.** An issued BEO keeps the titles and signers it was issued with, even if the property later edits its slots.
4. **Totals live in the database.** A client can send any `total`; the trigger replaces it with the sum of the lines, as in H One FoodBiz where the server recomputes sale totals.
5. **Acknowledgements only for version 2+.** Version 1 is the first time a department sees the BEO; there is nothing to compare.
6. **A changed department = its job text differs** (added, removed or edited) from the previous issued version. Other changes (pax, venue) are caught by the issuer ticking departments.
7. **Customers are per property.** Group-wide customer sharing can come with the multi-property dashboard.
8. **Client-generated UUIDs** are accepted on every insert, so a retried save hits the primary key instead of creating a duplicate.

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

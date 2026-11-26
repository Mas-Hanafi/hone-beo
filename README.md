<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/hone-wordmark-white.svg">
    <img src="docs/brand/hone-wordmark-black.svg" alt="H'ONE" height="48">
  </picture>
</p>

# HOne BEO

Open-source Banquet Event Order and event operations for hotels, resorts and venues. **One Event. Every Department. One Control Center.**

Sales records the customer and the event once. Every department works from that same record, and the Main BEO prints as a single A4 page that looks like the form properties already use. Rundowns, rooming lists and other detail are uploaded as optional attachments.

**Status:** in development. M0 (requirements, data model, print template) and M1 (sign-in, properties, departments, members, customers) are done; the BEO builder comes in M2. See the [milestones](docs/PRD.md#10-milestones).

![Main BEO template](docs/wireframes/main-beo.png)

## What it does today

- **Organisations and properties:** one organisation, many properties. Each property has its own logo, footer details (address, phone, email), BEO number prefix (`TKR-2026-0001`), departments and signature slots.
- **Access:** role + property + department. Owner, property admin, sales, event coordinator, finance, department head, department staff, GM. Every query runs as the signed-in user and Postgres Row-Level Security decides what they see: department roles cannot read the money, even through the API.
- **Departments and signers:** configurable per property. Up to six signature slots, seeded from real paper BEOs (Sales, F&B Manager, Head Chef, Accounting, Operational Manager, General Manager).
- **Customers:** company and PIC, ready for section A of the BEO.
- **Already in the database (UI in M2–M4):** immutable issued BEO versions, gap-free numbering, revision acknowledgements, signatures, FA line items with totals computed by the database, attachments with per-department visibility.

## Stack

Next.js 16 (App Router, server actions), TypeScript, Tailwind v4, Supabase (Postgres, Row-Level Security, Auth, Storage). Same stack as [H One FoodBiz](https://github.com/Mas-Hanafi/hone-foodbiz).

## Getting started

1. Create a Supabase project and run the files in `supabase/migrations/` in order (SQL editor, or `supabase db push`).
2. Run the app:

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and publishable (anon) key
npm run dev
```

3. Sign up at `/signup`: the first account creates an organisation and its first property and becomes the owner. For a quick trial, turn off **Authentication → Email → Confirm email** in Supabase. Set `SUPABASE_SERVICE_ROLE_KEY` (server only) to let owners and property admins create member accounts from **Anggota**.

Anyone who can reach `/signup` can create their own isolated organisation. For a single-organisation install, disable sign-ups in Supabase after creating the owner.

## Tests

```bash
npm test            # migrations + RLS + versioning rules against in-process Postgres (PGlite), no Docker needed
npm run typecheck
```

## Docs

- [Product requirements](docs/PRD.md)
- [Data model and access rules](docs/ERD.md)
- [Main BEO print template](docs/wireframes/main-beo.html)

## License

Code: [MIT](LICENSE). The H'ONE name and logo are the project's brand identity and are not covered by the MIT license; forks should use their own name and logo.

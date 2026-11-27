<p>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/hone-wordmark-white.svg">
    <img src="docs/brand/hone-wordmark-black.svg" alt="H'ONE" height="48">
  </picture>
</p>

# HOne BEO

Open-source Banquet Event Order (BEO) and event operations for hotels, resorts and venues. **One Event. Every Department. One Control Center.**

Sales records the customer and the event once. Every department works from that same record. The Main BEO prints as a single A4 page that looks like the form properties already use, and rundowns, rooming lists and other detail follow it as uploaded attachments.

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FMas-Hanafi%2Fhone-beo&env=NEXT_PUBLIC_SUPABASE_URL,NEXT_PUBLIC_SUPABASE_ANON_KEY&envDescription=Supabase%20project%20URL%20and%20publishable%20(anon)%20key&envLink=https%3A%2F%2Fgithub.com%2FMas-Hanafi%2Fhone-beo%23getting-started&project-name=hone-beo)

![BEO with signatures and revision acknowledgements](docs/screenshots/revisions.png)

| Main BEO, one A4 page | BEO on a phone |
|---|---|
| ![Main BEO print](docs/screenshots/main-beo-print.png) | ![BEO on a phone](docs/screenshots/beo-phone.png) |

| Property setup | Events |
|---|---|
| ![Dashboard](docs/screenshots/dashboard.png) | ![Events](docs/screenshots/events.png) |

Screenshots use the demo data from `supabase/seed.sql`. All names, numbers and amounts are fictional.

## What it does

- **Events and BEOs:** customers, events with a date range and status, and one or more BEOs per event. A new BEO starts pre-filled from the event and its customer.
- **Main BEO:** event and customer details, one Department Jobs row per department, the FA row with line items (amounts and totals computed by the database), and up to six signature slots. Prints on one A4 portrait page with the property's logo in the header, its address and contact in the footer, and warns on screen when the content would not fit.
- **Versions:** issuing locks a version and gives the BEO its number (`LBR-2026-0001`, gap-free per property per year). Changes go into a revision; every department whose instructions changed, plus any the issuer ticks, must acknowledge it. Older versions stay printable, marked SUPERSEDED.
- **Signatures:** each slot is signed in the app by a member who holds that slot's role and department; the print still leaves room for a wet signature. The home page lists the signatures and revision acknowledgements waiting for the signed-in user.
- **Attachments:** PDFs, images, Excel, Word and CSV uploaded straight to private storage. Ordered, categorised, visible to the whole property, to chosen departments, or to Sales/Finance/GM only. Replacing a file keeps the old one; nothing is deleted. Print the BEO alone, the BEO with its PDF and image attachments as one document, or download files one by one.
- **Access:** role + property + department. Owner, property admin, sales, event coordinator, finance, department head, department staff, GM. Every query runs as the signed-in user and Postgres Row-Level Security decides what they see: department roles cannot read the money, even through the API. Issued versions are protected by database triggers, not only by the UI.

## Stack

Next.js 16 (App Router, server actions), TypeScript, Tailwind v4, Supabase (Postgres, Row-Level Security, Auth, Storage). `pdfjs-dist` renders PDF attachments for the combined print. Same stack as [H One FoodBiz](https://github.com/Mas-Hanafi/hone-foodbiz).

## Getting started

1. Create a Supabase project and run the files in `supabase/migrations/` in order (SQL editor, or `supabase db push`).
2. Optional demo data: run `supabase/seed.sql`. It creates an organisation with two properties, a login for each main role and three BEOs (issued, signed, revised twice). Password for all demo logins: `demo-beo-2026`.

   | Login | Role |
   |---|---|
   | `demo@hone-beo.test` | owner |
   | `demo-sales@hone-beo.test` | sales |
   | `demo-fnb@hone-beo.test` | F&B department head |
   | `demo-gm@hone-beo.test` | general manager |

   These credentials are public. Change the passwords or delete the users on a deployment others can reach.
3. Run the app:

```bash
npm install
cp .env.example .env.local   # fill in your Supabase URL and publishable (anon) key
npm run dev
```

Or click **Deploy with Vercel** above and paste the same two values.

Without the demo, sign up at `/signup`: the first account creates an organisation and its first property and becomes the owner. For a quick trial, turn off **Authentication → Email → Confirm email** in Supabase. Set `SUPABASE_SERVICE_ROLE_KEY` (server only) to let owners and property admins create member accounts from **Anggota**.

Anyone who can reach `/signup` can create their own isolated organisation. For a single-organisation install, disable sign-ups in Supabase after creating the owner.

## Tests

```bash
npm test            # migrations + RLS + versioning, money and signature rules against in-process Postgres (PGlite), no Docker needed
npm run typecheck
```

## Docs

- [Product requirements](docs/PRD.md)
- [Data model and access rules](docs/ERD.md)
- [Main BEO print template](docs/wireframes/main-beo.html)

## License

Code: [MIT](LICENSE). The H'ONE name and logo are the project's brand identity and are not covered by the MIT license; forks should use their own name and logo.

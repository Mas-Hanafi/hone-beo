// Runs the migrations against PGlite (in-process Postgres) with a minimal Supabase auth + storage stub,
// then checks roles, BEO versioning, numbering, approvals, acknowledgements, attachments and RLS.
// Run: node --test supabase/tests/schema.test.mjs   (needs @electric-sql/pglite)
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PGlite } from '@electric-sql/pglite'

const migrationsDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'migrations')

// What a Supabase project provides before our migrations run.
const SUPABASE_STUB = `
  create role anon nologin;
  create role authenticated nologin;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as
    $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text not null, public boolean default false);
  create table storage.objects (id uuid primary key default gen_random_uuid(),
    bucket_id text references storage.buckets, name text not null, owner uuid, unique (bucket_id, name));
  alter table storage.objects enable row level security;
  grant usage on schema auth, storage, public to anon, authenticated;
  grant execute on all functions in schema auth to anon, authenticated;
  grant all on storage.objects to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
`

const U = {
  ownerA:   '00000000-0000-0000-0000-00000000000a',
  admin:    '00000000-0000-0000-0000-00000000000b',
  sales:    '00000000-0000-0000-0000-00000000000c',
  finance:  '00000000-0000-0000-0000-00000000000d',
  fnbHead:  '00000000-0000-0000-0000-00000000000e',
  fnbStaff: '00000000-0000-0000-0000-00000000000f',
  itHead:   '00000000-0000-0000-0000-000000000010',
  gm:       '00000000-0000-0000-0000-000000000011',
  sales2:   '00000000-0000-0000-0000-000000000012', // property 2 only
  ownerB:   '00000000-0000-0000-0000-000000000013', // another organisation
}
const id = (n) => `10000000-0000-0000-0000-${String(n).padStart(12, '0')}`

const db = new PGlite()

// Run SQL as a signed-in Supabase user (role authenticated + JWT sub), inside its own transaction.
const as = (uid, sql, params = []) =>
  db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claim.sub', $1, true),
      set_config('request.jwt.claims', json_build_object('sub', $1::text, 'email', $1::text || '@test')::text, true)`, [uid])
    await tx.exec('set local role authenticated')
    return (await tx.query(sql, params)).rows
  })
const count = async (uid, table) => (await as(uid, `select count(*)::int n from ${table}`))[0].n

const S = {}

// A draft BEO (version 1) with jobs for F&B and IT and a financial summary.
async function draftBeo(n) {
  const beo = id(100 + n), ver = id(200 + n)
  await as(U.sales, `insert into public.beos (id, organization_id, property_id, event_id) values ($1,$2,$3,$4)`,
    [beo, S.org, S.p1, S.event])
  await as(U.sales, `insert into public.beo_versions (id, organization_id, property_id, beo_id, version_no,
    prepared_by_name, guest_contact, event_company, event_start, event_end, package, venue, setup, time_text, guaranteed_pax)
    values ($1,$2,$3,$4,1,'Sales Satu','Ayu Lestari','PT Contoh Abadi','2026-12-10','2026-12-10','Meeting Package',
    'Ruang Anggrek','Round Table','13.00 - 17.00',40)`, [ver, S.org, S.p1, beo])
  await as(U.sales, `insert into public.beo_version_jobs (organization_id, property_id, version_id, department_id, instructions)
    values ($1,$2,$3,$4,'Coffee break 15.00 untuk 40 pax'), ($1,$2,$3,$5,'Proyektor + 2 mic wireless')`,
    [S.org, S.p1, ver, S.fnb, S.it])
  await as(U.sales, `insert into public.beo_version_financials (organization_id, property_id, version_id, total, down_payment)
    values ($1,$2,$3,12000000,5000000)`, [S.org, S.p1, ver])
  return { beo, ver }
}

test('migrations apply on a Supabase-like database', async () => {
  await db.exec(SUPABASE_STUB)
  for (const f of readdirSync(migrationsDir).sort()) {
    await db.exec(readFileSync(join(migrationsDir, f), 'utf8'))
  }
  await db.query(`insert into auth.users (id) select unnest($1::uuid[])`, [Object.values(U)])
})

test('owner bootstraps an organisation; each property gets default departments', async () => {
  ;[{ o: S.org }] = await as(U.ownerA, `select public.create_organization('Grup Wisata Nusantara','Taman Karang Resort','tkr','Owner A') as o`)
  ;[{ id: S.p1 }] = await as(U.ownerA, `select id from public.properties where code = 'TKR'`)
  ;[{ id: S.p2 }] = await as(U.ownerA,
    `insert into public.properties (organization_id, code, name) values ($1,'BLS','Bukit Lestari Hotel') returning id`, [S.org])
  const deps = await as(U.ownerA, `select code from public.departments where property_id = $1 order by sort`, [S.p1])
  assert.deepEqual(deps.map((d) => d.code), ['F&B', 'ME', 'IT', 'FA', 'SEC & HR', 'HK'])
  ;[{ id: S.fnb }] = await as(U.ownerA, `select id from public.departments where property_id = $1 and code = 'F&B'`, [S.p1])
  ;[{ id: S.it }] = await as(U.ownerA, `select id from public.departments where property_id = $1 and code = 'IT'`, [S.p1])
  ;[{ id: S.hk }] = await as(U.ownerA, `select id from public.departments where property_id = $1 and code = 'HK'`, [S.p1])
  const [p] = await as(U.ownerA, `select approving_department_id, currency_code, paper_orientation from public.properties where id = $1`, [S.p1])
  assert.deepEqual(p, { approving_department_id: S.fnb, currency_code: 'IDR', paper_orientation: 'landscape' })

  await as(U.ownerA, `insert into public.members (organization_id, property_id, user_id, role, display_name) values
    ($1,$2,$3,'property_admin','Admin TKR'), ($1,$2,$4,'sales','Sales Satu'), ($1,$2,$5,'finance','Finance Satu'),
    ($1,$2,$6,'gm','GM TKR'), ($1,$7,$8,'sales','Sales BLS')`,
    [S.org, S.p1, U.admin, U.sales, U.finance, U.gm, S.p2, U.sales2])
  // The property admin adds department members.
  await as(U.admin, `insert into public.members (organization_id, property_id, department_id, user_id, role, display_name) values
    ($1,$2,$3,$4,'dept_head','Kepala F&B'), ($1,$2,$3,$5,'dept_staff','Staf F&B'), ($1,$2,$6,$7,'dept_head','Kepala IT')`,
    [S.org, S.p1, S.fnb, U.fnbHead, U.fnbStaff, S.it, U.itHead])
  await as(U.ownerB, `select public.create_organization('Org Lain','Villa Lain','VLN','Owner B')`)
})

test('property admins cannot create owners or reach another property', async () => {
  await assert.rejects(as(U.admin, `insert into public.members (organization_id, user_id, role, display_name)
    values ($1,$2,'owner','X')`, [S.org, U.admin]))
  await assert.rejects(as(U.admin, `insert into public.members (organization_id, property_id, user_id, role, display_name)
    values ($1,$2,$3,'property_admin','X')`, [S.org, S.p2, U.admin]))
  await assert.rejects(as(U.admin, `insert into public.members (organization_id, property_id, user_id, role, display_name)
    values ($1,$2,$3,'dept_staff','X')`, [S.org, S.p1, U.sales2]), /check/) // department role without department
  assert.equal(await count(U.fnbStaff, 'public.members'), 1) // only own row
  assert.equal(await count(U.admin, 'public.members'), 7) // everyone at TKR, not BLS or the owner row
})

test('sales builds a draft BEO; department roles read it but not the money', async () => {
  ;[{ id: S.customer }] = await as(U.sales, `insert into public.customers (organization_id, property_id, company, contact_name, phone)
    values ($1,$2,'PT Contoh Abadi','Ayu Lestari','0800-0000-0001') returning id`, [S.org, S.p1])
  ;[{ id: S.event }] = await as(U.sales, `insert into public.events (organization_id, property_id, customer_id, name, start_date, end_date, status)
    values ($1,$2,$3,'Rapat Tahunan','2026-12-10','2026-12-10','confirmed') returning id`, [S.org, S.p1, S.customer])
  S.a = await draftBeo(1)
  const [f] = await as(U.finance, `select total, down_payment, outstanding from public.beo_version_financials`)
  assert.deepEqual(f, { total: '12000000.00', down_payment: '5000000.00', outstanding: '7000000.00' })
  const jobs = await as(U.fnbStaff, `select department_code, instructions from public.beo_version_jobs order by sort`)
  assert.deepEqual(jobs.map((j) => j.department_code), ['F&B', 'IT'])
  assert.equal(await count(U.fnbStaff, 'public.beo_version_financials'), 0)
  assert.equal(await count(U.itHead, 'public.beo_version_financials'), 0)
  assert.equal(await count(U.gm, 'public.beo_version_financials'), 1)
  await assert.rejects(as(U.sales, `update public.beo_version_financials set down_payment = 20000000`), /check/)
  await assert.rejects(as(U.fnbStaff, `insert into public.beo_version_jobs (organization_id, property_id, version_id, department_id, instructions)
    values ($1,$2,$3,$4,'x')`, [S.org, S.p1, S.a.ver, S.hk]), /row-level security/)
  assert.equal((await as(U.fnbHead, `update public.beo_versions set guaranteed_pax = 1 returning id`)).length, 0)
})

test('only issue_beo issues; first issue assigns a gap-free number', async () => {
  await assert.rejects(as(U.sales, `update public.beo_versions set status = 'issued', issued_at = now(),
    issue_date = current_date, issued_by = $1`, [U.sales]), /row-level security/)
  await assert.rejects(as(U.fnbHead, `select public.issue_beo($1)`, [S.a.ver]), /only sales/)
  const [{ n }] = await as(U.sales, `select public.issue_beo($1) as n`, [S.a.ver])
  assert.match(n, /^TKR-\d{4}-0001$/)
  S.year = n.split('-')[1]
  const [a] = await as(U.fnbStaff, `select slot, signer_name, signer_role from public.beo_approvals`)
  assert.deepEqual(a, { slot: 'prepared', signer_name: 'Sales Satu', signer_role: 'sales' })
  assert.equal(await count(U.sales, 'public.beo_acknowledgements'), 0) // version 1 asks nobody
  const b = await draftBeo(2), c = await draftBeo(3)
  assert.equal((await as(U.sales, `select public.issue_beo($1) as n`, [c.ver]))[0].n, `TKR-${S.year}-0002`)
  assert.equal((await as(U.sales, `select public.issue_beo($1) as n`, [b.ver]))[0].n, `TKR-${S.year}-0003`)
  assert.equal(await count(U.sales, 'public.beo_number_counters'), 0) // counters are not readable
  await assert.rejects(as(U.sales2, `select public.issue_beo($1)`, [S.a.ver]), /no access/)
})

test('issued versions are immutable, even for the owner', async () => {
  const o = (sql) => as(U.ownerA, sql, [S.a.ver])
  assert.equal((await o(`update public.beo_versions set guaranteed_pax = 1 where id = $1 returning id`)).length, 0) // RLS: drafts only
  await assert.rejects(db.query(`update public.beo_versions set guaranteed_pax = 1 where id = $1`, [S.a.ver]), /is issued/) // superuser: trigger
  await assert.rejects(o(`update public.beo_version_jobs set instructions = 'x' where version_id = $1`), /issued/)
  await assert.rejects(o(`delete from public.beo_version_jobs where version_id = $1`), /issued/)
  await assert.rejects(o(`update public.beo_version_financials set total = 1 where version_id = $1`), /issued/)
  await assert.rejects(db.query(`delete from public.beo_approvals where version_id = $1`, [S.a.ver]), /cannot be changed/)
  await assert.rejects(o(`delete from public.beos where id = (select beo_id from public.beo_versions where id = $1)`), /is issued/)
})

test('revise copies the version; changed departments must acknowledge', async () => {
  await assert.rejects(as(U.fnbHead, `select public.revise_beo($1)`, [S.a.beo]), /no access/)
  ;[{ v: S.a.v2 }] = await as(U.sales, `select public.revise_beo($1) as v`, [S.a.beo])
  await assert.rejects(as(U.sales, `select public.revise_beo($1)`, [S.a.beo]), /draft already exists/)
  const [v2] = await as(U.sales, `select version_no, status, guaranteed_pax from public.beo_versions where id = $1`, [S.a.v2])
  assert.deepEqual(v2, { version_no: 2, status: 'draft', guaranteed_pax: 40 })
  assert.equal((await as(U.finance, `select total from public.beo_version_financials where version_id = $1`, [S.a.v2]))[0].total, '12000000.00')
  await as(U.sales, `update public.beo_versions set guaranteed_pax = 55, change_note = 'Pax naik' where id = $1`, [S.a.v2])
  await as(U.sales, `update public.beo_version_jobs set instructions = 'Coffee break 15.00 untuk 55 pax'
    where version_id = $1 and department_id = $2`, [S.a.v2, S.fnb])
  const [{ n }] = await as(U.sales, `select public.issue_beo($1, $2) as n`, [S.a.v2, [S.hk]])
  assert.equal(n, `TKR-${S.year}-0001`) // revision keeps the number
  const acks = await as(U.fnbStaff, `select d.code from public.beo_acknowledgements a
    join public.departments d on d.id = a.department_id where a.version_id = $1 order by d.sort`, [S.a.v2])
  assert.deepEqual(acks.map((a) => a.code), ['F&B', 'HK']) // IT unchanged, HK ticked by the issuer
  await assert.rejects(as(U.fnbStaff, `select public.acknowledge_beo($1,$2)`, [S.a.v2, S.fnb]), /department head/)
  await assert.rejects(as(U.itHead, `select public.acknowledge_beo($1,$2)`, [S.a.v2, S.fnb]), /department head/)
  await as(U.fnbHead, `select public.acknowledge_beo($1,$2)`, [S.a.v2, S.fnb])
  await assert.rejects(as(U.fnbHead, `select public.acknowledge_beo($1,$2)`, [S.a.v2, S.fnb]), /nothing to acknowledge/)
  const pending = await as(U.sales, `select count(*)::int n from public.beo_acknowledgements
    where version_id = $1 and acknowledged_at is null`, [S.a.v2])
  assert.equal(pending[0].n, 1)
})

test('approvals: designated department head and GM, latest version only, once each', async () => {
  await assert.rejects(as(U.gm, `select public.approve_beo($1,'gm')`, [S.a.ver]), /superseded/)
  await assert.rejects(as(U.itHead, `select public.approve_beo($1,'dept_head')`, [S.a.v2]), /not allowed/)
  await assert.rejects(as(U.fnbHead, `select public.approve_beo($1,'gm')`, [S.a.v2]), /not allowed/)
  await assert.rejects(as(U.sales, `select public.approve_beo($1,'prepared')`, [S.a.v2]), /recorded when/)
  await as(U.fnbHead, `select public.approve_beo($1,'dept_head')`, [S.a.v2])
  await as(U.gm, `select public.approve_beo($1,'gm')`, [S.a.v2])
  await assert.rejects(as(U.gm, `select public.approve_beo($1,'gm')`, [S.a.v2]), /unique|duplicate/)
  const slots = await as(U.fnbStaff, `select slot, signer_name from public.beo_approvals where version_id = $1 order by slot`, [S.a.v2])
  assert.deepEqual(slots, [
    { slot: 'prepared', signer_name: 'Sales Satu' },
    { slot: 'dept_head', signer_name: 'Kepala F&B' },
    { slot: 'gm', signer_name: 'GM TKR' },
  ])
  await assert.rejects(as(U.sales, `insert into public.beo_approvals (organization_id, property_id, version_id, slot, user_id, signer_name, signer_role)
    values ($1,$2,$3,'gm',$4,'Palsu','gm')`, [S.org, S.p1, S.a.v2, U.sales]), /row-level security/)
})

test('attachments: visibility per role and department, files never overwritten', async () => {
  const path = (n, f) => `${S.p1}/${id(300 + n)}/${f}`
  const add = (n, name, vis, deps = []) => as(U.sales, `insert into public.beo_attachments (id, organization_id, property_id,
    beo_id, version_id, category, name, file_name, mime_type, size_bytes, storage_path, sort, visibility, department_ids)
    values ($1,$2,$3,$4,$5,'rundown',$6,$6,'application/pdf',1000,$7,$8,$9,$10)`,
    [id(300 + n), S.org, S.p1, S.a.beo, S.a.v2, name, path(n, name), n, vis, deps])
  await add(1, 'rundown.pdf', 'property')
  await add(2, 'invoice.pdf', 'commercial')
  await add(3, 'av-request.pdf', 'departments', [S.it])
  // Files land in storage via the Storage API; simulate the three uploads.
  for (const [n, f] of [[1, 'rundown.pdf'], [2, 'invoice.pdf'], [3, 'av-request.pdf']]) {
    await db.query(`insert into storage.objects (bucket_id, name) values ('beo-attachments', $1)`, [path(n, f)])
  }
  const names = async (uid) => (await as(uid, `select name from public.beo_attachments order by sort`)).map((r) => r.name)
  const files = async (uid) => (await as(uid, `select count(*)::int n from storage.objects`))[0].n
  assert.deepEqual(await names(U.fnbStaff), ['rundown.pdf'])
  assert.deepEqual(await names(U.itHead), ['rundown.pdf', 'av-request.pdf'])
  assert.deepEqual(await names(U.finance), ['rundown.pdf', 'invoice.pdf', 'av-request.pdf'])
  assert.equal(await files(U.fnbStaff), 1)
  assert.equal(await files(U.itHead), 2)

  await assert.rejects(as(U.sales, `update public.beo_attachments set storage_path = $1 where id = $2`,
    [path(9, 'x.pdf'), id(301)]), /cannot be changed/)
  await as(U.sales, `update public.beo_attachments set name = 'Rundown Hari 1', sort = 5 where id = $1`, [id(301)])
  await assert.rejects(as(U.sales, `insert into public.beo_attachments (organization_id, property_id, beo_id, version_id,
    name, file_name, mime_type, size_bytes, storage_path, replaces_id)
    values ($1,$2,$3,$4,'v2','v2.pdf','application/pdf',1,$5,$6), ($1,$2,$3,$4,'v3','v3.pdf','application/pdf',1,$7,$6)`,
    [S.org, S.p1, S.a.beo, S.a.v2, path(4, 'v2.pdf'), id(301), path(5, 'v3.pdf')]), /unique|duplicate/) // one replacement per file
  await as(U.sales, `insert into public.beo_attachments (organization_id, property_id, beo_id, version_id,
    name, file_name, mime_type, size_bytes, storage_path, replaces_id)
    values ($1,$2,$3,$4,'Rundown Hari 1','v2.pdf','application/pdf',1,$5,$6)`,
    [S.org, S.p1, S.a.beo, S.a.v2, path(4, 'v2.pdf'), id(301)])
  assert.equal((await as(U.fnbStaff, `select count(*)::int n from public.beo_attachments where name = 'Rundown Hari 1'`))[0].n, 2)
  assert.equal((await as(U.sales, `delete from public.beo_attachments returning id`)).length, 0)
  await assert.rejects(as(U.fnbStaff, `insert into storage.objects (bucket_id, name) values ('beo-attachments', $1)`,
    [path(6, 'x.pdf')]), /row-level security/)
  await as(U.sales, `insert into storage.objects (bucket_id, name) values ('beo-attachments', $1)`, [path(6, 'y.pdf')])
  assert.equal((await as(U.ownerA, `update storage.objects set name = 'x' returning id`)).length, 0)
})

test('RLS isolates properties and organisations', async () => {
  const tables = ['public.customers', 'public.events', 'public.beos', 'public.beo_versions', 'public.beo_version_jobs',
    'public.beo_version_financials', 'public.beo_approvals', 'public.beo_acknowledgements', 'public.beo_attachments',
    'storage.objects']
  for (const t of tables) {
    assert.equal(await count(U.sales2, t), 0, `${t} visible to property 2`)
    assert.equal(await count(U.ownerB, t), 0, `${t} visible to another organisation`)
  }
  assert.deepEqual((await as(U.sales2, `select code from public.properties`)).map((r) => r.code), ['BLS'])
  assert.equal(await count(U.ownerB, 'public.departments'), 6) // only their own property's
  assert.equal((await as(U.ownerB, `select count(*)::int n from public.organizations`))[0].n, 1)
  await assert.rejects(as(U.sales2, `insert into public.customers (organization_id, property_id, contact_name)
    values ($1,$2,'x')`, [S.org, S.p1]), /row-level security/)
})

test('signed-out callers cannot run any RPC or read anything', async () => {
  const anon = (sql, p = []) => db.transaction(async (tx) => { await tx.exec('set local role anon'); return tx.query(sql, p) })
  await assert.rejects(anon(`select public.create_organization('x','y','ZZ','z')`), /permission/)
  await assert.rejects(anon(`select public.issue_beo($1)`, [S.a.v2]), /permission/)
  await assert.rejects(anon(`select public.approve_beo($1,'gm')`, [S.a.v2]), /permission/)
  assert.equal((await anon(`select * from public.beos`)).rows.length, 0)
  assert.equal((await anon(`select * from storage.objects`)).rows.length, 0)
})

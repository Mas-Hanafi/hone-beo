-- HOne BEO: initial schema (Phase 1)
-- Access = role + property scope + department, enforced by RLS on every table and on storage.
-- Issued BEO versions, their jobs, financials and signatures are immutable (triggers, not just policies).
-- Money is numeric(14,2).

-- ───────────────────────── types ─────────────────────────
create type public.member_role as enum (
  'owner',          -- whole organisation (property_id null)
  'property_admin', -- settings, departments, members of one property
  'sales', 'coordinator', -- build and issue BEOs
  'finance',        -- reads everything, edits financials on drafts
  'dept_head', 'dept_staff', -- one department (department_id set)
  'gm'              -- reads everything, signs the GM slot
);
create type public.event_status       as enum ('tentative', 'confirmed', 'cancelled', 'completed');
create type public.version_status     as enum ('draft', 'issued');
create type public.attachment_category as enum (
  'rundown', 'rooming_list', 'guest_list', 'menu_detail', 'venue_layout', 'technical_request',
  'transportation', 'special_request', 'vendor_document', 'supporting_document', 'other');
create type public.attachment_visibility as enum (
  'property',    -- everyone at the property
  'departments', -- commercial roles + the listed departments
  'commercial'   -- owner, property admin, sales, coordinator, finance, gm
);

-- ───────────────────────── organisation ─────────────────────────
create table public.organizations (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

create table public.properties (
  id                      uuid primary key default gen_random_uuid(),
  organization_id         uuid not null references public.organizations on delete cascade,
  code                    text not null check (code ~ '^[A-Z0-9]{2,8}$'), -- BEO number prefix
  name                    text not null check (length(trim(name)) > 0),
  logo_path               text,  -- storage: property-logos/<property_id>/...
  address                 text,
  phone                   text,
  email                   text,
  website                 text,
  legal_line              text,
  timezone                text not null default 'Asia/Jakarta',
  currency_code           text not null default 'IDR' check (currency_code ~ '^[A-Z]{3}$'),
  created_at              timestamptz not null default now(),
  unique (organization_id, code),
  unique (id, organization_id)
);

create table public.departments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  code            text not null check (length(trim(code)) between 1 and 12),
  name            text not null check (length(trim(name)) > 0),
  sort            integer not null default 0,
  active          boolean not null default true,
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  unique (property_id, code),
  unique (id, property_id)
);

-- Who signs the Main BEO, in print order. At most 6 so the page stays one page. Position 1 is always
-- Sales ("Prepared by") and is signed by whoever issues the BEO; any other slot is signed by a member
-- holding the slot's role (and department, if set). Issued versions keep a copy in beo_signatures.
create table public.signature_slots (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  position        integer not null check (position between 1 and 6),
  label           text not null check (length(trim(label)) > 0), -- printed title, e.g. "F&B Manager"
  role            public.member_role not null check (role <> 'owner'),
  department_id   uuid,
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (department_id, property_id) references public.departments (id, property_id) on delete cascade,
  check ((role in ('dept_head', 'dept_staff')) = (department_id is not null)),
  check (position <> 1 or role = 'sales'),
  unique (property_id, position) deferrable initially immediate -- reorder in one transaction
);

-- Owner: property_id null. Department roles: department_id set. A user may hold several roles.
create table public.members (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations on delete cascade,
  property_id     uuid,
  department_id   uuid,
  user_id         uuid not null references auth.users on delete cascade,
  role            public.member_role not null,
  display_name    text not null check (length(trim(display_name)) > 0),
  email           text, -- copy for member lists; auth.users is not readable by clients
  active          boolean not null default true,
  created_at      timestamptz not null default now(),
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (department_id, property_id) references public.departments (id, property_id) on delete cascade,
  check ((role = 'owner') = (property_id is null)),
  check ((role in ('dept_head', 'dept_staff')) = (department_id is not null)),
  unique nulls not distinct (user_id, organization_id, property_id, role, department_id)
);
create index on public.members (user_id);

-- ───────────────────────── customers & events ─────────────────────────
create table public.customers (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  company         text,
  contact_name    text not null check (length(trim(contact_name)) > 0),
  address         text,
  phone           text,
  email           text,
  notes           text,
  created_at      timestamptz not null default now(),
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  unique (id, property_id)
);

create table public.events (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  customer_id     uuid not null,
  name            text not null check (length(trim(name)) > 0),
  start_date      date not null,
  end_date        date not null,
  status          public.event_status not null default 'tentative',
  created_by      uuid not null default auth.uid() references auth.users,
  created_at      timestamptz not null default now(),
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (customer_id, property_id) references public.customers (id, property_id),
  check (end_date >= start_date),
  unique (id, property_id)
);

-- ───────────────────────── BEO ─────────────────────────
-- number is null until the first version is issued (gap-free, see issue_beo).
create table public.beos (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  event_id        uuid not null,
  title           text,  -- e.g. "Gala dinner" when an event has several BEOs
  number          text,
  created_by      uuid not null default auth.uid() references auth.users,
  created_at      timestamptz not null default now(),
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (event_id, property_id) references public.events (id, property_id) on delete cascade,
  unique (property_id, number),
  unique (id, property_id)
);

create table public.beo_number_counters (
  property_id uuid not null references public.properties on delete cascade,
  year        integer not null,
  last_seq    integer not null,
  primary key (property_id, year)
);

-- Sections A and B of the Main BEO. Content is a snapshot: print reads the version, not the customer.
create table public.beo_versions (
  id               uuid primary key default gen_random_uuid(),
  organization_id  uuid not null,
  property_id      uuid not null,
  beo_id           uuid not null,
  version_no       integer not null check (version_no > 0),
  status           public.version_status not null default 'draft',
  -- A. Event & customer
  prepared_by_name text,
  guest_contact    text,
  event_company    text,
  address          text,
  phone            text,
  -- B. Event details
  event_start      date,
  event_end        date,
  package          text,
  venue            text,
  setup            text,
  time_text        text,  -- free text: "13.00 – 17.00", or per day for multi-day events
  guaranteed_pax   integer check (guaranteed_pax > 0),
  change_note      text,  -- what changed, for version 2+
  created_by       uuid not null default auth.uid() references auth.users,
  created_at       timestamptz not null default now(),
  issued_by        uuid references auth.users,
  issued_at        timestamptz,
  issue_date       date,
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (beo_id, property_id) references public.beos (id, property_id) on delete cascade,
  check (event_end >= event_start),
  check ((status = 'issued') = (issued_at is not null and issue_date is not null and issued_by is not null)),
  unique (beo_id, version_no),
  unique (id, property_id),
  unique (id, beo_id)
);
create unique index beo_versions_one_draft on public.beo_versions (beo_id) where status = 'draft';

-- C. Department jobs. Department code/name are copied in so renaming a department never changes an issued BEO.
create table public.beo_version_jobs (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  version_id      uuid not null,
  department_id   uuid not null,
  department_code text not null default '',
  department_name text not null default '',
  sort            integer not null default 0,
  instructions    text not null check (length(trim(instructions)) > 0),
  foreign key (version_id, property_id) references public.beo_versions (id, property_id) on delete cascade,
  foreign key (department_id, property_id) references public.departments (id, property_id),
  unique (version_id, department_id)
);

-- FA row of the Main BEO. Own tables so RLS can hide the money from department roles.
-- total is always recomputed by the database from the lines; a total sent by a client is ignored.
create table public.beo_version_financials (
  version_id      uuid primary key,
  organization_id uuid not null,
  property_id     uuid not null,
  currency_code   text not null default 'IDR' check (currency_code ~ '^[A-Z]{3}$'),
  total           numeric(14,2) not null default 0,
  down_payment    numeric(14,2) not null default 0 check (down_payment >= 0),
  outstanding     numeric(14,2) generated always as (total - down_payment) stored, -- negative = overpaid
  payment_note    text,
  foreign key (version_id, property_id) references public.beo_versions (id, property_id) on delete cascade
);

create table public.beo_version_financial_lines (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  version_id      uuid not null references public.beo_version_financials on delete cascade,
  sort            integer not null default 0,
  description     text not null check (length(trim(description)) > 0),
  qty             numeric(10,2) not null check (qty > 0),
  unit_price      numeric(14,2) not null check (unit_price >= 0),
  amount          numeric(14,2) generated always as (round(qty * unit_price, 2)) stored,
  foreign key (version_id, property_id) references public.beo_versions (id, property_id) on delete cascade
);
create index on public.beo_version_financial_lines (version_id);

-- Signature row of an issued version: the property's slots copied at issue time, so changing the
-- slots later never alters an issued BEO. Filled by issue_beo (position 1) and approve_beo (the rest).
create table public.beo_signatures (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  version_id      uuid not null,
  position        integer not null,
  label           text not null,
  role            public.member_role not null,
  department_id   uuid,
  user_id         uuid references auth.users,
  signer_name     text,
  signed_at       timestamptz,
  foreign key (version_id, property_id) references public.beo_versions (id, property_id) on delete cascade,
  check ((user_id is null) = (signed_at is null) and (user_id is null) = (signer_name is null)),
  unique (version_id, position)
);

-- Departments that must confirm they read a revision. Created by issue_beo, completed by acknowledge_beo.
create table public.beo_acknowledgements (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  version_id      uuid not null,
  department_id   uuid not null,
  acknowledged_by uuid references auth.users,
  acknowledged_name text,
  acknowledged_at timestamptz,
  foreign key (version_id, property_id) references public.beo_versions (id, property_id) on delete cascade,
  foreign key (department_id, property_id) references public.departments (id, property_id),
  unique (version_id, department_id)
);

-- Optional pages 2+. Files are never overwritten: replace = new row with replaces_id; remove = removed_at.
create table public.beo_attachments (
  id              uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  property_id     uuid not null,
  beo_id          uuid not null,
  version_id      uuid not null,  -- the version it was added in
  category        public.attachment_category not null default 'other',
  name            text not null check (length(trim(name)) > 0),
  file_name       text not null,
  mime_type       text not null,
  size_bytes      bigint not null check (size_bytes >= 0),
  storage_path    text not null unique, -- beo-attachments/<property_id>/<attachment_id>/<file_name>
  sort            integer not null default 0,
  visibility      public.attachment_visibility not null default 'property',
  department_ids  uuid[] not null default '{}',
  replaces_id     uuid,
  uploaded_by     uuid not null default auth.uid() references auth.users,
  created_at      timestamptz not null default now(),
  removed_at      timestamptz,
  removed_by      uuid references auth.users,
  foreign key (property_id, organization_id) references public.properties (id, organization_id) on delete cascade,
  foreign key (beo_id, property_id) references public.beos (id, property_id) on delete cascade,
  foreign key (version_id, beo_id) references public.beo_versions (id, beo_id),
  foreign key (replaces_id, beo_id) references public.beo_attachments (id, beo_id),
  check (split_part(storage_path, '/', 1) = property_id::text),
  check ((visibility = 'departments') = (cardinality(department_ids) > 0)),
  unique (id, beo_id)
);
create unique index beo_attachments_one_replacement on public.beo_attachments (replaces_id) where replaces_id is not null;

-- ───────────────────────── access helpers ─────────────────────────
create function public.has_org_role(p_org uuid, p_roles public.member_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.organization_id = p_org and m.user_id = auth.uid() and m.active and m.role = any (p_roles)
  );
$$;

-- Owner rows (property_id null) match every property of their organisation.
create function public.has_property_role(p_property uuid, p_roles public.member_role[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    join public.properties p on p.organization_id = m.organization_id
    where p.id = p_property and m.user_id = auth.uid() and m.active
      and m.role = any (p_roles)
      and (m.property_id is null or m.property_id = p_property)
  );
$$;

create function public.can_access_property(p_property uuid)
returns boolean language sql stable as $$
  select public.has_property_role(p_property,
    '{owner,property_admin,sales,coordinator,finance,dept_head,dept_staff,gm}');
$$;

create function public.can_edit_beo(p_property uuid)
returns boolean language sql stable as $$
  select public.has_property_role(p_property, '{owner,property_admin,sales,coordinator}');
$$;

create function public.can_see_commercial(p_property uuid)
returns boolean language sql stable as $$
  select public.has_property_role(p_property, '{owner,property_admin,sales,coordinator,finance,gm}');
$$;

create function public.in_departments(p_property uuid, p_departments uuid[])
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.members m
    where m.property_id = p_property and m.user_id = auth.uid() and m.active
      and m.department_id = any (p_departments)
  );
$$;

-- ───────────────────────── triggers ─────────────────────────
-- Every new property gets the reference departments and signature slots (from the property's paper BEOs).
-- The department name is what the Main BEO prints in the Department Jobs column.
create function public.seed_property_departments() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.departments (organization_id, property_id, code, name, sort) values
    (new.organization_id, new.id, 'F&B', 'Food & Beverage', 10),
    (new.organization_id, new.id, 'ME', 'ME', 20),
    (new.organization_id, new.id, 'IT', 'IT', 30),
    (new.organization_id, new.id, 'FA', 'FA', 40),
    (new.organization_id, new.id, 'SEC & HR', 'Security & HR', 50),
    (new.organization_id, new.id, 'HK', 'Housekeeping', 60),
    (new.organization_id, new.id, 'KIT', 'Kitchen', 70),
    (new.organization_id, new.id, 'OPS', 'Operations', 80);
  insert into public.signature_slots (organization_id, property_id, position, label, role, department_id)
  select new.organization_id, new.id, s.position, s.label, s.role::public.member_role, d.id
  from (values (1, 'Sales', 'sales', null), (2, 'F&B Manager', 'dept_head', 'F&B'),
               (3, 'Head Chef', 'dept_head', 'KIT'), (4, 'Accounting', 'dept_head', 'FA'),
               (5, 'Operational Manager', 'dept_head', 'OPS'), (6, 'General Manager', 'gm', null))
       as s (position, label, role, dept)
  left join public.departments d on d.property_id = new.id and d.code = s.dept;
  return new;
end $$;
create trigger properties_seed_departments after insert on public.properties
for each row execute function public.seed_property_departments();

create function public.reject_issued_version_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if old.status = 'issued' then
    raise exception 'BEO version % is issued and cannot be changed', old.version_no using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger beo_versions_immutable before update or delete on public.beo_versions
for each row execute function public.reject_issued_version_change();

-- Jobs, financials and their lines can only change while their version is a draft.
create function public.require_draft_version() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_status public.version_status;
begin
  select status into v_status from public.beo_versions
  where id = case when tg_op = 'DELETE' then old.version_id else new.version_id end;
  if v_status = 'issued' or (tg_op = 'UPDATE' and old.version_id <> new.version_id) then
    raise exception 'issued BEO versions cannot be changed' using errcode = '42501';
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger beo_version_jobs_draft_only before insert or update or delete on public.beo_version_jobs
for each row execute function public.require_draft_version();
create trigger beo_version_financials_draft_only before insert or update or delete on public.beo_version_financials
for each row execute function public.require_draft_version();
create trigger beo_version_financial_lines_draft_only before insert or update or delete on public.beo_version_financial_lines
for each row execute function public.require_draft_version();

-- total = sum of the lines, recomputed on every write to the financials row ...
create function public.recompute_financial_total() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.total := coalesce((select sum(l.amount) from public.beo_version_financial_lines l
                         where l.version_id = new.version_id), 0);
  return new;
end $$;
create trigger beo_version_financials_total before insert or update on public.beo_version_financials
for each row execute function public.recompute_financial_total();

-- ... and every change to a line touches its financials row so the total follows.
create function public.touch_financial_total() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.beo_version_financials set total = total
  where version_id = case when tg_op = 'DELETE' then old.version_id else new.version_id end
     or (tg_op = 'UPDATE' and version_id = old.version_id);
  return null;
end $$;
create trigger beo_version_financial_lines_total after insert or update or delete on public.beo_version_financial_lines
for each row execute function public.touch_financial_total();

create function public.copy_department_label() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select d.code, d.name, d.sort into new.department_code, new.department_name, new.sort
  from public.departments d where d.id = new.department_id;
  return new;
end $$;
create trigger beo_version_jobs_label before insert or update of department_id on public.beo_version_jobs
for each row execute function public.copy_department_label();

-- A signature is written once: an empty slot may be filled, nothing else changes, nothing is deleted.
create function public.guard_signature_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' or old.user_id is not null
     or (new.organization_id, new.property_id, new.version_id, new.position, new.label, new.role, new.department_id)
        is distinct from
        (old.organization_id, old.property_id, old.version_id, old.position, old.label, old.role, old.department_id) then
    raise exception 'signatures cannot be changed or deleted' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger beo_signatures_write_once before update or delete on public.beo_signatures
for each row execute function public.guard_signature_change();

-- Attachments: only label, order, visibility and removal may change.
create function public.guard_attachment_update() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.organization_id, new.property_id, new.beo_id, new.version_id, new.file_name, new.mime_type,
      new.size_bytes, new.storage_path, new.replaces_id, new.uploaded_by, new.created_at)
     is distinct from
     (old.organization_id, old.property_id, old.beo_id, old.version_id, old.file_name, old.mime_type,
      old.size_bytes, old.storage_path, old.replaces_id, old.uploaded_by, old.created_at) then
    raise exception 'attachment file fields cannot be changed; upload a replacement' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger beo_attachments_guard before update on public.beo_attachments
for each row execute function public.guard_attachment_update();

-- ───────────────────────── RPCs ─────────────────────────
create function public.create_organization(
  p_name text, p_property_name text, p_property_code text, p_display_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_org uuid;
begin
  if auth.uid() is null then raise exception 'not signed in' using errcode = '42501'; end if;
  insert into public.organizations (name) values (p_name) returning id into v_org;
  insert into public.members (organization_id, user_id, role, display_name, email)
  values (v_org, auth.uid(), 'owner', p_display_name, auth.jwt() ->> 'email');
  insert into public.properties (organization_id, code, name)
  values (v_org, upper(p_property_code), p_property_name);
  return v_org;
end $$;

-- The one place a BEO number is built. Swap this for a per-property pattern if a property needs one.
create function public.format_beo_number(p_prefix text, p_year integer, p_seq integer)
returns text language sql immutable set search_path = '' as $$
  select p_prefix || '-' || p_year || '-' || lpad(p_seq::text, 4, '0');
$$;

-- Freezes a draft. First issue assigns the BEO number. Version 2+ asks every department whose
-- jobs changed (plus p_notify) to acknowledge. The property's signature slots are copied onto the version
-- and the issuer signs position 1 ("Prepared by").
create function public.issue_beo(p_version uuid, p_notify uuid[] default '{}')
returns text language plpgsql security definer set search_path = '' as $$
declare
  v public.beo_versions;
  p public.properties;
  v_number text;
  v_today date;
  v_year integer;
  v_seq integer;
  v_prev uuid;
  v_name text;
begin
  select * into v from public.beo_versions where id = p_version for update;
  if not found or not public.can_access_property(v.property_id) then
    raise exception 'no access' using errcode = '42501';
  end if;
  select m.display_name into v_name from public.members m
  join public.properties pp on pp.organization_id = m.organization_id
  where pp.id = v.property_id and m.user_id = auth.uid() and m.active
    and m.role in ('sales', 'coordinator', 'property_admin', 'owner')
    and (m.property_id is null or m.property_id = v.property_id)
  order by array_position('{sales,coordinator,property_admin,owner}'::public.member_role[], m.role)
  limit 1;
  if v_name is null then raise exception 'only sales or a coordinator can issue a BEO' using errcode = '42501'; end if;
  if v.status <> 'draft' then raise exception 'version is already issued'; end if;
  if v.event_start is null or v.guaranteed_pax is null then
    raise exception 'event date and guaranteed pax are required before issue';
  end if;
  if not exists (select 1 from public.signature_slots where property_id = v.property_id and position = 1) then
    raise exception 'signature slot 1 (Sales) is not set up for this property';
  end if;

  select * into p from public.properties where id = v.property_id;
  v_today := (now() at time zone p.timezone)::date;
  select number into v_number from public.beos where id = v.beo_id for update;
  if v_number is null then
    v_year := extract(year from v_today);
    insert into public.beo_number_counters as c (property_id, year, last_seq)
    values (v.property_id, v_year, 1)
    on conflict (property_id, year) do update set last_seq = c.last_seq + 1
    returning last_seq into v_seq;
    v_number := public.format_beo_number(p.code, v_year, v_seq);
    update public.beos set number = v_number where id = v.beo_id;
  end if;

  update public.beo_versions
  set status = 'issued', issued_by = auth.uid(), issued_at = now(), issue_date = v_today
  where id = p_version;

  insert into public.beo_signatures (organization_id, property_id, version_id, position, label, role, department_id)
  select organization_id, property_id, p_version, position, label, role, department_id
  from public.signature_slots where property_id = v.property_id;
  update public.beo_signatures set user_id = auth.uid(), signer_name = v_name, signed_at = now()
  where version_id = p_version and position = 1;

  select id into v_prev from public.beo_versions
  where beo_id = v.beo_id and status = 'issued' and version_no < v.version_no
  order by version_no desc limit 1;
  if v_prev is not null then
    insert into public.beo_acknowledgements (organization_id, property_id, version_id, department_id)
    select v.organization_id, v.property_id, p_version, d.id
    from public.departments d
    where d.property_id = v.property_id
      and (d.id = any (coalesce(p_notify, '{}'))
           or (select instructions from public.beo_version_jobs where version_id = v_prev and department_id = d.id)
              is distinct from
              (select instructions from public.beo_version_jobs where version_id = p_version and department_id = d.id));
  end if;
  return v_number;
end $$;

-- New draft copied from the latest issued version (content, jobs, financials and lines).
create function public.revise_beo(p_beo uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.beo_versions;
  v_new uuid := gen_random_uuid();
begin
  select * into v from public.beo_versions
  where beo_id = p_beo and status = 'issued' order by version_no desc limit 1;
  if not found or not public.can_edit_beo(v.property_id) then
    raise exception 'no access or nothing issued yet' using errcode = '42501';
  end if;
  if exists (select 1 from public.beo_versions where beo_id = p_beo and status = 'draft') then
    raise exception 'a draft already exists';
  end if;
  insert into public.beo_versions (id, organization_id, property_id, beo_id, version_no, prepared_by_name,
    guest_contact, event_company, address, phone, event_start, event_end, package, venue, setup,
    time_text, guaranteed_pax, created_by)
  values (v_new, v.organization_id, v.property_id, v.beo_id, v.version_no + 1, v.prepared_by_name,
    v.guest_contact, v.event_company, v.address, v.phone, v.event_start, v.event_end, v.package, v.venue,
    v.setup, v.time_text, v.guaranteed_pax, auth.uid());
  insert into public.beo_version_jobs (organization_id, property_id, version_id, department_id, instructions)
  select organization_id, property_id, v_new, department_id, instructions
  from public.beo_version_jobs where version_id = v.id;
  insert into public.beo_version_financials (version_id, organization_id, property_id, currency_code, down_payment, payment_note)
  select v_new, organization_id, property_id, currency_code, down_payment, payment_note
  from public.beo_version_financials where version_id = v.id;
  insert into public.beo_version_financial_lines (organization_id, property_id, version_id, sort, description, qty, unit_price)
  select organization_id, property_id, v_new, sort, description, qty, unit_price
  from public.beo_version_financial_lines where version_id = v.id;
  return v_new;
end $$;

-- Signs one slot (position 2+) of the latest issued version. The caller must hold the slot's role
-- (and department, if the slot has one) at the property.
create function public.approve_beo(p_version uuid, p_position integer)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.beo_versions;
  s public.beo_signatures;
  v_name text;
begin
  if p_position = 1 then raise exception 'position 1 (Prepared by) is signed when the BEO is issued'; end if;
  select * into v from public.beo_versions where id = p_version;
  if not found or not public.can_access_property(v.property_id) then
    raise exception 'no access' using errcode = '42501';
  end if;
  if v.status <> 'issued' then raise exception 'only an issued version can be approved'; end if;
  if exists (select 1 from public.beo_versions
             where beo_id = v.beo_id and status = 'issued' and version_no > v.version_no) then
    raise exception 'version is superseded';
  end if;
  select * into s from public.beo_signatures where version_id = p_version and position = p_position for update;
  if not found then raise exception 'no signature slot at position %', p_position; end if;
  if s.user_id is not null then raise exception 'slot already signed'; end if;
  select m.display_name into v_name from public.members m
  where m.property_id = v.property_id and m.user_id = auth.uid() and m.active
    and m.role = s.role and (s.department_id is null or m.department_id = s.department_id)
  limit 1;
  if v_name is null then raise exception 'not allowed to sign this slot' using errcode = '42501'; end if;
  update public.beo_signatures set user_id = auth.uid(), signer_name = v_name, signed_at = now()
  where id = s.id;
end $$;

-- A department head confirms their department has read a revision.
create function public.acknowledge_beo(p_version uuid, p_department uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_name text;
  v_property uuid;
begin
  select property_id into v_property from public.beo_versions where id = p_version;
  select m.display_name into v_name from public.members m
  where m.property_id = v_property and m.user_id = auth.uid() and m.active
    and m.role = 'dept_head' and m.department_id = p_department
  limit 1;
  if v_name is null then raise exception 'only the department head can acknowledge' using errcode = '42501'; end if;
  update public.beo_acknowledgements
  set acknowledged_by = auth.uid(), acknowledged_name = v_name, acknowledged_at = now()
  where version_id = p_version and department_id = p_department and acknowledged_at is null;
  if not found then raise exception 'nothing to acknowledge'; end if;
end $$;

-- ───────────────────────── RLS ─────────────────────────
alter table public.organizations          enable row level security;
alter table public.properties             enable row level security;
alter table public.departments            enable row level security;
alter table public.members                enable row level security;
alter table public.customers              enable row level security;
alter table public.events                 enable row level security;
alter table public.beos                   enable row level security;
alter table public.beo_number_counters    enable row level security; -- no policies: RPC only
alter table public.beo_versions           enable row level security;
alter table public.beo_version_jobs       enable row level security;
alter table public.signature_slots        enable row level security;
alter table public.beo_version_financials enable row level security;
alter table public.beo_version_financial_lines enable row level security;
alter table public.beo_signatures         enable row level security; -- read only; RPC writes
alter table public.beo_acknowledgements   enable row level security; -- read only; RPC writes
alter table public.beo_attachments        enable row level security;

create policy "members read organization" on public.organizations for select to authenticated
  using (public.has_org_role(id, '{owner,property_admin,sales,coordinator,finance,dept_head,dept_staff,gm}'));
create policy "owner updates organization" on public.organizations for update to authenticated
  using (public.has_org_role(id, '{owner}'));

-- Owner branch checks organization_id only, so insert ... returning works.
create policy "staff read property" on public.properties for select to authenticated
  using (public.has_org_role(organization_id, '{owner}') or public.can_access_property(id));
create policy "owner adds property" on public.properties for insert to authenticated
  with check (public.has_org_role(organization_id, '{owner}'));
create policy "admins update property" on public.properties for update to authenticated
  using (public.has_property_role(id, '{owner,property_admin}'));

create policy "staff read departments" on public.departments for select to authenticated
  using (public.can_access_property(property_id));
create policy "admins manage departments" on public.departments for all to authenticated
  using (public.has_property_role(property_id, '{owner,property_admin}'))
  with check (public.has_property_role(property_id, '{owner,property_admin}'));

create policy "read own or managed members" on public.members for select to authenticated
  using (user_id = auth.uid()
         or public.has_org_role(organization_id, '{owner}')
         or (property_id is not null and public.has_property_role(property_id, '{property_admin}')));
-- Property admins manage members of their own property; only the owner adds owners or other properties.
create policy "admins manage members" on public.members for all to authenticated
  using (public.has_org_role(organization_id, '{owner}')
         or (property_id is not null and public.has_property_role(property_id, '{property_admin}')))
  with check (public.has_org_role(organization_id, '{owner}')
         or (property_id is not null and public.has_property_role(property_id, '{property_admin}')));

create policy "staff read customers" on public.customers for select to authenticated
  using (public.can_access_property(property_id));
create policy "editors manage customers" on public.customers for all to authenticated
  using (public.can_edit_beo(property_id)) with check (public.can_edit_beo(property_id));

create policy "staff read events" on public.events for select to authenticated
  using (public.can_access_property(property_id));
create policy "editors manage events" on public.events for all to authenticated
  using (public.can_edit_beo(property_id)) with check (public.can_edit_beo(property_id));

create policy "staff read beos" on public.beos for select to authenticated
  using (public.can_access_property(property_id));
create policy "editors add beos" on public.beos for insert to authenticated
  with check (public.can_edit_beo(property_id) and number is null);
create policy "editors delete beos" on public.beos for delete to authenticated
  using (public.can_edit_beo(property_id)); -- fails once a version is issued (trigger)

create policy "staff read versions" on public.beo_versions for select to authenticated
  using (public.can_access_property(property_id));
-- Clients create version 1 only; later versions come from revise_beo. Status changes only via issue_beo.
create policy "editors start version 1" on public.beo_versions for insert to authenticated
  with check (public.can_edit_beo(property_id) and status = 'draft' and version_no = 1);
create policy "editors edit drafts" on public.beo_versions for update to authenticated
  using (public.can_edit_beo(property_id) and status = 'draft')
  with check (public.can_edit_beo(property_id) and status = 'draft');
create policy "editors delete drafts" on public.beo_versions for delete to authenticated
  using (public.can_edit_beo(property_id) and status = 'draft');

create policy "staff read jobs" on public.beo_version_jobs for select to authenticated
  using (public.can_access_property(property_id));
create policy "editors manage jobs" on public.beo_version_jobs for all to authenticated
  using (public.can_edit_beo(property_id)) with check (public.can_edit_beo(property_id));

create policy "commercial roles read financials" on public.beo_version_financials for select to authenticated
  using (public.can_see_commercial(property_id));
create policy "editors and finance manage financials" on public.beo_version_financials for all to authenticated
  using (public.has_property_role(property_id, '{owner,property_admin,sales,coordinator,finance}'))
  with check (public.has_property_role(property_id, '{owner,property_admin,sales,coordinator,finance}'));

create policy "commercial roles read financial lines" on public.beo_version_financial_lines for select to authenticated
  using (public.can_see_commercial(property_id));
create policy "editors and finance manage financial lines" on public.beo_version_financial_lines for all to authenticated
  using (public.has_property_role(property_id, '{owner,property_admin,sales,coordinator,finance}'))
  with check (public.has_property_role(property_id, '{owner,property_admin,sales,coordinator,finance}'));

create policy "staff read signature slots" on public.signature_slots for select to authenticated
  using (public.can_access_property(property_id));
create policy "admins manage signature slots" on public.signature_slots for all to authenticated
  using (public.has_property_role(property_id, '{owner,property_admin}'))
  with check (public.has_property_role(property_id, '{owner,property_admin}'));

create policy "staff read signatures" on public.beo_signatures for select to authenticated
  using (public.can_access_property(property_id));
create policy "staff read acknowledgements" on public.beo_acknowledgements for select to authenticated
  using (public.can_access_property(property_id));

create policy "staff read visible attachments" on public.beo_attachments for select to authenticated
  using (public.can_see_commercial(property_id)
         or (visibility = 'property' and public.can_access_property(property_id))
         or (visibility = 'departments' and public.in_departments(property_id, department_ids)));
create policy "editors add attachments" on public.beo_attachments for insert to authenticated
  with check (public.can_edit_beo(property_id) and uploaded_by = auth.uid() and removed_at is null);
create policy "editors update attachments" on public.beo_attachments for update to authenticated
  using (public.can_edit_beo(property_id)) with check (public.can_edit_beo(property_id));
-- No delete policy: removed_at hides a file, history stays.

-- ───────────────────────── storage ─────────────────────────
-- Paths start with the property id. Column refs are written objects.name because
-- properties and beo_attachments also have a name column. Attachment files are readable only when their row is
-- (the subquery runs under beo_attachments RLS). No update/delete on attachment files: never overwritten.
insert into storage.buckets (id, name, public) values
  ('property-logos', 'property-logos', false),
  ('beo-attachments', 'beo-attachments', false)
on conflict (id) do nothing;

create policy "staff read property logos" on storage.objects for select to authenticated
  using (bucket_id = 'property-logos' and exists (
    select 1 from public.properties p
    where p.id::text = split_part(objects.name, '/', 1) and public.can_access_property(p.id)));
create policy "admins write property logos" on storage.objects for insert to authenticated
  with check (bucket_id = 'property-logos' and exists (
    select 1 from public.properties p
    where p.id::text = split_part(objects.name, '/', 1) and public.has_property_role(p.id, '{owner,property_admin}')));
create policy "admins replace property logos" on storage.objects for update to authenticated
  using (bucket_id = 'property-logos' and exists (
    select 1 from public.properties p
    where p.id::text = split_part(objects.name, '/', 1) and public.has_property_role(p.id, '{owner,property_admin}')));
create policy "admins delete property logos" on storage.objects for delete to authenticated
  using (bucket_id = 'property-logos' and exists (
    select 1 from public.properties p
    where p.id::text = split_part(objects.name, '/', 1) and public.has_property_role(p.id, '{owner,property_admin}')));

create policy "staff read visible attachment files" on storage.objects for select to authenticated
  using (bucket_id = 'beo-attachments' and exists (
    select 1 from public.beo_attachments a where a.storage_path = objects.name));
create policy "editors upload attachment files" on storage.objects for insert to authenticated
  with check (bucket_id = 'beo-attachments' and exists (
    select 1 from public.properties p
    where p.id::text = split_part(objects.name, '/', 1) and public.can_edit_beo(p.id)));

-- ───────────────────────── grants ─────────────────────────
-- Supabase grants execute to anon/authenticated by default. Nothing here is for signed-out callers.
revoke execute on all functions in schema public from public, anon;
-- Trigger functions fire regardless of execute rights; nobody calls them as RPCs.
revoke execute on function public.seed_property_departments(), public.reject_issued_version_change(),
  public.require_draft_version(), public.copy_department_label(), public.guard_signature_change(),
  public.guard_attachment_update(), public.recompute_financial_total(), public.touch_financial_total()
  from authenticated;
-- Still executable by authenticated, on purpose: the access helpers (RLS calls them as the user),
-- format_beo_number (pure), and the RPCs create_organization, issue_beo, revise_beo, approve_beo,
-- acknowledge_beo, which check auth.uid() and property access themselves.

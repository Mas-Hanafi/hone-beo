-- Demo data for HOne BEO: one organisation, two properties, a login for each main role, customers,
-- events and BEOs in every state. Everything is fictional.
-- Run once after the migrations (Supabase SQL editor, or `psql "$DATABASE_URL" -f supabase/seed.sql`).
--
--   Sign in (password for all:  demo-beo-2026)
--     demo@hone-beo.test        owner (both properties)
--     demo-sales@hone-beo.test  sales, Laguna Biru Resort
--     demo-fnb@hone-beo.test    F&B department head (signs "F&B Manager")
--     demo-gm@hone-beo.test     general manager (signs "General Manager")
--
-- Demo credentials are public. On a deployment others can reach, change the passwords or delete the users.
-- BEOs are issued, revised, signed and acknowledged through the same functions the app calls, so
-- numbering, signatures and acknowledgements follow the real rules. Attachments are not seeded:
-- they live in Storage, upload them from the app.

do $$
declare
  v_pw     text := extensions.crypt('demo-beo-2026', extensions.gen_salt('bf'));
  v_owner  uuid := gen_random_uuid();
  v_sales  uuid := gen_random_uuid();
  v_fnb    uuid := gen_random_uuid();
  v_gm     uuid := gen_random_uuid();
  v_org    uuid;
  v_p1     uuid;
  v_p2     uuid;
  v_today  date := (now() at time zone 'Asia/Jakarta')::date;
  u        record;
  c1 uuid; c2 uuid; c3 uuid;
  e1 uuid; e2 uuid; e3 uuid;
  b1 uuid; b2 uuid; b3 uuid;
  v        uuid;
begin
  if exists (select 1 from auth.users where email = 'demo@hone-beo.test') then
    raise notice 'Demo data already present. Nothing to do.';
    return;
  end if;

  for u in select * from (values
      (v_owner, 'demo@hone-beo.test', 'Dewi Pemilik'),
      (v_sales, 'demo-sales@hone-beo.test', 'Raka Sales'),
      (v_fnb,   'demo-fnb@hone-beo.test',   'Sinta F&B'),
      (v_gm,    'demo-gm@hone-beo.test',    'Bima GM')) as t(id, email, name)
  loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email, v_pw, now(),
            '{"provider":"email","providers":["email"]}', jsonb_build_object('display_name', u.name), now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text, 'email',
            jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true), now(), now(), now());
  end loop;

  -- set_config(request.jwt.claims) makes auth.uid() return that user for the RPC calls that follow.
  -- Organisation and first property, created by the owner exactly as the sign-up flow does.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_owner, 'role', 'authenticated', 'email', 'demo@hone-beo.test')::text, true);
  v_org := public.create_organization('Nusa Resort Group (demo)', 'Laguna Biru Resort', 'LBR', 'Dewi Pemilik');
  select id into v_p1 from public.properties where organization_id = v_org and code = 'LBR';
  update public.properties set address = 'Jl. Pantai Contoh No. 7, Kabupaten Contoh', phone = '0800-1111-0000',
    email = 'events@lagunabiru.test', website = 'lagunabiru.test' where id = v_p1;
  insert into public.properties (organization_id, code, name, address, phone, email, created_at)
  -- now() is fixed inside one transaction; +1s keeps Laguna Biru the oldest, so it is the default property.
  values (v_org, 'BKH', 'Bukit Kabut Hotel', 'Jl. Bukit Contoh No. 3, Kota Contoh', '0800-2222-0000', 'sales@bukitkabut.test', now() + interval '1 second')
  returning id into v_p2;

  insert into public.members (organization_id, property_id, department_id, user_id, role, display_name, email) values
    (v_org, v_p1, null, v_sales, 'sales', 'Raka Sales', 'demo-sales@hone-beo.test'),
    (v_org, v_p1, (select id from public.departments where property_id = v_p1 and code = 'F&B'), v_fnb, 'dept_head', 'Sinta F&B', 'demo-fnb@hone-beo.test'),
    (v_org, v_p1, null, v_gm, 'gm', 'Bima GM', 'demo-gm@hone-beo.test');

  insert into public.customers (organization_id, property_id, company, contact_name, address, phone, email) values
    (v_org, v_p1, 'PT Sinar Contoh', 'Andi Wijaya', 'Jl. Contoh Raya No. 10, Kota Contoh', '0800-3333-0001', 'andi@sinarcontoh.test')
    returning id into c1;
  insert into public.customers (organization_id, property_id, company, contact_name, address, phone) values
    (v_org, v_p1, 'Jelajah Tour (demo)', 'Maya Lestari', 'Kota Contoh', '0800-3333-0002') returning id into c2;
  insert into public.customers (organization_id, property_id, company, contact_name, phone) values
    (v_org, v_p1, null, 'Keluarga Pratama', '0800-3333-0003') returning id into c3;

  -- Everything below is done as the sales user.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_sales, 'role', 'authenticated', 'email', 'demo-sales@hone-beo.test')::text, true);

  insert into public.events (organization_id, property_id, customer_id, name, start_date, end_date, status, created_by) values
    (v_org, v_p1, c2, 'Lunch rombongan tur', v_today + 3, v_today + 3, 'confirmed', v_sales) returning id into e1;
  insert into public.events (organization_id, property_id, customer_id, name, start_date, end_date, status, created_by) values
    (v_org, v_p1, c1, 'Rapat kerja tahunan', v_today + 10, v_today + 12, 'confirmed', v_sales) returning id into e2;
  insert into public.events (organization_id, property_id, customer_id, name, start_date, end_date, status, created_by) values
    (v_org, v_p1, c3, 'Syukuran keluarga', v_today + 20, v_today + 20, 'tentative', v_sales) returning id into e3;

  -- 1) One-page lunch, issued and fully signed by the slots that have a demo login.
  b1 := gen_random_uuid(); v := gen_random_uuid();
  insert into public.beos (id, organization_id, property_id, event_id, created_by) values (b1, v_org, v_p1, e1, v_sales);
  insert into public.beo_versions (id, organization_id, property_id, beo_id, version_no, prepared_by_name, guest_contact, event_company,
    address, phone, event_start, event_end, package, venue, setup, time_text, guaranteed_pax, created_by)
  values (v, v_org, v_p1, b1, 1, 'Raka Sales', 'Maya Lestari', 'Jelajah Tour (demo)', 'Kota Contoh', '0800-3333-0002',
    v_today + 3, v_today + 3, 'Lunch buffet', 'Food court', 'Existing', '11.30 – selesai', 32, v_sales);
  insert into public.beo_version_jobs (organization_id, property_id, version_id, department_id, instructions)
  select v_org, v_p1, v, d.id, j.txt from (values
    ('F&B', E'- Siapkan meja untuk 32 pax di food court\n- Greeter dan checker buffet\n- Menu buffet: soto, nasi putih, sayur, ayam bumbu, kerupuk, es teh'),
    ('SEC & HR', '- Security standby untuk parkir 1 bus'),
    ('HK', '- Pastikan kebersihan food court dan mushola')) as j(code, txt)
  join public.departments d on d.property_id = v_p1 and d.code = j.code;
  insert into public.beo_version_financials (version_id, organization_id, property_id, down_payment) values (v, v_org, v_p1, 2000000);
  insert into public.beo_version_financial_lines (organization_id, property_id, version_id, sort, description, qty, unit_price) values
    (v_org, v_p1, v, 10, 'Tiket masuk', 32, 25000), (v_org, v_p1, v, 20, 'Buffet lunch', 32, 80000);
  perform public.issue_beo(v);

  -- 2) Multi-day meeting, issued, waiting for signatures.
  b2 := gen_random_uuid(); v := gen_random_uuid();
  insert into public.beos (id, organization_id, property_id, event_id, created_by) values (b2, v_org, v_p1, e2, v_sales);
  insert into public.beo_versions (id, organization_id, property_id, beo_id, version_no, prepared_by_name, guest_contact, event_company,
    address, phone, event_start, event_end, package, venue, setup, time_text, guaranteed_pax, created_by)
  values (v, v_org, v_p1, b2, 1, 'Raka Sales', 'Andi Wijaya', 'PT Sinar Contoh', 'Jl. Contoh Raya No. 10, Kota Contoh', '0800-3333-0001',
    v_today + 10, v_today + 12, 'Room + meeting', 'Ruang Samudra + restoran', 'Class room', '08.00 – selesai', 55, v_sales);
  insert into public.beo_version_jobs (organization_id, property_id, version_id, department_id, instructions)
  select v_org, v_p1, v, d.id, j.txt from (values
    ('F&B', E'- Set up class room 55 pax di Ruang Samudra\n- Coffee break 10.00 dan 15.00\n- Lunch buffet 12.00 di restoran\n- Dinner BBQ hari 2, 19.00, tepi pantai'),
    ('ME', '- AC ruang meeting menyala 07.00, genset standby untuk dinner'),
    ('IT', '- Proyektor, layar, 2 mic wireless, Wi-Fi 60 pengguna'),
    ('FA', '- Pelunasan sebelum check-out'),
    ('SEC & HR', '- Security standby kedatangan peserta, parkir 2 bus'),
    ('HK', '- Kamar siap 07.00 setiap hari, ruang meeting dibersihkan tiap sesi')) as j(code, txt)
  join public.departments d on d.property_id = v_p1 and d.code = j.code;
  insert into public.beo_version_financials (version_id, organization_id, property_id, down_payment, payment_note)
  values (v, v_org, v_p1, 15000000, 'DP via transfer');
  insert into public.beo_version_financial_lines (organization_id, property_id, version_id, sort, description, qty, unit_price) values
    (v_org, v_p1, v, 10, 'Paket meeting', 55, 400000),
    (v_org, v_p1, v, 20, 'Deluxe sea, 2 malam', 14, 1413000),
    (v_org, v_p1, v, 30, 'BBQ dinner', 55, 150000);
  perform public.issue_beo(v);

  -- 3) Family event revised twice: Rev. 3 is current, with acknowledgements pending.
  b3 := gen_random_uuid(); v := gen_random_uuid();
  insert into public.beos (id, organization_id, property_id, event_id, title, created_by) values (b3, v_org, v_p1, e3, 'Makan malam syukuran', v_sales);
  insert into public.beo_versions (id, organization_id, property_id, beo_id, version_no, prepared_by_name, guest_contact, event_company,
    phone, event_start, event_end, package, venue, setup, time_text, guaranteed_pax, created_by)
  values (v, v_org, v_p1, b3, 1, 'Raka Sales', 'Keluarga Pratama', null, '0800-3333-0003',
    v_today + 20, v_today + 20, 'Dinner package', 'Restoran tepi kolam', 'Round table', '18.30 – 21.00', 40, v_sales);
  insert into public.beo_version_jobs (organization_id, property_id, version_id, department_id, instructions)
  select v_org, v_p1, v, d.id, j.txt from (values
    ('F&B', '- Round table 40 pax, menu set dinner 3 course'),
    ('HK', '- Dekorasi bunga meja utama')) as j(code, txt)
  join public.departments d on d.property_id = v_p1 and d.code = j.code;
  insert into public.beo_version_financials (version_id, organization_id, property_id, down_payment) values (v, v_org, v_p1, 5000000);
  insert into public.beo_version_financial_lines (organization_id, property_id, version_id, sort, description, qty, unit_price) values
    (v_org, v_p1, v, 10, 'Set dinner', 40, 250000);
  perform public.issue_beo(v);

  v := public.revise_beo(b3);
  update public.beo_versions set guaranteed_pax = 50, change_note = 'Tamu bertambah dari 40 ke 50' where id = v;
  update public.beo_version_jobs set instructions = '- Round table 50 pax, menu set dinner 3 course' where version_id = v
    and department_id = (select id from public.departments where property_id = v_p1 and code = 'F&B');
  update public.beo_version_financial_lines set qty = 50 where version_id = v;
  perform public.issue_beo(v);

  v := public.revise_beo(b3);
  update public.beo_versions set change_note = 'Tambah live music akustik' where id = v;
  insert into public.beo_version_jobs (organization_id, property_id, version_id, department_id, instructions)
  select v_org, v_p1, v, id, '- Sound system akustik dan 2 mic di panggung kecil' from public.departments where property_id = v_p1 and code = 'ME';
  perform public.issue_beo(v, array[(select id from public.departments where property_id = v_p1 and code = 'SEC & HR')]);

  -- Signatures on the lunch BEO and acknowledgement by F&B on the latest family revision.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_fnb, 'role', 'authenticated')::text, true);
  perform public.approve_beo((select id from public.beo_versions where beo_id = b1), 2);
  perform public.acknowledge_beo((select id from public.beo_versions where beo_id = b3 and version_no = 2),
                                 (select id from public.departments where property_id = v_p1 and code = 'F&B'));
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_gm, 'role', 'authenticated')::text, true);
  perform public.approve_beo((select id from public.beo_versions where beo_id = b1), 6);

  perform set_config('request.jwt.claims', '', true);
end $$;

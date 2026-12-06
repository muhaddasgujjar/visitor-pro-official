-- VisitorPro schema, migration 0001 (B2): per-organization keys, uploads, counters.
--
-- Same rules as 0000: org_id on every table, row-level security on app.current_org(), the app role
-- vp_app gets only the grants listed here.

-- ---------------------------------------------------------------------------------------------
-- Per-organization keys (contract section 9 and 10).
--   id_data:      a 32-byte AES-256-GCM data key for ID numbers, wrapped by the master key.
--   pass_signing: an Ed25519 key pair for QR pass tokens (B3 routes; B2 issues walk-in passes);
--                 the private key is wrapped by the master key, the public key is published by kid.
-- Keys are never updated: rotation adds a new key and marks the old one retired.
-- ---------------------------------------------------------------------------------------------
create table org_keys (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  purpose text not null check (purpose in ('id_data', 'pass_signing')),
  kid text not null,
  wrapped bytea not null,
  public_key text,
  created_at timestamptz not null default now(),
  retired_at timestamptz,
  unique (org_id, kid),
  check ((purpose = 'pass_signing') = (public_key is not null))
);
-- One live key per purpose; two requests creating the first key at once cannot both win.
create unique index org_keys_one_active on org_keys (org_id, purpose) where retired_at is null;

-- ---------------------------------------------------------------------------------------------
-- Uploads: every object key the API signed, so a visit can only point at this organization's
-- uploads, of the right kind, once. Objects live in the bucket under <org_id>/<key>.
-- ---------------------------------------------------------------------------------------------
create table uploads (
  key text primary key check (key ~ '^(id|visitor_photo|equipment_entry|equipment_return|avatar)/[0-9a-f-]{36}\.(jpg|png)$'),
  org_id uuid not null references organizations (id) on delete cascade,
  purpose text not null check (purpose in ('id_image', 'visitor_photo', 'equipment_entry', 'equipment_return', 'avatar')),
  content_type text not null check (content_type in ('image/jpeg', 'image/png')),
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  used_at timestamptz,
  unique (org_id, key)
);

-- ---------------------------------------------------------------------------------------------
-- Counters (pass numbers VP-0001, …), per organization.
-- ---------------------------------------------------------------------------------------------
create table org_counters (
  org_id uuid not null references organizations (id) on delete cascade,
  name text not null check (name in ('pass')),
  value bigint not null default 0,
  primary key (org_id, name)
);

-- Visitors and passes: a walk-in's photo and ID image point at uploads of the same organization.
alter table visitors
  add constraint visitors_id_image_upload foreign key (org_id, id_image_key) references uploads (org_id, key),
  add constraint visitors_photo_upload foreign key (org_id, photo_key) references uploads (org_id, key);
create unique index passes_token_hash_key on passes (token_hash);
create index passes_visit_idx on passes (org_id, visit_id);
create index visits_in_at_idx on visits (org_id, in_at desc);

-- ---------------------------------------------------------------------------------------------
-- Row-level security and grants
-- ---------------------------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['org_keys', 'uploads', 'org_counters']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for all to vp_app using (org_id = app.current_org()) with check (org_id = app.current_org())', t || '_tenant', t);
  end loop;
end $$;

grant select, insert on org_keys to vp_app;                 -- never updated or deleted by the API
grant select, insert, update (used_at) on uploads to vp_app;
grant select, insert, update (value) on org_counters to vp_app;

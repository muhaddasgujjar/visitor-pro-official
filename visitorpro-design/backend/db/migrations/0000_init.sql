-- VisitorPro schema, migration 0000 (B1). PRD section 8 tables, row-level security, grants.
--
-- Runs as vp_owner, which owns every table. The API connects as vp_app: not a superuser, not an
-- owner, no BYPASSRLS, so every policy below applies to it. Both roles are made by scripts/db-setup.ts.
--
-- Tenancy: each request sets SET LOCAL app.user_id and (org-scoped routes) app.org_id. Policies read
-- them through app.current_user_id() and app.current_org(); unset means no rows.

create schema app authorization vp_owner;
create schema account authorization vp_owner;
grant usage on schema app, account to vp_app;
revoke create on schema public from public;

-- ---------------------------------------------------------------------------------------------
-- Request context helpers
-- ---------------------------------------------------------------------------------------------
create function app.current_org() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.org_id', true), '')::uuid $$;

create function app.current_user_id() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

-- ---------------------------------------------------------------------------------------------
-- users: one account across organizations (the only table without org_id)
-- ---------------------------------------------------------------------------------------------
create table users (
  id uuid primary key default gen_random_uuid(),
  username text not null check (username ~ '^[a-z0-9._]{3,30}$'),
  email text not null check (email = lower(email)),
  phone text,
  name text not null,
  title text,
  avatar_url text,
  avatar_preset smallint,
  password_hash text not null,
  failed_logins integer not null default 0,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index users_username_key on users (username);
create unique index users_email_key on users (email);

-- ---------------------------------------------------------------------------------------------
-- Organizations and membership
-- ---------------------------------------------------------------------------------------------
create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  code text not null,
  type text not null check (type in ('office','hotel','hospital','school','factory','warehouse','residential','events')),
  size text not null check (size in ('1-10','11-50','51-200','200+')),
  photo_policy text not null default 'optional' check (photo_policy in ('off','optional','required')),
  retention_days integer not null default 90 check (retention_days in (30, 90, 180, 365)),
  capacity integer check (capacity > 0),
  created_at timestamptz not null default now()
);
create unique index organizations_name_key on organizations (lower(name));
create unique index organizations_code_key on organizations (upper(code));

create table sites (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now(),
  unique (org_id, id)
);

create table memberships (
  org_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  role text not null check (role in ('admin','staff','guard')),
  site_id uuid,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (org_id, user_id),
  foreign key (org_id, site_id) references sites (org_id, id)
);
create index memberships_user_idx on memberships (user_id);

create table join_requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  user_id uuid not null references users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid references users (id),
  unique (org_id, id)
);
create unique index join_requests_one_pending on join_requests (org_id, user_id) where status = 'pending';

create table org_settings (
  org_id uuid primary key references organizations (id) on delete cascade,
  require_id_scan boolean not null default true,
  require_photo boolean not null default false,
  host_approval boolean not null default true,
  consent boolean not null default true,
  overstay_alerts boolean not null default true,
  watchlist_screening boolean not null default true,
  end_of_day text not null default '20:00' check (end_of_day ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------
-- Visitors, visits and passes (used from B2/B3)
-- ---------------------------------------------------------------------------------------------
create table visitors (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  name text not null,
  phone text not null,
  company text not null default '',
  id_type text check (id_type in ('cnic','passport','licence')),
  id_number_cipher bytea,           -- AES-256-GCM with the organization's data key
  id_number_hash text,              -- keyed HMAC of the normalized number, for matching
  id_number_masked text,            -- e.g. ·····-·······-4821
  id_image_key text,
  photo_key text,
  created_at timestamptz not null default now(),
  unique (org_id, id)
);
create index visitors_hash_idx on visitors (org_id, id_number_hash);
create index visitors_phone_idx on visitors (org_id, phone);

create table visits (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  visitor_id uuid not null,
  host_id uuid references users (id),
  registered_by uuid references users (id),
  site_id uuid not null,
  purpose text not null,
  scenario text,
  scenario_details jsonb,
  status text not null check (status in ('expected','on_site','left','overstay','declined')),
  expected_at timestamptz,
  in_at timestamptz,
  in_synced_at timestamptz,
  in_gate uuid,
  out_at timestamptz,
  out_synced_at timestamptz,
  out_gate uuid,
  consent_at timestamptz,
  consent_version text,
  email text,
  overstay_alerted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, id),
  foreign key (org_id, visitor_id) references visitors (org_id, id),
  foreign key (org_id, site_id) references sites (org_id, id),
  foreign key (org_id, in_gate) references sites (org_id, id),
  foreign key (org_id, out_gate) references sites (org_id, id)
);
create index visits_status_idx on visits (org_id, status);

create table passes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  visit_id uuid not null,
  number text not null,
  qr_token text not null,
  token_hash text not null,
  kid text,
  one_time_code_hash text,
  one_time_code_used_at timestamptz,
  site_id uuid not null,
  valid_from timestamptz not null,
  valid_to timestamptz not null,
  status text not null default 'active' check (status in ('active','used','expired','revoked')),
  delivered_via text check (delivered_via in ('whatsapp','sms','email')),
  issued_by uuid references users (id),
  revoked_reason text,
  revoked_by uuid references users (id),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  unique (org_id, id),
  unique (org_id, number),
  foreign key (org_id, visit_id) references visits (org_id, id),
  foreign key (org_id, site_id) references sites (org_id, id)
);

-- ---------------------------------------------------------------------------------------------
-- Equipment (B5)
-- ---------------------------------------------------------------------------------------------
create table equipment_passes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  visit_id uuid,
  number text not null,
  qr_token text not null,
  driver_name text not null,
  driver_id_cipher bytea not null,
  driver_id_hash text not null,
  driver_id_masked text not null,
  phone text not null,
  plate text not null,
  vehicle_type text not null,
  people integer not null check (people between 1 and 20),
  helper text,
  purpose text not null,
  scenario text,
  direction text not null check (direction in ('in','out')),
  status text not null default 'out_on_site' check (status in ('out_on_site','verified','issue')),
  entry_photo_keys text[] not null default '{}',
  return_photo_key text,
  note text,
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  end_of_day_flagged_at timestamptz,
  mismatch_alerted_at timestamptz,
  synced_at timestamptz,
  unique (org_id, id),
  unique (org_id, number),
  foreign key (org_id, visit_id) references visits (org_id, id)
);

create table equipment_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  pass_id uuid not null,
  name text not null,
  qty_expected integer not null check (qty_expected between 1 and 999),
  qty_returned integer check (qty_returned >= 0),
  foreign key (org_id, pass_id) references equipment_passes (org_id, id) on delete cascade
);

create table equipment_returns (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  pass_id uuid not null,
  at timestamptz not null,
  by_user uuid not null references users (id),
  driver_name text,
  counts jsonb not null,
  vehicle_checks boolean[] not null check (array_length(vehicle_checks, 1) = 3),
  photo_key text,
  note text,
  partial boolean not null default false,
  synced_at timestamptz,
  foreign key (org_id, pass_id) references equipment_passes (org_id, id) on delete cascade
);

-- ---------------------------------------------------------------------------------------------
-- Watchlist, requests, alerts, emergency (B4)
-- ---------------------------------------------------------------------------------------------
create table watchlist (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  name text,
  id_hash text,
  id_number_cipher bytea,
  id_number_masked text,
  reason_code text not null check (reason_code in ('banned','failed_id','safety','other')),
  note text,
  created_by uuid not null references users (id),
  created_at timestamptz not null default now(),
  check (name is not null or id_hash is not null),
  check (reason_code <> 'other' or note is not null)
);
create index watchlist_hash_idx on watchlist (org_id, id_hash);

create table requests (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  visit_id uuid,
  host_id uuid references users (id),
  site_id uuid not null,
  visitor_name text not null,
  phone text not null,
  company text not null default '',
  purpose text not null,
  expected_at timestamptz not null,
  requested_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  decided_by uuid references users (id),
  decided_at timestamptz,
  reason text,
  foreign key (org_id, visit_id) references visits (org_id, id),
  foreign key (org_id, site_id) references sites (org_id, id)
);

create table alerts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  type text not null check (type in ('overstay','watchlist','mismatch','emergency','request','unreturned')),
  target_type text not null check (target_type in ('visit','pass','equipment','emergency','requests','watchlist')),
  target_id text,
  title text not null,
  body text not null,
  audience text,                      -- a permission action, or null for everyone
  at timestamptz not null default now(),
  unique (org_id, id)
);
create index alerts_org_at_idx on alerts (org_id, at desc);

create table alert_reads (
  org_id uuid not null,
  alert_id uuid not null,
  user_id uuid not null references users (id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (alert_id, user_id),
  foreign key (org_id, alert_id) references alerts (org_id, id) on delete cascade
);

create table emergency_events (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  started_at timestamptz not null default now(),
  started_by uuid not null references users (id),
  ended_at timestamptz,
  ended_by uuid references users (id),
  unique (org_id, id)
);
create unique index emergency_one_active on emergency_events (org_id) where ended_at is null;

create table roll_call_marks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  event_id uuid not null,
  visit_id uuid not null,
  safe boolean not null,
  marked_by uuid not null references users (id),
  marked_at timestamptz not null,
  synced_at timestamptz,
  foreign key (org_id, event_id) references emergency_events (org_id, id) on delete cascade,
  foreign key (org_id, visit_id) references visits (org_id, id)
);

-- ---------------------------------------------------------------------------------------------
-- Audit log: append-only
-- ---------------------------------------------------------------------------------------------
create table audit_log (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  actor_id uuid not null references users (id),
  action text not null,
  type text not null check (type in ('id_access','passes','admin')),
  target_type text not null,
  target_id text not null,
  summary text not null,
  at timestamptz not null default now()
);
create index audit_org_at_idx on audit_log (org_id, at desc);

-- ---------------------------------------------------------------------------------------------
-- Playbooks: shared, read-only for the app (seeded in B5; org overrides are Phase 2)
-- ---------------------------------------------------------------------------------------------
create table playbooks (
  id uuid primary key default gen_random_uuid(),
  type text not null unique check (type in ('office','hotel','hospital','school','factory','warehouse','residential','events')),
  scenarios jsonb not null default '[]',
  rules jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------
-- Per-account tables (no org_id): account schema
-- ---------------------------------------------------------------------------------------------
create table account.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  revoked_at timestamptz,
  revoked_reason text check (revoked_reason in ('logout','reuse','member_disabled','password_change','password_reset'))
);
create index sessions_user_idx on account.sessions (user_id);

create table account.refresh_tokens (
  token_hash text primary key,
  session_id uuid not null references account.sessions (id) on delete cascade,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  rotated_at timestamptz
);

create table account.password_resets (
  token_hash text primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz
);

create table account.reset_requests (
  id bigint generated always as identity primary key,
  email_hash text not null,
  at timestamptz not null default now()
);
create index reset_requests_email_idx on account.reset_requests (email_hash, at);

create table account.devices (
  token text primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  platform text not null check (platform in ('ios','android','web')),
  created_at timestamptz not null default now()
);

create table account.idempotency_keys (
  scope text not null,                -- the user id, or public:<route> for signed-out routes
  key text not null,
  request_hash text not null,
  status integer not null,
  body bytea,                         -- AES-256-GCM, key derived from the master key
  created_at timestamptz not null default now(),
  primary key (scope, key)
);

-- ---------------------------------------------------------------------------------------------
-- Membership helper for read policies (SECURITY DEFINER: reads memberships without recursion)
-- ---------------------------------------------------------------------------------------------
create function app.is_member(p_org uuid) returns boolean
  language sql stable security definer set search_path = pg_catalog, public
  as $$
    select exists (
      select 1 from public.memberships m
      where m.org_id = p_org and m.user_id = app.current_user_id() and m.active
    )
  $$;

-- ---------------------------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------------------------
alter table users enable row level security;
create policy users_read on users for select to vp_app using (true);
create policy users_signup on users for insert to vp_app with check (true);
create policy users_update_self on users for update to vp_app
  using (id = app.current_user_id()) with check (id = app.current_user_id());

alter table organizations enable row level security;
create policy org_tenant on organizations for all to vp_app
  using (id = app.current_org()) with check (id = app.current_org());
create policy org_member_read on organizations for select to vp_app using (app.is_member(id));

alter table sites enable row level security;
create policy sites_tenant on sites for all to vp_app
  using (org_id = app.current_org()) with check (org_id = app.current_org());
create policy sites_member_read on sites for select to vp_app using (app.is_member(org_id));

alter table memberships enable row level security;
create policy memberships_tenant on memberships for all to vp_app
  using (org_id = app.current_org()) with check (org_id = app.current_org());
create policy memberships_own_read on memberships for select to vp_app using (user_id = app.current_user_id());

alter table join_requests enable row level security;
create policy join_requests_tenant on join_requests for all to vp_app
  using (org_id = app.current_org()) with check (org_id = app.current_org());
create policy join_requests_own_read on join_requests for select to vp_app using (user_id = app.current_user_id());
create policy join_requests_own_insert on join_requests for insert to vp_app
  with check (user_id = app.current_user_id() and status = 'pending');

-- Every other org table: the same tenant policy.
do $$
declare t text;
begin
  foreach t in array array['org_settings','visitors','visits','passes','equipment_passes','equipment_items',
    'equipment_returns','watchlist','requests','alerts','alert_reads','emergency_events','roll_call_marks','audit_log']
  loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy %I on %I for all to vp_app using (org_id = app.current_org()) with check (org_id = app.current_org())', t || '_tenant', t);
  end loop;
end $$;

alter table playbooks enable row level security;
create policy playbooks_read on playbooks for select to vp_app using (true);

alter table account.sessions enable row level security;
create policy sessions_own on account.sessions for all to vp_app using (user_id = app.current_user_id());
alter table account.refresh_tokens enable row level security;
create policy refresh_tokens_own on account.refresh_tokens for all to vp_app using (user_id = app.current_user_id());
alter table account.password_resets enable row level security;
create policy password_resets_own on account.password_resets for all to vp_app using (user_id = app.current_user_id());
alter table account.reset_requests enable row level security;
create policy reset_requests_none on account.reset_requests for all to vp_app using (false);
alter table account.devices enable row level security;
create policy devices_own on account.devices for all to vp_app
  using (user_id = app.current_user_id()) with check (user_id = app.current_user_id());
alter table account.idempotency_keys enable row level security;
create policy idempotency_own on account.idempotency_keys for all to vp_app
  using (scope = app.current_user_id()::text) with check (scope = app.current_user_id()::text);

-- ---------------------------------------------------------------------------------------------
-- Grants. Nothing is granted by default; the password hash and lockout columns are never readable.
-- ---------------------------------------------------------------------------------------------
grant select (id, username, email, phone, name, title, avatar_url, avatar_preset, created_at, updated_at) on users to vp_app;
-- Drizzle names every column in an insert (DEFAULT for unset ones), so these need the grant too.
grant insert (id, username, email, phone, name, title, avatar_url, avatar_preset, password_hash, created_at, updated_at) on users to vp_app;
grant update (name, phone, title, avatar_url, avatar_preset, updated_at) on users to vp_app;

grant select, insert, update on organizations to vp_app;
grant select, insert, update, delete on sites, memberships, join_requests, org_settings,
  visitors, visits, passes, equipment_passes, equipment_items, equipment_returns,
  watchlist, requests, alerts, alert_reads, emergency_events, roll_call_marks to vp_app;
grant select, insert on audit_log to vp_app;     -- append-only: no update, no delete
grant select on playbooks to vp_app;

-- account: devices and idempotency keys by RLS; sessions, refresh tokens and resets only through
-- the functions below.
grant select, insert, delete on account.devices to vp_app;
grant select, insert on account.idempotency_keys to vp_app;

-- ---------------------------------------------------------------------------------------------
-- Account functions (SECURITY DEFINER). The only way the app role reaches sessions, refresh tokens
-- and password resets, and the only way signed-out routes reach anything.
-- ---------------------------------------------------------------------------------------------
create function account.login_lookup(p_username text)
  returns table (user_id uuid, password_hash text, locked_until timestamptz, has_memberships boolean, any_active boolean)
  language sql stable security definer set search_path = pg_catalog, public
  as $$
    select u.id, u.password_hash, u.locked_until,
      exists (select 1 from memberships m where m.user_id = u.id),
      exists (select 1 from memberships m where m.user_id = u.id and m.active)
    from users u where u.username = lower(p_username)
  $$;

-- Counts a wrong password; locks the account at p_max. Returns the lock end, or null.
create function account.login_failed(p_user uuid, p_max integer, p_lock interval)
  returns timestamptz
  language plpgsql security definer set search_path = pg_catalog, public
  as $$
  declare v_until timestamptz;
  begin
    update users set
      failed_logins = failed_logins + 1,
      locked_until = case when failed_logins + 1 >= p_max then now() + p_lock else locked_until end
    where id = p_user
    returning case when failed_logins >= p_max then locked_until end into v_until;
    if v_until is not null then
      update users set failed_logins = 0 where id = p_user;
    end if;
    return v_until;
  end $$;

create function account.login_succeeded(p_user uuid) returns void
  language sql security definer set search_path = pg_catalog, public
  as $$ update users set failed_logins = 0, locked_until = null where id = p_user $$;

-- A new sign-in: a session (token family) and its first refresh token.
create function account.start_session(p_user uuid, p_refresh_hash text, p_expires timestamptz)
  returns uuid
  language plpgsql security definer set search_path = pg_catalog, account
  as $$
  declare v_session uuid;
  begin
    insert into sessions (user_id) values (p_user) returning id into v_session;
    insert into refresh_tokens (token_hash, session_id, user_id, expires_at) values (p_refresh_hash, v_session, p_user, p_expires);
    return v_session;
  end $$;

-- Rotation with reuse detection. outcome: ok | invalid | expired | reused | revoked | member_disabled.
create function account.rotate_refresh(p_old_hash text, p_new_hash text, p_expires timestamptz)
  returns table (outcome text, user_id uuid, session_id uuid)
  language plpgsql security definer set search_path = pg_catalog, account
  as $$
  declare r refresh_tokens%rowtype; s sessions%rowtype;
  begin
    select * into r from refresh_tokens where token_hash = p_old_hash for update;
    if not found then return query select 'invalid', null::uuid, null::uuid; return; end if;
    select * into s from sessions where id = r.session_id for update;
    if s.revoked_at is not null then
      return query select case when s.revoked_reason = 'member_disabled' then 'member_disabled' else 'revoked' end, r.user_id, r.session_id;
      return;
    end if;
    if r.rotated_at is not null then
      -- An old token came back: someone holds a copy. End the whole family.
      update sessions set revoked_at = now(), revoked_reason = 'reuse' where id = r.session_id;
      return query select 'reused', r.user_id, r.session_id; return;
    end if;
    if r.expires_at < now() then return query select 'expired', r.user_id, r.session_id; return; end if;
    update refresh_tokens set rotated_at = now() where token_hash = p_old_hash;
    insert into refresh_tokens (token_hash, session_id, user_id, expires_at) values (p_new_hash, r.session_id, r.user_id, p_expires);
    update sessions set last_used_at = now() where id = r.session_id;
    return query select 'ok', r.user_id, r.session_id;
  end $$;

-- Is this session of the current user live? Returns null when live, else why not.
create function account.session_state(p_session uuid) returns text
  language sql stable security definer set search_path = pg_catalog, account
  as $$
    select case when s.id is null then 'missing' when s.revoked_at is not null then coalesce(s.revoked_reason, 'revoked') end
    from (select 1) one left join sessions s on s.id = p_session and s.user_id = app.current_user_id()
  $$;

create function account.end_my_session(p_session uuid) returns void
  language sql security definer set search_path = pg_catalog, account
  as $$
    update sessions set revoked_at = now(), revoked_reason = 'logout'
    where id = p_session and user_id = app.current_user_id() and revoked_at is null
  $$;

-- Ends every session of a user. Allowed for yourself, or for an active admin of the current
-- organization acting on one of its members (turning access off).
create function account.revoke_user_sessions(p_user uuid, p_reason text, p_except uuid default null) returns integer
  language plpgsql security definer set search_path = pg_catalog, public, account
  as $$
  declare v_count integer;
  begin
    if p_user is distinct from app.current_user_id() and not (
      exists (select 1 from memberships m where m.org_id = app.current_org() and m.user_id = app.current_user_id() and m.role = 'admin' and m.active)
      and exists (select 1 from memberships m where m.org_id = app.current_org() and m.user_id = p_user)
    ) then
      raise exception 'not allowed to revoke sessions of this user' using errcode = '42501';
    end if;
    update account.sessions set revoked_at = now(), revoked_reason = p_reason
    where user_id = p_user and revoked_at is null and id is distinct from p_except;
    get diagnostics v_count = row_count;
    return v_count;
  end $$;

create function account.my_password_hash() returns text
  language sql stable security definer set search_path = pg_catalog, public
  as $$ select password_hash from users where id = app.current_user_id() $$;

create function account.set_my_password(p_hash text) returns void
  language sql security definer set search_path = pg_catalog, public
  as $$ update users set password_hash = p_hash, updated_at = now() where id = app.current_user_id() $$;

-- Forgot password. Returns rate_limited, sent (a reset row was made) or no_account.
create function account.request_password_reset(p_email text, p_email_hash text, p_token_hash text,
  p_expires timestamptz, p_window interval, p_max integer) returns text
  language plpgsql security definer set search_path = pg_catalog, public, account
  as $$
  declare v_user uuid;
  begin
    perform pg_advisory_xact_lock(hashtext(p_email_hash));
    if (select count(*) from account.reset_requests where email_hash = p_email_hash and at > now() - p_window) >= p_max then
      return 'rate_limited';
    end if;
    insert into account.reset_requests (email_hash) values (p_email_hash);
    select id into v_user from public.users where email = lower(p_email);
    if v_user is null then return 'no_account'; end if;
    insert into account.password_resets (token_hash, user_id, expires_at) values (p_token_hash, v_user, p_expires);
    return 'sent';
  end $$;

-- Reset with a token: once, before it expires. Clears the lockout and ends every session.
create function account.reset_password(p_token_hash text, p_new_hash text) returns boolean
  language plpgsql security definer set search_path = pg_catalog, public, account
  as $$
  declare v_user uuid;
  begin
    select user_id into v_user from account.password_resets
    where token_hash = p_token_hash and used_at is null and expires_at > now() for update;
    if v_user is null then return false; end if;
    update public.users set password_hash = p_new_hash, failed_logins = 0, locked_until = null, updated_at = now() where id = v_user;
    update account.password_resets set used_at = now() where user_id = v_user and used_at is null;
    update account.sessions set revoked_at = now(), revoked_reason = 'password_reset' where user_id = v_user and revoked_at is null;
    return true;
  end $$;

-- Idempotency for signed-out routes: the scope must be public:<route>.
create function account.idem_get_public(p_scope text, p_key text)
  returns table (request_hash text, status integer, body bytea)
  language sql stable security definer set search_path = pg_catalog, account
  as $$ select request_hash, status, body from idempotency_keys where scope = p_scope and key = p_key and p_scope like 'public:%' $$;

create function account.idem_put_public(p_scope text, p_key text, p_request_hash text, p_status integer, p_body bytea) returns void
  language plpgsql security definer set search_path = pg_catalog, account
  as $$
  begin
    if p_scope not like 'public:%' then raise exception 'public scope only' using errcode = '42501'; end if;
    insert into idempotency_keys (scope, key, request_hash, status, body) values (p_scope, p_key, p_request_hash, p_status, p_body)
    on conflict do nothing;
  end $$;

-- Join with a code: the organization behind a code, without being a member.
create function app.org_by_code(p_code text) returns table (id uuid, name text)
  language sql stable security definer set search_path = pg_catalog, public
  as $$ select id, name from organizations where upper(code) = upper(trim(p_code)) $$;

-- The name of an organization the caller asked to join (their join request list), or belongs to.
create function app.org_name(p_org uuid) returns text
  language sql stable security definer set search_path = pg_catalog, public
  as $$
    select o.name from organizations o
    where o.id = p_org and (
      app.is_member(o.id)
      or exists (select 1 from join_requests j where j.org_id = o.id and j.user_id = app.current_user_id())
    )
  $$;

-- Functions are executable by PUBLIC by default: take that away, then grant to the app role.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname in ('app', 'account')
  loop
    execute format('revoke all on function %s from public', f.sig);
    execute format('grant execute on function %s to vp_app', f.sig);
  end loop;
end $$;

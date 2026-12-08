-- VisitorPro schema, migration 0004 (B7): the outbox and the worker's role.
--
-- Requests write what must go out (a message to a visitor, a push to members, a live event) to the
-- outbox in their own transaction, so a request that rolls back sends nothing. The worker
-- (vp_worker) delivers the rows and deletes them. The API role may only insert rows of its own
-- organization; it can never read the outbox back. Push rows name roles, not device tokens: the
-- worker looks the tokens up when it sends.
--
-- vp_worker has no tenant rights of its own (NOINHERIT): it lists organizations and push targets
-- through the functions below, and does tenant work after SET LOCAL ROLE vp_app with app.org_id set,
-- under the same row-level security as the API.

create table outbox (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (id) on delete cascade,
  kind text not null check (kind in ('message', 'push', 'event')),
  -- message: whatsapp, sms or email; event: the event type (onsite.count, alert.new, request.new).
  channel text,
  -- message: the phone number or email address.
  recipient text,
  -- push: the roles it is for (null: every member).
  roles text[],
  title text,
  body text not null default '',
  data jsonb not null default '{}',
  -- message: the pass whose delivered_via follows a WhatsApp-to-SMS fallback.
  pass_id uuid,
  attempts integer not null default 0,
  next_at timestamptz not null default now(),
  locked_until timestamptz,
  last_error text,
  failed_at timestamptz,
  created_at timestamptz not null default now(),
  check (kind <> 'message' or (channel in ('whatsapp', 'sms', 'email') and recipient is not null))
);
create index outbox_due_idx on outbox (next_at) where failed_at is null;

alter table outbox enable row level security;
create policy outbox_app_insert on outbox for insert to vp_app with check (org_id = app.current_org());
create policy outbox_worker on outbox for all to vp_worker using (true) with check (true);
grant insert on outbox to vp_app;
grant select, insert, update, delete on outbox to vp_worker;

create schema worker;
revoke all on schema worker from public;
grant usage on schema worker to vp_worker;

-- Every organization, for the scheduled sweeps (each then runs inside that organization).
create function worker.org_ids() returns setof uuid
  language sql stable security definer set search_path = pg_catalog, public
  as $$ select id from public.organizations order by id $$;

-- The phones of an organization's active members with one of these roles (every role when null).
create function worker.push_targets(p_org uuid, p_roles text[]) returns table (user_id uuid, token text)
  language sql stable security definer set search_path = pg_catalog, public
  as $$
    select d.user_id, d.token
    from account.devices d
    join public.memberships m on m.user_id = d.user_id
    where m.org_id = p_org and m.active and (p_roles is null or m.role = any (p_roles))
  $$;

-- A token the push service says is no longer registered.
create function worker.forget_device(p_token text) returns void
  language sql security definer set search_path = pg_catalog, public
  as $$ delete from account.devices where token = p_token $$;

revoke all on function worker.org_ids() from public;
revoke all on function worker.push_targets(uuid, text[]) from public;
revoke all on function worker.forget_device(text) from public;
grant execute on function worker.org_ids() to vp_worker;
grant execute on function worker.push_targets(uuid, text[]) to vp_worker;
grant execute on function worker.forget_device(text) to vp_worker;

-- ---------------------------------------------------------------------------------------------
-- Live events (the WebSocket, contract section 13), written by triggers so every path that adds a
-- request, raises an alert or changes who is on site sends one, in the same transaction. They run
-- as the caller (security invoker), under its row-level security.
-- ---------------------------------------------------------------------------------------------
create function app.event_onsite_count() returns trigger
  language plpgsql
  as $$
  begin
    insert into outbox (org_id, kind, channel, data)
    select new.org_id, 'event', 'onsite.count',
           jsonb_build_object('count', (select count(*) from visits v where v.org_id = new.org_id and v.status = 'on_site'));
    return null;
  end $$;

create trigger visits_onsite_count_ins after insert on visits
  for each row when (new.status = 'on_site') execute function app.event_onsite_count();
create trigger visits_onsite_count_upd after update of status on visits
  for each row when (old.status is distinct from new.status and 'on_site' in (old.status, new.status))
  execute function app.event_onsite_count();

create function app.event_request_new() returns trigger
  language plpgsql
  as $$
  begin
    insert into outbox (org_id, kind, channel, data)
    values (new.org_id, 'event', 'request.new', jsonb_build_object('requestId', new.id, 'audience', 'request.decide'));
    return null;
  end $$;

create trigger requests_new after insert on requests
  for each row when (new.status = 'pending') execute function app.event_request_new();

create function app.event_alert_new() returns trigger
  language plpgsql
  as $$
  begin
    insert into outbox (org_id, kind, channel, data)
    values (new.org_id, 'event', 'alert.new',
            jsonb_build_object('alertId', new.id, 'type', new.type, 'title', new.title, 'audience', new.audience));
    return null;
  end $$;

create trigger alerts_new after insert on alerts for each row execute function app.event_alert_new();

-- ---------------------------------------------------------------------------------------------
-- ID image retention (organizations.retention_days): the worker deletes the object and marks the
-- upload purged; the visitor no longer points at it.
-- ---------------------------------------------------------------------------------------------
alter table uploads add column purged_at timestamptz;
grant update (purged_at) on uploads to vp_app;
create index uploads_id_retention_idx on uploads (org_id, created_at) where purpose = 'id_image' and purged_at is null;

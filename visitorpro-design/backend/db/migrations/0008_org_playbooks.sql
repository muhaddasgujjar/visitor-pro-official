-- VisitorPro schema, migration 0008 (W5): an organization's own playbook.
--
-- The nine type playbooks (table playbooks) stay read-only. An admin can change what the app offers
-- for their organization: visitor purposes, equipment purposes, house rules and scenarios. The edit
-- is kept for the type it was made on (base_type): after the organization changes type, the new
-- type's defaults apply until someone edits again. Deleting the row goes back to the defaults.

create table org_playbooks (
  org_id uuid primary key references organizations (id) on delete cascade,
  base_type text not null,
  purposes jsonb not null,
  equipment_purposes jsonb not null,
  rules jsonb not null,
  scenarios jsonb not null,
  updated_by uuid references users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table org_playbooks enable row level security;
create policy org_playbooks_tenant on org_playbooks for all to vp_app
  using (org_id = app.current_org()) with check (org_id = app.current_org());
grant select, insert, update, delete on org_playbooks to vp_app;

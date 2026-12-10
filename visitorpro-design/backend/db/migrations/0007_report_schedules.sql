-- VisitorPro schema, migration 0007 (W4): scheduled report emails.
--
-- One row per organization and range. The worker sends each enabled schedule when next_run_at has
-- passed: the report of the period that just closed, as a PDF, to the recipients who are still
-- active admins (reports are admin-only). Recipients are members, never free-typed addresses, so the
-- feature cannot be used to mail strangers.

create table report_schedules (
  org_id uuid not null references organizations (id) on delete cascade,
  range text not null check (range in ('daily', 'weekly', 'monthly')),
  enabled boolean not null default false,
  recipients uuid[] not null default '{}' check (cardinality(recipients) <= 10),
  next_run_at timestamptz,
  last_sent_at timestamptz,
  updated_by uuid references users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (org_id, range),
  check (not enabled or next_run_at is not null)
);
create index report_schedules_due_idx on report_schedules (next_run_at) where enabled;

alter table report_schedules enable row level security;
create policy report_schedules_tenant on report_schedules for all to vp_app
  using (org_id = app.current_org()) with check (org_id = app.current_org());
grant select, insert, update on report_schedules to vp_app;

-- VisitorPro schema, migration 0003 (B5): equipment passes and the playbook seed.
--
-- The equipment tables came with 0000 (org_id, row-level security, composite foreign keys to the
-- pass, grants). This adds what the routes need: a per-organization number counter, item order, and
-- indexes for the list, the visit's open pass and the history.

-- Equipment pass numbers (EQ-1001, …) per organization, next to pass numbers.
alter table org_counters drop constraint org_counters_name_check;
alter table org_counters add constraint org_counters_name_check check (name in ('pass', 'equipment'));

-- Items keep the order they were entered in.
alter table equipment_items add column position integer not null default 0;

create index equipment_passes_created_idx on equipment_passes (org_id, created_at desc);
create index equipment_passes_visit_idx on equipment_passes (org_id, visit_id) where visit_id is not null;
create index equipment_items_pass_idx on equipment_items (org_id, pass_id, position);
create index equipment_returns_pass_idx on equipment_returns (org_id, pass_id, at);

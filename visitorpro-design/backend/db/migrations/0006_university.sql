-- VisitorPro schema, migration 0006: University as a ninth organization type.
-- Its playbook row comes from db/playbooks.json through the seed, like the other eight.

alter table organizations drop constraint organizations_type_check;
alter table organizations add constraint organizations_type_check
  check (type in ('office','hotel','hospital','school','university','factory','warehouse','residential','events'));

alter table playbooks drop constraint playbooks_type_check;
alter table playbooks add constraint playbooks_type_check
  check (type in ('office','hotel','hospital','school','university','factory','warehouse','residential','events'));

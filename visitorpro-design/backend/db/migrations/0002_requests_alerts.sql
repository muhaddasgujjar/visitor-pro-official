-- VisitorPro schema, migration 0002 (B4): requests, alerts and push devices, emergency roll call.
--
-- Same rules as 0000: the app role vp_app gets only what is granted here. Other users' push tokens
-- stay behind row-level security; the two functions below are the only way past it, and each is
-- narrow: one moves a token to the caller, the other lists tokens of the current organization's
-- active members for a push, and only to an active member of that organization.

-- A visitor request names whom they are visiting; it may be a desk ("Store office"), not a member.
alter table requests add column host_name text not null default '';
create index requests_pending_idx on requests (org_id, expected_at) where status = 'pending';

-- The latest mark by time wins (an offline mark synced late does not undo a newer one).
create index roll_call_marks_latest_idx on roll_call_marks (org_id, event_id, visit_id, marked_at desc);

create index alert_reads_user_idx on alert_reads (user_id, alert_id);

-- A push token belongs to one account at a time: the phone changed hands, or someone else signed in.
create function account.register_device(p_token text, p_platform text) returns void
  language plpgsql security definer set search_path = pg_catalog, public
  as $$
  begin
    if app.current_user_id() is null then
      raise exception 'no user' using errcode = '42501';
    end if;
    insert into account.devices (token, user_id, platform) values (p_token, app.current_user_id(), p_platform)
    on conflict (token) do update set user_id = excluded.user_id, platform = excluded.platform, created_at = now();
  end
  $$;

-- Push targets in the current organization: active members with one of these roles (all when null).
-- Empty unless the caller is an active member of that organization.
create function account.org_push_targets(p_roles text[]) returns table (user_id uuid, token text, platform text)
  language sql stable security definer set search_path = pg_catalog, public
  as $$
    select d.user_id, d.token, d.platform
    from account.devices d
    join public.memberships m on m.user_id = d.user_id
    where m.org_id = app.current_org() and m.active
      and (p_roles is null or m.role = any (p_roles))
      and app.is_member(app.current_org())
  $$;

revoke all on function account.register_device(text, text) from public;
revoke all on function account.org_push_targets(text[]) from public;
grant execute on function account.register_device(text, text) to vp_app;
grant execute on function account.org_push_targets(text[]) to vp_app;

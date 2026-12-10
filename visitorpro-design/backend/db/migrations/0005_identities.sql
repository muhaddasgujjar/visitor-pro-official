-- VisitorPro schema, migration 0005: sign-in with Google.
--
-- An identity is a provider's account (Google's "sub") linked to one VisitorPro user. The API finds
-- the user for an identity before anyone is signed in, so it does that through a security-definer
-- function, like login_lookup. Signing in with Google never takes over an existing account by its
-- email: the owner links Google from their profile while signed in (link_identity).

create table account.identities (
  provider text not null check (provider in ('google')),
  subject text not null check (length(subject) between 1 and 255),
  user_id uuid not null references users (id) on delete cascade,
  email text,
  created_at timestamptz not null default now(),
  primary key (provider, subject)
);
create index identities_user_idx on account.identities (user_id);

alter table account.identities enable row level security;
create policy identities_own on account.identities for select to vp_app using (user_id = app.current_user_id());
grant select on account.identities to vp_app;

-- The account linked to a provider identity, with the same membership flags as login_lookup.
create function account.identity_lookup(p_provider text, p_subject text)
  returns table (user_id uuid, has_memberships boolean, any_active boolean)
  language sql stable security definer set search_path = pg_catalog, public, account
  as $$
    select u.id,
      exists (select 1 from memberships m where m.user_id = u.id),
      exists (select 1 from memberships m where m.user_id = u.id and m.active)
    from account.identities i join users u on u.id = i.user_id
    where i.provider = p_provider and i.subject = p_subject
  $$;

-- Whether an account already uses this email (a new Google account must not take it over).
create function account.email_in_use(p_email text) returns boolean
  language sql stable security definer set search_path = pg_catalog, public
  as $$ select exists (select 1 from users where email = lower(p_email)) $$;

-- Links an identity to a user. True when it is now linked to that user (also when it already was);
-- false when it belongs to another account.
create function account.link_identity(p_user uuid, p_provider text, p_subject text, p_email text) returns boolean
  language plpgsql security definer set search_path = pg_catalog, account
  as $$
  begin
    insert into account.identities (provider, subject, user_id, email)
    values (p_provider, p_subject, p_user, lower(p_email))
    on conflict (provider, subject) do nothing;
    return exists (select 1 from account.identities where provider = p_provider and subject = p_subject and user_id = p_user);
  end
  $$;

revoke all on function account.identity_lookup(text, text) from public;
revoke all on function account.email_in_use(text) from public;
revoke all on function account.link_identity(uuid, text, text, text) from public;
grant execute on function account.identity_lookup(text, text) to vp_app;
grant execute on function account.email_in_use(text) to vp_app;
grant execute on function account.link_identity(uuid, text, text, text) to vp_app;

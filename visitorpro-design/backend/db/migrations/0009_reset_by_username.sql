-- VisitorPro schema, migration 0009: forgot password by username.
--
-- People sign in with a username, so the forgot-password form takes a username or an email. For a
-- username the API looks up the account's email here, then goes through request_password_reset as
-- before (same limit per email, same "always accepted" answer). Signed-out routes reach users only
-- through account functions, so this is one too.

create function account.email_for_username(p_username text) returns text
  language sql stable security definer set search_path = pg_catalog, public
  as $$
    select u.email from users u where u.username = lower(p_username)
  $$;

revoke all on function account.email_for_username(text) from public;
grant execute on function account.email_for_username(text) to vp_app;

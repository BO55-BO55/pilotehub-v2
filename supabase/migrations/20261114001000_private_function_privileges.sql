-- Hardening: functions in the `private` schema are not executable by PUBLIC.
--
-- The foundation migration ran `alter default privileges in schema private revoke execute
-- on functions from public`. That statement has no effect: PostgreSQL's built-in default
-- (EXECUTE granted to PUBLIC) cannot be revoked per schema, so every function created in
-- `private` was executable by every role. `private` is not exposed through the Data API, so
-- clients could not reach these functions, but privileges must not depend on that setting.
--
-- After this migration:
--   * Only the helpers that RLS and Storage policies evaluate AS THE REQUESTING ROLE are
--     executable by anon, authenticated and service_role.
--   * Trigger functions (set_updated_at, forbid_change, audit_row_change, handle_new_user,
--     check_document_taxonomy) are executable by nobody but their owner. PostgreSQL does not
--     check EXECUTE when a trigger fires, only when the trigger is created.
--   * private.audit and private.require_admin are callable only by their owner, i.e. from the
--     SECURITY DEFINER functions in `public`, which run as that owner.
--
-- A function added to `private` later must revoke EXECUTE from public in its own migration;
-- supabase/tests/020_privileges.sql fails when one does not.

revoke execute on all functions in schema private from public, anon, authenticated, service_role;

grant execute on function
  private.immutable_unaccent(text),
  private.current_app_role(),
  private.is_admin(),
  private.is_active_user(),
  private.is_listed_professor(uuid),
  private.path_uuid(text)
to anon, authenticated, service_role;

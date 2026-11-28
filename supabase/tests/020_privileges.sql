-- Function privilege tests: which roles may EXECUTE which functions, and proof that
-- triggers, policies and administrative operations still work with those privileges.
-- Runs after 010_security.sql but uses its own accounts.
\set ON_ERROR_STOP 1
\set padmin  '30000000-0000-4000-8000-000000000001'
\set pstud   '30000000-0000-4000-8000-000000000002'
\set pauth   '30000000-0000-4000-8000-000000000003'

-- ---------------------------------------------------------------------------
\echo '# Private schema: EXECUTE privileges'
create temporary table expected_private_helpers (fn regprocedure primary key);
insert into expected_private_helpers values
  ('private.immutable_unaccent(text)'), ('private.current_app_role()'), ('private.is_admin()'),
  ('private.is_active_user()'), ('private.is_listed_professor(uuid)'), ('private.path_uuid(text)'),
  ('private.document_id_for_object(text, text)');
grant select on expected_private_helpers to anon, authenticated, service_role;

select tests.ok(not exists (
    select 1 from pg_proc p
    where p.pronamespace = 'private'::regnamespace
      and (p.proacl is null or exists (select 1 from aclexplode(p.proacl) a where a.grantee = 0))
  ), 'no function in private is executable by PUBLIC');

select tests.ok((
    select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text) from pg_proc p
    where p.pronamespace = 'private'::regnamespace and has_function_privilege('anon', p.oid, 'execute')
  ) = (select array_agg(fn::text order by fn::text) from expected_private_helpers),
  'anon can execute exactly the seven policy helpers in private');
select tests.ok((
    select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text) from pg_proc p
    where p.pronamespace = 'private'::regnamespace and has_function_privilege('authenticated', p.oid, 'execute')
  ) = (select array_agg(fn::text order by fn::text) from expected_private_helpers),
  'authenticated can execute exactly the seven policy helpers in private');
select tests.ok((
    select array_agg(p.oid::regprocedure::text order by p.oid::regprocedure::text) from pg_proc p
    where p.pronamespace = 'private'::regnamespace and has_function_privilege('service_role', p.oid, 'execute')
  ) = (select array_agg(fn::text order by fn::text) from expected_private_helpers),
  'service_role can execute exactly the seven policy helpers in private');

select tests.ok(not exists (
    select 1 from pg_proc p
    where p.pronamespace = 'private'::regnamespace and p.prorettype = 'trigger'::regtype
      and (has_function_privilege('anon', p.oid, 'execute')
        or has_function_privilege('authenticated', p.oid, 'execute')
        or has_function_privilege('service_role', p.oid, 'execute'))
  ) and (select count(*) from pg_proc where pronamespace = 'private'::regnamespace and prorettype = 'trigger'::regtype) = 8,
  'the eight private trigger functions (incl. check_profile_section) are executable by no client role');
select tests.ok(not has_function_privilege('anon', 'private.audit(text, text, text, jsonb)', 'execute')
    and not has_function_privilege('authenticated', 'private.audit(text, text, text, jsonb)', 'execute')
    and not has_function_privilege('service_role', 'private.audit(text, text, text, jsonb)', 'execute'),
  'private.audit is executable by no client role');
select tests.ok(not has_function_privilege('anon', 'private.require_admin()', 'execute')
    and not has_function_privilege('authenticated', 'private.require_admin()', 'execute')
    and not has_function_privilege('service_role', 'private.require_admin()', 'execute'),
  'private.require_admin is executable by no client role');

select tests.ok(not exists (
    select 1 from pg_proc p
    where p.pronamespace in ('private'::regnamespace, 'public'::regnamespace) and p.prosecdef
      and not ('search_path=""' = any (coalesce(p.proconfig, '{}')))
  ), 'every SECURITY DEFINER function in public and private pins an empty search_path');

-- ---------------------------------------------------------------------------
\echo '# Public schema: EXECUTE privileges'
select tests.ok(not exists (
    select 1 from pg_proc p
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where p.pronamespace = 'public'::regnamespace and d.objid is null and not p.prosecdef
  ), 'every application function in public is SECURITY DEFINER');
select tests.ok((
    select array_agg(p.proname::text order by p.proname::text) from pg_proc p
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where p.pronamespace = 'public'::regnamespace and d.objid is null and has_function_privilege('anon', p.oid, 'execute')
  ) = array['can_read_document_file', 'document_access', 'get_document_file', 'platform_figures',
          'record_document_event', 'search_documents'],
  'visitors can execute only the six public read/event functions');
select tests.ok((
    select array_agg(p.proname::text order by p.proname::text) from pg_proc p
    left join pg_depend d on d.objid = p.oid and d.deptype = 'e'
    where p.pronamespace = 'public'::regnamespace and d.objid is null and not has_function_privilege('authenticated', p.oid, 'execute')
  ) = array['attach_document_file'],
  'signed-in users can execute every public function except attach_document_file (server only)');
select tests.ok((
    select count(*) from pg_proc p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
      and not has_function_privilege('anon', p.oid, 'execute')
  ) = 10, 'the ten admin functions are not executable by visitors');

-- ---------------------------------------------------------------------------
\echo '# Triggers still fire without EXECUTE privilege'
insert into auth.users (id, email, raw_user_meta_data) values
  (:'padmin', 'priv-admin@example.test', '{"display_name":"Priv Admin"}'),
  (:'pstud', 'priv-student@example.test', '{"display_name":"Priv Student"}');
select tests.ok((select count(*) from public.profiles where id in (:'padmin', :'pstud')) = 2,
  'handle_new_user still creates profiles for new auth users');
update public.profiles set role = 'admin' where id = :'padmin';

-- The auth service inserts users as its own role, not as the function owner. Simulate a
-- non-owner role with INSERT on auth.users and no EXECUTE on the trigger function.
do $$
begin
  if has_table_privilege(current_user, 'auth.users', 'INSERT WITH GRANT OPTION') then
    create role pilotehub_test_auth nologin noinherit;
    grant usage on schema auth to pilotehub_test_auth;
    grant insert on auth.users to pilotehub_test_auth;
    perform tests.ok(not has_function_privilege('pilotehub_test_auth', 'private.handle_new_user()', 'execute'),
      'a simulated auth service role has no EXECUTE on handle_new_user');
    set local role pilotehub_test_auth;
    insert into auth.users (id, email, raw_user_meta_data)
      values ('30000000-0000-4000-8000-000000000003', 'priv-auth@example.test', '{"display_name":"Via Auth"}');
    reset role;
    perform tests.ok(exists (select 1 from public.profiles where id = '30000000-0000-4000-8000-000000000003'),
      'handle_new_user fires for an auth user inserted by a non-owner role');
  else
    perform tests.skip('non-owner auth insert: this role cannot grant INSERT on auth.users (checked in the local suite)');
  end if;
end;
$$;

select tests.claims_for(:'pstud');
set role authenticated;
select tests.throws('select private.audit(''x'', ''y'', ''z'', ''{}''::jsonb)', '42501',
  'signed-in users cannot call private.audit');
select tests.throws('select private.handle_new_user()', '42501',
  'signed-in users cannot call a trigger function directly');
select tests.ok(private.is_admin() = false and private.is_active_user(), 'policy helpers answer for a student');
-- profiles has a BEFORE UPDATE trigger (set_updated_at) the student cannot EXECUTE directly.
update public.profiles set display_name = 'Priv Student 2' where id = :'pstud';
select tests.ok((select display_name from public.profiles where id = :'pstud') = 'Priv Student 2',
  'updates by signed-in users succeed through the set_updated_at trigger');
select tests.throws(format('select public.admin_set_account_status(%L, %L, %L)', :'padmin', 'suspended', 'x'), '42501',
  'a student still cannot call admin functions');
reset role;

select tests.claims_for(:'padmin');
set role authenticated;
select tests.ok(private.is_admin(), 'policy helpers answer for an administrator');
select public.admin_set_account_status(:'pstud', 'suspended', 'privilege test');
insert into public.subjects (code, slug, name_en, name_fr, name_ar) values ('priv_subject', 'priv-subject', 'P', 'P', 'P');
reset role;
select tests.ok((select status from public.profiles where id = :'pstud') = 'suspended',
  'admin functions still work (require_admin runs inside SECURITY DEFINER)');
select tests.ok(exists (select 1 from public.audit_log where action = 'user.status_changed'
    and actor_id = :'padmin' and target_id = :'pstud'),
  'the audit entry names the acting administrator');
select tests.ok(exists (select 1 from public.audit_log where target_type = 'subjects'
    and actor_id = :'padmin' and metadata::text like '%priv_subject%'),
  'audit_row_change fires for a taxonomy write made by a signed-in administrator');
select tests.throws('update public.audit_log set action = ''tampered''', '42501',
  'forbid_change still protects the audit log');

select tests.claims_for(null);
set role anon;
select tests.ok(private.immutable_unaccent('Élève') = 'Eleve' and private.is_admin() = false
    and private.path_uuid('not-a-uuid/x.pdf') is null,
  'visitors can still evaluate the policy helpers');
select tests.ok(tests.rows('select 1 from public.subjects where code = ''priv_subject''') = 1,
  'visitors still read the taxonomy through RLS');
reset role;

\echo '# done'

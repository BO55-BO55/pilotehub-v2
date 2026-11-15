-- Test helpers (local test database only).
create schema tests;
grant usage on schema tests to anon, authenticated, service_role;

-- Impersonation: set the JWT claims Supabase would set for a request.
create function tests.claims_for(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    case when p_user is null then '{"role":"anon"}'
         else json_build_object('sub', p_user, 'role', 'authenticated')::text end,
    false)
$$;

create function tests.ok(p_condition boolean, p_description text) returns void language plpgsql as $$
begin
  if p_condition is distinct from true then
    raise exception 'not ok - %', p_description;
  end if;
  raise notice 'ok - %', p_description;
end;
$$;

create function tests.skip(p_description text) returns void language plpgsql as $$
begin
  raise notice 'skip - %', p_description;
end;
$$;

-- Runs p_sql and checks it fails with SQLSTATE p_state (or any error when p_state is null).
create function tests.throws(p_sql text, p_state text, p_description text) returns void language plpgsql as $$
declare
  v_state text;
begin
  begin
    execute p_sql;
  exception when others then
    v_state := sqlstate;
  end;
  if v_state is null then
    raise exception 'not ok - % (no error raised)', p_description;
  elsif p_state is not null and v_state <> p_state then
    raise exception 'not ok - % (expected %, got %)', p_description, p_state, v_state;
  end if;
  raise notice 'ok - %', p_description;
end;
$$;

-- Counts rows returned by p_sql as the current role.
create function tests.rows(p_sql text) returns bigint language plpgsql as $$
declare
  v bigint;
begin
  execute format('select count(*) from (%s) q', p_sql) into v;
  return v;
end;
$$;

grant execute on all functions in schema tests to anon, authenticated, service_role;
-- Test scratch table for ids shared between steps (readable by every role).
create table tests.ids (name text primary key, id uuid not null);
grant select on tests.ids to anon, authenticated, service_role;
create function tests.id(p_name text) returns uuid language sql stable as $$ select id from tests.ids where name = p_name $$;
grant execute on function tests.id(text) to anon, authenticated, service_role;

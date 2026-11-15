#!/usr/bin/env node
// Builds ONE SQL script that runs the database security tests against a real Supabase
// project without leaving any trace:
//
//   * everything runs inside a single transaction opened with an explicit BEGIN;
//   * the script always ends by raising an exception (carrying the pass/skip summary),
//     so the transaction is rolled back whether the tests pass or fail;
//   * a failing assertion aborts immediately with "not ok - …".
//
// psql meta-commands used by the local runner (\set, \echo) are expanded or dropped.
// Usage: node scripts/live-test-bundle.mjs > /tmp/live-tests.sql
// Run the output in the Supabase SQL editor (or via the MCP execute_sql tool) on a
// DEVELOPMENT project only.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const testsDir = join(root, "supabase/tests");

function expand(sql) {
  const vars = new Map();
  const out = [];
  for (const line of sql.split("\n")) {
    const set = line.match(/^\\set\s+(\w+)\s+'([^']*)'\s*$/);
    if (set) {
      vars.set(set[1], set[2]);
      continue;
    }
    if (/^\\(set|echo)\b/.test(line)) continue;
    if (line.startsWith("\\")) throw new Error(`Unsupported psql command: ${line}`);
    out.push(
      line.replace(/:'(\w+)'/g, (_, name) => {
        if (!vars.has(name)) throw new Error(`Unknown psql variable :'${name}'`);
        return `'${vars.get(name)}'`;
      }),
    );
  }
  return out.join("\n");
}

const helpers = readFileSync(join(testsDir, "stubs/test_helpers.sql"), "utf8");
const recording = `
-- Live run: record every result so the summary can be reported after rollback.
create table tests.results (kind text not null, description text not null);
grant insert, select on tests.results to anon, authenticated, service_role;

create or replace function tests.ok(p_condition boolean, p_description text) returns void language plpgsql as $$
begin
  if p_condition is distinct from true then
    raise exception 'not ok - %', p_description;
  end if;
  insert into tests.results values ('ok', p_description);
end;
$$;

create or replace function tests.skip(p_description text) returns void language plpgsql as $$
begin
  insert into tests.results values ('skip', p_description);
end;
$$;

create or replace function tests.throws(p_sql text, p_state text, p_description text) returns void language plpgsql as $$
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
  insert into tests.results values ('ok', p_description);
end;
$$;
grant execute on all functions in schema tests to anon, authenticated, service_role;
`;

const testFiles = readdirSync(testsDir).filter((f) => f.endsWith(".sql")).sort();
const parts = [
  "begin;",
  "set local statement_timeout = '120s';",
  helpers,
  recording,
  ...testFiles.map((f) => `-- ===== ${f} =====\n${expand(readFileSync(join(testsDir, f), "utf8"))}`),
  `reset role;
do $$
declare
  v_ok int;
  v_skip int;
  v_skipped text;
begin
  select count(*) filter (where kind = 'ok'), count(*) filter (where kind = 'skip'),
         string_agg(description, '; ') filter (where kind = 'skip')
    into v_ok, v_skip, v_skipped from tests.results;
  raise exception 'LIVE RUN COMPLETE (rolled back): % passed, 0 failed, % skipped%',
    v_ok, v_skip, coalesce(' [' || v_skipped || ']', '');
end;
$$;`,
];
process.stdout.write(parts.join("\n\n") + "\n");

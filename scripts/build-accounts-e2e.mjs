// Builds the copy of the site used by tests/e2e/accounts.e2e.test.ts (`npm run test:e2e` runs it).
//
// That build is connected to a FAKE Supabase (http://supabase.fixture.test), answered inside the server
// process by tests/e2e/fixtures/accounts-fixture.cjs: sign-up, sign-in, e-mail links and profiles
// never reach a real project. Accounts are switched on for that fake project only
// (STUDENT_ACCOUNTS_PROJECT_REF), and the build goes to .next/accounts-e2e (next.config.ts), so the
// normal build in .next is left as it is. These values override .env.local for this build only.
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const fixture = join(root, "tests/e2e/fixtures/accounts-fixture.cjs").split("\\").join("/");

export const ACCOUNTS_E2E_ENV = {
  PILOTEHUB_ACCOUNTS_E2E: "1",
  NEXT_PUBLIC_SUPABASE_URL: "http://supabase.fixture.test",
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture_not_a_real_key",
  STUDENT_ACCOUNTS_PROJECT_REF: "supabase.fixture.test",
  SUPABASE_SECRET_KEY: "",
};

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = spawnSync(process.execPath, [join(root, "node_modules/next/dist/bin/next"), "build"], {
    cwd: root,
    stdio: "inherit",
    // Prerendered catalogue pages read the fixture too.
    env: { ...process.env, ...ACCOUNTS_E2E_ENV, NODE_OPTIONS: `--require "${fixture}"` },
  });
  process.exit(result.status ?? 1);
}

# Student accounts

Students can create an account, choose their grade (and their section in a grade that has one), and
the catalogue then opens on that choice. **Accounts do not make anything private**: courses, exercises,
exams and their PDFs stay public, with or without an account (`catalogue.open_access` stays `true`).
There are no professor or administrator screens.

**State on 2026-11-28: on only in the Previews of `feature/student-site-and-local-uploader`, against
the isolated staging project `pilotehub-v2-staging` (ref `dvcnevchxirxgwlwwewp`). Off in Production**
and in every other branch's Preview, which read the shared project `pilotehub-v2-dev` (sign-ups there
are closed; see the end of this page). The accounts migration is applied to staging only. Accounts are
being tested, not launched.

## What exists

| Piece | Where |
| --- | --- |
| Sign up, sign in, sign out, password reset (Supabase Auth, e-mail + password) | `/{fr,en}/sign-up`, `/sign-in`, `/forgot-password`, `/reset-password`; actions in `src/lib/accounts/actions.ts` |
| Links in Auth e-mails come back here (confirmation, reset) | `/{fr,en}/auth/confirm` (`src/app/[locale]/auth/confirm/route.ts`) |
| Onboarding: grade, then a section **only** for a grade that has sections (`grade_sections`), saved on the student's own profile; the same page changes it later | `/{fr,en}/onboarding` |
| Account page: e-mail, grade and section (change), change password, sign out | `/{fr,en}/account` |
| Personalised start: after sign-in or onboarding the student lands on their grade and section; Accueil and Explorer show "Ta classe" with a link to it | `StudentShortcut` in `src/components/account/account-ui.tsx` |
| The student's section | `profiles.section_id`, migration `supabase/migrations/20261128000100_student_school_choice.sql` |

The existing account model is reused, not duplicated: one `profiles` row per Supabase Auth user, created
by the `on_auth_user_created` trigger with role `student`; nothing in the sign-up form or its metadata
can choose a role or a section.

## The gate: `STUDENT_ACCOUNTS_PROJECT_REF`

Accounts exist only when the server-only variable `STUDENT_ACCOUNTS_PROJECT_REF` equals the project ref
in `NEXT_PUBLIC_SUPABASE_URL` (`src/lib/accounts/gate.ts`):

- unset (the default; today Production and every Preview except this branch's) → no account pages (404), no account link, every account
  action refuses, the catalogue renders exactly as before (no extra per-request work);
- set to another project's ref → still off. So setting it on Preview while Preview still points to
  `pilotehub-v2-dev` does nothing until the Supabase URL is changed too.

It has no `NEXT_PUBLIC_` prefix (the browser never sees it). Pages read it at build time and actions on
every request, so after changing it on Vercel, **redeploy**.

## Security model

- **Sessions on the server.** `@supabase/ssr` keeps the session in an HTTP cookie; `src/proxy.ts`
  refreshes it; identity always comes from `auth.getClaims()` on the server, never from the client.
- **Own profile only.** Reads and writes use the user-scoped client (publishable key + the user's
  session), so RLS applies: a user reads and updates only their own `profiles` row, and only the granted
  columns (`display_name`, `grade_id`, `section_id`, `locale`); suspended accounts cannot change anything.
- **Section validation twice.** The action checks the choice against the real taxonomy (grade exists; a
  grade with sections needs one of its own; a grade without sections takes none), and the trigger
  `profiles_check_section` refuses any stored pair where the section does not belong to the grade
  (`23514`), including a section left over after a grade change.
- **No service-role key** anywhere in accounts. The site never needs `SUPABASE_SECRET_KEY`.
- **No account enumeration.** Sign-up and "forgot password" answer the same way for any address.
- **Safe redirects.** After sign-in the student goes only to a path of this site in the same language.

## Tests

| Test | Covers |
| --- | --- |
| `supabase/tests/050_student_school_choice.sql` (`npm run db:test`) | real Postgres + RLS: two students each read and change only their own choice; a section of another grade, a section for a grade without sections, and a leftover section are refused; visitors cannot read profiles; suspended accounts change nothing; the taxonomy stays public |
| `tests/unit/accounts.test.ts` (`npm test`) | the gate; choice validation; onboarding states; safe redirects; every action against an in-memory Supabase (sign-up with and without e-mail confirmation, sign-in errors, onboarding steps, a refused section saves nothing, two students each landing on their own choice, password reset) |
| `tests/e2e/accounts.e2e.test.ts` (`npm run test:e2e`) | real browser, two production builds: the normal build has no account page or link; a second build (`scripts/build-accounts-e2e.mjs`) against a **fake** Supabase inside the test server (`tests/e2e/fixtures/accounts-fixture.cjs`, which refuses any `*.supabase.co` request): two students in two browsers sign up, confirm by the e-mail link, onboard (FR desktop, EN phone), land on their own choice, change it later; sign-in errors; password reset; sign-out |

## One-time setup of an isolated staging project (owner)

Nothing below touches `pilotehub-v2-dev` (ref `tzhafbydypuwxeaxaumg`) or Production. Do it in this order.
Steps 5 and 6 come only after the staging project exists and its public values (ref, URL, publishable
key) are known and approved.

**Done on 2026-11-28.** Project `pilotehub-v2-staging`, ref `dvcnevchxirxgwlwwewp`, URL
`https://dvcnevchxirxgwlwwewp.supabase.co` (its publishable key is in the staging dashboard and in
the branch's Vercel variable; like dev's, it is not kept in the repository), Free plan, `eu-west-3`. The database password was generated by Supabase and never shown;
reset it in Project Settings → Database if it is ever needed. All 14 migrations were applied with the
commands of step 2, and the Auth settings of step 4 were set (without custom templates; see 4.3). The
three branch variables of step 5 were added.

### 1. Create the staging project (Supabase)

**Cost: $0** on the Free plan. The organisation **PiloteHub** is on the Free plan with one active project
(`pilotehub-v2-dev`, checked 2026-11-28). Free allows two active projects, so staging takes the second
slot. A Free project is paused after about a week without activity (Supabase e-mails first); restoring
it from the dashboard is free and keeps its data. A paid plan is not needed for these tests. For
reference, Pro is $25/month per organisation, and each additional project adds its own compute (Micro
about $10/month). Supabase Branching is also a paid feature; it is not used here.

1. Supabase dashboard → organisation **PiloteHub** → **New project**:
   - Name `pilotehub-v2-staging`; region **West EU (Paris)** (`eu-west-3`, like dev); Free plan.
   - Database password: generate one and keep it in your password manager (the steps below do not
     need it).
   - Security options: keep the **Data API** on (the site reads through it), serving the `public`
     schema. "Automatically expose new tables" and automatic RLS can stay at their defaults: the
     migrations enable RLS on every table and grant every table and function explicitly.
2. Note its **ref** (20 lowercase letters; Project Settings → General), its **URL**
   (`https://<ref>.supabase.co`) and its **publishable** key (`sb_publishable_…`; Project Settings → API
   keys). These three values are public. Do not copy any secret key anywhere.

### 2. Apply the migrations to staging (Supabase CLI 3)

From the repository root (it holds the 14 files of `supabase/migrations/`; no `config.toml` is needed):

```bash
npx supabase@3.4.0 login                                       # browser sign-in; keeps a token on this computer
npx supabase@3.4.0 db push --remote=<staging-ref> --dry-run    # lists the 14 migrations; changes nothing
npx supabase@3.4.0 db push --remote=<staging-ref>              # applies them; asks you to confirm the target
npx supabase@3.4.0 migration list --remote=<staging-ref>       # all 14: local = remote
```

- **Always name the target.** In CLI 3, `db push` without `--remote` targets a *local* database, and
  `--remote` without a ref targets whichever project was linked last. Before confirming, check that the
  `Target: project …` line shows the staging ref.
- **Never** use `tzhafbydypuwxeaxaumg` here. The migration history of `pilotehub-v2-dev` does not match
  the file names, so a push would try to run every migration again (docs/sections.md).
- **`login` needs a real terminal.** In a non-interactive shell it stops with `LoginMissingTokenError`;
  when an AI agent runs it, also pass `--agent no` (otherwise the CLI switches to JSON mode and does
  not prompt for the verification code). The token it creates is listed, and can be revoked, under
  Account → Access Tokens.
- **If you are not signed in, the push fails.** Without a sign-in, the CLI connects straight to the
  database host, which needs IPv6. The owner's network had no IPv6 on 2026-11-28. Fallback: in the SQL
  Editor of the **staging** project, run each file of `supabase/migrations/` in file-name order. The
  migration history then stays empty, as in dev.

### 3. What staging contains (and what it does not)

The migrations create the full taxonomy and curriculum. On 2026-11-28 the 14 migrations were applied to
an empty local database, and the result was compared with `pilotehub-v2-dev` table by table: same
rows, same content hash.

| Data | Rows | Notes |
| --- | --- | --- |
| `cycles` | 2 | |
| `grades` | 7 | 7ème, 8ème, 9ème, 1ère (no sections); 2ème, 3ème, Bac (with sections) |
| `sections`, `grade_sections` | 10, 19 | 2ème: 5 sections; 3ème: 7; Bac: 7 |
| `subjects` | 14 | |
| `curriculum` | 210 | 12 subjects in each of 7ème, 8ème, 9ème and 1ère; per section: 40 in 2ème, 64 in 3ème, 58 in the Bac |
| `categories`, `document_types` | 3, 7 | |
| `site_settings` | 1 | `catalogue.open_access = true` |
| Storage buckets | 3 | `documents`, `incoming`, `verification` (all private, empty) |
| `audit_log` | 345 | written by the seed itself |

**Absent in staging:** every course document. Dev has 3 published documents, all Bac physics exams:
`DC1-4M-LPA-2026` (Mathématiques), and `controle1-4emetech-25-26` and `physique-section-tech-2021`
(Sciences techniques). Their file rows and their 3 Storage objects are absent too. Staging also starts
with no users and no profiles; professors, reviews, bookmarks, FAQ items and announcements are empty in
dev as well. Course pages on staging show "Contenu bientôt disponible". Nothing is copied from dev.
Copying documents would be a separate step that needs approval (the local uploader pointed at staging).

### 4. Configure Auth in staging

On 2026-11-28 the settings of items 1 and 2 were set with CLI 3 `config push`. It ran from a scratch
folder whose `supabase/config.toml` declares only `auth.site_url`, `auth.additional_redirect_urls`,
`auth.minimum_password_length`, `auth.enable_signup = true`, `auth.email.enabled = true` and
`auth.email.enable_confirmations = true`. `config diff --remote=<staging-ref>` was reviewed first:
CLI 3 leaves undeclared properties unchanged. After the push, `config diff` showed 0 updates. The same
settings can be set in the dashboard.

In the **staging** project, go to Authentication:

1. **Sign In / Providers**: Email enabled; **Allow new users to sign up: ON** (staging only); **Confirm
   email: ON**; minimum password length **8**.
2. **URL Configuration**:
   - Site URL: `https://pilotehub-v2-git-feature-stud-f26059-robohubcommunitys-projects.vercel.app`
     (the stable Preview URL of this branch; it exists and points to the branch's latest Ready Preview,
     checked 2026-11-28).
   - Redirect URLs: `https://pilotehub-v2-*-robohubcommunitys-projects.vercel.app/**`, plus
     `http://127.0.0.1:3000/**` and `http://localhost:3000/**` for local tests.
3. **Emails → Templates** (so the link works on any device and not only in the browser that signed
   up). **Not available on the Free plan with the built-in sender**: Supabase refuses template changes
   (`entitlement_required`, "Email template modification is not available for free tier projects using
   the default email provider") until custom SMTP is set. Staging therefore keeps the default
   templates. Their link works, but completes the sign-in only in the browser that signed up (or asked
   for the reset), and only **within about 5 minutes**. Supabase's PKCE code exchange then expires:
   on 2026-11-28 a reset link opened 8 minutes after it was sent failed with `flow_state_expired`, and
   the site showed "Ce lien n'est pas valide ou a expiré". Opened elsewhere or too late, a confirmation
   link still confirms the address, and signing in with the password works; a reset needs a new link.
   The `token_hash` links below avoid both limits (no PKCE state; the link stays valid for the e-mail
   OTP lifetime). Once custom SMTP is set, in **Confirm signup**, make the link:
   `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=signup">Confirmer mon adresse / Confirm my address</a>`
   and in **Reset password**:
   `<a href="{{ .RedirectTo }}&token_hash={{ .TokenHash }}&type=recovery">Choisir un nouveau mot de passe / Choose a new password</a>`.
   The site always sends a redirect such as `…/fr/auth/confirm?next=/fr/onboarding`, which already has a
   `?`, hence the `&`. That redirect must match the Redirect URLs above. With the default templates the
   link still works, but only in the same browser.
4. **E-mail delivery.** Supabase's built-in sender is for testing only (per Supabase's documentation,
   2026-11-28):
   - It sends at most **2 e-mails per hour** per project. Past that, the form shows "Trop de
     tentatives…".
   - It delivers only to the addresses of the organisation's **team members**. Any other address fails
     with `email_address_not_authorized`: the form shows the generic "Le service est indisponible", and
     the code appears in the Preview's runtime log.

   So plan the tests: hour 1, two sign-ups; hour 2, one password reset. Both test addresses must belong
   to PiloteHub team members. Each team member can also open `pilotehub-v2-dev`, so invite only an
   address you own. Alternatively, set **custom SMTP** (Authentication → Emails → SMTP settings); it
   starts at 30 e-mails per hour and delivers to any address. Custom SMTP is required before real
   students sign up anywhere.

### 5. Point this branch's Previews, and only them, at staging (Vercel)

Vercel currently has the two public Supabase variables twice: once for Production and once for all
Previews, both pointing to `pilotehub-v2-dev` (checked 2026-11-28). There is no
`STUDENT_ACCOUNTS_PROJECT_REF` and no secret. **Do not edit those four entries.** Add three Preview
variables scoped to the Git branch `feature/student-site-and-local-uploader`. For that branch's
deployments, a branch-scoped Preview variable replaces the all-Preview variable of the same name; every
other branch keeps reading dev.

| Variable | Environment | Git branch | Value | Type |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Preview | `feature/student-site-and-local-uploader` | `https://<staging-ref>.supabase.co` | plain text (Config) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Preview | `feature/student-site-and-local-uploader` | the staging `sb_publishable_…` key | plain text (Config) |
| `STUDENT_ACCOUNTS_PROJECT_REF` | Preview | `feature/student-site-and-local-uploader` | `<staging-ref>` | plain text (Config); **not** `NEXT_PUBLIC_` |

Dashboard: Vercel → `pilotehub-v2` → Settings → Environment Variables → Add. Enter the key and value,
tick **Preview** only, and choose the branch `feature/student-site-and-local-uploader`.

CLI (Vercel CLI 66; run from a folder linked to the project):

```bash
B=feature/student-site-and-local-uploader
vercel env add NEXT_PUBLIC_SUPABASE_URL --environment preview --git-branch "$B" --value "https://<staging-ref>.supabase.co" --type config --yes
vercel env add NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY --environment preview --git-branch "$B" --value "<staging publishable key>" --type config --yes
vercel env add STUDENT_ACCOUNTS_PROJECT_REF --environment preview --git-branch "$B" --value "<staging-ref>" --type config --yes
vercel env ls --environment preview --git-branch "$B"      # names and scopes (avoid --json: it prints values)
```

- Production keeps its two entries unchanged. Never add `STUDENT_ACCOUNTS_PROJECT_REF` to Production or
  to all Previews, and never add `SUPABASE_SECRET_KEY` or any other service-role key to Vercel.
- **Fails closed.** Accounts switch on only if the branch values for both the URL and the ref reach the
  build. If Vercel ignored one of them (one such case has been reported on its forum), the ref no longer
  matches the URL and accounts stay off.
- Environment changes apply only to new deployments. Push a commit to the branch, or redeploy its latest
  Preview (Vercel → Deployments → … → Redeploy).

### 6. Check before testing accounts

1. Production is unchanged: `https://pilotehub-v2.vercel.app/fr/sign-in` → 404, and the Bac Sciences
   techniques physics course still lists its documents.
2. On the new Preview (the stable branch URL above), the header shows the account icon, `/fr/sign-up`
   shows the form, and a course page shows "Contenu bientôt disponible" (it now reads staging).
3. Sign up with a team member's address → confirmation e-mail → link → onboarding → choose a grade (and
   a section) → the catalogue opens on it. Repeat with the second address in another browser. Previews
   are behind Vercel login, so open the links in browsers signed in to Vercel.
4. In the staging SQL Editor:
   `select p.id, g.slug, s.code from profiles p left join grades g on g.id = p.grade_id left join sections s on s.id = p.section_id;`
   shows those students. In `pilotehub-v2-dev`, `select count(*) from auth.users;` is still `0`.

To try accounts locally against staging, put the staging URL, publishable key and
`STUDENT_ACCOUNTS_PROJECT_REF` in `.env.development.local`. It overrides `.env.local` for `npm run dev`
only; never commit it.

## The shared project: sign-ups closed

`pilotehub-v2-dev` (ref `tzhafbydypuwxeaxaumg`), which Production reads, used to accept sign-ups through
the Supabase Auth API, although the site offers no sign-up form there.

**Closed on 2026-11-28, with the owner's approval.** In Supabase → `pilotehub-v2-dev` → Authentication →
Sign In / Providers → User Signups, **Allow new users to sign up** was turned OFF and saved. The Email
provider stays enabled and **Confirm email** stays ON, so a later re-opening keeps confirmation.

Verified the same day:

- The public settings endpoint shows `disable_signup: true`, e-mail on, `mailer_autoconfirm: false`,
  and no anonymous or phone sign-in.
- A sign-up attempt with a reserved example address was refused: `422 signup_disabled`, "Signups not
  allowed for this instance". Nothing was created.
- The project still has 0 users and 0 profiles.

Effects:

- New sign-ups through the API are refused; the site's text for that case is "Les inscriptions sont
  fermées pour le moment."
- Production is not affected: it has no account pages, and visitors read the catalogue without Auth.
- Users created in the dashboard (Add user, Invite) still work, as would sign-in for existing users
  (there are none).

To undo: the same toggle. The dashboard toggle is the simplest way. CLI 3 `config push` would also work
(it writes only the properties its file declares), but keep it away from this project unless its diff
has been reviewed.

## Before accounts reach Production (later, separate decisions)

- Which project Production uses for accounts: this one or a new production project.
- Applying `20261128000100_student_school_choice.sql` there.
- Custom SMTP.
- Auth URL configuration for `pilotehub-v2.vercel.app`.
- Then `STUDENT_ACCOUNTS_PROJECT_REF` on Production, and a deployment.

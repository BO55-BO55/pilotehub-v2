# Database (Supabase)

All schema changes are SQL migrations in `migrations/`, applied in filename order.
Never edit an applied migration; add a new one.

| Migration | Content |
| --- | --- |
| `…0100_foundation` | extensions, `private` schema, enums, append-only `audit_log` |
| `…0200_taxonomy` | cycles, grades, sections, subjects, curriculum, categories, document types |
| `…0300_profiles` | profiles + roles, role helpers, sign-up trigger |
| `…0400_professors` | professor profiles, verification applications |
| `…0500_documents` | documents, file versions, moderation, reports, events, access functions |
| `…0600_engagement_platform` | bookmarks, reviews, FAQ, announcements, settings, public figures |
| `…0700_admin_functions` | audited admin operations |
| `…0800_storage` | private buckets and object policies |
| `…0900_taxonomy_seed` | Tunisian grade/section/subject structure (no content, no users) |

## Test locally (no Supabase account needed)

```bash
npm run db:test    # throw-away Postgres + Supabase stand-in + all migrations + 104 security assertions
npm run db:types   # same, then regenerates src/lib/supabase/database.types.ts
```

Requires PostgreSQL 15+ server binaries (`initdb`, `pg_ctl`, `psql`) with `pg_trgm` and `unaccent`.
`tests/stubs/supabase_stub.sql` imitates the Supabase pieces the migrations use (roles,
`auth.uid()`, default grants, `storage.objects` with RLS). It is never applied to Supabase.

## Apply to a Supabase project (Free plan)

**Only with the owner's approval for the target project.**

Option A — Supabase CLI (no Docker needed for pushing):

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push          # applies supabase/migrations in order
```

Option B — Dashboard → SQL editor: run each migration file in order.

Then configure, in the dashboard:

1. Authentication → Sign In / Providers → Email: enable, **Confirm email = on**, minimum password length 8.
2. Authentication → URL configuration: site URL and redirect URLs for each environment (`…/auth/confirm`, `…/auth/callback`).
3. Authentication → Emails → SMTP: the built-in sender is rate-limited and meant for testing; connect a free SMTP tier before real users sign up (see `docs/free-tier.md`).

### First administrator

New accounts are always students. Promote the first administrator once, in the SQL editor
(runs as the `postgres` role, which clients never have):

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'owner@example.com');
```

Every later role change goes through `admin_set_role()` and is audited.

## Security model in one page

- **RLS on every table.** Default Supabase grants are revoked per table and replaced with the minimum.
- **Column-level grants** stop clients from writing `role`, `status`, `is_public_preview`,
  `can_publish_directly`, document `status` or file fields, whatever their RLS rights.
  Consequence for code: `select('*')` on `documents` or `reviews` fails for visitors; always list columns.
- **Suspended or deactivated accounts** get no role in `private.current_app_role()`, so every
  role-based policy fails closed.
- **Files**: no public bucket. Signed URLs are created with the caller's own client, so Storage
  enforces `documents: read when allowed` before signing. Paths are never sent to browsers;
  `document_files` is admin-only.
- **Public preview** is the explicit `documents.is_public_preview` flag, settable only through
  `admin_set_public_preview()` and only on published documents.
- **Admin operations** are SECURITY DEFINER functions that check the caller, block self-demotion
  and self-suspension, and write `audit_log` in the same transaction. The audit log is append-only.

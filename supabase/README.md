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
| `…1000_private_function_privileges` | EXECUTE on `private` functions limited to the six policy helpers |
| `20261121000100_open_catalogue` | Website v1: open access switch, course descriptions, document order / file type / links, Storage `library/` sync, `search_documents()`, `get_document_file()` |

## Managing content in the dashboard

The website has no upload or admin screens: professors and administrators work in the Supabase
dashboard (as project members). Changes appear on the site within about a minute.

### Upload PDFs with the local uploader (recommended)

A small website that runs only on your computer and fills in the folder path for you:

```bash
npm run uploader        # → http://127.0.0.1:4310   (Ctrl+C to stop)
```

Choose the PDF, then school level → grade → subject (from `curriculum`) → category (and
optionally a document type), optionally a display title, and upload. In a grade that has sections it
asks for the **section** first (or "All sections" for shared material) and offers that section's own
subjects (or the shared ones); the options come from the real `curriculum`. For **exams** it also asks for the
**trimester** (required for contrôle and synthèse exams). Options use the names students read on the
site (grades: 1ère année, 2ème année, 3ème année, Bac). It shows the resulting storage path and whether
students can see the document.

- **One-time setup:** put a Supabase **secret** key in `.env.local` as `SUPABASE_SECRET_KEY`
  (Project Settings → API keys → create a secret key, e.g. "local-uploader", so it can be revoked
  alone). It stays on your computer: the uploader reads it on its local server only, never sends it
  to the page, and it must never be added to Vercel or prefixed with `NEXT_PUBLIC_`.
- It uploads to `documents/library/{grade}/{subject}/{category or type}/{file name}.pdf`, exactly the
  convention below, so the library trigger publishes the document. File names are made Storage-safe
  (accents removed); the display title keeps accents and Arabic (blank = derived from the file name).
- **Local only:** it is a separate Node server (`tools/local-uploader`), not a page of the website;
  it listens on 127.0.0.1, refuses to start in production or on Vercel, and rejects requests from
  other hosts or pages. `.vercelignore` keeps the folder out of deployments.

### Add a document from the dashboard

Storage → bucket **`documents`** → folder path:

```
library/{grade}/{subject}/{category or type}/{file name}.{ext}
library/9th-grade/math/exams/Controle math 2.pdf
```

| Segment | Values |
| --- | --- |
| `{grade}` | `7th-grade`, `8th-grade`, `9th-grade`, `freshman`, `sophomore`, `junior`, `baccalaureate` (`grades.slug`) |
| `{subject}` | `arabic`, `french`, `english`, `math`, `physics`, `science`, `technology`, `computer-science`, `islamic-education`, `civic-education`, `geography`, `history`, `philosophy`, `optional-language` (`subjects.slug`) |
| `{category or type}` | a category — `courses`, `exercises`, `exams` (uses its first type) — or a type: `course`, `summary`, `exercise_series`, `devoir_controle`, `devoir_synthese`, `national_exam`, `correction` |
| file | PDF, Word, PowerPoint, Excel, OpenDocument, text or image (`pdf doc docx ppt pptx xls xlsx odt odp ods txt png jpg jpeg`), 20 MB max |

The file name becomes the title (`Synthese_math_1.pdf` → "Synthese math 1"). Storage only accepts
plain ASCII names, so add accents afterwards in the Table Editor. The document is published at once
in that grade › subject › category.

**Sections.** In a grade that has sections (`grade_sections`: 2ème, 3ème, Bac), a section's own material goes under
`library/{grade}/{section}/{subject}/{category or type}/{file name}.{ext}`, where `{section}` is a
`sections.code` (`maths`, `sciences_exp`, `sciences_tech`, …; dashes may replace underscores). The plain
5-segment path stays valid and means "shared by all sections" (documents with no section). Nothing is
guessed (migration `20261124000100_library_sections.sql`):

| Path | Result |
| --- | --- |
| `library/{grade}/{section}/{subject}/…` | Published in that section, when `curriculum` lists that subject for that grade **and section**; otherwise skipped (`section_not_in_curriculum`). Unknown code: skipped (`unknown_section`). |
| `library/{grade}/{subject}/…` in a grade **without** sections | Published as before. |
| `library/{grade}/{subject}/…` in a grade **with** sections | Published (no section) only for a subject that has a shared curriculum row (`section_id` null); otherwise skipped (`section_required`), instead of creating a document no section can see. After `20261125000100_curriculum_by_section.sql` no subject of 2ème, 3ème or the Bac is shared, so a section path is always needed there. |

Skips are written to `audit_log` (`library.file_skipped`, with the reason). Moving a file changes its
document's section to match the new path.

**Exams — trimester and type.** The type is the folder (`devoir_controle` for a contrôle,
`devoir_synthese` for a synthèse; `exams` alone means contrôle). The trimester is not part of the path:
set `documents.term` (1, 2 or 3) in the Table Editor after uploading. The local uploader does both in one
step (it sets `term` in the same request, right after the trigger creates the document). An exam without
a trimester is listed under "Trimestre non précisé" until `term` is set.

- **Replace the file:** upload again to the same path (overwrite). The document keeps its edits.
- **Move it:** move the file to another library folder; the document follows.
- **Remove it:** delete the file; the document disappears from the website (archived, not deleted).

**A file did not appear?** Unknown folders and unsupported files are skipped, never rejected.
The reason is logged:

```sql
select created_at, action, target_id, metadata
from public.audit_log where action like 'library.%' order by created_at desc limit 20;
```

### Edit documents, links and courses (Table Editor)

| Table | Common edits |
| --- | --- |
| `documents` | `title`, `description`, `sort_order` (lower first; then newest first), `school_year`, `term` (**trimester 1–3**, shown as "1er trimestre"…; set it on contrôle and synthèse exams), `document_type_id` (contrôle, synthèse, national exam, corrigé), `section_id`. Hide a document: `status = archived`. |
| `documents` (link) | Insert a row with `title`, `grade_id`, `subject_id`, `document_type_id`, `external_url` (https) and `status = published`. Slug, category and dates are filled automatically. |
| `curriculum` | A **course** = one row (grade, subject, optional section). Add or remove rows to change a grade's subjects; `sort_order` orders them; `description` is shown on the course page. A row **with** `section_id` is that section's own subject; a row **without** one is shared by every section of the grade. A grade asks its students to choose a section when `grade_sections` gives it any (2ème, 3ème, Bac), whatever its rows say. Migration `20261125000100_curriculum_by_section.sql` gives those three grades one row per section and subject, from the Ministry's tables (sources and gaps: `docs/sections.md`); the grade-wide rows it replaces are listed in its header. |
| `faq_items` | `question`, `answer`, `sort_order`, `is_published = true`, and `locale`: `fr` entries show on the French site, `en` entries on the English site (write both). |
| `site_settings` | `catalogue.open_access` — `true`: visitors open every published file (this version). `false`: files need a signed-in user again (account model). |

## Test locally (no Supabase account needed)

```bash
npm run db:test    # throw-away Postgres + Supabase stand-in + all migrations + 166 assertions (010, 020, 030)
npm run db:types   # same, then regenerates src/lib/supabase/database.types.ts
```

Requires PostgreSQL 15+ server binaries (`initdb`, `pg_ctl`, `psql`) with `pg_trgm` and `unaccent`.
`tests/stubs/supabase_stub.sql` imitates the Supabase pieces the migrations use (roles,
`auth.uid()`, default grants, `storage.objects` with RLS). It is never applied to Supabase.

## Test against a Supabase development project

```bash
node scripts/live-test-bundle.mjs > /tmp/live-tests.sql
```

Run the output in the SQL editor of a **development** project. It is one transaction that
always ends by raising `LIVE RUN COMPLETE (rolled back): N passed …` (or stops at the first
`not ok - …`), so nothing it creates is kept. The two checks that need a simulated auth role
are skipped there (the `postgres` role cannot grant on `auth.users`) and run locally.

## Apply to a Supabase project (Free plan)

**Only with the owner's approval for the target project.**

Option A — Supabase CLI 3 (no Docker needed for pushing):

```bash
npx supabase@3.4.0 login
npx supabase@3.4.0 db push --remote=<project-ref> --dry-run   # lists what would run
npx supabase@3.4.0 db push --remote=<project-ref>             # applies supabase/migrations in order
```

Always name the project: in CLI 3, `db push` without `--remote` targets a local database, and a bare
`--remote` targets whichever project was linked last. Use it only for a project whose migration history
matches these files (a new, empty project such as staging), never for `pilotehub-v2-dev` (see
docs/sections.md).

Option B — Dashboard → SQL editor: run each migration file in order.

`20261128000100_student_school_choice.sql` (student accounts: `profiles.section_id` and its check) is
for the project where accounts are switched on. On 2026-11-28 it was applied, with every other
migration, to the isolated staging project `pilotehub-v2-staging` (ref `dvcnevchxirxgwlwwewp`) through
`db push --remote=dvcnevchxirxgwlwwewp`. It is not applied to `pilotehub-v2-dev`. Setup of that
project, Auth settings and e-mail templates: `docs/accounts.md`.

Then configure, in the dashboard:

1. Authentication → Sign In / Providers → Email: enable, **Confirm email = on**, minimum password length 8.
2. Authentication → URL configuration: site URL and redirect URLs for each environment (the site's e-mail links come back to `/{fr,en}/auth/confirm`; see `docs/accounts.md` for the templates).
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
  enforces `documents: read when allowed` before signing. `document_files` is admin-only; a file's
  path is revealed only by `get_document_file()`, and only for documents the caller may read.
  Pages never contain paths or signed URLs: they link to `/documents/{id}/open`, which signs per click.
- **Open access** (`site_settings` `catalogue.open_access`, true in this version): published
  documents are `full` for everyone in `document_access()`. Set it to false to return to
  "metadata public, files for signed-in users"; every other rule is unchanged.
- **Library sync**: the `library_sync_*` triggers on `storage.objects` (SECURITY DEFINER, empty
  search_path) only act on `documents/library/…`; they never block a Storage operation (failures
  are logged to `audit_log`). The `documents` bucket accepts any type because only administrators
  and the server write to it; the trigger publishes supported document types only.
- **Public preview** is the explicit `documents.is_public_preview` flag, settable only through
  `admin_set_public_preview()` and only on published documents.
- **Function privileges**: functions in `private` are executable only by their owner, except
  the seven helpers policies evaluate as the caller (`current_app_role`, `is_admin`,
  `is_active_user`, `is_listed_professor`, `path_uuid`, `immutable_unaccent`, `document_id_for_object`). PostgreSQL grants
  EXECUTE to PUBLIC on every new function and this default **cannot** be revoked per schema, so
  every migration that adds a function to `private` must `revoke execute … from public`;
  `tests/020_privileges.sql` fails otherwise. (The `alter default privileges` line in
  `…0100_foundation` has no effect; `…1000` fixes the resulting grants.)
- **Admin operations** are SECURITY DEFINER functions that check the caller, block self-demotion
  and self-suspension, and write `audit_log` in the same transaction. The audit log is append-only.

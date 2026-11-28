# Security notes

## Document access

### Website v1: open catalogue (current)

The public website has no accounts, so the `site_settings` row `catalogue.open_access` is `true`
(migration `…20261121000100_open_catalogue`): `document_access()` returns `full` for every
**published** document, for everyone. Drafts, pending, rejected and archived documents stay
invisible to visitors exactly as below.

How a visitor gets a file. Every route calls `get_document_file()` with the publishable key (the
database answers only for readable documents) and asks Storage for a signed URL with the same key
(Storage re-checks `documents: read when allowed`). The service-role key is not used by the website at all.

- **Read in the site** (`/{locale}/documents/{id}/read`): the reader's pdf.js fetches
  `/{locale}/documents/{id}/file`, a route that **streams the PDF through our own origin**. The browser
  therefore never sees a storage path, a signed URL or the Supabase address, and pdf.js needs no
  cross-origin access to Storage. The route serves stored PDFs only (anything else is 404), passes the
  `Range` header through, forces `Content-Type: application/pdf` and `inline`, adds `nosniff` and a
  browser-only cache (`private, max-age=300`), and never forwards Storage's other headers or cookies.
  One "read" event is counted per opening (the first byte range), not per range request.
- **Download** (`/{locale}/documents/{id}/open?download=1`) and formats the page cannot display:
  redirect (303) to a signed URL that lives one hour; with `download=1` Storage answers with
  `Content-Disposition: attachment`. Links are followed to their external address.
- No page HTML contains a storage path or a signed URL. Route handlers are plain `<a>` links, never
  `<Link>`, so prefetching cannot trigger them.

The `locale` cookie (`FR`/`EN`, one year, `SameSite=Lax`, set by the language switch) only decides where a
URL without a language leads; it holds no personal data and is not read by the database.

Files uploaded by administrators in the dashboard under `documents/library/…` are registered by
the `library_sync_*` triggers; the read policy resolves them through `document_files`.

### Student accounts (on only in this branch's Previews, against staging)

Student accounts (`docs/accounts.md`) do **not** change document access: `catalogue.open_access`
stays `true`, so courses and PDFs remain public with or without an account. An account only stores
the student's grade and section on their own `profiles` row (RLS: own row only; column grants; the
`profiles_check_section` trigger refuses a section outside the grade), read and written through the
user's session on the server, never with a service-role key. Accounts exist only where
`STUDENT_ACCOUNTS_PROJECT_REF` names the connected Supabase project.

### Restricted access (a separate, future decision)

Not enabled by student accounts. If restricted documents are ever wanted, set
`catalogue.open_access` to `false`. Then:

| Caller | Published, restricted | Published, public preview | Pending / rejected / draft |
| --- | --- | --- | --- |
| Visitor | metadata only; content locked | read in the view-only viewer | invisible |
| Signed-in active user | read + download | read + download | invisible (unless uploader) |
| Uploader | read + download | read + download | read own |
| Administrator | everything | everything | everything |
| Suspended / deactivated | as a visitor | as a visitor | invisible |

Enforced in three places that agree with each other:

1. `public.document_access()` in Postgres (single source of truth for the app).
2. RLS policy `documents: read when allowed` on `storage.objects` (Storage refuses to sign a URL otherwise).
3. Server code that renders the viewer and the download button.

### What "view-only" means for public previews

The preview is rendered in the browser from a short-lived signed URL; the platform offers no
download or print button and adds a visible watermark. This deters casual copying. It cannot
stop screenshots, screen recording or a determined user saving the bytes the browser received:
no website can guarantee that on ordinary devices.

## Secrets

- `SUPABASE_SECRET_KEY` (service role) bypasses RLS. The deployed website does not use it and it
  must not be configured on Vercel. In the repository it is read by `lib/server-env.ts` (imports
  `server-only`, for the later upload flow) and by the **local uploader** (`tools/local-uploader`),
  a separate Node server that loads it from the untracked `.env.local`.
- The local uploader listens on 127.0.0.1 only, exits when `NODE_ENV=production` or a Vercel
  environment is detected, rejects requests whose Host is not 127.0.0.1/localhost (DNS rebinding),
  accepts uploads only with this page's Origin and a per-run token (CSRF), validates PDF bytes and the
  grade/subject/category against the catalogue, and never returns or logs the key. It is excluded
  from deployments by `.vercelignore`. No Storage policy lets visitors upload.
- `NEXT_PUBLIC_*` values are public by design.

## Headers

Set in `next.config.ts`: `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options: DENY`,
`Permissions-Policy`, `Strict-Transport-Security`. A nonce-based Content-Security-Policy is
planned once the PDF viewer's worker and Supabase origins are final.

## Testing

`npm run db:test` exercises every rule above as `anon`, students, a professor and an
administrator, then the open catalogue and the Storage library sync (166 assertions in
`010_security`, `020_privileges`, `030_open_catalogue`), including Storage policies, audit-log immutability and the
EXECUTE privileges of every function (`supabase/tests/020_privileges.sql`).

The same suite runs against the Supabase development project through
`scripts/live-test-bundle.mjs`, in a single transaction that is always rolled back.
Last live run (2026-11-15, `pilotehub-v2-dev`, 10 migrations): 129 passed, 0 failed, 1 skipped
(the simulated auth-service role check, which needs a grant `postgres` does not hold there and
passes locally).

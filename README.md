# PiloteHub+ 2.0

Free Tunisian library of school documents (courses, exercises, exams) from 7th grade
to the Baccalaureate. This repository is the 2.0 rebuild. The live v1 site
(pilotehubplus.com, Netlify + Firebase) is untouched; see `legacy/README.md`.

| | |
| --- | --- |
| Framework | Next.js 16 (App Router, Cache Components), React 19, TypeScript strict |
| Styling | Tailwind CSS v4 with the Figma 2.0 tokens (`src/app/globals.css`) |
| Backend | Supabase: Postgres + Row Level Security, Storage (Auth is prepared, not used yet) |
| Hosting target | Vercel Hobby + Supabase Free (zero budget, see `docs/free-tier.md`) |
| Branches | `main` = preserved v1 snapshot · `v2.0-dev` = 2.0 development |

## What this version is

A public, student-facing website built from the Figma page **03 · PiloteHub+ 2.0 — Mobile Web**,
adapted for desktop. Anyone can browse the catalogue and open its documents, without an account.
**Student accounts** (sign-up, grade and section onboarding, a catalogue that opens on the student's
choice) are built and, for testing, **on only in this branch's Previews**, against the isolated staging
project `pilotehub-v2-staging`. They are **off in Production**, and they never make the catalogue
private. See `docs/accounts.md`. Professors and administrators manage content
**directly in Supabase** (see [Managing content](#managing-content)); the website has no upload or
admin screens.

Every page lives under a language: **`/fr/…` (default) and `/en/…`**. A URL without one
(`/explorer`, the bare domain) is redirected to the visitor's saved language, or French. The language
switch (FR · EN) is in the top bar and the desktop header, and keeps the page and its filters.

| Route (after `/fr` or `/en`) | Screen (Figma frame) |
| --- | --- |
| `/` | Accueil (`Mobile / 01 Accueil`, 26:405) — levels, what to study, recently added |
| `/explorer[?level=secondaire]` | Explorer (`02 Explorer`, 26:592) — level chips, grades |
| `/explorer/{grade}[?section=maths]` | Subjects of a grade (`03 Subjects`, 27:545); in a grade with sections, first the choice of section |
| `/explorer/{grade}/{subject}[/exercises\|/exams[?section=maths&term=2&type=devoir_controle]]` | A course: its documents by category (scoped to the section in a grade with sections); exams filtered by trimester and type (`04 Subject — Exams`, `04b empty state`) |
| `/documents/{id}` | Document (`05 Document`, 27:799) — Read, Download, Share |
| `/documents/{id}/read` | In-site PDF reader (pdf.js) — page and zoom controls, keyboard, fallback |
| `/documents/{id}/file` | The PDF's bytes for the reader, streamed through the site (Range supported) |
| `/documents/{id}/open[?download=1]` | Redirects to the file (short-lived signed URL, as an attachment with `download=1`) or the document's link |
| `/search?q=&category=` | Search (`06 Search`, `06b no results`) |
| `/sign-up`, `/sign-in`, `/forgot-password`, `/reset-password`, `/auth/confirm` | Student accounts (Supabase Auth); 404 while accounts are off (`docs/accounts.md`) |
| `/onboarding[?grade=…]`, `/account` | The student's grade, then section (only in a grade that has sections); account settings |
| `/faq` | FAQ (`10 FAQ`, 28:1159) |

Phones and tablets get the Figma chrome (top bars, bottom navigation); from 1024 px a desktop
header replaces it and pages use wider grids. Decisions and gaps: `docs/design-decisions.md`.

### Languages, grade names, exams

- **French by default, English optional.** Interface strings: `src/i18n/dictionaries/{fr,en}.ts` (same
  shape, enforced by the types). Names of levels, subjects, categories and document types come from the
  database (`name_fr` / `name_en`); the language subjects (Arabe, Français, Anglais, Langue optionnelle)
  are simply the `curriculum` rows each grade has, in `sort_order`.
- **Tunisian grade names** — 7ème, 8ème, 9ème année, **1ère, 2ème, 3ème année, Bac** — are UI copy keyed by
  the stable grade code (`src/lib/catalogue/taxonomy-names.mjs`). Database ids and slugs
  (`freshman`, `sophomore`, …) did not change, so URLs and relations are unchanged.
- **Exams** are identified by **trimester** (`documents.term`: 1er, 2ème, 3ème) and **type**
  (`document_types`: contrôle, synthèse, plus national exam and corrigé). Set the trimester when uploading
  (local uploader) or in Table Editor → `documents.term`. Exams with no trimester are listed as
  "Trimestre non précisé".
- **Sections** (Mathématiques, Sciences expérimentales, Sciences techniques, …) come from the database.
  A grade "has sections" when the taxonomy says so (`grade_sections`: 2ème, 3ème and Bac), whether or not
  its subjects are listed yet. There the student chooses grade → **section** → subjects, and the choice
  stays in the URL (`?section=<code>`) on every page it scopes; a grade is never silently shown as one
  unsectioned catalogue. A `curriculum` row with a section is that section's own subject; a row without
  one is shared by all sections of the grade. Documents follow the same rule (`documents.section_id`): a
  section sees its own documents, never another section's, and untagged documents only for a subject
  that has a shared row. Grades without sections are unchanged. The rules are in
  `src/lib/catalogue/sections.ts` (pure functions, `tests/unit/sections.test.ts`).
  **Which subjects each section studies** is the migration `20261125000100_curriculum_by_section.sql`,
  taken from the Ministry's own tables; sources, what is not represented and what to decide next are in
  `docs/sections.md`. It is applied to `pilotehub-v2-dev` (2026-11-27, with the library-sections
  migration), and the existing Bac documents are filed in their sections. A project without it still
  shows the old grade-wide list under every section.
- **Reading PDFs:** students read in the page (`/documents/{id}/read`); "Télécharger" saves the file.
  Other formats still open in a new tab.

## Run locally

Requirements: Node 22+, npm 10+.

```bash
npm install
cp .env.example .env.local     # then fill in the two Supabase values
npm run dev                    # http://127.0.0.1:3000  (redirects to /fr)
```

Without Supabase values the app still starts; catalogue screens show a "Service not
configured" state. If Supabase is unreachable they show "The library is unavailable" with a
retry button. Nothing falls back to sample content.

## Configuration

1. Use a **free** Supabase project (supabase.com → New project). Do not enable paid add-ons.
2. Apply the database migrations, including `…20261121000100_open_catalogue.sql`: see `supabase/README.md`.
3. Project Settings → API keys: put the project URL and the **publishable** key in `.env.local`
   (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). The website needs nothing else.
   A **secret** key (`SUPABASE_SECRET_KEY`) is only for the local uploader, only in `.env.local`, and
   must never get a `NEXT_PUBLIC_` prefix or be added to Vercel.
4. Vercel: project `pilotehub-v2` (team robohubcommunity's projects; `vercel.json` sets Next.js and
   the Paris region, `cdg1`).
   - **Environment variables:** only the two public ones, `NEXT_PUBLIC_SUPABASE_URL` and
     `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, each set for **Production** and for **Preview**, all pointing
     to `pilotehub-v2-dev`. Production and Previews therefore read the same database: a data change shows
     on both. There is no secret variable on Vercel. Never add `SUPABASE_SECRET_KEY` (or any
     service-role key) there.
   - **Production:** <https://pilotehub-v2.vercel.app> (public). Since 2026-11-28 it serves deployment
     `hw3a4utkz`, built from commit `2f0dc82` of `feature/student-site-and-local-uploader`. It was made by
     rebuilding the Ready Preview of that commit for Production:
     `npx vercel redeploy <preview URL> --environment production`, run in a directory linked to the
     project. Vercel builds the commit from GitHub (no local files) and moves the production domains to
     it once it is Ready. The previous Production deployment, `qwe2rzl10`, remains available for an
     instant rollback. The production branch is `main` (the preserved v1 snapshot), so a push to
     `main` would deploy it to Production.
   - **Previews:** the GitHub integration is **connected**: pushing any other branch builds a Preview of
     it. A Preview can also be made by hand from a clean export of a commit:
     `git archive HEAD | tar -x -C <empty dir>`, then in that directory
     `npx vercel link --project pilotehub-v2` and `npx vercel deploy --target preview` (delete the
     `.env.local` the link writes there). Previews are behind Vercel login.
   - **Student accounts:** off while `STUDENT_ACCOUNTS_PROJECT_REF` is unset (Production, and the
     Previews of other branches). It is server-only and switches accounts on only for the Supabase
     project it names. Previews of `feature/student-site-and-local-uploader` get it together with the
     staging URL and publishable key, as three Preview variables scoped to that Git branch; the generic
     Preview and Production entries still point to `pilotehub-v2-dev`. Exact steps:
     `docs/accounts.md`.

## Managing content

Everything is done in the Supabase dashboard or the local uploader; changes appear on the website
within about a minute (pages are cached with the `catalogue` profile: 30 s in browsers, refreshed after 60 s).

- **Add a PDF:** run `npm run uploader` and open http://127.0.0.1:4310 — a local-only page that picks
  the right folder for you, asks for the **section** in a grade that has sections, and for the
  **trimester** of exams (needs `SUPABASE_SECRET_KEY` in `.env.local`, never on Vercel). Or, in the
  dashboard, Storage → `documents` bucket → upload into `library/{grade}/{subject}/{category}/`, e.g.
  `library/9th-grade/math/exams/Controle math 2.pdf` (a section's own material:
  `library/{grade}/{section}/{subject}/{category}/`), then set `term` on the new `documents` row.
  Details: `supabase/README.md`.
- **Edit a document** (title, description, display order, trimester, hide it): Table Editor → `documents`.
- **Add a link instead of a file:** insert a `documents` row with `external_url` and `status = published`.
- **Courses** (which subjects a grade shows, their order and description): Table Editor → `curriculum`.
  A row with a `section_id` is that section's own subject; a row without one is shared by every section.
- **FAQ:** Table Editor → `faq_items`: one set of entries per language (`locale = fr` and `locale = en`,
  `is_published = true`); a language with no entries shows an empty FAQ.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server on http://127.0.0.1:3000 (add `-- --hostname 0.0.0.0` to test from a phone on your network) |
| `npm run uploader` | Local-only PDF uploader on http://127.0.0.1:4310 (see `supabase/README.md`) |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm test` | Unit tests (Vitest) |
| `npm run db:test` | Applies all migrations to a throw-away local Postgres and runs the RLS tests |
| `npm run check` | typecheck + lint + unit tests |
| `npm run test:e2e` | Builds the site, then a second copy with student accounts on against a fake Supabase (`scripts/build-accounts-e2e.mjs`, in `.next/accounts-e2e`), then runs the real-browser tests (navigation, PDF reader, sections, accounts): needs Chrome, Edge or Brave (`E2E_BROWSER` overrides) |
| `npm run test:live` | Read-only check of the live catalogue (the project in `.env.local`) through the site's own loaders: section subjects and document scoping (see `docs/sections.md`) |

## Project layout

```
src/
  app/                   routes (App Router)
    [locale]/            every page lives under /fr or /en (root layout is here)
      (main)/            screens with the bottom navigation: Accueil, Explorer, grade, course, FAQ
      documents/[id]/    document page, /read (reader), /file (PDF bytes), /open (redirect / download)
      search/            search
  components/ui/         primitives from the Figma library (Button, Chip, AssetIcon, surfaces…)
  components/layout/     top bars, bottom navigation, desktop header, search bar, breadcrumbs
  components/catalogue/  catalogue cards, tabs, exam filters, document rows, PDF reader, FAQ list, states
  lib/catalogue/         data-access layer: cached public reads (per language), file streaming, selection logic, labels
  lib/supabase/          server (user session), public (anon, cacheable), admin (secret key), browser clients
  lib/auth/              session helpers, ready for sign-in (not used by this version)
  i18n/                  French / English dictionaries, locale config and URL helpers (`dir` switches to RTL for Arabic, planned)
  proxy.ts               sends URLs without a language to /fr or /en, and refreshes the Supabase session cookie (Next 16 "proxy")
public/icons/            icons exported from Figma (see AssetIcon)
supabase/                migrations and database tests
legacy/                  preserved v1 catalogue snapshot
docs/                    design decisions, security notes, free-tier limits
```

### Adding accounts later

Sign-in can be added without restructuring: `lib/supabase/server.ts`, `lib/auth/session.ts` and
`proxy.ts` already handle sessions; the catalogue loaders stay public and cached, and per-user parts
(bookmarks, Bibliothèque, Compte tabs) go in separate uncached components. To restrict files to
signed-in users again, set the `catalogue.open_access` setting to `false` (see `docs/security.md`).

## Rules for contributors

- Server Components by default; add `"use client"` only for interaction.
- Authorization lives in Postgres RLS and server code, never only in hidden buttons.
- `lib/supabase/admin.ts` bypasses RLS: use it only where its header comment allows.
- No hard-coded documents, users or statistics: everything comes from the database.
- Use logical CSS properties (`ps-`, `me-`, `start-`) so layouts work right-to-left.
- Every user-facing string goes in both dictionaries; internal paths are written without a language and
  built with `path()` from `getI18n()` (or `localePath`).
- What a catalogue page shows must be a function of its URL (tab, trimester, type, level): no client
  state that can disagree with the address bar (see `lib/catalogue/exams.ts` and its tests).

This Next.js version differs from older releases; read the bundled guides in
`node_modules/next/dist/docs/` before changing framework-level code (see `AGENTS.md`).

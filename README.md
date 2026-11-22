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
adapted for desktop. There are **no accounts** in this version: anyone can browse the catalogue
and open its documents. Professors and administrators manage content **directly in Supabase**
(see [Managing content](#managing-content)); the website has no upload or admin screens.

| Route | Screen (Figma frame) |
| --- | --- |
| `/` | Accueil (`Mobile / 01 Accueil`, 26:405) — levels, what to study, recently added |
| `/explorer` | Explorer (`02 Explorer`, 26:592) — level chips, grades |
| `/explorer/{grade}` | Subjects of a grade (`03 Subjects`, 27:545) |
| `/explorer/{grade}/{subject}[/exercises\|/exams]` | A course: its documents by category (`04 Subject — Exams`, `04b empty state`) |
| `/documents/{id}` | Document (`05 Document`, 27:799) |
| `/documents/{id}/open` | Redirects to the file (short-lived signed URL) or the document's link |
| `/search?q=&category=` | Search (`06 Search`, `06b no results`) |
| `/faq` | FAQ (`10 FAQ`, 28:1159) |

Phones and tablets get the Figma chrome (top bars, bottom navigation); from 1024 px a desktop
header replaces it and pages use wider grids. Decisions and gaps: `docs/design-decisions.md`.

## Run locally

Requirements: Node 22+, npm 10+.

```bash
npm install
cp .env.example .env.local     # then fill in the two Supabase values
npm run dev                    # http://localhost:3000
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
   the Paris region). The two public variables are set for **Preview** only; nothing is deployed to
   Production. Preview deployments are made from a clean export of a commit:
   `git archive HEAD | tar -x -C <empty dir>`, then in that directory
   `npx vercel link --project pilotehub-v2` and `npx vercel deploy --target preview`.
   The GitHub integration is currently **disconnected** (Vercel built the very first push as
   Production). Reconnect it in Project → Settings → Git when you want automatic previews per
   branch — pushes to `main` would then deploy to Production, so add the two variables for
   Production first. Never add `SUPABASE_SECRET_KEY` to Vercel.

## Managing content

Everything is done in the Supabase dashboard; changes appear on the website within about a
minute (pages are cached with the `minutes` profile).

- **Add a PDF:** run `npm run uploader` and open http://127.0.0.1:4310 — a local-only page that picks
  the right folder for you (needs `SUPABASE_SECRET_KEY` in `.env.local`, never on Vercel). Or, in the
  dashboard, Storage → `documents` bucket → upload into `library/{grade}/{subject}/{category}/`,
  e.g. `library/9th-grade/math/exams/Controle math 2.pdf`. Details: `supabase/README.md`.
- **Edit a document** (title, description, display order, hide it): Table Editor → `documents`.
- **Add a link instead of a file:** insert a `documents` row with `external_url` and `status = published`.
- **Courses** (which subjects a grade shows, their order and description): Table Editor → `curriculum`.
- **FAQ:** Table Editor → `faq_items` (`locale = en`, `is_published = true`).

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

## Project layout

```
src/
  app/                   routes (App Router)
    (main)/              screens with the bottom navigation: Accueil, Explorer, grade, course, FAQ
    documents/[id]/      document page + /open route (file redirect)
    search/              search
  components/ui/         primitives from the Figma library (Button, Chip, AssetIcon, surfaces…)
  components/layout/     top bars, bottom navigation, desktop header, search bar, breadcrumbs
  components/catalogue/  catalogue cards, tabs, document rows, preview, FAQ list, states
  lib/catalogue/         data-access layer: cached public reads, file resolution, labels
  lib/supabase/          server (user session), public (anon, cacheable), admin (secret key), browser clients
  lib/auth/              session helpers, ready for sign-in (not used by this version)
  i18n/                  interface strings; `dir` switches to RTL for Arabic
  proxy.ts               refreshes the Supabase session cookie (Next 16 "proxy", formerly middleware)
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

This Next.js version differs from older releases; read the bundled guides in
`node_modules/next/dist/docs/` before changing framework-level code (see `AGENTS.md`).

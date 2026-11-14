# PiloteHub+ 2.0

Free Tunisian library of school documents (courses, exercises, exams) from 7th grade
to the Baccalaureate. This repository is the 2.0 rebuild. The live v1 site
(pilotehubplus.com, Netlify + Firebase) is untouched; see `legacy/README.md`.

| | |
| --- | --- |
| Framework | Next.js 16 (App Router, Cache Components), React 19, TypeScript strict |
| Styling | Tailwind CSS v4 with the Figma 2.0 tokens (`src/app/globals.css`) |
| Backend | Supabase: Postgres + Row Level Security, Auth, Storage |
| Hosting target | Vercel Hobby + Supabase Free (zero budget, see `docs/free-tier.md`) |
| Branches | `main` = preserved v1 snapshot · `v2.0-dev` = 2.0 development |

## Run locally

Requirements: Node 22+, npm 10+.

```bash
npm install
cp .env.example .env.local     # then fill in the Supabase values
npm run dev                    # http://localhost:3000
```

Without Supabase values the app still starts; database-backed screens show a
"Service not configured" state instead of failing.

Useful pages in development:

- `/` — Accueil
- `/design-system` — every implemented component, to compare with Figma frame 24:350 (404 in production)

## Configuration

1. Create a **free** Supabase project (supabase.com → New project). Do not enable paid add-ons.
2. Project Settings → API keys: copy the project URL and the **publishable** key into
   `.env.local`. The **secret** key goes in `SUPABASE_SECRET_KEY` (server only, never `NEXT_PUBLIC_`).
3. Apply the database migrations (Phase 2): see `supabase/README.md`.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / serve |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm run lint` | ESLint (Next.js core-web-vitals + TypeScript rules) |
| `npm test` | Unit tests (Vitest) |
| `npm run db:test` | Applies all migrations to a throw-away local Postgres and runs the RLS tests |
| `npm run check` | typecheck + lint + unit tests |

## Project layout

```
src/
  app/                 routes (App Router); (main) = screens with the bottom navigation
  components/ui/       primitives from the Figma library (Button, Chip, fields, badges…)
  components/layout/   TopBar, BottomNav, SearchBar, PageShell
  components/features/ composed rows and cards
  i18n/                interface strings; `dir` switches to RTL for Arabic
  lib/env.ts           environment validation (Zod)
  lib/supabase/        server (user session), public (anon, cacheable), admin (secret key), browser clients
  lib/auth/            session helpers (data-access layer)
  proxy.ts             refreshes the Supabase session cookie (Next 16 "proxy", formerly middleware)
supabase/              migrations and database tests
legacy/                preserved v1 catalogue snapshot
docs/                  design decisions, security notes, free-tier limits
```

## Rules for contributors

- Server Components by default; add `"use client"` only for interaction.
- Authorization lives in Postgres RLS and server code, never only in hidden buttons.
- `lib/supabase/admin.ts` bypasses RLS: use it only where its header comment allows.
- No hard-coded documents, users or statistics: everything comes from the database.
- Use logical CSS properties (`ps-`, `me-`, `start-`) so layouts work right-to-left.

This Next.js version differs from older releases; read the bundled guides in
`node_modules/next/dist/docs/` before changing framework-level code (see `AGENTS.md`).

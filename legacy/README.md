# Legacy PiloteHub+ (v1, live) — preserved reference

The v1 application at https://pilotehubplus.com is **not modified** by this repository.
It keeps running on Netlify until a cutover is explicitly approved.

## What is preserved here

| File | Content | How it was obtained |
| --- | --- | --- |
| `catalogue-snapshot.json` | The 52 documents of the live catalogue (level, grade, subject, category, title, PDF path) plus the subject and grade lists | Machine-extracted on 2026-11-14 from the live page's inline source map (no retyping) |

The byte-exact v1 source (`index.html`, the `pdfs/` folder) is **not** in this
repository yet. The development environment cannot reach pilotehubplus.com
directly. To complete the archive, download the current deploy from Netlify
(Site → Deploys → current deploy → *Download*) and commit it under `legacy/site/`.

## How v1 works (observed 2026-11-14)

- Hosting: Netlify (`server: Netlify`), single `index.html`.
- UI: React 18 UMD + Babel Standalone compiled in the browser; all catalogue data
  is a hard-coded `CONTENT` object.
- Files: PDFs served as static files from `/pdfs/…`. They are **publicly downloadable
  by URL**; the "sign in to view" lock exists only in the UI.
- Backend: Firebase project `pilotehub-617bf`
  - Auth: email + password, Google, Apple; password reset by email.
  - Firestore: `users/{uid}` (email, name, provider, createdAt, lastLogin),
    `stats/users` (counter), `downloads/total` (counter), `reviews` (uid, email,
    stars, comment, createdAt).
- Analytics: Google Analytics tags `G-SE7SCC4E7W` (page) and `G-834HYGDPSQ` (Firebase config).
- Hard-coded figures: schools represented = 7, team members = 16; join form is a Google Form.

Firebase web API keys are public by design but are intentionally **not** copied here.

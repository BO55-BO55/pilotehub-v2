# Design decisions and gaps

Source of truth: Figma file `LYfJPAvS0I5OHqBawL3cX3`, page **03 · PiloteHub+ 2.0 — Mobile Web**.
Each entry says whether a value is **from Figma**, **adapted** from Figma, or a **decision** made
because Figma does not cover it. Values were read with the Figma MCP (design context, styles,
screenshots) on 2026-11-21.

## Frames used

| Frame | Node | Implemented as |
| --- | --- | --- |
| PH+ 2.0 / Foundations & Components | 24:350 | tokens in `globals.css`, `components/ui` |
| Mobile / 01 Accueil | 26:405 | `/` |
| Mobile / 02 Explorer | 26:592 | `/explorer` |
| Mobile / 03 Subjects | 27:545 | `/explorer/{grade}` |
| Mobile / 04 Subject — Exams, 04b empty state | 27:662, 27:743 | `/explorer/{grade}/{subject}[/{category}]` |
| Mobile / 05 Document | 27:799 | `/documents/{id}` (+ `/read`, the reader: no frame, see below) |
| Mobile / 06 Search, 06b no results | 27:846, 27:903 | `/search` |
| Mobile / 10 FAQ | 28:1159 | `/faq` |

Every route is served under a language prefix (`/fr/…`, `/en/…`); the table lists them without it.
| Desktop / 01 Home, 04 Subject page, 06 Resource detail (v1 draft, page 02) | 14:52, 15:374, 15:728 | structure only for the desktop adaptation (header, page heads, two-column detail) — its brown "waraqa" styling is superseded |

Not built (out of scope for this version): 00 Splash, 07 Bibliothèque, 08 Compte, 09 Sign in /
Create account, every "Role / …" and "Admin / …" frame.

## Tokens

| Token | Status | Notes |
| --- | --- | --- |
| Colours (14) | From Figma | Foundations swatches; `danger-50` is a derived tint (decision) |
| Text styles | From Figma | PH/Display 32/38 bold −0.6 · H1 26/32 bold −0.4 · H2 20/26 semibold −0.2 · H3 17/24 semibold · Body 15/22 · Body S 13/18 · Label 14/18 semibold · Caption 12/16 medium · Overline 11/14 bold +0.9 (blue) · Wordmark 22/26 bold −0.5 |
| Effects | From Figma | PH/Shadow soft `0 2 12 #0E1A2B12`; PH/Shadow nav `0 −4 16 #0E1A2B14` |
| Radii | From Figma | 12 controls/tiles, 14 search field/subject tile/segmented control, 16 cards, 20 panels, pill chips |
| Heights | From Figma | 52 buttons/fields, 40 chips, 60 top bars, 72 bottom nav, 44 hit areas, 96 level card, 68 grade row, 64 subject tile |
| Fonts | From Figma | DM Sans + Noto Sans Arabic, self-hosted |

## Icons

Figma's icons are Lucide, drawn with an earlier Lucide release. Where `lucide-react` 1.x draws the
same geometry (house, compass, user, info, chevrons, x, share-2, library) the Lucide component is
used. Where it was redrawn since (book-open, pencil-line, clipboard-list, circle-help, file-text,
search, and the subject glyphs cpu, scale, moon-star), the SVG exported from Figma is used:
`public/icons/*.svg`, drawn through a CSS mask in the current colour (`components/ui/asset-icon.tsx`)
so one export serves each state. All 12 subject glyphs come from frame 27:545. Philosophy and
Optional Language have no designed glyph; they use the book icon (decision).

## Adapted for this version (no accounts)

| Figma | Here | Status |
| --- | --- | --- |
| Bottom nav Accueil · Explorer · Bibliothèque · Compte | Accueil · Explorer | Adapted — the other tabs need accounts; add them in `bottom-nav.tsx` later |
| Top bar / Home: moon + info | Info only, opens the FAQ | Decision — no dark palette is designed; there is no About screen |
| Accueil "9TH GRADE / Exams to practice" (personalised) | "LATEST / Recently added" (6 newest, 3 on phones) | Adapted |
| Accueil Our community, Join us, Reviews | Not shown | Out of scope (accounts / contributor flow) |
| Accueil "More": FAQ, About | FAQ only (phones; the desktop header links to FAQ) | Decision — no About screen exists |
| Document row bookmark button | Chevron (the row is a link) | Adapted — bookmarks need accounts |
| Document action bar: Download PDF, bookmark, share | **Lire** (primary, opens the in-site reader), **Télécharger**, share | Adapted — Figma shows download only; reading is the new primary action (see "Reading, languages, exams"). Below 400 px the download button shows its icon only (the label stays for screen readers and as a tooltip) so "Lire le PDF" never wraps |
| Empty course: "Become a contributor" | "See all subjects" | Adapted — no contributor flow |
| Level card subtitle "Grades 7–9", "Freshman – Junior" | First – last grade from the database ("7th Grade – 9th Grade", "Freshman – Baccalaureate") | Adapted — the seed includes the Bac year |
| Accueil "What to study" rows | Link to Search filtered by that category | Decision |
| Document preview | The Figma stylised page (decorative); for a PDF the card links to the reader, other formats open in a new tab | From Figma, adapted |
| — | Course description under the title, document details list on desktop | Decision — data from `curriculum.description` and document metadata |
| — | Breadcrumb steps are links | Decision |

## Reading, languages, exams

Added after the first version. Figma has none of these frames, so each entry is a **decision** made
with the existing tokens and components (no new colours, radii or type styles).

| Topic | Decision |
| --- | --- |
| In-site PDF reader | `/documents/{id}/read`: a header (back to the document, title, Télécharger) and a toolbar (previous / next page, a page-number field, zoom out / in, fit to width). Pages are drawn on canvas with a real text layer, so text can be selected and found; they load as they scroll into view. Zoom has seven steps, 50 % to 300 % of "fit to width", on phones and desktop alike (phones also scroll in both directions when zoomed). Keyboard: ←/→ pages, +/− zoom, 0 fit, Home/End; every control is a labelled button of at least 44 px on touch, and the current page and zoom are announced. When the PDF cannot be drawn (blocked script, damaged file, unsupported browser) the page shows a message with **Télécharger le PDF** and **Ouvrir dans un nouvel onglet** instead; without JavaScript it says to download. |
| Reader file delivery | The reader loads the PDF from our own `/file` route, which streams the bytes from Storage (see `docs/security.md`); the browser never sees a Storage address. |
| Languages | **French by default, English optional.** `/fr/…` and `/en/…`; a two-link **FR · EN** switch in the top bar (phones) and the desktop header keeps the same page and filters. It is a pair of real links (`aria-current`, `lang`, `hreflang`), not a menu, so it needs no pointer and works without script. Arabic is prepared (RTL) but not enabled. This adds a control the Figma top bar does not show. The Figma tab names (Accueil, Explorer) stay in French; the English interface says **Home / Explore**, so switching language changes every label. |
| What is translated | Interface strings (`src/i18n/dictionaries`) and database names (`name_fr` / `name_en` of subjects, categories, document types, levels). Document **titles** are content and are not translated. The FAQ shows the entries of the active language only. |
| Language subjects | Taken as they are from `curriculum` (checked against the dev project): Arabe, Français and Anglais are in the curriculum of all seven grades, and "Langue optionnelle" only in 3ème année and Bac. The site shows exactly those rows, in `sort_order`; no subject was added or hidden for any grade. |
| Grade names | Tunisian names replace the seed's American ones: **7ème / 8ème / 9ème année, 1ère / 2ème / 3ème année, Bac** (EN: 7th, 8th, 9th grade, 1st, 2nd, 3rd year, Bac). They are UI copy keyed by the stable grade code, so ids and slugs (`freshman`, `sophomore`, `junior`, `baccalaureate`) and every existing URL and relation stay as they were. Figma's "Freshman – Junior" labels are superseded. |
| Exams | A course's **Examens** tab has two filter rows: **trimester** (Tous, 1er, 2ème, 3ème) and **type** (Tous, Contrôle, Synthèse, plus any other type present). Both are in the URL (`?term=2&type=devoir_controle`), so a filtered list can be shared, reloaded and reached with Back. Results are grouped by trimester; documents without one come last under "Trimestre non précisé". Trimester is the existing `documents.term` column; it is never written into titles. |
| Selection and navigation | What a course page shows is computed from its URL only (section, tab, trimester, type). Chips are links that mark the current choice (`aria-current`), and the list dims while a new choice loads, so an old list is never mistaken for the new one. The client router's shared page cache (`experimental.varyParams`) is turned off in `next.config.ts`: with it on, arriving through grade → subject made later tab and filter changes update only the address bar. Guarded by `tests/e2e/course-navigation.e2e.test.ts`. |
| Sections | A grade that has sections (`grade_sections`: 2ème, 3ème and the Bac; the choice never depends on how many subjects a section lists) shows a **section choice** between the grade and its subjects: the grade-row card (Figma "Grade row", 68 px) with the section's real name and its subject count (or "Matières bientôt disponibles" while none are listed), one column on phones, two from 768 px, three from 1024 px. The choice then sits under the page heading as a sky pill with a "Changer de section" link (44 px target), and in the breadcrumb. It lives in `?section=` (see README). The Explorer's grade row says "3 sections" instead of "12 matières" for such a grade. Grades without sections show none of this. |
| Catalogue lists (polish) | Subject tiles show their document count in blue under the name, only when above zero, so a student sees where material is. The Cours / Exercices / Examens tabs show counts too (the icon yields to name and count below 360 px so nothing clips at 320 px). Document rows inside a course drop the grade, section and subject (already in the page header) and keep what tells documents apart: "Devoir de contrôle · 2ème trimestre"; search and recent lists keep the full line, now with the section when there is one. Trimester headings carry their count ("2ème trimestre · 3"). No new colours, radii or type styles. |

## Layout

- Phones (< 768 px): Figma frames, 16 px margins.
- Tablets (768–1023 px): same chrome, 672 px column, two-column grids where lists allow.
- Desktop (≥ 1024 px): a 72 px header (wordmark, Accueil / Explorer / FAQ, search) replaces the
  top bars and bottom navigation; content up to 1152 px; page heads with overline + Display title;
  documents in two columns; the document page puts the preview beside its details and actions.
- All spacing uses logical properties so Arabic RTL mirrors correctly; directional icons flip.

## Courses in the data model

The brief's "course" is a subject taught in a grade: a `curriculum` row (grade, subject, optional
section, `sort_order`, new `description`). Its documents are the published `documents` of that
grade and subject, grouped by the Figma tabs Courses / Exercises / Exams (`categories`).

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
| Mobile / 05 Document | 27:799 | `/documents/{id}` |
| Mobile / 06 Search, 06b no results | 27:846, 27:903 | `/search` |
| Mobile / 10 FAQ | 28:1159 | `/faq` |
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
| Document action bar: Download PDF, bookmark, share | Download PDF (opens in a new tab), share | Adapted |
| Empty course: "Become a contributor" | "See all subjects" | Adapted — no contributor flow |
| Level card subtitle "Grades 7–9", "Freshman – Junior" | First – last grade from the database ("7th Grade – 9th Grade", "Freshman – Baccalaureate") | Adapted — the seed includes the Bac year |
| Accueil "What to study" rows | Link to Search filtered by that category | Decision |
| Document preview | The Figma stylised page (decorative); the real file opens in a new tab, as the screen's copy says | From Figma |
| — | Course description under the title, document details list on desktop | Decision — data from `curriculum.description` and document metadata |
| — | Breadcrumb steps are links | Decision |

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

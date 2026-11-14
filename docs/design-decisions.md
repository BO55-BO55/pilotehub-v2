# Design decisions and gaps

Source of truth: Figma file `LYfJPAvS0I5OHqBawL3cX3`, page **03 · PiloteHub+ 2.0 — Mobile Web**.
Each entry says whether a value is **from Figma**, **inferred** from Figma geometry, or a
**decision** made because Figma does not cover it. Revisit inferred values when the Figma
variables can be exported (the Figma MCP Starter-plan quota blocked reading variables and screenshots).

## Tokens

| Token | Status | Notes |
| --- | --- | --- |
| Colours (14) | From Figma | Foundations frame swatches |
| `danger-50` | Decision | Derived 10 % tint of danger/600 for rejected/error backgrounds |
| Radii 12 / 16 / pill | From Figma | "12 px controls, 16 px cards", chips only fully rounded |
| Heights 52 / 40 / 60 / 72 / 44 | From Figma | Buttons+inputs, chips, top bars, bottom nav, hit areas |
| Type sizes | Inferred | From each style's text-box height: Display 32/38, H1 26/32, H2 20/26, H3 18/24, Body 16/22, Body S 14/18, Label 14/18 semibold, Caption 12/16, Overline 11/14 bold uppercase |
| Card shadow | Inferred | "one soft shadow"; exact blur/offset unknown |
| Fonts | From Figma | DM Sans + Noto Sans Arabic, self-hosted (Google Fonts unreachable in CI and avoids third-party requests) |
| Icons | From Figma | Lucide names, 24 px, stroke 1.75 |

## Components

| Component | Status | Notes |
| --- | --- | --- |
| Chip "Selected" | Decision | Tonal style (sky/100 fill, blue border and text); Figma variant colours not readable |
| Status chip colours | Decision | Pending = sky, Approved = success, Rejected = danger tint, Suspended = line/ink-600 |
| Role badge colours | Decision | Student = sky, Verified professor = success, Administrator = ink/900 |
| Top bar / Home right side | Decision | Search shortcut; Figma contents not readable |
| Logo mark | Gap | Artwork not exported; only the wordmark is drawn. Export the SVG and add it to `public/` |
| Bottom navigation labels | From Figma | Accueil · Explorer · Bibliothèque · Compte kept as section names in the English UI |

## Layout

- Mobile-first column, 16 px margins, max 480 px. Desktop is not designed for 2.0, so wide
  screens show the centred mobile column until desktop frames exist.
- All spacing uses logical properties so Arabic RTL mirrors correctly; directional icons flip.

## Missing screens (implemented with existing patterns, to be reviewed)

Tracked as they are built: forgot/reset password, email confirmation, moderation queue list,
professor "request rejected", student review form, About/Terms/Privacy, 404/500.

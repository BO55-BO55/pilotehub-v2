# Sections: which subjects each Tunisian track studies

Why this exists: the catalogue lets a student choose grade → **section** → subjects. A grade "has
sections" when the taxonomy says so (`grade_sections`); the subjects of each section are curriculum
rows with a `section_id`. This page records where those rows come from, what they leave out, and what
still needs a decision. The rows themselves are `supabase/migrations/20261125000100_curriculum_by_section.sql`.

## Grades and sections (`grade_sections`, already in the project)

| Grade | Sections |
| --- | --- |
| 7ème, 8ème, 9ème, 1ère année (tronc commun) | none |
| 2ème année | Sciences, Lettres, Économie et services, Technologies de l'informatique, Sport |
| 3ème année and Bac (4ème) | Lettres, Mathématiques, Sciences expérimentales, Économie et gestion, Sciences techniques, Sciences de l'informatique, Sport |

This matches the Ministry's own statistics (see source S11). The Explorer says "5 sections" / "7 sections"
for these grades, and the grade page asks for a choice even when a section has no subject rows yet.

## Sources (Ministère de l'Éducation de la Tunisie)

| Id | Document | Used for |
| --- | --- | --- |
| G1 | *Guide d'orientation, 1ère année secondaire, 2017-2018*, table "المواد والتوقيت والضوارب" — <http://www.reference.education.gov.tn/2018-04-30/Guide_orientation1> | subjects of each 2ème filière |
| G2 | *Guide d'orientation, 2ème année secondaire, 2017-2018*, same table — <http://www.reference.education.gov.tn/2018-04-30/Guide_orientation2> | subjects of each section in 3ème and 4ème |
| B6 | *Baccalauréat, calendrier des épreuves écrites, session 2026* (Direction générale des examens) — <http://www.echos.education.gov.tn/2025-12-26/Bac_2026.pdf> | confirms 4ème; the only source for Sport |
| S11 | *Statistiques de l'éducation 2010-2011* — <https://www.education.gov.tn/article_education/statistiques/stat_education2011_fr.pdf> | sections that exist in each year |

The guides and the calendar are scanned tables (no text layer); they were read from rendered pages.
The 2019 decree fixing the weekly timetable (JORT 2019-095, décret gouvernemental n° 2019-1085) would
be the current legal text, but its host did not answer from here, so it was **not** used; the guides
(2017-18) are the most recent per-section subject lists found on the Ministry's own site, and the 2026
calendar agrees with them for 4ème. Third-party sites (revision sites, blogs) were not used.

## What the migration gives each section

Subjects are the project's 14: Arabe, Français, Anglais, Mathématiques, Sciences physiques, SVT,
Technologie, Informatique, Éducation islamique, Éducation civique, Géographie, Histoire, Philosophie,
Langue optionnelle. Nothing is shared by every section: each row belongs to one section.

| Section | 2ème (G1) | 3ème (G2) | Bac (G2, B6) |
| --- | --- | --- | --- |
| Lettres | Arabe, Français, Anglais, Maths, SVT, Éd. islamique, Éd. civique, Géo, Histoire | Arabe, Français, Anglais, Informatique, Éd. islamique, Éd. civique, Géo, Histoire, Philosophie, Langue opt. | Arabe, Français, Anglais, Informatique, Géo, Histoire, Philosophie, Langue opt. |
| Mathématiques | | Arabe, Français, Anglais, Maths, Physique, SVT, Informatique, Éd. islamique, Géo, Histoire, Philosophie, Langue opt. | Arabe, Français, Anglais, Maths, Physique, SVT, Informatique, Philosophie, Langue opt. |
| Sciences expérimentales | | same as Mathématiques | same as Mathématiques |
| **Sciences techniques** | | Arabe, Français, Anglais, Maths, Physique, **Technologie**, Informatique, Géo, Histoire, Philosophie, Langue opt. | Arabe, Français, Anglais, Maths, Physique, **Technologie**, Informatique, Philosophie, Langue opt. |
| Sciences de l'informatique | | Arabe, Français, Anglais, Maths, Physique, Informatique, Géo, Histoire, Philosophie, Langue opt. | Arabe, Français, Anglais, Maths, Physique, Informatique, Philosophie, Langue opt. |
| Économie et gestion | | Arabe, Français, Anglais, Maths, Informatique, Géo, Histoire, Philosophie, Langue opt. | Arabe, Français, Anglais, Maths, Informatique, Géo, Histoire, Philosophie, Langue opt. |
| Sciences (2ème) | Arabe, Français, Anglais, Maths, Physique, SVT, Technologie, Éd. islamique, Éd. civique, Géo, Histoire | | |
| Économie et services (2ème) | Arabe, Français, Anglais, Maths, Informatique, Éd. islamique, Éd. civique, Géo, Histoire | | |
| Technologies de l'informatique (2ème) | Arabe, Français, Anglais, Maths, Physique, Technologie, Informatique, Éd. islamique, Éd. civique, Géo, Histoire | | |
| Sport | none (no source) | none (no source) | Arabe, Français, Anglais, Maths, Physique, Philosophie (B6) |

Rules followed: the Bac lists no Islamic Education in any section (product rule); "Sport" has no rows
before the Bac, so those students see "Matières bientôt disponibles" instead of another section's list.

## What the taxonomy cannot represent yet (decisions needed)

1. **Économie and Gestion** — the core subjects of Économie et gestion (3ème, 4ème) and Économie et
   services (2ème). They are not among the 14 subjects. Adding two `subjects` rows (and their curriculum
   rows) is a data decision; until then those sections list only their other subjects.
2. **Pensée islamique in 4ème Lettres** — G2 lists it for that section only (1 h, coefficient 2). It is
   left out because the product rule is "no Islamic Education in the Bac"; if the rule means "no Islamic
   Education except Lettres' Pensée islamique", add `('baccalaureate', 'lettres', 'islamic-education')`.
   In 2ème and 3ème the guides call the subject "Pensée islamique" (التفكير الإسلامي); the project's
   `islamic-education` is used for it, where the guide lists it (3ème: Lettres, Mathématiques, Sciences
   expérimentales).
3. **Subjects with no taxonomy row**: Éducation physique and Éducation artistique (all sections),
   Spécialité sportive and Sciences biologiques (Sport), the optional scientific subject of 3ème/4ème
   Lettres, Algorithmique / TIC / Systèmes et réseaux / Bases de données (all mapped to Informatique for
   Sciences de l'informatique).
4. **Sport in 2ème and 3ème** — no per-subject source was found; give one (the 2019 decree or the Ministry's
   Sport programme) and add the rows.
5. The guides are from 2017-18. Check them against the 2019 decree if the Ministry changed a section's
   subjects since.

## Migrations and how they reach a project

| Migration | What it changes | State |
| --- | --- | --- |
| `20261124000100_library_sections.sql` | Replaces `private.parse_library_path` and `private.sync_library_object` so a Storage path may name a section (`library/{grade}/{section}/{subject}/{type}/{file}`); a grade "has sections" per `grade_sections`. No table changes; existing 5-segment paths and documents are unchanged. | written, tested offline, **not applied** |
| `20261125000100_curriculum_by_section.sql` | In 2ème, 3ème and the Bac: deletes the 36 grade-wide curriculum rows (12 subjects × 3 grades) and inserts 162 rows, one per (grade, section, subject). Checks every name first and aborts on any mismatch. Other grades untouched. | written, tested offline, **not applied** |

Both were approved for `pilotehub-v2-dev`, but the Supabase connector declined every `apply_migration`
call from Claude Code (it asks its own confirmation for destructive statements, and that confirmation
never reached the user). Nothing was applied.

**Production reads this same project.** Checked on 2026-11-25: the public production site
(`pilotehub-v2.vercel.app`, deployment `qwe2rzl10`, built 2026-11-24 17:35 from code up to `af74a5e`)
serves documents that exist only in `pilotehub-v2-dev` and were created after that build. Its older
loader lists the union of a grade's curriculum rows (de-duplicated, several rows per subject accepted),
so the curriculum migration changes Production's lists without errors: 2ème unchanged; 3ème 12 → 14
subjects (adds Technology, Civic Education); Bac 12 subjects with Technology instead of Islamic
Education. Documents are unchanged there (that code ignores sections). The library migration has no
visible effect on Production.

### Remaining steps (the database owner)

1. Supabase dashboard → project **pilotehub-v2-dev** (ref `tzhafbydypuwxeaxaumg`) → SQL Editor.
2. Paste and run the whole of `supabase/migrations/20261124000100_library_sections.sql`.
3. Paste and run the whole of `supabase/migrations/20261125000100_curriculum_by_section.sql`. If any name
   does not match, it stops with an error and changes nothing.
4. Run the document classification below.
5. In the repository: `npm run test:live`. It reads the live catalogue through the site's own loaders
   and must pass: every section of 2ème, 3ème and Bac as in the table above, Bac Sciences techniques
   without Geography or Islamic Education, no section showing another section's documents.

Do **not** use `supabase db push`: the project's recorded migration versions (applied through the
dashboard tools) do not match these file names, so it would try to run every migration again.

To undo the curriculum migration: delete the rows with a `section_id` in those three grades and
re-insert the 36 grade-wide rows (`sort_order` = the subject's `sort_order`, no description).

### The three existing documents

All three are Bac physics with no section. After the curriculum migration no Bac subject is shared, so
no section shows them until they are filed. Each one names its section **in its own content** (read
from the files on 2026-11-27, not guessed from the file names):

| Document (slug) | What its first page says | Section |
| --- | --- | --- |
| `dc1-4m-lpa-2026` | "Devoir de contrôle N° 1 … Sciences physiques … Classes : 4ème Math 1, 2, 3 & 4" (20 octobre 2026) | Mathématiques |
| `controle1-4emetech-25-26` | "Devoir de contrôle N° 1 … Classes : 4ème tech" (23 octobre 2025) | Sciences techniques |
| `physique-section-tech-2021` | "Examen du Baccalauréat, session 2021, session principale — Épreuve : Sciences physiques — Section : Sciences techniques" | Sciences techniques |

```sql
update public.documents d set section_id = s.id
from public.sections s
where s.code = 'sciences_tech' and d.section_id is null
  and d.id in ('6cc135be-b27b-4ad5-84b4-0ac8d85a4b0c',    -- controle1-4emetech-25-26: "Classes : 4ème tech"
               'e1a20975-9333-41b0-aae0-26a492c96abb');   -- physique-section-tech-2021: "Section : Sciences techniques"

update public.documents d set section_id = s.id
from public.sections s
where s.code = 'maths' and d.section_id is null
  and d.id = '3d754fcb-20e1-4cf2-bccd-cc18a30c3ca3';      -- dc1-4m-lpa-2026: "Classes : 4ème Math 1, 2, 3 & 4"
```

Also for the owner to decide (not changed): `controle1-4emetech-25-26` is filed as **Corrigé**, but its
text is the test itself (no correction in it); `physique-section-tech-2021` is filed under **Exercices**
(série d'exercices) but is the national Bac exam of 2021; none of the three has a trimester (both
contrôles N° 1 are October tests, i.e. 1er trimestre).

## Tests

- `tests/unit/curriculum-by-section.test.ts` — reads the migration and checks it, subject by subject,
  against the Ministry's tables (written by subject while the migration is by section); runs the real
  section and subject names through the real loaders (the Bac offers Sciences techniques, lists no
  Islamic Education, nothing leaks between sections).
- `tests/unit/sections-data.test.ts` — a grade with tracks asks for a section even when its curriculum
  is grade-wide (the bug this work fixed: the choice used to depend on curriculum rows only).
- `supabase/tests/035_curriculum_by_section.sql` — the same checks on the migrated database, plus library
  uploads against the real curriculum.
- `tests/e2e/sections.e2e.test.ts` — in a real browser (desktop and phone, French and English): grade →
  section → subjects → course → exams with trimester filters, refresh, Back/Forward, every Bac section.
- `tests/live/catalogue.live.test.ts` (`npm run test:live`) — the LIVE project of `.env.local`, read
  through the site's own loaders with the publishable key (read-only). It fails until the curriculum
  migration is applied; on 2026-11-27 it showed every section of 2ème, 3ème and Bac with the same
  grade-wide list (Bac Sciences techniques: Géographie and Éducation islamique listed, Technologie missing).

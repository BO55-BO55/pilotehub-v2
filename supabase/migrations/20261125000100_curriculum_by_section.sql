-- Curriculum by section for the grades that have tracks (2ème, 3ème and 4ème / Bac).
--
-- The taxonomy seed gave every grade ONE subject list and said the Baccalaureate "reuses the junior
-- list until refined per section". `grade_sections` already says which sections each grade has
-- (2ème: Sciences, Lettres, Économie et services, Technologies de l'informatique, Sport; 3ème and
-- Bac: Lettres, Mathématiques, Sciences expérimentales, Économie et gestion, Sciences techniques,
-- Sciences de l'informatique, Sport), but no curriculum row named a section, so every student of
-- those grades saw the same twelve subjects and no section could be chosen. This migration refines
-- the list per section: a row WITH a section is that section's own subject.
--
-- SOURCES (Ministère de l'Éducation de la Tunisie; the subject lists are copied from these tables,
-- nothing is inferred from a section's name):
--   [G1] "دليل التوجيه المدرسي - السنة الأولى من التعليم الثانوي 2017-2018" (orientation guide, 1st
--        year), table "المواد والتوقيت والضوارب": the subjects of each 2ème-year filière.
--        http://www.reference.education.gov.tn/2018-04-30/Guide_orientation1
--   [G2] "دليل التوجيه المدرسي - السنة الثانية من التعليم الثانوي 2017-2018" (orientation guide, 2nd
--        year), same table: the subjects of each section in 3ème and 4ème.
--        http://www.reference.education.gov.tn/2018-04-30/Guide_orientation2
--   [B6] "امتحان البكالوريا - روزنامة الاختبارات الكتابية، دورة 2026" (Direction générale des examens):
--        the written tests of every Bac section. It confirms [G2] for 4ème and is the only source for
--        the Sport section. http://www.echos.education.gov.tn/2025-12-26/Bac_2026.pdf
--   [S11] "Statistiques de l'éducation 2010-2011": the sections that exist in each year (same as
--        `grade_sections`). https://www.education.gov.tn/article_education/statistiques/stat_education2011_fr.pdf
--
-- HOW THE TAXONOMY'S 14 SUBJECTS ARE MATCHED (and what is NOT represented — see docs/sections.md):
--   * "التفكير الإسلامي" (Pensée islamique) is the Islamic subject of 2ème and 3ème; the project's
--     `islamic-education` is used for it, in the sections where [G1]/[G2] list it (every 2ème filière;
--     3ème Lettres, Mathématiques and Sciences expérimentales). It is NOT listed in any Bac section:
--     [G2] shows it in 4ème Lettres only, and the product rule is that the Bac has no Islamic Education.
--   * Informatique: "الإعلامية" where the section has it; for Sciences de l'informatique its own
--     computing subjects (algorithmique et programmation, TIC, systèmes et réseaux, bases de données).
--   * Not in the taxonomy, so not listed: Économie and Gestion (Économie et services, Économie et
--     gestion), Éducation physique, Éducation artistique (Arts, Musique), Spécialité sportive and
--     Sciences biologiques (Sport), the optional scientific subject of Lettres, Pensée islamique in 4ème
--     Lettres. Sport has no subject source before the Bac, so it has no rows in 2ème and 3ème (its
--     students see an honest "subjects coming soon", never another section's list).
--
-- Replaces the grade-wide rows (no section) of the three grades; other grades are untouched. Every
-- name is checked first (unknown grade/section/subject, or a section its grade does not have, aborts
-- the whole migration). Forward-only. To undo: restore the 36 removed rows (12 subjects x 3 grades,
-- sort_order = subject sort_order, no description) and delete the rows with a section.

create temp table curriculum_plan (
  grade_slug text not null,
  section_code text not null,
  subjects text[] not null
);

insert into curriculum_plan (grade_slug, section_code, subjects) values
  -- 2ème année [G1]
  ('sophomore', 'sciences',     array['arabic', 'french', 'english', 'math', 'physics', 'science', 'technology', 'islamic-education', 'civic-education', 'geography', 'history']),
  ('sophomore', 'lettres',      array['arabic', 'french', 'english', 'math', 'science', 'islamic-education', 'civic-education', 'geography', 'history']),
  ('sophomore', 'eco_services', array['arabic', 'french', 'english', 'math', 'computer-science', 'islamic-education', 'civic-education', 'geography', 'history']),
  ('sophomore', 'tech_info',    array['arabic', 'french', 'english', 'math', 'physics', 'technology', 'computer-science', 'islamic-education', 'civic-education', 'geography', 'history']),
  -- 3ème année [G2]
  ('junior', 'lettres',       array['arabic', 'french', 'english', 'computer-science', 'islamic-education', 'civic-education', 'geography', 'history', 'philosophy', 'optional-language']),
  ('junior', 'maths',         array['arabic', 'french', 'english', 'math', 'physics', 'science', 'computer-science', 'islamic-education', 'geography', 'history', 'philosophy', 'optional-language']),
  ('junior', 'sciences_exp',  array['arabic', 'french', 'english', 'math', 'physics', 'science', 'computer-science', 'islamic-education', 'geography', 'history', 'philosophy', 'optional-language']),
  ('junior', 'sciences_tech', array['arabic', 'french', 'english', 'math', 'physics', 'technology', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language']),
  ('junior', 'sciences_info', array['arabic', 'french', 'english', 'math', 'physics', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language']),
  ('junior', 'eco_gestion',   array['arabic', 'french', 'english', 'math', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language']),
  -- 4ème année / Bac [G2], checked against [B6]; Sport from [B6] only
  ('baccalaureate', 'lettres',       array['arabic', 'french', 'english', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language']),
  ('baccalaureate', 'maths',         array['arabic', 'french', 'english', 'math', 'physics', 'science', 'computer-science', 'philosophy', 'optional-language']),
  ('baccalaureate', 'sciences_exp',  array['arabic', 'french', 'english', 'math', 'physics', 'science', 'computer-science', 'philosophy', 'optional-language']),
  ('baccalaureate', 'sciences_tech', array['arabic', 'french', 'english', 'math', 'physics', 'technology', 'computer-science', 'philosophy', 'optional-language']),
  ('baccalaureate', 'sciences_info', array['arabic', 'french', 'english', 'math', 'physics', 'computer-science', 'philosophy', 'optional-language']),
  ('baccalaureate', 'eco_gestion',   array['arabic', 'french', 'english', 'math', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language']),
  ('baccalaureate', 'sport',         array['arabic', 'french', 'english', 'math', 'physics', 'philosophy']);

-- Refuse to run on anything that is not exactly the expected taxonomy.
do $$
declare
  v_problem text;
begin
  select string_agg(distinct p.grade_slug, ', ') into v_problem
  from curriculum_plan p
  where not exists (select 1 from public.grades g where g.slug = p.grade_slug);
  if v_problem is not null then
    raise exception 'curriculum_by_section: unknown grade(s): %', v_problem;
  end if;

  select string_agg(distinct p.section_code, ', ') into v_problem
  from curriculum_plan p
  where not exists (select 1 from public.sections s where s.code = p.section_code);
  if v_problem is not null then
    raise exception 'curriculum_by_section: unknown section(s): %', v_problem;
  end if;

  select string_agg(distinct p.grade_slug || '/' || p.section_code, ', ') into v_problem
  from curriculum_plan p
  join public.grades g on g.slug = p.grade_slug
  join public.sections s on s.code = p.section_code
  where not exists (select 1 from public.grade_sections gs where gs.grade_id = g.id and gs.section_id = s.id);
  if v_problem is not null then
    raise exception 'curriculum_by_section: section not offered by its grade: %', v_problem;
  end if;

  select string_agg(distinct u.subject_slug, ', ') into v_problem
  from curriculum_plan p, unnest(p.subjects) as u(subject_slug)
  where not exists (select 1 from public.subjects s where s.slug = u.subject_slug);
  if v_problem is not null then
    raise exception 'curriculum_by_section: unknown subject(s): %', v_problem;
  end if;

  select string_agg(d.entry, ', ') into v_problem
  from (
    select p.grade_slug || '/' || p.section_code || '/' || u.subject_slug as entry
    from curriculum_plan p, unnest(p.subjects) as u(subject_slug)
    group by p.grade_slug, p.section_code, u.subject_slug
    having count(*) > 1
  ) d;
  if v_problem is not null then
    raise exception 'curriculum_by_section: subject listed twice: %', v_problem;
  end if;
end;
$$;

-- The grade-wide rows of these grades are replaced by the section rows below.
delete from public.curriculum c
using public.grades g
where c.grade_id = g.id
  and g.slug in (select distinct grade_slug from curriculum_plan)
  and c.section_id is null;

insert into public.curriculum (grade_id, subject_id, section_id, sort_order)
select g.id, s.id, sec.id, s.sort_order
from curriculum_plan p
join public.grades g on g.slug = p.grade_slug
join public.sections sec on sec.code = p.section_code
cross join lateral unnest(p.subjects) as u(subject_slug)
join public.subjects s on s.slug = u.subject_slug
on conflict (grade_id, subject_id, section_id) do nothing;

drop table curriculum_plan;

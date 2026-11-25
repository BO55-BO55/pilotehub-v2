-- The REAL curriculum by section (migration 20261125000100): the taxonomy gives 2ème, 3ème and the
-- Bac their tracks, and the curriculum says which subjects each track studies. These checks run on
-- the migrated data itself, not on fixtures. The expectations are the Ministry's tables the migration
-- cites (orientation guides 2017-18; Bac 2026 written-test calendar). Runs before 040, which clears
-- the Bac rows for its own fixture. Runs as the database owner.
\set ON_ERROR_STOP 1

-- ---------------------------------------------------------------------------
\echo '# Grades and their sections'

select tests.ok((
    select array_agg(g.slug || ':' || s.code order by g.sort_order, s.sort_order)
    from public.grade_sections gs join public.grades g on g.id = gs.grade_id join public.sections s on s.id = gs.section_id
    where g.slug = 'sophomore'
  ) = array['sophomore:sciences', 'sophomore:lettres', 'sophomore:eco_services', 'sophomore:tech_info', 'sophomore:sport'],
  'the 2ème année has its five tracks in the taxonomy');

select tests.ok((
    select bool_and(sections = array['lettres', 'maths', 'sciences_exp', 'eco_gestion', 'sciences_tech', 'sciences_info', 'sport'])
    from (
      select g.slug, array_agg(s.code order by s.sort_order) as sections
      from public.grade_sections gs join public.grades g on g.id = gs.grade_id join public.sections s on s.id = gs.section_id
      where g.slug in ('junior', 'baccalaureate') group by g.slug
    ) t
  ), 'the 3ème année and the Bac have the real tracks, including Sciences techniques');

select tests.ok((
    select count(*) = 0 from public.grade_sections gs join public.grades g on g.id = gs.grade_id
    where g.slug in ('7th-grade', '8th-grade', '9th-grade', 'freshman')
  ), 'earlier grades (and the 1ère année tronc commun) have no tracks');

select tests.ok((
    select bool_and(g.has_sections = exists (select 1 from public.grade_sections gs where gs.grade_id = g.id)) from public.grades g
  ), 'grades.has_sections agrees with grade_sections');

-- ---------------------------------------------------------------------------
\echo '# Curriculum rows in grades with tracks'

select tests.ok((
    select count(*) = 0 from public.curriculum c join public.grades g on g.id = c.grade_id
    where g.slug in ('sophomore', 'junior', 'baccalaureate') and c.section_id is null
  ), 'no subject list is shared by every section of a grade with tracks (nothing is assigned to every section)');

select tests.ok((
    select count(*) = 162 from public.curriculum c join public.grades g on g.id = c.grade_id
    where g.slug in ('sophomore', 'junior', 'baccalaureate')
  ), 'the three grades have exactly the 162 (grade, section, subject) rows of the migration: 40 + 64 + 58');

select tests.ok((
    select count(*) = 0 from public.curriculum c
    where c.section_id is not null
      and not exists (select 1 from public.grade_sections gs where gs.grade_id = c.grade_id and gs.section_id = c.section_id)
  ), 'every section row belongs to a section its grade really has');

select tests.ok((
    select count(*) = 0 from public.curriculum c
    join public.grades g on g.id = c.grade_id join public.subjects s on s.id = c.subject_id
    where g.slug in ('7th-grade', '8th-grade', '9th-grade', 'freshman') and c.section_id is not null
  ) and (
    select bool_and(n = 12) from (select count(*) n from public.curriculum c join public.grades g on g.id = c.grade_id
      where g.slug in ('7th-grade', '8th-grade', '9th-grade', 'freshman') group by g.slug) t
  ), 'the other grades keep their 12 subjects with no section');

-- ---------------------------------------------------------------------------
\echo '# Baccalauréat: Sciences techniques and the other sections'

create function pg_temp.subjects_of(p_grade text, p_section text) returns text[]
language sql stable as $$
  select coalesce(array_agg(s.slug order by c.sort_order, s.id), array[]::text[])
  from public.curriculum c
  join public.grades g on g.id = c.grade_id
  join public.sections sec on sec.id = c.section_id
  join public.subjects s on s.id = c.subject_id
  where g.slug = p_grade and sec.code = p_section;
$$;

select tests.ok(
  pg_temp.subjects_of('baccalaureate', 'sciences_tech') =
    array['arabic', 'french', 'english', 'math', 'physics', 'technology', 'computer-science', 'philosophy', 'optional-language'],
  'Bac Sciences techniques: Arabe, Français, Anglais, Mathématiques, Sciences physiques, Technologie, Informatique, Philosophie, Langue optionnelle');

select tests.ok(
  pg_temp.subjects_of('baccalaureate', 'maths') =
    array['arabic', 'french', 'english', 'math', 'physics', 'science', 'computer-science', 'philosophy', 'optional-language'],
  'Bac Mathématiques lists mathematics, physics and life sciences');

select tests.ok(
  pg_temp.subjects_of('baccalaureate', 'sciences_exp') = pg_temp.subjects_of('baccalaureate', 'maths'),
  'Bac Sciences expérimentales studies the same taxonomy subjects as Mathématiques (their hours differ, the subjects do not)');

select tests.ok(
  pg_temp.subjects_of('baccalaureate', 'eco_gestion') =
    array['arabic', 'french', 'english', 'math', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language'],
  'Bac Économie et gestion lists history and geography but no physics, technology or life sciences');

select tests.ok(
  pg_temp.subjects_of('baccalaureate', 'sciences_info') =
    array['arabic', 'french', 'english', 'math', 'physics', 'computer-science', 'philosophy', 'optional-language'],
  'Bac Sciences de l''informatique lists mathematics, physics and computing');

select tests.ok(
  pg_temp.subjects_of('baccalaureate', 'lettres') =
    array['arabic', 'french', 'english', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language'],
  'Bac Lettres lists no mathematics, physics, life sciences or technology');

select tests.ok(
  pg_temp.subjects_of('baccalaureate', 'sport') = array['arabic', 'french', 'english', 'math', 'physics', 'philosophy'],
  'Bac Sport lists only the subjects its written tests name');

select tests.ok((
    select count(*) = 0 from public.curriculum c
    join public.grades g on g.id = c.grade_id join public.subjects s on s.id = c.subject_id
    where g.slug = 'baccalaureate' and s.slug in ('islamic-education', 'civic-education')
  ), 'no Bac section lists Islamic Education (or Civic Education)');

select tests.ok((
    select array_agg(sec.code order by sec.sort_order) = array['sciences_tech']
    from public.curriculum c join public.grades g on g.id = c.grade_id
    join public.sections sec on sec.id = c.section_id join public.subjects s on s.id = c.subject_id
    where g.slug = 'baccalaureate' and s.slug = 'technology'
  ), 'Technologie is taught in Sciences techniques only');

select tests.ok((
    select array_agg(sec.code order by sec.sort_order) = array['lettres', 'eco_gestion']
    from public.curriculum c join public.grades g on g.id = c.grade_id
    join public.sections sec on sec.id = c.section_id join public.subjects s on s.id = c.subject_id
    where g.slug = 'baccalaureate' and s.slug = 'history'
  ), 'in the Bac, history and geography belong to Lettres and Économie et gestion only');

select tests.ok((
    select count(*) = 4 and bool_and(sections = 7) from (
      select c.subject_id, count(*) as sections
      from public.curriculum c join public.grades g on g.id = c.grade_id
      join public.subjects s on s.id = c.subject_id
      where g.slug = 'baccalaureate' and s.slug in ('arabic', 'french', 'english', 'philosophy') group by c.subject_id
    ) t
  ), 'Arabic, French, English and Philosophy are in each of the seven Bac sections');

select tests.ok((
    select count(*) = 0 from (
      select c.section_id from public.curriculum c join public.grades g on g.id = c.grade_id
      where g.slug = 'baccalaureate' group by c.section_id
      having count(*) = (select count(*) from public.subjects)
    ) t
  ), 'no Bac section lists every subject');

-- ---------------------------------------------------------------------------
\echo '# 2ème and 3ème année'

select tests.ok(
  pg_temp.subjects_of('sophomore', 'sciences') =
    array['arabic', 'french', 'english', 'math', 'physics', 'science', 'technology', 'islamic-education', 'civic-education', 'geography', 'history'],
  '2ème Sciences: mathematics, physics, life sciences and technology, no computing');

select tests.ok(
  pg_temp.subjects_of('sophomore', 'lettres') =
    array['arabic', 'french', 'english', 'math', 'science', 'islamic-education', 'civic-education', 'geography', 'history'],
  '2ème Lettres: no physics, technology or computing');

select tests.ok(
  pg_temp.subjects_of('sophomore', 'tech_info') =
    array['arabic', 'french', 'english', 'math', 'physics', 'technology', 'computer-science', 'islamic-education', 'civic-education', 'geography', 'history'],
  '2ème Technologies de l''informatique: physics, technology and computing, no life sciences');

select tests.ok(
  pg_temp.subjects_of('sophomore', 'eco_services') =
    array['arabic', 'french', 'english', 'math', 'computer-science', 'islamic-education', 'civic-education', 'geography', 'history'],
  '2ème Économie et services: no physics, life sciences or technology');

select tests.ok(pg_temp.subjects_of('sophomore', 'sport') = array[]::text[] and pg_temp.subjects_of('junior', 'sport') = array[]::text[],
  'Sport has no subject rows before the Bac (no source: it asks for them, it is not given a guess)');

select tests.ok(
  pg_temp.subjects_of('junior', 'sciences_tech') =
    array['arabic', 'french', 'english', 'math', 'physics', 'technology', 'computer-science', 'geography', 'history', 'philosophy', 'optional-language'],
  '3ème Sciences techniques lists Technologie and no Islamic Education');

select tests.ok((
    select array_agg(sec.code order by sec.sort_order) = array['lettres', 'maths', 'sciences_exp']
    from public.curriculum c join public.grades g on g.id = c.grade_id
    join public.sections sec on sec.id = c.section_id join public.subjects s on s.id = c.subject_id
    where g.slug = 'junior' and s.slug = 'islamic-education'
  ), 'in 3ème, Islamic Education is listed for Lettres, Mathématiques and Sciences expérimentales only');

select tests.ok((
    select array_agg(sec.code order by sec.sort_order) = array['lettres']
    from public.curriculum c join public.grades g on g.id = c.grade_id
    join public.sections sec on sec.id = c.section_id join public.subjects s on s.id = c.subject_id
    where g.slug = 'junior' and s.slug = 'civic-education'
  ), 'in 3ème, Civic Education belongs to Lettres only');

-- ---------------------------------------------------------------------------
\echo '# Library uploads follow the real curriculum'

insert into storage.objects (bucket_id, name, metadata) values
  ('documents', 'library/baccalaureate/sciences-tech/physics/devoir-controle/DC Tech.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/sciences-tech/islamic-education/courses/Pensee.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/lettres/physics/exams/Not for Lettres.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/physics/exams/No section.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/sport/physics/exams/Sport.pdf', '{"size": 1000, "mimetype": "application/pdf"}');

select tests.ok((
    select count(*) = 1 from public.documents d join public.document_files f on f.id = d.current_file_id
    join public.sections s on s.id = d.section_id
    where f.object_path = 'library/baccalaureate/sciences-tech/physics/devoir-controle/DC Tech.pdf' and s.code = 'sciences_tech' and d.status = 'published'
  ), 'a Sciences techniques physics exam publishes in Sciences techniques');

select tests.ok((
    select count(*) = 1 from public.audit_log
    where action = 'library.file_skipped' and target_id = 'library/baccalaureate/sciences-tech/islamic-education/courses/Pensee.pdf'
      and metadata ->> 'reason' = 'section_not_in_curriculum'
  ), 'Islamic Education has no place in a Bac section');

select tests.ok((
    select count(*) = 1 from public.audit_log
    where action = 'library.file_skipped' and target_id = 'library/baccalaureate/lettres/physics/exams/Not for Lettres.pdf'
      and metadata ->> 'reason' = 'section_not_in_curriculum'
  ), 'a physics exam cannot be filed under Lettres');

select tests.ok((
    select count(*) = 1 from public.audit_log
    where action = 'library.file_skipped' and target_id = 'library/baccalaureate/physics/exams/No section.pdf'
      and metadata ->> 'reason' = 'section_required'
  ), 'a Bac file without a section is refused: no Bac subject is shared by all sections');

select tests.ok((
    select count(*) = 1 from public.documents d join public.document_files f on f.id = d.current_file_id
    join public.sections s on s.id = d.section_id
    where f.object_path = 'library/baccalaureate/sport/physics/exams/Sport.pdf' and s.code = 'sport'
  ), 'a Sport physics exam publishes in Sport');

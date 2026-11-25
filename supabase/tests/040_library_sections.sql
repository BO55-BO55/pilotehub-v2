-- Library uploads and school sections (migration 20261124000100): a library path can name the
-- section a file is for, and nothing is guessed. Runs after 030 as the database owner.
-- The existing 5-segment behaviour is covered by 030; here we check the new 6-segment shape and its
-- safeguards. The curriculum rows below are TEST FIXTURES in a throw-away database, not curriculum.
\set ON_ERROR_STOP 1

-- ---------------------------------------------------------------------------
\echo '# Sections in library paths'

-- A Baccalauréat fixture with three sections: physics is shared by all of them (a row without a
-- section) and also has its own row in two sections; technology exists only in one section. The
-- real per-section curriculum (migration 20261125000100) is cleared first so it does not mix with
-- the fixture; this is a throw-away database.
delete from public.curriculum where grade_id = (select id from public.grades where slug = 'baccalaureate');
insert into public.curriculum (grade_id, subject_id, section_id, sort_order)
select g.id, s.id, sec.id, o.sort_order
from (values
  ('baccalaureate', 'physics', null, 89),
  ('baccalaureate', 'physics', 'sciences_exp', 90),
  ('baccalaureate', 'physics', 'sciences_tech', 91),
  ('baccalaureate', 'technology', 'sciences_tech', 92),
  ('baccalaureate', 'math', 'maths', 93)
) as o(grade, subject, section, sort_order)
join public.grades g on g.slug = o.grade
join public.subjects s on s.slug = o.subject
left join public.sections sec on sec.code = o.section;

insert into storage.objects (bucket_id, name, metadata) values
  ('documents', 'library/baccalaureate/physics/exams/Shared exam.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/sciences-exp/physics/devoir-controle/DC1 SE.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/sciences_tech/physics/devoir_synthese/DS1 ST.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/maths/physics/exams/DC1 Maths.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/nonsense/physics/exams/x.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/technology/exams/NoShared.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/baccalaureate/sciences-tech/technology/exams/DC1 Tech.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/9th-grade/math/exams/Controle math 2 sections.pdf', '{"size": 1000, "mimetype": "application/pdf"}');

select tests.ok((
    select count(*) = 1 from public.documents d join public.document_files f on f.id = d.current_file_id
    where f.object_path = 'library/baccalaureate/physics/exams/Shared exam.pdf' and d.section_id is null and d.status = 'published'
  ), 'a 5-segment path still publishes without a section, for a subject shared by all sections');

select tests.ok((
    select count(*) = 1 from public.documents d
    join public.document_files f on f.id = d.current_file_id
    join public.sections s on s.id = d.section_id
    join public.document_types dt on dt.id = d.document_type_id
    where f.object_path = 'library/baccalaureate/sciences-exp/physics/devoir-controle/DC1 SE.pdf'
      and s.code = 'sciences_exp' and dt.code = 'devoir_controle' and d.status = 'published' and d.title = 'DC1 SE'
  ), 'library/{grade}/{section}/{subject}/{type}/{file} publishes the document in that section (dashes allowed in the code)');

select tests.ok((
    select count(*) = 1 from public.documents d
    join public.document_files f on f.id = d.current_file_id
    join public.sections s on s.id = d.section_id
    join public.document_types dt on dt.id = d.document_type_id
    where f.object_path = 'library/baccalaureate/sciences_tech/physics/devoir_synthese/DS1 ST.pdf'
      and s.code = 'sciences_tech' and dt.code = 'devoir_synthese'
  ), 'each section gets its own documents for the same subject (underscore spelling of the code works too)');

select tests.ok((
    select count(*) = 1 from public.audit_log
    where action = 'library.file_skipped' and target_id = 'library/baccalaureate/maths/physics/exams/DC1 Maths.pdf'
      and metadata ->> 'reason' = 'section_not_in_curriculum'
  ), 'a section that does not list the subject is skipped with a reason, never published under it');

select tests.ok((
    select count(*) = 1 from public.audit_log
    where action = 'library.file_skipped' and target_id = 'library/baccalaureate/nonsense/physics/exams/x.pdf'
      and metadata ->> 'reason' = 'unknown_section'
  ), 'an unknown section code is skipped with a reason');

select tests.ok((
    select count(*) = 1 from public.audit_log
    where action = 'library.file_skipped' and target_id = 'library/baccalaureate/technology/exams/NoShared.pdf'
      and metadata ->> 'reason' = 'section_required'
  ), 'in a grade with sections, a path without a section is skipped for a subject that is not shared by all sections');

select tests.ok((
    select count(*) = 1 from public.documents d
    join public.document_files f on f.id = d.current_file_id
    join public.sections s on s.id = d.section_id
    where f.object_path = 'library/baccalaureate/sciences-tech/technology/exams/DC1 Tech.pdf' and s.code = 'sciences_tech'
  ), 'the same subject publishes through its own section');

select tests.ok((
    select count(*) = 0 from public.document_files
    where object_path in ('library/baccalaureate/maths/physics/exams/DC1 Maths.pdf',
                          'library/baccalaureate/nonsense/physics/exams/x.pdf',
                          'library/baccalaureate/technology/exams/NoShared.pdf')
  ), 'skipped files create no document');

select tests.ok((
    select count(*) = 1 from public.documents d join public.document_files f on f.id = d.current_file_id
    where f.object_path = 'library/9th-grade/math/exams/Controle math 2 sections.pdf' and d.section_id is null and d.status = 'published'
  ), 'a grade without sections behaves exactly as before');

-- Moving a file between sections moves its document; the path is the truth.
update storage.objects set name = 'library/baccalaureate/sciences-tech/physics/devoir-controle/DC1 SE.pdf'
where bucket_id = 'documents' and name = 'library/baccalaureate/sciences-exp/physics/devoir-controle/DC1 SE.pdf';
select tests.ok((
    select count(*) = 1 from public.documents d
    join public.document_files f on f.id = d.current_file_id
    join public.sections s on s.id = d.section_id
    where f.object_path = 'library/baccalaureate/sciences-tech/physics/devoir-controle/DC1 SE.pdf' and s.code = 'sciences_tech'
  ), 'moving a file to another section moves its document to that section');

update storage.objects set name = 'library/baccalaureate/physics/devoir-controle/DC1 SE.pdf'
where bucket_id = 'documents' and name = 'library/baccalaureate/sciences-tech/physics/devoir-controle/DC1 SE.pdf';
select tests.ok((
    select count(*) = 1 from public.documents d join public.document_files f on f.id = d.current_file_id
    where f.object_path = 'library/baccalaureate/physics/devoir-controle/DC1 SE.pdf' and d.section_id is null and d.status = 'published'
  ), 'moving a file to a 5-segment path makes its document shared (no section)');

-- Only 5- and 6-segment library paths are understood.
select tests.ok((select count(*) = 1 and bool_and(reason = 'not_a_library_path') from private.parse_library_path('library/a/b/c.pdf')),
  'a 4-segment path is still not a library path');
select tests.ok((select count(*) = 1 and bool_and(reason = 'not_a_library_path') from private.parse_library_path('library/a/b/c/d/e/f.pdf')),
  'a 7-segment path is not a library path');

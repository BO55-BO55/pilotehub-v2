-- Open catalogue (website v1): visitors open published files; files uploaded in the dashboard
-- under library/… become documents; read functions used by the website.
-- Runs after 010 and 020 as the database owner, like the dashboard.
\set ON_ERROR_STOP 1

-- ---------------------------------------------------------------------------
\echo '# Library uploads become documents'
update public.site_settings set value = 'true'::jsonb where key = 'catalogue.open_access';

insert into storage.objects (bucket_id, name, metadata) values
  ('documents', 'library/9th-grade/math/exams/Controle math 2.pdf', '{"size": 412000, "mimetype": "application/pdf"}'),
  ('documents', 'library/9th-grade/math/devoir-synthese/Synthese_math_1.pdf', '{"size": 300000, "mimetype": "application/pdf"}'),
  ('documents', 'library/9th-grade/math/courses/Fonctions.docx',
    '{"size": 20000, "mimetype": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}'),
  ('documents', 'library/9th-grade/math/courses/.emptyFolderPlaceholder', null),
  ('documents', 'library/9th-grade/chemistry/courses/Atomes.pdf', '{"size": 1000, "mimetype": "application/pdf"}'),
  ('documents', 'library/9th-grade/math/courses/notes.exe', '{"size": 1000}');

insert into tests.ids select 'lib_exam', document_id from public.document_files
  where object_path = 'library/9th-grade/math/exams/Controle math 2.pdf';
insert into tests.ids select 'lib_synth', document_id from public.document_files
  where object_path = 'library/9th-grade/math/devoir-synthese/Synthese_math_1.pdf';
insert into tests.ids select 'lib_course', document_id from public.document_files
  where object_path = 'library/9th-grade/math/courses/Fonctions.docx';

select tests.ok((
    select d.status = 'published' and d.title = 'Controle math 2' and d.slug = 'controle-math-2'
      and d.file_type = 'pdf' and d.file_size_bytes = 412000 and d.published_at is not null
    from public.documents d where d.id = tests.id('lib_exam')
  ), 'a file uploaded to library/{grade}/{subject}/{category}/ is published with its file name as title');
select tests.ok((
    select g.code = '9b' and s.code = 'math' and c.code = 'exams' and dt.code = 'devoir_controle'
    from public.documents d
    join public.grades g on g.id = d.grade_id
    join public.subjects s on s.id = d.subject_id
    join public.categories c on c.id = d.category_id
    join public.document_types dt on dt.id = d.document_type_id
    where d.id = tests.id('lib_exam')
  ), 'folder names choose the grade, the subject and the category (its first document type)');
select tests.ok((
    select dt.code = 'devoir_synthese' and d.title = 'Synthese math 1'
    from public.documents d join public.document_types dt on dt.id = d.document_type_id
    where d.id = tests.id('lib_synth')
  ), 'a document-type folder sets the type; underscores in file names become spaces');
select tests.ok((select file_type from public.documents where id = tests.id('lib_course')) = 'docx',
  'other document formats are published and labelled by extension');
select tests.ok((select count(*) from public.document_files where object_path like 'library/%') = 3,
  'folder placeholders, unknown folders and unsupported files are not published');
select tests.ok(exists (
    select 1 from public.audit_log
    where action = 'library.file_skipped' and target_id = 'library/9th-grade/chemistry/courses/Atomes.pdf'
      and metadata ->> 'reason' = 'unknown_subject'
  ), 'skipped uploads are explained in the audit log');
select tests.ok(not exists (select 1 from public.audit_log where target_id like '%.emptyFolderPlaceholder'),
  'folder placeholders are ignored silently');

-- ---------------------------------------------------------------------------
\echo '# Visitors open published files'
select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows('select 1 from public.site_settings where key = ''catalogue.open_access''') = 1,
  'visitors can read the open access setting');
select tests.ok(public.document_access(tests.id('lib_exam')) = 'full',
  'visitors have full access to published documents while open access is on');
select tests.ok(tests.rows('select 1 from storage.objects where name = ''library/9th-grade/math/exams/Controle math 2.pdf''') = 1,
  'visitors can read a published library file through Storage (signed URLs)');
select tests.ok(tests.rows('select 1 from storage.objects where name = ''library/9th-grade/math/courses/notes.exe''') = 0,
  'files that are not documents stay private');
select tests.ok((select object_path from public.get_document_file(tests.id('lib_exam')))
    = 'library/9th-grade/math/exams/Controle math 2.pdf',
  'get_document_file returns the file of a readable document');
select tests.ok(tests.rows(format('select id, title, sort_order, file_type from public.documents where id = %L',
    tests.id('lib_exam'))) = 1,
  'visitors read display order and file type');
select tests.throws('select external_url from public.documents', '42501', 'visitors cannot read link targets directly');
select public.record_document_event(tests.id('lib_exam'), 'download');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Search'
select tests.claims_for(null);
set role anon;
select tests.ok(exists (select 1 from public.search_documents('MATH') where id = tests.id('lib_exam'))
    and not exists (select 1 from public.search_documents('math') where id = tests.id('lib_course')),
  'search matches titles, case-insensitively');
select tests.ok(exists (select 1 from public.search_documents('contrôle') where id = tests.id('lib_exam')),
  'search ignores accents');
select tests.ok(exists (select 1 from public.search_documents('ontrol') where id = tests.id('lib_exam')),
  'search matches part of a word');
select tests.ok(not exists (select 1 from public.search_documents('math', 'courses') where id = tests.id('lib_exam')),
  'search can be limited to one category');
select tests.ok(exists (select 1 from public.search_documents('', 'courses') where id = tests.id('lib_course')),
  'an empty query lists the recent documents of a category');
select tests.ok(tests.rows('select 1 from public.search_documents(''%'')') = 0,
  'LIKE wildcards in a query are matched literally');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Dashboard edits'
update public.documents set sort_order = 1, description = 'Second term test' where id = tests.id('lib_exam');
update public.curriculum set description = 'Numbers, functions and geometry.'
where grade_id = (select id from public.grades where code = '9b')
  and subject_id = (select id from public.subjects where code = 'math')
  and section_id is null;

insert into public.documents (title, grade_id, subject_id, document_type_id, external_url, status)
values (
  'Cours vidéo : fonctions',
  (select id from public.grades where code = '9b'),
  (select id from public.subjects where code = 'math'),
  (select id from public.document_types where code = 'course'),
  'https://example.org/video',
  'published'
);
insert into tests.ids select 'lib_link', id from public.documents where title = 'Cours vidéo : fonctions';
select tests.ok((
    select d.slug = 'cours-video-fonctions' and d.file_type = 'link' and d.published_at is not null
      and d.category_id = (select id from public.categories where code = 'courses')
    from public.documents d where d.id = tests.id('lib_link')
  ), 'a link document needs only a title, grade, subject, type, URL and status');
select tests.throws(format(
    'insert into public.documents (title, grade_id, subject_id, document_type_id, status) values (%L, %s, %s, %s, %L)',
    'Sans fichier', (select id from public.grades where code = '9b'), (select id from public.subjects where code = 'math'),
    (select id from public.document_types where code = 'course'), 'published'), '23514',
  'a published document needs a file or a link');
select tests.throws(format(
    'insert into public.documents (title, grade_id, subject_id, document_type_id, external_url) values (%L, %s, %s, %s, %L)',
    'Lien', (select id from public.grades where code = '9b'), (select id from public.subjects where code = 'math'),
    (select id from public.document_types where code = 'course'), 'http://example.org'), '23514',
  'links must use https');

select tests.claims_for(null);
set role anon;
select tests.ok((select sort_order from public.documents where id = tests.id('lib_exam')) = 1,
  'display order edited in the dashboard is public');
select tests.ok((
    select c.description from public.curriculum c
    join public.grades g on g.id = c.grade_id
    join public.subjects s on s.id = c.subject_id
    where g.code = '9b' and s.code = 'math' and c.section_id is null
  ) = 'Numbers, functions and geometry.', 'course descriptions are public');
select tests.ok((select external_url from public.get_document_file(tests.id('lib_link'))) = 'https://example.org/video',
  'visitors get a link through get_document_file');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Storage changes follow the documents'
update storage.objects set name = 'library/9th-grade/physics/exams/Controle math 2.pdf'
where bucket_id = 'documents' and name = 'library/9th-grade/math/exams/Controle math 2.pdf';
select tests.ok((
    select s.code = 'physics' and d.description = 'Second term test' and d.status = 'published'
    from public.documents d join public.subjects s on s.id = d.subject_id
    where d.id = tests.id('lib_exam')
  ), 'moving a file to another folder moves its document and keeps dashboard edits');

-- Supabase only allows direct deletes from storage tables when this setting is on.
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.objects where bucket_id = 'documents' and name = 'library/9th-grade/physics/exams/Controle math 2.pdf';
select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows(format('select 1 from public.documents where id = %L', tests.id('lib_exam'))) = 0,
  'deleting the file removes its document from the website');
select tests.ok(not exists (select 1 from public.search_documents('controle math 2') where id = tests.id('lib_exam')),
  'a deleted file disappears from search');
reset role;

insert into storage.objects (bucket_id, name, metadata)
values ('documents', 'library/9th-grade/physics/exams/Controle math 2.pdf', '{"size": 413000, "mimetype": "application/pdf"}');
select tests.ok((
    select d.status = 'published' and d.deleted_at is null and d.file_size_bytes = 413000
    from public.documents d where d.id = tests.id('lib_exam')
  ), 'uploading the file again restores the same document');

insert into storage.objects (bucket_id, name, metadata)
values ('documents', 'library/9th-grade/math/courses/Huge.pdf', '{"size": 99999999, "mimetype": "application/pdf"}');
select tests.ok(exists (select 1 from storage.objects where name = 'library/9th-grade/math/courses/Huge.pdf')
    and not exists (select 1 from public.document_files where object_path = 'library/9th-grade/math/courses/Huge.pdf')
    and exists (select 1 from public.audit_log where action = 'library.sync_failed'
                and target_id = 'library/9th-grade/math/courses/Huge.pdf'),
  'a file the catalogue cannot accept is still stored; the failure is logged');

-- ---------------------------------------------------------------------------
\echo '# Open access off (account model)'
update public.site_settings set value = 'false'::jsonb where key = 'catalogue.open_access';
select tests.claims_for(null);
set role anon;
select tests.ok(public.document_access(tests.id('lib_exam')) = 'locked',
  'with open access off, published files are locked for visitors again');
select tests.ok(tests.rows(format('select 1 from public.get_document_file(%L)', tests.id('lib_exam'))) = 0,
  'get_document_file returns nothing for a locked document');
select tests.ok(tests.rows('select 1 from storage.objects where name like ''library/%''') = 0,
  'visitors cannot read library files while locked');
select tests.ok(tests.rows(format('select id, title from public.documents where id = %L', tests.id('lib_exam'))) = 1,
  'catalogue metadata stays public');
reset role;
update public.site_settings set value = 'true'::jsonb where key = 'catalogue.open_access';

\echo '# done'

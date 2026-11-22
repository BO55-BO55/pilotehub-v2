-- Security tests for the RLS policies, column grants, storage policies and admin functions.
-- Each assertion prints "ok - …"; the first failure aborts with "not ok - …".
\set ON_ERROR_STOP 1
\set admin  'a0000000-0000-4000-8000-000000000001'
\set s1     '10000000-0000-4000-8000-000000000001'
\set s2     '10000000-0000-4000-8000-000000000002'
\set sneaky '10000000-0000-4000-8000-000000000003'
\set prof   '20000000-0000-4000-8000-000000000001'

-- These tests cover the account-based access model (restricted files need a signed-in user).
-- The website currently runs with `catalogue.open_access` on; 030_open_catalogue.sql covers that.
update public.site_settings set value = 'false'::jsonb where key = 'catalogue.open_access';

-- ---------------------------------------------------------------------------
\echo '# Accounts and roles'
insert into auth.users (id, email, raw_user_meta_data) values
  (:'admin', 'admin@example.test', '{"display_name":"Admin"}'),
  (:'s1', 's1@example.test', '{"display_name":"Student One","grade_code":"9b"}'),
  (:'s2', 's2@example.test', '{"display_name":"Student Two"}'),
  (:'sneaky', 'sneaky@example.test', '{"display_name":"Sneaky","role":"admin","status":"active"}'),
  (:'prof', 'prof@example.test', '{"display_name":"Future Professor"}');

select tests.ok((select count(*) from public.profiles) = 5, 'a profile is created for every new auth user');
select tests.ok((select role from public.profiles where id = :'sneaky') = 'student',
  'role in sign-up metadata is ignored: new accounts are students');
select tests.ok((select g.code from public.profiles p join public.grades g on g.id = p.grade_id where p.id = :'s1') = '9b',
  'grade from sign-up metadata is applied');

-- Bootstrap the first administrator the way the project owner does (SQL editor).
update public.profiles set role = 'admin' where id = :'admin';

select tests.claims_for(:'s1');
set role authenticated;
select tests.throws(format('update public.profiles set role = %L where id = %L', 'admin', :'s1'), '42501',
  'student cannot change their own role');
select tests.throws(format('update public.profiles set status = %L where id = %L', 'active', :'s1'), '42501',
  'student cannot change their own account status');
select tests.throws(format('select public.admin_set_role(%L, %L)', :'s1', 'admin'), '42501',
  'student cannot call admin_set_role');
select tests.throws('insert into public.profiles (id) values (gen_random_uuid())', '42501',
  'student cannot insert profiles');
update public.profiles set display_name = 'Student 1' where id = :'s1';
select tests.ok((select display_name from public.profiles where id = :'s1') = 'Student 1', 'student can rename themselves');
update public.profiles set display_name = 'Hacked' where id = :'s2';
select tests.ok(tests.rows('select 1 from public.profiles') = 1, 'student sees only their own profile');
reset role;
select tests.ok((select display_name from public.profiles where id = :'s2') = 'Student Two', 'student cannot rename someone else');

select tests.claims_for(:'admin');
set role authenticated;
select tests.throws(format('select public.admin_set_role(%L, %L)', :'admin', 'student'), '42501',
  'administrator cannot change their own role (prevents losing the last admin)');
select tests.throws(format('select public.admin_set_account_status(%L, %L, %L)', :'admin', 'suspended', 'x'), '42501',
  'administrator cannot suspend themselves');
select tests.ok(tests.rows('select 1 from public.profiles') = 5, 'administrator reads all profiles');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Taxonomy'
select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows('select 1 from public.grades') = 7, 'visitors can read grades');
select tests.ok(tests.rows('select 1 from public.subjects') = 14, 'visitors can read subjects');
select tests.throws('insert into public.subjects (code, slug, name_en, name_fr, name_ar) values (''x'', ''x'', ''x'', ''x'', ''x'')', '42501',
  'visitors cannot change the taxonomy');
reset role;
select tests.claims_for(:'s1');
set role authenticated;
select tests.throws('insert into public.subjects (code, slug, name_en, name_fr, name_ar) values (''x'', ''x'', ''x'', ''x'', ''x'')', '42501',
  'students cannot change the taxonomy');
reset role;
select tests.claims_for(:'admin');
set role authenticated;
insert into public.subjects (code, slug, name_en, name_fr, name_ar) values ('test_subject', 'test-subject', 'T', 'T', 'T');
delete from public.subjects where code = 'test_subject';
reset role;
select tests.ok((select count(*) from public.audit_log where target_type = 'subjects' and actor_id = :'admin') = 2,
  'taxonomy changes by an administrator are audited');

-- ---------------------------------------------------------------------------
\echo '# Student submission and moderation'
select tests.claims_for(:'s1');
set role authenticated;
select public.create_document_draft(
  'Controle math 1',
  (select id from public.grades where code = '9b'),
  (select id from public.subjects where code = 'math'),
  (select id from public.document_types where code = 'devoir_controle')
);
select public.create_document_draft(
  'Série Thalès',
  (select id from public.grades where code = '9b'),
  (select id from public.subjects where code = 'math'),
  (select id from public.document_types where code = 'exercise_series')
);
select tests.throws(format('select public.attach_document_file(%L, %L, %L, 1000, 3, %L)',
  gen_random_uuid(), 'x/v1.pdf', repeat('a', 64), 'a.pdf'), '42501',
  'clients cannot call attach_document_file (server only)');
reset role;
insert into tests.ids select 'doc_s1', id from public.documents where title = 'Controle math 1';
insert into tests.ids select 'doc_s1b', id from public.documents where title = 'Série Thalès';
select tests.ok((select category_id from public.documents where id = tests.id('doc_s1'))
  = (select id from public.categories where code = 'exams'), 'category is derived from the document type');
select tests.ok((select status from public.documents where id = tests.id('doc_s1')) = 'draft', 'new submissions start as drafts');

-- The server attaches the validated file with the secret key.
select tests.claims_for(null);
set role service_role;
select tests.ok(public.attach_document_file(tests.id('doc_s1'), tests.id('doc_s1') || '/v1.pdf', repeat('a', 64), 1000, 3, 'a.pdf') = 'pending',
  'a student submission becomes pending once its file is attached');
select tests.ok(public.attach_document_file(tests.id('doc_s1b'), tests.id('doc_s1b') || '/v1.pdf', repeat('b', 64), 2000, 2, 'b.pdf') = 'pending',
  'second student submission is pending');
select tests.throws(format('select public.attach_document_file(%L, %L, %L, 1000, 3, %L)',
  tests.id('doc_s1'), 'elsewhere/v2.pdf', repeat('c', 64), 'c.pdf'), '22023',
  'file must live inside the document folder');
reset role;
insert into storage.objects (bucket_id, name) values
  ('documents', tests.id('doc_s1') || '/v1.pdf'),
  ('documents', tests.id('doc_s1b') || '/v1.pdf');

select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows(format('select 1 from public.documents where id = %L', tests.id('doc_s1'))) = 0,
  'visitors cannot see pending documents');
select tests.ok(public.document_access(tests.id('doc_s1')) = 'none', 'pending document access is none for visitors');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 0,
  'visitors cannot read the file of a pending document');
reset role;

select tests.claims_for(:'s2');
set role authenticated;
select tests.ok(tests.rows(format('select 1 from public.documents where id = %L', tests.id('doc_s1'))) = 0,
  'other students cannot see a pending submission');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 0,
  'other students cannot read the file of a pending submission');
update public.documents set title = 'vandalised' where id = tests.id('doc_s1b');
select tests.throws(format('select public.admin_moderate_document(%L, %L)', tests.id('doc_s1'), 'approved'), '42501',
  'students cannot moderate');
select tests.ok(tests.rows('select 1 from public.audit_log') = 0, 'students cannot read the audit log');
select tests.ok(tests.rows('select 1 from public.document_files') = 0, 'students cannot read storage paths');
reset role;
select tests.ok((select title from public.documents where id = tests.id('doc_s1b')) = 'Série Thalès',
  'students cannot edit someone else''s submission');

select tests.claims_for(:'s1');
set role authenticated;
select tests.ok(public.document_access(tests.id('doc_s1')) = 'full', 'the uploader can open their own pending document');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 1,
  'the uploader can read their own pending file');
update public.documents set title = 'Série Thalès et applications' where id = tests.id('doc_s1b');
select tests.throws(format('update public.documents set status = %L where id = %L', 'published', tests.id('doc_s1b')), '42501',
  'uploaders cannot publish their own document');
select tests.throws(format('update public.documents set is_public_preview = true where id = %L', tests.id('doc_s1')), '42501',
  'uploaders cannot mark a document as public preview');
reset role;
select tests.ok((select title from public.documents where id = tests.id('doc_s1b')) = 'Série Thalès et applications',
  'uploaders can edit their own pending submission');

select tests.claims_for(:'admin');
set role authenticated;
select tests.throws(format('select public.admin_moderate_document(%L, %L)', tests.id('doc_s1b'), 'rejected'), '22023',
  'rejecting requires a reason');
select public.admin_moderate_document(tests.id('doc_s1'), 'approved');
select public.admin_moderate_document(tests.id('doc_s1b'), 'rejected', 'duplicate', 'Already in the library');
reset role;
select tests.ok((select status from public.documents where id = tests.id('doc_s1')) = 'published', 'approval publishes the document');
select tests.ok((select published_at is not null from public.documents where id = tests.id('doc_s1')), 'approval sets published_at');
select tests.ok(exists (select 1 from public.audit_log where action = 'document.approved' and actor_id = :'admin'
  and target_id = tests.id('doc_s1')::text), 'approval is recorded in the audit log with the administrator');
select tests.ok(exists (select 1 from public.moderation_decisions where document_id = tests.id('doc_s1b') and decision = 'rejected'),
  'rejection is recorded as a moderation decision');

select tests.claims_for(:'s1');
set role authenticated;
select tests.ok(tests.rows(format('select 1 from public.moderation_decisions where document_id = %L', tests.id('doc_s1b'))) = 1,
  'the uploader can read the rejection reason');
update public.documents set title = 'Edited after publication' where id = tests.id('doc_s1');
reset role;
select tests.ok((select title from public.documents where id = tests.id('doc_s1')) = 'Controle math 1',
  'uploaders cannot edit a published document');

-- ---------------------------------------------------------------------------
\echo '# Restricted versus public-preview access'
select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows(format('select id, title from public.documents where id = %L', tests.id('doc_s1'))) = 1,
  'visitors can discover published documents');
select tests.ok(public.document_access(tests.id('doc_s1')) = 'locked', 'restricted document is locked for visitors');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 0,
  'visitors cannot read a restricted file through Storage');
select tests.throws('select current_file_id from public.documents', '42501', 'visitors cannot read file pointers');
select tests.throws('select * from public.document_files', '42501', 'visitors cannot read file records');
select tests.throws(format('select public.record_document_event(%L, %L)', tests.id('doc_s1'), 'download'), '42501',
  'visitors cannot download a restricted document');
reset role;

select tests.claims_for(:'s2');
set role authenticated;
select tests.ok(public.document_access(tests.id('doc_s1')) = 'full', 'signed-in students have full access to published documents');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 1,
  'signed-in students can read a published file through Storage');
select public.record_document_event(tests.id('doc_s1'), 'download');
reset role;

-- Public preview designation.
select tests.claims_for(:'s1');
set role authenticated;
select tests.throws(format('select public.admin_set_public_preview(%L, true)', tests.id('doc_s1')), '42501',
  'students cannot designate public previews');
reset role;

select tests.claims_for(:'admin');
set role authenticated;
select tests.throws(format('select public.admin_set_public_preview(%L, true)', tests.id('doc_s1b')), '55000',
  'only published documents can be public previews');
select public.admin_set_public_preview(tests.id('doc_s1'), true);
reset role;

select tests.claims_for(null);
set role anon;
select tests.ok(public.document_access(tests.id('doc_s1')) = 'preview', 'designated document is readable as a preview');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 1,
  'visitors can read a designated preview file through Storage');
select public.record_document_event(tests.id('doc_s1'), 'preview');
select tests.throws(format('select public.record_document_event(%L, %L)', tests.id('doc_s1'), 'download'), '42501',
  'visitors still cannot download a preview document');
reset role;

-- An administrator uploads a second exam in the same section: published directly.
select tests.claims_for(:'admin');
set role authenticated;
select public.create_document_draft('Controle math 2',
  (select id from public.grades where code = '9b'),
  (select id from public.subjects where code = 'math'),
  (select id from public.document_types where code = 'devoir_controle'));
reset role;
insert into tests.ids select 'doc_admin', id from public.documents where title = 'Controle math 2';
select tests.claims_for(null);
set role service_role;
select tests.ok(public.attach_document_file(tests.id('doc_admin'), tests.id('doc_admin') || '/v1.pdf', repeat('d', 64), 1500, 4, 'd.pdf') = 'published',
  'administrator uploads are published directly');
reset role;
insert into storage.objects (bucket_id, name) values ('documents', tests.id('doc_admin') || '/v1.pdf');

select tests.claims_for(:'admin');
set role authenticated;
select public.admin_set_public_preview(tests.id('doc_admin'), true, true);
reset role;
select tests.ok(not (select is_public_preview from public.documents where id = tests.id('doc_s1'))
  and (select is_public_preview from public.documents where id = tests.id('doc_admin')),
  'replacing the preview moves it to the new document in the same section');

select tests.claims_for(null);
set role anon;
select tests.ok(public.document_access(tests.id('doc_s1')) = 'locked', 'the replaced document is restricted again');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 0,
  'the replaced document''s file is no longer readable by visitors');
reset role;

select tests.claims_for(:'admin');
set role authenticated;
select public.admin_set_public_preview(tests.id('doc_admin'), false);
reset role;
select tests.ok((select count(*) from public.documents where is_public_preview) = 0, 'administrators can remove a preview');
select tests.ok(exists (select 1 from public.audit_log where action = 'document.preview_removed'), 'preview changes are audited');

-- ---------------------------------------------------------------------------
\echo '# Duplicates'
select tests.claims_for(:'s2');
set role authenticated;
select public.create_document_draft('Copy of controle 2',
  (select id from public.grades where code = '9b'),
  (select id from public.subjects where code = 'math'),
  (select id from public.document_types where code = 'devoir_controle'));
reset role;
insert into tests.ids select 'doc_dup', id from public.documents where title = 'Copy of controle 2';
select tests.claims_for(null);
set role service_role;
select tests.throws(format('select public.attach_document_file(%L, %L, %L, 1500, 4, %L)',
  tests.id('doc_dup'), tests.id('doc_dup') || '/v1.pdf', repeat('d', 64), 'd.pdf'), 'P0001',
  'the same file cannot be attached to a second live document');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Professor verification'
select tests.claims_for(:'prof');
set role authenticated;
insert into storage.objects (bucket_id, name, owner) values ('verification', :'prof' || '/proof.pdf', :'prof');
select tests.throws(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)',
  'verification', :'s1' || '/proof.pdf', :'prof'), '42501', 'applicants cannot upload into someone else''s folder');
select tests.throws(format('select public.submit_professor_application(%L, %L, %L, %L, %L::smallint[], %L::smallint[], %L)',
  'Future Professor', 'prof@school.tn', 'Lycée Pilote', 'Teacher', '{4}', '{3}', :'s1' || '/proof.pdf'), '22023',
  'proof must be in the applicant''s own folder');
select public.submit_professor_application('Future Professor', 'prof@school.tn', 'Lycée Pilote', 'Teacher',
  array[(select id from public.subjects where code = 'math'), (select id from public.subjects where code = 'physics')],
  array[(select id from public.grades where code = '9b')],
  :'prof' || '/proof.pdf');
select tests.throws(format('select public.submit_professor_application(%L, %L, %L, %L, %L::smallint[], %L::smallint[], %L)',
  'Future Professor', 'prof@school.tn', 'Lycée Pilote', 'Teacher', '{4}', '{3}', :'prof' || '/proof.pdf'), '23505',
  'only one open application per user');
reset role;
insert into tests.ids select 'app', id from public.professor_applications where user_id = :'prof';

select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows('select 1 from storage.objects where bucket_id = ''verification''') = 0,
  'visitors can never read verification documents');
select tests.throws('select * from public.professor_applications', '42501', 'visitors cannot read applications');
reset role;
select tests.claims_for(:'s2');
set role authenticated;
select tests.ok(tests.rows('select 1 from storage.objects where bucket_id = ''verification''') = 0,
  'other users cannot read verification documents');
select tests.ok(tests.rows('select 1 from public.professor_applications') = 0, 'other users cannot read applications');
select tests.throws(format('select public.admin_decide_application(%L, %L)', tests.id('app'), 'approved'), '42501',
  'students cannot approve applications');
reset role;

select tests.claims_for(:'admin');
set role authenticated;
select tests.ok(tests.rows('select 1 from storage.objects where bucket_id = ''verification''') = 1,
  'administrators can read verification documents');
select public.admin_decide_application(tests.id('app'), 'approved');
reset role;
select tests.ok((select role from public.profiles where id = :'prof') = 'professor', 'approval grants the professor role');
select tests.ok((select not can_publish_directly from public.professor_profiles where user_id = :'prof'),
  'new professors are moderated by default');
select tests.ok((select count(*) from public.professor_subjects where user_id = :'prof') = 2, 'approved subjects are copied');

select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows('select 1 from public.professor_profiles') = 1, 'verified professor profiles are public');
reset role;

select tests.claims_for(:'prof');
set role authenticated;
select tests.throws(format('update public.professor_profiles set can_publish_directly = true where user_id = %L', :'prof'), '42501',
  'professors cannot grant themselves direct publishing');
update public.professor_profiles set bio = 'Math teacher' where user_id = :'prof';
select public.create_document_draft('Prof series 1',
  (select id from public.grades where code = '9b'),
  (select id from public.subjects where code = 'math'),
  (select id from public.document_types where code = 'exercise_series'));
update public.documents set title = 'taken over' where id = tests.id('doc_s1');
reset role;
select tests.ok((select bio from public.professor_profiles where user_id = :'prof') = 'Math teacher', 'professors edit their bio');
select tests.ok((select title from public.documents where id = tests.id('doc_s1')) = 'Controle math 1',
  'professors cannot edit documents they do not own');
insert into tests.ids select 'doc_prof1', id from public.documents where title = 'Prof series 1';

select tests.claims_for(null);
set role service_role;
select tests.ok(public.attach_document_file(tests.id('doc_prof1'), tests.id('doc_prof1') || '/v1.pdf', repeat('e', 64), 900, 1, 'e.pdf') = 'pending',
  'professor uploads wait for moderation by default');
reset role;

select tests.claims_for(:'admin');
set role authenticated;
select public.admin_set_professor_permissions(:'prof', true);
reset role;
select tests.claims_for(:'prof');
set role authenticated;
select public.create_document_draft('Prof series 2',
  (select id from public.grades where code = '9b'),
  (select id from public.subjects where code = 'math'),
  (select id from public.document_types where code = 'exercise_series'));
reset role;
insert into tests.ids select 'doc_prof2', id from public.documents where title = 'Prof series 2';
select tests.claims_for(null);
set role service_role;
select tests.ok(public.attach_document_file(tests.id('doc_prof2'), tests.id('doc_prof2') || '/v1.pdf', repeat('f', 64), 900, 1, 'f.pdf') = 'published',
  'professors with granted permission publish directly');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Suspension'
select tests.claims_for(:'admin');
set role authenticated;
select tests.throws(format('select public.admin_set_account_status(%L, %L, %L)', :'s2', 'suspended', ''), '22023',
  'suspension requires a reason');
select public.admin_set_account_status(:'s2', 'suspended', 'Abusive comments');
reset role;
select tests.claims_for(:'s2');
set role authenticated;
select tests.ok(public.document_access(tests.id('doc_s1')) = 'locked', 'suspended accounts lose access to restricted documents');
select tests.ok(tests.rows(format('select 1 from storage.objects where name like %L', tests.id('doc_s1') || '%')) = 0,
  'suspended accounts cannot read restricted files through Storage');
select tests.throws(format('insert into public.bookmarks (user_id, document_id) values (%L, %L)', :'s2', tests.id('doc_s1')), '42501',
  'suspended accounts cannot bookmark');
select tests.throws(format('select public.create_document_draft(%L, 3::smallint, 4::smallint, 4::smallint)', 'x'), '42501',
  'suspended accounts cannot contribute');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Bookmarks, events and storage uploads'
select tests.claims_for(:'s1');
set role authenticated;
insert into public.bookmarks (user_id, document_id) values (:'s1', tests.id('doc_admin'));
select tests.throws(format('insert into public.bookmarks (user_id, document_id) values (%L, %L)', :'s2', tests.id('doc_admin')), '42501',
  'users cannot bookmark on behalf of someone else');
insert into storage.objects (bucket_id, name, owner) values ('incoming', :'s1' || '/upload-1.pdf', :'s1');
select tests.throws(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)',
  'incoming', :'s2' || '/upload-1.pdf', :'s1'), '42501', 'users cannot upload into another user''s incoming folder');
select tests.throws(format('insert into storage.objects (bucket_id, name, owner) values (%L, %L, %L)',
  'documents', tests.id('doc_s1') || '/v9.pdf', :'s1'), '42501', 'users cannot write into the documents bucket');
reset role;
select tests.claims_for(:'admin');
set role authenticated;
select tests.ok(tests.rows('select 1 from public.bookmarks') = 0, 'bookmarks are private, even from administrators');
select tests.ok(tests.rows('select 1 from public.document_events') = 0, 'event history is private to each user');
reset role;
select tests.claims_for(null);
set role anon;
select tests.throws(format('insert into storage.objects (bucket_id, name) values (%L, %L)', 'incoming', 'x/y.pdf'), '42501',
  'visitors cannot upload');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Reviews, FAQ and platform figures'
select tests.claims_for(:'s1');
set role authenticated;
select public.submit_review(5::smallint, 'Very useful');
reset role;
insert into tests.ids select 'review', id from public.reviews where user_id = :'s1';
select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows('select id from public.reviews') = 0, 'new reviews are hidden until approved');
reset role;
select tests.claims_for(:'admin');
set role authenticated;
select public.admin_moderate_review(tests.id('review'), 'visible');
insert into public.faq_items (question, answer, is_published) values ('Draft question?', 'Draft answer', false);
reset role;
select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows('select id, rating, comment from public.reviews') = 1, 'approved reviews are public');
select tests.throws('select user_id from public.reviews', '42501', 'visitors cannot see who wrote a review');
select tests.ok(tests.rows('select 1 from public.faq_items') = 0, 'unpublished FAQ entries are hidden');
select tests.ok((public.platform_figures() ->> 'rating_count')::int = 1, 'platform figures count visible reviews');
select tests.ok((public.platform_figures() ->> 'published_documents')::int = 3, 'platform figures count published documents');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Audit log integrity'
select tests.throws('delete from public.audit_log', '42501', 'the audit log cannot be deleted, even by the owner role');
select tests.throws('update public.audit_log set action = ''tampered''', '42501', 'the audit log cannot be edited');
select tests.claims_for(:'admin');
set role authenticated;
select tests.ok(tests.rows('select 1 from public.audit_log') > 10, 'administrators can read the audit log');
select tests.throws('insert into public.audit_log (action, target_type) values (''fake.entry'', ''x'')', '42501',
  'nobody can write audit entries directly');
reset role;

\echo '# done'

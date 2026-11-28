-- Student accounts: each student's school choice (grade, and a section in a grade with sections),
-- stored on their own profile (migration 20261128000100). Two students sign up, each chooses, and
-- each sees and changes only their own choice; a section must belong to the chosen grade.
-- Uses the real taxonomy (grades, grade_sections) from the migrations. Runs after 010-040.
\set ON_ERROR_STOP 1
\set amel  '50000000-0000-4000-8000-000000000001'
\set badr  '50000000-0000-4000-8000-000000000002'
\set susp  '50000000-0000-4000-8000-000000000003'

-- ---------------------------------------------------------------------------
\echo '# Sign-up creates a student profile with no school choice yet'
insert into auth.users (id, email, raw_user_meta_data) values
  (:'amel', 'amel@example.test', '{"display_name":"Amel"}'),
  (:'badr', 'badr@example.test', '{"display_name":"Badr","section_code":"maths","role":"admin"}'),
  (:'susp', 'suspended@example.test', '{}');

select tests.ok((select count(*) = 3 from public.profiles where id in (:'amel', :'badr', :'susp')),
  'every new auth user gets a profile');
select tests.ok((select bool_and(role = 'student' and grade_id is null and section_id is null)
                 from public.profiles where id in (:'amel', :'badr', :'susp')),
  'new profiles are students with no grade and no section (sign-up metadata cannot set a section or a role)');

-- ---------------------------------------------------------------------------
\echo '# A student saves their own choice'
select tests.claims_for(:'amel');
set role authenticated;
update public.profiles
set grade_id = (select id from public.grades where slug = 'baccalaureate'),
    section_id = (select id from public.sections where code = 'sciences_tech')
where id = :'amel';
select tests.ok((select g.slug || '/' || s.code from public.profiles p
                 join public.grades g on g.id = p.grade_id join public.sections s on s.id = p.section_id
                 where p.id = :'amel') = 'baccalaureate/sciences_tech',
  'a student chooses Bac · Sciences techniques');
select tests.ok(tests.rows('select 1 from public.profiles') = 1, 'a student reads only their own profile');

select tests.throws(
  format('update public.profiles set section_id = (select id from public.sections where code = %L) where id = %L', 'sciences', :'amel'),
  '23514', 'a section of another grade is refused (Sciences is a 2ème section, not a Bac one)');
select tests.throws(
  format('update public.profiles set grade_id = (select id from public.grades where slug = %L) where id = %L', 'freshman', :'amel'),
  '23514', 'changing to a grade without sections while keeping the old section is refused');
update public.profiles set grade_id = (select id from public.grades where slug = 'freshman'), section_id = null where id = :'amel';
select tests.ok((select g.slug from public.profiles p join public.grades g on g.id = p.grade_id where p.id = :'amel') = 'freshman'
                and (select section_id is null from public.profiles where id = :'amel'),
  'a grade without sections is saved with no section');
select tests.throws(
  format('update public.profiles set section_id = (select id from public.sections where code = %L) where id = %L', 'maths', :'amel'),
  '23514', 'a grade without sections accepts no section');
update public.profiles
set grade_id = (select id from public.grades where slug = 'baccalaureate'),
    section_id = (select id from public.sections where code = 'sciences_tech')
where id = :'amel';
select tests.throws(format('update public.profiles set role = %L where id = %L', 'admin', :'amel'), '42501',
  'a student still cannot change their role');
reset role;

-- ---------------------------------------------------------------------------
\echo '# A second student, isolated from the first'
select tests.claims_for(:'badr');
set role authenticated;
select tests.ok(tests.rows('select 1 from public.profiles') = 1, 'the second student also reads only their own profile');
select tests.ok(tests.rows(format('select 1 from public.profiles where id = %L', :'amel')) = 0,
  'the second student cannot read the first student''s choice');
update public.profiles
set grade_id = (select id from public.grades where slug = 'sophomore'),
    section_id = (select id from public.sections where code = 'lettres')
where id = :'badr';
-- Attempts on the first student's row: RLS hides it, so nothing is updated.
update public.profiles set section_id = (select id from public.sections where code = 'maths') where id = :'amel';
update public.profiles set grade_id = null, section_id = null where id = :'amel';
reset role;

select tests.ok((select g.slug || '/' || s.code from public.profiles p
                 join public.grades g on g.id = p.grade_id join public.sections s on s.id = p.section_id
                 where p.id = :'amel') = 'baccalaureate/sciences_tech',
  'the second student cannot change the first student''s choice');

select tests.claims_for(:'amel');
set role authenticated;
select tests.ok((select g.slug || '/' || s.code from public.profiles p
                 join public.grades g on g.id = p.grade_id join public.sections s on s.id = p.section_id) = 'baccalaureate/sciences_tech',
  'the first student sees their own choice: Bac · Sciences techniques');
reset role;
select tests.claims_for(:'badr');
set role authenticated;
select tests.ok((select g.slug || '/' || s.code from public.profiles p
                 join public.grades g on g.id = p.grade_id join public.sections s on s.id = p.section_id) = 'sophomore/lettres',
  'the second student sees their own choice: 2ème · Lettres');
reset role;

-- ---------------------------------------------------------------------------
\echo '# Visitors and suspended accounts'
select tests.claims_for(null);
set role anon;
select tests.throws('select 1 from public.profiles', '42501', 'visitors cannot read profiles');
select tests.throws(format('update public.profiles set grade_id = 1 where id = %L', :'amel'), '42501',
  'visitors cannot change a profile');
reset role;

update public.profiles set status = 'suspended' where id = :'susp';
select tests.claims_for(:'susp');
set role authenticated;
update public.profiles set grade_id = (select id from public.grades where slug = 'freshman') where id = :'susp';
reset role;
select tests.ok((select grade_id is null from public.profiles where id = :'susp'),
  'a suspended account cannot change its choice');

-- ---------------------------------------------------------------------------
\echo '# The catalogue stays public'
select tests.claims_for(null);
set role anon;
select tests.ok(tests.rows('select 1 from public.grades') = 7 and tests.rows('select 1 from public.grade_sections') > 0,
  'grades and their sections are still readable without an account');
reset role;

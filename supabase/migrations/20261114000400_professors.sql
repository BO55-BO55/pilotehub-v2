-- Verified professors and verification applications.
--
--  * A professor_profiles row exists only once an administrator approves an application
--    (via admin_decide_application). It is the public profile.
--  * can_publish_directly defaults to FALSE: professor uploads are moderated until an
--    administrator explicitly grants direct publishing.
--  * Applications hold private proof documents; only the applicant and administrators
--    can read them.

create table public.professor_profiles (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  public_name text not null check (char_length(public_name) between 2 and 80),
  institution text check (char_length(institution) <= 120),
  bio text check (char_length(bio) <= 1000),
  is_public boolean not null default true,
  can_publish_directly boolean not null default false,
  verified_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger professor_profiles_set_updated_at
  before update on public.professor_profiles
  for each row execute function private.set_updated_at();

create table public.professor_subjects (
  user_id uuid not null references public.professor_profiles (user_id) on delete cascade,
  subject_id smallint not null references public.subjects (id) on delete cascade,
  primary key (user_id, subject_id)
);

create table public.professor_grades (
  user_id uuid not null references public.professor_profiles (user_id) on delete cascade,
  grade_id smallint not null references public.grades (id) on delete cascade,
  primary key (user_id, grade_id)
);

create table public.professor_applications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  contact_email text not null check (contact_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(contact_email) <= 254),
  contact_email_verified_at timestamptz,
  institution text not null check (char_length(institution) between 2 and 120),
  professional_status text not null check (char_length(professional_status) between 2 and 60),
  photo_path text,
  proof_path text,
  notes text check (char_length(notes) <= 1000),
  status public.application_status not null default 'pending',
  decision_reason text check (char_length(decision_reason) <= 500),
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
-- One open application per user.
create unique index professor_applications_one_open_idx
  on public.professor_applications (user_id)
  where status in ('pending', 'needs_info');
create index professor_applications_queue_idx on public.professor_applications (status, created_at);
create trigger professor_applications_set_updated_at
  before update on public.professor_applications
  for each row execute function private.set_updated_at();

create table public.application_subjects (
  application_id uuid not null references public.professor_applications (id) on delete cascade,
  subject_id smallint not null references public.subjects (id) on delete cascade,
  primary key (application_id, subject_id)
);

create table public.application_grades (
  application_id uuid not null references public.professor_applications (id) on delete cascade,
  grade_id smallint not null references public.grades (id) on delete cascade,
  primary key (application_id, grade_id)
);

-- Privileges and RLS -----------------------------------------------------------
alter table public.professor_profiles enable row level security;
alter table public.professor_subjects enable row level security;
alter table public.professor_grades enable row level security;
alter table public.professor_applications enable row level security;
alter table public.application_subjects enable row level security;
alter table public.application_grades enable row level security;

revoke all on table public.professor_profiles, public.professor_subjects, public.professor_grades,
  public.professor_applications, public.application_subjects, public.application_grades
  from anon, authenticated;

-- Public profiles: readable by everyone when public and the account is active.
grant select on table public.professor_profiles, public.professor_subjects, public.professor_grades to anon, authenticated;
-- A professor edits only presentation fields; permissions are admin-only.
grant update (institution, bio, is_public) on table public.professor_profiles to authenticated;

create function private.is_listed_professor(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.professor_profiles pp
    join public.profiles p on p.id = pp.user_id
    where pp.user_id = p_user_id and pp.is_public and p.status = 'active' and p.role = 'professor'
  )
$$;
grant execute on function private.is_listed_professor(uuid) to anon, authenticated;

create policy "public professor profiles are visible"
  on public.professor_profiles for select to anon, authenticated
  using ((select private.is_listed_professor(user_id)) or user_id = (select auth.uid()) or (select private.is_admin()));

create policy "professors update their own profile"
  on public.professor_profiles for update to authenticated
  using (user_id = (select auth.uid()) and (select private.current_app_role()) = 'professor')
  with check (user_id = (select auth.uid()));

create policy "professor subjects follow profile visibility"
  on public.professor_subjects for select to anon, authenticated
  using ((select private.is_listed_professor(user_id)) or user_id = (select auth.uid()) or (select private.is_admin()));

create policy "professor grades follow profile visibility"
  on public.professor_grades for select to anon, authenticated
  using ((select private.is_listed_professor(user_id)) or user_id = (select auth.uid()) or (select private.is_admin()));

-- Applications: created and read by the applicant only through submit_professor_application();
-- direct SELECT allowed for the applicant (own rows) and administrators.
grant select on table public.professor_applications, public.application_subjects, public.application_grades to authenticated;

create policy "applicants read their own applications"
  on public.professor_applications for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create policy "application subjects follow application"
  on public.application_subjects for select to authenticated
  using (exists (
    select 1 from public.professor_applications a
    where a.id = application_id and (a.user_id = (select auth.uid()) or (select private.is_admin()))
  ));

create policy "application grades follow application"
  on public.application_grades for select to authenticated
  using (exists (
    select 1 from public.professor_applications a
    where a.id = application_id and (a.user_id = (select auth.uid()) or (select private.is_admin()))
  ));

-- Submitting an application ----------------------------------------------------
-- Only active students may apply. Status is always 'pending'. File paths must sit in
-- the applicant's own folder of the private `verification` bucket.
create function public.submit_professor_application(
  p_full_name text,
  p_contact_email text,
  p_institution text,
  p_professional_status text,
  p_subject_ids smallint[],
  p_grade_ids smallint[],
  p_proof_path text,
  p_photo_path text default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_id uuid;
begin
  if v_uid is null or private.current_app_role() is distinct from 'student' then
    raise exception 'Only active student accounts can apply for verification' using errcode = '42501';
  end if;
  if coalesce(array_length(p_subject_ids, 1), 0) = 0 or coalesce(array_length(p_grade_ids, 1), 0) = 0 then
    raise exception 'Choose at least one subject and one level' using errcode = '22023';
  end if;
  if p_proof_path is null or split_part(p_proof_path, '/', 1) <> v_uid::text then
    raise exception 'Proof document must be uploaded to your own verification folder' using errcode = '22023';
  end if;
  if p_photo_path is not null and split_part(p_photo_path, '/', 1) <> v_uid::text then
    raise exception 'Photo must be uploaded to your own verification folder' using errcode = '22023';
  end if;

  insert into public.professor_applications (
    user_id, full_name, contact_email, institution, professional_status, proof_path, photo_path, notes
  )
  values (
    v_uid, btrim(p_full_name), lower(btrim(p_contact_email)), btrim(p_institution),
    btrim(p_professional_status), p_proof_path, p_photo_path, nullif(btrim(p_notes), '')
  )
  returning id into v_id;

  insert into public.application_subjects (application_id, subject_id)
  select v_id, s.id from public.subjects s where s.id = any (p_subject_ids);
  insert into public.application_grades (application_id, grade_id)
  select v_id, g.id from public.grades g where g.id = any (p_grade_ids);

  perform private.audit('application.submitted', 'professor_application', v_id::text, '{}'::jsonb);
  return v_id;
exception
  when unique_violation then
    raise exception 'You already have an open application' using errcode = '23505';
end;
$$;
revoke all on function public.submit_professor_application(text, text, text, text, smallint[], smallint[], text, text, text) from public, anon;
grant execute on function public.submit_professor_application(text, text, text, text, smallint[], smallint[], text, text, text) to authenticated;

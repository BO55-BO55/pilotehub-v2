-- Student accounts: the student's school choice (grade, and section in a grade that has sections).
--
-- Builds on the existing account model (20261114000300_profiles.sql): one `profiles` row per auth
-- user, created by `on_auth_user_created` with role `student`; RLS lets a user read and update only
-- their own row, and column grants limit what they may change. This migration adds:
--
--  * `profiles.section_id`: the student's section. NULL in a grade without sections (and until the
--    student has chosen).
--  * A trigger that refuses a section that does not belong to the profile's grade according to the
--    taxonomy (`grade_sections`), including a section left over after the grade changes. Raises
--    23514 (check_violation). Whether a grade *needs* a section is the app's onboarding rule (a
--    student may hold a grade before choosing its section); the database guarantees that a stored
--    pair is always valid.
--  * The column grant so a signed-in student can update their own section (RLS still applies).
--
-- Nothing here touches the catalogue: courses and PDFs stay public, with or without an account.

alter table public.profiles
  add column section_id smallint references public.sections (id) on delete set null;

comment on column public.profiles.section_id is
  'The student''s section; must belong to grade_id (grade_sections). NULL in a grade without sections or until chosen.';

create function private.check_profile_section()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.section_id is not null and not exists (
    select 1 from public.grade_sections gs
    where gs.grade_id = new.grade_id and gs.section_id = new.section_id
  ) then
    raise exception 'section % does not belong to grade %', new.section_id, coalesce(new.grade_id::text, 'null')
      using errcode = '23514', hint = 'Choose a section of the selected grade (grade_sections), or none for a grade without sections.';
  end if;
  return new;
end;
$$;
revoke all on function private.check_profile_section() from public;

create trigger profiles_check_section
  before insert or update of grade_id, section_id on public.profiles
  for each row execute function private.check_profile_section();

grant update (section_id) on table public.profiles to authenticated;

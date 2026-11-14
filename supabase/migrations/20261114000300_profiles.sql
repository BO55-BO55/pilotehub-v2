-- Profiles and roles.
--
-- Security model:
--  * A profile row is created by trigger when an auth user is created. The client never
--    chooses its own role: every new account is a `student`.
--  * Users may update only display_name, grade_id and locale (column-level grants).
--    role and status change only through admin functions, which check the caller and audit.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  avatar_path text,
  role public.app_role not null default 'student',
  status public.account_status not null default 'active',
  grade_id smallint references public.grades (id) on delete set null,
  locale text not null default 'en' check (locale in ('en', 'fr', 'ar')),
  status_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index profiles_role_idx on public.profiles (role) where role <> 'student';

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function private.set_updated_at();

-- Role helpers (used by RLS policies everywhere) -----------------------------
-- SECURITY DEFINER so policies can read the caller's profile without recursion.
-- A suspended or deactivated account gets NO role: every role-based policy fails closed.
create function private.current_app_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid() and p.status = 'active'
$$;

create function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(private.current_app_role() = 'admin', false)
$$;

create function private.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_app_role() is not null
$$;

grant execute on function private.current_app_role() to anon, authenticated;
grant execute on function private.is_admin() to anon, authenticated;
grant execute on function private.is_active_user() to anon, authenticated;

-- New auth user → profile ---------------------------------------------------
create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 80);
  v_grade_code text := new.raw_user_meta_data ->> 'grade_code';
  v_grade_id smallint;
begin
  if v_grade_code is not null then
    select g.id into v_grade_id from public.grades g where g.code = v_grade_code;
  end if;
  -- role and status are never taken from client-supplied metadata.
  insert into public.profiles (id, display_name, grade_id)
  values (new.id, v_name, v_grade_id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- Privileges and RLS -----------------------------------------------------------
alter table public.profiles enable row level security;
revoke all on table public.profiles from anon, authenticated;
grant select on table public.profiles to authenticated;
grant update (display_name, grade_id, locale) on table public.profiles to authenticated;

create policy "users read their own profile"
  on public.profiles for select to authenticated
  using (id = (select auth.uid()));

create policy "admins read all profiles"
  on public.profiles for select to authenticated
  using ((select private.is_admin()));

create policy "active users update their own profile"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select private.is_active_user()))
  with check (id = (select auth.uid()));

-- Taxonomy write policies (deferred from the taxonomy migration) ---------------
do $$
declare
  t text;
begin
  foreach t in array array['cycles', 'grades', 'sections', 'grade_sections', 'subjects', 'curriculum', 'categories', 'document_types']
  loop
    execute format(
      'create policy "admins manage taxonomy" on public.%I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))',
      t
    );
  end loop;
end;
$$;

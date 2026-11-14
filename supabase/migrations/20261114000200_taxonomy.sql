-- Catalogue taxonomy: cycles → grades (→ sections) → subjects; categories → document types.
-- Publicly readable, writable by administrators only (every change is audited).

create table public.cycles (
  id smallint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name_en text not null,
  name_fr text not null,
  name_ar text not null,
  sort_order smallint not null default 0
);

create table public.grades (
  id smallint generated always as identity primary key,
  cycle_id smallint not null references public.cycles (id) on delete restrict,
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en text not null,
  name_fr text not null,
  name_ar text not null,
  has_sections boolean not null default false,
  sort_order smallint not null default 0
);
create index grades_cycle_idx on public.grades (cycle_id, sort_order);

create table public.sections (
  id smallint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name_en text not null,
  name_fr text not null,
  name_ar text not null,
  sort_order smallint not null default 0
);

create table public.grade_sections (
  grade_id smallint not null references public.grades (id) on delete cascade,
  section_id smallint not null references public.sections (id) on delete cascade,
  primary key (grade_id, section_id)
);

create table public.subjects (
  id smallint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  slug text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name_en text not null,
  name_fr text not null,
  name_ar text not null,
  glyph text,
  sort_order smallint not null default 0
);

-- Which subjects a grade (optionally a section of it) shows. section_id null = all sections.
create table public.curriculum (
  id smallint generated always as identity primary key,
  grade_id smallint not null references public.grades (id) on delete cascade,
  subject_id smallint not null references public.subjects (id) on delete cascade,
  section_id smallint references public.sections (id) on delete cascade,
  sort_order smallint not null default 0,
  unique nulls not distinct (grade_id, subject_id, section_id)
);
create index curriculum_grade_idx on public.curriculum (grade_id, sort_order);

create table public.categories (
  id smallint generated always as identity primary key,
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name_en text not null,
  name_fr text not null,
  name_ar text not null,
  sort_order smallint not null default 0
);

create table public.document_types (
  id smallint generated always as identity primary key,
  category_id smallint not null references public.categories (id) on delete restrict,
  code text not null unique check (code ~ '^[a-z0-9_]+$'),
  name_en text not null,
  name_fr text not null,
  name_ar text not null,
  sort_order smallint not null default 0
);
create index document_types_category_idx on public.document_types (category_id, sort_order);

-- Privileges and RLS -----------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['cycles', 'grades', 'sections', 'grade_sections', 'subjects', 'curriculum', 'categories', 'document_types']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant select on table public.%I to anon, authenticated', t);
    execute format('grant insert, update, delete on table public.%I to authenticated', t);
    execute format('create policy "taxonomy is public" on public.%I for select to anon, authenticated using (true)', t);
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function private.audit_row_change()',
      t
    );
  end loop;
end;
$$;
-- Write policies are added in the profiles migration, once private.is_admin() exists.

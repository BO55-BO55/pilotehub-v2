-- Documents, file versions, moderation records, reports and usage events.
--
-- Access policy (confirmed product decision):
--  * Catalogue METADATA of published documents is public, so visitors can discover them.
--  * File CONTENT of a published document is readable by:
--      - anyone, if the document is explicitly designated `is_public_preview` (view-only in the UI);
--      - any active signed-in user otherwise.
--  * Draft / pending / rejected / archived documents are visible only to their uploader and admins.
--  * `is_public_preview` is set only by administrators (admin_set_public_preview) and only on
--    published documents (CHECK constraint).
--  * Students' and professors' uploads start as drafts and become `pending` when their file is
--    attached; professors publish directly only when an administrator granted it.

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  -- URL segment only (pages are addressed by id); Arabic letters allowed, no spaces or separators.
  slug text not null check (slug ~ '^[^[:space:]/?#%\\]+$' and char_length(slug) between 1 and 80),
  title text not null check (char_length(btrim(title)) between 2 and 200),
  description text check (char_length(description) <= 2000),
  language text not null default 'fr' check (language in ('ar', 'fr', 'en', 'mixed')),
  grade_id smallint not null references public.grades (id) on delete restrict,
  section_id smallint references public.sections (id) on delete restrict,
  subject_id smallint not null references public.subjects (id) on delete restrict,
  category_id smallint not null references public.categories (id) on delete restrict,
  document_type_id smallint not null references public.document_types (id) on delete restrict,
  school_year smallint check (school_year between 1990 and 2100),
  term smallint check (term between 1 and 3),
  source text check (char_length(source) <= 200),
  uploaded_by uuid references public.profiles (id) on delete set null,
  professor_id uuid references public.professor_profiles (user_id) on delete set null,
  status public.document_status not null default 'draft',
  is_public_preview boolean not null default false,
  preview_set_by uuid references public.profiles (id) on delete set null,
  preview_set_at timestamptz,
  solution_of uuid references public.documents (id) on delete set null,
  current_file_id uuid,
  file_size_bytes bigint check (file_size_bytes > 0),
  page_count integer check (page_count > 0),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  search tsvector generated always as (
    setweight(to_tsvector('simple'::regconfig, private.immutable_unaccent(lower(title))), 'A') ||
    setweight(to_tsvector('simple'::regconfig, private.immutable_unaccent(lower(coalesce(description, '')))), 'C')
  ) stored,
  constraint documents_preview_requires_published check (not is_public_preview or status = 'published'),
  constraint documents_published_has_file check (status <> 'published' or current_file_id is not null)
);

create index documents_browse_idx
  on public.documents (grade_id, subject_id, category_id, published_at desc)
  where status = 'published' and deleted_at is null;
create index documents_search_idx on public.documents using gin (search);
create index documents_title_trgm_idx
  on public.documents using gin (private.immutable_unaccent(lower(title)) extensions.gin_trgm_ops);
create index documents_uploader_idx on public.documents (uploaded_by, created_at desc);
create index documents_status_idx on public.documents (status, created_at) where deleted_at is null;
create index documents_preview_idx
  on public.documents (grade_id, subject_id, category_id) where is_public_preview;

create trigger documents_set_updated_at
  before update on public.documents
  for each row execute function private.set_updated_at();

-- Keeps the taxonomy consistent: the type must belong to the category, the section to the grade.
create function private.check_document_taxonomy()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select dt.category_id into new.category_id from public.document_types dt where dt.id = new.document_type_id;
  if new.category_id is null then
    raise exception 'Unknown document type' using errcode = '23503';
  end if;
  if new.section_id is not null and not exists (
    select 1 from public.grade_sections gs where gs.grade_id = new.grade_id and gs.section_id = new.section_id
  ) then
    raise exception 'Section does not belong to this grade' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger documents_check_taxonomy
  before insert or update of document_type_id, grade_id, section_id on public.documents
  for each row execute function private.check_document_taxonomy();

create table public.document_files (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  version integer not null check (version > 0),
  bucket text not null default 'documents',
  object_path text not null,
  original_name text check (char_length(original_name) <= 255),
  mime_type text not null default 'application/pdf',
  size_bytes bigint not null check (size_bytes > 0 and size_bytes <= 20 * 1024 * 1024),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  page_count integer check (page_count > 0),
  uploaded_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (document_id, version),
  unique (bucket, object_path)
);
create index document_files_sha256_idx on public.document_files (sha256);

alter table public.documents
  add constraint documents_current_file_fk
  foreign key (current_file_id) references public.document_files (id) on delete set null;

create table public.moderation_decisions (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  reviewer_id uuid references public.profiles (id) on delete set null,
  decision public.moderation_decision not null,
  reason_code text check (char_length(reason_code) <= 40),
  message text check (char_length(message) <= 1000),
  created_at timestamptz not null default now()
);
create index moderation_decisions_document_idx on public.moderation_decisions (document_id, created_at desc);

create table public.document_reports (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents (id) on delete cascade,
  reporter_id uuid references public.profiles (id) on delete set null,
  kind text not null check (kind in ('error', 'copyright', 'inappropriate', 'other')),
  message text check (char_length(message) <= 1000),
  status public.report_status not null default 'open',
  handled_by uuid references public.profiles (id) on delete set null,
  handled_at timestamptz,
  created_at timestamptz not null default now()
);
create index document_reports_queue_idx on public.document_reports (status, created_at);

-- Usage events power "recently viewed", download history and aggregate analytics.
-- Visitors' events carry no identifier at all.
create table public.document_events (
  id bigint generated always as identity primary key,
  event public.document_event_type not null,
  document_id uuid not null references public.documents (id) on delete cascade,
  user_id uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index document_events_user_idx on public.document_events (user_id, event, created_at desc) where user_id is not null;
create index document_events_document_idx on public.document_events (document_id, event);
create index document_events_created_brin on public.document_events using brin (created_at);

-- Access helpers ----------------------------------------------------------------
-- 'full'    : may read and download the file
-- 'preview' : may read in the view-only viewer (visitor + designated preview)
-- 'locked'  : published but requires sign-in
-- 'none'    : not visible to this caller
create function public.document_access(p_document_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when d.id is null or d.deleted_at is not null then 'none'
    when private.is_admin() then 'full'
    when d.uploaded_by = auth.uid() and private.is_active_user() then 'full'
    when d.status <> 'published' then 'none'
    when private.is_active_user() then 'full'
    when d.is_public_preview then 'preview'
    else 'locked'
  end
  from (select 1) as one
  left join public.documents d on d.id = p_document_id
$$;
revoke all on function public.document_access(uuid) from public;
grant execute on function public.document_access(uuid) to anon, authenticated;

create function public.can_read_document_file(p_document_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.document_access(p_document_id) in ('full', 'preview')
$$;
revoke all on function public.can_read_document_file(uuid) from public;
grant execute on function public.can_read_document_file(uuid) to anon, authenticated;

-- Privileges and RLS -----------------------------------------------------------
alter table public.documents enable row level security;
alter table public.document_files enable row level security;
alter table public.moderation_decisions enable row level security;
alter table public.document_reports enable row level security;
alter table public.document_events enable row level security;

revoke all on table public.documents, public.document_files, public.moderation_decisions,
  public.document_reports, public.document_events from anon, authenticated;

-- Column-level grants: no client can change status, uploader, preview flag or file fields directly.
grant select (
  id, slug, title, description, language, grade_id, section_id, subject_id, category_id, document_type_id,
  school_year, term, source, uploaded_by, professor_id, status, is_public_preview, solution_of,
  file_size_bytes, page_count, published_at, created_at, updated_at, search
) on table public.documents to anon, authenticated;
grant select (deleted_at, current_file_id) on table public.documents to authenticated;
grant update (
  title, description, language, grade_id, section_id, subject_id, document_type_id,
  school_year, term, source, solution_of
) on table public.documents to authenticated;

create policy "published documents are discoverable"
  on public.documents for select to anon, authenticated
  using (status = 'published' and deleted_at is null);

create policy "uploaders see their own documents"
  on public.documents for select to authenticated
  using (uploaded_by = (select auth.uid()));

create policy "admins see all documents"
  on public.documents for select to authenticated
  using ((select private.is_admin()));

create policy "uploaders edit their unpublished documents"
  on public.documents for update to authenticated
  using (
    uploaded_by = (select auth.uid())
    and status in ('draft', 'pending', 'rejected')
    and deleted_at is null
    and (select private.is_active_user())
  )
  with check (uploaded_by = (select auth.uid()) and status in ('draft', 'pending', 'rejected'));

create policy "admins edit document metadata"
  on public.documents for update to authenticated
  using ((select private.is_admin()))
  with check ((select private.is_admin()));

-- File rows reveal storage paths: administrators only. The app never sends paths to browsers.
grant select on table public.document_files to authenticated;
create policy "admins read file records"
  on public.document_files for select to authenticated
  using ((select private.is_admin()));

grant select on table public.moderation_decisions to authenticated;
create policy "uploaders and admins read decisions"
  on public.moderation_decisions for select to authenticated
  using (
    (select private.is_admin())
    or exists (select 1 from public.documents d where d.id = document_id and d.uploaded_by = (select auth.uid()))
  );

grant select on table public.document_reports to authenticated;
create policy "reporters and admins read reports"
  on public.document_reports for select to authenticated
  using (reporter_id = (select auth.uid()) or (select private.is_admin()));

grant select on table public.document_events to authenticated;
create policy "users read their own events"
  on public.document_events for select to authenticated
  using (user_id = (select auth.uid()));

-- Contribution flow ---------------------------------------------------------------
-- 1. create_document_draft(): any active user (student, professor, admin) creates a draft.
-- 2. The server validates the uploaded PDF, moves it into the private `documents` bucket and
--    calls attach_document_file() with the secret key. That moves the draft to `pending`
--    (or `published` for admins and for professors with direct-publishing permission).
create function public.create_document_draft(
  p_title text,
  p_grade_id smallint,
  p_subject_id smallint,
  p_document_type_id smallint,
  p_language text default 'fr',
  p_description text default null,
  p_section_id smallint default null,
  p_school_year smallint default null,
  p_term smallint default null,
  p_source text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_role public.app_role := private.current_app_role();
  v_id uuid;
  v_recent integer;
begin
  if v_uid is null or v_role is null then
    raise exception 'Sign in with an active account to contribute' using errcode = '42501';
  end if;

  select count(*) into v_recent
  from public.documents d
  where d.uploaded_by = v_uid and d.created_at > now() - interval '1 day';
  if v_role <> 'admin' and v_recent >= 20 then
    raise exception 'Daily contribution limit reached, try again tomorrow' using errcode = '54000';
  end if;

  insert into public.documents (
    slug, title, description, language, grade_id, section_id, subject_id, category_id, document_type_id,
    school_year, term, source, uploaded_by, professor_id, status
  )
  values (
    coalesce(nullif(left(regexp_replace(lower(private.immutable_unaccent(btrim(p_title))), '[^[:alnum:]]+', '-', 'g'), 80), ''), 'document'),
    btrim(p_title), nullif(btrim(p_description), ''), p_language, p_grade_id, p_section_id, p_subject_id,
    0, -- replaced by the taxonomy trigger
    p_document_type_id, p_school_year, p_term, nullif(btrim(p_source), ''),
    v_uid,
    case when v_role = 'professor' then v_uid end,
    'draft'
  )
  returning id into v_id;

  perform private.audit('document.draft_created', 'document', v_id::text, '{}'::jsonb);
  return v_id;
end;
$$;
revoke all on function public.create_document_draft(text, smallint, smallint, smallint, text, text, smallint, smallint, smallint, text) from public, anon;
grant execute on function public.create_document_draft(text, smallint, smallint, smallint, text, text, smallint, smallint, smallint, text) to authenticated;

-- Called by the server with the secret key after validating the PDF bytes.
-- Returns the resulting status. Raises 'duplicate_document' (P0001) when the same file already
-- belongs to another live document.
create function public.attach_document_file(
  p_document_id uuid,
  p_object_path text,
  p_sha256 text,
  p_size_bytes bigint,
  p_page_count integer,
  p_original_name text
)
returns public.document_status
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.documents%rowtype;
  v_role public.app_role;
  v_direct boolean := false;
  v_dup uuid;
  v_version integer;
  v_file_id uuid;
  v_status public.document_status;
begin
  select * into v_doc from public.documents where id = p_document_id for update;
  if not found or v_doc.deleted_at is not null then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;
  if v_doc.status not in ('draft', 'pending', 'rejected') then
    raise exception 'Document is not accepting a new file' using errcode = '55000';
  end if;
  if split_part(p_object_path, '/', 1) <> p_document_id::text then
    raise exception 'Object path must be inside the document folder' using errcode = '22023';
  end if;

  select d.id into v_dup
  from public.document_files f
  join public.documents d on d.current_file_id = f.id
  where f.sha256 = lower(p_sha256) and d.id <> p_document_id and d.deleted_at is null
    and d.status <> 'archived'
  limit 1;
  if v_dup is not null then
    raise exception 'duplicate_document' using errcode = 'P0001', detail = v_dup::text;
  end if;

  select coalesce(max(version), 0) + 1 into v_version from public.document_files where document_id = p_document_id;

  insert into public.document_files (document_id, version, object_path, original_name, size_bytes, sha256, page_count, uploaded_by)
  values (p_document_id, v_version, p_object_path, left(p_original_name, 255), p_size_bytes, lower(p_sha256), p_page_count, v_doc.uploaded_by)
  returning id into v_file_id;

  select p.role into v_role from public.profiles p where p.id = v_doc.uploaded_by and p.status = 'active';
  if v_role = 'admin' then
    v_direct := true;
  elsif v_role = 'professor' then
    select coalesce(pp.can_publish_directly, false) into v_direct
    from public.professor_profiles pp where pp.user_id = v_doc.uploaded_by;
  end if;

  v_status := case when coalesce(v_direct, false) then 'published' else 'pending' end;

  update public.documents
  set current_file_id = v_file_id,
      file_size_bytes = p_size_bytes,
      page_count = p_page_count,
      status = v_status,
      published_at = case when v_status = 'published' then coalesce(published_at, now()) else published_at end
  where id = p_document_id;

  perform private.audit('document.file_attached', 'document', p_document_id::text,
    jsonb_build_object('version', v_version, 'status', v_status, 'size_bytes', p_size_bytes));
  return v_status;
end;
$$;
revoke all on function public.attach_document_file(uuid, text, text, bigint, integer, text) from public, anon, authenticated;
grant execute on function public.attach_document_file(uuid, text, text, bigint, integer, text) to service_role;

-- Records a view / preview / download for the caller after re-checking access.
create function public.record_document_event(p_document_id uuid, p_event public.document_event_type)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_access text := public.document_access(p_document_id);
begin
  if v_access = 'none' then
    raise exception 'Document not available' using errcode = '42501';
  end if;
  if p_event = 'download' and v_access <> 'full' then
    raise exception 'Sign in to download this document' using errcode = '42501';
  end if;
  if p_event = 'preview' and v_access not in ('full', 'preview') then
    raise exception 'Sign in to read this document' using errcode = '42501';
  end if;
  insert into public.document_events (event, document_id, user_id)
  values (p_event, p_document_id, auth.uid());
end;
$$;
revoke all on function public.record_document_event(uuid, public.document_event_type) from public;
grant execute on function public.record_document_event(uuid, public.document_event_type) to anon, authenticated;

create function public.report_document(p_document_id uuid, p_kind text, p_message text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_active_user() then
    raise exception 'Sign in to report a document' using errcode = '42501';
  end if;
  if public.document_access(p_document_id) = 'none' then
    raise exception 'Document not available' using errcode = '42501';
  end if;
  if (select count(*) from public.document_reports r
      where r.reporter_id = auth.uid() and r.created_at > now() - interval '1 day') >= 10 then
    raise exception 'Daily report limit reached' using errcode = '54000';
  end if;
  insert into public.document_reports (document_id, reporter_id, kind, message)
  values (p_document_id, auth.uid(), p_kind, nullif(btrim(p_message), ''))
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.report_document(uuid, text, text) from public, anon;
grant execute on function public.report_document(uuid, text, text) to authenticated;

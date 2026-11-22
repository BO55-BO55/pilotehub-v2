-- Public, student-facing catalogue (website v1: no accounts).
--
-- Product decisions for this version:
--  * Visitors browse the catalogue AND open published files without an account.
--  * Professors and administrators manage content directly in the Supabase dashboard:
--      - Storage › documents › library/{grade-slug}/{subject-slug}/{category-or-type}/{file}
--        publishes the file in that course automatically (trigger at the end of this file);
--      - Table Editor › documents: titles, descriptions, display order, link documents;
--      - Table Editor › curriculum: which subjects (courses) a grade shows, their order and description.
--
-- The account-based rules of …0500_documents are kept behind one switch: the public setting
-- `catalogue.open_access`. Set it to false when sign-in ships to restore "metadata public,
-- files for signed-in users" without another migration.

-- Courses ------------------------------------------------------------------------
-- A course is a subject taught in a grade: one `curriculum` row (grade, subject, optional
-- section, display order). It gains an optional description shown on its page.
alter table public.curriculum
  add column description text check (char_length(description) <= 1000);

-- Documents --------------------------------------------------------------------------
alter table public.documents
  add column sort_order smallint not null default 0,
  -- Short format label derived from the attached file ('pdf', 'docx'…) or 'link'.
  add column file_type text check (file_type ~ '^[a-z0-9]{1,10}$'),
  -- A document can point to an external resource instead of a stored file.
  add column external_url text check (char_length(external_url) <= 2000 and external_url ~ '^https://[^[:space:]]+$');

-- Inserts from the Table Editor may leave these empty: slug is derived from the title (below)
-- and category_id from the document type (documents_check_taxonomy).
alter table public.documents alter column slug set default '';
alter table public.documents alter column category_id set default 0;

alter table public.documents drop constraint documents_published_has_file;
alter table public.documents add constraint documents_published_has_content
  check (status <> 'published' or current_file_id is not null or external_url is not null);

create index documents_recent_idx on public.documents (published_at desc)
  where status = 'published' and deleted_at is null;

-- Visitors read the new display columns. The external URL stays hidden like storage paths:
-- clients get it from get_document_file(), which checks access first.
grant select (sort_order, file_type) on table public.documents to anon, authenticated;

-- Files registered from the dashboard have no checksum (Storage does not expose one to SQL)
-- and may have no size until Storage reports it.
alter table public.document_files alter column sha256 drop not null;
alter table public.document_files alter column size_bytes drop not null;

-- Fills what the Table Editor and the Storage trigger leave out, and keeps file_type in sync.
-- SECURITY DEFINER so the file lookup works whoever edits the row.
create function private.prepare_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text;
begin
  if new.slug is null or new.slug = '' then
    new.slug := coalesce(
      nullif(btrim(left(regexp_replace(lower(private.immutable_unaccent(btrim(new.title))), '[^[:alnum:]]+', '-', 'g'), 80), '-'), ''),
      'document'
    );
  end if;

  if new.status = 'published' and new.published_at is null then
    new.published_at := now();
  end if;

  if tg_op = 'INSERT'
     or new.current_file_id is distinct from old.current_file_id
     or new.external_url is distinct from old.external_url then
    if new.current_file_id is not null then
      select f.object_path into v_path from public.document_files f where f.id = new.current_file_id;
      new.file_type := coalesce(lower(substring(v_path from '\.([A-Za-z0-9]{1,10})$')), 'file');
    elsif new.external_url is not null then
      new.file_type := 'link';
    else
      new.file_type := null;
    end if;
  end if;

  return new;
end;
$$;
revoke all on function private.prepare_document() from public;

create trigger documents_prepare
  before insert or update on public.documents
  for each row execute function private.prepare_document();

-- Open access switch -------------------------------------------------------------------
insert into public.site_settings (key, value, is_public)
values ('catalogue.open_access', 'true'::jsonb, true)
on conflict (key) do nothing;

-- Same rules as before, plus: published documents are fully readable by everyone while
-- `catalogue.open_access` is true. Suspended accounts are treated as visitors, as before.
create or replace function public.document_access(p_document_id uuid)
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
    when exists (
      select 1 from public.site_settings s
      where s.key = 'catalogue.open_access' and s.value = 'true'::jsonb
    ) then 'full'
    when d.is_public_preview then 'preview'
    else 'locked'
  end
  from (select 1) as one
  left join public.documents d on d.id = p_document_id
$$;

-- Storage: files in the documents bucket live either in their document's folder
-- ({document_id}/v1.pdf, server uploads) or in the library tree (dashboard uploads).
-- Resolves the owning document for the read policy; evaluated as the requesting role.
create function private.document_id_for_object(p_bucket text, p_name text)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    private.path_uuid(p_name),
    (select f.document_id from public.document_files f where f.bucket = p_bucket and f.object_path = p_name)
  )
$$;
revoke all on function private.document_id_for_object(text, text) from public;
grant execute on function private.document_id_for_object(text, text) to anon, authenticated, service_role;

alter policy "documents: read when allowed" on storage.objects
  using (
    bucket_id = 'documents'
    and public.can_read_document_file(private.document_id_for_object(bucket_id, name))
  );

-- Only administrators (dashboard) and the server write to this bucket, so its type list is
-- lifted: the dashboard's folder placeholders and Office/OpenDocument files are accepted.
-- What becomes a document is decided by the library trigger (supported extensions only).
update storage.buckets set allowed_mime_types = null where id = 'documents';

-- Website read functions -----------------------------------------------------------------
-- The file (or link) behind a document, for callers allowed to read it.
create function public.get_document_file(p_document_id uuid)
returns table (
  bucket text,
  object_path text,
  file_name text,
  mime_type text,
  file_type text,
  external_url text
)
language sql
stable
security definer
set search_path = ''
as $$
  select f.bucket, f.object_path, f.original_name, f.mime_type, d.file_type, d.external_url
  from public.documents d
  left join public.document_files f on f.id = d.current_file_id
  where d.id = p_document_id
    and public.document_access(d.id) in ('full', 'preview')
$$;
revoke all on function public.get_document_file(uuid) from public;
grant execute on function public.get_document_file(uuid) to anon, authenticated;

-- Title search over published documents: accent-insensitive full-text match on title and
-- description, plus substring match on the title (so "mat" finds "Controle math 2").
-- An empty query lists the most recent documents (optionally of one category).
create function public.search_documents(p_query text, p_category text default null, p_limit integer default 30)
returns table (
  id uuid,
  title text,
  grade_slug text,
  grade_name text,
  subject_slug text,
  subject_name text,
  category_code text,
  type_name text,
  file_type text,
  published_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_term text := left(private.immutable_unaccent(lower(btrim(coalesce(p_query, '')))), 120);
  v_like text;
  v_query tsquery;
begin
  v_like := '%' || replace(replace(replace(v_term, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  if v_term <> '' then
    v_query := websearch_to_tsquery('simple'::regconfig, v_term);
  end if;

  return query
    select d.id, d.title, g.slug, g.name_en, s.slug, s.name_en, c.code, dt.name_en, d.file_type, d.published_at
    from public.documents d
    join public.grades g on g.id = d.grade_id
    join public.subjects s on s.id = d.subject_id
    join public.categories c on c.id = d.category_id
    join public.document_types dt on dt.id = d.document_type_id
    where d.status = 'published'
      and d.deleted_at is null
      and (p_category is null or c.code = p_category)
      and (
        v_term = ''
        or d.search @@ v_query
        or private.immutable_unaccent(lower(d.title)) like v_like
      )
    order by
      case when v_term = '' then 0 else ts_rank(d.search, v_query) end desc,
      d.published_at desc nulls last,
      d.title
    limit least(greatest(coalesce(p_limit, 30), 1), 50);
end;
$$;
revoke all on function public.search_documents(text, text, integer) from public;
grant execute on function public.search_documents(text, text, integer) to anon, authenticated;

-- Library: dashboard uploads become documents ------------------------------------------------
-- Path convention (bucket `documents`):
--   library/{grade-slug}/{subject-slug}/{category-or-type}/{file name}.{ext}
--   e.g. library/9th-grade/math/exams/Controle math 2.pdf
-- {category-or-type} is a category code (courses, exercises, exams → its first document type)
-- or a document type code (course, summary, exercise_series, devoir_controle, devoir_synthese,
-- national_exam, correction; dashes allowed instead of underscores).
-- The file name (without extension, underscores as spaces) becomes the title.
create function private.parse_library_path(p_name text)
returns table (
  grade_id smallint,
  subject_id smallint,
  document_type_id smallint,
  title text,
  file_name text,
  reason text
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_parts text[] := string_to_array(p_name, '/');
  v_file text;
  v_ext text;
  v_grade smallint;
  v_subject smallint;
  v_type smallint;
  v_title text;
begin
  if coalesce(array_length(v_parts, 1), 0) <> 5 or v_parts[1] <> 'library' then
    return query select null::smallint, null::smallint, null::smallint, null::text, null::text, 'not_a_library_path'::text;
    return;
  end if;

  v_file := v_parts[5];
  if v_file = '' or left(v_file, 1) = '.' then
    -- Folder placeholders and hidden files are ignored silently.
    return query select null::smallint, null::smallint, null::smallint, null::text, null::text, 'placeholder'::text;
    return;
  end if;

  v_ext := lower(substring(v_file from '\.([A-Za-z0-9]{1,10})$'));
  if v_ext is null or v_ext not in ('pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'odp', 'ods',
                                    'txt', 'png', 'jpg', 'jpeg') then
    return query select null::smallint, null::smallint, null::smallint, null::text, v_file, 'unsupported_file_type'::text;
    return;
  end if;

  select g.id into v_grade from public.grades g where g.slug = lower(v_parts[2]);
  if v_grade is null then
    return query select null::smallint, null::smallint, null::smallint, null::text, v_file, 'unknown_grade'::text;
    return;
  end if;

  select s.id into v_subject from public.subjects s where s.slug = lower(v_parts[3]);
  if v_subject is null then
    return query select null::smallint, null::smallint, null::smallint, null::text, v_file, 'unknown_subject'::text;
    return;
  end if;

  select dt.id into v_type from public.document_types dt where dt.code = replace(lower(v_parts[4]), '-', '_');
  if v_type is null then
    select dt.id into v_type
    from public.document_types dt
    join public.categories c on c.id = dt.category_id
    where c.code = lower(v_parts[4])
    order by dt.sort_order
    limit 1;
  end if;
  if v_type is null then
    return query select null::smallint, null::smallint, null::smallint, null::text, v_file, 'unknown_category'::text;
    return;
  end if;

  v_title := btrim(regexp_replace(replace(left(v_file, char_length(v_file) - char_length(v_ext) - 1), '_', ' '), '\s+', ' ', 'g'));
  if char_length(v_title) < 2 then
    v_title := v_file;
  end if;

  return query select v_grade, v_subject, v_type, left(v_title, 200), v_file, null::text;
end;
$$;
revoke all on function private.parse_library_path(text) from public;

-- Keeps documents in step with Storage. Runs as the table owner; never blocks a Storage
-- operation: failures are written to audit_log ('library.sync_failed') and skipped.
create function private.sync_library_object()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_file public.document_files%rowtype;
  v_target record;
  v_doc_id uuid;
  v_file_id uuid;
  v_size bigint;
  v_mime text;
begin
  -- Only the library tree is managed here; server uploads ({document_id}/v{n}.pdf) are
  -- handled by attach_document_file().
  if tg_op = 'DELETE' then
    if old.name not like 'library/%' then
      return null;
    end if;
  elsif new.name not like 'library/%' and (tg_op = 'INSERT' or old.name not like 'library/%') then
    return null;
  end if;

  begin
    -- Removed from Storage: hide the document it carried.
    if tg_op = 'DELETE' then
      select * into v_file from public.document_files f where f.bucket = old.bucket_id and f.object_path = old.name;
      if v_file.id is not null then
        update public.documents d
        set status = 'archived', deleted_at = coalesce(d.deleted_at, now())
        where d.current_file_id = v_file.id;
        perform private.audit('library.file_removed', 'document', v_file.document_id::text,
          jsonb_build_object('path', old.name));
      end if;
      return null;
    end if;

    v_size := nullif(nullif(new.metadata ->> 'size', '')::bigint, 0);
    v_mime := nullif(new.metadata ->> 'mimetype', '');

    if tg_op = 'UPDATE' then
      select * into v_file from public.document_files f where f.bucket = old.bucket_id and f.object_path = old.name;
    else
      select * into v_file from public.document_files f where f.bucket = new.bucket_id and f.object_path = new.name;
    end if;

    -- Known file, same place (overwritten, metadata filled in, or uploaded again after a delete).
    if v_file.id is not null and (tg_op = 'INSERT' or new.name = old.name) then
      update public.document_files
      set size_bytes = coalesce(v_size, size_bytes), mime_type = coalesce(v_mime, mime_type)
      where id = v_file.id;
      update public.documents d
      set current_file_id = v_file.id,
          file_size_bytes = coalesce(v_size, d.file_size_bytes),
          status = case when tg_op = 'INSERT' then 'published' else d.status end,
          deleted_at = case when tg_op = 'INSERT' then null else d.deleted_at end
      where d.id = v_file.document_id
        and (tg_op = 'INSERT' or d.current_file_id = v_file.id);
      return null;
    end if;

    select * into v_target from private.parse_library_path(new.name);

    -- Known file, moved or renamed.
    if v_file.id is not null then
      update public.document_files set object_path = new.name, bucket = new.bucket_id where id = v_file.id;
      if v_target.grade_id is null then
        update public.documents d
        set status = 'archived', deleted_at = coalesce(d.deleted_at, now())
        where d.current_file_id = v_file.id;
        perform private.audit('library.file_moved_out', 'document', v_file.document_id::text,
          jsonb_build_object('path', new.name, 'reason', v_target.reason));
      else
        update public.documents d
        set section_id = case when d.grade_id = v_target.grade_id then d.section_id end,
            grade_id = v_target.grade_id,
            subject_id = v_target.subject_id,
            document_type_id = v_target.document_type_id,
            status = 'published',
            deleted_at = null
        where d.current_file_id = v_file.id;
      end if;
      return null;
    end if;

    -- New file outside a valid library folder: nothing to publish.
    if v_target.grade_id is null then
      if new.name like 'library/%' and v_target.reason <> 'placeholder' then
        perform private.audit('library.file_skipped', 'storage_object', new.name,
          jsonb_build_object('reason', v_target.reason));
      end if;
      return null;
    end if;

    -- New file in the library: publish it in its course.
    insert into public.documents (title, grade_id, subject_id, document_type_id, status)
    values (v_target.title, v_target.grade_id, v_target.subject_id, v_target.document_type_id, 'draft')
    returning id into v_doc_id;

    insert into public.document_files (document_id, version, bucket, object_path, original_name, mime_type, size_bytes)
    values (v_doc_id, 1, new.bucket_id, new.name, left(v_target.file_name, 255),
            coalesce(v_mime, 'application/octet-stream'), v_size)
    returning id into v_file_id;

    update public.documents
    set current_file_id = v_file_id, file_size_bytes = v_size, status = 'published'
    where id = v_doc_id;

    perform private.audit('library.file_published', 'document', v_doc_id::text, jsonb_build_object('path', new.name));
    return null;
  exception when others then
    raise warning 'library sync skipped % (%): %', coalesce(new.name, old.name), sqlstate, sqlerrm;
    begin
      perform private.audit('library.sync_failed', 'storage_object', coalesce(new.name, old.name),
        jsonb_build_object('error', sqlerrm, 'sqlstate', sqlstate));
    exception when others then
      null;
    end;
    return null;
  end;
end;
$$;
revoke all on function private.sync_library_object() from public;

create trigger library_sync_upsert
  after insert or update of name, metadata on storage.objects
  for each row
  when (new.bucket_id = 'documents')
  execute function private.sync_library_object();

create trigger library_sync_delete
  after delete on storage.objects
  for each row
  when (old.bucket_id = 'documents')
  execute function private.sync_library_object();

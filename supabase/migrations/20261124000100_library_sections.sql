-- Library uploads and school sections.
--
-- Until now a library upload could not say which section (Mathématiques, Sciences expérimentales, …)
-- its file is for: the trigger created every document with no section, so in a grade whose
-- curriculum has sections a section's exam was indistinguishable from another section's. This
-- migration lets the Storage path name the section, without changing any existing path.
--
-- Path convention (bucket `documents`):
--   library/{grade}/{subject}/{category-or-type}/{file}                 unchanged: no section
--   library/{grade}/{section}/{subject}/{category-or-type}/{file}       new: that section's own material
--
-- {section} is a `sections.code` (dashes may replace underscores: sciences-exp). The two shapes cannot
-- be confused: they have 5 and 6 segments. Nothing is guessed:
--   * a section path publishes only when `curriculum` lists that subject for that grade and section
--     (otherwise it is skipped with the reason 'section_not_in_curriculum');
--   * in a grade that has sections (`grade_sections`, or a curriculum row naming one), an unsectioned
--     path publishes only for a subject with a shared curriculum row (section_id null: material for
--     every section); otherwise it is skipped with 'section_required' instead of creating a document
--     that no section can see.
-- Grades without sections behave exactly as before. Skips are written to audit_log
-- ('library.file_skipped'), like every other skipped file. Forward-only; existing documents unchanged.

drop function private.parse_library_path(text);

create function private.parse_library_path(p_name text)
returns table (
  grade_id smallint,
  subject_id smallint,
  section_id smallint,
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
  v_count integer := coalesce(array_length(v_parts, 1), 0);
  v_file text;
  v_ext text;
  v_grade smallint;
  v_section smallint;
  v_subject smallint;
  v_type smallint;
  v_title text;
  v_subject_slug text;
  v_type_name text;
begin
  if v_count not in (5, 6) or v_parts[1] <> 'library' then
    return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, null::text, 'not_a_library_path'::text;
    return;
  end if;

  v_file := v_parts[v_count];
  if v_file = '' or left(v_file, 1) = '.' then
    -- Folder placeholders and hidden files are ignored silently.
    return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, null::text, 'placeholder'::text;
    return;
  end if;

  v_ext := lower(substring(v_file from '\.([A-Za-z0-9]{1,10})$'));
  if v_ext is null or v_ext not in ('pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'odt', 'odp', 'ods',
                                    'txt', 'png', 'jpg', 'jpeg') then
    return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, v_file, 'unsupported_file_type'::text;
    return;
  end if;

  select g.id into v_grade from public.grades g where g.slug = lower(v_parts[2]);
  if v_grade is null then
    return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, v_file, 'unknown_grade'::text;
    return;
  end if;

  -- 6 segments: library/{grade}/{section}/{subject}/{category-or-type}/{file}
  if v_count = 6 then
    select s.id into v_section from public.sections s where s.code = replace(lower(v_parts[3]), '-', '_');
    if v_section is null then
      return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, v_file, 'unknown_section'::text;
      return;
    end if;
    v_subject_slug := v_parts[4];
    v_type_name := v_parts[5];
  else
    v_subject_slug := v_parts[3];
    v_type_name := v_parts[4];
  end if;

  select s.id into v_subject from public.subjects s where s.slug = lower(v_subject_slug);
  if v_subject is null then
    return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, v_file, 'unknown_subject'::text;
    return;
  end if;

  select dt.id into v_type from public.document_types dt where dt.code = replace(lower(v_type_name), '-', '_');
  if v_type is null then
    select dt.id into v_type
    from public.document_types dt
    join public.categories c on c.id = dt.category_id
    where c.code = lower(v_type_name)
    order by dt.sort_order
    limit 1;
  end if;
  if v_type is null then
    return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, v_file, 'unknown_category'::text;
    return;
  end if;

  if v_section is not null then
    -- A section's own material: the curriculum must list the subject for that grade and section.
    if not exists (
      select 1 from public.curriculum c
      where c.grade_id = v_grade and c.subject_id = v_subject and c.section_id = v_section
    ) then
      return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, v_file, 'section_not_in_curriculum'::text;
      return;
    end if;
  elsif (
          exists (select 1 from public.grade_sections gs where gs.grade_id = v_grade)
          or exists (select 1 from public.curriculum c where c.grade_id = v_grade and c.section_id is not null)
        )
        and not exists (
          select 1 from public.curriculum c
          where c.grade_id = v_grade and c.subject_id = v_subject and c.section_id is null
        ) then
    -- The grade has sections and this subject is not shared by all of them: a file without a
    -- section would belong to nobody. Say so instead of publishing it where no student can find it.
    return query select null::smallint, null::smallint, null::smallint, null::smallint, null::text, v_file, 'section_required'::text;
    return;
  end if;

  v_title := btrim(regexp_replace(replace(left(v_file, char_length(v_file) - char_length(v_ext) - 1), '_', ' '), '\s+', ' ', 'g'));
  if char_length(v_title) < 2 then
    v_title := v_file;
  end if;

  return query select v_grade, v_subject, v_section, v_type, left(v_title, 200), v_file, null::text;
end;
$$;
revoke all on function private.parse_library_path(text) from public;

-- Keeps documents in step with Storage (the same function as before, now carrying the section).
-- Runs as the table owner; never blocks a Storage operation: failures are written to audit_log
-- ('library.sync_failed') and skipped.
create or replace function private.sync_library_object()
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

    -- Known file, moved or renamed. The new path is the truth about grade, subject, section and type.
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
        set section_id = v_target.section_id,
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

    -- New file in the library: publish it in its course (and section, when the path names one).
    insert into public.documents (title, grade_id, subject_id, section_id, document_type_id, status)
    values (v_target.title, v_target.grade_id, v_target.subject_id, v_target.section_id, v_target.document_type_id, 'draft')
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

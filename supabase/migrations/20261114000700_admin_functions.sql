-- Administrative operations. Every function:
--   1. refuses unless the caller is an ACTIVE administrator (private.is_admin()),
--   2. performs the change in one transaction,
--   3. writes an audit_log entry naming the actor.
-- Clients have no direct UPDATE privilege on the columns these functions change.

create function private.require_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_admin() then
    raise exception 'Administrator access required' using errcode = '42501';
  end if;
end;
$$;

-- Roles and account status ---------------------------------------------------------
create function public.admin_set_role(p_user_id uuid, p_role public.app_role)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.app_role;
begin
  perform private.require_admin();
  if p_user_id = auth.uid() then
    raise exception 'Administrators cannot change their own role' using errcode = '42501';
  end if;
  select role into v_old from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  if p_role = 'professor' and not exists (select 1 from public.professor_profiles where user_id = p_user_id) then
    raise exception 'Approve a professor application first: a professor needs a verified profile' using errcode = '55000';
  end if;
  update public.profiles set role = p_role where id = p_user_id;
  perform private.audit('user.role_changed', 'profile', p_user_id::text,
    jsonb_build_object('from', v_old, 'to', p_role));
end;
$$;

create function public.admin_set_account_status(p_user_id uuid, p_status public.account_status, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old public.account_status;
  v_role public.app_role;
begin
  perform private.require_admin();
  if p_user_id = auth.uid() then
    raise exception 'Administrators cannot change their own account status' using errcode = '42501';
  end if;
  if p_status <> 'active' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  select status, role into v_old, v_role from public.profiles where id = p_user_id for update;
  if not found then
    raise exception 'User not found' using errcode = 'P0002';
  end if;
  update public.profiles
  set status = p_status, status_reason = nullif(btrim(p_reason), '')
  where id = p_user_id;
  perform private.audit('user.status_changed', 'profile', p_user_id::text,
    jsonb_build_object('from', v_old, 'to', p_status, 'reason', p_reason, 'role', v_role));
end;
$$;

create function public.admin_set_professor_permissions(p_user_id uuid, p_can_publish_directly boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.professor_profiles set can_publish_directly = p_can_publish_directly where user_id = p_user_id;
  if not found then
    raise exception 'Professor profile not found' using errcode = 'P0002';
  end if;
  perform private.audit('professor.permissions_changed', 'professor_profile', p_user_id::text,
    jsonb_build_object('can_publish_directly', p_can_publish_directly));
end;
$$;

-- Professor applications ----------------------------------------------------------
create function public.admin_decide_application(
  p_application_id uuid,
  p_decision public.application_status,
  p_reason text default null,
  p_slug text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_app public.professor_applications%rowtype;
  v_slug text;
begin
  perform private.require_admin();
  if p_decision not in ('approved', 'rejected', 'needs_info') then
    raise exception 'Decision must be approved, rejected or needs_info' using errcode = '22023';
  end if;
  if p_decision <> 'approved' and coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  select * into v_app from public.professor_applications where id = p_application_id for update;
  if not found then
    raise exception 'Application not found' using errcode = 'P0002';
  end if;
  if v_app.status not in ('pending', 'needs_info') then
    raise exception 'Application already decided' using errcode = '55000';
  end if;

  update public.professor_applications
  set status = p_decision, decision_reason = nullif(btrim(p_reason), ''),
      reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_application_id;

  if p_decision = 'approved' then
    v_slug := coalesce(
      nullif(p_slug, ''),
      left(regexp_replace(lower(private.immutable_unaccent(v_app.full_name)), '[^a-z0-9]+', '-', 'g'), 60)
        || '-' || left(replace(v_app.user_id::text, '-', ''), 6)
    );
    v_slug := btrim(v_slug, '-');

    insert into public.professor_profiles (user_id, slug, public_name, institution, verified_at)
    values (v_app.user_id, v_slug, v_app.full_name, v_app.institution, now())
    on conflict (user_id) do update
      set public_name = excluded.public_name, institution = excluded.institution, verified_at = now();

    delete from public.professor_subjects where user_id = v_app.user_id;
    insert into public.professor_subjects (user_id, subject_id)
      select v_app.user_id, subject_id from public.application_subjects where application_id = v_app.id;
    delete from public.professor_grades where user_id = v_app.user_id;
    insert into public.professor_grades (user_id, grade_id)
      select v_app.user_id, grade_id from public.application_grades where application_id = v_app.id;

    update public.profiles set role = 'professor' where id = v_app.user_id and role = 'student';
  end if;

  perform private.audit('application.' || p_decision::text, 'professor_application', p_application_id::text,
    jsonb_build_object('user_id', v_app.user_id, 'reason', p_reason));
end;
$$;

-- Documents -------------------------------------------------------------------------
create function public.admin_moderate_document(
  p_document_id uuid,
  p_decision public.moderation_decision,
  p_reason_code text default null,
  p_message text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status public.document_status;
  v_has_file boolean;
begin
  perform private.require_admin();
  select status, current_file_id is not null into v_status, v_has_file
  from public.documents where id = p_document_id and deleted_at is null for update;
  if not found then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;
  if v_status <> 'pending' then
    raise exception 'Only pending documents can be moderated' using errcode = '55000';
  end if;
  if p_decision = 'approved' and not v_has_file then
    raise exception 'Document has no file' using errcode = '55000';
  end if;
  if p_decision <> 'approved' and coalesce(btrim(p_reason_code), '') = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  update public.documents
  set status = case p_decision when 'approved' then 'published'::public.document_status else 'rejected'::public.document_status end,
      published_at = case when p_decision = 'approved' then now() else published_at end
  where id = p_document_id;

  insert into public.moderation_decisions (document_id, reviewer_id, decision, reason_code, message)
  values (p_document_id, auth.uid(), p_decision, nullif(btrim(p_reason_code), ''), nullif(btrim(p_message), ''));

  perform private.audit('document.' || p_decision::text, 'document', p_document_id::text,
    jsonb_build_object('reason_code', p_reason_code));
end;
$$;

-- Designates, replaces or removes the public preview document.
-- p_replace_existing = true clears the preview flag from the other documents of the same
-- library section (grade + subject + category), so a section keeps a single preview.
create function public.admin_set_public_preview(
  p_document_id uuid,
  p_enabled boolean,
  p_replace_existing boolean default false
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.documents%rowtype;
  v_cleared uuid[];
begin
  perform private.require_admin();
  select * into v_doc from public.documents where id = p_document_id and deleted_at is null for update;
  if not found then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;
  if p_enabled and v_doc.status <> 'published' then
    raise exception 'Only published documents can be public previews' using errcode = '55000';
  end if;

  if p_enabled and p_replace_existing then
    with cleared as (
      update public.documents
      set is_public_preview = false, preview_set_by = auth.uid(), preview_set_at = now()
      where is_public_preview and id <> p_document_id
        and grade_id = v_doc.grade_id and subject_id = v_doc.subject_id and category_id = v_doc.category_id
      returning id
    )
    select array_agg(id) into v_cleared from cleared;
  end if;

  update public.documents
  set is_public_preview = p_enabled, preview_set_by = auth.uid(), preview_set_at = now()
  where id = p_document_id;

  perform private.audit(case when p_enabled then 'document.preview_set' else 'document.preview_removed' end,
    'document', p_document_id::text, jsonb_build_object('replaced', coalesce(v_cleared, '{}')));
end;
$$;

-- Soft delete (archive). Clears the preview flag; the file stays for audit/restore.
create function public.admin_archive_document(p_document_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if coalesce(btrim(p_reason), '') = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;
  update public.documents
  set status = 'archived', is_public_preview = false, deleted_at = now()
  where id = p_document_id and deleted_at is null;
  if not found then
    raise exception 'Document not found' using errcode = 'P0002';
  end if;
  perform private.audit('document.archived', 'document', p_document_id::text, jsonb_build_object('reason', p_reason));
end;
$$;

-- Reviews and reports ----------------------------------------------------------------
create function public.admin_moderate_review(p_review_id uuid, p_status public.review_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  update public.reviews set status = p_status, moderated_by = auth.uid(), moderated_at = now()
  where id = p_review_id;
  if not found then
    raise exception 'Review not found' using errcode = 'P0002';
  end if;
  perform private.audit('review.' || p_status::text, 'review', p_review_id::text, '{}'::jsonb);
end;
$$;

create function public.admin_delete_review(p_review_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  delete from public.reviews where id = p_review_id;
  if not found then
    raise exception 'Review not found' using errcode = 'P0002';
  end if;
  perform private.audit('review.deleted', 'review', p_review_id::text, '{}'::jsonb);
end;
$$;

create function public.admin_resolve_report(p_report_id uuid, p_status public.report_status)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  if p_status = 'open' then
    raise exception 'Choose resolved or dismissed' using errcode = '22023';
  end if;
  update public.document_reports set status = p_status, handled_by = auth.uid(), handled_at = now()
  where id = p_report_id;
  if not found then
    raise exception 'Report not found' using errcode = 'P0002';
  end if;
  perform private.audit('report.' || p_status::text, 'document_report', p_report_id::text, '{}'::jsonb);
end;
$$;

-- Audit log read access ---------------------------------------------------------------
grant select on table public.audit_log to authenticated;
create policy "admins read the audit log"
  on public.audit_log for select to authenticated
  using ((select private.is_admin()));

-- Function privileges: callable by signed-in users (the function itself checks admin).
do $$
declare
  f text;
begin
  foreach f in array array[
    'public.admin_set_role(uuid, public.app_role)',
    'public.admin_set_account_status(uuid, public.account_status, text)',
    'public.admin_set_professor_permissions(uuid, boolean)',
    'public.admin_decide_application(uuid, public.application_status, text, text)',
    'public.admin_moderate_document(uuid, public.moderation_decision, text, text)',
    'public.admin_set_public_preview(uuid, boolean, boolean)',
    'public.admin_archive_document(uuid, text)',
    'public.admin_moderate_review(uuid, public.review_status)',
    'public.admin_delete_review(uuid)',
    'public.admin_resolve_report(uuid, public.report_status)'
  ]
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

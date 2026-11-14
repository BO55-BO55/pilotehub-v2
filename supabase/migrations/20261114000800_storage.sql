-- Storage buckets and object policies.
--
-- No bucket is public: every file is served through a short-lived signed URL. Signed URLs
-- are created WITH THE CALLER'S OWN CLIENT, so Supabase Storage checks these policies
-- before signing — a visitor cannot obtain a URL for a restricted document even by calling
-- the Storage API directly with the publishable key.
--
-- Paths:
--   documents/{document_id}/v{n}.pdf          published/pending files (written by the server only)
--   incoming/{user_id}/{upload_id}.pdf        raw uploads awaiting validation
--   verification/{user_id}/{file}             professor proof documents and photos (private)

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('documents', 'documents', false, 20971520, array['application/pdf']),
  ('incoming', 'incoming', false, 20971520, array['application/pdf']),
  ('verification', 'verification', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- First folder of an object path as a uuid, or null when it is not a uuid.
create function private.path_uuid(p_name text)
returns uuid
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_first text := split_part(p_name, '/', 1);
begin
  if v_first ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    return v_first::uuid;
  end if;
  return null;
end;
$$;
grant execute on function private.path_uuid(text) to anon, authenticated;

-- documents: read only when the caller may read that document's file.
create policy "documents: read when allowed"
  on storage.objects for select to anon, authenticated
  using (
    bucket_id = 'documents'
    and public.can_read_document_file(private.path_uuid(name))
  );
-- No insert/update/delete policies on `documents`: only the server (secret key) writes there.

-- incoming: an active user writes and reads only inside their own folder.
create policy "incoming: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'incoming'
    and private.path_uuid(name) = (select auth.uid())
    and (select private.is_active_user())
  );
create policy "incoming: read own uploads"
  on storage.objects for select to authenticated
  using (bucket_id = 'incoming' and private.path_uuid(name) = (select auth.uid()));
create policy "incoming: delete own uploads"
  on storage.objects for delete to authenticated
  using (bucket_id = 'incoming' and private.path_uuid(name) = (select auth.uid()));

-- verification: applicants upload into their own folder; only they and admins can read.
create policy "verification: upload to own folder"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'verification'
    and private.path_uuid(name) = (select auth.uid())
    and (select private.is_active_user())
  );
create policy "verification: owner and admins read"
  on storage.objects for select to authenticated
  using (
    bucket_id = 'verification'
    and (private.path_uuid(name) = (select auth.uid()) or (select private.is_admin()))
  );

-- PiloteHub+ 2.0 — foundation: extensions, private schema, enums, audit log.
--
-- Conventions used in every migration:
--  * Tables live in `public` with RLS enabled. Supabase grants broad default privileges
--    on `public`, so every table REVOKEs from anon/authenticated and GRANTs only what is
--    needed. RLS policies then filter rows.
--  * Helpers live in `private`, a schema the Data API does not expose.
--  * SECURITY DEFINER functions set `search_path = ''` and use schema-qualified names.

create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;
-- Functions are executable by PUBLIC by default in Postgres; in `private` every grant is explicit.
alter default privileges in schema private revoke execute on functions from public;

-- Enums ----------------------------------------------------------------------
create type public.app_role as enum ('student', 'professor', 'admin');
create type public.account_status as enum ('active', 'suspended', 'deactivated');
create type public.document_status as enum ('draft', 'pending', 'published', 'rejected', 'archived');
create type public.application_status as enum ('pending', 'needs_info', 'approved', 'rejected');
create type public.moderation_decision as enum ('approved', 'rejected', 'changes_requested');
create type public.review_status as enum ('pending', 'visible', 'hidden');
create type public.report_status as enum ('open', 'resolved', 'dismissed');
create type public.document_event_type as enum ('view', 'preview', 'download');

-- Text helpers ---------------------------------------------------------------
-- unaccent() is not IMMUTABLE, which generated columns and indexes require.
create function private.immutable_unaccent(value text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(value, ''))
$$;
grant execute on function private.immutable_unaccent(text) to anon, authenticated, service_role;

create function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Audit log ------------------------------------------------------------------
-- Append-only. Written only by SECURITY DEFINER functions and triggers; no client
-- role may insert, update or delete. Administrators can read it.
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null check (char_length(action) between 3 and 80),
  target_type text not null,
  target_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index audit_log_created_at_idx on public.audit_log (created_at desc);
create index audit_log_target_idx on public.audit_log (target_type, target_id);
create index audit_log_actor_idx on public.audit_log (actor_id, created_at desc);

alter table public.audit_log enable row level security;
revoke all on table public.audit_log from anon, authenticated;

create function private.audit(
  p_action text,
  p_target_type text,
  p_target_id text,
  p_metadata jsonb default '{}'::jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.audit_log (actor_id, action, target_type, target_id, metadata)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_metadata, '{}'::jsonb));
$$;
revoke all on function private.audit(text, text, text, jsonb) from public;

-- Blocks UPDATE/DELETE on the audit log even for the table owner path through triggers.
create function private.forbid_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'audit_log is append-only' using errcode = '42501';
end;
$$;
create trigger audit_log_append_only
  before update or delete on public.audit_log
  for each row execute function private.forbid_change();

-- Generic row-change audit for admin-managed tables (taxonomy, FAQ, settings…).
create function private.audit_row_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  perform private.audit(
    lower(tg_op) || ':' || tg_table_name,
    tg_table_name,
    coalesce(v_row ->> 'id', v_row ->> 'key', v_row ->> 'code'),
    jsonb_build_object('row', v_row)
  );
  return null;
end;
$$;

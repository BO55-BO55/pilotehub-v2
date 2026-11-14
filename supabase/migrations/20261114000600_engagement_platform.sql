-- Bookmarks, platform reviews, FAQ, announcements, platform settings, public figures.

-- Bookmarks ---------------------------------------------------------------------
create table public.bookmarks (
  user_id uuid not null references public.profiles (id) on delete cascade,
  document_id uuid not null references public.documents (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, document_id)
);
create index bookmarks_user_recent_idx on public.bookmarks (user_id, created_at desc);

alter table public.bookmarks enable row level security;
revoke all on table public.bookmarks from anon, authenticated;
grant select, insert, delete on table public.bookmarks to authenticated;

create policy "users read their bookmarks"
  on public.bookmarks for select to authenticated
  using (user_id = (select auth.uid()));

create policy "active users bookmark visible documents"
  on public.bookmarks for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and (select private.is_active_user())
    and public.document_access(document_id) <> 'none'
  );

create policy "users remove their bookmarks"
  on public.bookmarks for delete to authenticated
  using (user_id = (select auth.uid()));

-- Platform reviews ("Reviews & comments", one per user) ------------------------------
-- New and edited reviews are `pending` until an administrator approves them: many
-- authors are minors, so free text is checked before it is shown publicly.
create table public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles (id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  comment text check (char_length(comment) <= 1000),
  status public.review_status not null default 'pending',
  moderated_by uuid references public.profiles (id) on delete set null,
  moderated_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index reviews_visible_idx on public.reviews (created_at desc) where status = 'visible';
create trigger reviews_set_updated_at
  before update on public.reviews
  for each row execute function private.set_updated_at();

alter table public.reviews enable row level security;
revoke all on table public.reviews from anon, authenticated;
grant select (id, rating, comment, status, created_at) on table public.reviews to anon;
grant select on table public.reviews to authenticated;

create policy "visible reviews are public"
  on public.reviews for select to anon, authenticated
  using (status = 'visible');

create policy "authors and admins read reviews"
  on public.reviews for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_admin()));

create function public.submit_review(p_rating smallint, p_comment text default null)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if not private.is_active_user() then
    raise exception 'Sign in to rate Pilotehub+' using errcode = '42501';
  end if;
  insert into public.reviews (user_id, rating, comment, status)
  values (auth.uid(), p_rating, nullif(btrim(p_comment), ''), 'pending')
  on conflict (user_id) do update
    set rating = excluded.rating, comment = excluded.comment, status = 'pending',
        moderated_by = null, moderated_at = null
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_review(smallint, text) from public, anon;
grant execute on function public.submit_review(smallint, text) to authenticated;

-- FAQ and announcements (admin-managed content) ------------------------------------
create table public.faq_items (
  id uuid primary key default gen_random_uuid(),
  locale text not null default 'en' check (locale in ('en', 'fr', 'ar')),
  question text not null check (char_length(question) between 3 and 300),
  answer text not null check (char_length(answer) between 1 and 4000),
  sort_order smallint not null default 0,
  is_published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index faq_items_published_idx on public.faq_items (locale, sort_order) where is_published;
create trigger faq_items_set_updated_at before update on public.faq_items
  for each row execute function private.set_updated_at();

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  locale text not null default 'en' check (locale in ('en', 'fr', 'ar')),
  message text not null check (char_length(message) between 3 and 280),
  link_url text check (link_url ~ '^(/|https://)'),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at is null or ends_at > starts_at)
);
create trigger announcements_set_updated_at before update on public.announcements
  for each row execute function private.set_updated_at();

-- Key/value settings. Only rows marked is_public are readable by visitors
-- (e.g. community figures, join link); the rest are admin-only.
create table public.site_settings (
  key text primary key check (key ~ '^[a-z0-9_.]+$'),
  value jsonb not null,
  is_public boolean not null default false,
  updated_at timestamptz not null default now()
);
create trigger site_settings_set_updated_at before update on public.site_settings
  for each row execute function private.set_updated_at();

alter table public.faq_items enable row level security;
alter table public.announcements enable row level security;
alter table public.site_settings enable row level security;
revoke all on table public.faq_items, public.announcements, public.site_settings from anon, authenticated;
grant select on table public.faq_items, public.announcements, public.site_settings to anon, authenticated;
grant insert, update, delete on table public.faq_items, public.announcements, public.site_settings to authenticated;

create policy "published FAQ is public" on public.faq_items for select to anon, authenticated
  using (is_published);
create policy "current announcements are public" on public.announcements for select to anon, authenticated
  using (is_active and starts_at <= now() and (ends_at is null or ends_at > now()));
create policy "public settings are public" on public.site_settings for select to anon, authenticated
  using (is_public);

do $$
declare
  t text;
begin
  foreach t in array array['faq_items', 'announcements', 'site_settings']
  loop
    execute format(
      'create policy "admins manage %1$s" on public.%1$I for all to authenticated using ((select private.is_admin())) with check ((select private.is_admin()))',
      t
    );
    execute format(
      'create trigger audit_%1$s after insert or update or delete on public.%1$I for each row execute function private.audit_row_change()',
      t
    );
  end loop;
end;
$$;

-- Public figures for Accueil ("Our community", rating card). Aggregates only: no personal data.
create function public.platform_figures()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'registered_users', (select count(*) from public.profiles where status = 'active'),
    'published_documents', (select count(*) from public.documents where status = 'published' and deleted_at is null),
    'rating_average', (select round(avg(rating)::numeric, 1) from public.reviews where status = 'visible'),
    'rating_count', (select count(*) from public.reviews where status = 'visible')
  )
$$;
revoke all on function public.platform_figures() from public;
grant execute on function public.platform_figures() to anon, authenticated;

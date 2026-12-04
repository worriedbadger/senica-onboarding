-- Senica onboarding — database setup
-- Paste this whole file into Supabase → SQL Editor → New query, then click Run.
-- Safe to run once on a new project. Then run update-sections.sql the same way.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────────────────────────

-- One row per client questionnaire. `token` is the secret in the client's private link.
create table if not exists public.submissions (
  id            uuid primary key default gen_random_uuid(),
  token         text not null unique default encode(gen_random_bytes(18), 'hex'),
  status        text not null default 'in_progress'
                check (status in ('in_progress','new','reviewing','proposal_sent','active','archived')),
  answers       jsonb not null default '{}'::jsonb,
  client_name   text,
  business_name text,
  client_email  text,
  notes         text not null default '',
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  submitted_at  timestamptz,
  notified_at   timestamptz
);
create index if not exists submissions_status_idx on public.submissions (status);
create index if not exists submissions_updated_idx on public.submissions (updated_at desc);

-- The editable question list (single row, id = 1). Empty = use the built-in default questions.
create table if not exists public.questionnaire (
  id         int primary key default 1 check (id = 1),
  config     jsonb not null,
  updated_at timestamptz not null default now()
);

-- Studio settings (single row, id = 1).
create table if not exists public.settings (
  id            int primary key default 1 check (id = 1),
  alert_email   text,
  contact_email text,
  updated_at    timestamptz not null default now()
);
insert into public.settings (id, alert_email, contact_email)
values (1, 'eloise@thebreadcollective.co.nz', 'eloise@thebreadcollective.co.nz')
on conflict (id) do nothing;

-- Who can use the dashboard. Add your user id here after creating your login (see README).
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- ─────────────────────────────────────────────────────────────
-- Helper functions
-- ─────────────────────────────────────────────────────────────

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

create or replace function public.token_is_open(p_token text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.submissions where token = p_token and status = 'in_progress');
$$;

-- ─────────────────────────────────────────────────────────────
-- Row level security: clients never read tables directly,
-- only through the token functions below. Admins see everything.
-- ─────────────────────────────────────────────────────────────

alter table public.submissions   enable row level security;
alter table public.questionnaire enable row level security;
alter table public.settings      enable row level security;
alter table public.admins        enable row level security;

drop policy if exists "admins manage submissions" on public.submissions;
create policy "admins manage submissions" on public.submissions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "anyone reads questionnaire" on public.questionnaire;
create policy "anyone reads questionnaire" on public.questionnaire
  for select to anon, authenticated using (true);

drop policy if exists "admins write questionnaire" on public.questionnaire;
create policy "admins write questionnaire" on public.questionnaire
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins manage settings" on public.settings;
create policy "admins manage settings" on public.settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "users see own admin row" on public.admins;
create policy "users see own admin row" on public.admins
  for select to authenticated using (user_id = auth.uid());

-- ─────────────────────────────────────────────────────────────
-- Client functions (used by the questionnaire, called with the public key)
-- ─────────────────────────────────────────────────────────────

create or replace function public.start_submission()
returns text language plpgsql security definer set search_path = public as $$
declare t text;
begin
  insert into public.submissions default values returning token into t;
  return t;
end $$;

create or replace function public.get_submission(p_token text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('answers', answers, 'status', status, 'submitted_at', submitted_at)
  from public.submissions where token = p_token;
$$;

create or replace function public.save_answers(p_token text, p_answers jsonb)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if length(p_answers::text) > 500000 then
    raise exception 'Answers too large';
  end if;
  update public.submissions
     set answers       = p_answers,
         client_name   = nullif(p_answers->>'contact_name', ''),
         business_name = nullif(p_answers->>'business_name', ''),
         client_email  = nullif(p_answers->>'contact_email', ''),
         updated_at    = now()
   where token = p_token and status = 'in_progress';
  return found;
end $$;

create or replace function public.submit_submission(p_token text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare ts timestamptz;
begin
  update public.submissions
     set status = 'new', submitted_at = now(), updated_at = now()
   where token = p_token and status = 'in_progress'
  returning submitted_at into ts;
  return ts;
end $$;

create or replace function public.get_public_settings()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('contact_email', contact_email) from public.settings where id = 1;
$$;

-- Tiny function for the daily "keep awake" check (see README).
create or replace function public.ping()
returns text language sql stable security definer set search_path = public as $$
  select 'ok ' || count(*)::text from public.submissions;
$$;

revoke all on function public.start_submission()            from public;
revoke all on function public.get_submission(text)          from public;
revoke all on function public.save_answers(text, jsonb)     from public;
revoke all on function public.submit_submission(text)       from public;
revoke all on function public.get_public_settings()         from public;
revoke all on function public.ping()                        from public;
grant execute on function public.start_submission()         to anon, authenticated;
grant execute on function public.get_submission(text)       to anon, authenticated;
grant execute on function public.save_answers(text, jsonb)  to anon, authenticated;
grant execute on function public.submit_submission(text)    to anon, authenticated;
grant execute on function public.get_public_settings()      to anon, authenticated;
grant execute on function public.ping()                     to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- File uploads: private bucket. Clients can add files to their own
-- open questionnaire folder; only you can view or delete them.
-- ─────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('uploads', 'uploads', false, 20971520,
        array['image/png','image/jpeg','image/gif','image/webp','image/svg+xml','application/pdf'])
on conflict (id) do nothing;

drop policy if exists "clients upload to their folder" on storage.objects;
create policy "clients upload to their folder" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'uploads' and public.token_is_open((storage.foldername(name))[1]));

drop policy if exists "admins read uploads" on storage.objects;
create policy "admins read uploads" on storage.objects
  for select to authenticated using (bucket_id = 'uploads' and public.is_admin());

drop policy if exists "admins delete uploads" on storage.objects;
create policy "admins delete uploads" on storage.objects
  for delete to authenticated using (bucket_id = 'uploads' and public.is_admin());

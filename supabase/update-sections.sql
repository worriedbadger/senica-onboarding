-- Senica onboarding — update: choosing sections, presets and section notes (December 2026)
-- Already set up the database with schema.sql before this date? Paste this whole file into
-- Supabase → SQL Editor → New query, then click Run. It's safe to run more than once.

-- Which sections each questionnaire includes. NULL = every section.
alter table public.submissions add column if not exists sections    text[];
-- Who chose them: 'studio' (a link you created) or 'client' (picked on the general link).
alter table public.submissions add column if not exists sections_by text;
-- For links you create: may the client add more sections themselves?
alter table public.submissions add column if not exists can_add     boolean not null default false;

alter table public.settings add column if not exists picker_enabled boolean not null default true;
alter table public.settings add column if not exists always_include text[]  not null default '{wrapup}';
-- Section presets for new client links. NULL = the built-in presets.
alter table public.settings add column if not exists presets        jsonb;

create or replace function public.get_submission(p_token text)
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('answers', answers, 'status', status, 'submitted_at', submitted_at,
                           'sections', sections, 'sections_by', sections_by, 'can_add', can_add)
  from public.submissions where token = p_token;
$$;

-- A client choosing their sections. On a link you created, they can only add to your list
-- (and only if you allowed it).
create or replace function public.set_sections(p_token text, p_sections text[])
returns boolean language plpgsql security definer set search_path = public as $$
declare cur public.submissions%rowtype;
begin
  if p_sections is not null and (array_length(p_sections, 1) > 50
     or exists (select 1 from unnest(p_sections) x where length(x) > 60)) then
    raise exception 'Too many sections';
  end if;
  select * into cur from public.submissions where token = p_token and status = 'in_progress';
  if not found then return false; end if;
  if cur.sections_by = 'studio' then
    if not cur.can_add or cur.sections is null then return false; end if;
    update public.submissions
       set sections = cur.sections || array(select x from unnest(coalesce(p_sections, '{}')) x where not x = any(cur.sections)),
           updated_at = now()
     where id = cur.id;
  else
    update public.submissions set sections = p_sections, sections_by = 'client', updated_at = now() where id = cur.id;
  end if;
  return true;
end $$;

create or replace function public.get_public_settings()
returns json language sql stable security definer set search_path = public as $$
  select json_build_object('contact_email', contact_email, 'picker_enabled', picker_enabled, 'always_include', always_include)
  from public.settings where id = 1;
$$;

revoke all on function public.set_sections(text, text[]) from public;
grant execute on function public.set_sections(text, text[]) to anon, authenticated;

-- User feedback. A user is asked once they have used the app for a week (first membership is
-- 7+ days old) and have created more than one campaign. They can answer (rating 1-5 and/or a
-- note) or dismiss (asked again after 30 days). Answers reach the admin dashboard only.
--
-- Both tables have RLS on and no policies on purpose: no client reads or writes them directly,
-- everything goes through the security definer RPCs below (like reminders_sent).
create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  org_id     uuid references public.organizations (id) on delete set null,
  rating     smallint check (rating between 1 and 5),
  message    text check (message is null or char_length(message) <= 2000),
  created_at timestamptz not null default now(),
  constraint feedback_has_content check (rating is not null or message is not null)
);
create index feedback_user_idx on public.feedback (user_id, created_at desc);
create index feedback_org_idx on public.feedback (org_id);
create index feedback_created_idx on public.feedback (created_at desc);

create table public.feedback_prompts (
  user_id      uuid primary key references auth.users (id) on delete cascade,
  dismissed_at timestamptz,
  answered_at  timestamptz
);

alter table public.feedback enable row level security;
alter table public.feedback_prompts enable row level security;
-- This project grants TRUNCATE/TRIGGER/REFERENCES by default; TRUNCATE bypasses RLS.
revoke all on public.feedback, public.feedback_prompts from anon, authenticated;
grant select, insert, update, delete on public.feedback, public.feedback_prompts to service_role;

-- Who qualifies: in an org for 7+ days and created 2+ campaigns (personal occasions included).
create or replace function private.feedback_eligible(p_user uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(
           (select min(m.created_at) from public.memberships m where m.user_id = p_user)
             <= now() - interval '7 days',
           false)
     and (select count(*) from public.campaigns c where c.created_by = p_user) >= 2;
$$;
revoke all on function private.feedback_eligible(uuid) from public, anon, authenticated;

-- Should this user see the feedback card now?
create or replace function public.feedback_due()
returns boolean
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_p   public.feedback_prompts;
begin
  if v_uid is null then return false; end if;
  select * into v_p from public.feedback_prompts where user_id = v_uid;
  if found then
    if v_p.answered_at is not null then return false; end if;
    if v_p.dismissed_at is not null and v_p.dismissed_at > now() - interval '30 days' then
      return false;
    end if;
  end if;
  return private.feedback_eligible(v_uid);
end;
$$;
revoke all on function public.feedback_due() from public, anon;
grant execute on function public.feedback_due() to authenticated;

create or replace function public.dismiss_feedback()
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  insert into public.feedback_prompts (user_id, dismissed_at) values (v_uid, now())
  on conflict (user_id) do update set dismissed_at = now();
end;
$$;
revoke all on function public.dismiss_feedback() from public, anon;
grant execute on function public.dismiss_feedback() to authenticated;

-- Save an answer. Max 3 a day per user (MW429 beyond that). The org is kept only if the
-- user is really a member of it.
create or replace function public.submit_feedback(p_rating int, p_message text, p_org uuid)
returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_msg text := nullif(btrim(coalesce(p_message, '')), '');
  v_org uuid;
begin
  if v_uid is null then raise exception 'not signed in' using errcode = '28000'; end if;
  if p_rating is not null and p_rating not between 1 and 5 then
    raise exception 'bad rating' using errcode = '22023';
  end if;
  if v_msg is not null and char_length(v_msg) > 2000 then
    raise exception 'message too long' using errcode = '22023';
  end if;
  if p_rating is null and v_msg is null then
    raise exception 'empty feedback' using errcode = '22023';
  end if;
  if (select count(*) from public.feedback f
       where f.user_id = v_uid and f.created_at > now() - interval '1 day') >= 3 then
    raise exception 'too many' using errcode = 'MW429';
  end if;

  select m.org_id into v_org from public.memberships m
   where m.user_id = v_uid and m.org_id = p_org;

  insert into public.feedback (user_id, org_id, rating, message)
  values (v_uid, v_org, p_rating, v_msg);

  insert into public.feedback_prompts (user_id, answered_at) values (v_uid, now())
  on conflict (user_id) do update set answered_at = now();
end;
$$;
revoke all on function public.submit_feedback(int, text, uuid) from public, anon;
grant execute on function public.submit_feedback(int, text, uuid) to authenticated;

-- Admin dashboard: counts and the latest 50 answers with org name and email (the form tells
-- the user both reach the admins). Same guard as admin_overview().
create or replace function public.admin_feedback()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'count',    (select count(*) from public.feedback),
    'avg',      (select round(avg(rating)::numeric, 1) from public.feedback where rating is not null),
    'eligible', (select count(*) from auth.users u where private.feedback_eligible(u.id)),
    'answered', (select count(*) from public.feedback_prompts where answered_at is not null),
    'items', (
      select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]'::jsonb)
      from (
        select f.id, f.rating, f.message, f.created_at, o.name as org, u.email
        from public.feedback f
        left join public.organizations o on o.id = f.org_id
        left join auth.users u on u.id = f.user_id
        order by f.created_at desc
        limit 50
      ) x
    )
  );
end;
$$;
revoke all on function public.admin_feedback() from public, anon;
grant execute on function public.admin_feedback() to authenticated;

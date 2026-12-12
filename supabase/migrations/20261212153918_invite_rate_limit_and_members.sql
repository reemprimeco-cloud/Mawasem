-- 1) Rate-limit invite redemption per user (10 attempts / 15 min).
--    accept_invite now returns NULL for an invalid/used/expired code instead of
--    raising, so the attempt row is kept and counted.
-- 2) list_org_members: members see their team's emails (auth.users is not readable).

create table private.invite_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
create index on private.invite_attempts (user_id, at);
revoke all on private.invite_attempts from public, anon, authenticated;

create or replace function public.accept_invite(p_code text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invites%rowtype;
  v_recent int;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  delete from private.invite_attempts
  where user_id = v_uid and at < now() - interval '1 day';

  select count(*) into v_recent from private.invite_attempts
  where user_id = v_uid and at > now() - interval '15 minutes';
  if v_recent >= 10 then
    raise exception 'too many attempts' using errcode = 'MW429';
  end if;

  insert into private.invite_attempts (user_id) values (v_uid);

  if p_code is null or p_code !~ '^[0-9a-f]{32}$' then
    return null;
  end if;

  select * into v_inv from public.invites where code = p_code for update;

  -- Same answer for missing / used / expired, so codes cannot be probed.
  if not found or v_inv.used_at is not null or v_inv.expires_at <= now() then
    return null;
  end if;

  insert into public.memberships (org_id, user_id, role)
  values (v_inv.org_id, v_uid, v_inv.role)
  on conflict (org_id, user_id) do nothing;   -- never downgrade an existing member

  update public.invites set used_at = now(), used_by = v_uid where id = v_inv.id;

  return v_inv.org_id;
end $$;

revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.accept_invite(text) to authenticated;

create function public.list_org_members(p_org uuid)
returns table (user_id uuid, email text, role text, joined_at timestamptz)
language sql stable security definer
set search_path = ''
as $$
  select m.user_id, u.email::text, m.role, m.created_at
  from public.memberships m
  join auth.users u on u.id = m.user_id
  where m.org_id = p_org
    and private.is_member(p_org)
  order by case m.role when 'owner' then 0 when 'editor' then 1 else 2 end, m.created_at;
$$;

revoke all on function public.list_org_members(uuid) from public, anon;
grant execute on function public.list_org_members(uuid) to authenticated;

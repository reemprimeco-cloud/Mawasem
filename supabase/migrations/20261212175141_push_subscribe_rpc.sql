-- Save this device's push subscription for the signed-in user.
-- A device (endpoint) belongs to whoever enabled it last, so a shared phone
-- never keeps sending one person's reminders to the next person.
-- Rate limited: 20 calls / 15 min per user.
create table private.push_attempts (
  user_id uuid not null references auth.users(id) on delete cascade,
  at      timestamptz not null default now()
);
create index on private.push_attempts (user_id, at);
revoke all on private.push_attempts from public, anon, authenticated;

create or replace function public.save_push_subscription(
  p_endpoint text, p_p256dh text, p_auth text, p_user_agent text default null
) returns void
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_recent int;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  delete from private.push_attempts where user_id = v_uid and at < now() - interval '1 day';
  select count(*) into v_recent from private.push_attempts
  where user_id = v_uid and at > now() - interval '15 minutes';
  if v_recent >= 20 then
    raise exception 'too many attempts' using errcode = 'MW429';
  end if;
  insert into private.push_attempts (user_id) values (v_uid);

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
  values (v_uid, p_endpoint, p_p256dh, p_auth, left(p_user_agent, 400))
  on conflict (endpoint) do update
    set user_id = excluded.user_id, p256dh = excluded.p256dh,
        auth = excluded.auth, user_agent = excluded.user_agent;

  -- Keep at most 10 devices per user (oldest go first).
  delete from public.push_subscriptions
  where user_id = v_uid and id not in (
    select id from public.push_subscriptions where user_id = v_uid order by created_at desc limit 10
  );
end;
$$;

revoke execute on function public.save_push_subscription(text, text, text, text) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;

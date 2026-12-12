-- Season reminders (send-reminders Edge Function + daily cron) and the
-- platform admin dashboard.

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Shared secret between pg_cron and the Edge Function. Generated inside the
-- database, so the value never appears in SQL text, logs or the repo.
select vault.create_secret(
  encode(extensions.gen_random_bytes(32), 'hex'),
  'send_reminders_cron_secret',
  'x-cron-secret header for the send-reminders Edge Function'
)
where not exists (select 1 from vault.secrets where name = 'send_reminders_cron_secret');

create or replace function private.cron_secret_ok(p_secret text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce(p_secret, '') <> '' and exists (
    select 1 from vault.decrypted_secrets
    where name = 'send_reminders_cron_secret' and decrypted_secret = p_secret
  );
$$;
revoke all on function private.cron_secret_ok(text) from public, anon, authenticated;

-- Today's reminders: campaigns whose sale/event day is exactly 30 or 14 days
-- away (Asia/Kuwait date). Each campaign+kind is claimed once in
-- reminders_sent before sending, so a re-run never double-sends.
-- Returns one row per recipient device. The body is lock-screen safe:
-- occasion name + days, or a generic line for personal occasions. Never
-- company names, quantities, suppliers or personal titles.
create or replace function public.cron_claim_reminders(p_secret text)
returns table (sub_id uuid, endpoint text, p256dh text, auth text,
               campaign_id uuid, kind text, title text, body text, url text)
language plpgsql security definer
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_today date := (now() at time zone 'Asia/Kuwait')::date;
begin
  if not private.cron_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return query
  with due as (
    select c.id, c.org_id, c.occasion_id, o.name_ar, (c.sale_date - v_today) as days,
           case (c.sale_date - v_today) when 30 then '30d' else '14d' end as kind
    from public.campaigns c
    left join public.occasions o on o.id = c.occasion_id
    where c.sale_date - v_today in (30, 14)
  ),
  claimed as (
    insert into public.reminders_sent (campaign_id, kind)
    select id, due.kind from due
    on conflict do nothing
    returning reminders_sent.campaign_id, reminders_sent.kind
  )
  select s.id, s.endpoint, s.p256dh, s.auth, d.id, d.kind,
         'مواسم'::text,
         case when d.occasion_id is null
              then 'مناسبتك الخاصة: بعد ' || d.days || ' يوم'
              else d.name_ar || ': يبدأ البيع بعد ' || d.days || ' يوم' end,
         '/campaigns/' || d.id
  from claimed cl
  join due d on d.id = cl.campaign_id and d.kind = cl.kind
  join public.memberships m on m.org_id = d.org_id
  join public.push_subscriptions s on s.user_id = m.user_id
  where not exists (
    select 1 from public.reminder_mutes rm
    where rm.user_id = m.user_id and rm.campaign_id = d.id
  );
end;
$$;

-- Devices that answered 404/410 are gone: drop them.
create or replace function public.cron_drop_subscriptions(p_secret text, p_ids uuid[])
returns void
language plpgsql security definer
set search_path = ''
as $$
begin
  if not private.cron_secret_ok(p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  delete from public.push_subscriptions where id = any(p_ids);
end;
$$;

revoke all on function public.cron_claim_reminders(text) from public, anon, authenticated;
revoke all on function public.cron_drop_subscriptions(text, uuid[]) from public, anon, authenticated;
grant execute on function public.cron_claim_reminders(text) to service_role;
grant execute on function public.cron_drop_subscriptions(text, uuid[]) to service_role;

-- ---------------------------------------------------------------------------
-- Platform admins (the app's operators, not org owners)
-- ---------------------------------------------------------------------------
create table private.platform_admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
revoke all on private.platform_admins from public, anon, authenticated;

create or replace function public.is_platform_admin()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (select 1 from private.platform_admins where user_id = (select auth.uid()));
$$;
revoke all on function public.is_platform_admin() from public, anon;
grant execute on function public.is_platform_admin() to authenticated;

-- Everything the dashboard shows, in one call. Admins only.
create or replace function public.admin_overview()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kuwait')::date;
  v jsonb;
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select jsonb_build_object(
    'today', v_today,
    'totals', jsonb_build_object(
      'users',          (select count(*) from auth.users),
      'users_7d',       (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'orgs',           (select count(*) from public.organizations),
      'campaigns',      (select count(*) from public.campaigns),
      'upcoming',       (select count(*) from public.campaigns where sale_date >= v_today),
      'personal',       (select count(*) from public.campaigns where occasion_id is null),
      'devices',        (select count(*) from public.push_subscriptions),
      'device_users',   (select count(distinct user_id) from public.push_subscriptions),
      'reminders_30d',  (select count(*) from public.reminders_sent where sent_at > now() - interval '30 days')
    ),
    'signups', (
      select coalesce(jsonb_agg(jsonb_build_object('week', w, 'n', n) order by w), '[]')
      from (
        select gs::date w,
               (select count(*) from auth.users u
                 where u.created_at >= gs and u.created_at < gs + interval '7 days') n
        from generate_series(date_trunc('week', now()) - interval '7 weeks', date_trunc('week', now()), interval '1 week') gs
      ) t
    ),
    'next_reminders', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'n', n) order by day, kind), '[]')
      from (
        select c.sale_date - k.d as day, k.kind, count(*) n
        from public.campaigns c
        cross join (values (30, '30d'), (14, '14d')) k(d, kind)
        where c.sale_date - k.d between v_today and v_today + 30
          and not exists (select 1 from public.reminders_sent r where r.campaign_id = c.id and r.kind = k.kind)
        group by 1, 2
      ) t
    ),
    'recent_reminders', (
      select coalesce(jsonb_agg(x order by x->>'sent_at' desc), '[]')
      from (
        select jsonb_build_object('sent_at', r.sent_at, 'kind', r.kind,
                                  'occasion', coalesce(o.name_ar, 'مناسبة خاصة'), 'org', g.name) x
        from public.reminders_sent r
        join public.campaigns c on c.id = r.campaign_id
        join public.organizations g on g.id = c.org_id
        left join public.occasions o on o.id = c.occasion_id
        order by r.sent_at desc limit 10
      ) t
    ),
    'orgs', (
      select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]')
      from (
        select jsonb_build_object(
          'name', g.name, 'created_at', g.created_at,
          'members',   (select count(*) from public.memberships m where m.org_id = g.id),
          'campaigns', (select count(*) from public.campaigns c where c.org_id = g.id),
          'devices',   (select count(*) from public.push_subscriptions s
                         join public.memberships m on m.user_id = s.user_id where m.org_id = g.id)) x
        from public.organizations g
        order by g.created_at desc limit 50
      ) t
    ),
    'cron_runs', (
      select coalesce(jsonb_agg(x order by x->>'start' desc), '[]')
      from (
        select jsonb_build_object('start', d.start_time, 'status', d.status, 'message', left(d.return_message, 200)) x
        from cron.job_run_details d join cron.job j on j.jobid = d.jobid
        where j.jobname = 'send-reminders'
        order by d.start_time desc limit 7
      ) t
    )
  ) into v;
  return v;
end;
$$;
revoke all on function public.admin_overview() from public, anon;
grant execute on function public.admin_overview() to authenticated;

-- Admin "send a test" button: the signed-in admin's own devices only.
create or replace function public.admin_test_targets(p_user uuid)
returns table (sub_id uuid, endpoint text, p256dh text, auth text)
language sql stable security definer
set search_path = ''
as $$
  select s.id, s.endpoint, s.p256dh, s.auth
  from public.push_subscriptions s
  where s.user_id = p_user
    and exists (select 1 from private.platform_admins a where a.user_id = p_user);
$$;
revoke all on function public.admin_test_targets(uuid) from public, anon, authenticated;
grant execute on function public.admin_test_targets(uuid) to service_role;

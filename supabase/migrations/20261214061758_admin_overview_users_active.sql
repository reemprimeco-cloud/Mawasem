-- Users card: how many users belong to an org (users_active) vs. signed up but never
-- created or joined one. The weekly signups block moved to admin_signups().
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
      'users_active',   (select count(distinct user_id) from public.memberships),
      'users_7d',       (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'orgs',           (select count(*) from public.organizations),
      'campaigns',      (select count(*) from public.campaigns),
      'upcoming',       (select count(*) from public.campaigns where sale_date >= v_today),
      'personal',       (select count(*) from public.campaigns where occasion_id is null),
      'devices',        (select count(*) from public.push_subscriptions),
      'device_users',   (select count(distinct user_id) from public.push_subscriptions),
      'reminders_30d',  (select count(*) from public.reminders_sent where sent_at > now() - interval '30 days')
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

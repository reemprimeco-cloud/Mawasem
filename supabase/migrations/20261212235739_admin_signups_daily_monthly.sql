-- Signups for the admin chart: last 30 days (one per day) and last 12 months
-- (one per month), by Kuwait date. Admins only, same guard as admin_overview().
create or replace function public.admin_signups()
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $$
declare
  v_today date := (now() at time zone 'Asia/Kuwait')::date;
begin
  if not public.is_platform_admin() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object('day', d, 'n', n) order by d), '[]'::jsonb)
      from (
        select gs::date as d, count(u.id) as n
        from generate_series(v_today::timestamp - interval '29 days', v_today::timestamp, interval '1 day') gs
        left join auth.users u on (u.created_at at time zone 'Asia/Kuwait')::date = gs::date
        group by gs
      ) t
    ),
    'monthly', (
      select coalesce(jsonb_agg(jsonb_build_object('month', m, 'n', n) order by m), '[]'::jsonb)
      from (
        select gs::date as m, count(u.id) as n
        from generate_series(
               date_trunc('month', v_today::timestamp) - interval '11 months',
               date_trunc('month', v_today::timestamp),
               interval '1 month') gs
        left join auth.users u on date_trunc('month', u.created_at at time zone 'Asia/Kuwait') = gs
        group by gs
      ) t
    )
  );
end;
$$;
revoke all on function public.admin_signups() from public, anon;
grant execute on function public.admin_signups() to authenticated;

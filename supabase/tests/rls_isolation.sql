-- Two-account / two-org isolation test. Runs in one transaction and rolls back.
-- Run as postgres (SQL editor or psql). Any failure raises an exception.

begin;

insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000a', 'rls-a@test.local', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-00000000000b', 'rls-b@test.local', 'authenticated', 'authenticated');

-- ---------- user A creates org A + campaign + item ----------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

select set_config('t.org_a', public.create_organization('Org A')::text, true);
with c as (
  insert into public.campaigns (org_id, occasion_id, sale_date)
  values (current_setting('t.org_a')::uuid, 'nat', '2027-02-15')
  returning id)
select set_config('t.camp_a', id::text, true) from c;
insert into public.campaign_items (campaign_id, org_id, name, qty)
values (current_setting('t.camp_a')::uuid, current_setting('t.org_a')::uuid, 'ستيكر', 100);

reset role;

-- ---------- user B creates org B ----------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

select set_config('t.org_b', public.create_organization('Org B')::text, true);

do $$
declare n int;
begin
  -- read
  select count(*) into n from public.organizations where id = current_setting('t.org_a')::uuid;
  if n <> 0 then raise exception 'FAIL: B reads org A'; end if;
  select count(*) into n from public.memberships where org_id = current_setting('t.org_a')::uuid;
  if n <> 0 then raise exception 'FAIL: B reads A memberships'; end if;
  select count(*) into n from public.campaigns;
  if n <> 0 then raise exception 'FAIL: B reads A campaigns'; end if;
  select count(*) into n from public.campaign_items;
  if n <> 0 then raise exception 'FAIL: B reads A items'; end if;

  -- update / delete silently affect 0 rows
  update public.campaigns set lead_days = 99 where id = current_setting('t.camp_a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B updated A campaign'; end if;
  delete from public.campaign_items where org_id = current_setting('t.org_a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B deleted A items'; end if;
  update public.organizations set name = 'x' where id = current_setting('t.org_a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: B renamed org A'; end if;

  -- insert campaign into org A
  begin
    insert into public.campaigns (org_id, occasion_id, sale_date)
    values (current_setting('t.org_a')::uuid, 'nat', '2027-02-15');
    raise exception 'FAIL: B inserted campaign into org A';
  exception when insufficient_privilege then null;
  end;

  -- item pointing at A's campaign under B's org (composite FK)
  begin
    insert into public.campaign_items (campaign_id, org_id, name)
    values (current_setting('t.camp_a')::uuid, current_setting('t.org_b')::uuid, 'x');
    raise exception 'FAIL: B attached item to A campaign';
  exception when foreign_key_violation then null;
  end;

  -- item into org A directly
  begin
    insert into public.campaign_items (campaign_id, org_id, name)
    values (current_setting('t.camp_a')::uuid, current_setting('t.org_a')::uuid, 'x');
    raise exception 'FAIL: B inserted item into org A';
  exception when insufficient_privilege then null;
  end;

  -- invite into org A
  begin
    insert into public.invites (org_id, role) values (current_setting('t.org_a')::uuid, 'editor');
    raise exception 'FAIL: B created invite for org A';
  exception when insufficient_privilege then null;
  end;

  -- mute A's campaign
  begin
    insert into public.reminder_mutes (campaign_id) values (current_setting('t.camp_a')::uuid);
    raise exception 'FAIL: B muted A campaign';
  exception when insufficient_privilege then null;
  end;

  -- direct membership insert (must go through RPC)
  begin
    insert into public.memberships (org_id, user_id, role)
    values (current_setting('t.org_a')::uuid, (select auth.uid()), 'owner');
    raise exception 'FAIL: B self-joined org A';
  exception when insufficient_privilege then null;
  end;

  -- reminders_sent is service-role only
  begin
    perform 1 from public.reminders_sent;
    raise exception 'FAIL: B can read reminders_sent';
  exception when insufficient_privilege then null;
  end;

  -- TRUNCATE bypasses RLS: must not be granted
  begin
    truncate public.campaigns;
    raise exception 'FAIL: B can truncate';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- ---------- A: viewer role cannot write; last owner cannot leave ----------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

with i as (
  insert into public.invites (org_id, role) values (current_setting('t.org_a')::uuid, 'viewer')
  returning code)
select set_config('t.code', code, true) from i;

do $$
begin
  begin
    delete from public.memberships
    where org_id = current_setting('t.org_a')::uuid and user_id = (select auth.uid());
    raise exception 'FAIL: last owner left org';
  exception when check_violation then null;
  end;
end $$;

reset role;

select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

select public.accept_invite(current_setting('t.code'));

do $$
declare n int;
begin
  select count(*) into n from public.campaigns;
  if n <> 1 then raise exception 'FAIL: viewer cannot read org A campaign'; end if;

  update public.campaigns set lead_days = 99 where id = current_setting('t.camp_a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: viewer updated campaign'; end if;

  update public.memberships set role = 'owner'
  where org_id = current_setting('t.org_a')::uuid and user_id = (select auth.uid());
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: viewer promoted self'; end if;

  if public.accept_invite(current_setting('t.code')) is not null then
    raise exception 'FAIL: invite reused';
  end if;

  select count(*) into n from public.list_org_members(current_setting('t.org_a')::uuid);
  if n <> 2 then raise exception 'FAIL: member list of own org'; end if;
end $$;

reset role;

-- ---------- A cannot list org B members; invite rate limit ----------
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int;
begin
  select count(*) into n from public.list_org_members(current_setting('t.org_b')::uuid);
  if n <> 0 then raise exception 'FAIL: A lists org B members'; end if;

  for i in 1..10 loop
    perform public.accept_invite(repeat('0', 32));
  end loop;
  begin
    perform public.accept_invite(repeat('0', 32));
    raise exception 'FAIL: invite attempts not rate-limited';
  exception when sqlstate 'MW429' then null;
  end;
end $$;

reset role;
select 'RLS isolation: all checks passed' as result;
rollback;

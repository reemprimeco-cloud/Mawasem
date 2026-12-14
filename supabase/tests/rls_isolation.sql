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

-- ---------- suppliers, hints, types (step 5) ----------
-- A: supplier on campaign A; a second campaign A2; dismiss a hint.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;

with s as (
  insert into public.campaign_suppliers (campaign_id, org_id, name, phone)
  values (current_setting('t.camp_a')::uuid, current_setting('t.org_a')::uuid, 'مطبعة', '+965 1234 5678')
  returning id)
select set_config('t.sup_a', id::text, true) from s;
with c as (
  insert into public.campaigns (org_id, occasion_id, sale_date, campaign_type)
  values (current_setting('t.org_a')::uuid, 'ram', '2027-01-29', 'agency_events')
  returning id)
select set_config('t.camp_a2', id::text, true) from c;
insert into public.dismissed_hints (campaign_id, org_id, rule_id)
values (current_setting('t.camp_a2')::uuid, current_setting('t.org_a')::uuid, 'ae-valet');

do $$
declare n int;
begin
  -- an item of campaign A2 cannot use campaign A's supplier
  begin
    insert into public.campaign_items (campaign_id, org_id, name, supplier_id)
    values (current_setting('t.camp_a2')::uuid, current_setting('t.org_a')::uuid, 'x', current_setting('t.sup_a')::uuid);
    raise exception 'FAIL: item used supplier of another campaign';
  exception when foreign_key_violation then null;
  end;
  -- same campaign works; deleting the supplier un-assigns the item
  insert into public.campaign_items (campaign_id, org_id, name, supplier_id)
  values (current_setting('t.camp_a')::uuid, current_setting('t.org_a')::uuid, 'رول أب', current_setting('t.sup_a')::uuid);
  select count(*) into n from public.type_templates where campaign_type = 'agency_events';
  if n = 0 then raise exception 'FAIL: member cannot read type templates'; end if;
  select count(*) into n from public.campaign_types;
  if n <> 7 then raise exception 'FAIL: member cannot read campaign types'; end if;
end $$;

reset role;

-- C: an outsider with no membership sees and changes nothing.
insert into auth.users (id, email, aud, role) values
  ('00000000-0000-0000-0000-00000000000c', 'rls-c@test.local', 'authenticated', 'authenticated');
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int;
begin
  select count(*) into n from public.campaign_suppliers;
  if n <> 0 then raise exception 'FAIL: C reads A suppliers'; end if;
  select count(*) into n from public.dismissed_hints;
  if n <> 0 then raise exception 'FAIL: C reads A dismissed hints'; end if;
  update public.campaign_suppliers set name = 'hacked' where id = current_setting('t.sup_a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: C renamed A supplier'; end if;
  delete from public.campaign_suppliers where id = current_setting('t.sup_a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: C deleted A supplier'; end if;
  begin
    insert into public.campaign_suppliers (campaign_id, org_id, name)
    values (current_setting('t.camp_a')::uuid, current_setting('t.org_a')::uuid, 'x');
    raise exception 'FAIL: C added supplier to A campaign';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.dismissed_hints (campaign_id, org_id, rule_id)
    values (current_setting('t.camp_a')::uuid, current_setting('t.org_a')::uuid, 'ae-print');
    raise exception 'FAIL: C dismissed hint on A campaign';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.type_templates (id, campaign_type, category, name) values ('x', 'awareness', 'print', 'x');
    raise exception 'FAIL: user wrote type_templates';
  exception when insufficient_privilege then null;
  end;
  begin
    truncate public.campaign_suppliers;
    raise exception 'FAIL: C can truncate suppliers';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- B is a viewer of org A now: reads suppliers, cannot change them.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;

do $$
declare n int;
begin
  select count(*) into n from public.campaign_suppliers where id = current_setting('t.sup_a')::uuid;
  if n <> 1 then raise exception 'FAIL: viewer cannot read supplier'; end if;
  update public.campaign_suppliers set name = 'x' where id = current_setting('t.sup_a')::uuid;
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FAIL: viewer renamed supplier'; end if;
  begin
    insert into public.campaign_suppliers (campaign_id, org_id, name)
    values (current_setting('t.camp_a')::uuid, current_setting('t.org_a')::uuid, 'x');
    raise exception 'FAIL: viewer added supplier';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- After A deletes its supplier, the item stays with supplier_id null.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
delete from public.campaign_suppliers where id = current_setting('t.sup_a')::uuid;
do $$
declare n int;
begin
  select count(*) into n from public.campaign_items where name = 'رول أب' and supplier_id is null;
  if n <> 1 then raise exception 'FAIL: deleting supplier did not un-assign item'; end if;
end $$;

reset role;

-- Personal occasions: a campaign with a title and no shared occasion.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
with c as (
  insert into public.campaigns (org_id, title, campaign_type, sale_date)
  values (current_setting('t.org_a')::uuid, 'حفلة خاصة', 'personal_event', current_date + 30)
  returning id
)
select set_config('t.own_a', id::text, true) from c;
do $$
begin
  begin
    insert into public.campaigns (org_id, sale_date) values (current_setting('t.org_a')::uuid, current_date + 30);
    raise exception 'FAIL: campaign without occasion or title';
  exception when check_violation then null;
  end;
  update public.campaigns set title = 'حفلة تخرج' where id = current_setting('t.own_a')::uuid;
  if not found then raise exception 'FAIL: owner could not rename personal occasion'; end if;
end $$;
reset role;

-- Outsider C cannot see or change it.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000c","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  select count(*) into n from public.campaigns where id = current_setting('t.own_a')::uuid;
  if n <> 0 then raise exception 'FAIL: outsider sees personal occasion'; end if;
  update public.campaigns set title = 'x' where id = current_setting('t.own_a')::uuid;
  if found then raise exception 'FAIL: outsider renamed personal occasion'; end if;
end $$;
reset role;

-- Viewer B reads it but cannot create one.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;
do $$
declare n int;
begin
  select count(*) into n from public.campaigns where id = current_setting('t.own_a')::uuid;
  if n <> 1 then raise exception 'FAIL: viewer cannot read personal occasion'; end if;
  begin
    insert into public.campaigns (org_id, title, sale_date) values (current_setting('t.org_a')::uuid, 'x', current_date + 5);
    raise exception 'FAIL: viewer created personal occasion';
  exception when insufficient_privilege then null;
  end;
end $$;

reset role;

-- ---------- feedback: RPC only ----------
-- No direct table access; a brand-new user is not due; an answer is saved with the org only
-- if the user is a member of it; non-admins cannot read the answers.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000a","role":"authenticated"}', true);
set local role authenticated;
do $$
begin
  begin
    perform 1 from public.feedback;
    raise exception 'FAIL: direct feedback read';
  exception when insufficient_privilege then null;
  end;
  begin
    insert into public.feedback (user_id, rating) values ((select auth.uid()), 5);
    raise exception 'FAIL: direct feedback insert';
  exception when insufficient_privilege then null;
  end;
  if public.feedback_due() then raise exception 'FAIL: brand-new user is due for feedback'; end if;
  perform public.submit_feedback(5, 'good', current_setting('t.org_a')::uuid);
  begin
    perform public.submit_feedback(null, '  ', null);
    raise exception 'FAIL: empty feedback accepted';
  exception when sqlstate '22023' then null;
  end;
  begin
    perform public.admin_feedback();
    raise exception 'FAIL: non-admin read feedback';
  exception when sqlstate '42501' then null;
  end;
end $$;
reset role;

-- B is not a member of org A: the answer is kept, the org is not.
select set_config('request.jwt.claims',
  '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
set local role authenticated;
select public.submit_feedback(3, 'ok', current_setting('t.org_a')::uuid);
reset role;
do $$
begin
  if (select org_id from public.feedback where user_id = '00000000-0000-0000-0000-00000000000b') is not null then
    raise exception 'FAIL: feedback kept an org the user does not belong to';
  end if;
  if (select org_id from public.feedback where user_id = '00000000-0000-0000-0000-00000000000a') is distinct from current_setting('t.org_a')::uuid then
    raise exception 'FAIL: feedback lost the member org';
  end if;
end $$;

select 'RLS isolation: all checks passed' as result;
rollback;

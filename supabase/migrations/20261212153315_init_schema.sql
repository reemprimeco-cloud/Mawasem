-- Mawasem: core schema, RLS, RPCs.
-- Multi-tenant by organization. Members read; owner/editor write; viewer read-only.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.organizations (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(btrim(name)) between 1 and 120),
  created_by  uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at  timestamptz not null default now()
);

create table public.memberships (
  org_id     uuid not null references public.organizations(id) on delete cascade,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null check (role in ('owner','editor','viewer')),
  created_at timestamptz not null default now(),
  primary key (org_id, user_id)
);

create table public.invites (
  id          uuid primary key default gen_random_uuid(),
  org_id      uuid not null references public.organizations(id) on delete cascade,
  code        text not null unique default replace(gen_random_uuid()::text, '-', ''),
  role        text not null check (role in ('editor','viewer')),
  created_by  uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at  timestamptz not null default now(),
  expires_at  timestamptz not null default now() + interval '7 days',
  used_at     timestamptz,
  used_by     uuid references auth.users(id) on delete set null,
  check (expires_at > created_at)
);

-- Shared reference data, read-only for users.
create table public.occasions (
  id         text primary key,
  name_ar    text not null,
  kind       text not null,           -- عالمي / ديني / كويتي / موسمي / تجاري / توعوي
  group_tag  text,                    -- هدايا / ملابس / الاثنين / عام / توعوي
  date       date not null,
  prep_days  int  not null default 0 check (prep_days between 0 and 120),
  approx     boolean not null default false
);

create table public.campaigns (
  id              uuid primary key default gen_random_uuid(),
  org_id          uuid not null references public.organizations(id) on delete cascade,
  occasion_id     text not null references public.occasions(id) on delete restrict,
  campaign_type   text check (campaign_type in (
                    'agency_events','training_graduation','party_planner',
                    'marketing_activation','fashion_gifts','awareness')),
  sale_date       date not null,
  buffer_days     int  not null default 5 check (buffer_days between 0 and 60),
  lead_days       int  not null default 7 check (lead_days between 1 and 120),
  supplier_name   text check (char_length(supplier_name) <= 120),
  supplier_phone  text check (supplier_phone ~ '^\+?[0-9 ]{0,20}$'),
  done            jsonb not null default '{}'::jsonb check (jsonb_typeof(done) = 'object'),
  created_by      uuid not null default auth.uid() references auth.users(id) on delete restrict,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (id, org_id)
);

create table public.campaign_items (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null,
  org_id       uuid not null,
  category     text not null default 'other' check (category in (
                 'print','decor','booth','hospitality','transport','giveaways','other')),
  name         text not null check (char_length(btrim(name)) between 1 and 200),
  qty          numeric(12,3) check (qty >= 0),
  unit         text check (char_length(unit) <= 40),
  spec         text check (char_length(spec) <= 1000),
  position     int not null default 0,
  created_at   timestamptz not null default now(),
  -- An item can never point at another org's campaign.
  foreign key (campaign_id, org_id) references public.campaigns(id, org_id) on delete cascade
);

create table public.hint_rules (
  id                text primary key,
  campaign_type     text,              -- null = applies to all types
  missing_category  text not null check (missing_category in (
                      'print','decor','booth','hospitality','transport','giveaways','other')),
  condition         jsonb not null default '{}'::jsonb,
  question_ar       text not null,
  suggested_item    jsonb not null default '{}'::jsonb
);

create table public.dismissed_hints (
  campaign_id  uuid not null,
  org_id       uuid not null,
  rule_id      text not null references public.hint_rules(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (campaign_id, rule_id),
  foreign key (campaign_id, org_id) references public.campaigns(id, org_id) on delete cascade
);

create table public.push_subscriptions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  endpoint    text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 1000),
  p256dh      text not null check (char_length(p256dh) <= 200),
  auth        text not null check (char_length(auth) <= 100),
  user_agent  text check (char_length(user_agent) <= 400),
  created_at  timestamptz not null default now()
);

-- Written only by the send-reminders Edge Function (service role).
create table public.reminders_sent (
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  kind         text not null check (kind in ('30d','14d')),
  sent_at      timestamptz not null default now(),
  primary key (campaign_id, kind)
);

create table public.reminder_mutes (
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  campaign_id  uuid not null references public.campaigns(id) on delete cascade,
  created_at   timestamptz not null default now(),
  primary key (user_id, campaign_id)
);

-- FK indexes
create index on public.organizations (created_by);
create index on public.memberships (user_id);
create index on public.invites (org_id);
create index on public.invites (created_by);
create index on public.invites (used_by);
create index on public.campaigns (org_id);
create index on public.campaigns (occasion_id);
create index on public.campaigns (created_by);
create index on public.campaigns (sale_date);
create index on public.campaign_items (campaign_id, org_id, position);
create index on public.campaign_items (org_id);
create index on public.dismissed_hints (campaign_id, org_id);
create index on public.dismissed_hints (rule_id);
create index on public.push_subscriptions (user_id);
create index on public.reminder_mutes (campaign_id);

-- ---------------------------------------------------------------------------
-- Helpers and triggers
-- ---------------------------------------------------------------------------

create function private.is_member(p_org uuid, p_roles text[] default array['owner','editor','viewer'])
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.memberships m
    where m.org_id = p_org
      and m.user_id = (select auth.uid())
      and m.role = any (p_roles)
  );
$$;
revoke all on function private.is_member(uuid, text[]) from public, anon;
grant execute on function private.is_member(uuid, text[]) to authenticated;

create function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger campaigns_touch before update on public.campaigns
  for each row execute function private.touch_updated_at();

-- An organization must always keep at least one owner
-- (skipped when the whole organization is being deleted).
create function private.keep_one_owner()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.role = 'owner'
     and (tg_op = 'DELETE' or new.role <> 'owner')
     and exists (select 1 from public.organizations o where o.id = old.org_id)
     and not exists (
       select 1 from public.memberships m
       where m.org_id = old.org_id and m.role = 'owner' and m.user_id <> old.user_id)
  then
    raise exception 'organization must keep at least one owner' using errcode = 'check_violation';
  end if;
  return coalesce(new, old);
end $$;

create trigger memberships_keep_owner before update or delete on public.memberships
  for each row execute function private.keep_one_owner();

-- ---------------------------------------------------------------------------
-- RPCs
-- ---------------------------------------------------------------------------

create function public.create_organization(p_name text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_org uuid;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 120 then
    raise exception 'invalid name' using errcode = '22023';
  end if;

  insert into public.organizations (name, created_by)
  values (btrim(p_name), v_uid)
  returning id into v_org;

  insert into public.memberships (org_id, user_id, role)
  values (v_org, v_uid, 'owner');

  return v_org;
end $$;

create function public.accept_invite(p_code text)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_inv public.invites%rowtype;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '28000';
  end if;

  select * into v_inv from public.invites
  where code = p_code
  for update;

  -- Same error for missing / used / expired, so codes cannot be probed.
  if not found or v_inv.used_at is not null or v_inv.expires_at <= now() then
    raise exception 'invalid or expired invite' using errcode = '22023';
  end if;

  insert into public.memberships (org_id, user_id, role)
  values (v_inv.org_id, v_uid, v_inv.role)
  on conflict (org_id, user_id) do nothing;   -- never downgrade an existing member

  update public.invites set used_at = now(), used_by = v_uid where id = v_inv.id;

  return v_inv.org_id;
end $$;

revoke all on function public.create_organization(text) from public, anon;
revoke all on function public.accept_invite(text) from public, anon;
grant execute on function public.create_organization(text) to authenticated;
grant execute on function public.accept_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Grants: anon gets only occasions. Updates limited to editable columns.
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon;
grant select on public.occasions to anon;

revoke update on public.organizations, public.memberships, public.campaigns,
  public.campaign_items, public.invites, public.push_subscriptions from authenticated;
grant update (name) on public.organizations to authenticated;
grant update (role) on public.memberships to authenticated;
grant update (occasion_id, campaign_type, sale_date, buffer_days, lead_days,
              supplier_name, supplier_phone, done) on public.campaigns to authenticated;
grant update (category, name, qty, unit, spec, position) on public.campaign_items to authenticated;
grant update (p256dh, auth, user_agent) on public.push_subscriptions to authenticated;

-- Insert into these only through RPCs / service role.
revoke insert on public.organizations, public.memberships, public.reminders_sent from authenticated;
revoke insert, update, delete on public.occasions, public.hint_rules from authenticated;
revoke all on public.reminders_sent from authenticated;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

alter table public.organizations      enable row level security;
alter table public.memberships        enable row level security;
alter table public.invites            enable row level security;
alter table public.occasions          enable row level security;
alter table public.campaigns          enable row level security;
alter table public.campaign_items     enable row level security;
alter table public.hint_rules         enable row level security;
alter table public.dismissed_hints    enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reminders_sent     enable row level security;  -- no policies: service role only
alter table public.reminder_mutes     enable row level security;

-- organizations
create policy org_select on public.organizations for select to authenticated
  using (private.is_member(id));
create policy org_update on public.organizations for update to authenticated
  using (private.is_member(id, array['owner'])) with check (private.is_member(id, array['owner']));
create policy org_delete on public.organizations for delete to authenticated
  using (private.is_member(id, array['owner']));

-- memberships: members see their org's team; owners change roles/remove; anyone may leave.
create policy mem_select on public.memberships for select to authenticated
  using (private.is_member(org_id));
create policy mem_update on public.memberships for update to authenticated
  using (private.is_member(org_id, array['owner'])) with check (private.is_member(org_id, array['owner']));
create policy mem_delete on public.memberships for delete to authenticated
  using (user_id = (select auth.uid()) or private.is_member(org_id, array['owner']));

-- invites: owners only
create policy inv_select on public.invites for select to authenticated
  using (private.is_member(org_id, array['owner']));
create policy inv_insert on public.invites for insert to authenticated
  with check (private.is_member(org_id, array['owner']) and created_by = (select auth.uid()));
create policy inv_delete on public.invites for delete to authenticated
  using (private.is_member(org_id, array['owner']));

-- occasions / hint_rules: read-only reference data
create policy occ_select on public.occasions for select to anon, authenticated using (true);
create policy hint_select on public.hint_rules for select to authenticated using (true);

-- campaigns
create policy camp_select on public.campaigns for select to authenticated
  using (private.is_member(org_id));
create policy camp_insert on public.campaigns for insert to authenticated
  with check (private.is_member(org_id, array['owner','editor']) and created_by = (select auth.uid()));
create policy camp_update on public.campaigns for update to authenticated
  using (private.is_member(org_id, array['owner','editor']))
  with check (private.is_member(org_id, array['owner','editor']));
create policy camp_delete on public.campaigns for delete to authenticated
  using (private.is_member(org_id, array['owner','editor']));

-- campaign_items
create policy item_select on public.campaign_items for select to authenticated
  using (private.is_member(org_id));
create policy item_insert on public.campaign_items for insert to authenticated
  with check (private.is_member(org_id, array['owner','editor']));
create policy item_update on public.campaign_items for update to authenticated
  using (private.is_member(org_id, array['owner','editor']))
  with check (private.is_member(org_id, array['owner','editor']));
create policy item_delete on public.campaign_items for delete to authenticated
  using (private.is_member(org_id, array['owner','editor']));

-- dismissed_hints
create policy dh_select on public.dismissed_hints for select to authenticated
  using (private.is_member(org_id));
create policy dh_insert on public.dismissed_hints for insert to authenticated
  with check (private.is_member(org_id, array['owner','editor']));
create policy dh_delete on public.dismissed_hints for delete to authenticated
  using (private.is_member(org_id, array['owner','editor']));

-- push_subscriptions: own rows only
create policy push_select on public.push_subscriptions for select to authenticated
  using (user_id = (select auth.uid()));
create policy push_insert on public.push_subscriptions for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy push_update on public.push_subscriptions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy push_delete on public.push_subscriptions for delete to authenticated
  using (user_id = (select auth.uid()));

-- reminder_mutes: own rows, only for campaigns the user can see
create policy mute_select on public.reminder_mutes for select to authenticated
  using (user_id = (select auth.uid()));
create policy mute_insert on public.reminder_mutes for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.campaigns c
                where c.id = campaign_id and private.is_member(c.org_id)));
create policy mute_delete on public.reminder_mutes for delete to authenticated
  using (user_id = (select auth.uid()));

-- Step 5: campaign types, type checklists, hint rules, several suppliers per campaign.
-- Reminder: this project has no default grants. Every table below gets explicit,
-- least-privilege grants (column-level for insert/update), never TRUNCATE.

-- ---------------------------------------------------------------- campaign types
create table public.campaign_types (
  id        text primary key,
  name_ar   text not null,
  position  int  not null default 0
);
alter table public.campaign_types enable row level security;
create policy ctype_select on public.campaign_types for select to authenticated using (true);

insert into public.campaign_types (id, name_ar, position) values
  ('agency_events',        'وكالة / تنظيم فعاليات', 1),
  ('training_graduation',  'تدريب وحفل تخرج',       2),
  ('party_planner',        'منظم حفلات',            3),
  ('marketing_activation', 'تفعيل تسويقي',          4),
  ('fashion_gifts',        'مجموعة أزياء أو هدايا',  5),
  ('awareness',            'حملة توعوية',           6);

-- campaigns.campaign_type: the table replaces the hardcoded check.
alter table public.campaigns drop constraint if exists campaigns_campaign_type_check;
alter table public.campaigns
  add constraint campaigns_campaign_type_fkey
  foreign key (campaign_type) references public.campaign_types(id) on delete restrict;
create index on public.campaigns (campaign_type);

-- hint_rules: link to types, add ordering.
alter table public.hint_rules
  add column position int not null default 0,
  add constraint hint_rules_campaign_type_fkey
    foreign key (campaign_type) references public.campaign_types(id) on delete cascade,
  add constraint hint_rules_suggested_item_object check (jsonb_typeof(suggested_item) = 'object'),
  add constraint hint_rules_condition_object check (jsonb_typeof(condition) = 'object');
create index on public.hint_rules (campaign_type);

-- ---------------------------------------------------------------- type checklists
create table public.type_templates (
  id             text primary key,
  campaign_type  text not null references public.campaign_types(id) on delete cascade,
  category       text not null check (category in (
                   'print','decor','booth','hospitality','transport','giveaways','other')),
  name           text not null check (char_length(btrim(name)) between 1 and 200),
  unit           text check (char_length(unit) <= 40),
  spec           text check (char_length(spec) <= 1000),
  position       int  not null default 0
);
create index on public.type_templates (campaign_type);
alter table public.type_templates enable row level security;
create policy ttpl_select on public.type_templates for select to authenticated using (true);

-- ---------------------------------------------------------------- suppliers
create table public.campaign_suppliers (
  id           uuid primary key default gen_random_uuid(),
  campaign_id  uuid not null,
  org_id       uuid not null,
  name         text not null check (char_length(btrim(name)) between 1 and 120),
  phone        text check (phone ~ '^\+?[0-9 ]{0,20}$'),
  position     int  not null default 0,
  created_at   timestamptz not null default now(),
  unique (id, campaign_id, org_id),
  foreign key (campaign_id, org_id) references public.campaigns(id, org_id) on delete cascade
);
create index on public.campaign_suppliers (campaign_id, org_id);
alter table public.campaign_suppliers enable row level security;

create policy sup_select on public.campaign_suppliers for select to authenticated
  using (private.is_member(org_id));
create policy sup_insert on public.campaign_suppliers for insert to authenticated
  with check (private.is_member(org_id, array['owner','editor']));
create policy sup_update on public.campaign_suppliers for update to authenticated
  using (private.is_member(org_id, array['owner','editor']))
  with check (private.is_member(org_id, array['owner','editor']));
create policy sup_delete on public.campaign_suppliers for delete to authenticated
  using (private.is_member(org_id, array['owner','editor']));

-- An item may name a supplier of the same campaign and org only.
-- Deleting the supplier un-assigns its items (sets supplier_id only).
alter table public.campaign_items add column supplier_id uuid;
alter table public.campaign_items
  add constraint campaign_items_supplier_fkey
  foreign key (supplier_id, campaign_id, org_id)
  references public.campaign_suppliers(id, campaign_id, org_id)
  on delete set null (supplier_id);
create index on public.campaign_items (supplier_id, campaign_id, org_id);

-- The single supplier on campaigns moves to campaign_suppliers (no rows existed).
alter table public.campaigns drop column supplier_name, drop column supplier_phone;

-- ---------------------------------------------------------------- grants
revoke all on public.campaign_types, public.type_templates, public.campaign_suppliers from anon, authenticated;
grant select on public.campaign_types, public.type_templates to authenticated;
grant select, delete on public.campaign_suppliers to authenticated;
grant insert (campaign_id, org_id, name, phone, position) on public.campaign_suppliers to authenticated;
grant update (name, phone, position) on public.campaign_suppliers to authenticated;
grant select, insert, update, delete on public.campaign_types, public.type_templates, public.campaign_suppliers to service_role;

-- campaign_items: allow choosing the supplier.
grant insert (supplier_id) on public.campaign_items to authenticated;
grant update (supplier_id) on public.campaign_items to authenticated;

-- ---------------------------------------------------------------- seed: checklists
insert into public.type_templates (id, campaign_type, category, name, unit, spec, position) values
  ('ae-inv',   'agency_events', 'print',       'دعوات مطبوعة',            'حبة', null, 1),
  ('ae-roll',  'agency_events', 'print',       'رول أب',                  'حبة', '٨٥×٢٠٠ سم', 2),
  ('ae-badge', 'agency_events', 'print',       'باج أسماء',               'حبة', null, 3),
  ('ae-stage', 'agency_events', 'decor',       'ديكور المسرح والخلفية',   'مجموعة', null, 4),
  ('ae-hosp',  'agency_events', 'hospitality', 'ضيافة (قهوة وشاي وحلويات)', 'شخص', null, 5),
  ('ae-valet', 'agency_events', 'transport',   'فاليه باركنج',            'سيارة', null, 6),

  ('tg-cert',  'training_graduation', 'print',       'شهادات مطبوعة',      'حبة', null, 1),
  ('tg-badge', 'training_graduation', 'print',       'باج أسماء',          'حبة', null, 2),
  ('tg-roll',  'training_graduation', 'print',       'رول أب',             'حبة', '٨٥×٢٠٠ سم', 3),
  ('tg-shld',  'training_graduation', 'giveaways',   'دروع تكريم',         'حبة', null, 4),
  ('tg-bag',   'training_graduation', 'giveaways',   'حقيبة متدرب',        'حبة', null, 5),
  ('tg-cb',    'training_graduation', 'hospitality', 'كوفي بريك',          'شخص', null, 6),

  ('pp-inv',   'party_planner', 'print',       'كروت دعوة',              'حبة', null, 1),
  ('pp-decor', 'party_planner', 'decor',       'ديكور وتنسيق ورد',       'مجموعة', null, 2),
  ('pp-cake',  'party_planner', 'hospitality', 'كيك وضيافة',             'شخص', null, 3),
  ('pp-gift',  'party_planner', 'giveaways',   'توزيعات',                'حبة', null, 4),

  ('ma-booth', 'marketing_activation', 'booth',     'بوث',               'حبة', 'المقاس والتصميم', 1),
  ('ma-roll',  'marketing_activation', 'print',     'رول أب',            'حبة', '٨٥×٢٠٠ سم', 2),
  ('ma-fly',   'marketing_activation', 'print',     'فلاير',             'حبة', 'A5', 3),
  ('ma-gift',  'marketing_activation', 'giveaways', 'توزيعات بالشعار',   'حبة', null, 4),
  ('ma-staff', 'marketing_activation', 'other',     'مروجين / ستاف',     'شخص', null, 5),

  ('fg-bag',   'fashion_gifts', 'print',     'أكياس هدايا مطبوعة',  'حبة', null, 1),
  ('fg-tag',   'fashion_gifts', 'print',     'تاغ / ستيكر',         'حبة', null, 2),
  ('fg-box',   'fashion_gifts', 'print',     'علب تغليف',           'حبة', null, 3),
  ('fg-thx',   'fashion_gifts', 'print',     'كروت شكر',            'حبة', null, 4),

  ('aw-post',  'awareness', 'print',     'بوسترات',              'حبة', null, 1),
  ('aw-fly',   'awareness', 'print',     'فلاير توعوي',          'حبة', 'A5', 2),
  ('aw-roll',  'awareness', 'print',     'رول أب',               'حبة', '٨٥×٢٠٠ سم', 3),
  ('aw-pin',   'awareness', 'giveaways', 'شرائط أو دبابيس توعوية', 'حبة', null, 4);

-- ---------------------------------------------------------------- seed: hints
-- A hint shows while the campaign has no item in missing_category and the hint
-- was not dismissed. condition {"if_has": [...]} = show only when the campaign
-- already has an item in one of those categories.
insert into public.hint_rules (id, campaign_type, missing_category, condition, question_ar, suggested_item, position) values
  ('ae-print', 'agency_events', 'print',       '{}', 'تحتاج مطبوعات (دعوات، رول أب، باج)؟',
     '{"category":"print","name":"دعوات مطبوعة","unit":"حبة"}', 1),
  ('ae-valet', 'agency_events', 'transport',   '{}', 'تحتاج فاليه باركنج؟',
     '{"category":"transport","name":"فاليه باركنج","unit":"سيارة"}', 2),
  ('ae-hosp',  'agency_events', 'hospitality', '{}', 'تحتاج ضيافة؟',
     '{"category":"hospitality","name":"ضيافة (قهوة وشاي وحلويات)","unit":"شخص"}', 3),
  ('ae-decor', 'agency_events', 'decor',       '{}', 'تحتاج ديكور أو خلفية للمسرح؟',
     '{"category":"decor","name":"ديكور المسرح والخلفية","unit":"مجموعة"}', 4),
  ('ae-booth', 'agency_events', 'booth',       '{}', 'تحتاج بوث؟',
     '{"category":"booth","name":"بوث","unit":"حبة"}', 5),

  ('tg-print', 'training_graduation', 'print',       '{}', 'تحتاج شهادات أو باج أسماء؟',
     '{"category":"print","name":"شهادات مطبوعة","unit":"حبة"}', 1),
  ('tg-gift',  'training_graduation', 'giveaways',   '{}', 'تحتاج دروع تكريم أو هدايا؟',
     '{"category":"giveaways","name":"دروع تكريم","unit":"حبة"}', 2),
  ('tg-hosp',  'training_graduation', 'hospitality', '{}', 'تحتاج كوفي بريك أو ضيافة؟',
     '{"category":"hospitality","name":"كوفي بريك","unit":"شخص"}', 3),
  ('tg-valet', 'training_graduation', 'transport',   '{}', 'تحتاج فاليه باركنج لحفل التخرج؟',
     '{"category":"transport","name":"فاليه باركنج","unit":"سيارة"}', 4),

  ('pp-print', 'party_planner', 'print',       '{}', 'تحتاج كروت دعوة؟',
     '{"category":"print","name":"كروت دعوة","unit":"حبة"}', 1),
  ('pp-decor', 'party_planner', 'decor',       '{}', 'تحتاج ديكور أو تنسيق ورد؟',
     '{"category":"decor","name":"ديكور وتنسيق ورد","unit":"مجموعة"}', 2),
  ('pp-hosp',  'party_planner', 'hospitality', '{}', 'تحتاج ضيافة أو كيك؟',
     '{"category":"hospitality","name":"كيك وضيافة","unit":"شخص"}', 3),
  ('pp-gift',  'party_planner', 'giveaways',   '{}', 'تحتاج توزيعات للضيوف؟',
     '{"category":"giveaways","name":"توزيعات","unit":"حبة"}', 4),
  ('pp-valet', 'party_planner', 'transport',   '{}', 'تحتاج فاليه باركنج؟',
     '{"category":"transport","name":"فاليه باركنج","unit":"سيارة"}', 5),

  ('ma-booth', 'marketing_activation', 'booth',       '{}', 'تحتاج بوث؟',
     '{"category":"booth","name":"بوث","unit":"حبة"}', 1),
  ('ma-print', 'marketing_activation', 'print',       '{}', 'تحتاج مطبوعات (رول أب، فلاير)؟',
     '{"category":"print","name":"فلاير","unit":"حبة","spec":"A5"}', 2),
  ('ma-gift',  'marketing_activation', 'giveaways',   '{}', 'تحتاج توزيعات بالشعار؟',
     '{"category":"giveaways","name":"توزيعات بالشعار","unit":"حبة"}', 3),
  ('ma-hosp',  'marketing_activation', 'hospitality', '{"if_has":["booth"]}', 'تحتاج ضيافة في البوث؟',
     '{"category":"hospitality","name":"ضيافة في البوث","unit":"يوم"}', 4),

  ('fg-print', 'fashion_gifts', 'print', '{}', 'تحتاج أكياس أو تاغ أو علب مطبوعة؟',
     '{"category":"print","name":"أكياس هدايا مطبوعة","unit":"حبة"}', 1),
  ('fg-decor', 'fashion_gifts', 'decor', '{}', 'تحتاج ديكور للعرض في المحل؟',
     '{"category":"decor","name":"ديكور عرض","unit":"مجموعة"}', 2),
  ('fg-gift',  'fashion_gifts', 'giveaways', '{}', 'تحتاج هدية مع كل طلب؟',
     '{"category":"giveaways","name":"هدية مع الطلب","unit":"حبة"}', 3),

  ('aw-print', 'awareness', 'print',     '{}', 'تحتاج بوسترات أو فلاير؟',
     '{"category":"print","name":"بوسترات","unit":"حبة"}', 1),
  ('aw-gift',  'awareness', 'giveaways', '{}', 'تحتاج شرائط أو دبابيس توعوية؟',
     '{"category":"giveaways","name":"شرائط أو دبابيس توعوية","unit":"حبة"}', 2),
  ('aw-booth', 'awareness', 'booth',     '{}', 'تحتاج بوث توعوي؟',
     '{"category":"booth","name":"بوث توعوي","unit":"حبة"}', 3);

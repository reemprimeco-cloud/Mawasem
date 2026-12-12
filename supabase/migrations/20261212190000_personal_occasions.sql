-- Personal occasions: individuals create their own event (a party, a wedding,
-- a graduation at home) instead of picking a shared occasion.
-- A campaign is either tied to a shared occasion (occasion_id) or is a personal
-- occasion with its own title; sale_date then holds the event day.
-- Reminder: no default grants in this project; grants below are column-level.

alter table public.campaigns
  alter column occasion_id drop not null,
  add column title text check (title is null or char_length(btrim(title)) between 1 and 120),
  add constraint campaigns_occasion_or_title check (occasion_id is not null or title is not null);

grant insert (title) on public.campaigns to authenticated;
grant update (title) on public.campaigns to authenticated;

-- ---------------------------------------------------------------- type
insert into public.campaign_types (id, name_ar, position) values
  ('personal_event', 'مناسبة خاصة (أفراد)', 7);

insert into public.type_templates (id, campaign_type, category, name, unit, spec, position) values
  ('pe-inv',   'personal_event', 'print',       'كروت دعوة',            'حبة',    null, 1),
  ('pe-decor', 'personal_event', 'decor',       'ديكور وتنسيق ورد',     'مجموعة', null, 2),
  ('pe-cake',  'personal_event', 'hospitality', 'كيك وحلويات',          'حبة',    null, 3),
  ('pe-food',  'personal_event', 'hospitality', 'بوفيه أو ضيافة',       'شخص',    null, 4),
  ('pe-gift',  'personal_event', 'giveaways',   'توزيعات للضيوف',       'حبة',    null, 5),
  ('pe-photo', 'personal_event', 'other',       'تصوير',                'ساعة',   null, 6);

insert into public.hint_rules (id, campaign_type, missing_category, condition, question_ar, suggested_item, position) values
  ('pe-print', 'personal_event', 'print',       '{}', 'تحتاج كروت دعوة؟',
     '{"category":"print","name":"كروت دعوة","unit":"حبة"}', 1),
  ('pe-decor', 'personal_event', 'decor',       '{}', 'تحتاج ديكور أو تنسيق ورد؟',
     '{"category":"decor","name":"ديكور وتنسيق ورد","unit":"مجموعة"}', 2),
  ('pe-hosp',  'personal_event', 'hospitality', '{}', 'تحتاج كيك أو ضيافة؟',
     '{"category":"hospitality","name":"كيك وحلويات","unit":"حبة"}', 3),
  ('pe-gift',  'personal_event', 'giveaways',   '{}', 'تحتاج توزيعات للضيوف؟',
     '{"category":"giveaways","name":"توزيعات للضيوف","unit":"حبة"}', 4),
  ('pe-valet', 'personal_event', 'transport',   '{}', 'تحتاج فاليه باركنج؟',
     '{"category":"transport","name":"فاليه باركنج","unit":"سيارة"}', 5);

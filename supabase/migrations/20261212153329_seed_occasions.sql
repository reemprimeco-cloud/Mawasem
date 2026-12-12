-- Seed from OCC in legacy-mvp/index.html.
-- approx = true for Hijri occasions (moon sighting) and the expected school-return date.
-- To verify before launch: Hijri dates for 2027 (official source), Father's Day,
-- awareness days, school return.

insert into public.occasions (id, name_ar, kind, group_tag, date, prep_days, approx) values
  ('ny27',   'رأس السنة الميلادية',           'عالمي',  'هدايا',  '2027-01-01', 7,  false),
  ('val',    'عيد الحب',                      'عالمي',  'الاثنين', '2027-02-14', 5,  false),
  ('ram',    'رمضان',                         'ديني',   'الاثنين', '2027-02-08', 10, true),
  ('qrq',    'القرقيعان',                     'كويتي',  'هدايا',  '2027-02-22', 7,  true),
  ('nat',    'اليوم الوطني وعيد التحرير',     'كويتي',  'ملابس',  '2027-02-25', 10, false),
  ('wom',    'يوم المرأة العالمي',            'عالمي',  'هدايا',  '2027-03-08', 3,  false),
  ('fitr',   'عيد الفطر',                     'ديني',   'الاثنين', '2027-03-09', 10, true),
  ('mom',    'عيد الأم',                      'عالمي',  'هدايا',  '2027-03-21', 7,  false),
  ('adha',   'عيد الأضحى',                    'ديني',   'الاثنين', '2027-05-16', 7,  true),
  ('dad',    'عيد الأب',                      'عالمي',  'هدايا',  '2027-06-20', 7,  false),
  ('grad',   'موسم التخرج',                   'موسمي',  'الاثنين', '2027-06-01', 14, false),
  ('hny',    'رأس السنة الهجرية',             'ديني',   'عام',    '2027-06-06', 0,  true),
  ('maw',    'المولد النبوي',                 'ديني',   'عام',    '2027-08-15', 0,  true),
  ('sch',    'العودة للمدارس',                'موسمي',  'ملابس',  '2027-09-12', 14, true),
  ('tch',    'يوم المعلم',                    'عالمي',  'هدايا',  '2027-10-05', 5,  false),
  ('bf',     'الجمعة البيضاء',                'تجاري',  'الاثنين', '2027-11-26', 0,  false),
  ('xmas',   'عيد الميلاد',                   'عالمي',  'هدايا',  '2027-12-25', 7,  false),
  ('cancer', 'اليوم العالمي للسرطان',         'توعوي',  'توعوي',  '2027-02-04', 14, false),
  ('health', 'اليوم العالمي للصحة',           'توعوي',  'توعوي',  '2027-04-07', 14, false),
  ('mh',     'اليوم العالمي للصحة النفسية',   'توعوي',  'توعوي',  '2027-10-10', 14, false),
  ('bcm',    'شهر التوعية بسرطان الثدي',      'توعوي',  'توعوي',  '2027-10-01', 14, false),
  ('diab',   'اليوم العالمي لمرضى السكري',    'توعوي',  'توعوي',  '2027-11-14', 14, false),
  ('ny28',   'رأس السنة الميلادية',           'عالمي',  'هدايا',  '2028-01-01', 7,  false)
on conflict (id) do update set
  name_ar = excluded.name_ar, kind = excluded.kind, group_tag = excluded.group_tag,
  date = excluded.date, prep_days = excluded.prep_days, approx = excluded.approx;

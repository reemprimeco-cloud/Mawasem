-- Official Kuwait holidays (government) and school holidays (Ministry of Education).
-- Shared, read-only for signed-in users, like `occasions`. Rows are maintained by hand
-- (migrations) once the government / ministry announces or changes the days.
-- start_date..end_date = the days off as announced (a bridge day may sit between).
-- approx = not announced yet (moon sighting or unofficial school calendar).
create table public.public_holidays (
  id          text primary key,
  name_ar     text not null check (char_length(name_ar) between 1 and 80),
  kind        text not null check (kind in ('official', 'school')),
  start_date  date not null,
  end_date    date not null,
  approx      boolean not null default false,
  occasion_id text references public.occasions (id) on update cascade on delete set null,
  note        text check (note is null or char_length(note) <= 200),
  constraint public_holidays_range check (end_date >= start_date and end_date - start_date <= 30)
);

create index public_holidays_start_idx on public.public_holidays (start_date);
create index public_holidays_occasion_idx on public.public_holidays (occasion_id);

alter table public.public_holidays enable row level security;

create policy holidays_select on public.public_holidays
  for select to authenticated using (true);

-- This project grants TRUNCATE/TRIGGER/REFERENCES by default; TRUNCATE bypasses RLS.
revoke all on public.public_holidays from anon, authenticated;
grant select on public.public_holidays to authenticated;
grant select, insert, update, delete on public.public_holidays to service_role;

insert into public.public_holidays (id, name_ar, kind, start_date, end_date, approx, occasion_id, note) values
  ('h_ny27',   'عطلة رأس السنة',          'official', '2027-01-01', '2027-01-03', false, 'ny27',
     'حسب قرار مجلس الوزراء للجهات الحكومية: الأحد ٣ يناير بدل الجمعة.'),
  ('h_isra27', 'الإسراء والمعراج',        'official', '2027-01-07', '2027-01-09', false, null,
     'حسب قرار مجلس الوزراء للجهات الحكومية.'),
  ('h_nat27',  'اليوم الوطني وعيد التحرير', 'official', '2027-02-25', '2027-02-26', false, 'nat',
     'قد تُضاف أيام بقرار من مجلس الوزراء.'),
  ('h_fitr27', 'عطلة عيد الفطر',          'official', '2027-03-09', '2027-03-11', true,  'fitr',
     'ثلاثة أيام من أول العيد. تتأكد برؤية الهلال وإعلان الحكومة.'),
  ('h_adha27', 'عطلة عيد الأضحى',         'official', '2027-05-15', '2027-05-18', true,  'adha',
     'تشمل وقفة عرفة. تتأكد برؤية الهلال وإعلان الحكومة.'),
  ('h_hny27',  'رأس السنة الهجرية',       'official', '2027-06-06', '2027-06-06', true,  'hny',
     'تتأكد برؤية الهلال وإعلان الحكومة.'),
  ('h_maw27',  'المولد النبوي',           'official', '2027-08-15', '2027-08-15', true,  'maw',
     'تتأكد برؤية الهلال وإعلان الحكومة.'),
  ('h_isra27b','الإسراء والمعراج',        'official', '2027-12-27', '2027-12-27', true,  null,
     'تتأكد برؤية الهلال وإعلان الحكومة.'),
  ('h_ny28',   'عطلة رأس السنة',          'official', '2028-01-01', '2028-01-01', false, 'ny28',
     'يوافق السبت. قد يُرحَّل ليوم عمل بقرار من مجلس الوزراء.'),
  ('s_mid27',  'إجازة منتصف العام الدراسي', 'school',   '2027-01-24', '2027-02-04', true,  null,
     'من تقويم غير رسمي لوزارة التربية 2026–2027. تأكد من إعلان الوزارة.'),
  ('s_ram27',  'إجازة المدارس نهاية رمضان', 'school',   '2027-03-01', '2027-03-08', true,  null,
     'من تقويم غير رسمي لوزارة التربية 2026–2027. تأكد من إعلان الوزارة.');

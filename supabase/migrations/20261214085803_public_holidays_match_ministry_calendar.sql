-- Checked against the Ministry of Education 2026/2027 holiday table (circulated infographic)
-- and the press reports of the Cabinet decision. Fixes: National/Liberation Day has a second
-- day off on Sunday 28 Feb (in lieu of Friday); school breaks match the table, so they are no
-- longer "approx"; names and notes say where each date comes from.
update public.public_holidays
   set end_date = '2027-02-28',
       note = 'الخميس ٢٥ فبراير والأحد ٢٨ فبراير (بدل الجمعة).'
 where id = 'h_nat27';

update public.public_holidays
   set note = 'الخميس ٧ يناير، مع الجمعة والسبت. حسب قرار مجلس الوزراء للجهات الحكومية.'
 where id = 'h_isra27';

update public.public_holidays
   set approx = false,
       note = 'للمعلمين والمعلمات حسب تقويم وزارة التربية 2026/2027. موعد الطلبة يُتأكد منها.'
 where id = 's_mid27';

update public.public_holidays
   set name_ar = 'عطلة العشر الأواخر من رمضان',
       approx = false,
       note = 'حسب تقويم وزارة التربية 2026/2027.'
 where id = 's_ram27';

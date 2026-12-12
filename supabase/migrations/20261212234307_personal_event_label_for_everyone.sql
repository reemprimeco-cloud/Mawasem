-- The personal-occasion type is for everyone, not only individuals.
update public.campaign_types
   set name_ar = 'مناسبة خاصة'
 where id = 'personal_event';

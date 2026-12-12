-- Explicit least-privilege grants. This project ships with no default DML grants
-- for anon/authenticated/service_role, but does give TRUNCATE/TRIGGER/REFERENCES,
-- and TRUNCATE bypasses RLS. Revoke those and grant exactly what the app needs.

revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- service_role: used only by Edge Functions (send-reminders). Bypasses RLS.
grant select, insert, update, delete on all tables in schema public to service_role;

-- anon: occasions only (public agenda).
grant select on public.occasions to anon;

-- authenticated
grant select on public.occasions, public.hint_rules to authenticated;

grant select, delete on public.organizations to authenticated;
grant update (name) on public.organizations to authenticated;

grant select, delete on public.memberships to authenticated;
grant update (role) on public.memberships to authenticated;

grant select, delete on public.invites to authenticated;
grant insert (org_id, role, expires_at) on public.invites to authenticated;

grant select, delete on public.campaigns to authenticated;
grant insert (org_id, occasion_id, campaign_type, sale_date, buffer_days, lead_days,
              supplier_name, supplier_phone, done) on public.campaigns to authenticated;
grant update (occasion_id, campaign_type, sale_date, buffer_days, lead_days,
              supplier_name, supplier_phone, done) on public.campaigns to authenticated;

grant select, delete on public.campaign_items to authenticated;
grant insert (campaign_id, org_id, category, name, qty, unit, spec, position)
  on public.campaign_items to authenticated;
grant update (category, name, qty, unit, spec, position) on public.campaign_items to authenticated;

grant select, delete on public.dismissed_hints to authenticated;
grant insert (campaign_id, org_id, rule_id) on public.dismissed_hints to authenticated;

grant select, delete on public.push_subscriptions to authenticated;
grant insert (endpoint, p256dh, auth, user_agent) on public.push_subscriptions to authenticated;
grant update (p256dh, auth, user_agent) on public.push_subscriptions to authenticated;

grant select, delete on public.reminder_mutes to authenticated;
grant insert (campaign_id) on public.reminder_mutes to authenticated;

-- reminders_sent: service_role only (no grant to authenticated).

-- Invites cannot be made to last more than 30 days.
alter table public.invites
  add constraint invites_max_ttl check (expires_at <= created_at + interval '30 days');

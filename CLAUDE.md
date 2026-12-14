# مواسم (Mawasem)

Seasonal-occasions planner for business owners in Kuwait. The user picks an occasion, the app computes a reverse schedule from the sale start date (design, quote request, order approval, delivery, sale), tracks items per campaign, and generates a ready-to-send quote-request message (copy / WhatsApp). Web push reminders before each season.

Owner: Reem (Reemora). Reply to her in Arabic (Gulf/Kuwaiti, clear MSA for UI copy). Be direct, no preamble, production-grade code, secure by default. KWD with 3 decimals, +965, Kuwait calendar.

## State right now
- `legacy-mvp/index.html`: working single-file prototype (RTL, all logic client-side, data in localStorage, export/import by copy-paste). It is the UI/logic reference: occasion list (`OCC`), reverse-plan (`plan()`), message builder (`msg()`), design tokens. Published as a claude.ai artifact for testing only. Port its behavior, do not redesign it.
- `public/`: PWA assets done (manifest, sw.js with push + offline shell, icons 192/512/maskable/180/32, icon.svg).
- Supabase project: **Mawasem**, ref `oekcybebniskewlujbfv` (ap-south-1, its own org). Created 2026-12-12. This is the only project for this app.
- `supabase/migrations/`: applied to that project (local filenames match remote versions). `supabase/tests/rls_isolation.sql` passes (two users, two orgs, rolls back). Advisors clean except intended items: `accept_invite`/`create_organization` callable by authenticated, `reminders_sent` has no policies (service role only).
- This project has NO default table grants: every new table needs explicit GRANTs (column-level for insert/update), and never grant TRUNCATE to anon/authenticated (bypasses RLS).
- Next.js 16 app (App Router, `proxy.ts` not middleware): email-code login (`/login`), onboarding (create org / join by code), `/join/[code]` (accept only on click, never on GET), `/team` (members, roles, invites, leave). Server actions in `app/actions.ts` (zod). CSP with per-request nonce in `proxy.ts`; other headers in `next.config.ts`. Current org = `mw_org` httpOnly cookie, always re-checked against memberships. DB types in `lib/database.types.ts` (regenerate after migrations).
- `accept_invite` returns NULL for bad codes and is rate-limited to 10 tries / 15 min per user (raises `MW429`). `list_org_members(org)` gives emails to members only.
- Auth email (done 2026-12-12): custom SMTP via Resend (`smtp.resend.com:465`, user `resend`, sender `no-reply@reemora.app`, name مواسم; reemora.app is verified in Resend; 30 emails/hour). "Magic link or OTP" and "Confirm sign up" templates are Arabic RTL and send `{{ .Token }}` only (no link). The sender must stay on a Resend-verified domain: gmail.com cannot be used as sender.
- Done (step 4, part 1): agenda home page (`app/page.tsx`, schedule math in `lib/plan.ts`, tested equal to legacy on 1600 cases), campaigns list `/campaigns`, campaign editor `/campaigns/[id]` (autosave via `app/campaigns/actions.ts`; shared logic in `lib/campaign.ts`). Viewers see it read-only. Quote signature = org name.
- "Keep me signed in" box on login: cookie `mw_remember=0` makes Supabase session cookies end with the browser (`lib/remember.ts`, applied in browser client, server client and proxy).
- PWA + push subscribe (2026-12-12): `components/pwa.tsx` registers `/sw.js` on every page (cache v3 holds only public files + `/offline.html`; pages are network-only), shows the add-to-home-screen sheet (Chrome one-tap, iOS steps; dismissed for 14 days in localStorage), and the agenda's «التنبيهات» tick box (iOS outside the Home Screen shows the 3 steps instead). Subscriptions go through RPC `save_push_subscription` (security definer, 20 calls/15 min, device moves to whoever enabled it last, max 10 devices/user; migration `push_subscribe_rpc`). Sign-out removes this device's subscription. VAPID public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (`.env.local`; must be added on Vercel); private key in `~/.config/mawasem/vapid.json` (outside the repo) until it moves to Supabase Edge Function secrets. Sender Edge Function + cron not built yet.
- Settings section (2026-12-12): `components/settings-section.tsx` («الإعدادات», double rule like the header) lives only at the foot of the Team tab (`/team`); it holds the notifications tick box (`NotifyToggle`). Not on agenda, مناسباتي or campaigns. The agenda aside keeps only the legend.
- Welcome page `/welcome` (public): signed-out `/` goes there; deep links go to `/login?next=`; sign-out lands on `/welcome`.
- Done (step 5, 2026-12-12): migration `types_suppliers_hints` (tables `campaign_types`, `type_templates`, `campaign_suppliers`; `campaign_items.supplier_id` with composite FK `(supplier_id, campaign_id, org_id)` on delete set null; `campaigns.supplier_name/phone` dropped; hint rules seeded in `hint_rules`). Editor: type select pre-fills `type_templates` only when the campaign has no items; hints show for missing categories with "أضف" (server reads `suggested_item` from the rule) / "ما أحتاج" (`dismissed_hints`); category per item; suppliers section; supplier per item when 2+ suppliers; one quote message per supplier (0-1 supplier = single message; unassigned items get their own group). Client row keys = DB ids (avoids hydration mismatch); supplier/item ids kept in refs so queued saves never insert twice. RLS test extended (outsider C, viewer B) and passes.
- CSP `upgrade-insecure-requests` is sent only over https (it broke http://localhost in Safari).
- Brand (2026-12-12, from mawasem-brand-assets.zip): dial + Mada wordmark. Logo SVGs in `public/logo/svg/` (header uses `components/logo.tsx`: horizontal ink on light, paper on dark; min 110px wide; never recolor/rotate/stretch). Icons in `public/icons/` (favicon.ico/svg, apple-touch-icon-180, icon-192/512, maskable-192/512, notification-icon-192 colored, notification-badge-96 white-on-transparent for push). Manifest is `/site.webmanifest`; theme-color #1F2A36.
- Personal occasions (2026-12-12, migration `personal_occasions`): own tab «مناسباتي» (`/personal`, `app/personal/page.tsx`): form (`components/personal-occasion-form.tsx`, action `createPersonalOccasion`) + the org's personal occasions, upcoming/past; for everyone (businesses and individuals), the word «أفراد» is gone from the UI. The agenda still shows them in their month, tagged «خاصة». A campaign is either `occasion_id` (shared) or `title` (personal; check constraint), `sale_date` = event day, type `personal_event` («مناسبة خاصة», renamed by migration `personal_event_label_for_everyone`) with its templates and hints. Steps read «يوم المناسبة». Step 6: lock-screen text for personal occasions must NOT include the user's title; use «مناسبتك الخاصة: بعد 30 يوم».
- Product truth for design work lives in `PRODUCT.md` (Impeccable init, 2026-12-12): both audiences (small business on phone, agencies/teams on desktop) weigh equally; success = quote request sent fast; public product.
- Deployed (2026-12-12): Vercel team `reemora`, project `mawasem_genda`, linked to GitHub `reemprimeco-cloud/Mawasem` (main auto-deploys). Live at https://mawasem-agenda.vercel.app. Env: NEXT_PUBLIC_SUPABASE_URL/PUBLISHABLE_KEY/SITE_URL, all three environments. Supabase↔Vercel integration removed on purpose (it added service-role/DB secrets); add vars by hand, keep secrets out of Vercel.
- Reminders (2026-12-12): Edge Function `send-reminders` (`supabase/functions/send-reminders`, verify_jwt off, own auth; dependency-free Web Push in `webpush.ts`, verified against http_ece + JWT check). pg_cron job `send-reminders` daily 06:00 UTC calls it via pg_net with header `x-cron-secret` read from Vault secret `send_reminders_cron_secret` (generated in-DB, never in SQL text). RPC `cron_claim_reminders(secret)` claims due campaigns (sale_date − Kuwait today = 30 or 14) in `reminders_sent` before sending, skips `reminder_mutes`, returns lock-screen-safe text; 404/410 devices are deleted. Function secrets VAPID_PUBLIC_KEY/PRIVATE_KEY/SUBJECT set via `supabase secrets set` from `~/.config/mawasem/vapid.json`.
- Admin dashboard `/admin` (2026-12-12): platform admins in `private.platform_admins` (not org roles); `is_platform_admin()`, `admin_overview()` (counts incl. `users_active` = users with an org, shown under «المستخدمين» as «N فعّالين · M ما كملوا»; next 30 days of reminders, cron runs, recent sends, orgs: names + counts only). Signups chart = `components/signups-chart.tsx` with a «أسبوع / شهر / سنة» switch (7 days and 30 days by day, 12 months by month, Kuwait dates), fed by RPC `admin_signups()` (admin only; migration `admin_signups_daily_monthly`). Non-admins get 404 and no nav link. «أرسل تنبيه تجربة لأجهزتي» calls the function with the user's token; `admin_test_targets` returns only that admin's own devices.
- Push confirmed on a real iPhone (2026-12-12): admin test notification arrived from the deployed site.
- Speed (2026-12-12): Vercel functions pinned to `bom1` (Mumbai) in `vercel.json`, next to Supabase ap-south-1 (was iad1: every DB call crossed the world). Nav tabs use `components/nav-link.tsx` (`useLinkStatus`): tapped tab turns active at once + thin sand progress line; hover/press tint on tabs.
- OTP autofill (2026-12-12): code input has `autocomplete=one-time-code`; when the code arrives at once (keyboard suggestion or paste) the form signs in without tapping «دخول». The "Magic link or OTP" template has an English line `Your Mawasem code: {{ .Token }}` under the title (helps iOS Mail detect the code); confirmed working on Reem's iPhone.
- Pull to refresh (2026-12-12): `PullToRefresh` in `components/pwa.tsx`, standalone (Home Screen) only; brand dial indicator, release past 64px → `router.refresh()`; `overscroll-behavior-y: none` while active.
- Not started: Google sign-in. iOS Simulator Safari showed a blank page on localhost (server returns the page fine); recheck after deploy.

## Decisions already made
- Stack: Next.js (App Router) + TypeScript, Supabase (auth, Postgres, Edge Functions, pg_cron), hosted on Vercel.
- Supabase project: Reem will create it herself later (she called it "tawjee"/"tawjeeh"; it did NOT exist in her My Apps org on 2026-12-12). Do not create or reuse another project. Ask for the project ref/keys. Never touch her other projects (Prime Rewards, Daftary, PrimeFit, Prime-flow, Prime-HR, Machla, Shlon Production, Reemora-Buildapps).
- Notifications: Web Push only (no WhatsApp API, no email for now).
- Reminder reference date = campaign **sale start date**. Send at 30 days before, then 14 days before, 09:00 Asia/Kuwait (UTC+3, no DST) => cron 06:00 UTC daily.
- Lock-screen text must be generic: e.g. "اليوم الوطني: يبدأ البيع بعد 30 يوم". No company names, quantities or supplier names.
- Each reminder sent once per campaign+kind (dedupe table). User can mute a campaign.
- Sending quote requests: only "copy message" and "open WhatsApp" (wa.me). Email/Gmail buttons were tried and removed on request. Supplier is free text (name + WhatsApp number), several suppliers per campaign are planned; suppliers are not only printers.
- Campaign creation is manual with hints. Campaign types (agency/events, training+graduation, party planner, marketing activation, fashion/gifts collection, awareness campaigns) pre-fill a checklist; hints ask about missing categories (print? valet parking? hospitality? booth/decor?) with "add" / "don't need" buttons. Hints never block saving; dismissed hints stay dismissed per campaign. Hint rules live in a table, not hardcoded.
- Item categories: print, decor, booth, hospitality, transport/valet, giveaways, other. Group quote messages per supplier.
- Users: email OTP + Google. Org-based multi-tenancy: roles owner / editor / viewer, invite by link/code.
- Design: minimal, formal, like an official paper agenda. Neutral calm palette. Tokens: bg #fbfaf7 (dark #17191c), ink #1f2a36 (dark #e6e3dc), mute #6e7681, rule #dcd8cf, danger #9b3d2e; buttons: blue #3f5f7a, sage #6f8a72, sand #b8925a, plum #7a5a72, stone #8a8f96. Font: Mada (variable 200-900, SIL OFL, self-hosted via next/font/local from `app/fonts/`). RTL. 44px touch targets, 16px inputs.
- Weekend in Kuwait = Friday + Saturday. All schedule math skips them (move earlier). Lead days are working days.
- Hijri occasions (Ramadan, Eids, Hijri new year, Mawlid) are approximate (moon sighting); show "تقريبي" and recompute reminders if the date row is updated. Source for 2027: Ramadan expected 2027-02-08, Eid al-Fitr 2027-03-09 or 10, Eid al-Adha around 2027-05-16. Verify each year from an official source. Dates for Father's Day, awareness days, School return are unverified: review before launch.

## Data model (to implement as migrations)
- `organizations(id, name, created_by, created_at)`; create only via RPC `create_organization(name)` (security definer) that also inserts the owner membership.
- `memberships(org_id, user_id, role in ('owner','editor','viewer'))`.
- `invites(org_id, code, role, created_by, expires_at, used_at)`; RPC `accept_invite(code)`.
- `occasions(id text pk, name_ar, kind, group_tag, date, prep_days, approx bool)`: shared, read-only for users. Seed from `OCC` in legacy-mvp/index.html.
- `campaigns(id, org_id, occasion_id, campaign_type, sale_date, buffer_days, lead_days, supplier_name, supplier_phone, done jsonb, created_by, created_at, updated_at)`; `unique(id, org_id)`.
- `campaign_items(id, campaign_id, org_id, category, name, qty, unit, spec, position)` with composite FK `(campaign_id, org_id)` -> campaigns so an item can never point at another org's campaign.
- `hint_rules(id, campaign_type, missing_category, condition jsonb, question_ar, suggested_item jsonb)` and `dismissed_hints(campaign_id, rule_id)`.
- `push_subscriptions(id, user_id, endpoint unique, p256dh, auth, user_agent, created_at)`.
- `reminders_sent(campaign_id, kind in ('30d','14d'), sent_at, primary key(campaign_id, kind))`, `reminder_mutes(user_id, campaign_id)`.
- RLS on everything. Helper `is_member(org_id, roles text[])` security definer, `set search_path = ''`, wrapped as `(select auth.uid())`. Members read their org; owner/editor write; viewer read only; invites and memberships managed by owners only. Revoke execute on RPCs from `anon`, grant to `authenticated`.
- Must test with two separate accounts in two orgs that neither can read nor write the other's rows. Run Supabase advisors (security + performance) after migrating.

## Push + cron
- Generate VAPID keys; public key in `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, private key and subject only as Edge Function secrets. Never expose the private key or the service role key to the client.
- Client: register `/sw.js`, ask permission only after a user click, subscribe, upsert into `push_subscriptions`. Handle `resubscribe` message from the service worker. Remove subscriptions that return 404/410 when sending.
- Edge Function `send-reminders` (service role): for each campaign where `sale_date - today` equals 30 or 14 (Asia/Kuwait date) and no row in `reminders_sent`, send to all org members' subscriptions except muted, then insert into `reminders_sent`. Protect the function with a shared secret header; pg_cron + pg_net call it daily at 06:00 UTC with the secret stored in Vault, not in SQL history.
- iOS: web push works only when the site is added to the Home Screen (iOS 16.4+). Build an explanatory screen: add to Home Screen first, then enable notifications. Detect standalone display mode.

## PWA
- `<link rel="manifest">`, `apple-touch-icon` (180), `theme-color`, favicon 32 + svg, `apple-mobile-web-app-capable`. Serve `sw.js` from the root with no long cache. Test install on iPhone Safari and Android Chrome.

## Security checklist
- No secrets in the repo or client bundle. `.env.local` git-ignored; document variables in `.env.example`.
- Sanitize everything rendered; user text is never injected as HTML (the prototype escapes with `esc()`; keep that discipline or use React).
- Validate inputs server-side (zod) for any route handler. Rate-limit invite acceptance and push subscribe.
- CSP and security headers on Vercel. Confirm cron endpoint rejects requests without the secret.

## Suggested order
1. Wait for Reem's Supabase project ref/keys (ask once).
2. Migrations + RLS + seed occasions; two-account isolation test; advisors.
3. Auth (email OTP, Google), org creation/invite flow.
4. Port the UI from legacy-mvp to Next.js reading/writing Supabase (campaigns, items, done flags), keep behavior identical.
5. Campaign types + hints + item categories + grouped quote messages.
6. PWA install + push subscribe + Edge Function + cron. Test on a real iPhone.
7. Vercel deploy, env vars, custom domain later.

## Open questions for Reem
- Final project name/ref of the Supabase project.
- Domain to use (temporary vercel.app is fine at first).
- Whether to add per-user reminder preferences (e.g. only 14 days) in v1.
- Before launch (deferred by Reem, 2026-12-14): sign-in codes are the first limit on the free plans. Resend free = 100 emails/day, 3000/month (used 23/3000 on 12-14); Supabase Auth email limit is set to 30/hour; DB is 13 MB of 500 MB, 50k MAU quota. Login calls Supabase from the browser (`signInWithOtp`), so an in-app cap can't work; options: Resend webhook -> Edge Function counter + admin card «إيميلات اليوم X/100» + push alert at 80, lower the Auth rate limit in Supabase settings, upgrade Resend. Supabase Pro is advised at launch for backups and no pausing.

-- Daily at 06:00 UTC = 09:00 Asia/Kuwait. The secret is read from Vault at run
-- time, so it never appears in cron.job or SQL history.
select cron.unschedule('send-reminders') where exists (select 1 from cron.job where jobname = 'send-reminders');
select cron.schedule('send-reminders', '0 6 * * *', $job$
  select net.http_post(
    url := 'https://oekcybebniskewlujbfv.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'content-type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'send_reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 60000
  );
$job$);

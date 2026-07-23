-- Run after enabling pg_cron and pg_net in the Supabase dashboard.
-- Replace placeholders before executing. Production secrets belong in Vault.
select vault.create_secret('https://YOUR-TRACKLINE-DEPLOYMENT.example', 'trackline_app_url');
select vault.create_secret('REPLACE_WITH_THE_SAME_CRON_SECRET', 'trackline_cron_secret');

select cron.schedule(
  'trackline-process-outbox', '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'trackline_app_url') || '/api/jobs/process-outbox',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'trackline_cron_secret')),
    body := '{}'::jsonb
  );
  $$
);

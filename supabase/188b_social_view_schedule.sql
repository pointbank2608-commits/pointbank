-- Reuses the existing admin worker's Vault configuration (130_admin_ai_schedule).
select cron.schedule('sync-social-channel-views','20 19 * * *',$job$
  select net.http_post(
    url:=project.decrypted_secret || '/functions/v1/sync-social-views',
    headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',secret.decrypted_secret),
    body:='{}'::jsonb,timeout_milliseconds:=100000)
  from vault.decrypted_secrets project cross join vault.decrypted_secrets secret
  where project.name='admin_ai_project_url' and secret.name='admin_ai_cron_secret';
$job$);

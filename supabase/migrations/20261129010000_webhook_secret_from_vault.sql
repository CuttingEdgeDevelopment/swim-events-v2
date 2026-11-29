-- L7: the database webhook on event_submissions kept its x-webhook-secret in plain text in the
-- trigger definition. It now reads the secret from Vault (notify_webhook_secret, created for the
-- review digest in 20261129000000), like the digest job does.
--
-- The request is the same as Supabase's database webhook sends (type, table, schema, record,
-- old_record), so notify-submission doesn't change. Since this is no longer a supabase_functions
-- webhook, it doesn't show under Integrations > Database Webhooks in the dashboard any more.

create function public.notify_submission_webhook()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform net.http_post(
    url := 'https://wcajrftiivbefknvficy.supabase.co/functions/v1/notify-submission',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_webhook_secret')
    ),
    body := jsonb_build_object(
      'type', tg_op,
      'table', tg_table_name,
      'schema', tg_table_schema,
      'record', to_jsonb(new),
      'old_record', case when tg_op = 'UPDATE' then to_jsonb(old) end
    ),
    timeout_milliseconds := 5000
  );
  return new;
end;
$$;

comment on function public.notify_submission_webhook() is
  'Calls notify-submission for every new or changed submission, with the webhook secret from Vault';

-- Only the trigger runs it
revoke all on function public.notify_submission_webhook() from public, anon, authenticated;

drop trigger "notify-submission" on public.event_submissions;

create trigger "notify-submission"
  after insert or update on public.event_submissions
  for each row execute function public.notify_submission_webhook();

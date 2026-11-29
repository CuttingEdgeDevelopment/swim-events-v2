-- M2: at most a set number of review emails a day; the rest go into one evening digest.
-- M4: a daily clean-up that keeps the retention promised in the privacy policy.
--
-- Both jobs run with pg_cron. The digest calls the notify-submission function through pg_net with
-- the same x-webhook-secret as the database webhook. That secret lives in Vault under the name
-- notify_webhook_secret; it is not in this file. Create it once before applying (Dashboard >
-- Integrations > Vault), with the same value as the WEBHOOK_SECRET Edge Function secret.

-- 1. Review email budget
alter table public.settings
  add column review_emails_per_day integer not null default 20 check (review_emails_per_day >= 0);

comment on column public.settings.review_emails_per_day is
  'Review emails to Nico per day (UTC); later submissions wait for the evening digest';

alter table public.event_submissions add column review_email_sent_at timestamptz;

comment on column public.event_submissions.review_email_sent_at is
  'When Nico was emailed about this submission, on its own or in a digest; null while it waits';

-- Submissions sent before this change were all emailed already
update public.event_submissions set review_email_sent_at = created_at where review_email_sent_at is null;

-- 2. Scheduled jobs
create extension if not exists pg_cron;

-- Evening digest, 19:00 UTC (20:00 in Zurich in winter, 21:00 in summer)
select cron.schedule(
  'review-digest',
  '0 19 * * *',
  $$
  select net.http_post(
    url := 'https://wcajrftiivbefknvficy.supabase.co/functions/v1/notify-submission',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_webhook_secret')
    ),
    body := '{"type": "DIGEST"}'::jsonb,
    timeout_milliseconds := 10000
  )
  $$
);

-- Clean-up, 02:00 UTC: spam after 7 days, rejected and withdrawn after 30 days (privacy.astro).
-- Withdrawals have no reviewed_at, so they count from when they were sent.
select cron.schedule(
  'submissions-cleanup',
  '0 2 * * *',
  $$
  delete from public.event_submissions
  where (status = 'spam' and coalesce(reviewed_at, created_at) < now() - interval '7 days')
     or (status in ('rejected', 'withdrawn') and coalesce(reviewed_at, created_at) < now() - interval '30 days')
  $$
);

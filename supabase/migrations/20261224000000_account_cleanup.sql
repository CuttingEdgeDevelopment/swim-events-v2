-- Accounts don't keep data around for longer than needed (privacy.astro):
-- 1. Deleting an account also removes what it sent in that was never published.
-- 2. Sign-ups whose emailed code was never entered are removed after 7 days.
-- 3. An account unused for 17 months is emailed a warning, and deleted 30 days later unless it was
--    used in between. The email is sent by the notify-submission function, so deploy that first.

-- 1. A trigger rather than part of delete_my_account(), so it also covers the jobs below and an
-- account deleted in the dashboard. It runs before the foreign key removes the link.
create function public.forget_account() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.event_submissions where user_id = old.id and status <> 'approved';
  -- approved ones are the history of published events; only what the person wrote about themselves goes
  update public.event_submissions
  set organiser_role = 'Deleted account', note = null, review_note = null
  where user_id = old.id;
  return old;
end
$$;

revoke execute on function public.forget_account() from public, anon, authenticated;

create trigger on_auth_user_deleted
  before delete on auth.users
  for each row execute function public.forget_account();

-- 3. Unused accounts
alter table public.profiles add column deletion_warned_at timestamptz;

comment on column public.profiles.deletion_warned_at is
  'When the warning about deleting the unused account was emailed; a later use of the account cancels it';

-- The last time the account was used. Someone who stays signed in doesn't sign in again, so the
-- sessions count too (refreshed_at is in UTC without saying so).
create function public.account_last_used(account uuid) returns timestamptz
language sql
stable
security definer
set search_path = ''
as $$
  select greatest(
    u.created_at,
    u.last_sign_in_at,
    (select max(greatest(s.created_at, s.updated_at, s.refreshed_at at time zone 'UTC'))
     from auth.sessions s where s.user_id = u.id),
    (select max(e.created_at) from public.event_submissions e where e.user_id = u.id)
  )
  from auth.users u
  where u.id = account
$$;

-- An organiser whose event is still to come keeps the account, however long ago they were here
create function public.has_upcoming_event(account uuid) returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.event_owners o
    join public.events e on e.id = o.event_id
    where o.user_id = account and e."dateEnd" >= current_date
  )
$$;

-- Accounts to email today. A few a day, so the warnings can't use up the email budget that
-- sign-in codes need.
create function public.accounts_to_warn() returns table (user_id uuid, email text, delete_on date)
language sql
stable
security definer
set search_path = ''
as $$
  select u.id, u.email::text, (now() + interval '30 days')::date
  from auth.users u
  left join public.profiles p on p.id = u.id
  cross join lateral (select public.account_last_used(u.id) as at) used
  where u.email_confirmed_at is not null
    and used.at < now() - interval '17 months'
    and (p.deletion_warned_at is null or p.deletion_warned_at < used.at)
    and not public.has_upcoming_event(u.id)
  order by used.at
  limit 10
$$;

revoke execute on function public.account_last_used(uuid), public.has_upcoming_event(uuid), public.accounts_to_warn()
  from public, anon, authenticated;
grant execute on function public.accounts_to_warn() to service_role;

-- The daily deletions, as one function so they can be tested
create function public.delete_stale_accounts() returns void
language sql
security definer
set search_path = ''
as $$
  -- 2. never confirmed
  delete from auth.users where email_confirmed_at is null and created_at < now() - interval '7 days';

  -- 3. warned at least 30 days ago and not used since
  delete from auth.users u
  using public.profiles p
  where p.id = u.id
    and p.deletion_warned_at < now() - interval '30 days'
    and p.deletion_warned_at > public.account_last_used(u.id)
    and not public.has_upcoming_event(u.id);
$$;

revoke execute on function public.delete_stale_accounts() from public, anon, authenticated;

select cron.schedule('accounts-cleanup', '15 2 * * *', $$ select public.delete_stale_accounts() $$);

-- 09:00 UTC, with the same secret as the review digest
select cron.schedule(
  'accounts-warning',
  '0 9 * * *',
  $$
  select net.http_post(
    url := 'https://wcajrftiivbefknvficy.supabase.co/functions/v1/notify-submission',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-webhook-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'notify_webhook_secret')
    ),
    body := '{"type": "INACTIVE"}'::jsonb,
    timeout_milliseconds := 10000
  )
  $$
);

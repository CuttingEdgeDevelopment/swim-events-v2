-- What goes when an account is deleted, and which unused accounts are warned and removed.
-- Run with `supabase test db`.
begin;
select plan(16);

insert into auth.users (id, email, created_at, email_confirmed_at, last_sign_in_at) values
  -- e1 deletes their account
  ('00000000-0000-0000-0000-0000000000e1', 'eva@example.com', now(), now(), now()),
  -- e2 unused for 18 months, e3 the same but with an event still to come, e4 used last month
  ('00000000-0000-0000-0000-0000000000e2', 'finn@example.com', now() - interval '3 years', now() - interval '3 years', now() - interval '18 months'),
  ('00000000-0000-0000-0000-0000000000e3', 'gia@example.com', now() - interval '3 years', now() - interval '3 years', now() - interval '18 months'),
  ('00000000-0000-0000-0000-0000000000e4', 'hugo@example.com', now() - interval '3 years', now() - interval '3 years', now() - interval '1 month'),
  -- e5 never entered the code, e6 asked for one yesterday
  ('00000000-0000-0000-0000-0000000000e5', 'ivo@example.com', now() - interval '8 days', null, null),
  ('00000000-0000-0000-0000-0000000000e6', 'jo@example.com', now() - interval '1 day', null, null);

insert into public.events (id, name, city, country, "dateStart", "dateEnd")
overriding system value
values (950, 'Coming Meet', 'Bern', 'SUI', current_date + 200, current_date + 201);
insert into public.event_owners (event_id, user_id) values (950, '00000000-0000-0000-0000-0000000000e3');

set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000e1", "role": "authenticated"}';
insert into public.event_submissions (user_id, name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, note) values
  ('00000000-0000-0000-0000-0000000000e1', 'Eva Cup', 'Basel', 'SUI', current_date + 30, current_date + 30, 'Meet director, SC Eva', true, gen_random_uuid(), 'Call me'),
  ('00000000-0000-0000-0000-0000000000e1', 'Eva Open', 'Basel', 'SUI', current_date + 60, current_date + 60, 'Meet director, SC Eva', true, gen_random_uuid(), null);
update public.event_submissions set status = 'approved' where name = 'Eva Cup';

set local role authenticated;
select throws_ok($$ select * from public.accounts_to_warn() $$, '42501', null, 'users cannot list unused accounts');
select throws_ok($$ select public.delete_stale_accounts() $$, '42501', null, 'users cannot run the clean-up');
select throws_ok($$ update public.profiles set deletion_warned_at = now() $$, '42501', null, 'users cannot set the warning date');
select lives_ok($$ select public.delete_my_account() $$, 'an account can be deleted');
reset role;

select is((select count(*) from public.event_submissions where name = 'Eva Open')::int, 0, 'what was never published is gone');
select results_eq(
  $$ select user_id, organiser_role, note from public.event_submissions where name = 'Eva Cup' $$,
  $$ values (null::uuid, 'Deleted account'::text, null::text) $$,
  'the approved one stays without anything about the person');
select is((select count(*) from public.events where name = 'Eva Cup')::int, 1, 'the published event stays');

select results_eq(
  $$ select email from public.accounts_to_warn() $$,
  $$ values ('finn@example.com'::text) $$,
  'only the unused account without an upcoming event is warned');

select public.delete_stale_accounts();
select is((select count(*) from auth.users where email = 'finn@example.com')::int, 1, 'nothing is deleted before a warning');
select is((select count(*) from auth.users where email = 'ivo@example.com')::int, 0, 'an old unconfirmed sign-up is removed');
select is((select count(*) from auth.users where email = 'jo@example.com')::int, 1, 'a fresh one is left');

update public.profiles set deletion_warned_at = now() - interval '29 days' where id = '00000000-0000-0000-0000-0000000000e2';
select is((select count(*) from public.accounts_to_warn())::int, 0, 'a warned account is not warned again');
select public.delete_stale_accounts();
select is((select count(*) from auth.users where email = 'finn@example.com')::int, 1, 'the 30 days are waited out');

update public.profiles set deletion_warned_at = now() - interval '31 days' where id = '00000000-0000-0000-0000-0000000000e2';
insert into auth.sessions (id, user_id, created_at, updated_at) values
  (gen_random_uuid(), '00000000-0000-0000-0000-0000000000e2', now() - interval '2 days', now() - interval '2 days');
select public.delete_stale_accounts();
select is((select count(*) from auth.users where email = 'finn@example.com')::int, 1, 'using the account after the warning keeps it');

delete from auth.sessions where user_id = '00000000-0000-0000-0000-0000000000e2';
select public.delete_stale_accounts();
select is((select count(*) from auth.users where email = 'finn@example.com')::int, 0, 'otherwise it is deleted');
select is((select count(*) from auth.users where id in ('00000000-0000-0000-0000-0000000000e3', '00000000-0000-0000-0000-0000000000e4'))::int, 2, 'the others are untouched');

select * from finish();
rollback;

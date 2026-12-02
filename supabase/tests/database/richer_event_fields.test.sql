-- The richer event fields: the two lists, the checks on submissions, and what approving copies.
-- Run with `supabase test db`.
begin;
select plan(33);

insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'clara@example.com');

insert into public.series (id, name, website) overriding system value
values (900, 'World Cup 2026', 'https://example.com/world-cup');

-- The two lists
select is((select count(*) from public.federations where abbreviation in ('WA', 'EA'))::int, 2, 'World Aquatics and European Aquatics are listed');

set local role anon;
select throws_ok($$ select * from public.federations $$, '42501', null, 'anon cannot read governing bodies');
select throws_ok($$ select * from public.series $$, '42501', null, 'anon cannot read series');
reset role;

set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';
select is((select count(*) from public.federations)::int, 2, 'signed-in users can read governing bodies');
select is((select count(*) from public.series)::int, 1, 'signed-in users can read series');
select throws_ok($$ insert into public.federations (abbreviation, name) values ('XX', 'Made Up Body') $$, '42501', null, 'users cannot add governing bodies');
select throws_ok($$ update public.series set name = 'Renamed Series' $$, '42501', null, 'users cannot change series');
select throws_ok($$ delete from public.series $$, '42501', null, 'users cannot delete series');

-- A submission with every new field
select lives_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed,
    idempotency_key, course, venue, host, start_time, results_link, tickets_link, price, athletes, federation_id, series_id)
  values ('Berlin World Cup', 'Berlin', 'GER', current_date + 20, current_date + 22, 'Meet director', true,
    gen_random_uuid(), 'LCM', '  Schwimmhalle Europa-Sportpark ', 'SC Berlin', '09:30', 'https://example.com/results',
    'https://example.com/tickets', ' EUR 25 ', array['  Athlete One ', '', 'Athlete Two'],
    (select id from public.federations where abbreviation = 'WA'), 900)
$$, 'an organiser can submit an event with the new fields');
select is((select venue from public.event_submissions where name = 'Berlin World Cup'), 'Schwimmhalle Europa-Sportpark', 'the venue is trimmed');
select is((select price from public.event_submissions where name = 'Berlin World Cup'), 'EUR 25', 'the price is trimmed');
select is((select athletes from public.event_submissions where name = 'Berlin World Cup'), array['Athlete One', 'Athlete Two'], 'athletes are trimmed and empty names dropped');
select is((select start_time from public.event_submissions where name = 'Berlin World Cup'), '09:30'::time, 'the start time is kept');

-- Empty fields become NULL, so nothing shows
select lives_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed,
    idempotency_key, venue, host, price, results_link, tickets_link, athletes)
  values ('Plain Meet', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true,
    gen_random_uuid(), '  ', '', ' ', '', '  ', array[' ', ''])
$$, 'blank fields are accepted');
select is((select venue is null and host is null and price is null and results_link is null and tickets_link is null and athletes is null
  from public.event_submissions where name = 'Plain Meet'), true, 'blank fields are stored as NULL');

-- Rules
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, course)
  values ('Bad Course', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(), 'XYZ')
$$, '23514', null, 'only SCM, LCM, SCY and OW are accepted as course');
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, athletes)
  values ('Too Many Stars', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(),
    array['A One', 'B Two', 'C Three', 'D Four', 'E Five', 'F Six'])
$$, '23514', null, 'at most 5 athletes');
select lives_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, athletes)
  values ('Five Stars', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(),
    array['A One', 'B Two', 'C Three', 'D Four', 'E Five'])
$$, 'five athletes are fine');
update public.event_submissions set status = 'withdrawn' where name in ('Plain Meet', 'Five Stars');
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, athletes)
  values ('Long Name', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(), array[repeat('x', 81)])
$$, 'P0001', 'invalid_submission', 'an athlete name has at most 80 characters');
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, tickets_link)
  values ('Bad Tickets', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(), 'javascript:alert(1)')
$$, '23514', null, 'the tickets link must be a web address');
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, results_link)
  values ('Bad Results', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(), 'ftp://example.com')
$$, '23514', null, 'the results link must be a web address');
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, federation_id)
  values ('Bad Body', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(), 12345)
$$, '23503', null, 'only listed governing bodies can be chosen');
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, series_id)
  values ('Bad Series', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(), 12345)
$$, '23503', null, 'only listed series can be chosen');
select throws_ok($$
  insert into public.event_submissions (name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed, idempotency_key, price)
  values ('Long Price', 'Bern', 'SUI', current_date + 30, current_date + 30, 'Director', true, gen_random_uuid(), repeat('9', 41))
$$, '23514', null, 'a price has at most 40 characters');

-- A claim is about the listed event as it is: the new fields are dropped
reset role;
insert into public.events (id, name, city, country, "dateStart", "dateEnd") overriding system value
values (950, 'Listed Meet', 'Basel', 'SUI', current_date + 20, current_date + 21);
set local role authenticated;
set local request.jwt.claims to '{"sub": "00000000-0000-0000-0000-0000000000c1", "role": "authenticated"}';
select lives_ok($$
  insert into public.event_submissions (kind, event_id, name, city, country, "dateStart", "dateEnd", organiser_role, organiser_confirmed,
    idempotency_key, venue, price, athletes, series_id)
  values ('claim', 950, 'x', 'x', 'SUI', current_date, current_date, 'Meet director', true, gen_random_uuid(),
    'Some Pool', 'CHF 10', array['Athlete One'], 900)
$$, 'a claim may arrive with new fields');
select is((select venue is null and price is null and athletes is null and series_id is null
  from public.event_submissions where kind = 'claim'), true, 'a claim drops the new fields');

-- Approving copies them into the published event
reset role;
update public.event_submissions set status = 'approved' where name = 'Berlin World Cup';
select is((select venue from public.events where name = 'Berlin World Cup'), 'Schwimmhalle Europa-Sportpark', 'the venue is published');
select is((select course from public.events where name = 'Berlin World Cup'), 'LCM', 'the course is published');
select is((select athletes from public.events where name = 'Berlin World Cup'), array['Athlete One', 'Athlete Two'], 'the athletes are published');
select is((select series_id from public.events where name = 'Berlin World Cup')::int, 900, 'the series is published');
select is((select type from public.events where name = 'Berlin World Cup'), 'competition', 'a new event is a competition');
select throws_ok($$ update public.events set venue = '' where name = 'Berlin World Cup' $$, '23514', null, 'an empty venue is refused on events (use NULL)');
select throws_ok($$ update public.events set type = 'party' where name = 'Berlin World Cup' $$, '23514', null, 'only competition, camp and clinic are accepted as type');

select * from finish();
rollback;

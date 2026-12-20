-- The optional season of an event. Run with `supabase test db`.
begin;
select plan(5);

select has_column('public', 'events', 'season', 'events have a season column');
select col_is_null('public', 'events', 'season', 'the season is optional');

select lives_ok($$
  insert into public.events (name, city, country, "dateStart", "dateEnd", season)
  values ('Season Test Open', 'Bern', 'SUI', current_date + 10, current_date + 11, '2025/26')
$$, 'an event can have a season');
select throws_ok($$
  insert into public.events (name, city, country, "dateStart", "dateEnd", season)
  values ('Season Too Short', 'Bern', 'SUI', current_date + 10, current_date + 11, '26')
$$, '23514', null, 'a season needs at least 4 characters');
select throws_ok($$
  insert into public.events (name, city, country, "dateStart", "dateEnd", season)
  values ('Season Too Long', 'Bern', 'SUI', current_date + 10, current_date + 11, repeat('x', 21))
$$, '23514', null, 'a season has at most 20 characters');

select * from finish();
rollback;

-- The optional series_season of an event. Run with `supabase test db`.
begin;
select plan(5);

select has_column('public', 'events', 'series_season', 'events have a series_season column');
select col_is_null('public', 'events', 'series_season', 'the series_season is optional');

select lives_ok($$
  insert into public.events (name, city, country, "dateStart", "dateEnd", series_season)
  values ('Season Test Open', 'Bern', 'SUI', current_date + 10, current_date + 11, '2025/26')
$$, 'an event can have a series_season');
select throws_ok($$
  insert into public.events (name, city, country, "dateStart", "dateEnd", series_season)
  values ('Season Too Short', 'Bern', 'SUI', current_date + 10, current_date + 11, '26')
$$, '23514', null, 'a series_season needs at least 4 characters');
select throws_ok($$
  insert into public.events (name, city, country, "dateStart", "dateEnd", series_season)
  values ('Season Too Long', 'Bern', 'SUI', current_date + 10, current_date + 11, repeat('x', 21))
$$, '23514', null, 'a series_season has at most 20 characters');

select * from finish();
rollback;

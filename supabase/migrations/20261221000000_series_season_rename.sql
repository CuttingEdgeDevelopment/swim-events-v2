-- Renames events.season to events.series_season: it is the season of the event within its series,
-- and the shorter name was easy to mistake for a time of year. Values already entered are kept.
--
-- Deploy the events function (supabase/functions/events) right after this runs: it reads the new name.
--
-- Rollback:
--   alter table public.events rename column series_season to season;

alter table public.events rename column season to series_season;

comment on column public.events.series_season is 'Season of the event within its series, e.g. 2025/26; optional';

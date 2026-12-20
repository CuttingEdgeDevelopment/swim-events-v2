-- Season of an event inside its series (R6 step 3), e.g. "2025/26". Optional: the event page lists
-- "More from <series> <season>" with the events of the same series and season, and falls back to
-- the calendar year when no season is set. Nico fills it in the table editor; submissions don't have it.
--
-- Rollback:
--   alter table public.events drop column season;

alter table public.events
  add column season text check (char_length(season) between 4 and 20);

comment on column public.events.season is 'Edition of the series the event belongs to, e.g. 2025/26; optional';

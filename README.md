# Swim Events Calendar (v2)

A calendar of swimming competitions in Switzerland and abroad, with a countdown to each one. Visitors can search and
filter the events, add them to their calendar and share them; organisers can submit their own competitions. This is version 2, rebuilt on the
[Accessible Astro Starter](https://github.com/incluud/accessible-astro-starter) (barebones preset). Version 1 (Vue + Parcel)
lives in [CuttingEdgeDevelopment/swim-events](https://github.com/CuttingEdgeDevelopment/swim-events).

### Preview
<img src="src/assets/img/countdown-screenshot.png" alt="Swim Events Calendar in light mode on a desktop browser: a running event under Happening now, the search and country filters, and the upcoming list with Add to calendar and Share buttons." width="640">
<img src="src/assets/img/countdown-screenshot-mobile.png" alt="The same page on a phone." width="180">

<img src="src/assets/img/countdown-screenshot-dark.png" alt="The page in dark mode." width="640">

### Features
- **Countdowns:** the events running today under "Happening now", otherwise the next one under "Next up", then every
  upcoming event by month with the days to go. Past events are listed by year, 20 at a time (10 on phones).
- **Search and filters:** search by event, city or country, pick a time period (next 7 or 30 days, 3 months, or chosen
  dates), countries and, under Past, a year. Filters are kept in the URL (`?q=basel&when=30d&country=SUI&year=2025`), so a
  filtered list can be shared.
- **Add to calendar:** Apple, Google, Outlook, Yahoo or an `.ics` file, using
  [add-to-calendar-button](https://github.com/add2cal/add-to-calendar-button).
- **Favourites:** a heart on cards and event pages; a Favourites tab shows while there is one. Kept on the device
  only (`src/lib/favourites.ts`), finished events drop off after 30 days, and their pages are saved for offline use.
- **Share:** opens the device's share sheet, or a menu with Copy link, WhatsApp and Email. The message names the event,
  place, dates and days to go on separate lines, with a calendar call to action, and links to `/#event-123`.
- **Install as an app:** the site has a web app manifest (`public/site.webmanifest`). The About page explains how to
  add it on each device, and phones see a bar on the home page that offers it (`src/components/InstallBar.astro`;
  closed, it stays away for 7 days, 14 on iPhone, see `src/lib/install.ts`).
- **Works without a connection**: a service worker (`src/sw/sw.js`) keeps the home page, About, Privacy, Terms,
  Security, the event pages already opened and the last event list on the device. Pages still come from the network first. To switch it off again, set
  `OFFLINE=off` for a build and deploy: the new service worker deletes what was saved and removes itself
- **Submit an event:** organisers sign in with a one-time code sent by email (no password), submit competitions and see
  their status on the Account page.
- **About, Privacy and Terms** pages, light and dark mode, and accessible keyboard and screen reader support throughout.

### Technologies & Tools
Astro, [Preact](https://preactjs.com/) (the event list), Tailwind CSS, [Accessible Astro Components](https://github.com/incluud/accessible-astro-components), Supabase
(database, sign-in and Edge Functions), [add-to-calendar-button](https://github.com/add2cal/add-to-calendar-button),
[Resend](https://resend.com/) (emails), [Simple Analytics](https://www.simpleanalytics.com/?referral=bafov),
[Vitest](https://vitest.dev/) (unit tests)

### How it works
The page is static. The event list is a Preact island (`src/components/events/`) that Astro renders to HTML at build time from
the events in the Supabase `events` table (`src/lib/events-source.ts`), so the list is real HTML without JavaScript. In the browser
it loads the latest events, then works out each countdown from the visitor's local date (`src/lib/countdown.ts`). "Update
events" fetches them again. The same events are also published as feeds, `/events.json` and `/events.ics`, written at build
time by `src/pages/events.json.ts` and `events.ics.ts`. A scheduled workflow (`.github/workflows/rebuild.yml`) rebuilds the
site every night, so new events and events that ended move to the right list.

In short: the build writes the list as HTML (no JavaScript needed to read it), the island loads in the browser and *takes over*
the same markup (hydration), and from then on the browser keeps it current: today's date from the visitor's own clock, the
latest events from Supabase, filters and shared links from the URL. The embed (`/embed`, `src/components/embed/`) is a second, smaller
island that runs in the browser only, because its options are in the query string and the build cannot know them.
It shows the same card as the site, with names linking to the event pages. Its options are listed at the top of `src/pages/embed.astro`;
`look=psw` gives it ProSwimWorkouts' colours and fonts (`src/styles/embed-psw.scss`).

**Size limits.** `npm run test:size` (part of CI) fails when the JavaScript a page loads passes 150 KB gzip or its HTML
passes 100 KB gzip on a build with 1000 sample events; see `scripts/check-size.mjs`. Past that the list should get a "load
more" or paging instead of a bigger limit. Numbers from the Preact rewrite are in `docs/baseline.json`.

**Design values.** Colours, text sizes, spacing, corners and shadows are in `src/assets/scss/base/_tokens.scss`. To check
that a change to the styles looks as intended, take pictures before and after it and compare them:
`node scripts/screenshots.mjs take <dir>`, then `node scripts/screenshots.mjs compare <before> <after>`.

Each event has a `city` and a `country`: the Olympic (IOC) code, e.g. `SUI`, checked against the `countries` table.
Common mix-ups such as `MCO` for Monaco (`MON`) are corrected on save (`supabase/migrations/`). The same codes, names and flags are in `src/lib/countries.ts`; the round flags
in `public/flags/` are copied from [circle-flags](https://github.com/HatScripts/circle-flags) with `npm run flags`.

A shared link such as `/#event-123` opens the home page on that event: it clears filters that would hide it, switches to
the right tab, year and page, then scrolls to the event and outlines it for a moment (`reveal` in
`src/components/events/EventBrowser.tsx`). Link previews on WhatsApp, iMessage and others use one image for the whole site,
`src/assets/img/social-preview.png` (1200×630), set in `theme.config.ts`.

### Event submissions
Organisers submit events on `/submit`; each goes into the private `event_submissions` table, protected by row-level
security and checked by database rules (dates, how many submissions an account may have waiting or send per day, set in
`submission_limits`). To review, open `event_submissions` in the Supabase dashboard and set `status` to `approved`,
`rejected` or `spam`. Approving copies the event into `events`, so it shows on the next page load with no rebuild.

A database webhook on `event_submissions` calls the `notify-submission` Edge Function (`supabase/functions/`), which
emails the site owner about new submissions and the organiser about the decision, through Resend. It needs these Edge
Function secrets: `RESEND_API_KEY`, `NOTIFY_EMAIL` (where review emails go) and `WEBHOOK_SECRET` (sent by the webhook in
the `x-webhook-secret` header). The database rules are tested in `supabase/tests/database/`.

### Loading events
The site loads events from the `events` Edge Function, not from the table, which visitors can't read. The function only
answers swim-events.com, Netlify previews and localhost (`supabase/functions/events/origins.ts`), returns only the
fields the page shows, and limits requests per visitor by a hashed IP. The limit is set in the `settings` table:
`events_rate_limit` (requests per window, `0` switches it off) and `events_rate_window_minutes`. Deploy with
`supabase functions deploy events`; it needs no extra secrets.

### Getting started
Requires Node 24.19 or newer.

1. Create a `.env` file:
   ```
   PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   PUBLIC_SUPABASE_KEY=<publishable / anon key>
   ```
   Both are required; the build fails without them.
2. Run:

| Command           | Action                                      |
| :---------------- | :------------------------------------------ |
| `npm install`     | Installs dependencies                       |
| `npm run dev`     | Starts local dev server at `localhost:4321` |
| `npm run build`   | Builds the production site to `./dist/`     |
| `npm run preview` | Previews the build locally                  |
| `npm run lint`    | Checks the code with ESLint                 |
| `npm test`        | Runs the unit tests (Vitest)                |
| `npm run flags`   | Copies the country flags to `public/flags/` |
| `npm run test:a11y` | Scans the built pages with axe (run `npm run build` first) |
| `npm run test:offline` | Checks the built site without a connection (run `npm run build` first) |
| `npm run test:deps` | Fails on a dependency nothing references   |
| `npm run test:size` | Fails when the home page JavaScript or HTML gets too big (run `npm run build` first) |

### Deployment
Netlify builds the site using `netlify.toml`. Set `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_KEY` in the site's environment
variables.

#### Events check
`.github/workflows/events-check.yml` loads the events once a day (06:00 UTC) the same way the site does. When that fails,
it opens an "Events failed to load" issue assigned to the site owner, comments on it while the problem lasts, and closes it
once events load again. It needs the same `PUBLIC_SUPABASE_URL` and `PUBLIC_SUPABASE_KEY` as repository variables
(Settings → Secrets and variables → Actions → Variables). Run it by hand from the Actions tab to test.

#### Keeping dependencies up to date
- **Packages** (Astro, Tailwind CSS, Accessible Astro Components and the rest): Dependabot (`.github/dependabot.yml`) opens
  pull requests on the 1st and 15th of each month. Minor and patch updates come grouped (Astro, Tailwind, dev tools, everything else); each
  major update comes on its own, so read its upgrade guide before merging. New releases wait a few days (two weeks for
  majors) before they are proposed. Nothing merges automatically.
- **Checks**: `.github/workflows/ci.yml` installs exactly what `package-lock.json` lists, runs the linter (`npm run lint`), checks for unused dependencies (`npm run test:deps`), runs the unit tests (`npm test`), `astro check`, builds
  the site (with the sample events in `tests/fixtures/events.json` when no Supabase variables are set) and scans every built page for WCAG A/AA violations with axe (`npm run test:a11y`, light and dark mode) and checks the size limits of the home page (`npm run test:size`) on every pull request and push to `main`. Merge an update only when it is green, and look at the Netlify
  deploy preview for anything visual.
- **Accessible Astro Starter**: it is a template we copied, not a package, so Dependabot cannot update it.
  `.accessible-astro-starter-version` records the release we started from, and `.github/workflows/starter-check.yml`
  opens an issue on the 1st of each month when a newer release is out, with a link to the upstream changes to copy over.
- **Node**: `.nvmrc` sets the version for CI; keep `NODE_VERSION` in `netlify.toml` and `engines` in `package.json` in step
  with it.

#### Affiliate Disclosure
***Simple Analytics:*** they give me 50% of the first year's revenue. You as a new customer will get one month of extra trial.

[![Netlify Status](https://api.netlify.com/api/v1/badges/bd14356f-1b2f-4bf3-b608-f2d864e038f0/deploy-status)](https://app.netlify.com/projects/swim-events/deploys)

### License
MIT, see [LICENSE](LICENSE). Built on the Accessible Astro Starter by Incluud, also MIT
([LICENSE.accessible-astro-starter](LICENSE.accessible-astro-starter)). Flags from circle-flags by HatScripts, MIT
([public/flags/LICENSE](public/flags/LICENSE)).

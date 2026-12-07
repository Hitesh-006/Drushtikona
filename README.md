# Drushtikona

Drushtikona (ದೃಷ್ಟಿಕೋನ, "perspective") was called CivicTrack until December 2026. The repository, the npm package name and
two browser storage keys (`civictrack.language`, `civictrack.recovery`) keep the old name, so saved settings are not lost.

From reporting civic problems to understanding neighbourhood health.

**Status:** Close the loop (complaints, sharing, report cards) on top of Phase 9 and the ward and district map. Each issue page prepares a complaint for the official channel (WhatsApp, phone or portal, with checked numbers for Bengaluru and Karnataka) and lets residents record the complaint number in public, never with their name; issues and areas can be shared on WhatsApp as text or as an image; every ward and district has a public report card at /areas. Karnataka's 31 districts colour the map wherever wards are not loaded. Official ward boundaries (Greater Bengaluru, 369 wards) colour the map and give each ward its own Civic Health Index; admins manage roles in the app; residents can edit, withdraw or correct their reports. Phase 9 (neighbourhood and surveys): My neighbourhood shows a Civic Health Index worked out from public reports around your home place, with the formula on the page; moderators run short area surveys with anonymous totals. Earlier: Phase 8 (verified resolution). Residents report issues; moderators review them; neighbours support and comment on the public issue page. An issue is marked resolved only after neighbours confirm an "after" photo, problems that come back are linked to the earlier fix, and each issue has a public history including escalations recorded by moderators. See IMPLEMENTATION_PROGRESS.md.

## Run locally

Requires Node.js 22.22 or newer.

    npm install
    cp .env.example .env.local     # Windows PowerShell: Copy-Item .env.example .env.local
    npm run dev

The app runs without Supabase values and shows what is missing.

## Configure Supabase

1. Create a project at supabase.com (Free plan). For Indian users, pick the Mumbai region if offered.
2. In Project Settings > API Keys, copy the **publishable** key. Copy the project URL.
3. Put both in `.env.local`. Never use a secret or service_role key.
4. Restart `npm run dev`.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Development server |
| `npm run check` | Lint, unit tests, type check and production build |
| `npm run preview` | Serve the production build |

## UI components 

    shadcn/ui is initialised. Components are in src/components/ui

Review the diff (it edits `src/index.css`), then run `npm run check`.

## Database migrations

    npx supabase init                 # once; creates supabase/config.toml (commit it)
    npx supabase login
    npx supabase link --project-ref <your-project-ref>
    npx supabase@3.4.0 db push --remote --dry-run    # shows what will be applied
    npx supabase@3.4.0 db push --remote

Do not edit a migration after it has been pushed; add a new one.
If PostGIS was already enabled outside the `extensions` schema, the first migration fails:
disable it under Database > Extensions (only if nothing uses it) and push again.

## Map and place search (Geoapify)

1. Create a free account at geoapify.com, make a project and copy its API key.
2. Put it in `.env.local` as `VITE_GEOAPIFY_API_KEY=...` and restart `npm run dev`.
3. In the Geoapify dashboard, restrict the key to your site's allowed origins
   (`http://localhost:5173` for now; add your deployed address later).
   Anyone using the site can see this key, so the restriction is what protects your free quota.

The free plan gives about 3,000 credits a day. Search waits for a pause in typing, needs 3 letters
and caches results to save them. Map tiles are loaded from Geoapify with the required attribution.

## Trying the map with sample data

No issues exist until Phase 5. To see markers, add approved test issues in the Supabase SQL Editor
(delete them afterwards):

    insert into public.issues (category, title, location, severity, status)
    values ('pothole', 'Test pothole near Jayanagar', st_setsrid(st_makepoint(77.593, 12.925), 4326)::geography, 3, 'APPROVED');

## Authentication settings (Supabase dashboard)

- Authentication > URL Configuration: Site URL `http://localhost:5173`; add redirect URLs
  `http://localhost:5173/auth/callback` and `http://localhost:5173/reset-password`.
- Email provider: keep "Confirm email" on, set minimum password length to 8,
  and turn on "Secure password change" if offered.
- The built-in email service only reaches your Supabase team members, 2 emails per hour for the whole project.
  "Too many email requests" when registering means this limit. For real users, connect a free SMTP service
  (for example Brevo; check its current free plan) under Authentication > Emails > SMTP Settings, then raise
  "Rate limit for sending emails" under Authentication > Rate Limits.
- Authentication > Rate Limits > "Rate limit for sign-ups and sign-ins": 30 per 5 minutes per IP by default.
  10 is enough for real people and slows down scripted sign-ups; keep Turnstile on as well.

## Granting a role

Admins do this in the app: **Team and roles** in the sidebar. Enter the person's account email and pick
Moderator or Admin; remove a role with **Remove**. You cannot remove your own admin role.

The very first admin is made once with the server key (the app cannot do it, on purpose). Register and confirm
the account first, then in cmd (Supabase dashboard > Project Settings > API Keys for the secret key):

    set SUPABASE_URL=https://your-project.supabase.co
    set SUPABASE_SERVICE_ROLE_KEY=your-secret-key
    node scripts/make-admin.mjs you@example.com

Type the secret key only in your own terminal; never put it in a file in the repository. Running it twice is
harmless, and it is logged in `audit_logs` like every role change. After that, give everyone else their role in
the app. Sign out and in again to see **Moderation** and **Team and roles**. Moderators cannot review their own
reports, so test with a second account.

## Ward boundaries

The map and My neighbourhood use official ward boundaries where they are loaded. Bengaluru uses the
Greater Bengaluru Authority's final 369 wards (notified 19 Nov 2025), published as Public Domain on
OpenCity (data.opencity.in, dataset "GBA Wards Delimitation 2025", file "GBA Final Wards Map With Population - Dec 2025").
They are already in `supabase/migrations/20261210130000_gba2025_wards.sql`, with Kannada names. To load or update wards from a KML file:

    node scripts/import-wards.mjs path\to\wards.kml

It prints the fields it found and the first wards, refuses to write anything if a ward has no name or
shape, and otherwise writes a migration in `supabase/migrations/`. Then `npx supabase@3.4.0 db push --remote`.
Existing reports are linked to their wards automatically. Options: `--city`, `--state`, `--prefix`
(ward code prefix, default `GBA2025`), `--valid-from`, `--source`. Outside loaded wards the map colours districts.

## District boundaries

Outside wards the map colours whole districts. All 31 Karnataka districts are in
`supabase/migrations/20261211130000_karnataka_districts.sql` (Local Government Directory boundaries, CC0, from
github.com/ramSeraph/indian_admin_boundaries, with current names and Kannada names from `scripts/data/karnataka-districts.json`).
To add another state, download `LGD_Districts.geojsonl` from that repository's releases, write a names file like the
Karnataka one, and run:

    node scripts/import-districts.mjs path\to\LGD_Districts.geojsonl scripts\data\your-state.json

Then `npx supabase@3.4.0 db push --remote`. Outside loaded districts the map shows squares.

## Official complaint channels

The numbers and websites offered on issue pages are in the `authority_channels` table, loaded by
`supabase/migrations/20261212120000_close_the_loop.sql`. Each row has the page it was checked against
(`source_url`) and the date (`checked_on`). Channels apply to a city with wards (`scope = 'city'`, place = the
ward city, e.g. `Bengaluru`), a district (`scope = 'district'`, place = the district code, e.g. `KA-542`) or a state
(`scope = 'state'`), optionally only for some categories. To fix a number or add a city, write a new migration, for example:

    update public.authority_channels set value = '919480685700', checked_on = '2027-01-10',
      source_url = 'https://…' where scope = 'city' and place = 'Bengaluru' and kind = 'whatsapp';

Only add numbers you have checked on an official or news source, and keep the source link. Drushtikona never
sends complaints itself; residents send them and record the complaint number.

## Feedback and system status

Signed-in residents send feedback at /feedback; moderators answer it in the Moderation page, Feedback tab, and the
sender is notified. A "Not working? Tell us" link on each official complaint channel opens the form filled in with
that channel. /status is public: it checks the database, sign-in, photo storage and map pictures from the visitor's
browser, and shows how quickly reports are reviewed and when the nightly photo cleanup last ran. For checks when
nobody has the page open, a free outside monitor (for example UptimeRobot) can watch `/status` or your site address.

## Road stretches

Reports carry the name of the road they are on (filled in from the map on the report form; moderators can correct
it on the issue page). Reports on the same-named road within 250 m of each other form a stretch. Issue pages and
ward or district report cards show each stretch's reports, open problems, fixes, and repairs that did not last (the
stretch was reported again within a year of a fix). The 250 m distance and the one-year window are set in
`private.stretch_eps()` and `private.repair_window()` in `supabase/migrations/20261214120000_road_stretches.sql`.

## Nightly photo cleanup

Photos uploaded but never attached to a report or fix claim (for example, the tab was closed) are deleted
after a day by `.github/workflows/cleanup.yml` (each run is recorded and shown on /status), which runs `scripts/cleanup-orphans.mjs` every night.
It needs two repository secrets (GitHub > Settings > Secrets and variables > Actions):
`SUPABASE_URL` (your project URL) and `SUPABASE_SERVICE_ROLE_KEY` (Supabase > Project Settings > API keys,
the secret/service_role key). The key stays in GitHub; never put it in `.env` files or in the app.
Without the secrets the job does nothing and still succeeds. Run it by hand from the Actions tab
("Run workflow"), or locally with `--dry-run` to only count.

## Tests

    npm run check                       # lint, unit and permission tests, build
    npx playwright install chromium     # once
    npm run test:e2e                    # browser tests against a mocked Supabase

Check by hand after setup: register, confirm by email, log in, reload, edit profile,
log out, resend confirmation, reset password. Open email links in the same browser.

### Checking the real project

The browser tests use a fake back end. To check the real hosted project the way a stranger would see it
(read-only, with the public key from `.env.local`):

    npm run smoke

It checks that the website key is the publishable one, sign-in and the database answer, private tables cannot be read,
visitors see only photos of public reports, actions that need an account, a moderator or the server key are refused, and wards,
districts and complaint channels are loaded. Run it after every `db push` and before sharing the site.

### Hourly live check

`.github/workflows/smoke.yml` runs the same checks every hour from GitHub and, if you allow it, records each
result so /status shows an uptime history. Add repository secrets (GitHub > Settings > Secrets and variables >
Actions): `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` (the public key from `.env.local`) and, to record results,
`SUPABASE_SERVICE_ROLE_KEY` (the same secret the nightly cleanup uses). Without the first two the job does nothing.
Start it once by hand (Actions > Hourly live check > Run workflow). GitHub turns off scheduled workflows after
60 days without commits; re-enable it from the Actions tab if that happens. The hourly request also stops a free
Supabase project from pausing after a week without visitors.

### Keys never go in git

`.env.local` holds your keys and stays on your computer; `.gitignore` excludes it. `npm run check` (and CI) fails if
any `.env` file other than `.env.example` is tracked. If that happens: `git rm --cached .env.local`, commit and push
(the file stays on your computer). Share keys privately, never through GitHub, and never create files on the GitHub
website.

## Deployment

The site is static files (`dist/`) served by Cloudflare Workers (free plan), built from GitHub on every push to
`main`. There is no server code; the database, sign-in and photos stay in Supabase. In these steps,
`<site>` means your live address, for example `https://drushtikona.<your-subdomain>.workers.dev`.

What the repository already does:
- `wrangler.jsonc` serves `dist/` and sends the app for page addresses such as `/wards/W-150`, so links and refreshes work.
- The build writes `dist/_headers` (from `src/lib/securityHeaders.ts`): a Content-Security-Policy that allows scripts
  only from the site and Cloudflare's bot check, and connections only to your Supabase project and Geoapify; it also
  stops other sites from framing Drushtikona. The browser tests run against a production build with these headers
  and fail on anything the policy blocks.

### 1. Before the first deploy

- `npm run check` and `npm run test:e2e` pass, and `npm run smoke` passes against your project.
- `.env.local` is not in git (`npm run check` fails if it is).
- Both of you have pulled the same `main`.

### 2. Create the site on Cloudflare

1. Sign up at cloudflare.com (free). Dashboard > **Workers & Pages** > **Create application** > **Import a repository**,
   connect GitHub and choose `Hitesh-006/Drushtikona`.
2. Project name `drushtikona`. Build command `npm run build`. Deploy command: leave `npx wrangler deploy`.
3. Under **Build variables** (Advanced settings) add the same public values as your `.env.local`:
   `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_GEOAPIFY_API_KEY`, and `VITE_TURNSTILE_SITE_KEY` if you
   use Turnstile. **Never** add the service-role key here: everything in a `VITE_` variable is sent to browsers (the
   build stops if it sees one).
4. **Deploy**. When it finishes, the dashboard shows `<site>`. Every push to `main` deploys again; a failed build
   leaves the previous version online.

Changing a build variable needs a new build: Deployments > retry, or push a commit.

### 3. Point Supabase, Geoapify and Turnstile at the live address

- Supabase > Authentication > URL Configuration: set **Site URL** to `<site>` and add the redirect URLs
  `<site>/auth/callback` and `<site>/reset-password`. Keep the `http://localhost:5173` ones for development.
  Without this, confirmation and password-reset emails link to localhost.
- Supabase > Authentication > Emails > SMTP Settings: connect a free SMTP service (see "Authentication settings").
  The built-in sender only reaches your own team, 2 emails an hour, so strangers could not confirm their accounts.
- Geoapify dashboard: add `<site>` to the key's allowed origins.
- Cloudflare Turnstile (if used): add the site's hostname to the widget.

### 4. Check the live site

1. Add `SITE_URL=<site>` to `.env.local` and run `npm run smoke`. The extra check opens a page address on the live
   site and confirms the app, the security policy (with your database in it) and the framing protection are there.
2. GitHub > Settings > Secrets and variables > Actions > **Variables**: add `SITE_URL` = `<site>`. The hourly live check
   then checks the website too.
3. By hand, in a private window: register with a new email and a place chosen from the list, confirm the email,
   log in, report an issue with a photo, approve it as a moderator, open its page, share it, and refresh on that
   page. Then try "Forgot password". Look at /status.
4. Make yourself admin on the live project if you have not (`npm run make-admin`, see "Granting a role").

### Undoing a bad release

Cloudflare dashboard > your Worker > **Deployments**: choose the previous version and roll back. Database
migrations are not undone this way; fix them with a new migration.

### Custom domain (optional)

A `.workers.dev` address is free. A domain of your own costs money each year, so it is not part of the plan.
If you add one later, repeat step 3 with the new address.

## Reporting issues and photos (Phase 5)

Keep Supabase's anonymous sign-ins turned off. Reports are sent through the `submit_issue` database function, never by writing to the table. They
start as `PENDING_REVIEW`, are visible only to their author, and are limited to 5 per day and 10
waiting for review. Photos are resized in the browser (which also removes GPS data) and stored in
the private `issue-images` bucket. The migration creates the bucket; no dashboard steps are needed.

To approve a report by hand until Phase 6 (Supabase dashboard > SQL editor):

    update public.issues set status = 'APPROVED' where id = '<report id>';

## Optional: Cloudflare Turnstile (bot check)

Without it the app works as before. To switch it on:

1. Cloudflare dashboard > Turnstile > Add widget. Add `localhost` and your deployed host. Choose "Managed".
2. Put the **site key** in `.env.local` as `VITE_TURNSTILE_SITE_KEY=...`.
3. Supabase dashboard > Authentication > Attack Protection > enable CAPTCHA, provider Turnstile, and
   paste the **secret key** there. The secret never goes in this repository or in `.env` files.

Turn on both together: if only Supabase enforces it, sign-in forms cannot succeed.


## Languages

Drushtikona is available in English, Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi and Bengali. The language picker is in the header (public pages) and the sidebar (signed-in pages). The choice is remembered in the browser; otherwise the browser's language is used, then English.

**Translation status.** English is the source. The other seven were written by an AI model and have **not** been checked by native speakers, so the app shows a notice on those languages. Before a public launch, have a native speaker go through each file in `src/i18n/locales/` and then set `reviewed: true` for that language in `src/i18n/languages.ts` (this removes the notice).

**Adding or fixing wording.** All screen text lives in `src/i18n/locales/<code>.json`. Edit `en.json` first, then the other files. `npm test` fails if any language is missing a key, has an empty string, or changes a `{{placeholder}}` or `<tag>`, and if code uses a key that English does not define.

**Adding a language.** Add `<code>.json` (same keys as `en.json`), add an entry to `languages` in `src/i18n/languages.ts` (with a Noto Sans font from `@fontsource-variable/...` for non-Latin scripts) and add the code to `LanguageCode`. The tests then check it automatically.

Numbers and dates use Latin digits in every language so coordinates and counts stay unambiguous.

# Implementation progress

## Phase 1 — Foundation (complete)

- [x] Vite, React, TypeScript (strict)
- [x] Tailwind CSS, folder structure, routing
- [x] Environment validation and Supabase client
- [x] Unit tests, lint, production build
- [x] shadcn/ui initialised
- [x] GitHub repository created, CI passing
- [x] Connection to the Supabase project verified

## Phase 2 — Database and authentication (complete)

- [x] Migration: PostGIS, localities, profiles, roles, audit log, Row Level Security
- [x] Register, log in, log out, email verification, password reset, protected routes, profile
- [x] Permission, unit and browser tests
- [x] Migration applied to the hosted project
- [x] Email flows checked against the hosted project

## Phase 3 — Main UI (complete)

- [x] Design system: deep-green theme, Public Sans font (self-hosted)
- [x] Landing page (no invented statistics; the road history is labelled as an example)
- [x] Public layout and signed-in app shell with phone menu
- [x] Dashboard using real profile data; other sections show honest empty states
- [x] Placeholder pages for unbuilt sections, each naming its phase
- [x] Route-level code splitting and vendor chunks (no bundle-size warning)
- [x] Browser tests at 320, 375, 768 and 1280 px; automated accessibility scan (axe)
- [x] Your visual review on a real phone

## Phase 4 — Locality search and maps (complete)

- [x] Migration: home place on profiles, issues table (approved issues only are public), bounds and nearby queries
- [x] Geoapify place search (delayed, cached, validated) and map tiles with attribution
- [x] Leaflet map with issue markers, category and severity filters, detail panel and an accessible list of issues in view
- [x] Save a searched place as your home locality; dashboard shows real nearby issues
- [x] Database, unit and browser tests
- [x] Migration applied to the hosted project
- [x] Search and map checked with your real Geoapify key

## Phase 5 — Issue reporting (complete)

- [x] Migration: `issue_images`, private `issue-images` bucket (2 MB, JPEG/PNG/WebP), storage policies, `submit_issue`, `my_issues`
- [x] Reports always start `PENDING_REVIEW`; direct inserts stay denied; limits of 5 a day, 10 pending, 4 photos, 30 uploads a day
- [x] Report form with validation, map pin (click, drag), place search, current location and typed coordinates
- [x] Photo resize and EXIF/GPS removal in the browser, file-signature check, preview and removal
- [x] My reports page and dashboard section with real data and honest empty and error states
- [x] Optional Cloudflare Turnstile on register, login, resend and password reset
- [x] Database tests with deliberate-break checks, unit tests, browser tests and accessibility scans
- [x] Migration applied to the hosted project and a real report, photo and approval checked by you

## Languages (added after Phase 5)

- [x] i18next with lazy-loaded language files; English, Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali
- [x] Language picker, saved choice, `<html lang>`, per-script fonts loaded on demand
- [x] Completeness tests (same keys, placeholders and tags in every language; every key used in code exists)
- [x] Browser tests for switching, persistence and no horizontal overflow in each language
- [x] Native-speaker review of the seven non-English files (they are AI-written; the app says so on screen)

## Phase 6 — Moderation (complete)

- [x] `moderate_issue()` is the only way a report leaves pending review: approve (with category/severity correction) or reject with a reason shown to the reporter
- [x] Reports decided once only (row lock); moderators cannot judge their own reports
- [x] Queue with photos, reporter history, landmark note and location link; reports rated 4–5 shown first
- [x] Duplicate check: public reports within 150 m; a rejected duplicate links to its original (must be public and within 500 m)
- [x] Every decision written to `audit_logs`; recent-decisions tab
- [x] Reporters see the moderator's note and duplicate notice on My reports
- [x] Moderation link shown only to moderators and admins; the database checks the role on every call
- [x] 12 database tests, 7 deliberate-break checks caught; 6 browser tests; all 8 languages
- [x] Migration applied to the hosted project; approve and reject checked by you with two accounts

## Phase 7 — Community participation (complete)

- [x] Public issue page `/issues/:id` with photos, status and comments; reporter identity never shown
- [x] Supports: one per account, can be withdrawn, not on your own report, 100 a day
- [x] Comments: 2–1000 characters, 20 a day, authors delete their own; author display name shown
- [x] Flagging comments (four reasons); moderators hide or keep them in a "Flagged comments" tab; logged in `audit_logs`
- [x] In-app notifications from database triggers: report approved/rejected, new comments on your report, your comment hidden; unread badge in the sidebar
- [x] Contribution counts and five badges on the profile, from verified work only
- [x] 14 database tests, 12 deliberate-break checks caught; 7 browser tests; all 8 languages
- [x] Migration applied to the hosted project; checked by you with two accounts

## Phase 8 — Verified resolution, recurrence and escalation history (complete)

- [x] Any signed-in resident can mark an open issue as fixed with 1–4 "after" photos (5 claims a day; a week's wait after a claim on that issue is turned down)
- [x] Neighbours answer "fixed / still there": 3 confirmations resolve it (1 when the reporter or a moderator made the claim), with no more than half as many "still there"; the reporter's answer settles it; 3 "still there" send it back to its previous status
- [x] Moderators can confirm, dispute or remove a claim with a public reason; removing hides its photos
- [x] Moderators record "work started" and escalations (authority and complaint number). Drushtikona does not contact any authority itself
- [x] Recurrence: a report approved within 50 m of a same-category issue resolved in the last year becomes RECURRING and both issues link to each other; such a report cannot be rejected as a duplicate of the fixed one
- [x] Public history on each issue page (people shown only by role), days open, overdue after 30 days, times the problem came back; "Report it again" opens the report form at the same spot
- [x] Moderation "Follow-up" tab: open issues, longest without action first
- [x] Six new notification types for the reporter and supporters; two new badges (Fix spotter, Trusted verifier)
- [x] 14 database tests, 20 deliberate-break checks caught; 10 browser tests; all 8 languages
- [x] Migration applied to the hosted project; checked by you with three accounts

## Phase 9 — My neighbourhood and surveys (complete)

- [x] My neighbourhood page for a 0.5 / 1 / 2 / 5 km circle around your home place
- [x] Civic Health Index (0–100) from public issues of the last 180 days: fix rate 40 %, fix speed 20 %, backlog 25 %, problems not coming back 15 %; parts with no data are left out; no score below 5 published issues; the formula is explained on the page
- [x] Six-month chart of issues published and fixes confirmed, with a table view; open issues by category; issues waiting longest
- [x] Surveys: moderators create up to 5 questions (rating 1–5 or one choice) for a circle, open 1–60 days, and can close early (10 new surveys a day)
- [x] Residents whose home place is inside answer once; every question required; answers stored without the person's id
- [x] Results only as totals, only after 5 answers, only to people who answered (or after closing) and moderators
- [x] "Supported by 1 resident" wording fixed
- [x] 12 database tests, 18 deliberate-break checks caught; 6 browser tests; unit tests for survey drafts; all 8 languages
- [x] Migration applied to the hosted project; checked by you

## Map: coloured areas when zoomed out (complete)

- [x] Below street zoom (13), the map shows a grid of areas instead of pins; each cell is about 46 px at every zoom (1° at zoom 6, halving per level), so Karnataka-wide views work (minimum zoom 6)
- [x] Counted in the database over every public report (`area_grid`), so the zoomed-out view is never cut off at 300 rows
- [x] Colour = share of reported problems fixed (open, plus fixes confirmed in the last year), with the Civic Health Index bands; fewer than 3 reports is faint grey, and places with no reports stay uncoloured
- [x] Colours are blended into the map ("multiply"), so place names stay readable; hover shows the counts
- [x] Tapping an area, or a button in the "Most open problems" list beside the map, zooms in until individual reports appear
- [x] Category and severity filters apply to the areas too; legend explains the colours
- [x] 3 database tests, 5 deliberate-break checks caught; 2 new browser tests, 5 updated
- [x] Migration applied to the hosted project; checked by you

## Wards and account tools (complete)

- [x] `wards` table with official boundaries; every report is linked to the ward containing its pin (trigger), existing reports re-linked when wards load
- [x] Importer `scripts/import-wards.mjs` turns an official KML into a migration, checking names and shapes first
- [x] Greater Bengaluru 369-ward data (Dec 2025 names, Kannada names included) loaded by migration `20261210130000_gba2025_wards.sql`; all 369 shapes valid, 716 km² in total; ward numbers restart in each corporation, so codes include the corporation (for example `GBA2025-Central-25`)
- [x] Ward and corporation names shown in Kannada when the app is in Kannada
- [x] Lint warnings cleared (0 warnings)
- [x] Map from zoom 10: wards coloured by share fixed (same bands), with names in the hover and in the "Most open problems" list; squares only for reports outside loaded wards, so nothing is counted twice; ward borders at street level
- [x] My neighbourhood: "My ward" is the default when the home place is in a ward, with the ward's own Civic Health Index and trend (same formula as circles)
- [x] Team and roles page for admins: grant by account email, remove; own admin role protected; logged
- [x] Authors can edit a pending report, withdraw a pending or rejected report (photos deleted), and correct a rejected report and send it back (twice at most, not duplicates)
- [x] Nightly cleanup of photos never attached (GitHub Actions + Storage API, server key kept in GitHub secrets)
- [x] Landmark note suggested from the map pin (Geoapify reverse geocoding), never overwriting typed text
- [x] Supabase sign-up and email limits documented in the README
- [x] 11 database tests, 13 deliberate-break checks caught; 3 script tests; 8 browser tests; all 8 languages
- [x] Migrations applied to the hosted project; checked by you

## Map: districts where there are no wards (complete)

- [x] `districts` table with official boundaries for all 31 Karnataka districts (LGD, CC0, via github.com/ramSeraph/indian_admin_boundaries), current names (Bengaluru South for Ramanagara since 23 May 2025) and Kannada names; 191 797 km² in total, all shapes valid
- [x] Every report is linked to its district (trigger); existing reports re-linked when districts load
- [x] Map below street level: wards are coloured where loaded (from zoom 10), the rest of each district around them is coloured as one area, and squares remain only outside loaded districts; nothing is counted twice
- [x] Zoomed out past zoom 10, whole districts are coloured and listed ("Districts in view")
- [x] Importer `scripts/import-districts.mjs` (LGD file + names list in `scripts/data/`), so other states can be added the same way
- [x] 4 database tests, 2 deliberate-break checks caught; 2 browser tests; all 8 languages
- [x] Migrations applied to the hosted project; checked by you

## Close the loop: complaints, sharing and report cards (complete)

- [x] Issue page "Take it to the authority": a ready complaint (category, ward or district, location with map link, details, days open, supporters, link to photos), editable, in English or Kannada (or the app's language), copied or opened straight in WhatsApp or email
- [x] Official channels for the place and category, each with the date checked and its source: GBA WhatsApp 94806 85700 and 1533, BWSSB WhatsApp 87622 28888 and 1916 (water and sewage), Janaspandana portal and 1902 for all of Karnataka; the Sahaaya app is left out because it was pulled from app stores
- [x] Residents record complaints they filed (authority, complaint number, date); shown in public by role only; the filer says what the authority did (taken up, says fixed, turned down); "days without an answer"; when the authority says fixed but neighbours have not confirmed, the page says so and points to the after-photo check
- [x] Complaints appear in the public history; followers are told when a complaint is filed or answered; filer or moderator can remove a record (moderator removals logged); 10 a day per person; no duplicates per authority
- [x] Share on WhatsApp (ready text with link), copy link, and a 1080 × 1080 image card drawn in the browser (photo, status, days open, supporters, complaints), shared through the phone's share sheet or saved
- [x] Public report cards for all 369 wards and 31 districts (/wards/…, /districts/…): Civic Health Index, trend, open problems, and how complaints went (filed, answered, no answer after 30 days, closed by the authority while still open), with a share image
- [x] Report cards page (/areas): where official areas and checked channels exist, and search by name (English or Kannada) or ward number
- [x] Fixed: map tooltips and pin text used the placeholder name `lng`, which i18next treats as a language switch, so they always showed in English; renamed, with a test that forbids reserved names
- [x] 6 database tests, 12 deliberate-break checks caught; 15 unit tests; 9 browser tests with accessibility scans; all 8 languages
- [x] Migration applied to the hosted project; checked by you

## Rename to Drushtikona (complete)

- [x] Name shown everywhere: header logo, page title, link previews, share images, complaint messages, all 8 languages (written in Latin letters in every language, so it reads as a name and is spelled one way)
- [x] Unchanged on purpose: repository, npm package name, database, and the browser storage keys (saved language and password-reset state keep working)
- [x] Checked by you

## Phase 11 — Feedback and system status (complete)

- [x] Feedback page for signed-in residents: what it is about (broken, idea, wrong complaint number, wrong map information, add my city, other), message, own feedback with moderators' answers; private to the sender and moderators; 5 a day
- [x] "Not working? Tell us" on each official channel on issue pages opens the form already filled in with that channel, the issue and the page; works after logging in too
- [x] Moderators' Feedback tab: new, planned, done, not planned; the reported channel with its source and check date; answer and status change; the sender gets a notification; logged
- [x] Links in feedback are limited to paths on this site (never `//…`, which browsers read as another site), checked in the database and the app
- [x] System status page (public): live checks from the browser for reports data, sign-in, photo storage and map pictures with response times; the version's build date; how reports are handled (waiting for review, longest wait, typical review time, published in 7 days, fixed in 30 days); when the nightly photo cleanup last ran and whether it worked
- [x] The nightly cleanup records each run (server key only); a failure to record never hides the job's own result
- [x] 3 database tests, 9 deliberate-break checks caught; 6 unit tests; 7 browser tests with accessibility scans; all 8 languages
- [x] Migration applied to the hosted project; checked by you

## Phase 10 — Road-stretch analysis (complete)

- [x] Each report can carry the road it is on: the report form fills it in from the same address lookup it already makes for the landmark (no extra map requests), never overwriting what the resident typed; residents can correct it before sending
- [x] Moderators add or correct the road of any report from the issue page (logged); older reports without a road can be filled in this way
- [x] Spellings of one road are matched ("5th Main Rd." = "5th main road")
- [x] Road stretches: reports on the same-named road within 250 m of each other (DBSCAN in PostGIS), counted per stretch: reports, open, fixed, recurrences, length, and repairs that did not last (a fix followed by a new report on the stretch within a year)
- [x] Issue pages show the road and its stretch; ward and district report cards list stretches with two or more reports, failed repairs first, with each report linked; the report card's WhatsApp text names the road whose repairs failed most
- [x] Nothing in reporting, review or recurrence linking changed; road analysis only reads public reports
- [x] 4 database tests, 10 deliberate-break checks caught; 2 unit tests; 6 browser tests with an accessibility scan; all 8 languages
- [x] Migration applied to the hosted project; checked by you

## Maintenance tools (complete)

- [x] `node scripts/make-admin.mjs you@example.com` makes the first admin with the server key (no SQL); service role only, logged, harmless to repeat
- [x] `npm run smoke` checks the real hosted project read-only: publishable key in use, services answer, 22 private tables closed to visitors, and every photo a visitor can see belongs to a public report, 10 protected actions refused, boundaries and channels loaded
- [x] 1 database test, 2 deliberate-break checks caught; 6 unit tests
- [x] Migration applied; `npm run smoke` passes against the hosted project

## Dark mode (awaiting live verification)

- [x] Light / dark switch in the header, remembered on this device (added by Arun Kumar)
- [x] Status colours, notices, chips, health scores and the WhatsApp button have dark versions, so text stays readable
- [x] 17 browser tests scan every page in dark mode, signed out and signed in, with the same accessibility rules as light mode
- [ ] Checked by you

## Before deployment: hourly live check and key guard (awaiting live verification)

- [x] `.github/workflows/smoke.yml` runs `npm run smoke`'s checks every hour from GitHub, with the public key only
- [x] With the server key as a repository secret, each run is recorded; /status shows the last check and how many of the last 7 days' checks passed
- [x] The hourly request also keeps a free Supabase project from pausing for inactivity
- [x] `npm run check` (and so CI) fails if any `.env` file other than `.env.example` is tracked by git
- [x] 1 database test (1 deliberate break caught), 3 unit tests, 3 browser tests; all 8 languages
- [ ] Migration applied, secrets added, "Run workflow" passes, /status shows the run

## Home locality from the list (awaiting live verification)

- [x] Registration asks residents to choose their locality from place search, so the name and the point on the map match; typing it is still possible when the search cannot find it or is down
- [x] The chosen place is saved with the account when the email is confirmed (checked in the database; bad values are dropped)
- [x] The profile shows whether the home locality is on the map, lets residents choose a new one from the list or remove it; saving the display name no longer touches it
- [x] Without a place-search key, the typed field is used as before
- [x] 8 database tests (1 deliberate break caught), 4 browser tests; all 8 languages
- [ ] Migration applied; register with a place chosen, confirm the email, the dashboard shows nearby issues

## Phase 12: Deployment (awaiting live verification)

- [x] Cloudflare Workers static assets (free): `wrangler.jsonc`; page addresses get the app (checked in Cloudflare's local runtime)
- [x] Security headers generated at build time into `dist/_headers`: Content-Security-Policy, framing protection, nosniff, referrer and permissions policies, long caching for hashed files
- [x] The dark-mode theme script moved from inline to `/theme.js`, so the policy can forbid inline scripts
- [x] Browser tests run a production build with these headers (7 spec files and the bot check); any blocked request fails a test (they found two real gaps, inline map styles and the status page's tile check, now allowed; 1 deliberate break caught)
- [x] `npm run smoke` and the hourly check also check the live site when `SITE_URL` is set: deep link served, policy present and pointing at this database, framing protection
- [x] README: step-by-step deployment, Supabase redirect URLs, SMTP, key restrictions, roll back
- [x] 3 unit tests for the headers, 7 for the live-site check, 3 browser tests for the production build
- [ ] Site created on Cloudflare, Supabase URLs and SMTP set, `npm run smoke` with `SITE_URL` passes, manual pass done

## Known limitations

- Wards are loaded only for Greater Bengaluru and districts only for Karnataka; elsewhere the neighbourhood is a circle and the map uses squares. District shapes are simplified (about 20 m), so a pin right on a district border can be counted in the neighbouring district. Survey eligibility uses the home place people enter; it cannot be verified.
- The Civic Health Index measures how reported problems get fixed, not how many problems exist; areas with few Drushtikona users show "not enough reports".
- "After" photos are public as soon as a claim is made, before anyone checks them; moderators can remove a claim and its photos. Location of a claim photo is not verified (EXIF is stripped for privacy).
- Recurrence linking still uses distance and category (50 m, one year). Road stretches use road names from the map lookup, which can be missing or imprecise at junctions; reports without a road name are left out of road analysis, and moderators can add names.
- Complaints are filed by residents through official channels and recorded here by hand; Drushtikona has no connection to Sahaaya, Janaspandana or other systems and cannot check complaint numbers or statuses. Official numbers change; they are checked by hand and dated.
- Link previews on WhatsApp show the site's general title, not each issue, because the app is a single-page site without a server to build per-page previews; the share image carries the details instead.
- Automated sign-ups are slowed by Turnstile and by Supabase Auth rate limits, which are dashboard settings (see README, "Authentication settings"); they are not in the repository.
- Unattached photos still count toward the 30 uploads a day until the nightly cleanup removes them; there is no per-user byte quota yet.
- The landmark note is not shown publicly; only the reporter and moderators see it.
- A home locality typed instead of chosen (when the search cannot find it) has no point on the map until the resident chooses it from the list in their profile.
- Browser tests mock Supabase and Geoapify; the security headers are tested on a local production build, and on the live site only by `npm run smoke` with `SITE_URL`. `npm run smoke` checks the real hosted project (read-only, public key); sign-in, email and uploads are still checked by hand.
- The hourly outside check runs on GitHub's schedule, which can start runs late and stops scheduled runs after 60 days with no commits to the repository (re-enable it from the Actions tab). It checks that the services answer and stay locked down, not every page.

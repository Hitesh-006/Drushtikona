# Security

## In place

- Secrets: `.env` files are ignored; secret/service-role keys are rejected.
- Row Level Security on every application table, with explicit minimal grants (tested).
- Roles are stored apart from profiles; users cannot write them (tested).
- Role changes are audited; API roles and the server key cannot edit the log.
- Sign-up metadata is bounded and never used for authorisation. A home place in it is checked (numbers in range, a
  place reference, both coordinates) and dropped if malformed; it is the same data the resident may set on their
  own profile, and only the street-free area is kept.
- Email confirmation and password reset use the PKCE flow.
- Post-login redirects are limited to in-app paths.

- Public issues expose no reporter: `reporter_id` has no grant for visitors or residents.
- Residents cannot insert, edit or delete issue rows. They send reports through `submit_issue`, which forces
  `PENDING_REVIEW` and the caller as reporter (tested).
- A pending report is visible only to its author, through `my_issues` (tested).
- Report limits (5 per 24 h, 10 pending, 4 photos, 30 uploads per 24 h) are enforced in the database, one user at a time under a lock (tested).
- Photos live in a private bucket with opaque random paths (no user id, because approved photos are public), owned via the uploader's token, with a fixed name pattern, size and type limit.
  They become readable by others only after the report is public, and an attached photo cannot be deleted by its uploader (tested).
- Photos are re-drawn in the browser, which removes EXIF data such as GPS position. This is not a server guarantee:
  someone calling the API directly can upload any JPEG, PNG or WebP within the limits.
- Optional Turnstile check on sign-up, login, resend and password reset; the secret key stays in Supabase.
- The Geoapify key is a browser key by design. Restrict it to your site's origins; treat it as public.
- Search results are validated before use; invalid ones are dropped.

## Limits

- Phase 5 review found and fixed: reporter id inside photo paths, an upload-count race, and anonymous-auth accounts.
  Still open and documented: upload then delete can churn bandwidth within the daily cap; unattached photos need a
  cleanup job; a user can copy another person's already-public photo into their own report (moderators should check);
  keep Supabase "anonymous sign-ins" switched off.
- Moderation (Phase 6): no role has UPDATE rights on `issues`; decisions go through `moderate_issue()`, which checks the
  role, locks the row, refuses already-decided reports and the moderator's own reports, requires a reason to reject,
  and logs every decision. Moderators see reporter display names and landmark notes, never emails. Moderators can read
  photos of any attached report through signed links; ordinary users still cannot see pending photos.
- Community (Phase 7): supports, comments, flags and notifications are not readable or writable through the table API.
  All access is through functions that check sign-in (anonymous-auth accounts refused), that the issue is public,
  ownership and daily limits. Notifications are created only by database triggers. Comment authors are shown by display
  name; reporters are never identified on the public issue page (only a "Reporter" label on their own comments).
- Verified resolution (Phase 8): claims, votes and timeline events are not readable or writable through the table API.
  Claims need a real signed-in account and 1–4 of the caller's own unused uploads; the claimant cannot answer their own
  claim; claims (5 a day) and answers (100 a day) are limited; the issue row is locked while a claim or answer is
  processed. Status changes to IN_PROGRESS, RESOLUTION_PENDING_VERIFICATION and RESOLVED happen only inside these
  functions. The public history shows a role (reporter, resident, moderator), never a person. Removed claims stop their
  photos being readable. Moderator actions are written to `audit_logs`.
- Neighbourhood and surveys (Phase 9): area figures are aggregates of public issues only, for fixed radii.
  Survey tables are closed to the API roles. Only moderators create or close surveys (logged in `audit_logs`). Answers
  are stored in a table with no user id or time; a separate table records who answered, only to prevent double answers.
  Results are totals, released only after 5 answers. A resident's home place is never shown to others.
- Road names: a reporter can set the road only on their own report while it waits for review; moderators can change
  any (logged in the audit log). Road analysis reads public reports only, so pending and rejected reports never
  appear in a stretch.
- The first admin is made with `scripts/make-admin.mjs` and the server key, typed in the owner's terminal; the
  function behind it cannot be called with the public or signed-in keys. `npm run smoke` checks from outside, with
  the public key, that private tables and protected actions stay closed and that every photo a visitor can see belongs to
  a public report (Supabase lets anyone who may view a photo also list it, so public photos are listable; their
  folder names are random, not user ids).
- Feedback is private to the sender and moderators; it goes through `submit_feedback` (sign-in, format, 5 a day) and
  is read only through `my_feedback` / `feedback_queue`. Page links in feedback are limited to paths on this site,
  so a moderator never gets a link to another website. Job runs are recorded only with the server key; the status
  page shows counts, never personal data. Status checks run in the visitor's browser with the public key only. The hourly GitHub check also uses
  the public key for every check; the server key (a repository secret) is used only to record pass/fail and the
  names of failed checks.
- Keys in git: `npm run check` and CI fail if any `.env` file other than `.env.example` is tracked.
- Response headers (deployed site): a Content-Security-Policy that allows scripts only from the site itself and
  Cloudflare Turnstile (no inline or injected scripts), connections only to the configured Supabase project and
  Geoapify, images also from map tiles and signed photo URLs, and no framing (`frame-ancestors 'none'`,
  `X-Frame-Options: DENY`); plus `nosniff`, a strict referrer policy and a permissions policy that only allows
  location. Inline styles are allowed because Leaflet uses them; styles cannot run code. The policy is generated
  from `VITE_SUPABASE_URL` (origin only) by `src/lib/securityHeaders.ts`, and the production browser tests fail on
  any request it blocks.
- Build variables on Cloudflare hold only public `VITE_` values; the service-role key exists only in GitHub
  Actions secrets and on the maintainer's computer.
- Complaints: Drushtikona never contacts an authority. Complaint records are written only through
  `record_complaint` / `update_complaint` / `remove_complaint`, which check sign-in, ownership, issue status, input
  format and a daily limit in the database. The person who filed is never exposed (only "a resident", "the reporter"
  or "a moderator"). Official channels are written only by migrations, each with its source and check date. Share
  images are drawn in the browser from public data on the page; nothing is uploaded.
- Districts: district data and links are written only by migrations and a trigger; the table is closed to the API roles and read only through `district_outlines` / `district_stats`, which return public counts of approved reports.
- Wards and account tools: ward data and links are written only by migrations and a trigger. Role changes go
  through `grant_role` / `revoke_role` (admins only; own admin role cannot be removed) and are logged by the
  existing trigger; `staff_list` shows emails to admins only. Report editing and withdrawal check ownership and
  status in the database; withdrawal deletes the issue, then the owner deletes the now-unattached photos.
  `orphan_photos` is executable only with the server key, used by the nightly GitHub Actions job; the key is a
  GitHub secret and never reaches the browser.
- Signed photo links last 10 minutes.

- Route guards and the reset-page check are interface behaviour. The database and Supabase Auth
  are the enforcement points; a signed-in session can call the password API directly.
- Permission tests use a local stand-in for Supabase, not the hosted project.
- Project owners can bypass these rules from the dashboard.

- A home place comes from the browser's search result. A resident could submit a forged place, which
  only affects their own private profile. Verified localities and wards are separate, later data.

## Not yet in place

Abuse reporting, orphan-upload cleanup, server-side image inspection and account deletion. Turnstile is optional until you turn it on.
Do not open public registration yet.

# API documentation

No custom APIs. The app uses Supabase's client library:

- Auth: sign up, sign in, sign out, resend confirmation, password reset and update. Sign-up details:
  `display_name`, `home_locality_text`, and for a place chosen from search `home_place_ref`, `home_lat`, `home_lng`
  (numbers), `home_city`, `home_country_code`.
- `profiles`: select and update own row.
- `user_roles`: select own rows.
- RPC `issues_in_bounds(min_lng, min_lat, max_lng, max_lat, categories, min_severity, max_rows)`:
  approved issues in a map window (newest first, at most 500).
- RPC `issues_nearby(center_lat, center_lng, radius_m, categories, min_severity, max_rows)`:
  approved issues within 50 m to 25 km, nearest first, with `distance_m`.
- RPC `submit_issue(p_category, p_title, p_description, p_lat, p_lng, p_severity, p_place_label, p_image_paths)`:
  signed-in only; returns the new report id. Errors: `invalid_input`, `invalid_image`, `rate_limit`, `too_many_pending`.
- RPC `my_issues()`: signed-in only; the caller's own reports (newest first, at most 200) with `image_paths`.
- RPC `my_issues()` also returns `moderation_note` and `duplicate_of`.
- RPC `moderation_queue(p_limit)`, `moderation_history(p_limit)`, `duplicate_candidates(p_issue)`: moderators and admins
  only (error `forbidden` otherwise).
- RPC `moderate_issue(p_issue, p_decision 'approve'|'reject', p_note, p_category, p_severity, p_duplicate_of)`:
  moderators and admins; returns the new status. Errors: `forbidden`, `not_found`, `not_pending`, `own_report`,
  `reason_required`, `invalid_duplicate`, `invalid_input`.
- RPC `issue_detail(p_issue)`, `comments_for_issue(p_issue)`: anyone; public issues only.
- RPC `toggle_support(p_issue)`, `add_comment(p_issue, p_body)`, `delete_comment(p_comment)`,
  `flag_comment(p_comment, p_reason)`: signed in. Errors: `not_authenticated`, `not_found`, `own_report`, `own_comment`,
  `rate_limit`, `invalid_input`.
- RPC `flagged_comments()`, `moderate_comment(p_comment, 'hide'|'keep')`: moderators and admins.
- RPC `my_notifications()`, `unread_notification_count()`, `mark_notifications_read()`, `my_contributions()`: signed in, own data.
- RPC `issue_timeline(p_issue)`, `resolution_state(p_issue)`: anyone; public issues only; people shown by role.
- RPC `claim_resolution(p_issue, p_note, p_image_paths)`, `vote_resolution(p_issue, p_fixed)`: signed in. Errors:
  `not_authenticated`, `not_found`, `not_open`, `already_claimed`, `not_pending`, `own_claim`, `cooldown`, `rate_limit`,
  `invalid_image`, `invalid_input`.
- RPC `mark_in_progress(p_issue, p_note)`, `record_escalation(p_issue, p_authority, p_reference, p_note)`,
  `decide_resolution(p_issue, 'confirm'|'dispute'|'remove', p_note)`, `followup_queue(p_limit)`: moderators and admins.
  Errors: `forbidden`, `not_found`, `not_open`, `not_pending`, `own_claim`, `reason_required`, `invalid_input`.
- `moderate_issue` also fails with `invalid_duplicate` when the original is RESOLVED (approve it instead: it becomes a recurrence).
- RPC `area_health(p_lat, p_lng, p_radius_m)`, `area_trend(p_lat, p_lng, p_radius_m)`: anyone; radius 500, 1000, 2000
  or 5000 m. Error: `invalid_input`.
- RPC `surveys_for_me()`, `answer_survey(p_survey, p_answers)`, `survey_results(p_survey)`: signed in. Errors:
  `not_authenticated`, `not_found`, `closed`, `already_answered`, `answer_first`, `too_few`, `invalid_input`.
  `p_answers` is an object of question id to number (rating 1–5, choice index from 0).
- RPC `create_survey(p_title, p_description, p_area_label, p_lat, p_lng, p_radius_m, p_days, p_questions)`,
  `close_survey(p_survey)`: moderators and admins. Errors: `forbidden`, `invalid_input`, `rate_limit`, `not_open`.
- RPC `area_grid(min_lng, min_lat, max_lng, max_lat, cell_deg, categories, min_severity)`: anyone. `cell_deg` is one of
  1, 0.5, 0.25, 0.125, 0.0625, 0.03125, 0.015625; at most about 10 000 cells per window. Returns per non-empty cell the open,
  overdue and recently fixed counts and the share fixed (null below 3 reports). Error: `invalid_input`.
- RPC `ward_outlines()`, `ward_stats(categories, min_severity)`, `ward_for_point(p_lat, p_lng)`, `ward_health(p_ward)`,
  `ward_trend(p_ward)`: anyone. `area_grid` gains `outside_wards` (true leaves out reports inside loaded wards).
- RPC `district_outlines()`, `district_stats(categories, min_severity, outside_wards)`: anyone. With `outside_wards`
  true, reports inside loaded wards are left out (they are counted by `ward_stats`). `area_grid` gains
  `outside_districts` (true leaves out reports inside loaded districts).
- RPC `issue_place(p_issue)`, `filing_channels(p_issue)`, `issue_complaints(p_issue)`: anyone, public issues only.
  `issue_complaints` returns the filer as a role and `is_mine`, never the user id.
- RPC `record_complaint(p_issue, p_channel, p_authority, p_reference, p_filed_on)`: signed in. With a channel, the
  authority comes from the channel (it must be offered for the issue). Reference: letters, digits and `/#._-`, up to 40.
  Date: not in the future, not more than 30 days before the report. Errors: `forbidden`, `not_found`, `not_open`,
  `invalid_input`, `rate_limit` (10 a day), `duplicate`.
- RPC `update_complaint(p_complaint, p_status, p_reference)`: the filer only; status acknowledged, authority_closed or
  rejected. Errors: `not_found`, `invalid_input`, `unchanged`. `remove_complaint(p_complaint)`: the filer or a moderator.
- RPC `area_card(p_kind, p_code)` (ward or district, with complaint figures for the last 365 days), `area_index()`,
  `coverage()`, `district_health(p_district)`, `district_trend(p_district)`: anyone. `issue_timeline` gains `detail`.
- RPC `submit_feedback(p_kind, p_body, p_page, p_channel, p_issue)`, `my_feedback()`: signed in. Message 10–2000
  characters; page a path on this site (not `//…`); 5 a day. Errors: `forbidden`, `invalid_input`, `rate_limit`.
- RPC `feedback_queue(p_status)`, `answer_feedback(p_feedback, p_status, p_reply)`: moderators. Errors: `forbidden`,
  `invalid_input`, `not_found`.
- RPC `system_status()`: anyone; public counts, the last photo-cleanup run, and the hourly live check (`live_last_run`,
  `live_last_ok`, `live_runs_7d`, `live_ok_7d`). `record_job_run(p_job, p_ok, p_detail)`: server key only; `p_job` is
  `photo_cleanup` (nightly job) or `live_check` (hourly check).
- RPC `area_roads(p_kind, p_code)`, `issue_road(p_issue)`: anyone; road stretches from public reports only.
- RPC `set_my_report_road(p_issue, p_road)`: the reporter, while the report waits for review. `set_issue_road(p_issue,
  p_road)`: moderators, any report, logged. Road: 2–120 characters with a letter or digit, or null to clear.
  Errors: `forbidden`, `invalid_input`, `not_found`.
- RPC `bootstrap_admin(p_email)`: server key only (used by `scripts/make-admin.mjs`); makes an existing account an
  admin, logged. Error: `not_found`, `invalid_input`.
- RPC `staff_list()`, `grant_role(p_email, p_role)`, `revoke_role(p_user, p_role)`: admins. Errors: `forbidden`,
  `not_found`, `already_has_role`, `own_admin`, `invalid_input`.
- RPC `edit_my_report(p_issue, p_category, p_title, p_description, p_severity)`, `withdraw_my_report(p_issue)`: the
  report's author. Errors: `not_found`, `not_editable`, `is_duplicate`, `resubmit_limit`, `too_many_pending`, `invalid_input`.
- RPC `orphan_photos(p_limit)`: server key only.
- Storage bucket `issue-images`: upload to `<random uuid>/<random uuid>.<webp|jpg|png>`; owners read through signed URLs.
- Cloudflare Turnstile (external, optional): script loaded from challenges.cloudflare.com on sign-in pages only.
- `GET /auth/v1/health` for the setup check.
- Geoapify (external): address autocomplete and map tiles, called from the browser with the restricted key.

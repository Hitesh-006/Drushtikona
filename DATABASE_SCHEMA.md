# Database schema

Source of truth: `supabase/migrations`.

| Table | Purpose | Visitors | Signed-in users | Writes |
|---|---|---|---|---|
| `localities` | Verified places (PostGIS point); empty until Phase 4 | read | read | server only |
| `profiles` | Display name and home locality | none | read own; edit own three fields | created by sign-up trigger |
| `user_roles` | `moderator` / `admin` | none | read own | SQL editor or server key |
| `audit_logs` | Role changes | none | admins read | database triggers only |

| `issues` | Civic problems with a PostGIS point; status per the approval workflow | approved statuses only, without `reporter_id` or `place_label` | same; own reports through `my_issues()` | `submit_issue()` only |
| `issue_images` | Storage paths of photos attached to a report | photos of public issues | same | `submit_issue()` only |
| `storage.objects` (`issue-images` bucket) | Report photos, 2 MB, JPEG/PNG/WebP, private | photos of public issues | own uploads (`<uuid>/<uuid>.<ext>`, owner by token) plus photos of public issues | insert as yourself (30 per 24 h); delete own unattached photos; no update |

Public map queries are the functions `issues_in_bounds` and `issues_nearby`. They run with the
caller's rights, so Row Level Security still hides pending and rejected issues. Bounds wider than
60 degrees are refused.

- `profiles.home_place_ref`, `home_lat`, `home_lng`, `home_city`, `home_country_code` hold the place a
  resident picked from search results. They are private to the resident and are not written to
  `localities`, which stays reserved for verified data.
- `profiles.home_locality_text` is the name of that place, or what the resident typed when the search could not
  find it (then the point is empty). `home_locality_id` stays empty until verified localities exist.
- A place chosen at registration travels in the sign-up details and is copied into the profile by
  `private.handle_new_user` when the account is created; malformed values are dropped, never an error.
- Email addresses stay in `auth.users`.
- The `private` schema holds trigger functions and `has_role`, and is not exposed by the API.
- `issues.place_label` is an optional landmark note (2–200 characters). It is not granted to the API roles.
- `submit_issue(category, title, description, lat, lng, severity, place_label, image_paths)` is the only way to create a
  report. It checks every input, rate limits, and that each photo exists in the caller's folder and is unused.
- `private.is_attached_image`, `is_public_issue_image` and `user_upload_count` are yes/no or count helpers for storage policies.
- Phase 6 adds `issues.moderation_note`, `reviewed_at`, `reviewed_by` and `duplicate_of` (none granted to the API roles),
  `private.is_moderator()`, a storage policy letting moderators read photos of attached reports, and the functions
  `moderation_queue`, `moderation_history`, `duplicate_candidates` and `moderate_issue`. Decisions are logged in
  `audit_logs` as `issue_approved` / `issue_rejected`.
- Phase 7 adds `issue_supports`, `issue_comments`, `comment_flags` and `notifications`. None is granted to the API roles;
  all access is through functions. Triggers `issues_notify_decision` and `issue_comments_notify` create notifications.
- Phase 8 adds `issues.resolved_at` and `issues.recurrence_of`, and tables `resolution_claims`, `resolution_photos`,
  `resolution_votes` and `issue_events` (the public history; `actor_id` is never exposed). None is granted to the API
  roles. Trigger `issues_detect_recurrence` turns an approval near a recently resolved same-category issue into
  RECURRING; `issues_approval_events` writes the first history events.
- Phase 9 adds `surveys`, `survey_questions`, `survey_responses` (who answered) and `survey_answers` (values only,
  no user id). None is granted to the API roles. `area_health` and `area_trend` compute figures on the fly.
- `wards` (official boundaries, simplified `outline` and `bbox` filled by a trigger) and `issues.ward_id`
  (set by the `issues_ward` trigger). `wards.name_local` / `corporation_local` / `local_lang` hold names in the local
  language (Kannada for Bengaluru). `issues.resubmissions` counts corrections of a rejected report.
- `districts` (official boundaries with `lgd_code`, local-language name, simplified `outline`,
  `outline_outside_wards` = the district minus its loaded wards, and `bbox`) and `issues.district_id` (set by the
  `issues_district` trigger). `private.refresh_district_outlines()` recomputes the cut-out after wards change.
- `authority_channels` (official WhatsApp numbers, phone numbers, portals and emails per city, district or state,
  optional categories, `source_url` and `checked_on`) and `complaints` (issue, filer, `filer_role`, authority, optional
  channel, complaint number, `filed_on`, `status`: filed / acknowledged / authority_closed / rejected). Both closed to
  the API roles. `issue_events` gains kinds `complaint_filed` and `complaint_updated`, a `detail` column (what the
  authority did) and `complaint_id` (removing a complaint removes its history entries).
- `feedback` (sender, kind, message, optional page path / channel / issue, status new / planned / done / declined,
  moderator reply) and `job_runs` (background job `photo_cleanup` or `live_check`, ok, detail, time; 90 days kept). Both closed to the API roles.
  `notifications` gains `feedback_id` and the kind `feedback_answered`.
- `issues.road_name` (the road a report is on, 2–120 characters) and `issues.road_key` (generated: the name
  normalised so spellings of one road match). Road stretches are computed on request, not stored.
- Other planned tables are added in the phase that needs them.

import type { Geometry } from 'geojson'
/** Hand-written to match supabase/migrations. Regenerate with the Supabase CLI later. */
export type AppRole = 'moderator' | 'admin'
export type IssueCategory =
  | 'pothole' | 'damaged_road' | 'garbage' | 'illegal_dumping' | 'blocked_drain' | 'waterlogging'
  | 'streetlight' | 'footpath' | 'water_supply' | 'infrastructure_damage' | 'other'
export type IssueStatus =
  | 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'IN_PROGRESS'
  | 'RESOLUTION_PENDING_VERIFICATION' | 'RESOLVED' | 'RECURRING'

/** What the public map functions return. */
export type IssueSummary = {
  id: string
  category: IssueCategory
  title: string
  description: string | null
  status: IssueStatus
  severity: number | null
  lat: number
  lng: number
  created_at: string
}
export type NearbyIssue = IssueSummary & { distance_m: number }

/** One of the signed-in user's own reports, including ones still awaiting review. */
export type MyIssue = {
  id: string
  category: IssueCategory
  title: string
  description: string | null
  severity: number | null
  status: IssueStatus
  place_label: string | null
  lat: number
  lng: number
  created_at: string
  image_paths: string[]
  moderation_note: string | null
  duplicate_of: string | null
}

export type QueueItem = {
  id: string
  category: IssueCategory
  title: string
  description: string | null
  severity: number | null
  place_label: string | null
  lat: number
  lng: number
  created_at: string
  image_paths: string[]
  reporter_name: string | null
  reporter_approved: number
  reporter_rejected: number
}

export type Decision = {
  id: string
  category: IssueCategory
  title: string
  status: IssueStatus
  severity: number | null
  moderation_note: string | null
  duplicate_of: string | null
  reviewed_at: string
  reviewer_name: string | null
}

export type IssueDetail = IssueSummary & {
  image_paths: string[]
  support_count: number
  comment_count: number
  supported_by_me: boolean
  is_mine: boolean
}

export type IssueComment = {
  id: string
  body: string
  author_name: string
  created_at: string
  is_mine: boolean
  is_reporter: boolean
}

export type FlagReason = 'abusive' | 'personal_info' | 'spam' | 'off_topic'

export type FlaggedComment = {
  id: string
  body: string
  author_name: string
  created_at: string
  issue_id: string
  issue_title: string
  flag_count: number
  reasons: FlagReason[]
}

export type NotificationKind =
  | 'report_approved'
  | 'report_rejected'
  | 'new_comment'
  | 'comment_hidden'
  | 'issue_in_progress'
  | 'issue_escalated'
  | 'resolution_claimed'
  | 'issue_resolved'
  | 'resolution_disputed'
  | 'issue_recurred'
  | 'complaint_answered'
  | 'feedback_answered'

export type AppNotification = {
  id: number
  kind: NotificationKind
  issue_id: string | null
  issue_title: string | null
  created_at: string
  read_at: string | null
}

export type Contributions = {
  approved_reports: number
  supports_received: number
  comments_written: number
  supports_given: number
  fixes_confirmed: number
  verifications: number
}

export type TimelineKind =
  | 'reported'
  | 'approved'
  | 'recurrence_of'
  | 'recurred'
  | 'in_progress'
  | 'escalated'
  | 'resolution_claimed'
  | 'resolution_confirmed'
  | 'resolution_disputed'
  | 'resolution_removed'
  | 'complaint_filed'
  | 'complaint_updated'

export type ActorRole = 'system' | 'moderator' | 'reporter' | 'resident'

export type TimelineEvent = {
  kind: TimelineKind
  created_at: string
  actor_role: ActorRole
  note: string | null
  authority: string | null
  reference: string | null
  related_issue: string | null
  image_paths: string[]
  detail: ComplaintAnswer | null
}

export type ResolutionState = {
  claim_id: string
  created_at: string
  claimant_role: Exclude<ActorRole, 'system'>
  note: string | null
  image_paths: string[]
  fixed_votes: number
  not_fixed_votes: number
  needed: number
  my_vote: boolean | null
  is_my_claim: boolean
}

export type FollowupItem = {
  id: string
  title: string
  category: IssueCategory
  severity: number | null
  status: IssueStatus
  open_since: string
  last_action_at: string
  support_count: number
  escalation_count: number
}

export type ClaimDecision = 'confirm' | 'dispute' | 'remove'

export type AreaRadius = 500 | 1000 | 2000 | 5000

export type OldOpenIssue = {
  id: string
  title: string
  category: IssueCategory
  severity: number | null
  status: IssueStatus
  published_at: string
}

export type AreaHealth = {
  published: number
  resolved: number
  open_now: number
  overdue_now: number
  median_fix_days: number | string | null
  recurrences: number
  fix_rate_score: number | null
  speed_score: number | null
  backlog_score: number
  recurrence_score: number | null
  score: number | null
  open_by_category: Partial<Record<IssueCategory, number>>
  oldest_open: OldOpenIssue[]
}

export type AreaCell = {
  cell_x: number
  cell_y: number
  open_count: number
  overdue_count: number
  fixed_count: number
  worst_severity: number | null
  fixed_share: number | null
}

export type WardShape = {
  id: string
  code: string
  number: number | null
  name: string
  corporation: string | null
  city: string
  name_local: string | null
  corporation_local: string | null
  local_lang: string | null
  outline: Geometry
  bbox: [number, number, number, number]
}

export type WardStat = {
  ward_id: string
  open_count: number
  overdue_count: number
  fixed_count: number
  worst_severity: number | null
  fixed_share: number | null
}

export type Ward = Omit<WardShape, 'outline' | 'bbox'>

export type DistrictShape = {
  id: string
  code: string
  name: string
  name_local: string | null
  local_lang: string | null
  state: string
  outline: Geometry
  outline_outside_wards: Geometry | null
  bbox: [number, number, number, number]
}

export type DistrictStat = Omit<WardStat, 'ward_id'> & { district_id: string }

export type ChannelKind = 'whatsapp' | 'phone' | 'web' | 'email'

export type FilingChannel = {
  id: string
  scope: 'city' | 'district' | 'state'
  authority: string
  authority_local: string | null
  kind: ChannelKind
  value: string
  note_key: 'water_sewage' | 'escalation' | null
  source_url: string
  checked_on: string
}

export type IssuePlace = {
  ward_id: string | null
  ward_code: string | null
  ward_number: number | null
  ward_name: string | null
  ward_name_local: string | null
  corporation: string | null
  corporation_local: string | null
  city: string | null
  district_id: string | null
  district_code: string | null
  district_name: string | null
  district_name_local: string | null
  state: string | null
  local_lang: string | null
}

/** What the authority did with a complaint, as the person who filed it reports. */
export type ComplaintAnswer = 'acknowledged' | 'authority_closed' | 'rejected'
export type ComplaintStatus = 'filed' | ComplaintAnswer

export type Complaint = {
  id: string
  authority: string
  reference: string | null
  filed_on: string
  status: ComplaintStatus
  status_changed_at: string
  filer_role: Exclude<ActorRole, 'system'>
  is_mine: boolean
  kind: ChannelKind | null
  channel_value: string | null
}

export type AreaKind = 'ward' | 'district'

export type AreaCard = {
  id: string
  kind: AreaKind
  code: string
  number: number | null
  name: string
  name_local: string | null
  parent: string | null
  parent_local: string | null
  city: string | null
  state: string
  local_lang: string | null
  source: string
  valid_from: string | null
  complaints_filed: number
  complaints_answered: number
  complaints_closed: number
  complaints_closed_still_open: number
  complaints_waiting_30: number
}

export type AreaIndexEntry = {
  kind: AreaKind
  code: string
  number: number | null
  name: string
  name_local: string | null
  parent: string | null
  parent_local: string | null
  city: string | null
  state: string
  local_lang: string | null
}

export type CoverageRow = {
  kind: 'wards' | 'districts'
  place: string
  state: string
  areas: number
  source: string
  valid_from: string | null
  channels: number
}

export type FeedbackKind = 'bug' | 'idea' | 'wrong_channel' | 'wrong_place' | 'city_request' | 'other'
export type FeedbackStatus = 'new' | 'planned' | 'done' | 'declined'

export type MyFeedback = {
  id: string
  kind: FeedbackKind
  body: string
  page: string | null
  status: FeedbackStatus
  reply: string | null
  replied_at: string | null
  created_at: string
  channel_authority: string | null
}

export type FeedbackQueueItem = {
  id: string
  kind: FeedbackKind
  body: string
  page: string | null
  status: FeedbackStatus
  reply: string | null
  created_at: string
  sender_name: string | null
  issue_id: string | null
  channel_authority: string | null
  channel_kind: ChannelKind | null
  channel_value: string | null
  channel_source: string | null
  channel_checked: string | null
}

export type SystemStatus = {
  server_time: string
  published_total: number
  published_7d: number
  resolved_30d: number
  pending_now: number
  oldest_pending_hours: number | null
  median_review_hours_30d: number | null
  cleanup_last_run: string | null
  cleanup_last_ok: boolean | null
  cleanup_last_success: string | null
  live_last_run: string | null
  live_last_ok: boolean | null
  live_runs_7d: number
  live_ok_7d: number
}

export type StretchIssue = {
  id: string
  title: string
  category: IssueCategory
  status: IssueStatus
  created_at: string
  resolved_at: string | null
}

/** Reports on one named road within 250 m of each other. */
export type RoadStretch = {
  stretch: string
  road_name: string
  reports: number
  open_now: number
  fixed: number
  recurrences: number
  repairs_failed: number
  span_m: number
  first_report: string
  last_report: string
  lat: number
  lng: number
  issues: StretchIssue[]
}

export type IssueRoad = {
  road_name: string
  reports: number
  open_now: number
  fixed: number
  recurrences: number
  repairs_failed: number
  span_m: number
  first_report: string | null
  ward_code: string | null
  district_code: string | null
}

export type StaffMember = { user_id: string; display_name: string | null; email: string; roles: AppRole[]; since: string }

export type TrendMonth = { month: string; reported: number; resolved: number }

export type SurveyQuestion =
  | { id: string; ordinal: number; prompt: string; kind: 'rating'; options: null }
  | { id: string; ordinal: number; prompt: string; kind: 'choice'; options: string[] }

export type Survey = {
  id: string
  title: string
  description: string | null
  area_label: string
  opens_at: string
  closes_at: string
  is_open: boolean
  in_my_area: boolean
  answered: boolean
  response_count: number
  questions: SurveyQuestion[]
}

export type SurveyResult = {
  question_id: string
  ordinal: number
  prompt: string
  kind: 'rating' | 'choice'
  options: string[] | null
  counts: number[]
  average: number | string | null
}

export type DuplicateCandidate = {
  id: string
  category: IssueCategory
  title: string
  status: IssueStatus
  severity: number | null
  distance_m: number
  created_at: string
}

type ProfileRow = {
  id: string
  display_name: string
  home_locality_id: string | null
  home_locality_text: string | null
  home_place_ref: string | null
  home_lat: number | null
  home_lng: number | null
  home_city: string | null
  home_country_code: string | null
  created_at: string
  updated_at: string
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: ProfileRow
        Insert: never
        Update: Partial<
          Pick<
            ProfileRow,
            | 'display_name' | 'home_locality_id' | 'home_locality_text' | 'home_place_ref'
            | 'home_lat' | 'home_lng' | 'home_city' | 'home_country_code'
          >
        >
        Relationships: []
      }
      user_roles: {
        Row: { user_id: string; role: AppRole; granted_at: string }
        Insert: never
        Update: never
        Relationships: []
      }
    }
    Views: Record<never, never>
    Functions: {
      issues_in_bounds: {
        Args: {
          min_lng: number; min_lat: number; max_lng: number; max_lat: number
          categories?: IssueCategory[] | null; min_severity?: number | null; max_rows?: number
        }
        Returns: IssueSummary[]
      }
      submit_issue: {
        Args: {
          p_category: IssueCategory; p_title: string; p_description: string | null
          p_lat: number; p_lng: number; p_severity?: number | null
          p_place_label?: string | null; p_image_paths?: string[]
        }
        Returns: string
      }
      my_issues: { Args: Record<never, never>; Returns: MyIssue[] }
      issue_detail: { Args: { p_issue: string }; Returns: IssueDetail[] }
      comments_for_issue: { Args: { p_issue: string }; Returns: IssueComment[] }
      toggle_support: { Args: { p_issue: string }; Returns: { supported: boolean; support_count: number }[] }
      add_comment: { Args: { p_issue: string; p_body: string }; Returns: string }
      delete_comment: { Args: { p_comment: string }; Returns: undefined }
      flag_comment: { Args: { p_comment: string; p_reason: FlagReason }; Returns: undefined }
      flagged_comments: { Args: Record<never, never>; Returns: FlaggedComment[] }
      moderate_comment: { Args: { p_comment: string; p_decision: 'hide' | 'keep' }; Returns: undefined }
      my_notifications: { Args: Record<never, never>; Returns: AppNotification[] }
      unread_notification_count: { Args: Record<never, never>; Returns: number }
      mark_notifications_read: { Args: Record<never, never>; Returns: undefined }
      my_contributions: { Args: Record<never, never>; Returns: Contributions[] }
      issue_timeline: { Args: { p_issue: string }; Returns: TimelineEvent[] }
      resolution_state: { Args: { p_issue: string }; Returns: ResolutionState[] }
      claim_resolution: { Args: { p_issue: string; p_note: string | null; p_image_paths: string[] }; Returns: string }
      vote_resolution: {
        Args: { p_issue: string; p_fixed: boolean }
        Returns: { status: IssueStatus; fixed_votes: number; not_fixed_votes: number }[]
      }
      mark_in_progress: { Args: { p_issue: string; p_note?: string | null }; Returns: undefined }
      record_escalation: {
        Args: { p_issue: string; p_authority: string; p_reference?: string | null; p_note?: string | null }
        Returns: undefined
      }
      decide_resolution: { Args: { p_issue: string; p_decision: ClaimDecision; p_note: string }; Returns: IssueStatus }
      followup_queue: { Args: { p_limit?: number }; Returns: FollowupItem[] }
      area_health: { Args: { p_lat: number; p_lng: number; p_radius_m: AreaRadius }; Returns: AreaHealth[] }
      area_grid: {
        Args: {
          min_lng: number
          min_lat: number
          max_lng: number
          max_lat: number
          cell_deg: number
          categories: IssueCategory[] | null
          min_severity: number | null
          outside_wards?: boolean
          outside_districts?: boolean
        }
        Returns: AreaCell[]
      }
      district_outlines: { Args: Record<never, never>; Returns: DistrictShape[] }
      district_stats: {
        Args: { categories: IssueCategory[] | null; min_severity: number | null; outside_wards?: boolean }
        Returns: DistrictStat[]
      }
      ward_outlines: { Args: Record<never, never>; Returns: WardShape[] }
      ward_stats: { Args: { categories: IssueCategory[] | null; min_severity: number | null }; Returns: WardStat[] }
      ward_for_point: { Args: { p_lat: number; p_lng: number }; Returns: Ward[] }
      ward_health: { Args: { p_ward: string }; Returns: AreaHealth[] }
      ward_trend: { Args: { p_ward: string }; Returns: TrendMonth[] }
      issue_place: { Args: { p_issue: string }; Returns: IssuePlace[] }
      filing_channels: { Args: { p_issue: string }; Returns: FilingChannel[] }
      record_complaint: {
        Args: { p_issue: string; p_channel?: string | null; p_authority?: string | null; p_reference?: string | null; p_filed_on?: string | null }
        Returns: string
      }
      update_complaint: { Args: { p_complaint: string; p_status: ComplaintAnswer; p_reference?: string | null }; Returns: undefined }
      remove_complaint: { Args: { p_complaint: string }; Returns: undefined }
      issue_complaints: { Args: { p_issue: string }; Returns: Complaint[] }
      district_health: { Args: { p_district: string }; Returns: AreaHealth[] }
      district_trend: { Args: { p_district: string }; Returns: TrendMonth[] }
      area_card: { Args: { p_kind: AreaKind; p_code: string }; Returns: AreaCard[] }
      area_index: { Args: Record<never, never>; Returns: AreaIndexEntry[] }
      coverage: { Args: Record<never, never>; Returns: CoverageRow[] }
      submit_feedback: {
        Args: { p_kind: FeedbackKind; p_body: string; p_page?: string | null; p_channel?: string | null; p_issue?: string | null }
        Returns: string
      }
      my_feedback: { Args: Record<never, never>; Returns: MyFeedback[] }
      feedback_queue: { Args: { p_status?: FeedbackStatus }; Returns: FeedbackQueueItem[] }
      answer_feedback: { Args: { p_feedback: string; p_status: Exclude<FeedbackStatus, 'new'>; p_reply?: string | null }; Returns: undefined }
      system_status: { Args: Record<never, never>; Returns: SystemStatus[] }
      area_roads: { Args: { p_kind: AreaKind; p_code: string }; Returns: RoadStretch[] }
      issue_road: { Args: { p_issue: string }; Returns: IssueRoad[] }
      set_my_report_road: { Args: { p_issue: string; p_road: string | null }; Returns: undefined }
      set_issue_road: { Args: { p_issue: string; p_road: string | null }; Returns: undefined }
      staff_list: { Args: Record<never, never>; Returns: StaffMember[] }
      grant_role: { Args: { p_email: string; p_role: AppRole }; Returns: string }
      revoke_role: { Args: { p_user: string; p_role: AppRole }; Returns: undefined }
      edit_my_report: {
        Args: { p_issue: string; p_category: IssueCategory; p_title: string; p_description: string | null; p_severity: number | null }
        Returns: IssueStatus
      }
      withdraw_my_report: { Args: { p_issue: string }; Returns: string[] }
      area_trend: { Args: { p_lat: number; p_lng: number; p_radius_m: AreaRadius }; Returns: TrendMonth[] }
      create_survey: {
        Args: {
          p_title: string
          p_description: string | null
          p_area_label: string
          p_lat: number
          p_lng: number
          p_radius_m: number
          p_days: number
          p_questions: { prompt: string; kind: 'rating' | 'choice'; options?: string[] }[]
        }
        Returns: string
      }
      close_survey: { Args: { p_survey: string }; Returns: undefined }
      surveys_for_me: { Args: Record<never, never>; Returns: Survey[] }
      answer_survey: { Args: { p_survey: string; p_answers: Record<string, number> }; Returns: undefined }
      survey_results: { Args: { p_survey: string }; Returns: SurveyResult[] }
      moderation_queue: { Args: { p_limit?: number }; Returns: QueueItem[] }
      moderation_history: { Args: { p_limit?: number }; Returns: Decision[] }
      duplicate_candidates: { Args: { p_issue: string }; Returns: DuplicateCandidate[] }
      moderate_issue: {
        Args: {
          p_issue: string; p_decision: 'approve' | 'reject'; p_note?: string | null
          p_category?: IssueCategory | null; p_severity?: number | null; p_duplicate_of?: string | null
        }
        Returns: IssueStatus
      }
      issues_nearby: {
        Args: {
          center_lat: number; center_lng: number; radius_m?: number
          categories?: IssueCategory[] | null; min_severity?: number | null; max_rows?: number
        }
        Returns: NearbyIssue[]
      }
    }
    Enums: { app_role: AppRole; issue_category: IssueCategory; issue_status: IssueStatus }
    CompositeTypes: Record<never, never>
  }
}

import type { Page, Route } from '@playwright/test'

// These tests exercise the app against a MOCKED Supabase. Database permissions are
// tested in supabase/tests; real email delivery is checked by hand (see README).

export const user = {
  id: '00000000-0000-0000-0000-00000000000a',
  aud: 'authenticated',
  role: 'authenticated',
  email: 'asha@example.com',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-01-01T00:00:00Z',
}
export const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
export const expires = Math.floor(Date.now() / 1000) + 3600
export const session = {
  access_token: `${part({ alg: 'HS256' })}.${part({ sub: user.id, exp: expires })}.sig`,
  refresh_token: 'refresh',
  token_type: 'bearer',
  expires_in: 3600,
  expires_at: expires,
  user,
}

export const tinyPng = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)

export type Options = {
  districtShapes?: unknown[]
  districtStats?: unknown[]
  loginError?: string
  logoutFails?: boolean
  issues?: unknown[]
  home?: { lat: number; lng: number }
  /** Reports returned by my_issues. */
  myIssues?: unknown[]
  /** Error text the submit_issue call fails with, e.g. 'rate_limit'. */
  submitError?: string
  /** Make photo uploads fail. */
  uploadFails?: boolean
  /** Roles of the signed-in user, e.g. ['moderator']. */
  roles?: string[]
  /** Reports returned by moderation_queue. */
  queue?: unknown[]
  history?: unknown[]
  duplicates?: unknown[]
  /** Error text moderate_issue fails with, e.g. 'not_pending'. */
  moderateError?: string
  /** Result of issue_detail ([] = not public). */
  issue?: Record<string, unknown> | null
  comments?: unknown[]
  /** Error text community calls fail with, e.g. 'rate_limit'. */
  communityError?: string
  notifications?: unknown[]
  unread?: number
  flagged?: unknown[]
  contributions?: Record<string, number>
  /** Result of issue_timeline. */
  timeline?: unknown[]
  /** Result of resolution_state (null = no open check). */
  resolution?: Record<string, unknown> | null
  /** Error text resolution calls fail with, e.g. 'cooldown'. */
  resolutionError?: string
  followup?: unknown[]
  health?: Record<string, unknown>
  /** Result of area_grid (the zoomed-out map). */
  cells?: unknown[]
  wardShapes?: unknown[]
  wardStats?: unknown[]
  /** Ward containing the home place (ward_for_point). */
  homeWard?: Record<string, unknown> | null
  staff?: unknown[]
  /** Error text team, edit and withdraw calls fail with, e.g. 'not_found'. */
  actionError?: string
  trend?: unknown[]
  surveys?: unknown[]
  surveyResults?: unknown[]
  /** Error text survey calls fail with, e.g. 'already_answered'. */
  surveyError?: string
  /** issue_place: the ward and district of the issue page's issue. */
  place?: Record<string, unknown> | null
  channels?: unknown[]
  complaints?: unknown[]
  /** Error text complaint calls fail with, e.g. 'duplicate'. */
  complaintError?: string
  areaCard?: Record<string, unknown> | null
  areaIndex?: unknown[]
  coverage?: unknown[]
  myFeedback?: unknown[]
  feedbackQueue?: unknown[]
  /** Error text feedback calls fail with, e.g. 'rate_limit'. */
  feedbackError?: string
  systemStatus?: Record<string, unknown>
  /** Status page checks: services that do not answer. */
  servicesDown?: ('auth' | 'storage' | 'database')[]
  /** area_roads: road stretches of a ward or district. */
  roads?: unknown[]
  /** issue_road: the stretch of the issue page's issue (null: no road). */
  issueRoad?: Record<string, unknown> | null
}

export async function mockSupabase(page: Page, options: Options = {}) {
  const calls: {
    method: string
    path: string
    query: string
    body: Record<string, unknown> | null
  }[] = []
  let profile = {
    display_name: 'Asha',
    home_locality_text: 'Jayanagar',
    home_place_ref: options.home ? 'p1' : null,
    home_lat: options.home?.lat ?? null,
    home_lng: options.home?.lng ?? null,
  }

  await page.route('http://supabase.test/**', async (route: Route) => {
    const request = route.request()
    const url = new URL(request.url())
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })

    // Photo uploads are multipart, not JSON.
    let body: Record<string, unknown> | null = null
    try {
      body = request.postDataJSON() as Record<string, unknown> | null
    } catch {
      body = null
    }
    calls.push({ method: request.method(), path: url.pathname, query: url.search, body })
    const json = (data: unknown, status = 200) => route.fulfill({ status, headers, json: data })

    switch (url.pathname) {
      case '/auth/v1/token':
        if (options.loginError) {
          return route.fulfill({
            status: 400,
            headers: { ...headers, 'x-supabase-api-version': '2024-01-01', 'access-control-expose-headers': 'x-supabase-api-version' },
            json: { code: options.loginError, message: 'server text' },
          })
        }
        return json(session)
      case '/auth/v1/signup':
        return json(user)
      case '/auth/v1/user':
        return json(user)
      case '/auth/v1/logout':
        return json({}, options.logoutFails ? 500 : 200)
      case '/auth/v1/recover':
      case '/auth/v1/resend':
        return json({})
      case '/rest/v1/profiles':
        if (request.method() === 'PATCH') {
          profile = { ...profile, ...body }
          return json({ id: user.id })
        }
        return json(profile)
      case '/rest/v1/rpc/issues_in_bounds':
      case '/rest/v1/rpc/issues_nearby':
        return json(options.issues ?? [])
      case '/rest/v1/rpc/my_issues':
        return json(options.myIssues ?? [])
      case '/rest/v1/rpc/submit_issue':
        if (options.submitError) return json({ code: 'P0001', message: options.submitError }, 400)
        return json('99999999-9999-4999-8999-999999999999')
      case '/storage/v1/object/sign/issue-images':
        return json(
          ((body?.paths as string[] | undefined) ?? []).map((path) => ({
            path,
            signedURL: `/object/sign/issue-images/${path}?token=t`,
            error: null,
          })),
        )
      case '/rest/v1/user_roles':
        return json((options.roles ?? []).map((role) => ({ role })))
      case '/rest/v1/rpc/moderation_queue':
        return json(options.queue ?? [])
      case '/rest/v1/rpc/moderation_history':
        return json(options.history ?? [])
      case '/rest/v1/rpc/duplicate_candidates':
        return json(options.duplicates ?? [])
      case '/rest/v1/rpc/issue_detail':
        return json(options.issue ? [options.issue] : [])
      case '/rest/v1/rpc/comments_for_issue':
        return json(options.comments ?? [])
      case '/rest/v1/rpc/toggle_support':
      case '/rest/v1/rpc/add_comment':
      case '/rest/v1/rpc/delete_comment':
      case '/rest/v1/rpc/flag_comment':
      case '/rest/v1/rpc/moderate_comment':
        if (options.communityError) return json({ code: 'P0001', message: options.communityError }, 400)
        if (url.pathname.endsWith('toggle_support')) return json([{ supported: true, support_count: 1 }])
        if (url.pathname.endsWith('add_comment')) return json('33333333-3333-4333-8333-333333333333')
        return json(null)
      case '/rest/v1/rpc/my_notifications':
        return json(options.notifications ?? [])
      case '/rest/v1/rpc/unread_notification_count':
        return json(options.unread ?? 0)
      case '/rest/v1/rpc/mark_notifications_read':
        return json(null)
      case '/rest/v1/rpc/flagged_comments':
        return json(options.flagged ?? [])
      case '/rest/v1/rpc/my_contributions':
        return json([options.contributions ?? { approved_reports: 0, supports_received: 0, comments_written: 0, supports_given: 0, fixes_confirmed: 0, verifications: 0 }])
      case '/rest/v1/rpc/issue_timeline':
        return json(options.timeline ?? [])
      case '/rest/v1/rpc/resolution_state':
        return json(options.resolution ? [options.resolution] : [])
      case '/rest/v1/rpc/area_health':
        return json([options.health ?? {
          published: 0, resolved: 0, open_now: 0, overdue_now: 0, median_fix_days: null, recurrences: 0,
          fix_rate_score: null, speed_score: null, backlog_score: 100, recurrence_score: null, score: null,
          open_by_category: {}, oldest_open: [],
        }])
      case '/rest/v1/rpc/area_grid':
        return json(options.cells ?? [])
      case '/rest/v1/rpc/district_outlines':
        return json(options.districtShapes ?? [])
      case '/rest/v1/rpc/district_stats':
        return json(options.districtStats ?? [])
      case '/rest/v1/rpc/ward_outlines':
        return json(options.wardShapes ?? [])
      case '/rest/v1/rpc/ward_stats':
        return json(options.wardStats ?? [])
      case '/rest/v1/rpc/ward_for_point':
        return json(options.homeWard ? [options.homeWard] : [])
      case '/rest/v1/rpc/ward_health':
        return json([options.health ?? {
          published: 0, resolved: 0, open_now: 0, overdue_now: 0, median_fix_days: null, recurrences: 0,
          fix_rate_score: null, speed_score: null, backlog_score: 100, recurrence_score: null, score: null,
          open_by_category: {}, oldest_open: [],
        }])
      case '/rest/v1/rpc/ward_trend':
        return json(options.trend ?? [])
      case '/rest/v1/rpc/staff_list':
        return json(options.staff ?? [])
      case '/rest/v1/rpc/grant_role':
      case '/rest/v1/rpc/revoke_role':
      case '/rest/v1/rpc/edit_my_report':
      case '/rest/v1/rpc/withdraw_my_report':
        if (options.actionError) return json({ code: 'P0001', message: options.actionError }, 400)
        if (url.pathname.endsWith('withdraw_my_report')) return json(['00000000-0000-4000-9000-000000000001/00000000-0000-4000-8000-000000000001.jpg'])
        if (url.pathname.endsWith('edit_my_report')) return json('PENDING_REVIEW')
        return json(url.pathname.endsWith('grant_role') ? '44444444-4444-4444-8444-444444444444' : null)
      case '/rest/v1/rpc/area_trend':
        return json(options.trend ?? [])
      case '/rest/v1/rpc/surveys_for_me':
        return json(options.surveys ?? [])
      case '/rest/v1/rpc/survey_results':
        if (options.surveyError) return json({ code: 'P0001', message: options.surveyError }, 400)
        return json(options.surveyResults ?? [])
      case '/rest/v1/rpc/answer_survey':
      case '/rest/v1/rpc/close_survey':
      case '/rest/v1/rpc/create_survey':
        if (options.surveyError) return json({ code: 'P0001', message: options.surveyError }, 400)
        return json(url.pathname.endsWith('create_survey') ? '99999999-9999-4999-8999-999999999999' : null)
      case '/rest/v1/rpc/followup_queue':
        return json(options.followup ?? [])
      case '/rest/v1/rpc/claim_resolution':
      case '/rest/v1/rpc/vote_resolution':
      case '/rest/v1/rpc/mark_in_progress':
      case '/rest/v1/rpc/record_escalation':
      case '/rest/v1/rpc/decide_resolution':
        if (options.resolutionError) return json({ code: 'P0001', message: options.resolutionError }, 400)
        if (url.pathname.endsWith('claim_resolution')) return json('55555555-5555-4555-8555-555555555555')
        if (url.pathname.endsWith('vote_resolution')) return json([{ status: 'RESOLUTION_PENDING_VERIFICATION', fixed_votes: 2, not_fixed_votes: 0 }])
        if (url.pathname.endsWith('decide_resolution')) return json('RESOLVED')
        return json(null)
      case '/rest/v1/rpc/moderate_issue':
        if (options.moderateError) return json({ code: 'P0001', message: options.moderateError }, 400)
        return json(body?.p_decision === 'approve' ? 'APPROVED' : 'REJECTED')
      case '/rest/v1/rpc/issue_place':
        return json(options.place ? [options.place] : [])
      case '/rest/v1/rpc/filing_channels':
        return json(options.channels ?? [])
      case '/rest/v1/rpc/issue_complaints':
        return json(options.complaints ?? [])
      case '/rest/v1/rpc/record_complaint':
      case '/rest/v1/rpc/update_complaint':
      case '/rest/v1/rpc/remove_complaint':
        if (options.complaintError) return json({ code: 'P0001', message: options.complaintError }, 400)
        return json(url.pathname.endsWith('record_complaint') ? '66666666-6666-4666-8666-666666666666' : null)
      case '/rest/v1/rpc/submit_feedback':
      case '/rest/v1/rpc/answer_feedback':
        if (options.feedbackError) return json({ code: 'P0001', message: options.feedbackError }, 400)
        return json(url.pathname.endsWith('submit_feedback') ? '88888888-8888-4888-8888-888888888888' : null)
      case '/rest/v1/rpc/my_feedback':
        return json(options.myFeedback ?? [])
      case '/rest/v1/rpc/feedback_queue':
        return json(options.feedbackQueue ?? [])
      case '/rest/v1/rpc/system_status':
        if (options.servicesDown?.includes('database')) return route.abort('connectionrefused')
        return json([options.systemStatus ?? {
          server_time: '2026-12-05T12:00:00Z', published_total: 0, published_7d: 0, resolved_30d: 0, pending_now: 0,
          oldest_pending_hours: null, median_review_hours_30d: null, cleanup_last_run: null, cleanup_last_ok: null, cleanup_last_success: null,
          live_last_run: null, live_last_ok: null, live_runs_7d: 0, live_ok_7d: 0,
        }])
      case '/auth/v1/health':
        if (options.servicesDown?.includes('auth')) return route.abort('connectionrefused')
        return json({ version: 'e2e', name: 'GoTrue' })
      case '/storage/v1/bucket':
        if (options.servicesDown?.includes('storage')) return json({ message: 'down' }, 503)
        return json({ statusCode: '403', error: 'Unauthorized', message: 'not allowed' }, 400)
      case '/rest/v1/rpc/area_roads':
        return json(options.roads ?? [])
      case '/rest/v1/rpc/issue_road':
        return json(options.issueRoad ? [options.issueRoad] : [])
      case '/rest/v1/rpc/set_my_report_road':
      case '/rest/v1/rpc/set_issue_road':
        return json(null)
      case '/rest/v1/rpc/area_card':
        return json(options.areaCard ? [options.areaCard] : [])
      case '/rest/v1/rpc/area_index':
        return json(options.areaIndex ?? [])
      case '/rest/v1/rpc/coverage':
        return json(options.coverage ?? [])
      case '/rest/v1/rpc/district_health':
        return json([options.health ?? {
          published: 0, resolved: 0, open_now: 0, overdue_now: 0, median_fix_days: null, recurrences: 0,
          fix_rate_score: null, speed_score: null, backlog_score: 100, recurrence_score: null, score: null,
          open_by_category: {}, oldest_open: [],
        }])
      case '/rest/v1/rpc/district_trend':
        return json(options.trend ?? [])
      default:
        if (url.pathname.startsWith('/storage/v1/object/issue-images/')) {
          if (request.method() === 'POST') {
            return options.uploadFails
              ? json({ message: 'denied', statusCode: '403', error: 'denied' }, 403)
              : json({ Key: url.pathname.replace('/storage/v1/object/', '') })
          }
          return json({})
        }
        if (url.pathname === '/storage/v1/object/issue-images' && request.method() === 'DELETE') return json([])
        if (url.pathname.startsWith('/storage/v1/object/sign/issue-images/')) {
          return route.fulfill({ status: 200, headers: { ...headers, 'content-type': 'image/png' }, body: tinyPng })
        }
        return json({}, 404)
    }
  })
  return calls
}


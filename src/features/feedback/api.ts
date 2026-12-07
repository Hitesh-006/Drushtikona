import { requireSupabase } from '@/lib/supabase'
import type { FeedbackKind, FeedbackStatus } from '@/lib/database.types'

export const FEEDBACK_KINDS: FeedbackKind[] = ['bug', 'idea', 'wrong_channel', 'wrong_place', 'city_request', 'other']
/** Status chip colours, shared by the sender's list and the moderators' inbox. */
export const feedbackTone: Record<FeedbackStatus, string> = {
  new: 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-200',
  planned: 'bg-sky-100 dark:bg-sky-950 text-sky-900 dark:text-sky-200',
  done: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-900 dark:text-emerald-200',
  declined: 'bg-zinc-200 dark:bg-zinc-700 text-zinc-800 dark:text-zinc-200',
}

export const FEEDBACK_STATUSES: FeedbackStatus[] = ['new', 'planned', 'done', 'declined']

export type FeedbackFailure = 'rate_limit' | 'invalid' | 'forbidden' | 'not_found' | 'unknown'

export class FeedbackError extends Error {
  readonly kind: FeedbackFailure
  constructor(kind: FeedbackFailure) {
    super(kind)
    this.kind = kind
  }
}

function fail(error: unknown): never {
  const text = typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : ''
  for (const kind of ['rate_limit', 'forbidden', 'not_found'] as const) if (text.includes(kind)) throw new FeedbackError(kind)
  if (text.includes('invalid_input')) throw new FeedbackError('invalid')
  throw new FeedbackError('unknown')
}

/** Paths on this site only (same rule as the database), so a link in feedback can never point elsewhere. "//x" is refused: browsers read it as another site. */
export const PAGE_PATTERN = /^\/([A-Za-z0-9_.%-][A-Za-z0-9/_.%-]*)?$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** What a link like /feedback?kind=wrong_channel&channel=…&issue=…&from=…&about=… asks to fill in. Anything odd is dropped. */
export function readPrefill(params: URLSearchParams) {
  const kind = params.get('kind')
  const from = params.get('from')
  const channel = params.get('channel')
  const issue = params.get('issue')
  const about = params.get('about')?.trim().slice(0, 120) || null
  return {
    kind: FEEDBACK_KINDS.includes(kind as FeedbackKind) ? (kind as FeedbackKind) : null,
    page: from && from.length <= 200 && PAGE_PATTERN.test(from) ? from : null,
    channel: channel && UUID.test(channel) ? channel : null,
    issue: issue && UUID.test(issue) ? issue : null,
    about,
  }
}

export type NewFeedback = { kind: FeedbackKind; body: string; page: string | null; channel: string | null; issue: string | null }

export async function submitFeedback(f: NewFeedback) {
  const { data, error } = await requireSupabase().rpc('submit_feedback', {
    p_kind: f.kind,
    p_body: f.body,
    p_page: f.page,
    p_channel: f.channel,
    p_issue: f.issue,
  })
  if (error) fail(error)
  return data
}

export async function fetchMyFeedback() {
  const { data, error } = await requireSupabase().rpc('my_feedback')
  if (error) throw error
  return data
}

export async function fetchFeedbackQueue(status: FeedbackStatus) {
  const { data, error } = await requireSupabase().rpc('feedback_queue', { p_status: status })
  if (error) throw error
  return data
}

export async function answerFeedback(id: string, status: Exclude<FeedbackStatus, 'new'>, reply: string | null) {
  const { error } = await requireSupabase().rpc('answer_feedback', { p_feedback: id, p_status: status, p_reply: reply })
  if (error) fail(error)
}

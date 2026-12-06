import { requireSupabase } from '@/lib/supabase'
import type { IssueCategory } from '@/lib/database.types'
import type { ReportInput } from './schemas'
import type { PreparedPhoto } from './images'

const BUCKET = 'issue-images'

export type ReportFailure = 'rate_limit' | 'too_many_pending' | 'invalid' | 'photo' | 'unknown'

export class ReportError extends Error {
  readonly kind: ReportFailure
  constructor(kind: ReportFailure) {
    super(kind)
    this.kind = kind
  }
}

function classify(error: unknown): ReportFailure {
  const text = typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : ''
  if (text.includes('rate_limit')) return 'rate_limit'
  if (text.includes('too_many_pending')) return 'too_many_pending'
  if (text.includes('invalid_input')) return 'invalid'
  if (text.includes('invalid_image')) return 'photo'
  return 'unknown'
}

/** Uploads photos, then submits the report (and its road, if known). If anything fails, uploaded photos are removed again. */
export async function submitReport(input: ReportInput, photos: PreparedPhoto[], road: string | null = null): Promise<string> {
  const supabase = requireSupabase()
  const paths: string[] = []
  try {
    for (const photo of photos) {
      const path = `${crypto.randomUUID()}/${crypto.randomUUID()}.${photo.ext}`
      const { error } = await supabase.storage
        .from(BUCKET)
        .upload(path, photo.blob, { contentType: photo.blob.type, upsert: false })
      if (error) throw new ReportError('photo')
      paths.push(path)
    }
    const { data, error } = await supabase.rpc('submit_issue', {
      p_category: input.category,
      p_title: input.title,
      p_description: input.description === '' ? null : input.description,
      p_lat: input.lat,
      p_lng: input.lng,
      p_severity: input.severity,
      p_place_label: input.placeLabel === '' ? null : input.placeLabel,
      p_image_paths: paths,
    })
    if (error) throw new ReportError(classify(error))
    // The road groups reports into road stretches. The report is already sent, so a failure here is not fatal.
    if (road) await supabase.rpc('set_my_report_road', { p_issue: data, p_road: road }).then(() => undefined, () => undefined)
    return data
  } catch (error) {
    if (paths.length > 0) await supabase.storage.from(BUCKET).remove(paths).catch(() => undefined)
    throw error instanceof ReportError ? error : new ReportError('unknown')
  }
}

export async function fetchMyIssues() {
  const { data, error } = await requireSupabase().rpc('my_issues')
  if (error) throw error
  return data
}

/** Short-lived links so the owner can see photos of reports that are not public yet. */
export async function signedPhotoUrls(paths: string[]): Promise<Record<string, string>> {
  if (paths.length === 0) return {}
  const { data, error } = await requireSupabase().storage.from(BUCKET).createSignedUrls(paths, 600)
  if (error) throw error
  const urls: Record<string, string> = {}
  for (const row of data) if (row.path && row.signedUrl) urls[row.path] = row.signedUrl
  return urls
}

export type EditFailure = 'not_editable' | 'resubmit_limit' | 'is_duplicate' | 'too_many_pending' | 'invalid' | 'unknown'

export class EditError extends Error {
  readonly kind: EditFailure
  constructor(kind: EditFailure) {
    super(kind)
    this.kind = kind
  }
}

function editFailure(error: unknown): never {
  const text = typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : ''
  for (const kind of ['not_editable', 'resubmit_limit', 'is_duplicate', 'too_many_pending'] as const) {
    if (text.includes(kind)) throw new EditError(kind)
  }
  throw new EditError(text.includes('invalid_input') ? 'invalid' : 'unknown')
}

export type ReportEdit = { category: IssueCategory; title: string; description: string; severity: number | null }

/** Corrects a pending report, or corrects a rejected one and sends it back for review. */
export async function editMyReport(id: string, edit: ReportEdit) {
  const { data, error } = await requireSupabase().rpc('edit_my_report', {
    p_issue: id,
    p_category: edit.category,
    p_title: edit.title.trim(),
    p_description: edit.description.trim() || null,
    p_severity: edit.severity,
  })
  if (error) editFailure(error)
  return data
}

/** Deletes a pending or rejected report, then its photos (allowed once they are no longer attached). */
export async function withdrawMyReport(id: string) {
  const supabase = requireSupabase()
  const { data, error } = await supabase.rpc('withdraw_my_report', { p_issue: id })
  if (error) editFailure(error)
  if (data && data.length > 0) await supabase.storage.from(BUCKET).remove(data).catch(() => undefined)
}

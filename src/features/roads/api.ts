import { requireSupabase } from '@/lib/supabase'
import type { AreaKind } from '@/lib/database.types'

export async function fetchAreaRoads(kind: AreaKind, code: string) {
  const { data, error } = await requireSupabase().rpc('area_roads', { p_kind: kind, p_code: code })
  if (error) throw error
  return data
}

export async function fetchIssueRoad(issue: string) {
  const { data, error } = await requireSupabase().rpc('issue_road', { p_issue: issue })
  if (error) throw error
  return data[0] ?? null
}

/** Moderators only; the database checks the role. */
export async function setIssueRoad(issue: string, road: string | null) {
  const { error } = await requireSupabase().rpc('set_issue_road', { p_issue: issue, p_road: road })
  if (error) throw error
}

/** A road name the database accepts: 2 to 120 characters with at least one letter or digit. */
export function validRoad(text: string) {
  const t = text.trim()
  return t.length >= 2 && t.length <= 120 && /[\p{L}\p{N}]/u.test(t)
}

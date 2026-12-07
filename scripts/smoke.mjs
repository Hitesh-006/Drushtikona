#!/usr/bin/env node
// Checks the real hosted project the way a stranger on the internet would see it: with the public key only.
// Nothing is written. Run it after every `db push` and before sharing the site:
//
//   npm run smoke            (reads VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY from .env.local)
//
// The hourly GitHub workflow (.github/workflows/smoke.yml) runs it too. When SUPABASE_SERVICE_ROLE_KEY is also set
// (only there, as a repository secret), the result is recorded so the status page can show an uptime history.
// The checks themselves always use the public key.
//
// The browser tests use a fake back end; this is the check that the real one is locked down and has its data.
import { createClient } from '@supabase/supabase-js'

/** Tables nobody may read directly. (issue_images and localities are readable on purpose, limited by RLS.) */
export const CLOSED_TABLES = [
  'audit_logs', 'authority_channels', 'comment_flags', 'complaints', 'districts', 'feedback', 'issue_comments',
  'issue_events', 'issue_supports', 'issues', 'job_runs', 'notifications', 'profiles', 'resolution_claims',
  'resolution_photos', 'resolution_votes', 'survey_answers', 'survey_questions', 'survey_responses', 'surveys',
  'user_roles', 'wards',
]
/** Functions that need an account, a moderator or the server key: a visitor must be refused. */
export const REFUSED_CALLS = [
  ['submit_issue', { p_category: 'pothole', p_title: 'Smoke test', p_description: null, p_lat: 12.97, p_lng: 77.59 }],
  ['record_complaint', { p_issue: '00000000-0000-0000-0000-000000000000' }],
  ['submit_feedback', { p_kind: 'bug', p_body: 'Smoke test message' }],
  ['moderation_queue', {}],
  ['feedback_queue', {}],
  ['staff_list', {}],
  ['grant_role', { p_email: 'nobody@example.com', p_role: 'admin' }],
  ['orphan_photos', { p_limit: 1 }],
  ['record_job_run', { p_job: 'photo_cleanup', p_ok: true }],
  ['bootstrap_admin', { p_email: 'nobody@example.com' }],
]

/** The public key must be the publishable one. A secret key in the website would let anyone do anything. */
export function keyKind(key) {
  if (!key) return 'missing'
  if (key.startsWith('sb_publishable_')) return 'publishable'
  if (key.startsWith('sb_secret_')) return 'secret'
  const payload = key.split('.')[1]
  if (payload) {
    try {
      const role = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role
      if (role === 'anon') return 'publishable'
      if (role === 'service_role') return 'secret'
    } catch {
      // not a JWT
    }
  }
  return 'unknown'
}

/** Runs every check; returns [{ name, ok, detail }]. Never writes anything. */
export async function smoke(supabase, { url, key, site, fetcher = fetch }) {
  const results = []
  const check = async (name, run) => {
    try {
      const detail = await run()
      results.push({ name, ok: true, detail: detail ?? '' })
    } catch (error) {
      results.push({ name, ok: false, detail: error instanceof Error ? error.message : String(error) })
    }
  }
  const fail = (message) => {
    throw new Error(message)
  }

  await check('The website key is the public (publishable) key', async () => {
    const kind = keyKind(key)
    if (kind !== 'publishable') fail(`the key in .env.local looks ${kind}; use the publishable key, never the secret one`)
  })
  await check('Sign-in service answers', async () => {
    const res = await fetcher(`${url}/auth/v1/health`, { headers: { apikey: key } })
    if (!res.ok) fail(`HTTP ${res.status}`)
  })
  await check('Database answers', async () => {
    const { data, error } = await supabase.rpc('system_status')
    if (error) fail(error.message)
    return `${data[0].published_total} public reports, ${data[0].pending_now} waiting for review`
  })
  await check('Private tables cannot be read', async () => {
    const open = []
    for (const table of CLOSED_TABLES) {
      const { data, error } = await supabase.from(table).select('*').limit(1)
      if (!error && data && data.length > 0) open.push(table)
    }
    if (open.length) fail(`a visitor can read: ${open.join(', ')}`)
    return `${CLOSED_TABLES.length} tables checked`
  })
  await check('Actions that need an account or a role are refused', async () => {
    const allowed = []
    const missing = []
    for (const [fn, args] of REFUSED_CALLS) {
      const { error } = await supabase.rpc(fn, args)
      if (!error) allowed.push(fn)
      // A refusal only counts if the function exists: "not found" means this check or the database is out of date.
      else if (error.code === 'PGRST202' || /could not find the function/i.test(error.message)) missing.push(fn)
    }
    if (allowed.length) fail(`a visitor could call: ${allowed.join(', ')}`)
    if (missing.length) fail(`not found in the database (run db push?): ${missing.join(', ')}`)
    return `${REFUSED_CALLS.length} functions checked`
  })
  // Supabase cannot allow viewing a photo without also allowing it to be listed, so a visitor can list the photos
  // of public reports (they are on the issue pages anyway; folder names are random, not user ids). What must never
  // be visible is any other photo: of a pending or rejected report, or one never attached to a report.
  await check('A visitor sees only photos of public reports', async () => {
    const bucket = supabase.storage.from('issue-images')
    const visible = []
    const top = await bucket.list('', { limit: 100 })
    if (top.error) return 'the bucket cannot be listed at all'
    for (const folder of top.data ?? []) {
      const inner = await bucket.list(folder.name, { limit: 100 })
      for (const file of inner.data ?? []) visible.push(`${folder.name}/${file.name}`)
    }
    if (visible.length === 0) return 'no photos visible'
    // The map query takes at most 15° a side, so India is covered in nine tiles.
    const ids = new Set()
    for (const lng of [60, 74, 88]) {
      for (const lat of [0, 14, 28]) {
        const issues = await supabase.rpc('issues_in_bounds', { min_lng: lng, min_lat: lat, max_lng: lng + 14, max_lat: lat + 14, max_rows: 300 })
        if (issues.error) fail(issues.error.message)
        for (const { id } of issues.data) ids.add(id)
      }
    }
    const allowed = new Set()
    for (const id of ids) {
      const [detail, timeline] = await Promise.all([supabase.rpc('issue_detail', { p_issue: id }), supabase.rpc('issue_timeline', { p_issue: id })])
      for (const path of detail.data?.[0]?.image_paths ?? []) allowed.add(path)
      for (const event of timeline.data ?? []) for (const path of event.image_paths ?? []) allowed.add(path)
    }
    const extra = visible.filter((path) => !allowed.has(path))
    if (extra.length) fail(`${extra.length} photo(s) visible that belong to no public report, e.g. ${extra[0]}`)
    return `${visible.length} public photo(s) visible, as intended`
  })
  await check('Ward and district boundaries are loaded', async () => {
    const wards = await supabase.rpc('ward_outlines')
    const districts = await supabase.rpc('district_outlines')
    if (wards.error) fail(wards.error.message)
    if (districts.error) fail(districts.error.message)
    if (wards.data.length === 0 && districts.data.length === 0) fail('no wards or districts; run db push')
    return `${wards.data.length} wards, ${districts.data.length} districts`
  })
  await check('Official complaint channels are loaded', async () => {
    const { data, error } = await supabase.rpc('coverage')
    if (error) fail(error.message)
    const channels = data.reduce((n, row) => n + row.channels, 0)
    if (channels === 0) fail('no channels; run db push')
    return `${channels} channels`
  })
  if (site) {
    await check('The website answers deep links, with its security headers', async () => {
      if (!site.startsWith('https://')) fail('SITE_URL must start with https://')
      // A page address the server has no file for: the host must still send the app, not a 404.
      const res = await fetcher(new URL('/wards/smoke-check', site), { redirect: 'follow', headers: browserVisit })
      if (!res.ok) fail(`HTTP ${res.status} for a page address; check not_found_handling in wrangler.jsonc`)
      if (!(res.headers.get('content-type') ?? '').includes('text/html')) fail('the page is not HTML')
      const csp = res.headers.get('content-security-policy') ?? ''
      if (!csp) fail('no Content-Security-Policy header; is dist/_headers deployed?')
      if (!csp.includes(new URL(url).origin)) fail('the security policy does not allow this database; rebuild with the right VITE_SUPABASE_URL')
      if (res.headers.get('x-frame-options') !== 'DENY') fail('X-Frame-Options is missing')
    })
  }
  return results
}

/** Sent like a browser opening the page: Cloudflare serves the app for page addresses on navigation. */
const browserVisit = { accept: 'text/html', 'sec-fetch-mode': 'navigate' }

/** One short line for the status history: which checks failed, never any data. */
export function summary(results) {
  const failed = results.filter((r) => !r.ok).map((r) => r.name)
  return (failed.length ? `Failed: ${failed.join('; ')}` : `All ${results.length} checks passed`).slice(0, 300)
}

/** Records the run with the server key. A failure to record is reported but does not change the result. */
export async function recordRun(admin, results) {
  const { error } = await admin.rpc('record_job_run', { p_job: 'live_check', p_ok: results.every((r) => r.ok), p_detail: summary(results) })
  return error ? error.message : null
}

if (process.argv[1]?.endsWith('smoke.mjs')) {
  const url = process.env.VITE_SUPABASE_URL
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!url || !key) {
    console.error('VITE_SUPABASE_URL or VITE_SUPABASE_PUBLISHABLE_KEY is missing. Run it as: npm run smoke')
    process.exit(1)
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  // Optional: the deployed site's address (for example https://drushtikona.<name>.workers.dev).
  const site = process.env.SITE_URL || undefined
  const results = await smoke(supabase, { url, key, site })
  for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.detail ? `: ${r.detail}` : ''}`)
  const failed = results.filter((r) => !r.ok).length
  console.log(failed ? `\n${failed} check(s) failed.` : '\nAll checks passed.')
  const serverKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (serverKey) {
    const admin = createClient(url, serverKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const problem = await recordRun(admin, results)
    console.log(problem ? `Could not record this run: ${problem}` : 'Recorded for the status page.')
  }
  process.exit(failed ? 1 : 0)
}

import { describe, expect, it, vi } from 'vitest'
import { makeAdmin } from './make-admin.mjs'
import { CLOSED_TABLES, keyKind, recordRun, REFUSED_CALLS, smoke, summary } from './smoke.mjs'

const jwt = (role: string) => `x.${Buffer.from(JSON.stringify({ role })).toString('base64url')}.y`

/** A fake project: everything is locked down unless a test opens a hole. */
function project(holes: { table?: string; rpc?: string; leak?: boolean; noData?: boolean } = {}) {
  return {
    from: (table: string) => ({
      select: () => ({ limit: async () => (table === holes.table ? { data: [{ id: 1 }], error: null } : { data: null, error: { message: 'permission denied' } }) }),
    }),
    rpc: async (fn: string, args: unknown = {}) => {
      if (fn === 'system_status') return { data: [{ published_total: 12, pending_now: 2 }], error: null }
      if (fn === 'ward_outlines') return { data: holes.noData ? [] : new Array(369).fill({}), error: null }
      if (fn === 'district_outlines') return { data: holes.noData ? [] : new Array(31).fill({}), error: null }
      if (fn === 'coverage') return { data: holes.noData ? [] : [{ channels: 4 }, { channels: 2 }], error: null }
      if (fn === 'issues_in_bounds') {
        // Like the real function: refuses windows over 15° a side.
        const b = args as { min_lng: number; max_lng: number; min_lat: number; max_lat: number }
        if (b.max_lng - b.min_lng > 15 || b.max_lat - b.min_lat > 15) return { data: null, error: { message: 'bounds too large' } }
        return { data: b.min_lng === 74 && b.min_lat === 0 ? [{ id: 'i1' }] : [], error: null }
      }
      if (fn === 'issue_detail') return { data: [{ image_paths: ['f1/a.jpg'] }], error: null }
      if (fn === 'issue_timeline') return { data: [{ image_paths: ['f2/after.jpg'] }], error: null }
      return fn === holes.rpc ? { data: null, error: null } : { data: null, error: { message: 'forbidden' } }
    },
    // Two public photos (a report photo and an "after" photo); a leak adds a photo of no public report.
    storage: {
      from: () => ({
        list: async (prefix: string) => {
          if (prefix === '') return { data: [{ name: 'f1' }, { name: 'f2' }, ...(holes.leak ? [{ name: 'f3' }] : [])], error: null }
          return { data: [{ name: prefix === 'f2' ? 'after.jpg' : 'a.jpg' }], error: null }
        },
      }),
    },
  }
}
const ok = vi.fn(async () => new Response('{}', { status: 200 }))
const run = (p: ReturnType<typeof project>, key = 'sb_publishable_abc') => smoke(p, { url: 'https://x.supabase.co', key, fetcher: ok })

describe('smoke test of the hosted project', () => {
  it('passes a locked-down project with its data', async () => {
    const results = await run(project())
    expect(results.filter((r) => !r.ok)).toEqual([])
    expect(results.find((r) => r.name.startsWith('Ward'))?.detail).toBe('369 wards, 31 districts')
    expect(results.find((r) => r.name.startsWith('A visitor sees'))?.detail).toBe('2 public photo(s) visible, as intended')
  })
  it('names every hole it finds', async () => {
    expect((await run(project({ table: 'profiles' }))).find((r) => !r.ok)?.detail).toBe('a visitor can read: profiles')
    expect((await run(project({ rpc: 'bootstrap_admin' }))).find((r) => !r.ok)?.detail).toBe('a visitor could call: bootstrap_admin')
    expect((await run(project({ leak: true }))).find((r) => !r.ok)?.detail).toBe('1 photo(s) visible that belong to no public report, e.g. f3/a.jpg')
    const stale = project()
    stale.rpc = async (fn: string, args: unknown = {}) =>
      fn === 'bootstrap_admin' ? { data: null, error: { code: 'PGRST202', message: 'Could not find the function' } } : project().rpc(fn, args)
    expect((await run(stale)).find((r) => !r.ok)?.detail).toBe('not found in the database (run db push?): bootstrap_admin')
    expect((await run(project({ noData: true }))).filter((r) => !r.ok).map((r) => r.name)).toEqual([
      'Ward and district boundaries are loaded', 'Official complaint channels are loaded',
    ])
  })
  it('refuses a secret key in the website settings', async () => {
    expect(keyKind('sb_secret_123')).toBe('secret')
    expect(keyKind(jwt('service_role'))).toBe('secret')
    expect(keyKind(jwt('anon'))).toBe('publishable')
    expect(keyKind('')).toBe('missing')
    expect((await run(project(), 'sb_secret_123'))[0]).toMatchObject({ ok: false })
  })
  it('checks every private table and every protected function', () => {
    expect(CLOSED_TABLES).toContain('profiles')
    expect(REFUSED_CALLS.map(([fn]) => fn)).toEqual(expect.arrayContaining(['submit_issue', 'orphan_photos', 'bootstrap_admin']))
  })
})

describe('make-admin script', () => {
  it('explains an unknown email and confirms success', async () => {
    const missing = { rpc: async () => ({ data: null, error: { message: 'not_found' } }) }
    expect(await makeAdmin(missing, 'a@b.in')).toEqual({ ok: false, message: 'No account with the email a@b.in. Register first, then run this again.' })
    const fine = { rpc: vi.fn(async () => ({ data: 'u1', error: null })) }
    expect((await makeAdmin(fine, 'a@b.in')).ok).toBe(true)
    expect(fine.rpc).toHaveBeenCalledWith('bootstrap_admin', { p_email: 'a@b.in' })
  })
})

describe('recording the hourly check', () => {
  const passed = [{ name: 'A', ok: true, detail: '' }, { name: 'B', ok: true, detail: 'x' }]
  const failed = [{ name: 'A', ok: true, detail: '' }, { name: 'Sign-in service answers', ok: false, detail: 'HTTP 503' }]

  it('records a pass or the names of the failed checks, never their details', async () => {
    const rpc = vi.fn(async () => ({ data: null, error: null }))
    expect(await recordRun({ rpc }, passed)).toBeNull()
    expect(rpc).toHaveBeenLastCalledWith('record_job_run', { p_job: 'live_check', p_ok: true, p_detail: 'All 2 checks passed' })
    await recordRun({ rpc }, failed)
    expect(rpc).toHaveBeenLastCalledWith('record_job_run', { p_job: 'live_check', p_ok: false, p_detail: 'Failed: Sign-in service answers' })
  })

  it('keeps the line within 300 characters and reports a failure to record', async () => {
    const many = Array.from({ length: 40 }, (_, i) => ({ name: `Check number ${i} with a long name`, ok: false, detail: '' }))
    expect(summary(many)).toHaveLength(300)
    expect(await recordRun({ rpc: async () => ({ data: null, error: { message: 'permission denied' } }) }, passed)).toBe('permission denied')
  })
})

describe('the deployed website', () => {
  const page = (headers: Record<string, string>, status = 200) => vi.fn(async () => new Response('<!doctype html>', { status, headers }))
  const good = {
    'content-type': 'text/html; charset=utf-8',
    'content-security-policy': "default-src 'self'; connect-src 'self' https://x.supabase.co",
    'x-frame-options': 'DENY',
  }
  const siteCheck = async (fetcher: typeof fetch, site = 'https://drushtikona.example.dev') => {
    const results = await smoke(project(), { url: 'https://x.supabase.co', key: 'sb_publishable_abc', site, fetcher })
    return results.find((r) => r.name.startsWith('The website answers'))!
  }

  it('is skipped when no site address is given', async () => {
    expect((await run(project())).some((r) => r.name.startsWith('The website answers'))).toBe(false)
  })

  it('passes when a deep link returns the app with the headers', async () => {
    const fetcher = page(good)
    expect(await siteCheck(fetcher)).toMatchObject({ ok: true })
    expect(fetcher).toHaveBeenCalledWith(new URL('https://drushtikona.example.dev/wards/smoke-check'), {
      redirect: 'follow',
      headers: { accept: 'text/html', 'sec-fetch-mode': 'navigate' },
    })
  })

  it.each([
    ['a 404 for page addresses', page(good, 404), /HTTP 404/],
    ['no security policy', page({ ...good, 'content-security-policy': '' }), /no Content-Security-Policy/],
    ['a policy for another database', page({ ...good, 'content-security-policy': "connect-src 'self' https://other.supabase.co" }), /does not allow this database/],
    ['no frame protection', page({ ...good, 'x-frame-options': '' }), /X-Frame-Options/],
  ])('fails with %s', async (_, fetcher, message) => {
    expect((await siteCheck(fetcher as unknown as typeof fetch)).detail).toMatch(message)
  })

  it('refuses a site address without https', async () => {
    expect((await siteCheck(page(good), 'http://drushtikona.example.dev')).detail).toMatch(/https/)
  })
})

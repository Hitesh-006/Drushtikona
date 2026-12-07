import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'
import { mockSupabase, tinyPng } from './support.ts'

const ID = '77777777-7777-4777-8777-777777777777'
const issue = { id: ID, category: 'pothole', title: 'Pothole near the bakery', description: 'Deep.', status: 'APPROVED', severity: 4, lat: 12.93, lng: 77.58, created_at: '2026-11-01T10:00:00Z', image_paths: [], support_count: 2, comment_count: 0, supported_by_me: false, is_mine: false }
const place = { ward_id: 'w', ward_code: 'GBA2025-South-167', ward_number: 167, ward_name: 'Jayanagar', ward_name_local: null, corporation: 'Bengaluru South', corporation_local: null, city: 'Bengaluru', district_id: 'd', district_code: 'KA-572', district_name: 'Bengaluru Urban', district_name_local: null, state: 'Karnataka', local_lang: 'kn' }
const channels = [{ id: 'c1', scope: 'city', authority: 'GBA', authority_local: null, kind: 'whatsapp', value: '919480685700', note_key: 'escalation', source_url: 'https://example.org', checked_on: '2026-12-05' }]
const complaints = [{ id: 'k1', authority: 'GBA', reference: '1029', filed_on: '2026-11-01', status: 'authority_closed', status_changed_at: '2026-11-15T10:00:00Z', filer_role: 'resident', is_mine: false, kind: 'whatsapp', channel_value: '919480685700' }]
const card = { id: 'w', kind: 'ward', code: 'GBA2025-South-167', number: 167, name: 'Jayanagar', name_local: null, parent: 'Bengaluru South', parent_local: null, city: 'Bengaluru', state: 'Karnataka', local_lang: 'kn', source: 'GBA', valid_from: '2025-11-19', complaints_filed: 7, complaints_answered: 4, complaints_closed: 3, complaints_closed_still_open: 2, complaints_waiting_30: 2 }
const health = { published: 14, resolved: 6, open_now: 8, overdue_now: 3, median_fix_days: 12, recurrences: 2, fix_rate_score: 43, speed_score: 94, backlog_score: 63, recurrence_score: 86, score: 64, open_by_category: { pothole: 5 }, oldest_open: [{ id: ID, title: 'Pothole near the bakery', category: 'pothole', severity: 4, status: 'APPROVED', published_at: '2026-11-01T10:00:00Z' }] }
const roads = [{ stretch: 'a', road_name: '9th Main Road', reports: 4, open_now: 2, fixed: 2, recurrences: 1, repairs_failed: 2, span_m: 340, first_report: '2026-02-01T10:00:00Z', last_report: '2026-11-02T10:00:00Z', lat: 12.93, lng: 77.58, issues: [] }]

// Every page in dark mode passes the same accessibility scan (contrast included) as in light mode.
for (const [name, path] of [['landing', '/'], ['issue', `/issues/${ID}`], ['ward card', '/wards/GBA2025-South-167'], ['areas', '/areas'], ['status', '/status'], ['explore', '/explore'], ['login', '/login']] as const) {
  test(`dark mode is readable: ${name}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('civictrack.theme', 'dark'))
    await mockSupabase(page, { issue, place, channels, complaints, areaCard: card, health, roads, issueRoad: { road_name: '9th Main Road', reports: 4, open_now: 2, fixed: 2, recurrences: 1, repairs_failed: 2, span_m: 340, first_report: null, ward_code: 'GBA2025-South-167', district_code: null } })
    await page.route('https://maps.geoapify.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: tinyPng }))
    await page.goto(path)
    await expect(page.locator('html')).toHaveClass(/dark/)
    await page.waitForTimeout(1200)
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}

for (const [name, path, roles] of [['dashboard', '/dashboard', []], ['report', '/report', []], ['my reports', '/my-reports', []], ['neighbourhood', '/neighbourhood', []], ['notifications', '/notifications', []], ['feedback', '/feedback', []], ['surveys', '/surveys', []], ['moderation', '/moderation', ['moderator']], ['team', '/team', ['admin']], ['profile', '/profile', []]] as const) {
  test(`dark mode is readable when signed in: ${name}`, async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('civictrack.theme', 'dark'))
    await mockSupabase(page, { roles: [...roles], health, myFeedback: [{ id: 'f1', kind: 'bug', body: 'Map is grey.', page: null, status: 'planned', reply: 'Fixed soon.', replied_at: '2026-12-04T10:00:00Z', created_at: '2026-12-01T10:00:00Z', channel_authority: null }] })
    await page.route('https://maps.geoapify.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: tinyPng }))
    await page.goto('/login')
    await page.getByLabel('Email').fill('asha@example.com')
    await page.getByLabel('Password').fill('long-enough')
    await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()
    await expect(page).toHaveURL(/\/dashboard$/)
    await page.goto(path)
    await page.waitForTimeout(1500)
    const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
  })
}

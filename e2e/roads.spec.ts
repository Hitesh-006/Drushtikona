import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { mockSupabase, tinyPng } from './support.ts'

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}
const axe = async (page: Page) => {
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])
}
async function mapServices(page: Page, street: string | null) {
  await page.route('https://maps.geoapify.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng }))
  await page.route('https://api.geoapify.com/**', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*' },
      json: {
        results: [{
          place_id: 'r1', formatted: '12, 9th Main Road, Jayanagar, Bengaluru, 560041, India', lat: 12.93, lon: 77.58, country_code: 'in',
          ...(street ? { street } : {}),
        }],
      },
    }),
  )
}

const ISSUE = '77777777-7777-4777-8777-777777777777'
const issue = {
  id: ISSUE, category: 'pothole', title: 'Pothole back again near the bakery', description: null, status: 'APPROVED', severity: 4,
  lat: 12.93, lng: 77.58, created_at: '2026-11-01T10:00:00Z', image_paths: [], support_count: 2, comment_count: 0,
  supported_by_me: false, is_mine: false,
}
const issueRoad = {
  road_name: '9th Main Road', reports: 4, open_now: 2, fixed: 2, recurrences: 1, repairs_failed: 2, span_m: 340,
  first_report: '2026-02-01T10:00:00Z', ward_code: 'GBA2025-South-167', district_code: 'KA-572',
}

test('the report form fills in the road from the map, and sends it with the report', async ({ page }) => {
  const calls = await mockSupabase(page)
  await mapServices(page, '9th Main Road')
  await logIn(page)
  await page.goto('/report')
  await page.getByLabel('What kind of problem is it?').selectOption('pothole')
  await page.getByLabel('Short title').fill('Deep pothole near the bakery')
  await page.getByLabel('Latitude').fill('12.93')
  await page.getByLabel('Longitude').fill('77.58')
  const road = page.getByLabel('Road (optional)')
  await expect(road).toHaveValue('9th Main Road')
  await expect(page.getByText('Filled in from the map. Correct it if it is wrong.')).toBeVisible()

  await road.fill('9th Main Road, Jayanagar 4th Block')
  await page.getByRole('button', { name: 'Send report' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'waiting for moderator review' })).toBeVisible()
  expect(calls.find((c) => c.path === '/rest/v1/rpc/set_my_report_road')?.body).toEqual({
    p_issue: '99999999-9999-4999-8999-999999999999', p_road: '9th Main Road, Jayanagar 4th Block',
  })
})

test('a road name that is too short is explained, and no road is sent when there is none', async ({ page }) => {
  const calls = await mockSupabase(page)
  await mapServices(page, null)
  await logIn(page)
  await page.goto('/report')
  await page.getByLabel('What kind of problem is it?').selectOption('pothole')
  await page.getByLabel('Short title').fill('Deep pothole near the bakery')
  await page.getByLabel('Latitude').fill('12.93')
  await page.getByLabel('Longitude').fill('77.58')
  await expect(page.getByLabel('Landmark or address note (optional)')).toHaveValue(/9th Main Road/)
  await expect(page.getByLabel('Road (optional)')).toHaveValue('')
  await page.getByLabel('Road (optional)').fill('x')
  await page.getByRole('button', { name: 'Send report' }).click()
  await expect(page.getByText('Write the road name with 2 to 120 characters, or leave it empty.')).toBeVisible()
  expect(calls.some((c) => c.path === '/rest/v1/rpc/submit_issue')).toBe(false)

  await page.getByLabel('Road (optional)').fill('')
  await page.getByRole('button', { name: 'Send report' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'waiting for moderator review' })).toBeVisible()
  expect(calls.some((c) => c.path === '/rest/v1/rpc/set_my_report_road')).toBe(false)
})

test('an issue page shows what happened along its road, linking to the ward’s roads', async ({ page }) => {
  await mockSupabase(page, { issue, issueRoad })
  await page.goto(`/issues/${ISSUE}`)
  await expect(page.getByText('On 9th Main Road')).toBeVisible()
  await expect(page.getByText('Reports on this stretch (about 340 m): 4. Open: 2. Fixed: 2.')).toBeVisible()
  await expect(page.getByText('Repairs that did not last: 2.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'See all roads in this area' })).toHaveAttribute('href', '/wards/GBA2025-South-167#roads')
  await expect(page.getByRole('button', { name: 'Correct the road name' })).toHaveCount(0)
})

test('moderators add or correct the road of a report', async ({ page }) => {
  const calls = await mockSupabase(page, { issue, issueRoad: null, roles: ['moderator'] })
  await logIn(page)
  await page.goto(`/issues/${ISSUE}`)
  await page.getByRole('button', { name: 'Add the road name' }).click()
  await page.getByLabel('Road name').fill('9th Main Road')
  await page.getByRole('button', { name: 'Save road' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/set_issue_road')?.body).toEqual({ p_issue: ISSUE, p_road: '9th Main Road' })
})

const card = {
  id: 'w167', kind: 'ward', code: 'GBA2025-South-167', number: 167, name: 'Jayanagar', name_local: 'ಜಯನಗರ',
  parent: 'Bengaluru South', parent_local: null, city: 'Bengaluru', state: 'Karnataka', local_lang: 'kn',
  source: 'GBA ward map', valid_from: '2025-11-19',
  complaints_filed: 0, complaints_answered: 0, complaints_closed: 0, complaints_closed_still_open: 0, complaints_waiting_30: 0,
}
const health = {
  published: 9, resolved: 3, open_now: 6, overdue_now: 2, median_fix_days: 12, recurrences: 1,
  fix_rate_score: 33, speed_score: 94, backlog_score: 67, recurrence_score: 89, score: 58, open_by_category: { pothole: 6 }, oldest_open: [],
}
const stretch = (over: Record<string, unknown>) => ({
  stretch: 's', road_name: 'Road', reports: 2, open_now: 1, fixed: 1, recurrences: 0, repairs_failed: 0, span_m: 120,
  first_report: '2026-02-01T10:00:00Z', last_report: '2026-11-01T10:00:00Z', lat: 12.93, lng: 77.58, issues: [], ...over,
})

test('report cards list road stretches, the ones whose repairs did not last first', async ({ page }) => {
  await mockSupabase(page, {
    areaCard: card,
    health,
    roads: [
      stretch({
        stretch: 'a', road_name: '9th Main Road', reports: 4, open_now: 2, fixed: 2, repairs_failed: 2, span_m: 340,
        issues: [{ id: ISSUE, title: 'Pothole back again near the bakery', category: 'pothole', status: 'APPROVED', created_at: '2026-11-01T10:00:00Z', resolved_at: null }],
      }),
      stretch({ stretch: 'b', road_name: '30th Cross Road' }),
    ],
  })
  await page.goto('/wards/GBA2025-South-167#roads')
  const roads = page.getByRole('region', { name: 'Roads' })
  await expect(roads.getByText('9th Main Road')).toBeVisible()
  await expect(roads.getByText('Repairs that did not last: 2.')).toBeVisible()
  await expect(roads.getByText('No failed repairs recorded.')).toBeVisible()
  await roads.getByText('9th Main Road').click()
  await expect(roads.getByRole('link', { name: 'Pothole back again near the bakery' })).toHaveAttribute('href', `/issues/${ISSUE}`)
  await axe(page)

  const href = await page.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href')
  expect(decodeURIComponent(href!)).toContain('Road where repairs did not last: 9th Main Road (2).')
})

test('a ward without repeated reports on any road says so', async ({ page }) => {
  await mockSupabase(page, { areaCard: card, health, roads: [] })
  await page.goto('/wards/GBA2025-South-167')
  await expect(page.getByText('No road has two or more reports here yet.')).toBeVisible()
})

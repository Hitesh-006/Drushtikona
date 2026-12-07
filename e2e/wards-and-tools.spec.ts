import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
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
const tiles = (page: Page) =>
  page.route('https://maps.geoapify.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng }))

// Two wards next to the Bengaluru start view (12.9716, 77.5946).
const square = (w: number, s: number) => ({
  type: 'Polygon',
  coordinates: [[[w, s], [w + 0.02, s], [w + 0.02, s + 0.02], [w, s + 0.02], [w, s]]],
})
const wardShapes = [
  { id: 'w1', code: 'GBA2025-167', number: 167, name: 'Jayanagar', corporation: 'Bengaluru South', city: 'Bengaluru', outline: square(77.58, 12.96), bbox: [77.58, 12.96, 77.6, 12.98] },
  { id: 'w2', code: 'GBA2025-168', number: 168, name: 'Basavanagudi', corporation: 'Bengaluru South', city: 'Bengaluru', outline: square(77.6, 12.96), bbox: [77.6, 12.96, 77.62, 12.98] },
]
const wardStats = [{ ward_id: 'w1', open_count: 5, overdue_count: 2, fixed_count: 1, worst_severity: 4, fixed_share: 17 }]

test('zoomed out over Bengaluru, wards are coloured and listed by name; other places keep squares', async ({ page }) => {
  const calls = await mockSupabase(page, {
    wardShapes,
    wardStats,
    cells: [{ cell_x: 2480, cell_y: 420, open_count: 1, overdue_count: 0, fixed_count: 0, worst_severity: 2, fixed_share: null }],
  })
  await tiles(page)
  await page.goto('/explore')
  await expect(page.locator('path.ward-area')).toHaveCount(2)
  await expect(page.locator('path.ward-area.area-filled')).toHaveCount(1)
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/area_grid')?.body?.outside_wards).toBe(true)
  const aside = page.getByRole('complementary', { name: 'Issues in view' })
  await expect(aside.getByRole('heading', { name: 'Wards in view' })).toBeVisible()
  await expect(aside.getByRole('button').first()).toContainText('Jayanagar (ward 167)')
  await expect(aside.getByRole('button').first()).toContainText('5 open, 1 fixed, Mostly still open, Bengaluru South')
  await axe(page)
})

test('My ward is the default neighbourhood view when the home place is inside a ward', async ({ page }) => {
  const calls = await mockSupabase(page, {
    home: { lat: 12.97, lng: 77.59 },
    homeWard: { id: 'w1', code: 'GBA2025-167', number: 167, name: 'Jayanagar', corporation: 'Bengaluru South', city: 'Bengaluru' },
  })
  await logIn(page)
  await page.goto('/neighbourhood')
  await expect(page.getByText('Your home is in Jayanagar (ward 167), Bengaluru South')).toBeVisible()
  await expect(page.getByRole('button', { name: 'My ward' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Jayanagar (ward 167), Bengaluru South, from public reports in the last 180 days.')).toBeVisible()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/ward_health')?.body).toEqual({ p_ward: 'w1' })
  expect(calls.some((c) => c.path === '/rest/v1/rpc/area_health')).toBe(false)
  await page.getByRole('button', { name: '1 km' }).click()
  await expect.poll(() => calls.some((c) => c.path === '/rest/v1/rpc/area_health')).toBe(true)
})

const pending = {
  id: '55555555-5555-4555-8555-555555555555', category: 'pothole', title: 'Pothole near the temple', description: 'Deep.',
  severity: 3, status: 'PENDING_REVIEW', place_label: null, lat: 12.9, lng: 77.6, created_at: '2026-12-01T00:00:00Z',
  image_paths: [], moderation_note: null, duplicate_of: null,
}

test('authors edit a pending report and can withdraw it', async ({ page }) => {
  const calls = await mockSupabase(page, { myIssues: [pending] })
  await logIn(page)
  await page.goto('/my-reports')
  await page.getByRole('button', { name: 'Edit' }).click()
  const form = page.getByRole('form', { name: 'Edit “Pothole near the temple”' })
  await form.getByLabel('Short title').fill('Hey')
  await form.getByRole('button', { name: 'Save changes' }).click()
  await expect(form.getByText('The title needs 5 to 120 characters')).toBeVisible()
  await form.getByLabel('Short title').fill('Pothole near the temple gate')
  await form.getByLabel('What kind of problem is it?').selectOption('damaged_road')
  await axe(page)
  await form.getByRole('button', { name: 'Save changes' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/edit_my_report')?.body).toEqual({
    p_issue: pending.id, p_category: 'damaged_road', p_title: 'Pothole near the temple gate', p_description: 'Deep.', p_severity: 3,
  })

  await page.getByRole('button', { name: 'Withdraw' }).click()
  await expect(page.getByText('It and its photos are deleted for good.')).toBeVisible()
  await page.getByRole('button', { name: 'Yes, withdraw' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/withdraw_my_report')?.body).toEqual({ p_issue: pending.id })
  await expect.poll(() => calls.some((c) => c.method === 'DELETE' && c.path === '/storage/v1/object/issue-images')).toBe(true)
})

test('a rejected report can be corrected and sent again; the limit is explained', async ({ page }) => {
  const rejected = { ...pending, status: 'REJECTED', moderation_note: 'Photo is blurry' }
  await mockSupabase(page, { myIssues: [rejected], actionError: 'resubmit_limit' })
  await logIn(page)
  await page.goto('/my-reports')
  await page.getByRole('button', { name: 'Correct and send again' }).click()
  await expect(page.getByText('this is possible twice per report')).toBeVisible()
  await page.getByRole('button', { name: 'Send for review again' }).click()
  await expect(page.getByText('This report has already been sent again twice.')).toBeVisible()
})

test('reports rejected as duplicates offer no edit', async ({ page }) => {
  await mockSupabase(page, { myIssues: [{ ...pending, status: 'REJECTED', duplicate_of: '66666666-6666-4666-8666-666666666666' }] })
  await logIn(page)
  await page.goto('/my-reports')
  await expect(page.getByText('Pothole near the temple')).toBeVisible()
  await expect(page.getByRole('button', { name: /Correct and send again|Withdraw/ })).toHaveCount(0)
})

test('admins add and remove team members; others cannot see the page', async ({ page }) => {
  const staff = [
    { user_id: 'me', display_name: 'Asha', email: 'asha@example.com', roles: ['admin'], since: '2026-11-01T00:00:00Z' },
    { user_id: 'u2', display_name: 'Ravi', email: 'ravi@example.com', roles: ['moderator'], since: '2026-11-20T00:00:00Z' },
  ]
  const calls = await mockSupabase(page, { roles: ['admin'], staff })
  await logIn(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Team and roles' }).click()
  await expect(page).toHaveURL(/\/team$/)
  await expect(page.getByText('ravi@example.com')).toBeVisible()
  await page.getByLabel('Their account email').fill('  meera@example.com ')
  await page.getByRole('button', { name: 'Give role' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/grant_role')?.body).toEqual({ p_email: 'meera@example.com', p_role: 'moderator' })
  await expect(page.getByText('meera@example.com is now a Moderator.')).toBeVisible()
  await page.getByRole('button', { name: 'Remove the Moderator role from Ravi' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/revoke_role')?.body).toEqual({ p_user: 'u2', p_role: 'moderator' })
  await axe(page)
})

test('team page is closed to moderators', async ({ page }) => {
  await mockSupabase(page, { roles: ['moderator'] })
  await logIn(page)
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Team and roles' })).toHaveCount(0)
  await page.goto('/team')
  await expect(page.getByText('Only admins can manage the team.')).toBeVisible()
})

test('dropping the pin suggests a landmark, without overwriting what the resident typed', async ({ page }) => {
  await mockSupabase(page)
  await tiles(page)
  const reverse: string[] = []
  await page.route('https://api.geoapify.com/**', (route) => {
    reverse.push(route.request().url())
    return route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*' },
      json: { results: [{ place_id: 'r1', formatted: '9th Main Road, Jayanagar, Bengaluru, 560041, India', lat: 12.93, lon: 77.58, country_code: 'in' }] },
    })
  })
  await logIn(page)
  await page.goto('/report')
  await page.getByLabel('Latitude').fill('12.93')
  await page.getByLabel('Longitude').fill('77.58')
  const landmark = page.getByLabel('Landmark or address note (optional)')
  await expect(landmark).toHaveValue('9th Main Road, Jayanagar, Bengaluru')
  await expect(page.getByText('Filled in from the map pin.')).toBeVisible()
  expect(reverse.some((u) => u.includes('/v1/geocode/reverse'))).toBe(true)

  await landmark.fill('Opposite the temple')
  await page.getByLabel('Longitude').fill('77.581')
  await page.waitForTimeout(1200)
  await expect(landmark).toHaveValue('Opposite the temple')
})

// A district around the Bengaluru wards, and one to the south-west.
const box = (w: number, s: number, e: number, n: number) => ({
  type: 'Polygon',
  coordinates: [[[w, s], [e, s], [e, n], [w, n], [w, s]]],
})
const districtShapes = [
  {
    id: 'd1', code: 'KA-572', name: 'Bengaluru Urban', name_local: 'ಬೆಂಗಳೂರು ನಗರ', local_lang: 'kn', state: 'Karnataka',
    outline: box(77.4, 12.8, 77.8, 13.2), outline_outside_wards: box(77.4, 13.0, 77.8, 13.2), bbox: [77.4, 12.8, 77.8, 13.2],
  },
  {
    id: 'd2', code: 'KA-542', name: 'Mandya', name_local: 'ಮಂಡ್ಯ', local_lang: 'kn', state: 'Karnataka',
    outline: box(76.4, 12.2, 77.3, 12.9), outline_outside_wards: null, bbox: [76.4, 12.2, 77.3, 12.9],
  },
]
const districtStats = [
  { district_id: 'd1', open_count: 3, overdue_count: 1, fixed_count: 9, worst_severity: 3, fixed_share: 75 },
  { district_id: 'd2', open_count: 6, overdue_count: 4, fixed_count: 1, worst_severity: 5, fixed_share: 14 },
]

test('with wards in view, the district is coloured only outside them and squares stay outside districts', async ({ page }) => {
  const calls = await mockSupabase(page, { wardShapes, wardStats, districtShapes, districtStats })
  await tiles(page)
  await page.goto('/explore')
  await expect(page.locator('path.ward-area')).toHaveCount(2)
  await expect(page.locator('path.district-area')).toHaveCount(2)
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/district_stats')?.body?.outside_wards).toBe(true)
  const grid = calls.find((c) => c.path === '/rest/v1/rpc/area_grid')?.body
  expect(grid).toMatchObject({ outside_wards: true, outside_districts: true })
})

test('zoomed out further, whole districts are coloured and listed', async ({ page }) => {
  const calls = await mockSupabase(page, { wardShapes, wardStats, districtShapes, districtStats })
  await tiles(page)
  await page.goto('/explore')
  await expect(page.locator('path.ward-area')).toHaveCount(2)
  // Two steps out (11 → 9), below the zoom where wards are drawn.
  const zoomOut = page.getByRole('button', { name: 'Zoom out' })
  await zoomOut.click()
  await expect(page.locator('.leaflet-container')).not.toHaveClass(/leaflet-zoom-anim/)
  await page.waitForTimeout(400)
  await zoomOut.click()
  await expect(page.locator('path.ward-area')).toHaveCount(0)
  await expect(page.locator('path.district-area.area-filled')).toHaveCount(2)
  await expect.poll(() => calls.filter((c) => c.path === '/rest/v1/rpc/district_stats').at(-1)?.body?.outside_wards).toBe(false)
  const aside = page.getByRole('complementary', { name: 'Issues in view' })
  await expect(aside.getByRole('heading', { name: 'Districts in view' })).toBeVisible()
  await expect(aside.getByText('Mandya district')).toBeVisible()
  await expect(aside.getByText('Bengaluru Urban district')).toBeVisible()
  await axe(page)
})

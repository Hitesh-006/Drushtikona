import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase } from './support.ts'

const cors = { 'access-control-allow-origin': '*' }
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
const places = {
  results: [
    { place_id: 'p1', formatted: 'Jayanagar, Bengaluru, Karnataka, India', name: 'Jayanagar', city: 'Bengaluru', state: 'Karnataka', country_code: 'in', lat: 12.925, lon: 77.593 },
    { place_id: 'p2', formatted: 'Jayanagar 3rd Block, Bengaluru, Karnataka, India', name: 'Jayanagar 3rd Block', city: 'Bengaluru', state: 'Karnataka', country_code: 'in', lat: 12.93, lon: 77.58 },
  ],
}
const issues = [
  { id: '11111111-1111-1111-1111-111111111111', category: 'pothole', title: 'Pothole on 5th Main', description: 'Deep pothole near the signal.', status: 'APPROVED', severity: 4, lat: 12.925, lng: 77.593, created_at: '2026-11-01T00:00:00Z' },
  { id: '22222222-2222-2222-2222-222222222222', category: 'garbage', title: 'Garbage pile at the corner', description: null, status: 'RECURRING', severity: null, lat: 12.926, lng: 77.594, created_at: '2026-11-05T00:00:00Z' },
]

async function mockGeoapify(page: Page, autocomplete: { status?: number } = {}) {
  const searches: URL[] = []
  await page.route('https://api.geoapify.com/**', (route) => {
    searches.push(new URL(route.request().url()))
    return route.fulfill({ status: autocomplete.status ?? 200, headers: cors, json: places })
  })
  await page.route('https://maps.geoapify.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: png }),
  )
  return searches
}

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

const options = (page: Page) => page.getByRole('listbox', { name: 'Matching places' }).getByRole('option')
const search = (page: Page) => page.getByRole('combobox', { name: 'Search for a locality' })

/** Choosing a place zooms to street level, where individual reports are shown. */
async function goToStreet(page: Page) {
  await search(page).fill('jayan')
  await expect(options(page)).toHaveCount(2)
  await options(page).first().click()
}

test('search waits for three letters, then suggests places and caches repeats', async ({ page }) => {
  await mockSupabase(page)
  const searches = await mockGeoapify(page)
  await page.goto('/explore')
  await search(page).fill('ja')
  await page.waitForTimeout(600)
  expect(searches).toHaveLength(0)

  await search(page).fill('jayan')
  await expect(options(page)).toHaveCount(2)
  expect(searches).toHaveLength(1)
  expect(searches[0]?.searchParams.get('filter')).toBe('countrycode:in')
  expect(searches[0]?.searchParams.get('apiKey')).toBe('e2e-geoapify-key')

  await search(page).fill('jayanagar')
  await expect.poll(() => searches.length).toBe(2)
  await search(page).fill('jayan')
  await page.waitForTimeout(600)
  expect(searches).toHaveLength(2)
})

test('typing quickly sends one request', async ({ page }) => {
  await mockSupabase(page)
  const searches = await mockGeoapify(page)
  await page.goto('/explore')
  await search(page).pressSequentially('jayanagar')
  await expect(options(page)).toHaveCount(2)
  expect(searches).toHaveLength(1)
})

test('choosing a place with the keyboard moves the map and loads issues for that area', async ({ page }) => {
  const calls = await mockSupabase(page, { issues })
  await mockGeoapify(page)
  await page.goto('/explore')
  await search(page).fill('jayan')
  await expect(options(page)).toHaveCount(2)
  await search(page).press('ArrowDown')
  await search(page).press('Enter')
  await expect(search(page)).toHaveValue('Jayanagar, Bengaluru, Karnataka, India')
  await expect(options(page)).toHaveCount(0)

  await expect
    .poll(() => {
      const last = calls.filter((c) => c.path === '/rest/v1/rpc/issues_in_bounds').at(-1)?.body as
        | { min_lat: number; max_lat: number; min_lng: number; max_lng: number }
        | undefined
      return !!last && last.min_lat < 12.925 && last.max_lat > 12.925 && last.min_lng < 77.593 && last.max_lng > 77.593
    })
    .toBe(true)
  await expect(page.getByRole('button', { name: /Pothole on 5th Main/ }).first()).toBeVisible()
  // Two reports a short walk apart gather into one numbered cluster at this zoom.
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(1)
  await expect(page.locator('.leaflet-marker-icon')).toHaveText('2')
  await expect(page.getByRole('link', { name: 'Geoapify' })).toBeVisible()
  await expect(page.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible()
})

test('Escape closes the list and keeps what was typed', async ({ page }) => {
  await mockSupabase(page)
  await mockGeoapify(page)
  await page.goto('/explore')
  await search(page).fill('jayan')
  await expect(options(page)).toHaveCount(2)
  await search(page).press('Escape')
  await expect(options(page)).toHaveCount(0)
  await expect(search(page)).toHaveValue('jayan')
})

test('choosing a place does not trigger another search', async ({ page }) => {
  await mockSupabase(page)
  const searches = await mockGeoapify(page)
  await page.goto('/explore')
  await search(page).fill('jayan')
  await expect(options(page)).toHaveCount(2)
  await options(page).first().click()
  await page.waitForTimeout(800)
  expect(searches).toHaveLength(1)
})

test('the map has an accessible name and a full list is flagged', async ({ page }) => {
  const many = Array.from({ length: 300 }, (_, i) => ({ ...issues[0], id: `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`, title: `Issue ${i}` }))
  await mockSupabase(page, { issues: many })
  await mockGeoapify(page)
  await page.goto('/explore')
  await goToStreet(page)
  await expect(page.getByRole('region', { name: 'Map of verified issues' })).toBeVisible()
  await expect(page.getByText('Showing the newest 300 issues.')).toBeVisible()
})

test('selecting an issue shows its details', async ({ page }) => {
  await mockSupabase(page, { issues })
  await mockGeoapify(page)
  await page.goto('/explore')
  await goToStreet(page)
  await page.getByRole('button', { name: /Pothole on 5th Main/ }).first().click()
  const detail = page.getByRole('region', { name: 'Pothole on 5th Main' })
  await expect(detail.getByText('Open', { exact: true })).toBeVisible()
  await expect(detail.getByText('4 of 5')).toBeVisible()
  await expect(detail.getByText('Deep pothole near the signal.')).toBeVisible()
  await page.getByRole('complementary', { name: 'Issues in view' }).getByRole('button', { name: /Garbage pile/ }).click()
  await expect(page.getByRole('region', { name: 'Garbage pile at the corner' }).getByText('Not yet rated')).toBeVisible()
})

test('filters are sent to the database', async ({ page }) => {
  const calls = await mockSupabase(page, { issues })
  await mockGeoapify(page)
  await page.goto('/explore')
  await goToStreet(page)
  await page.locator('label', { hasText: 'Pothole' }).click()
  await expect(page.getByLabel('Pothole', { exact: true })).toBeChecked()
  await page.getByLabel('Minimum severity').selectOption('3')
  await expect
    .poll(() => {
      const last = calls.filter((c) => c.path === '/rest/v1/rpc/issues_in_bounds').at(-1)?.body as Record<string, unknown> | undefined
      return JSON.stringify([last?.categories, last?.min_severity])
    })
    .toBe(JSON.stringify([['pothole'], 3]))
})

test('empty areas say so', async ({ page }) => {
  await mockSupabase(page)
  await mockGeoapify(page)
  await page.goto('/explore')
  await expect(page.getByText('No approved reports in this view.')).toBeVisible()
  await goToStreet(page)
  await expect(page.getByText('No verified issues in this view.')).toBeVisible()
})

test('visitors are invited to log in to save; residents can save a home locality', async ({ page }) => {
  const calls = await mockSupabase(page)
  await mockGeoapify(page)
  await page.goto('/explore')
  await search(page).fill('jayan')
  await options(page).first().click()
  await expect(page.getByRole('link', { name: /Log in to save/ })).toBeVisible()

  await logIn(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Explore map' }).click()
  await search(page).fill('jayan')
  await options(page).first().click()
  await page.getByRole('button', { name: 'Use as my home locality' }).click()
  await expect(page.getByText('Home locality saved.')).toBeVisible()
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
    home_locality_text: 'Jayanagar, Bengaluru',
    home_place_ref: 'p1',
    home_lat: 12.925,
    home_lng: 77.593,
    home_city: 'Bengaluru',
    home_country_code: 'IN',
  })
})

test('dashboard lists real nearby issues for the saved home place', async ({ page }) => {
  const calls = await mockSupabase(page, {
    home: { lat: 12.925, lng: 77.593 },
    issues: issues.map((issue, i) => ({ ...issue, distance_m: 480 + i * 1000 })),
  })
  await logIn(page)
  await expect(page.getByText('Pothole on 5th Main')).toBeVisible()
  await expect(page.getByText(/480 m away/)).toBeVisible()
  expect(calls.find((c) => c.path === '/rest/v1/rpc/issues_nearby')?.body).toMatchObject({
    center_lat: 12.925,
    center_lng: 77.593,
    radius_m: 2000,
  })
})

test('dashboard invites users without a home place to choose one', async ({ page }) => {
  await mockSupabase(page)
  await logIn(page)
  await expect(page.getByText(/Choose your home locality on the/)).toBeVisible()
})

for (const [status, message] of [
  [429, /daily place search limit/],
  [401, /key was refused/],
] as const) {
  test(`search explains a ${status} answer`, async ({ page }) => {
    await mockSupabase(page)
    await mockGeoapify(page, { status })
    await page.goto('/explore')
    await search(page).fill('jayan')
    await expect(page.getByRole('status').filter({ hasText: message })).toBeVisible()
    await expect(options(page)).toHaveCount(0)
  })
}

test('explore fits a phone and has no accessibility violations', async ({ page }) => {
  await mockSupabase(page, { issues })
  await mockGeoapify(page)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/explore')
  await search(page).fill('jayan')
  await expect(options(page)).toHaveCount(2)
  await search(page).press('ArrowDown')
  await search(page).press('Enter')
  await page.getByRole('button', { name: /Pothole on 5th Main/ }).first().waitFor()
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  const violations = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([])
})

const cells = [
  // Cells of 1/32° at zoom 11 around Bengaluru: x = floor(lng × 32), y = floor(lat × 32).
  { cell_x: 2483, cell_y: 413, open_count: 6, overdue_count: 2, fixed_count: 1, worst_severity: 5, fixed_share: 14 },
  { cell_x: 2484, cell_y: 414, open_count: 1, overdue_count: 0, fixed_count: 4, worst_severity: 2, fixed_share: 80 },
  { cell_x: 2482, cell_y: 415, open_count: 1, overdue_count: 0, fixed_count: 0, worst_severity: 3, fixed_share: null },
]

test('zoomed out, the map colours areas instead of piling up pins, and filters apply', async ({ page }) => {
  const calls = await mockSupabase(page, { issues, cells })
  await mockGeoapify(page)
  await page.goto('/explore')
  await expect(page.locator('path.area-cell')).toHaveCount(3)
  await expect(page.locator('.leaflet-marker-icon')).toHaveCount(0)
  expect(calls.some((c) => c.path === '/rest/v1/rpc/issues_in_bounds')).toBe(false)
  expect(calls.find((c) => c.path === '/rest/v1/rpc/area_grid')?.body).toMatchObject({ cell_deg: 0.03125, categories: null })
  await expect(page.getByText('Area colour: share of reported problems fixed')).toBeVisible()
  const aside = page.getByRole('complementary', { name: 'Issues in view' })
  await expect(aside.getByText('8', { exact: true })).toBeVisible() // open problems in view
  await expect(aside.getByRole('button')).toHaveCount(3)
  await expect(aside.getByRole('button').first()).toContainText('6 open, 1 fixed')
  await expect(aside.getByRole('button').first()).toContainText('Mostly still open')

  const violations = (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations
  expect(violations).toEqual([])

  await page.locator('label', { hasText: 'Pothole' }).click()
  await expect.poll(() => calls.filter((c) => c.path === '/rest/v1/rpc/area_grid').at(-1)?.body?.categories).toEqual(['pothole'])
})

test('choosing an area zooms in until individual problems appear', async ({ page }) => {
  const calls = await mockSupabase(page, { issues, cells })
  await mockGeoapify(page)
  await page.goto('/explore')
  await page.getByRole('complementary', { name: 'Issues in view' }).getByRole('button').first().click()
  await expect.poll(() => calls.some((c) => c.path === '/rest/v1/rpc/issues_in_bounds')).toBe(true)
  await expect(page.locator('path.area-cell')).toHaveCount(0)
  await expect(page.getByRole('button', { name: /Pothole on 5th Main/ }).first()).toBeVisible()
})

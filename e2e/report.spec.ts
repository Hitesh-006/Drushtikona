import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase, tinyPng } from './support.ts'

const UID = '00000000-0000-0000-0000-00000000000a'

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

async function mockMapServices(page: Page) {
  await page.route('https://maps.geoapify.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng }),
  )
  await page.route('https://api.geoapify.com/**', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*' },
      json: { results: [{ place_id: 'p1', formatted: 'Jayanagar, Bengaluru, Karnataka, India', name: 'Jayanagar', city: 'Bengaluru', state: 'Karnataka', country_code: 'in', lat: 12.925, lon: 77.593 }] },
    }),
  )
}

async function fillValid(page: Page) {
  await page.getByLabel('What kind of problem is it?').selectOption('pothole')
  await page.getByLabel('Short title').fill('  Deep pothole near the school gate  ')
  await page.getByLabel('Details (optional)').fill('It floods when it rains.')
  await page.getByLabel('How serious is it? (optional)').selectOption('4')
  await page.getByLabel('Latitude').fill('12.9716')
  await page.getByLabel('Longitude').fill('77.5946')
}

const submit = (page: Page) => page.getByRole('button', { name: 'Send report' })

test('sends a report with a photo and tells the person it awaits review', async ({ page }) => {
  const calls = await mockSupabase(page)
  await mockMapServices(page)
  await logIn(page)
  await page.goto('/report')
  await fillValid(page)
  await page.getByLabel('Landmark or address note (optional)').fill('Opposite the bus stop')
  await page.getByLabel(/Photos \(optional/).setInputFiles({ name: 'hole.png', mimeType: 'image/png', buffer: tinyPng })
  await expect(page.getByRole('img', { name: 'Selected photo 1' })).toBeVisible()
  await submit(page).click()

  await expect(page.getByRole('status').filter({ hasText: 'waiting for moderator review' })).toContainText('Deep pothole near the school gate')
  const uploads = calls.filter((c) => c.method === 'POST' && c.path.startsWith('/storage/v1/object/issue-images/'))
  expect(uploads).toHaveLength(1)
  expect(uploads[0]?.path).toMatch(new RegExp('^/storage/v1/object/issue-images/[0-9a-f-]{36}/[0-9a-f-]{36}\\.(webp|jpg)$'))
  const rpc = calls.find((c) => c.path === '/rest/v1/rpc/submit_issue')
  expect(rpc?.body).toMatchObject({
    p_category: 'pothole',
    p_title: 'Deep pothole near the school gate',
    p_description: 'It floods when it rains.',
    p_lat: 12.9716,
    p_lng: 77.5946,
    p_severity: 4,
    p_place_label: 'Opposite the bus stop',
  })
  expect(rpc?.body).not.toHaveProperty('p_status')
  expect(rpc?.body).not.toHaveProperty('p_reporter_id')
  const sent = (rpc?.body?.p_image_paths as string[] | undefined)?.[0] ?? ''
  expect(sent).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(webp|jpg)$/)
  expect(sent).not.toContain(UID)
  await expect(page.getByLabel('Short title')).toHaveValue('')
  await expect(page.getByLabel('Latitude')).toHaveValue('')
})

test('checks the form before contacting the server', async ({ page }) => {
  const calls = await mockSupabase(page)
  await logIn(page)
  await page.goto('/report')
  await submit(page).click()
  await expect(page.getByText('Choose a category')).toHaveCount(2) // option text and error
  await expect(page.getByText('Title needs at least 5 characters')).toBeVisible()
  await expect(page.getByText('Choose the location on the map').first()).toBeVisible()
  expect(calls.some((c) => c.path.includes('submit_issue'))).toBe(false)

  await fillValid(page)
  await page.getByLabel('Latitude').fill('95')
  await submit(page).click()
  await expect(page.getByText('Latitude must be between -90 and 90')).toBeVisible()
  expect(calls.some((c) => c.path.includes('submit_issue'))).toBe(false)
})

test('explains the daily limit in plain words and keeps the form', async ({ page }) => {
  await mockSupabase(page, { submitError: 'rate_limit' })
  await logIn(page)
  await page.goto('/report')
  await fillValid(page)
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('limit of 5 reports')
  await expect(page.getByLabel('Short title')).toHaveValue('  Deep pothole near the school gate  ')
})

test('does not submit when a photo upload fails', async ({ page }) => {
  const calls = await mockSupabase(page, { uploadFails: true })
  await mockMapServices(page)
  await logIn(page)
  await page.goto('/report')
  await fillValid(page)
  await page.getByLabel(/Photos \(optional/).setInputFiles({ name: 'hole.png', mimeType: 'image/png', buffer: tinyPng })
  await submit(page).click()
  await expect(page.getByRole('alert')).toContainText('photo could not be uploaded')
  expect(calls.some((c) => c.path.includes('submit_issue'))).toBe(false)
})

test('refuses files that are not photos, whatever they are called', async ({ page }) => {
  await mockSupabase(page)
  await mockMapServices(page)
  await logIn(page)
  await page.goto('/report')
  await page.getByLabel(/Photos \(optional/).setInputFiles({
    name: 'notes.jpg',
    mimeType: 'image/jpeg',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'),
  })
  await expect(page.getByRole('alert')).toContainText('Use a JPEG, PNG or WebP photo')
  await expect(page.getByRole('img', { name: /Selected photo/ })).toHaveCount(0)
})

test('allows at most four photos and lets one be removed', async ({ page }) => {
  await mockSupabase(page)
  await mockMapServices(page)
  await logIn(page)
  await page.goto('/report')
  const files = Array.from({ length: 5 }, (_, i) => ({ name: `p${i}.png`, mimeType: 'image/png', buffer: tinyPng }))
  await page.getByLabel(/Photos \(optional/).setInputFiles(files)
  await expect(page.getByRole('img', { name: /Selected photo/ })).toHaveCount(4)
  await expect(page.getByRole('alert')).toContainText('Only 4 photos')
  await page.getByRole('button', { name: 'Remove photo 2' }).click()
  await expect(page.getByRole('img', { name: /Selected photo/ })).toHaveCount(3)
})

test('clicking the map and choosing a search result both set the coordinates', async ({ page }) => {
  await mockSupabase(page)
  await mockMapServices(page)
  await logIn(page)
  await page.goto('/report')
  const map = page.getByRole('region', { name: 'Map for choosing the issue location' })
  await expect(map.locator('.leaflet-tile-loaded').first()).toBeVisible()
  await map.locator('.leaflet-container').click({ position: { x: 200, y: 150 } })
  await expect(page.getByLabel('Latitude')).toHaveValue(/^12\./)
  await expect(map.locator('.leaflet-marker-icon')).toHaveCount(1)

  await page.getByRole('combobox', { name: 'Search for a locality' }).fill('jayanagar')
  await page.getByRole('option', { name: /Jayanagar, Bengaluru/ }).click()
  await expect(page.getByLabel('Latitude')).toHaveValue('12.925')
  await expect(page.getByLabel('Longitude')).toHaveValue('77.593')
  await expect(page.getByLabel('Landmark or address note (optional)')).toHaveValue(/Jayanagar/)
})

test('uses the browser location when allowed, and explains when it is not', async ({ browser }) => {
  const context = await browser.newContext({ geolocation: { latitude: 13.01, longitude: 77.55 }, permissions: ['geolocation'] })
  const page = await context.newPage()
  await mockSupabase(page)
  await mockMapServices(page)
  await logIn(page)
  await page.goto('/report')
  await page.getByRole('button', { name: 'Use my current location' }).click()
  await expect(page.getByLabel('Latitude')).toHaveValue('13.01')
  await context.close()

  const denied = await browser.newContext()
  const page2 = await denied.newPage()
  await mockSupabase(page2)
  await mockMapServices(page2)
  await logIn(page2)
  await page2.goto('/report')
  await page2.getByRole('button', { name: 'Use my current location' }).click()
  await expect(page2.getByRole('alert')).toContainText(/permission was denied|could not find/i)
  await denied.close()
})

const mine = [
  { id: 'a1', category: 'pothole', title: 'Deep pothole near school', description: 'Wide hole', severity: 4, status: 'PENDING_REVIEW', place_label: 'By the bus stop', lat: 12.97, lng: 77.59, created_at: '2026-12-01T10:00:00Z', image_paths: [`${UID}/00000000-0000-4000-8000-000000000001.webp`] },
  { id: 'a2', category: 'garbage', title: 'Overflowing bin on 5th Main', description: null, severity: null, status: 'APPROVED', place_label: null, lat: 12.9, lng: 77.5, created_at: '2026-11-20T10:00:00Z', image_paths: [] },
]

test('My reports shows each report with an honest status and its photo', async ({ page }) => {
  await mockSupabase(page, { myIssues: mine })
  await logIn(page)
  await expect(page.getByRole('heading', { name: 'Your reports' })).toBeVisible()
  await page.goto('/my-reports')
  await expect(page.getByText('Waiting for moderator review. Only you can see it.')).toBeVisible()
  await expect(page.getByText('Approved and visible on the public map.')).toBeVisible()
  await expect(page.getByText('Landmark: By the bus stop')).toBeVisible()
  await expect(page.getByRole('img', { name: 'Photo 1 of Deep pothole near school' })).toBeVisible()
})

test('My reports and the dashboard have honest empty and error states', async ({ page }) => {
  await mockSupabase(page)
  await logIn(page)
  await expect(page.getByText('You haven’t sent any reports yet.')).toBeVisible()
  await page.goto('/my-reports')
  await expect(page.getByText('You haven’t reported anything yet.')).toBeVisible()

  await page.route('**/rest/v1/rpc/my_issues', (route) => route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, json: {} }))
  await page.reload()
  await expect(page.getByRole('alert')).toContainText('Could not load your reports.', { timeout: 20_000 })
  await expect(page.getByRole('button', { name: 'Try again' })).toBeVisible()
})

test('redirects signed-out visitors to log in', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('/report')
  await expect(page).toHaveURL(/\/login$/)
})

for (const path of ['/report', '/my-reports']) {
  test(`${path} has no detectable accessibility violations`, async ({ page }) => {
    await mockSupabase(page, { myIssues: mine })
    await mockMapServices(page)
    await logIn(page)
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    if (path === '/report') await expect(page.locator('.leaflet-tile-loaded').first()).toBeVisible()
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze()
    expect(results.violations).toEqual([])
  })
}

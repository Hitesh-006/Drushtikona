import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase } from './support.ts'

const ID = '77777777-7777-4777-8777-777777777777'
const issue = {
  id: ID, category: 'pothole', title: 'Deep pothole near the bus stop', description: 'Two-wheelers swerve to avoid it.',
  status: 'APPROVED', severity: 4, lat: 12.9756, lng: 77.605, created_at: '2026-11-01T10:00:00Z',
  image_paths: [], support_count: 7, comment_count: 0, supported_by_me: false, is_mine: false,
}
const place = {
  ward_id: 'w12', ward_code: 'GBA2025-Central-12', ward_number: 12, ward_name: 'Shivajinagar', ward_name_local: 'ಶಿವಾಜಿನಗರ',
  corporation: 'Bengaluru Central', corporation_local: 'ಬೆಂಗಳೂರು ಕೇಂದ್ರ', city: 'Bengaluru',
  district_id: 'd1', district_code: 'KA-572', district_name: 'Bengaluru Urban', district_name_local: 'ಬೆಂಗಳೂರು ನಗರ',
  state: 'Karnataka', local_lang: 'kn',
}
const gba = {
  id: 'ch1', scope: 'city', authority: 'Greater Bengaluru Authority (GBA)', authority_local: 'ಗ್ರೇಟರ್ ಬೆಂಗಳೂರು ಪ್ರಾಧಿಕಾರ',
  kind: 'whatsapp', value: '919480685700', note_key: null, source_url: 'https://site.bbmp.gov.in/otherservices.html', checked_on: '2026-12-05',
}
const channels = [
  gba,
  { ...gba, id: 'ch2', kind: 'phone', value: '1533' },
  {
    id: 'ch3', scope: 'state', authority: 'Janaspandana, Government of Karnataka', authority_local: null, kind: 'web',
    value: 'https://ipgrs.karnataka.gov.in/', note_key: 'escalation', source_url: 'https://negd.gov.in/isl/Directory/statedata/407', checked_on: '2026-12-05',
  },
]
const filedDaysAgo = (n: number) => new Date(Date.now() + 330 * 60_000 - n * 86_400_000).toISOString().slice(0, 10)
const complaint = (over: Record<string, unknown> = {}) => ({
  id: 'k1', authority: 'Greater Bengaluru Authority (GBA)', reference: 'GBA1234567', filed_on: filedDaysAgo(20), status: 'filed',
  status_changed_at: '2026-11-15T10:00:00Z', filer_role: 'resident', is_mine: false, kind: 'whatsapp', channel_value: '919480685700',
  ...over,
})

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

test('an issue page prepares the complaint, lists official channels and public complaints', async ({ page }) => {
  await mockSupabase(page, { issue, place, channels, complaints: [complaint()] })
  await page.goto(`/issues/${ID}`)
  const section = page.getByRole('region', { name: 'Take it to the authority' })
  await expect(page.getByRole('link', { name: 'Report card: Shivajinagar (ward 12), Bengaluru Central, Bengaluru' })).toHaveAttribute(
    'href',
    '/wards/GBA2025-Central-12',
  )

  const message = section.getByLabel('Message to the authority (you can edit it)')
  await expect(message).toHaveValue(/^Complaint: Pothole – Deep pothole near the bus stop/)
  await expect(message).toHaveValue(/Area: Shivajinagar \(ward 12\), Bengaluru Central, Bengaluru/)
  await expect(message).toHaveValue(new RegExp(`Photos and updates: http://[^/]+/issues/${ID}`))

  const whatsapp = section.getByRole('link', { name: 'WhatsApp 94806 85700' })
  await expect(whatsapp).toHaveAttribute('href', /^https:\/\/wa\.me\/919480685700\?text=Complaint%3A%20Pothole/)
  await expect(section.getByRole('link', { name: 'Call 1533' })).toHaveAttribute('href', 'tel:1533')
  await expect(section.getByText("Karnataka's grievance system", { exact: false })).toBeVisible()

  // Edits travel with the WhatsApp link.
  await message.fill('My own words')
  await expect(whatsapp).toHaveAttribute('href', 'https://wa.me/919480685700?text=My%20own%20words')

  // The same message in Kannada, with Kannada place names.
  await section.getByRole('button', { name: 'ಕನ್ನಡ' }).click()
  await expect(message).toHaveValue(/^ದೂರು: /)
  await expect(message).toHaveValue(/ಶಿವಾಜಿನಗರ/)

  await expect(section.getByText('Complaints filed: 1')).toBeVisible()
  await expect(section.getByText('Complaint number GBA1234567')).toBeVisible()
  await expect(section.getByText('Days without an answer: 20')).toBeVisible()
  await expect(section.getByRole('link', { name: 'Log in to add the complaint number' })).toBeVisible()
  await axe(page)
})

test('residents record the complaint they filed, with checks before anything is sent', async ({ page }) => {
  const calls = await mockSupabase(page, { issue, place, channels })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  const form = page.getByRole('region', { name: 'Take it to the authority' })
  await expect(form.getByLabel('Where you filed it')).toHaveValue('ch1')

  await form.getByLabel('Complaint number (if you got one)').fill('12 34')
  await form.getByRole('button', { name: 'Add complaint' }).click()
  await expect(form.getByLabel('Complaint number (if you got one)')).toHaveAttribute('aria-invalid', 'true')
  expect(calls.some((c) => c.path === '/rest/v1/rpc/record_complaint')).toBe(false)

  await form.getByLabel('Complaint number (if you got one)').fill('GBA/2026/1234567')
  await form.getByRole('button', { name: 'Add complaint' }).click()
  await expect(form.getByText('Added. Everyone can now follow this complaint.')).toBeVisible()
  const body = calls.find((c) => c.path === '/rest/v1/rpc/record_complaint')?.body
  expect(body).toMatchObject({ p_issue: ID, p_channel: 'ch1', p_authority: null, p_reference: 'GBA/2026/1234567' })
  expect(body?.p_filed_on).toMatch(/^\d{4}-\d{2}-\d{2}$/)

  // Another office, typed by hand.
  await form.getByLabel('Where you filed it').selectOption('other')
  await form.getByLabel('Name of the office').fill('Ward office, Shivajinagar')
  await form.getByRole('button', { name: 'Add complaint' }).click()
  await expect
    .poll(() => calls.filter((c) => c.path === '/rest/v1/rpc/record_complaint').at(-1)?.body)
    .toMatchObject({ p_channel: null, p_authority: 'Ward office, Shivajinagar', p_reference: null })
})

test('a duplicate complaint is explained', async ({ page }) => {
  await mockSupabase(page, { issue, place, channels, complaintError: 'duplicate' })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  await page.getByRole('button', { name: 'Add complaint' }).click()
  await expect(page.getByText('You already added a complaint to this authority for this problem.')).toBeVisible()
})

test('the filer says what the authority did; a closed complaint on an open problem is called out', async ({ page }) => {
  const calls = await mockSupabase(page, {
    issue,
    place,
    channels,
    complaints: [complaint({ is_mine: true }), complaint({ id: 'k2', status: 'authority_closed', reference: 'GBA999', filer_role: 'reporter' })],
  })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  const section = page.getByRole('region', { name: 'Take it to the authority' })
  await expect(section.getByText('ask them to reopen complaint GBA999', { exact: false })).toBeVisible()
  await section.getByRole('button', { name: 'They say it is fixed' }).click()
  await expect
    .poll(() => calls.find((c) => c.path === '/rest/v1/rpc/update_complaint')?.body)
    .toEqual({ p_complaint: 'k1', p_status: 'authority_closed', p_reference: null })
  await section.getByRole('button', { name: 'Remove this record' }).click()
  await section.getByRole('button', { name: 'Yes, remove it' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/remove_complaint')?.body).toEqual({ p_complaint: 'k1' })
})

test('the public history shows complaints and what the authority did', async ({ page }) => {
  await mockSupabase(page, {
    issue,
    place,
    timeline: [
      { kind: 'reported', created_at: '2026-11-01T10:00:00Z', actor_role: 'reporter', note: null, authority: null, reference: null, related_issue: null, image_paths: [], detail: null },
      { kind: 'complaint_filed', created_at: '2026-11-02T10:00:00Z', actor_role: 'resident', note: null, authority: 'Greater Bengaluru Authority (GBA)', reference: 'GBA1', related_issue: null, image_paths: [], detail: null },
      { kind: 'complaint_updated', created_at: '2026-11-09T10:00:00Z', actor_role: 'resident', note: null, authority: 'Greater Bengaluru Authority (GBA)', reference: 'GBA1', related_issue: null, image_paths: [], detail: 'authority_closed' },
    ],
  })
  await page.goto(`/issues/${ID}`)
  await expect(page.getByText('Complaint filed with an authority')).toBeVisible()
  await expect(page.getByText('Filed with Greater Bengaluru Authority (GBA), complaint number GBA1')).toBeVisible()
  await expect(page.getByText('The authority says it is fixed')).toBeVisible()
})

test('issues are shared on WhatsApp with a ready message, or as an image', async ({ page }) => {
  await mockSupabase(page, { issue, place, complaints: [complaint()] })
  await page.goto(`/issues/${ID}`)
  const share = page.getByRole('group', { name: 'Share' })
  // The ward name arrives a moment after the issue; the share text includes it once it has.
  await expect(share.getByRole('link', { name: 'Share on WhatsApp' })).toHaveAttribute('href', /Shivajinagar/)
  const href = await share.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href')
  const text = decodeURIComponent(href!.replace('https://wa.me/?text=', ''))
  expect(text.split('\n')).toEqual([
    'Pothole: Deep pothole near the bus stop',
    'Where: Shivajinagar (ward 12), Bengaluru Central, Bengaluru',
    expect.stringMatching(/^Open for \d+ days\. Residents supporting it: 7\.$/),
    expect.stringMatching(new RegExp(`^Photos and updates: http://[^/]+/issues/${ID}$`)),
  ])
  const download = page.waitForEvent('download')
  await share.getByRole('button', { name: 'Share as image' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Deep-pothole-near-the-bus-stop.png')
  const bytes = readFileSync((await file.path())!)
  expect([...bytes.subarray(1, 4)].map((b) => String.fromCharCode(b)).join('')).toBe('PNG')
  await expect(page.getByText('Image saved. Attach it in WhatsApp or anywhere else.')).toBeVisible()
})

const card = {
  id: 'w12', kind: 'ward', code: 'GBA2025-Central-12', number: 12, name: 'Shivajinagar', name_local: 'ಶಿವಾಜಿನಗರ',
  parent: 'Bengaluru Central', parent_local: 'ಬೆಂಗಳೂರು ಕೇಂದ್ರ', city: 'Bengaluru', state: 'Karnataka', local_lang: 'kn',
  source: 'Greater Bengaluru Authority ward map (OpenCity, Public Domain)', valid_from: '2025-11-19',
  complaints_filed: 9, complaints_answered: 5, complaints_closed: 3, complaints_closed_still_open: 2, complaints_waiting_30: 3,
}
const health = {
  published: 12, resolved: 5, open_now: 7, overdue_now: 3, median_fix_days: 11, recurrences: 1,
  fix_rate_score: 42, speed_score: 95, backlog_score: 57, recurrence_score: 92, score: 62,
  open_by_category: { pothole: 4, garbage: 3 },
  oldest_open: [{ id: ID, title: issue.title, category: 'pothole', severity: 4, status: 'APPROVED', published_at: '2026-11-01T10:00:00Z' }],
}

test('every ward has a public report card that can be shared', async ({ page }) => {
  const calls = await mockSupabase(page, { areaCard: card, health })
  await page.goto('/wards/GBA2025-Central-12')
  await expect(page.getByRole('heading', { level: 1, name: 'Shivajinagar (ward 12)' })).toBeVisible()
  await expect(page.getByText('Bengaluru Central, Bengaluru', { exact: true })).toBeVisible()
  await expect(page.getByText('62/100')).toBeVisible()
  const authority = page.getByRole('region', { name: 'Complaints to the authority' })
  await expect(authority.getByText('closed by the authority, problem still open')).toBeVisible()
  await expect(page.getByRole('link', { name: issue.title })).toHaveAttribute('href', `/issues/${ID}`)
  expect(calls.find((c) => c.path === '/rest/v1/rpc/area_card')?.body).toEqual({ p_kind: 'ward', p_code: 'GBA2025-Central-12' })
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/ward_health')?.body).toEqual({ p_ward: 'w12' })

  const href = await page.getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href')
  const text = decodeURIComponent(href!.replace('https://wa.me/?text=', ''))
  expect(text).toContain('Shivajinagar (ward 12), Bengaluru Central, Bengaluru: civic report card')
  expect(text).toContain('Open problems: 7. Fixed in the last 6 months: 5.')
  expect(text).toContain('Complaints the authority closed while the problem is still there: 2.')
  await axe(page)
})

test('district report cards use district figures, and unknown codes say so', async ({ page }) => {
  const calls = await mockSupabase(page, {
    areaCard: { ...card, id: 'd2', kind: 'district', code: 'KA-542', number: null, name: 'Mandya', name_local: 'ಮಂಡ್ಯ', parent: 'Karnataka', parent_local: null, city: null },
    health,
  })
  await page.goto('/districts/KA-542')
  await expect(page.getByRole('heading', { level: 1, name: 'Mandya district' })).toBeVisible()
  await expect(page.getByText('District of Karnataka')).toBeVisible()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/district_health')?.body).toEqual({ p_district: 'd2' })

  await mockSupabase(page, { areaCard: null })
  await page.goto('/wards/NOPE-1')
  await expect(page.getByRole('heading', { name: 'Report card not found' })).toBeVisible()
})

test('the report cards page shows coverage and finds wards by name or number', async ({ page }) => {
  await mockSupabase(page, {
    coverage: [
      { kind: 'wards', place: 'Bengaluru', state: 'Karnataka', areas: 369, source: 'GBA ward map', valid_from: '2025-11-19', channels: 4 },
      { kind: 'districts', place: 'Karnataka', state: 'Karnataka', areas: 31, source: 'LGD district boundaries', valid_from: '2025-05-23', channels: 2 },
    ],
    areaIndex: [
      { kind: 'district', code: 'KA-542', number: null, name: 'Mandya', name_local: 'ಮಂಡ್ಯ', parent: 'Karnataka', parent_local: null, city: null, state: 'Karnataka', local_lang: 'kn' },
      { kind: 'ward', code: 'GBA2025-Central-12', number: 12, name: 'Shivajinagar', name_local: 'ಶಿವಾಜಿನಗರ', parent: 'Bengaluru Central', parent_local: 'ಬೆಂಗಳೂರು ಕೇಂದ್ರ', city: 'Bengaluru', state: 'Karnataka', local_lang: 'kn' },
      { kind: 'ward', code: 'GBA2025-South-167', number: 167, name: 'Jayanagar', name_local: 'ಜಯನಗರ', parent: 'Bengaluru South', parent_local: 'ಬೆಂಗಳೂರು ದಕ್ಷಿಣ', city: 'Bengaluru', state: 'Karnataka', local_lang: 'kn' },
    ],
    areaCard: card,
  })
  await page.goto('/areas')
  await expect(page.getByRole('heading', { level: 1, name: 'Report cards' })).toBeVisible()
  await expect(page.getByText('Wards: 369')).toBeVisible()
  await expect(page.getByText('Checked official complaint channels: 4')).toBeVisible()
  await expect(page.getByText('Wards of Bengaluru Central, Bengaluru (1)')).toBeVisible()
  await axe(page)

  await page.getByLabel('Ward or district').fill('167')
  await expect(page.getByText('Matches: 1')).toBeVisible()
  await page.getByLabel('Ward or district').fill('shiva')
  await page.getByRole('link', { name: 'Shivajinagar (ward 12)' }).click()
  await expect(page).toHaveURL(/\/wards\/GBA2025-Central-12$/)
})

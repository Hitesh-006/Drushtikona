import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase } from './support.ts'

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

const pending = {
  id: '11111111-1111-4111-8111-111111111111',
  category: 'pothole',
  title: 'Deep pothole near the school gate',
  description: 'Two-wheelers swerve around it.',
  severity: 4,
  place_label: 'Opposite the bus stop',
  lat: 12.9716,
  lng: 77.5946,
  created_at: '2026-12-01T10:00:00Z',
  image_paths: ['00000000-0000-4000-9000-000000000001/00000000-0000-4000-8000-000000000001.jpg'],
  reporter_name: 'Ravi',
  reporter_approved: 3,
  reporter_rejected: 1,
}
const original = {
  id: '22222222-2222-4222-8222-222222222222',
  category: 'pothole',
  title: 'Pothole on 5th Main',
  status: 'APPROVED',
  severity: 3,
  distance_m: 42,
  created_at: '2026-11-20T10:00:00Z',
}

test('residents do not see the moderation link and are told the page is for moderators', async ({ page }) => {
  await mockSupabase(page)
  await logIn(page)
  await expect(page.getByRole('link', { name: 'Explore map' }).first()).toBeVisible()
  await expect(page.getByRole('link', { name: 'Moderation' })).toHaveCount(0)
  await page.goto('/moderation')
  await expect(page.getByText('This page is for moderators.')).toBeVisible()
})

test('a moderator reviews a report with photos, nearby duplicates and corrections, then approves it', async ({ page }) => {
  const calls = await mockSupabase(page, { roles: ['moderator'], queue: [pending], duplicates: [original] })
  await logIn(page)
  await page.getByRole('link', { name: 'Moderation' }).click()
  await expect(page).toHaveURL(/\/moderation$/)
  await expect(page.getByRole('tab', { name: 'Waiting (1)' })).toHaveAttribute('aria-selected', 'true')
  await expect(page.getByRole('heading', { name: pending.title })).toBeVisible()
  await expect(page.getByAltText(`Photo 1 of ${pending.title}`)).toBeVisible()
  await expect(page.getByText('Reported by Ravi · 3 approved, 1 rejected before')).toBeVisible()
  await expect(page.getByText('Pothole on 5th Main')).toBeVisible()
  await expect(page.getByText('Pothole, 40 m')).toBeVisible()

  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])

  await page.getByLabel('Severity').selectOption('5')
  await page.getByRole('button', { name: 'Approve and publish' }).click()
  await expect(page.getByText('Report approved and published.')).toBeVisible()
  const call = calls.find((c) => c.path === '/rest/v1/rpc/moderate_issue')
  expect(call?.body).toEqual({ p_issue: pending.id, p_decision: 'approve', p_note: null, p_category: 'pothole', p_severity: 5 })
})

test('rejecting needs a reason, which can be a preset, and can link the original report', async ({ page }) => {
  const calls = await mockSupabase(page, { roles: ['moderator'], queue: [pending], duplicates: [original] })
  await logIn(page)
  await page.goto('/moderation')
  await page.getByRole('button', { name: 'Reject…' }).click()
  await page.getByRole('button', { name: 'Reject report' }).click()
  await expect(page.getByText('Write a reason of at least 3 characters.')).toBeVisible()
  expect(calls.some((c) => c.path === '/rest/v1/rpc/moderate_issue')).toBe(false)

  await page.getByRole('button', { name: 'Already reported' }).click()
  await expect(page.getByLabel('Reason shown to the reporter')).toHaveValue(
    'This problem has already been reported and is on the public map.',
  )
  await page.getByLabel('Duplicate of (optional)').selectOption(original.id)
  await page.getByRole('button', { name: 'Reject report' }).click()
  await expect(page.getByText('Report rejected. The reporter will see your reason.')).toBeVisible()
  const call = calls.find((c) => c.path === '/rest/v1/rpc/moderate_issue')
  expect(call?.body).toEqual({
    p_issue: pending.id,
    p_decision: 'reject',
    p_note: 'This problem has already been reported and is on the public map.',
    p_duplicate_of: original.id,
  })
})

test('explains when another moderator already decided the report', async ({ page }) => {
  await mockSupabase(page, { roles: ['admin'], queue: [pending], moderateError: 'not_pending' })
  await logIn(page)
  await page.goto('/moderation')
  await page.getByRole('button', { name: 'Approve and publish' }).click()
  await expect(page.getByText('Another moderator has already decided this report.')).toBeVisible()
})

test('shows an empty queue and recent decisions', async ({ page }) => {
  await mockSupabase(page, {
    roles: ['moderator'],
    history: [{ ...original, status: 'REJECTED', moderation_note: 'Photo is unclear', duplicate_of: null, reviewed_at: '2026-12-02T10:00:00Z', reviewer_name: 'Meera' }],
  })
  await logIn(page)
  await page.goto('/moderation')
  await expect(page.getByText('No reports are waiting for review.')).toBeVisible()
  await page.getByRole('tab', { name: 'Recent decisions' }).click()
  await expect(page.getByText(/Decided by Meera/)).toBeVisible()
  await expect(page.getByText(/Photo is unclear/)).toBeVisible()
})

test("reporters see the moderator's reason on their rejected report", async ({ page }) => {
  await mockSupabase(page, {
    myIssues: [{
      id: 'a1', category: 'garbage', title: 'Overflowing bin', description: null, severity: 2, status: 'REJECTED',
      place_label: null, lat: 12.93, lng: 77.58, created_at: '2026-11-20T10:00:00Z', image_paths: [],
      moderation_note: 'This problem has already been reported and is on the public map.', duplicate_of: original.id,
    }],
  })
  await logIn(page)
  await page.goto('/my-reports')
  await expect(page.getByText("Moderator's note:")).toBeVisible()
  await expect(page.getByText('This was already reported and is on the public map.')).toBeVisible()
})

test('a report near a fixed issue cannot be hidden as its duplicate; approving links it as a recurrence', async ({ page }) => {
  const fixed = { ...original, id: '33333333-3333-4333-8333-333333333333', title: 'Pothole fixed in October', status: 'RESOLVED' }
  await mockSupabase(page, { roles: ['moderator'], queue: [pending], duplicates: [original, fixed] })
  await logIn(page)
  await page.goto('/moderation')
  await page.getByRole('button', { name: 'Reject…' }).click()
  const select = page.getByLabel('Duplicate of (optional)')
  await expect(select.locator('option')).toHaveText(['Not a duplicate', original.title])
  await expect(page.getByText('If this is the same problem back again, approve it: it will be linked as a recurrence.')).toBeVisible()
})

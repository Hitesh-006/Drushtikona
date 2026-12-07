import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase, tinyPng } from './support.ts'

const ID = '66666666-6666-4666-8666-666666666666'
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const issue = {
  id: ID, category: 'pothole', title: 'Pothole outside the bus depot', description: 'Deep and wide.',
  status: 'IN_PROGRESS', severity: 4, lat: 12.93, lng: 77.58, created_at: daysAgo(12),
  image_paths: [], support_count: 6, comment_count: 0, supported_by_me: false, is_mine: false,
}
const event = (kind: string, days: number, extra: object = {}) => ({
  kind, created_at: daysAgo(days), actor_role: 'moderator', note: null, authority: null, reference: null,
  related_issue: null, image_paths: [], ...extra,
})
const timeline = [
  event('reported', 12, { actor_role: 'reporter' }),
  event('approved', 11),
  event('escalated', 6, { authority: 'BBMP Sahaaya', reference: 'SAH-2026-1234' }),
  event('in_progress', 2, { note: 'Crew seen on site' }),
]
const afterPhoto = '00000000-0000-4000-9000-000000000066/00000000-0000-4000-8000-000000000066.jpg'
const claim = {
  claim_id: '77777777-7777-4777-8777-777777777777', created_at: daysAgo(1), claimant_role: 'resident',
  note: 'Patched with fresh tar', image_paths: [afterPhoto], fixed_votes: 1, not_fixed_votes: 0,
  needed: 3, my_vote: null, is_my_claim: false,
}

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

test('visitors see how long an issue has been open and its history, without names', async ({ page }) => {
  await mockSupabase(page, { issue, timeline })
  await page.goto(`/issues/${ID}`)
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
  await expect(page.getByText('Days open: 11')).toBeVisible()
  const history = page.getByRole('list').filter({ hasText: 'Escalated to an authority' })
  await expect(history.getByRole('listitem')).toHaveCount(4)
  await expect(history).toContainText('Filed with BBMP Sahaaya, complaint number SAH-2026-1234')
  await expect(history).toContainText('Crew seen on site')
  await expect(history).toContainText('The reporter,')
  await expect(page.getByRole('button', { name: 'Mark as fixed' })).toHaveCount(0)
  await axe(page)
})

test('a resident says an issue is fixed, with a required photo', async ({ page }) => {
  const calls = await mockSupabase(page, { issue, timeline })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  await page.getByRole('button', { name: 'Mark as fixed' }).click()
  await page.getByRole('button', { name: 'Send for confirmation' }).click()
  await expect(page.getByText('Add at least one photo of the repaired spot.')).toBeVisible()
  expect(calls.some((c) => c.path === '/rest/v1/rpc/claim_resolution')).toBe(false)

  await page.getByLabel(/Photos of the repaired spot/).setInputFiles({ name: 'fixed.png', mimeType: 'image/png', buffer: tinyPng })
  await expect(page.getByRole('img', { name: 'Selected photo 1' })).toBeVisible()
  await page.getByLabel('What changed? (optional)').fill('  Filled and levelled.  ')
  await axe(page)
  await page.getByRole('button', { name: 'Send for confirmation' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/claim_resolution')?.body).toMatchObject({
    p_issue: ID, p_note: 'Filled and levelled.',
  })
  const body = calls.find((c) => c.path === '/rest/v1/rpc/claim_resolution')!.body!
  expect(body.p_image_paths).toHaveLength(1)
  expect(calls.some((c) => c.method === 'POST' && c.path.startsWith('/storage/v1/object/issue-images/'))).toBe(true)
  await expect(page.getByRole('button', { name: 'Mark as fixed' })).toBeVisible()
})

test('explains why a claim was refused and removes the uploaded photos', async ({ page }) => {
  const calls = await mockSupabase(page, { issue, timeline, resolutionError: 'cooldown' })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  await page.getByRole('button', { name: 'Mark as fixed' }).click()
  await page.getByLabel(/Photos of the repaired spot/).setInputFiles({ name: 'fixed.png', mimeType: 'image/png', buffer: tinyPng })
  await expect(page.getByRole('img', { name: 'Selected photo 1' })).toBeVisible()
  await page.getByRole('button', { name: 'Send for confirmation' }).click()
  await expect(page.getByText('You can try again 7 days after it was turned down.')).toBeVisible()
  await expect.poll(() => calls.some((c) => c.method === 'DELETE' && c.path === '/storage/v1/object/issue-images')).toBe(true)
})

test('neighbours see the after photo and answer whether it is fixed', async ({ page }) => {
  const pendingIssue = { ...issue, status: 'RESOLUTION_PENDING_VERIFICATION' }
  const calls = await mockSupabase(page, {
    issue: pendingIssue,
    timeline: [...timeline, event('resolution_claimed', 1, { actor_role: 'resident', note: 'Patched with fresh tar', image_paths: [afterPhoto] })],
    resolution: claim,
  })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  await expect(page.getByText('A resident says this is fixed')).toBeVisible()
  await expect(page.getByText('Fixed: 1 of 3 needed. Still there: 0.')).toBeVisible()
  await expect(page.getByRole('img', { name: `After-repair photo 1 of ${issue.title}` }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark as fixed' })).toHaveCount(0)
  await axe(page)
  await page.getByRole('button', { name: 'No, still there' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/vote_resolution')?.body).toEqual({ p_issue: ID, p_fixed: false })
})

test('a resolved issue shows when it was fixed, that it came back, and offers to report it again', async ({ page }) => {
  const resolved = { ...issue, status: 'RESOLVED' }
  await mockSupabase(page, {
    issue: resolved,
    timeline: [
      ...timeline,
      event('resolution_claimed', 1, { actor_role: 'resident' }),
      event('resolution_confirmed', 0, { actor_role: 'system' }),
      event('recurred', 0, { actor_role: 'system', related_issue: '88888888-8888-4888-8888-888888888888' }),
    ],
  })
  await page.route('https://maps.geoapify.com/**', (route) => route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng }))
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  await expect(page.getByText(/^Resolved on .+ Days it was open: 11$/)).toBeVisible()
  await expect(page.getByText('Came back after a fix: 1×')).toBeVisible()
  await expect(page.getByRole('link', { name: 'See the new report' })).toHaveAttribute('href', '/issues/88888888-8888-4888-8888-888888888888')
  await axe(page)
  await page.getByRole('link', { name: 'Report it again' }).click()
  await expect(page).toHaveURL(/\/report$/)
  await expect(page.getByLabel('What kind of problem is it?')).toHaveValue('pothole')
  await expect(page.getByLabel('Latitude')).toHaveValue('12.93')
  await expect(page.getByLabel('Longitude')).toHaveValue('77.58')
})

test('moderators record an escalation and work started, and settle a fix check with a reason', async ({ page }) => {
  const calls = await mockSupabase(page, { roles: ['moderator'], issue: { ...issue, status: 'APPROVED' }, timeline: timeline.slice(0, 2) })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  const tools = page.getByRole('region', { name: 'Moderator actions' })
  await tools.getByRole('button', { name: 'Record an escalation' }).click()
  await expect(tools).toContainText('Drushtikona does not contact authorities.')
  await tools.getByRole('button', { name: 'Save escalation' }).click()
  await expect(tools.getByText('Fill in the required fields.')).toBeVisible()
  await tools.getByLabel('Filed with').fill('BBMP Sahaaya')
  await tools.getByLabel('Complaint number (optional)').fill('SAH-2026-1234')
  await tools.getByRole('button', { name: 'Save escalation' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/record_escalation')?.body).toEqual({
    p_issue: ID, p_authority: 'BBMP Sahaaya', p_reference: 'SAH-2026-1234', p_note: null,
  })
  await expect(tools.getByText('Escalation recorded.')).toBeVisible()

  await tools.getByRole('button', { name: 'Work started' }).click()
  await tools.getByRole('button', { name: 'Record work started' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/mark_in_progress')?.body).toEqual({ p_issue: ID, p_note: null })
  await axe(page)
})

test('moderators settle a pending fix check only with a reason', async ({ page }) => {
  const calls = await mockSupabase(page, {
    roles: ['moderator'], issue: { ...issue, status: 'RESOLUTION_PENDING_VERIFICATION' }, timeline, resolution: claim,
  })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  const tools = page.getByRole('region', { name: 'Moderator actions' })
  await tools.getByRole('button', { name: 'Settle the fix check' }).click()
  await tools.getByRole('button', { name: 'Remove claim and hide its photos' }).click()
  await expect(tools.getByText('Fill in the required fields.')).toBeVisible()
  await tools.getByLabel('Reason (public)').fill('Photo shows a different street')
  await tools.getByRole('button', { name: 'Remove claim and hide its photos' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/decide_resolution')?.body).toEqual({
    p_issue: ID, p_decision: 'remove', p_note: 'Photo shows a different street',
  })
})

test('the follow-up list shows open issues with their age, supports and escalations', async ({ page }) => {
  await mockSupabase(page, {
    roles: ['moderator'],
    followup: [{
      id: ID, title: issue.title, category: 'pothole', severity: 4, status: 'APPROVED',
      open_since: daysAgo(40), last_action_at: daysAgo(35), support_count: 6, escalation_count: 0,
    }],
  })
  await logIn(page)
  await page.goto('/moderation')
  await page.getByRole('tab', { name: 'Follow-up' }).click()
  await expect(page.getByText('Days open: 40')).toBeVisible()
  await expect(page.getByText('Days since last action: 35')).toBeVisible()
  await expect(page.getByText('Escalations: 0')).toBeVisible()
  await expect(page.getByRole('link', { name: issue.title })).toHaveAttribute('href', `/issues/${ID}`)
  await axe(page)
})

test('notifications about fixes link to the issue', async ({ page }) => {
  await mockSupabase(page, {
    notifications: [
      { id: 2, kind: 'resolution_claimed', issue_id: ID, issue_title: issue.title, created_at: daysAgo(0), read_at: null },
      { id: 1, kind: 'issue_recurred', issue_id: ID, issue_title: issue.title, created_at: daysAgo(1), read_at: daysAgo(0) },
    ],
    unread: 1,
  })
  await logIn(page)
  await page.goto('/notifications')
  await expect(page.getByRole('link', { name: `Someone says “${issue.title}” is fixed. Can you confirm?` })).toHaveAttribute('href', `/issues/${ID}`)
  await expect(page.getByRole('link', { name: `“${issue.title}” was fixed, but the problem has been reported again.` })).toBeVisible()
})

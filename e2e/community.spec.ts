import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase } from './support.ts'

const ID = '44444444-4444-4444-8444-444444444444'
const issue = {
  id: ID, category: 'blocked_drain', title: 'Drain blocked outside the market', description: 'Water overflows every evening.',
  status: 'APPROVED', severity: 3, lat: 12.93, lng: 77.58, created_at: '2026-11-28T10:00:00Z',
  image_paths: [], support_count: 4, comment_count: 2, supported_by_me: false, is_mine: false,
}
const comments = [
  { id: 'c1', body: 'Still blocked today.', author_name: 'Nisha', created_at: '2026-11-29T08:00:00Z', is_mine: false, is_reporter: false },
  { id: 'c2', body: 'I raised it with the ward office.', author_name: 'Asha', created_at: '2026-11-30T08:00:00Z', is_mine: true, is_reporter: true },
]

async function logIn(page: Page) {
  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()
  await expect(page).toHaveURL(/\/dashboard$/)
}

test('visitors can read a public issue and its comments, and are asked to log in to join in', async ({ page }) => {
  await mockSupabase(page, { issue, comments })
  await page.goto(`/issues/${ID}`)
  await expect(page.getByRole('heading', { level: 1, name: issue.title })).toBeVisible()
  await expect(page.getByText('Supported by 4 residents')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Comments (2)' })).toBeVisible()
  await expect(page.getByText('Still blocked today.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Support' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: 'Log in to support or comment' })).toBeVisible()
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()
  expect(results.violations).toEqual([])
})

test('an issue that is not public shows a clear message', async ({ page }) => {
  await mockSupabase(page, { issue: null })
  await page.goto(`/issues/${ID}`)
  await expect(page.getByRole('heading', { name: 'Issue not found' })).toBeVisible()
  await page.goto('/issues/not-a-uuid')
  await expect(page.getByRole('heading', { name: 'Issue not found' })).toBeVisible()
})

test('residents support an issue, comment, report a comment and delete their own', async ({ page }) => {
  const calls = await mockSupabase(page, { issue, comments })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  await page.getByRole('button', { name: 'Support' }).click()
  await expect.poll(() => calls.some((c) => c.path === '/rest/v1/rpc/toggle_support')).toBe(true)

  await page.getByRole('button', { name: 'Post comment' }).click()
  await expect(page.getByText('Write between 2 and 1000 characters.')).toBeVisible()
  await page.getByLabel('Add a comment').fill('  Water level rose again tonight.  ')
  await page.getByRole('button', { name: 'Post comment' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/add_comment')?.body).toEqual({ p_issue: ID, p_body: 'Water level rose again tonight.' })
  await expect(page.getByLabel('Add a comment')).toHaveValue('')

  await expect(page.getByText('Reporter', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Report comment' }).click()
  await page.getByRole('button', { name: 'Personal information' }).click()
  await expect(page.getByText('Thanks. A moderator will check it.')).toBeVisible()
  expect(calls.find((c) => c.path === '/rest/v1/rpc/flag_comment')?.body).toEqual({ p_comment: 'c1', p_reason: 'personal_info' })

  await page.getByRole('button', { name: 'Delete' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/delete_comment')?.body).toEqual({ p_comment: 'c2' })
})

test('the reporter cannot support their own report, and limits are explained', async ({ page }) => {
  await mockSupabase(page, { issue: { ...issue, is_mine: true }, comments: [], communityError: 'rate_limit' })
  await logIn(page)
  await page.goto(`/issues/${ID}`)
  await expect(page.getByText('This is your report.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Support' })).toHaveCount(0)
  await page.getByLabel('Add a comment').fill('One more update')
  await page.getByRole('button', { name: 'Post comment' }).click()
  await expect(page.getByText('You have reached today’s limit. Try again tomorrow.')).toBeVisible()
})

test('notifications show an unread count and link to the right page', async ({ page }) => {
  const calls = await mockSupabase(page, {
    unread: 2,
    notifications: [
      { id: 2, kind: 'report_approved', issue_id: ID, issue_title: 'Drain blocked outside the market', created_at: '2026-12-01T10:00:00Z', read_at: null },
      { id: 1, kind: 'report_rejected', issue_id: 'x', issue_title: 'Bin overflowing', created_at: '2026-11-30T10:00:00Z', read_at: null },
    ],
  })
  await logIn(page)
  await expect(page.getByRole('link', { name: /Notifications\s*2 unread/ })).toBeVisible()
  await page.getByRole('link', { name: /Notifications/ }).click()
  await expect(page.getByRole('link', { name: 'Your report “Drain blocked outside the market” was approved and is on the public map.' })).toHaveAttribute('href', `/issues/${ID}`)
  await expect(page.getByRole('link', { name: /Bin overflowing/ })).toHaveAttribute('href', '/my-reports')
  await expect.poll(() => calls.some((c) => c.path === '/rest/v1/rpc/mark_notifications_read')).toBe(true)
})

test('moderators hide or keep flagged comments', async ({ page }) => {
  const calls = await mockSupabase(page, {
    roles: ['moderator'],
    flagged: [{ id: 'c9', body: 'Call 98xxxxxx10', author_name: 'Ravi', created_at: '2026-12-01T10:00:00Z', issue_id: ID, issue_title: 'Drain blocked outside the market', flag_count: 2, reasons: ['personal_info'] }],
  })
  await logIn(page)
  await page.goto('/moderation')
  await page.getByRole('tab', { name: 'Flagged comments (1)' }).click()
  await expect(page.getByText('Call 98xxxxxx10')).toBeVisible()
  await expect(page.getByText('Reasons: Personal information')).toBeVisible()
  await page.getByRole('button', { name: 'Hide comment' }).click()
  await expect(page.getByText('Comment hidden. Its author has been told.')).toBeVisible()
  expect(calls.find((c) => c.path === '/rest/v1/rpc/moderate_comment')?.body).toEqual({ p_comment: 'c9', p_decision: 'hide' })
})

test('the profile shows contributions and badges from verified work', async ({ page }) => {
  await mockSupabase(page, { contributions: { approved_reports: 6, supports_received: 3, comments_written: 2, supports_given: 9 } })
  await logIn(page)
  await page.goto('/profile')
  await expect(page.getByRole('heading', { name: 'Your contributions' })).toBeVisible()
  const watcher = page.getByRole('listitem').filter({ hasText: 'Neighbourhood watcher' })
  await expect(watcher.getByText('Earned')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Civic champion' }).getByText('6 of 20 approved reports')).toBeVisible()
})

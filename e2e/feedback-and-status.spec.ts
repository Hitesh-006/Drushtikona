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
const tiles = (page: Page, ok = true) =>
  page.route('https://maps.geoapify.com/**', (route) =>
    ok ? route.fulfill({ status: 200, contentType: 'image/png', body: tinyPng }) : route.abort('connectionrefused'),
  )

const ISSUE = '77777777-7777-4777-8777-777777777777'
const CHANNEL = '99999999-9999-4999-8999-999999999999'

test('residents send feedback with checks, and read moderators’ answers', async ({ page }) => {
  const calls = await mockSupabase(page, {
    myFeedback: [
      {
        id: 'f1', kind: 'city_request', body: 'Please add Mysuru wards.', page: null, status: 'planned',
        reply: 'Mysuru is next once its ward map is published.', replied_at: '2026-12-04T10:00:00Z', created_at: '2026-12-01T10:00:00Z',
        channel_authority: null,
      },
    ],
  })
  await logIn(page)
  await page.goto('/feedback')
  await expect(page.getByRole('heading', { level: 1, name: 'Feedback' })).toBeVisible()
  await expect(page.getByText('Mysuru is next once its ward map is published.')).toBeVisible()
  await expect(page.getByText('Planned', { exact: true })).toBeVisible()
  await axe(page)

  await page.getByRole('button', { name: 'Send feedback' }).click()
  await expect(page.getByText('Choose what it is about.')).toBeVisible()
  await page.getByRole('radio', { name: /Something is broken/ }).check()
  await page.getByLabel('Your message').fill('Too short')
  await page.getByRole('button', { name: 'Send feedback' }).click()
  await expect(page.getByLabel('Your message')).toHaveAttribute('aria-invalid', 'true')
  expect(calls.some((c) => c.path === '/rest/v1/rpc/submit_feedback')).toBe(false)

  await page.getByLabel('Your message').fill('The map stays grey on my phone after I zoom in.')
  await page.getByRole('button', { name: 'Send feedback' }).click()
  await expect(page.getByText('Sent. You will get a notification when a moderator answers.')).toBeVisible()
  expect(calls.find((c) => c.path === '/rest/v1/rpc/submit_feedback')?.body).toEqual({
    p_kind: 'bug', p_body: 'The map stays grey on my phone after I zoom in.', p_page: null, p_channel: null, p_issue: null,
  })
})

test('a wrong number is reported straight from the issue page, after logging in', async ({ page }) => {
  const calls = await mockSupabase(page, {
    issue: {
      id: ISSUE, category: 'pothole', title: 'Deep pothole near the bus stop', description: null, status: 'APPROVED', severity: 4,
      lat: 12.9756, lng: 77.605, created_at: '2026-11-01T10:00:00Z', image_paths: [], support_count: 0, comment_count: 0,
      supported_by_me: false, is_mine: false,
    },
    channels: [{
      id: CHANNEL, scope: 'city', authority: 'Greater Bengaluru Authority (GBA)', authority_local: null, kind: 'phone', value: '1533',
      note_key: null, source_url: 'https://example.org/source', checked_on: '2026-12-05',
    }],
  })
  await page.goto(`/issues/${ISSUE}`)
  await page.getByRole('link', { name: 'Not working? Tell us' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()

  await expect(page).toHaveURL(/\/feedback\?kind=wrong_channel/)
  await expect(page.getByRole('radio', { name: /Wrong complaint number/ })).toBeChecked()
  await expect(page.getByLabel('Your message')).toHaveValue(/^This channel does not work: Greater Bengaluru Authority \(GBA\) \(phone 1533\)\./)
  await expect(page.getByRole('link', { name: `/issues/${ISSUE}` })).toBeVisible()
  await page.getByLabel('Your message').press('End')
  await page.getByLabel('Your message').pressSequentially('it says the number is not in service.')
  await page.getByRole('button', { name: 'Send feedback' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/submit_feedback')?.body).toMatchObject({
    p_kind: 'wrong_channel', p_page: `/issues/${ISSUE}`, p_channel: CHANNEL, p_issue: ISSUE,
  })
})

test('a daily limit is explained', async ({ page }) => {
  await mockSupabase(page, { feedbackError: 'rate_limit' })
  await logIn(page)
  await page.goto('/feedback')
  await page.getByRole('radio', { name: /An idea/ }).check()
  await page.getByLabel('Your message').fill('Show ward councillor contacts on report cards.')
  await page.getByRole('button', { name: 'Send feedback' }).click()
  await expect(page.getByText('You have sent 5 messages today. Try again tomorrow.')).toBeVisible()
})

test('moderators read feedback with the reported channel and answer it', async ({ page }) => {
  const calls = await mockSupabase(page, {
    roles: ['moderator'],
    feedbackQueue: [{
      id: 'f9', kind: 'wrong_channel', body: '1533 says the number is not in service.', page: `/issues/${ISSUE}`, status: 'new', reply: null,
      created_at: '2026-12-05T08:00:00Z', sender_name: 'Asha', issue_id: ISSUE, channel_authority: 'Greater Bengaluru Authority (GBA)',
      channel_kind: 'phone', channel_value: '1533', channel_source: 'https://example.org/source', channel_checked: '2026-12-05',
    }],
  })
  await logIn(page)
  await page.goto('/moderation')
  await page.getByRole('tab', { name: 'Feedback' }).click()
  const item = page.getByRole('listitem').filter({ hasText: '1533 says the number is not in service.' })
  await expect(item.getByText('Greater Bengaluru Authority (GBA): phone 1533')).toBeVisible()
  await expect(item.getByRole('link', { name: 'Source' })).toHaveAttribute('href', 'https://example.org/source')
  await axe(page)
  await item.getByLabel('Answer (optional)').fill('Thanks, we checked and updated it.')
  await item.getByRole('button', { name: 'Mark done' }).click()
  await expect(page.getByText('Saved. The sender has been told.')).toBeVisible()
  expect(calls.find((c) => c.path === '/rest/v1/rpc/answer_feedback')?.body).toEqual({
    p_feedback: 'f9', p_status: 'done', p_reply: 'Thanks, we checked and updated it.',
  })
  await page.getByRole('group', { name: 'Show feedback that is' }).getByRole('button', { name: 'Planned', exact: true }).click()
  await expect.poll(() => calls.filter((c) => c.path === '/rest/v1/rpc/feedback_queue').at(-1)?.body).toEqual({ p_status: 'planned' })
})

test('the answer notification opens the feedback page', async ({ page }) => {
  await mockSupabase(page, {
    notifications: [{ id: 1, kind: 'feedback_answered', issue_id: null, issue_title: null, created_at: '2026-12-05T08:00:00Z', read_at: null }],
    unread: 1,
  })
  await logIn(page)
  await page.goto('/notifications')
  await page.getByRole('link', { name: 'A moderator answered your feedback.' }).click()
  await expect(page).toHaveURL(/\/feedback$/)
})

test('the status page checks each service from the browser and shows how reports are handled', async ({ page }) => {
  await mockSupabase(page, {
    systemStatus: {
      server_time: '2026-12-05T12:00:00Z', published_total: 412, published_7d: 23, resolved_30d: 17, pending_now: 4,
      oldest_pending_hours: 30.4, median_review_hours_30d: 0.6,
      cleanup_last_run: '2026-12-05T21:17:00Z', cleanup_last_ok: true, cleanup_last_success: new Date().toISOString(),
      live_last_run: new Date(Date.now() - 20 * 60_000).toISOString(), live_last_ok: true, live_runs_7d: 168, live_ok_7d: 167,
    },
  })
  await tiles(page)
  await page.goto('/status')
  await expect(page.getByRole('heading', { level: 1, name: 'System status' })).toBeVisible()
  await expect(page.getByText('Everything answered.')).toBeVisible()
  for (const name of ['Reports and maps data', 'Sign-in', 'Photo storage', 'Map pictures']) {
    await expect(page.getByRole('listitem').filter({ hasText: name })).toContainText('Working')
  }
  const activity = page.getByRole('region', { name: 'How reports are being handled' })
  await expect(activity.getByText('reports waiting for a moderator')).toBeVisible()
  await expect(activity.getByText('30 h')).toBeVisible()
  await expect(activity.getByText('under 1 h')).toBeVisible()
  await expect(activity.getByText(/^Last ran .* and worked\.$/)).toBeVisible()
  await expect(activity.getByText(/^Last check .*: everything passed\.$/)).toBeVisible()
  await expect(activity.getByText('In the last 7 days, 167 of 168 checks passed.')).toBeVisible()
  await axe(page)
})

test('services that do not answer are named, and a failed cleanup is shown', async ({ page }) => {
  await mockSupabase(page, {
    servicesDown: ['auth', 'storage'],
    systemStatus: {
      server_time: '2026-12-05T12:00:00Z', published_total: 0, published_7d: 0, resolved_30d: 0, pending_now: 0,
      oldest_pending_hours: null, median_review_hours_30d: null,
      cleanup_last_run: '2026-12-05T21:17:00Z', cleanup_last_ok: false, cleanup_last_success: null,
      live_last_run: '2026-12-05T09:23:00Z', live_last_ok: false, live_runs_7d: 3, live_ok_7d: 2,
    },
  })
  await tiles(page, false)
  await page.goto('/status')
  await expect(page.getByText('Something is slow or not answering. Details below.')).toBeVisible()
  await expect(page.getByRole('listitem').filter({ hasText: 'Sign-in' })).toContainText('Not answering')
  await expect(page.getByRole('listitem').filter({ hasText: 'Photo storage' })).toContainText('Not answering')
  await expect(page.getByRole('listitem').filter({ hasText: 'Map pictures' })).toContainText('Not answering')
  await expect(page.getByRole('listitem').filter({ hasText: 'Reports and maps data' })).toContainText('Working')
  await expect(page.getByText(/and failed\. It has not worked yet\.$/)).toBeVisible()
  await expect(page.getByText(/^Last check .*: something failed\. No check for more than 3 hours\.$/)).toBeVisible()
  await expect(page.getByText('In the last 7 days, 2 of 3 checks passed.')).toBeVisible()
})

test('before the hourly check is set up, the status page says so', async ({ page }) => {
  await mockSupabase(page)
  await tiles(page)
  await page.goto('/status')
  await expect(page.getByText(/^Not set up yet\. Once it runs/)).toBeVisible()
  await expect(page.getByText(/checks passed\.$/)).toHaveCount(0)
})

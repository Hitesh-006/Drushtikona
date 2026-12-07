import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase } from './support.ts'

const home = { lat: 12.93, lng: 77.58 }
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString()
const health = {
  published: 5, resolved: 2, open_now: 3, overdue_now: 1, median_fix_days: '9.0', recurrences: 1,
  fix_rate_score: 40, speed_score: 98, backlog_score: 67, recurrence_score: 80, score: 64,
  open_by_category: { pothole: 2, garbage: 1 },
  oldest_open: [
    { id: '11111111-1111-4111-8111-111111111111', title: 'Broken footpath near school', category: 'pothole', severity: 3, status: 'APPROVED', published_at: daysAgo(40) },
  ],
}
const thisMonth = new Date()
const month = (back: number) => new Date(Date.UTC(thisMonth.getUTCFullYear(), thisMonth.getUTCMonth() - back, 1)).toISOString().slice(0, 10)
const trend = [5, 4, 3, 2, 1, 0].map((back, i) => ({ month: month(back), reported: i, resolved: i > 2 ? 1 : 0 }))

const QR = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const QC = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
const survey = {
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', title: 'Evening safety check', description: 'Two quick questions.',
  area_label: 'Jayanagar 4th Block', opens_at: daysAgo(2), closes_at: daysAgo(-12), is_open: true, in_my_area: true,
  answered: false, response_count: 3,
  questions: [
    { id: QR, ordinal: 1, prompt: 'How safe do you feel walking at night?', kind: 'rating', options: null },
    { id: QC, ordinal: 2, prompt: 'What needs fixing first?', kind: 'choice', options: ['Streetlights', 'Footpaths', 'Garbage'] },
  ],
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

test('asks for a home place before showing the neighbourhood', async ({ page }) => {
  await mockSupabase(page)
  await logIn(page)
  await page.goto('/neighbourhood')
  await expect(page.getByText('Set your home place to see your neighbourhood')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Add one in your profile' })).toHaveAttribute('href', '/profile')
})

test('shows the Civic Health Index with its parts, the trend and the longest-waiting issues', async ({ page }) => {
  const calls = await mockSupabase(page, { home, health, trend })
  await logIn(page)
  await page.goto('/neighbourhood')
  const card = page.getByRole('region', { name: 'Civic Health Index' })
  await expect(card.getByText('64/100')).toBeVisible()
  await expect(card.getByText('Fair', { exact: true })).toBeVisible()
  await expect(card).toContainText('2 of 5 issues published in the last 180 days are fixed.')
  await expect(card).toContainText('Half of the confirmed fixes took 9 days or less.')
  await expect(card).toContainText('1 of 3 open issues have waited more than 30 days.')
  await card.getByText('How is this score worked out?').click()
  await expect(card).toContainText('fix rate 40 %, fix speed 20 %')
  await expect(calls.find((c) => c.path === '/rest/v1/rpc/area_health')?.body).toEqual({ p_lat: home.lat, p_lng: home.lng, p_radius_m: 1000 })

  await page.getByRole('button', { name: '2 km' }).click()
  await expect.poll(() => calls.filter((c) => c.path === '/rest/v1/rpc/area_health').map((c) => c.body?.p_radius_m)).toContain(2000)
  await expect(page.getByRole('button', { name: '2 km' })).toHaveAttribute('aria-pressed', 'true')

  await expect(page.getByRole('img', { name: /Bar chart of issues published/ })).toBeVisible()
  await page.getByText('Show as a table').click()
  await expect(page.getByRole('table').getByRole('row')).toHaveCount(7)
  await expect(page.getByText('Open issues nearby: 3')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Broken footpath near school' })).toHaveAttribute('href', '/issues/11111111-1111-4111-8111-111111111111')
  await axe(page)
})

test('says honestly when there are too few reports for a score', async ({ page }) => {
  await mockSupabase(page, { home, health: { ...health, published: 2, score: null } })
  await logIn(page)
  await page.goto('/neighbourhood')
  await expect(page.getByText('Not enough reports yet')).toBeVisible()
  await expect(page.getByText('A fair score needs at least 5 issues published here in the last 180 days. So far: 2.')).toBeVisible()
  await expect(page.getByText('/100', { exact: false }).first()).toBeVisible() // parts still shown
})

test('a resident answers a survey, every question required', async ({ page }) => {
  const calls = await mockSupabase(page, { home, surveys: [survey] })
  await logIn(page)
  await page.goto('/neighbourhood')
  await expect(page.getByRole('link', { name: 'Surveys waiting for your answer: 1' })).toBeVisible()
  await page.goto('/surveys')
  await expect(page.getByRole('heading', { name: 'Evening safety check' })).toBeVisible()
  await page.getByRole('button', { name: 'Send answers' }).click()
  await expect(page.getByText('Answer every question before sending.')).toBeVisible()
  await page.locator('label').filter({ hasText: '4 out of 5' }).click()
  await expect(page.getByRole('radio', { name: '4 out of 5' })).toBeChecked()
  await page.getByLabel('Footpaths').check()
  await axe(page)
  await page.getByRole('button', { name: 'Send answers' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/answer_survey')?.body).toEqual({
    p_survey: survey.id, p_answers: { [QR]: 4, [QC]: 1 },
  })
})

test('results stay hidden below 5 answers and show as totals after', async ({ page }) => {
  await mockSupabase(page, {
    home,
    surveys: [{ ...survey, answered: true, response_count: 3 }, { ...survey, id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd', title: 'Park cleanliness', answered: true, response_count: 7 }],
    surveyResults: [
      { question_id: QR, ordinal: 1, prompt: survey.questions[0]!.prompt, kind: 'rating', options: null, counts: [1, 1, 0, 3, 2], average: '3.6' },
      { question_id: QC, ordinal: 2, prompt: survey.questions[1]!.prompt, kind: 'choice', options: ['Streetlights', 'Footpaths', 'Garbage'], counts: [4, 2, 1], average: null },
    ],
  })
  await logIn(page)
  await page.goto('/surveys')
  await expect(page.getByText('Results appear once 5 people have answered. So far: 3.')).toBeVisible()
  await expect(page.getByText('Average: 3.6 out of 5')).toBeVisible()
  await expect(page.getByText('4 (57 %)')).toBeVisible()
  await axe(page)
})

test('moderators create a survey with checked fields, and can close one', async ({ page }) => {
  const calls = await mockSupabase(page, { roles: ['moderator'], home, surveys: [survey] })
  await logIn(page)
  await page.goto('/surveys')
  await page.getByRole('button', { name: 'New survey' }).click()
  await page.getByRole('button', { name: 'Publish survey' }).click()
  await expect(page.getByText('Write a title of 5 to 120 characters.')).toBeVisible()
  await expect(page.getByText('Write the question in 5 to 200 characters.')).toBeVisible()
  await expect(page.getByLabel('Area name shown to residents')).toHaveValue('Jayanagar')

  await page.getByLabel('Title').fill('Streetlight survey')
  await page.getByLabel('Question 1', { exact: true }).fill('Which street is darkest?')
  await page.getByRole('radio', { name: 'Pick one option' }).check()
  await page.getByLabel('Question 1, option 1').fill('9th Main')
  await page.getByLabel('Question 1, option 2').fill('9th main')
  await page.getByRole('button', { name: 'Publish survey' }).click()
  await expect(page.getByText('Give 2 to 6 different options, each up to 60 characters.')).toBeVisible()
  await page.getByLabel('Question 1, option 2').fill('11th Cross')
  await page.getByLabel('Open for').selectOption('7')
  await axe(page)
  await page.getByRole('button', { name: 'Publish survey' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/create_survey')?.body).toEqual({
    p_title: 'Streetlight survey', p_description: null, p_area_label: 'Jayanagar', p_lat: home.lat, p_lng: home.lng,
    p_radius_m: 2000, p_days: 7, p_questions: [{ prompt: 'Which street is darkest?', kind: 'choice', options: ['9th Main', '11th Cross'] }],
  })
  await expect(page.getByText('Survey published. Residents in the area can answer it now.')).toBeVisible()

  await page.getByRole('button', { name: 'Close survey now' }).click()
  await expect.poll(() => calls.find((c) => c.path === '/rest/v1/rpc/close_survey')?.body).toEqual({ p_survey: survey.id })
})

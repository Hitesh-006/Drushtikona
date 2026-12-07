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

const noOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

test.describe('landing page', () => {
  for (const width of [320, 375, 768, 1280]) {
    test(`fits ${width}px wide`, async ({ page }) => {
      await mockSupabase(page)
      await page.setViewportSize({ width, height: 800 })
      await page.goto('/')
      await expect(page.getByRole('heading', { level: 1 })).toContainText('A repair isn’t finished')
      expect(await noOverflow(page)).toBe(true)
    })
  }

  test('invents no statistics and shows the example as an example', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/')
    await expect(page.getByText('Not real reports.')).toBeVisible()
    await expect(page.getByText(/\d[\d,]* (reports|issues|residents)/i)).toHaveCount(0)
  })

  test('registration link works', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/')
    await page.getByRole('main').getByRole('link', { name: 'Create an account' }).first().click()
    await expect(page).toHaveURL(/\/register$/)
  })
})

test.describe('signed-in app', () => {
  test('logged-out visitors cannot open the dashboard', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/dashboard')
    await expect(page).toHaveURL(/\/login$/)
  })

  test('dashboard shows the profile and no placeholder sections', async ({ page }) => {
    await mockSupabase(page)
    await logIn(page)
    await expect(page.getByRole('heading', { name: 'Welcome, Asha' })).toBeVisible()
    await expect(page.getByText('Your area: Jayanagar')).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Issues near you' })).toBeVisible()
    // Features that do not exist yet are not shown as empty boxes.
    await expect(page.getByText('Civic Health Index')).toHaveCount(0)
    await expect(page.getByText('Phase 9')).toHaveCount(0)
  })

  test('every menu item opens a real page', async ({ page }) => {
    await mockSupabase(page)
    await logIn(page)
    const nav = page.getByRole('navigation', { name: 'Main' })
    const labels = ['Explore map', 'Report issue', 'My neighbourhood', 'My reports', 'Surveys', 'Feedback', 'System status', 'Profile', 'Dashboard']
    for (const label of labels) {
      await nav.getByRole('link', { name: label }).click()
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      await expect(page.getByText('Page not found')).toHaveCount(0)
    }
  })

  test('signed-in users keep their menu on shared pages', async ({ page }) => {
    await mockSupabase(page)
    await logIn(page)
    await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Explore map' }).click()
    await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Dashboard' })).toBeVisible()
  })

  test('phone menu opens, navigates and closes', async ({ page }) => {
    await mockSupabase(page)
    await page.setViewportSize({ width: 375, height: 800 })
    await logIn(page)
    await expect(page.getByRole('link', { name: 'Surveys' })).toBeHidden()
    await page.getByRole('button', { name: 'Menu' }).click()
    await page.getByRole('link', { name: 'Surveys' }).click()
    await expect(page).toHaveURL(/\/surveys$/)
    await expect(page.getByRole('link', { name: 'Surveys' })).toBeHidden()
    expect(await noOverflow(page)).toBe(true)
  })
})

test.describe('accessibility (axe)', () => {
  const scan = async (page: Page) =>
    (await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze()).violations

  for (const path of ['/', '/login', '/register', '/forgot-password', '/explore']) {
    test(`${path} has no violations`, async ({ page }) => {
      await mockSupabase(page)
      await page.goto(path)
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
      expect(await scan(page)).toEqual([])
    })
  }

  test('dashboard and profile have no violations', async ({ page }) => {
    await mockSupabase(page)
    await logIn(page)
    await expect(page.getByRole('heading', { name: 'Welcome, Asha' })).toBeVisible()
    expect(await scan(page)).toEqual([])
    await page.goto('/profile')
    await expect(page.getByLabel('Display name')).toBeVisible()
    expect(await scan(page)).toEqual([])
  })
})

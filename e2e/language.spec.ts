import { expect, test } from './fixtures.ts'
import { mockSupabase } from './support.ts'

test.describe('languages', () => {
  test('starts in English and shows no translation notice', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/')
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await expect(page.getByText('not been checked by a native speaker')).toHaveCount(0)
  })

  test('switching to Kannada translates the page, warns it is unreviewed, and is remembered', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/')
    await page.getByLabel('Language').first().selectOption('kn')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ನಿವಾಸಿಗಳು ಹೇಳುವವರೆಗೆ')
    await expect(page.locator('html')).toHaveAttribute('lang', 'kn')
    await expect(page.getByText('ಮಾತೃಭಾಷಿಕರು ಪರಿಶೀಲಿಸಿಲ್ಲ').first()).toBeVisible()
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', 'kn')
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ನಿವಾಸಿಗಳು')
  })

  test('Hindi renders on the login form', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/login')
    await page.getByLabel('Language').first().selectOption('hi')
    await expect(page.getByLabel('ईमेल')).toBeVisible()
    await expect(page.getByLabel('पासवर्ड')).toBeVisible()
  })

  test('every language can be chosen and keeps the page readable', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/')
    for (const code of ['kn', 'hi', 'ta', 'te', 'ml', 'mr', 'bn', 'en']) {
      await page.getByLabel(/Language|ಭಾಷೆ|भाषा|மொழி|భాష|ഭാഷ|ভাষা/).first().selectOption(code)
      await expect(page.locator('html')).toHaveAttribute('lang', code)
      await expect(page.getByRole('heading', { level: 1 })).not.toBeEmpty()
      const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
      expect(fits).toBe(true)
    }
  })
})

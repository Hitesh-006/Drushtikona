import { expect, test, type Page } from './fixtures.ts'
import { mockSupabase } from './support.ts'

// Runs against a second dev server that has VITE_TURNSTILE_SITE_KEY set (see playwright.config.ts).
// Cloudflare's script is replaced with a stand-in that shows a button which "solves" the check.
async function fakeTurnstile(page: Page) {
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js**', (route) =>
    route.fulfill({
      contentType: 'text/javascript',
      body: `
        let n = 0
        window.turnstile = {
          render(el, o) {
            window.__sitekey = o.sitekey
            const b = document.createElement('button')
            b.type = 'button'
            b.textContent = 'Solve check'
            b.onclick = () => o.callback('token-' + (++n))
            el.append(b)
            return 'w' + n
          },
          remove(id) {},
        }
        if (window.onloadTurnstileCallback) window.onloadTurnstileCallback()
      `,
    }),
  )
}

test('login waits for the security check and sends its token once', async ({ page }) => {
  const calls = await mockSupabase(page)
  await fakeTurnstile(page)
  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('long-enough')
  const login = page.getByRole('main').getByRole('button', { name: 'Log in' })
  await expect(login).toBeDisabled()
  await expect(page.getByText('Complete the security check to continue.')).toBeVisible()
  expect(await page.evaluate(() => (window as unknown as { __sitekey?: string }).__sitekey)).toBe('e2e-turnstile-site-key')

  await page.getByRole('button', { name: 'Solve check' }).click()
  await expect(login).toBeEnabled()
  await login.click()
  await expect(page).toHaveURL(/\/dashboard$/)
  const token = calls.find((c) => c.path === '/auth/v1/token')
  expect(token?.body).toMatchObject({ gotrue_meta_security: { captcha_token: 'token-1' } })
})

test('a failed attempt asks for a fresh check', async ({ page }) => {
  await mockSupabase(page, { loginError: 'invalid_credentials' })
  await fakeTurnstile(page)
  await page.goto('/login')
  await page.getByLabel('Email').fill('asha@example.com')
  await page.getByLabel('Password').fill('wrong-password')
  await page.getByRole('button', { name: 'Solve check' }).click()
  const login = page.getByRole('main').getByRole('button', { name: 'Log in' })
  await login.click()
  await expect(page.getByRole('alert')).toContainText('Email or password is incorrect.')
  await expect(login).toBeDisabled()
  await page.getByRole('button', { name: 'Solve check' }).click()
  await expect(login).toBeEnabled()
})

test('registration and password reset also require the check', async ({ page }) => {
  const calls = await mockSupabase(page)
  await fakeTurnstile(page)
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill('asha@example.com')
  const send = page.getByRole('button', { name: 'Send reset link' })
  await expect(send).toBeDisabled()
  await page.getByRole('button', { name: 'Solve check' }).click()
  await send.click()
  await expect(page.getByText('a reset link is on its way')).toBeVisible()
  expect(calls.find((c) => c.path === '/auth/v1/recover')?.body).toMatchObject({ gotrue_meta_security: { captcha_token: 'token-1' } })

  await page.goto('/register')
  await expect(page.getByRole('button', { name: 'Register' })).toBeDisabled()
})

test('shows a clear message when the check cannot load', async ({ page }) => {
  await mockSupabase(page)
  await page.route('https://challenges.cloudflare.com/**', (route) => route.abort())
  await page.goto('/login')
  await expect(page.getByRole('alert')).toContainText('security check could not load')
  await expect(page.getByRole('main').getByRole('button', { name: 'Log in' })).toBeDisabled()
})

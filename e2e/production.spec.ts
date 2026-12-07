import { expect, test } from './fixtures.ts'
import { mockSupabase } from './support.ts'

// Runs only against the production build (the "production" project), which sends the live site's headers.

test('every page, including deep links, is sent with the security headers', async ({ page, request }) => {
  await mockSupabase(page)
  const response = await page.goto('/wards/W-150')
  const headers = response!.headers()
  expect(headers['content-security-policy']).toContain("script-src 'self' https://challenges.cloudflare.com")
  expect(headers['content-security-policy']).toContain('connect-src \'self\' http://supabase.test ws://supabase.test https://api.geoapify.com https://maps.geoapify.com')
  expect(headers['content-security-policy']).toContain("frame-ancestors 'none'")
  expect(headers['x-frame-options']).toBe('DENY')
  expect(headers['x-content-type-options']).toBe('nosniff')
  expect(headers['referrer-policy']).toBe('strict-origin-when-cross-origin')

  const script = await page.locator('script[type="module"]').first().getAttribute('src')
  const asset = await request.get(script!)
  expect(asset.headers()['cache-control']).toBe('public, max-age=31536000, immutable')
})

test('the policy blocks scripts injected into the page', async ({ page, blockedByPolicy }) => {
  await mockSupabase(page)
  await page.goto('/')
  const ran = await page.evaluate(async () => {
    const s = document.createElement('script')
    s.textContent = 'window.__injected = true'
    document.body.append(s)
    await new Promise((r) => setTimeout(r, 50))
    return (window as unknown as { __injected?: boolean }).__injected === true
  })
  expect(ran).toBe(false)
  await expect.poll(() => blockedByPolicy.length).toBeGreaterThan(0)
  blockedByPolicy.length = 0 // expected here; any other blocked request still fails a test
})

test('a saved dark theme is applied before the app starts', async ({ page }) => {
  await mockSupabase(page)
  await page.addInitScript(() => localStorage.setItem('civictrack.theme', 'dark'))
  await page.goto('/')
  await expect(page.locator('html')).toHaveClass(/dark/)
})

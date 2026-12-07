import { expect, test as base } from '@playwright/test'

export { expect }
export type { Page } from '@playwright/test'

/**
 * Every test fails if the browser blocks something under the site's security policy. The policy is only sent by
 * the production build (the "production" projects in playwright.config.ts); against the dev server this checks nothing.
 */
export const test = base.extend<{ blockedByPolicy: string[] }>({
  blockedByPolicy: [
    async ({ page }, use) => {
      const blocked: string[] = []
      page.on('console', (message) => {
        if (message.type() === 'error' && /Content Security Policy/i.test(message.text())) blocked.push(message.text())
      })
      await use(blocked)
      expect(blocked, 'requests blocked by the Content-Security-Policy').toEqual([])
    },
    { auto: true },
  ],
})

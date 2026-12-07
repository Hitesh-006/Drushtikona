import { defineConfig, devices } from '@playwright/test'

// A fake project: every request to it is answered inside the tests.
const baseEnv = {
  VITE_SUPABASE_URL: 'http://supabase.test',
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_e2e',
  VITE_GEOAPIFY_API_KEY: 'e2e-geoapify-key',
}

const productionSpecs = [
  'auth.spec.ts', 'explore.spec.ts', 'report.spec.ts', 'close-the-loop.spec.ts', 'feedback-and-status.spec.ts',
  'dark-mode.spec.ts', 'production.spec.ts',
]
const preview = (dir: string, port: number) =>
  `npx vite build --outDir ${dir} --emptyOutDir && npx vite preview --outDir ${dir} --port ${port} --strictPort --bypass-lock`

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  use: { reducedMotion: 'reduce', trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium', testIgnore: ['captcha.spec.ts', 'production.spec.ts'], use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5199' } },
    // The security check is optional, so it is tested against a second server that has it switched on.
    { name: 'captcha', testMatch: 'captcha.spec.ts', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5198' } },
    // The built site with the same security headers as the live one. Any request the policy blocks fails the test.
    // A subset that covers every outside service: map tiles, place search, photos, share images, theme.
    {
      name: 'production',
      testMatch: productionSpecs,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5197' },
    },
    { name: 'production-captcha', testMatch: 'captcha.spec.ts', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:5196' } },
  ],
  webServer: [
    {
      command: 'npm run dev -- --port 5199 --strictPort --bypass-lock',
      url: 'http://localhost:5199',
      reuseExistingServer: false,
      env: baseEnv,
    },
    {
      command: 'npm run dev -- --port 5198 --strictPort --bypass-lock',
      url: 'http://localhost:5198',
      reuseExistingServer: false,
      env: { ...baseEnv, VITE_TURNSTILE_SITE_KEY: 'e2e-turnstile-site-key' },
    },
    { command: preview('dist-e2e', 5197), url: 'http://localhost:5197', reuseExistingServer: false, env: baseEnv, timeout: 180_000 },
    {
      command: preview('dist-e2e-captcha', 5196),
      url: 'http://localhost:5196',
      reuseExistingServer: false,
      env: { ...baseEnv, VITE_TURNSTILE_SITE_KEY: 'e2e-turnstile-site-key' },
      timeout: 180_000,
    },
  ],
})

import { expect, test, type Page } from '@playwright/test'
import { mockSupabase, user } from './support.ts'

const cors = { 'access-control-allow-origin': '*' }
const places = {
  results: [
    { place_id: 'p1', formatted: 'Jayanagar, Bengaluru, Karnataka, India', name: 'Jayanagar', city: 'Bengaluru', state: 'Karnataka', country_code: 'in', lat: 12.925, lon: 77.593 },
    { place_id: 'p2', formatted: 'Jayanagar 3rd Block, Bengaluru, Karnataka, India', name: 'Jayanagar 3rd Block', city: 'Bengaluru', state: 'Karnataka', country_code: 'in', lat: 12.93, lon: 77.58 },
  ],
}
const mockPlaces = (page: Page, status = 200) =>
  page.route('https://api.geoapify.com/**', (route) => route.fulfill({ status, headers: cors, json: status === 200 ? places : {} }))
const options = (page: Page) => page.getByRole('listbox', { name: 'Matching places' }).getByRole('option')

async function fillAccount(page: Page) {
  await page.getByLabel('Display name').fill('Asha')
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password', { exact: true }).fill('long-enough')
  await page.getByLabel('Confirm password').fill('long-enough')
}

async function logIn(page: Page) {
  await page.getByLabel('Email').fill(user.email)
  await page.getByLabel('Password').fill('long-enough')
  await page.getByRole('main').getByRole('button', { name: 'Log in' }).click()
}

test('protected page sends visitors to log in, then back', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('/profile')
  await expect(page).toHaveURL(/\/login$/)
  await logIn(page)
  await expect(page).toHaveURL(/\/profile$/)
  await expect(page.getByLabel('Display name')).toHaveValue('Asha')
})

test('session survives a reload, profile saves, and logout ends it', async ({ page }) => {
  const calls = await mockSupabase(page)
  await page.goto('/login')
  await logIn(page)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Profile' }).click()
  await page.getByLabel('Display name').fill('  Asha R  ')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('Profile saved.')).toBeVisible()
  // The home locality is chosen from the list, separately, so saving the name leaves it alone.
  expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ display_name: 'Asha R' })

  await page.reload()
  await expect(page.getByLabel('Display name')).toHaveValue('Asha R')

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await page.goto('/profile')
  await expect(page).toHaveURL(/\/login$/)
})

test('wrong password shows a clear error', async ({ page }) => {
  await mockSupabase(page, { loginError: 'invalid_credentials' })
  await page.goto('/login')
  await logIn(page)
  await expect(page.getByRole('alert')).toHaveText('Email or password is incorrect.')
})

test('unverified account can request another email', async ({ page }) => {
  const calls = await mockSupabase(page, { loginError: 'email_not_confirmed' })
  await page.goto('/login')
  await logIn(page)
  await page.getByRole('button', { name: 'Resend confirmation email' }).click()
  await expect(page.getByText('Confirmation email requested.')).toBeVisible()
  expect(calls.some((c) => c.path === '/auth/v1/resend')).toBe(true)
})

test('registration validates, asks for a locality from the list, then asks the user to check email', async ({ page }) => {
  const calls = await mockSupabase(page)
  await mockPlaces(page)
  await page.goto('/register')
  await page.getByRole('button', { name: 'Register' }).click()
  await expect(page.getByText('Enter a valid email address')).toBeVisible()
  expect(calls).toEqual([])

  await fillAccount(page)
  // Typing a name without choosing it from the list is not enough.
  await page.getByRole('combobox', { name: 'Home locality' }).fill('jayan')
  await page.getByRole('button', { name: 'Register' }).click()
  await expect(page.getByText('Choose your locality from the list, or type it instead')).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Home locality' })).toHaveAttribute('aria-invalid', 'true')
  expect(calls.some((c) => c.path === '/auth/v1/signup')).toBe(false)

  await page.getByRole('combobox', { name: 'Home locality' }).focus()
  await expect(options(page)).toHaveCount(2)
  await options(page).nth(1).click()
  await expect(page.getByRole('group', { name: 'Home locality' })).toContainText('Jayanagar 3rd Block, Bengaluru')
  await expect(page.getByText('Choose your locality from the list, or type it instead')).toHaveCount(0)
  await page.getByRole('button', { name: 'Register' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  expect(calls.find((c) => c.path === '/auth/v1/signup')?.body?.data).toEqual({
    display_name: 'Asha',
    home_locality_text: 'Jayanagar 3rd Block, Bengaluru',
    home_place_ref: 'p2',
    home_lat: 12.93,
    home_lng: 77.58,
    home_city: 'Bengaluru',
    home_country_code: 'IN',
  })
})

test('a chosen locality can be changed before registering', async ({ page }) => {
  await mockSupabase(page)
  await mockPlaces(page)
  await page.goto('/register')
  await page.getByRole('combobox', { name: 'Home locality' }).fill('jayan')
  await options(page).first().click()
  await page.getByRole('button', { name: 'Change' }).click()
  await expect(page.getByRole('combobox', { name: 'Home locality' })).toBeVisible()
})

test('when the place is not in the list, it can be typed instead (saved without a map point)', async ({ page }) => {
  const calls = await mockSupabase(page)
  await mockPlaces(page, 429)
  await page.goto('/register')
  await fillAccount(page)
  await page.getByRole('button', { name: "Can't find it? Type it instead" }).click()
  await page.getByRole('textbox', { name: 'Home locality' }).fill('Jayanagar')
  await page.getByRole('button', { name: 'Register' }).click()
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible()
  expect(calls.find((c) => c.path === '/auth/v1/signup')?.body?.data).toEqual({
    display_name: 'Asha',
    home_locality_text: 'Jayanagar',
  })
})

test('the profile shows whether the home locality is on the map, and changes or removes it', async ({ page }) => {
  const calls = await mockSupabase(page)
  await mockPlaces(page)
  await page.goto('/login')
  await logIn(page)
  await page.goto('/profile')
  const home = page.getByRole('region', { name: 'Home locality' })
  await expect(home).toContainText('You typed “Jayanagar”. It is not linked to a place on the map')
  await home.getByRole('combobox', { name: 'Search for a new home locality' }).fill('jayan')
  await options(page).first().click()
  await expect(page.getByText('Home locality saved.')).toBeVisible()
  expect(calls.filter((c) => c.method === 'PATCH').at(-1)?.body).toMatchObject({
    home_locality_text: 'Jayanagar, Bengaluru', home_place_ref: 'p1', home_lat: 12.925, home_lng: 77.593,
  })
  await expect(home).toContainText('Your home locality: Jayanagar, Bengaluru.')

  await home.getByRole('button', { name: 'Remove home locality' }).click()
  await expect(page.getByText('Home locality removed.')).toBeVisible()
  expect(calls.filter((c) => c.method === 'PATCH').at(-1)?.body).toEqual({
    home_locality_text: null, home_place_ref: null, home_lat: null, home_lng: null, home_city: null, home_country_code: null,
  })
  await expect(home).toContainText('You haven’t set a home locality.')
})

test('password reset: request, open the link, set a new password', async ({ page }) => {
  const calls = await mockSupabase(page)
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(user.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('If an account exists')

  await page.goto('/reset-password?code=test-code')
  await page.getByLabel('New password', { exact: true }).fill('another-password')
  await page.getByLabel('Confirm new password').fill('another-password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Your password has been changed.')).toBeVisible()
  expect(calls.some((c) => c.method === 'PUT' && c.path === '/auth/v1/user')).toBe(true)
  await expect
    .poll(() => calls.some((c) => c.path === '/auth/v1/logout' && c.query === '?scope=others'))
    .toBe(true)
})

test('password change still succeeds if signing out other devices fails', async ({ page }) => {
  await mockSupabase(page, { logoutFails: true })
  await page.goto('/forgot-password')
  await page.getByLabel('Email').fill(user.email)
  await page.getByRole('button', { name: 'Send reset link' }).click()
  await expect(page.getByRole('status')).toContainText('If an account exists')
  await page.goto('/reset-password?code=test-code')
  await page.getByLabel('New password', { exact: true }).fill('another-password')
  await page.getByLabel('Confirm new password').fill('another-password')
  await page.getByRole('button', { name: 'Change password' }).click()
  await expect(page.getByText('Your password has been changed.')).toBeVisible()
  await expect(page.getByRole('alert')).toContainText('Other devices may still be signed in')
})

test('an ordinary login cannot use the reset form', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('/login')
  await logIn(page)
  await expect(page).toHaveURL(/\/dashboard$/)
  await page.goto('/reset-password')
  await expect(page.getByRole('alert')).toContainText('invalid or expired')
})

test('logout works even if the server call fails', async ({ page }) => {
  await mockSupabase(page, { logoutFails: true })
  await page.goto('/login')
  await logIn(page)
  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByText('Could not log out')).toHaveCount(0)
})

test('reset and confirmation pages reject a visit without a valid link', async ({ page }) => {
  await mockSupabase(page)
  await page.goto('/reset-password')
  await expect(page.getByRole('alert')).toContainText('invalid or expired')
  await page.goto('/auth/callback')
  await expect(page.getByText('We could not log you in')).toBeVisible()
})

test('pages fit a phone screen', async ({ page }) => {
  await mockSupabase(page)
  await page.setViewportSize({ width: 320, height: 700 })
  for (const path of ['/', '/register', '/login', '/forgot-password', '/explore']) {
    await page.goto(path)
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320)
  }
})

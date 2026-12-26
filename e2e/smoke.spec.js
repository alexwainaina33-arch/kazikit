import { test, expect } from '@playwright/test'

test.describe('KaziKit browser smoke tests', () => {
  test('login page renders accessible account fields', async ({ page }) => {
    await page.goto('/login')

    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await expect(page.getByLabel('Email address')).toHaveAttribute('type', 'email')
    await expect(page.getByLabel('Email address')).toHaveAttribute('autocomplete', 'email')
    await expect(page.getByLabel('Password')).toHaveAttribute('type', 'password')
    await expect(page.getByLabel('Password')).toHaveAttribute('autocomplete', 'current-password')
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Sign up free' })).toHaveAttribute('href', '/signup')
  })

  test('forgot-password control opens and closes the reset form', async ({ page }) => {
    await page.goto('/login')

    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await expect(page.getByText('Reset your password')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Send reset instructions' })).toBeVisible()

    await page.getByRole('button', { name: 'Back to log in' }).click()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
  })

  test('password reset request shows a privacy-safe confirmation', async ({ page }) => {
    await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/request-password-reset', route =>
      route.fulfill({ status: 204, body: '' }),
    )
    await page.goto('/login')
    await page.getByRole('button', { name: 'Forgot password?' }).click()
    await page.getByLabel('Email address').fill('candidate@example.com')
    await page.getByRole('button', { name: 'Send reset instructions' }).click()

    await expect(page.getByText('If an account exists for that address, password reset instructions will be sent.')).toBeVisible()
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
  })

  test('signup page renders all accessible registration fields', async ({ page }) => {
    await page.goto('/signup')

    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
    await expect(page.getByLabel('Full name')).toHaveAttribute('autocomplete', 'name')
    await expect(page.getByLabel('Email address')).toHaveAttribute('type', 'email')
    await expect(page.getByLabel('Email address')).toHaveAttribute('autocomplete', 'email')
    await expect(page.getByLabel('Phone number')).toHaveAttribute('type', 'tel')
    await expect(page.getByLabel('Password')).toHaveAttribute('type', 'password')
    await expect(page.getByLabel('Password')).toHaveAttribute('minlength', '8')
    await expect(page.getByRole('button', { name: 'Create free account' })).toBeVisible()
    await expect(page.getByRole('link', { name: 'Log in' })).toHaveAttribute('href', '/login')
  })

  test('protected interview workspace redirects signed-out visitors to login', async ({ page }) => {
    await page.goto('/interview')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  })
})

test('private document vault redirects signed-out visitors to login', async ({ page }) => {
  await page.goto('/documents')

  await expect(page).toHaveURL(/\/login$/)
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
})


test('all twelve private navigation destinations resolve to protected routes', async ({ page }) => {
  const destinations = [
    '/dashboard',
    '/cv',
    '/career-analysis',
    '/career-development',
    '/network',
    '/cover-letter',
    '/applications',
    '/documents',
    '/job-search-plan',
    '/jobs',
    '/interview',
    '/upgrade',
  ]

  for (const destination of destinations) {
    await page.goto(destination)
    await expect(page).toHaveURL(/\\/login$/)
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  }
})

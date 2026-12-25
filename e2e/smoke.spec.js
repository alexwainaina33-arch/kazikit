import { test, expect } from '@playwright/test'

test.describe('KaziKit browser smoke tests', () => {
  test('login page renders accessible account fields', async ({ page }) => {
    await page.goto('/login')

    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await expect(page.getByLabel('Email address')).toHaveAttribute('type', 'email')
    await expect(page.getByLabel('Password')).toHaveAttribute('type', 'password')
    await expect(page.getByRole('button', { name: 'Log in' })).toBeVisible()
  })

  test('protected interview workspace redirects signed-out visitors to login', async ({ page }) => {
    await page.goto('/interview')

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  })
})

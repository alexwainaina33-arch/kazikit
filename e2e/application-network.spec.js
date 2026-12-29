import { test, expect } from '@playwright/test'

test('Applications can copy a saved contact into the private Network CRM', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('pocketbase_auth', JSON.stringify({
      token: 'test-session-token',
      model: { id: 'network_user_001', email: 'network@example.com' },
    }))
    localStorage.setItem('kazikit-professional-contacts:network_user_001', '[]')
  })
  await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/auth-refresh', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ token: 'test-session-token', record: { id: 'network_user_001', email: 'network@example.com' } }),
    }),
  )
  await page.route('**/api/collections/kk_applications/records*', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        page: 1,
        perPage: 30,
        totalItems: 1,
        totalPages: 1,
        items: [{
          id: 'application_001',
          company: 'Acme Global',
          role: 'Finance Officer',
          applied_date: '2026-12-20',
          status: 'applied',
          salary_offered: '',
          contact_name: '',
          contact_phone: '',
          next_action: '',
          notes: '',
          user: 'network_user_001',
          created: '2026-12-20T10:00:00.000Z',
          updated: '2026-12-20T10:00:00.000Z',
        }],
      }),
    }),
  )

  await page.goto('/applications')
  await expect(page.getByText('Job Applications', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Open details' }).click()
  await page.getByLabel('Contact person').fill('Jane Recruiter')
  await page.getByLabel('Contact email').fill('jane@acme.example')
  await page.getByRole('button', { name: 'Save contact to Network CRM' }).click()

  await expect(page.getByRole('main').getByText('Recruiter & Network CRM')).toBeVisible()
  await expect(page.getByText('Jane Recruiter', { exact: true })).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kazikit-professional-contacts:network_user_001')))
  expect(saved).toHaveLength(1)
  expect(saved[0].email).toBe('jane@acme.example')
  expect(saved[0].company).toBe('Acme Global')
  expect(saved[0].role).toBe('Finance Officer')
  await expect(page.getByText('Interaction history')).toBeVisible()
})

import { test, expect } from '@playwright/test'

test('Find Jobs loads saved jobs and alerts for the restored account only', async ({ page }) => {
  await page.addInitScript(() => {
    const userId = 'jobs_user_001'
    localStorage.setItem('pocketbase_auth', JSON.stringify({ token: 'test-session-token', model: null }))
    localStorage.setItem('kazikit:saved-jobs:guest', JSON.stringify(['guest-job']))
    localStorage.setItem('kazikit:saved-jobs:' + userId, JSON.stringify(['jobicy-12']))
    localStorage.setItem('kazikit:job-alert:guest:v1', JSON.stringify({
      id: 'guest-alert',
      filters: { search: 'guest-only', category: 'all', location: 'all', type: 'all' },
    }))
    localStorage.setItem('kazikit:job-alert:' + userId + ':v1', JSON.stringify({
      id: 'account-alert',
      filters: { search: 'finance analyst', category: 'Finance', location: 'worldwide', type: 'all' },
    }))
    localStorage.setItem('kazikit:job-board:multi-source:v2', JSON.stringify({
      fetchedAt: new Date().toISOString(),
      expiresAt: Date.now() + 60 * 60 * 1000,
      jobs: [{
        id: 'jobicy-12',
        sourceId: '12',
        source: 'Jobicy',
        title: 'Finance Analyst',
        company: 'Acme Global',
        url: 'https://jobicy.com/jobs/finance-analyst-12',
        category: 'Finance',
        jobType: 'Full-Time',
        location: 'Worldwide',
        level: 'Entry Level',
        salary: 'USD 40,000 yearly',
        publishedAt: new Date().toISOString(),
        description: 'Remote finance analyst role with Excel reporting.',
        tags: ['Finance', 'Excel'],
      }],
    }))
  })
  await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/auth-refresh', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ token: 'test-session-token', record: { id: 'jobs_user_001', email: 'jobs@example.com' } }),
    }),
  )
  await page.goto('/jobs')

  await expect(page.getByRole('heading', { name: 'Find remote jobs' })).toBeVisible()
  await expect(page.getByRole('button', { name: '★ Saved jobs (1)' })).toBeVisible()
  await expect(page.getByText(/finance analyst.*Finance.*Worldwide/i)).toBeVisible()
  await expect(page.getByText(/Alert active on this device/)).toBeVisible()
  await expect(page.getByText(/Saved alert:.*finance analyst.*Worldwide/i)).toBeVisible()

  await page.getByRole('button', { name: '★ Saved jobs (1)' }).click()
  await expect(page.getByText('Finance Analyst', { exact: true })).toBeVisible()
  await expect(page.getByText('guest-job', { exact: true })).toHaveCount(0)
})

import { test, expect } from '@playwright/test'

const candidate = {
  id: 'candidate_cv_001',
  user: 'candidate_user_123',
  full_name: 'Amina Njeri',
  job_title: 'Finance Officer',
  summary: 'Finance professional experienced in accounting and financial reporting.',
  skills: ['Accounting', 'Excel', 'Xero'],
  experience: [{ role: 'Finance Officer', company: 'Example Ltd', duration: '2022–2025', description: 'Prepared financial reports and reconciled accounts.' }],
  education: [],
  certifications: [],
}

async function signInAndLoadCv(page) {
  await page.addInitScript(() => {
    localStorage.setItem('pocketbase_auth', JSON.stringify({
      token: 'test-session-token',
      model: { id: 'candidate_user_123', email: 'candidate@example.com' },
    }))
  })
  await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/auth-refresh', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      token: 'test-session-token',
      record: { id: 'candidate_user_123', email: 'candidate@example.com' },
    }) }),
  )
  await page.route('**/api/collections/kk_cvs/records**', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      page: 1, perPage: 2, totalItems: 1, totalPages: 1, items: [candidate],
    }) }),
  )
  await page.route('**/api/collections/kk_applications/records**', route => {
    if (route.request().method() === 'POST') {
      const payload = route.request().postDataJSON()
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'application_001', ...payload, created: new Date().toISOString(), updated: new Date().toISOString() }) })
    }
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ page: 1, perPage: 200, totalItems: 0, totalPages: 0, items: [] }) })
  })
}

const jobDescription = 'Finance Officer responsibilities include accounting, financial reporting, payroll, bank reconciliation, Excel and communication. The role requires accuracy, compliance and strong customer service skills.'

test('Career Fit saves and reopens complete reports and connects them to interview and development plans', async ({ page }) => {
  let createdApplication = null
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/api/collections/kk_applications/records')) {
      createdApplication = request.postDataJSON()
    }
  })
  await signInAndLoadCv(page)
  await page.goto('/career-analysis')
  await expect(page.getByRole('status')).toContainText('Amina Njeri')

  await page.getByPlaceholder('e.g. Finance Officer').fill('Finance Officer')
  await page.getByPlaceholder('e.g. Example Ltd').fill('Example Ltd')
  await page.getByPlaceholder(/Paste the job advert/).fill(jobDescription)
  await page.getByRole('button', { name: 'Analyse my career fit' }).click()

  await expect(page.getByText('Matched evidence (', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Save analysis' }).click()
  await expect(page.getByRole('button', { name: 'View saved analyses (1)' })).toBeVisible()
  await page.getByRole('button', { name: 'View saved analyses (1)' }).click()
  await page.getByRole('button', { name: 'Reopen' }).click()
  await expect(page.getByPlaceholder(/Paste the job advert/)).toHaveValue(jobDescription)

  await page.getByRole('button', { name: 'Draft cover letter' }).click()
  await expect(page).toHaveURL(/cover-letter$/)
  await expect(page.getByPlaceholder(/Paste the full job description here/)).toHaveValue(jobDescription)
  await expect(page.getByRole('textbox', { name: 'Marketing Officer', exact: true })).toHaveValue('Finance Officer')
  await expect(page.getByRole('textbox', { name: 'Safaricom PLC', exact: true })).toHaveValue('Example Ltd')

  await page.goto('/career-analysis')
  await expect(page.getByText('CV ready · Amina Njeri')).toBeVisible()
  await page.getByPlaceholder(/Paste the job advert/).fill(jobDescription)
  await page.getByPlaceholder('e.g. Finance Officer').fill('Finance Officer')
  await page.getByPlaceholder('e.g. Example Ltd').fill('Example Ltd')
  await page.getByRole('button', { name: 'Analyse my career fit' }).click()
  await page.getByRole('button', { name: 'Track this vacancy' }).click()
  await expect(page).toHaveURL(/applications$/)
  await expect(page.getByPlaceholder('Job title')).toBeVisible()
  await expect(page.getByPlaceholder('Company or organisation')).toBeVisible()
  await expect(page.getByPlaceholder('Interview details, job link, requirements or reminders…')).toBeVisible()
  await page.getByRole('button', { name: 'Save application' }).click()
  await expect(page.getByText('Application logged')).toBeVisible()
  expect(createdApplication.company).toBe('Example Ltd')
  expect(createdApplication.role).toBe('Finance Officer')
  expect(createdApplication.notes).toContain('career-fit-analysis')
  expect(createdApplication.notes).toContain(jobDescription)

  await page.goto('/career-analysis')
  await expect(page.getByText('CV ready · Amina Njeri')).toBeVisible()
  await page.getByPlaceholder(/Paste the job advert/).fill(jobDescription)
  await page.getByPlaceholder('e.g. Finance Officer').fill('Finance Officer')
  await page.getByRole('button', { name: 'Analyse my career fit' }).click()
  await page.getByRole('button', { name: 'Add review gaps →' }).click()
  await expect(page).toHaveURL(/career-development$/)
  const goals = await page.evaluate(() => JSON.parse(localStorage.getItem('kazikit-career-development:candidate_user_123') || '[]'))
  expect(goals.length).toBeGreaterThan(0)
  expect(goals.every(goal => goal.action.includes('genuine skill gap or missing CV evidence'))).toBe(true)
  await expect(page.getByText(goals[0].skill, { exact: true })).toBeVisible()
})

test('Career Development remembers the user-edited target role after reload', async ({ page }) => {
  await signInAndLoadCv(page)
  await page.goto('/career-development')
  const targetRole = page.getByLabel('Target role')
  await expect(targetRole).toHaveValue('Finance Officer')
  await targetRole.fill('Product Manager')
  await page.reload()
  await expect(page.getByLabel('Target role')).toHaveValue('Product Manager')
})

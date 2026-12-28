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
}

const jobDescription = 'Finance Officer responsibilities include accounting, financial reporting, payroll, bank reconciliation, Excel and communication. The role requires accuracy, compliance and strong customer service skills.'

test('Career Fit saves and reopens complete reports and connects them to interview and development plans', async ({ page }) => {
  await signInAndLoadCv(page)
  page.on('response', response => { if (response.url().includes('/kk_cvs/records')) console.log('CAREER_CV_RESPONSE', response.status(), response.url()) })
  await page.goto('/career-analysis')
  await expect(page.getByRole('status')).not.toHaveText('Loading CV…')
  console.log('CAREER_CV_STATUS', await page.getByRole('status').innerText())
  expect(await page.getByRole('alert').innerText().catch(() => '')).toBe('')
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

  await page.getByRole('button', { name: 'Prepare interview from this vacancy' }).click()
  await expect(page).toHaveURL(/interview$/)
  await expect(page.getByPlaceholder('e.g. Finance Officer')).toHaveValue('Finance Officer')
  await expect(page.getByPlaceholder('e.g. Example Ltd')).toHaveValue('Example Ltd')
  await expect(page.getByPlaceholder(/Paste the complete job description/)).toHaveValue(jobDescription)

  await page.goto('/career-analysis')
  await expect(page.getByText('CV ready · Amina Njeri')).toBeVisible()
  await page.getByPlaceholder(/Paste the job advert/).fill(jobDescription)
  await page.getByPlaceholder('e.g. Finance Officer').fill('Finance Officer')
  await page.getByRole('button', { name: 'Analyse my career fit' }).click()
  await page.getByRole('button', { name: 'Add review gaps to Career Development' }).click()
  await expect(page).toHaveURL(/career-development$/)
  const goals = await page.evaluate(() => JSON.parse(localStorage.getItem('kazikit-career-development:candidate_user_123') || '[]'))
  expect(goals.length).toBeGreaterThan(0)
  expect(goals.every(goal => goal.action.includes('genuine skill gap or missing CV evidence'))).toBe(true)
})

import { test, expect } from '@playwright/test'

async function signIn(page) {
  await page.addInitScript(() => {
    localStorage.setItem('pocketbase_auth', JSON.stringify({ token: 'test-session-token', model: { id: 'network_user_001', email: 'network@example.com' } }))
  })
  await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/auth-refresh', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: 'test-session-token', record: { id: 'network_user_001', email: 'network@example.com' } }) }),
  )
}

test('Recruiter CRM saves contacts, records interactions and prepares personalised messages', async ({ page }) => {
  await signIn(page)
  await page.goto('/network')
  await expect(page.getByRole('main').getByText('Recruiter & Network CRM')).toBeVisible()
  await page.getByRole('button', { name: /Add contact/ }).click()
  await page.getByLabel('Full name').fill('Jane Recruiter')
  await page.getByLabel('Company / organisation').fill('Acme Global')
  await page.getByLabel('Role / position').fill('Finance Officer')
  await page.getByLabel('Email address').fill('jane@acme.example')
  await page.getByLabel('Professional profile URL').fill('https://www.linkedin.com/in/jane-example')
  await page.getByLabel('Next follow-up date').fill('2027-01-05')
  await page.getByRole('button', { name: 'Save contact' }).click()
  await expect(page.getByText('Jane Recruiter', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'View timeline' }).click()
  await page.getByRole('button', { name: 'Create draft' }).click()
  const draft = page.getByRole('textbox', { name: 'Message draft' })
  await expect(draft).toHaveValue(/Jane Recruiter/)
  await expect(draft).toHaveValue(/Acme Global/)
  await expect(draft).toHaveValue(/Finance Officer/)
  await page.getByLabel('Message template').selectOption('thank_you')
  await page.getByRole('button', { name: 'Create draft' }).click()
  await expect(draft).toHaveValue(/Thank you for taking the time to speak with me/)
  await page.getByRole('textbox', { name: 'What happened?' }).fill('Discussed the role and next steps.')
  await page.getByRole('button', { name: 'Add note' }).click()
  await expect(page.getByText('Discussed the role and next steps.')).toBeVisible()
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kazikit-professional-contacts:network_user_001')))
  expect(saved).toHaveLength(1)
  expect(saved[0].profileUrl).toBe('https://www.linkedin.com/in/jane-example')
  expect(saved[0].history).toHaveLength(1)
})

test('Recruiter CRM safely normalises malformed legacy contacts', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('pocketbase_auth', JSON.stringify({ token: 'test-session-token', model: { id: 'network_user_001', email: 'network@example.com' } }))
    localStorage.setItem('kazikit-professional-contacts:network_user_001', JSON.stringify([null, { name: 'Old Contact' }, { name: 'Duplicate A', id: 'same' }, { name: 'Duplicate B', id: 'same' }]))
  })
  await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/auth-refresh', route =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ token: 'test-session-token', record: { id: 'network_user_001', email: 'network@example.com' } }) }),
  )
  await page.goto('/network')
  await expect(page.getByText('Old Contact', { exact: true })).toBeVisible()
  await expect(page.getByText('Duplicate A', { exact: true })).toBeVisible()
  await expect(page.getByText('Duplicate B', { exact: true })).toBeVisible()
  await expect.poll(async () => page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('kazikit-professional-contacts:network_user_001') || 'null')
    return {
      isArray: Array.isArray(saved),
      length: Array.isArray(saved) ? saved.length : null,
      allHaveIds: Array.isArray(saved) && saved.every(contact => contact && contact.id),
      uniqueIds: Array.isArray(saved) ? new Set(saved.map(contact => contact?.id).filter(Boolean)).size : null,
    }
  }), { timeout: 15000 }).toEqual({ isArray: true, length: 3, allHaveIds: true, uniqueIds: 3 })
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kazikit-professional-contacts:network_user_001')))
  expect(new Set(saved.map(contact => contact.id)).size).toBe(3)
})

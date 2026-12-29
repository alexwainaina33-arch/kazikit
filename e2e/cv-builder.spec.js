import { test, expect } from '@playwright/test';

test('CV Builder loads, saves the canonical profile and shows portfolio website in preview', async ({ page }) => {
  let savedProfile = null;
  await page.setViewportSize({ width: 390, height: 844 });

  await page.addInitScript(() => {
    localStorage.setItem('pocketbase_auth', JSON.stringify({
      token: 'test-session-token',
      model: { id: 'candidate_user_123', email: 'candidate@example.com' },
    }));
    window.print = () => { window.__printed = true; };
  });

  await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/auth-refresh', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        token: 'test-session-token',
        record: { id: 'candidate_user_123', email: 'candidate@example.com' },
      }),
    }),
  );

  await page.route('**/api/collections/kk_subscriptions/records**', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        page: 1, perPage: 100, totalItems: 1, totalPages: 1,
        items: [{ id: 'purchase_1', plan: 'cv_download', active: true, expires_at: '2027-12-27T00:00:00.000Z' }],
      }),
    }),
  );

  await page.route('**/api/collections/kk_cvs/records**', async route => {
    if (route.request().method() === 'GET') {
      const items = savedProfile ? [{ id: 'candidate_cv_001', ...savedProfile }] : [];
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ page: 1, perPage: 2, totalItems: items.length, totalPages: items.length ? 1 : 0, items }),
      });
    }
    if (route.request().method() === 'POST') {
      savedProfile = route.request().postDataJSON();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: 'candidate_cv_001',
          ...savedProfile,
          created: '2026-12-27 00:00:00.000Z',
          updated: '2026-12-27 00:00:00.000Z',
        }),
      });
    }
    return route.continue();
  });

  await page.goto('/cv');
  await expect(page.getByRole('main').getByText('CV Builder', { exact: true })).toBeVisible();
  await expect(page.getByText('Your saved CV is still loading…')).toHaveCount(0);

  const accentSwatch = page.getByRole('button', { name: 'Use #C8963E accent colour' });
  await accentSwatch.click();
  await expect(accentSwatch).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: /Work Experience/ }).first().click();
  await page.getByRole('button', { name: 'Move Work Experience down' }).click();
  await page.getByRole('button', { name: 'Move Work Experience up' }).click();
  await page.getByRole('button', { name: 'Hide Work Experience section' }).click();
  await page.getByRole('button', { name: 'Show Work Experience section' }).click();

  await page.getByRole('button', { name: /Profile Summary/ }).first().click();
  await page.getByPlaceholder('Jane Wanjiku Kamau').fill('Amina Njeri');
  await page.getByLabel('Portfolio / Website').fill('amina.example.com');

  await page.getByPlaceholder(/Results-driven marketing professional/).fill('Finance professional with experience in reporting, reconciliations and operational controls. Known for accurate analysis and reliable delivery.');
  await page.getByRole('button', { name: /Work Experience/ }).first().click();
  await page.getByPlaceholder('Safaricom PLC').fill('Example Ltd');
  await page.getByPlaceholder('Senior Marketing Officer').fill('Finance Officer');
  await page.getByPlaceholder('Jan 2022 – Present').fill('Jan 2022 – Present');
  await page.getByPlaceholder(/Grew brand awareness by 40%/).fill('Reconciled monthly accounts and improved reporting accuracy by 25%.');
  await page.getByRole('button', { name: /Education/ }).first().click();
  await page.getByPlaceholder('University of Nairobi').fill('University of Nairobi');
  await page.getByPlaceholder('BSc. Business Administration (Marketing)').fill('Bachelor of Commerce');
  await page.getByPlaceholder('2021').fill('2021');
  await page.getByPlaceholder('Upper Second Class').fill('Second Class Upper');
  await page.getByRole('button', { name: /Skills/ }).first().click();
  await page.getByPlaceholder('Type a skill and press Enter...').fill('Financial reporting');
  await page.getByPlaceholder('Type a skill and press Enter...').press('Enter');
  await page.getByRole('button', { name: /Languages/ }).first().click();
  await page.getByPlaceholder('Swahili').fill('English');
  await page.getByRole('button', { name: /Achievements & Awards/ }).first().click();
  await page.getByPlaceholder('Employee of the Year 2023 — Equity Bank Kenya').fill('Improved month-end reporting accuracy by 25%.');
  await page.getByRole('button', { name: /Referees/ }).first().click();
  await page.getByPlaceholder('Dr. James Mwangi').fill('James Mwangi');
  await page.getByPlaceholder('Head of Marketing').fill('Finance Manager');
  await page.getByPlaceholder('Equity Bank Kenya').fill('Example Group');
  await page.getByPlaceholder('+254 7XX XXX XXX').last().fill('+254700000000');
  await page.getByPlaceholder('j.mwangi@equitybank.co.ke').fill('james@example.com');

  await page.getByRole('button', { name: /Certifications/ }).first().click();
  await page.getByPlaceholder('Google Project Management Certificate').fill('Google Project Management Certificate');
  await page.getByPlaceholder('Coursera / Google').fill('Google');
  await page.getByPlaceholder('2024').fill('2025');
  await page.getByPlaceholder('https://credential.example.com/verify/...').fill('https://credentials.example.com/verify/123');
  await page.getByRole('button', { name: /Save CV/ }).click();

  await expect(page.getByText('CV saved!')).toBeVisible();
  expect(savedProfile).toMatchObject({
    user: 'candidate_user_123',
    full_name: 'Amina Njeri',
    website: 'amina.example.com',
    summary: 'Finance professional with experience in reporting, reconciliations and operational controls. Known for accurate analysis and reliable delivery.',
    experience: [{ company: 'Example Ltd', role: 'Finance Officer', duration: 'Jan 2022 – Present', description: 'Reconciled monthly accounts and improved reporting accuracy by 25%.' }],
    education: [{ school: 'University of Nairobi', degree: 'Bachelor of Commerce', year: '2021', grade: 'Second Class Upper' }],
    skills: ['Financial reporting'],
    certifications: [{ title: 'Google Project Management Certificate', issuer: 'Google', year: '2025', link: 'https://credentials.example.com/verify/123' }],
    languages: [{ language: 'English', proficiency: 'Fluent' }],
    achievements: [{ text: 'Improved month-end reporting accuracy by 25%.' }],
    referees: [{ name: 'James Mwangi', title: 'Finance Manager', company: 'Example Group', phone: '+254700000000', email: 'james@example.com' }],
  });

  await page.getByRole('button', { name: /Full preview/ }).click();
  await expect(page.getByText('amina.example.com')).toBeVisible();
  await expect(page.getByText('Credential: https://credentials.example.com/verify/123')).toBeVisible();
  await page.getByRole('button', { name: /Print \/ PDF/ }).click();
  await page.waitForFunction(() => window.__printed === true);
  const columnCount = await page.locator('.cv-builder-layout').evaluate(element =>
    getComputedStyle(element).gridTemplateColumns.trim().split(/\\s+/).length,
  );
  expect(columnCount).toBe(1);

  await page.reload();
  await expect(page.getByPlaceholder('Jane Wanjiku Kamau')).toHaveValue('Amina Njeri');
  await expect(page.getByLabel('Portfolio / Website')).toHaveValue('amina.example.com');
  await page.getByRole('button', { name: 'Certifications', exact: true }).click();
  await expect(page.getByPlaceholder('https://credential.example.com/verify/...')).toHaveValue('https://credentials.example.com/verify/123');
});


test('CV Builder refuses to edit or overwrite duplicate candidate profiles', async ({ page }) => {
  let writes = 0;
  await page.addInitScript(() => {
    localStorage.setItem('pocketbase_auth', JSON.stringify({
      token: 'test-session-token',
      model: { id: 'candidate_user_123', email: 'candidate@example.com' },
    }));
    sessionStorage.setItem('kazikit:cv-working-copy', JSON.stringify({ content: { full_name: 'Amina Njeri' }, version: 2 }));
  });
  await page.route('https://fieldtrack-kenya.fly.dev/api/collections/kk_users/auth-refresh', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        token: 'test-session-token',
        record: { id: 'candidate_user_123', email: 'candidate@example.com' },
      }),
    }),
  );
  await page.route('**/api/collections/kk_subscriptions/records**', route =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ page: 1, perPage: 100, totalItems: 0, totalPages: 0, items: [] }),
    }),
  );
  await page.route('**/api/collections/kk_cvs/records**', async route => {
    if (route.request().method() === 'GET') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          page: 1, perPage: 2, totalItems: 2, totalPages: 1,
          items: [
            { id: 'cv_new', user: 'candidate_user_123', full_name: 'Amina Njeri' },
            { id: 'cv_old', user: 'candidate_user_123', full_name: 'Amina Njeri' },
          ],
        }),
      });
    }
    if (route.request().method() === 'POST' || route.request().method() === 'PATCH') writes += 1;
    return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ message: 'Unexpected write' }) });
  });

  await page.goto('/cv');
  await expect(page.getByRole('alert')).toContainText('Your saved CV could not be loaded.');
  await expect(page.getByRole('button', { name: /Save CV/ })).toBeDisabled();
  await expect(page.getByRole('button', { name: /Full preview/ })).toBeDisabled();
  await expect(page.locator('.cv-builder-layout')).toHaveAttribute('inert', '');
  expect(await page.evaluate(() => sessionStorage.getItem('kazikit:cv-working-copy'))).not.toBeNull();
  expect(writes).toBe(0);
});

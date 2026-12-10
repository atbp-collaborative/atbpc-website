import { expect, test } from '@playwright/test';

test.describe('public intake forms', () => {
  const guardedForms = [
    { name: 'supplier', path: '/contact/partner-with-us/supplier', heading: 'supply us with quality specifications' },
    { name: 'builder', path: '/contact/partner-with-us/builder', heading: 'be our partner builder' },
    { name: 'consultant', path: '/contact/partner-with-us/consultant', heading: 'be our partner consultant' },
    { name: 'regular career', path: '/contact/grow-with-us/regular-programs', heading: 'grow with us' },
    { name: 'apprenticeship', path: '/contact/grow-with-us/apprenticeship-programs', heading: 'grow with us' },
  ];

  for (const form of guardedForms) {
    test(`${form.name}: starts with submission blocked`, async ({ page }) => {
      await page.goto(form.path);
      await expect(page.getByRole('heading', { name: form.heading, exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Submit Application' }).last()).toBeDisabled();
    });
  }

  test('discovery: requires details and a timeslot', async ({ page }) => {
    await page.goto('/contact/case-study-house/discovery-session');
    await expect(page.getByRole('heading', { name: 'schedule a discovery session' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Submit', exact: true })).toBeDisabled();
  });

  test('proposal: keeps draft contact details across a reload', async ({ page }) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    await page.locator('input[name="firstName"]').first().fill('Automated Test');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('proposal-form') || '{}').principalDecisionMakers?.[0]?.firstName)).toBe('Automated Test');
    await page.reload();
    await expect(page.locator('input[name="firstName"]').first()).toHaveValue('Automated Test');
    await page.getByRole('button', { name: 'Next Step' }).click();
    await expect(page.getByRole('button', { name: 'Back' })).toBeEnabled();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.locator('input[name="firstName"]').first()).toHaveValue('Automated Test');
  });

  test('proposal: rejects an empty request', async ({ page }, testInfo) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    const nextSteps = testInfo.project.name === 'mobile-chromium' ? 3 : 1;
    for (let step = 0; step < nextSteps; step += 1) {
      await page.getByRole('button', { name: 'Next Step' }).click();
      const visibleStep = testInfo.project.name === 'mobile-chromium' ? step + 2 : 3;
      await expect(page.getByRole('heading', { name: new RegExp(`Step ${visibleStep}\\.`) })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Submit Proposal' }).click();
    await expect(page.getByText('Business Entity is required')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Proposal Submitted Successfully' })).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(0);
  });

  test('proposal: saves a complete local request', async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const address = {
      country: 'Philippines', regionCode: '130000000', regionName: 'National Capital Region',
      provinceCode: '137400000', provinceName: 'Metro Manila', cityCode: '137404000', cityName: 'Quezon City',
      barangayCode: '137404001', barangayName: 'Bagong Pag-asa', addressLine: '123 Example St',
    };
    const person = { firstName: 'Alex', lastName: 'Santos', contactNo: '09171234567', email: 'alex@example.com' };
    const completeRequest = {
      businessEntity: 'Business', businessName: 'Automated Test Business', clientAddress: address,
      principalDecisionMakers: [person], authorizedRepresentatives: [person],
      category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure',
      services: 'Comprehensive Services', scope: 'Comprehensive Design Services',
      propertyAreaType: 'tla', propertyAreaSize: '100', projectAddress: address, mapCoordinates: null,
      constructionBudget: '1M-3M', attachments: [],
    };
    await page.addInitScript((request) => localStorage.setItem('proposal-form', JSON.stringify(request)), completeRequest);
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    const nextSteps = testInfo.project.name === 'mobile-chromium' ? 3 : 1;
    for (let step = 0; step < nextSteps; step += 1) {
      await page.getByRole('button', { name: 'Next Step' }).click();
      const visibleStep = testInfo.project.name === 'mobile-chromium' ? step + 2 : 3;
      await expect(page.getByRole('heading', { name: new RegExp(`Step ${visibleStep}\\.`) })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Submit Proposal' }).click();
    await expect(page.getByRole('heading', { name: 'Proposal Submitted Successfully' })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: 'proposal', title: 'Automated Test Business' });
  });
});

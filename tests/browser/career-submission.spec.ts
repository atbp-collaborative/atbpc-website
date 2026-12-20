import { expect, test, type Page } from '@playwright/test';

async function fillApprenticeship(page: Page) {
  page.setDefaultTimeout(15_000);
  page.setDefaultNavigationTimeout(60_000);
  await page.route('**/rest/v1/roles?*', route => route.fulfill({ json: [{
    id: 'role-app-ale', role_code: 'APP-ALE', role_title: 'Diversified Architectural Experience Apprentice',
    category: 'designers', track_id: 'APPRENTICE_ALE_3840', role_description: 'Architecture apprenticeship. [Read about our process](/studio/our-process/designing-with-values).', sort_order: 10,
  }] }));
  await page.goto('/contact/grow-with-us/apprenticeship-programs', { waitUntil: 'domcontentloaded' });
  // The initial HTML has all department placeholders. Wait for the mocked role
  // effect to finish so interactions cannot race React hydration.
  await expect(page.locator('select[name="department"] option')).toHaveCount(2);
  await page.locator('select[name="department"]').selectOption('designers');
  await page.locator('select[name="structure"]').selectOption({ label: '[APP-ALE: Diversified Architectural Experience Apprentice]' });
  for (const [name, value] of Object.entries({ firstName: 'Test Ana', lastName: 'Santos', email: 'ana@example.com', contactNumber: '09170000001' })) {
    await page.locator(`input[name="${name}"]`).fill(value);
  }
  await page.locator('select[name="country"]').selectOption('Canada');
  await page.locator('input[name="cityName"]').fill('Toronto');
  await page.locator('input[name="addressLine"]').fill('123 Example Street');
  await page.getByRole('button', { name: 'Add Contact', exact: true }).click();
  for (const [name, value] of Object.entries({ 'emergency-name': 'Test Maria Santos', 'emergency-relationship': 'Parent', 'emergency-number': '09170000002', 'emergency-landline': '0280000000', 'emergency-email': 'maria@example.com' })) {
    await page.locator(`input[name="${name}"]`).fill(value);
  }
  await page.getByRole('button', { name: 'Save Emergency Contact', exact: true }).click();
  await page.getByRole('button', { name: 'Add Documents', exact: true }).click();
  const documents = page.getByRole('dialog', { name: 'Documents', exact: true });
  await documents.getByRole('switch').check();
  await documents.getByLabel('Shared folder link').fill('https://drive.google.com/drive/folders/example');
  await documents.getByLabel('Resumé', { exact: false }).fill('Resume');
  await documents.getByRole('button', { name: 'Confirm', exact: true }).click();
  await expect(documents).toHaveCount(0);
  await page.getByRole('button', { name: 'Privacy Statement *', exact: true }).filter({ visible: true }).click();
  await page.getByRole('checkbox').last().check();
  await page.getByRole('button', { name: /^(Confirm|Understood)$/ }).click();
  await expect(page.getByRole('button', { name: 'Submit Application', exact: true }).filter({ visible: true })).toBeEnabled();
}

for (const translated of [false, true]) test(`apprenticeship displays success without a rendering error${translated ? ' after text translation' : ''}`, async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/api/intake/application', route => route.fulfill({ status: 201, json: { success: true } }));
  await fillApprenticeship(page);
  if (translated) {
    // Browser translation replaces React's text nodes with generated elements.
    // Keep the visible text unchanged while reproducing that DOM transformation.
    await page.locator('form div.whitespace-pre-wrap').evaluate(element => {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const texts: Text[] = [];
      while (walker.nextNode()) texts.push(walker.currentNode as Text);
      for (const text of texts) {
        const font = document.createElement('font');
        font.textContent = text.textContent;
        text.replaceWith(font);
      }
    });
  }
  await page.getByRole('button', { name: 'Submit Application', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText('Application Submitted!', { exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Application Submitted Successfully', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Submit Application', exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('apprenticeship keeps applicant data after a rejected submission and allows retry', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  let requests = 0;
  await page.route('**/api/intake/application', route => {
    requests++;
    return route.fulfill(requests === 1
      ? { status: 503, json: { error: 'Please try again shortly.' } }
      : { status: 201, json: { success: true } });
  });
  await fillApprenticeship(page);
  const submit = page.getByRole('button', { name: 'Submit Application', exact: true }).filter({ visible: true });
  await submit.click();
  await expect(page.getByText('Please try again shortly.', { exact: true })).toBeVisible();
  await expect(page.locator('input[name="firstName"]')).toHaveValue('Test Ana');
  await expect(submit).toBeEnabled();
  await submit.click();
  await expect(page.getByText('Application Submitted!', { exact: true })).toBeVisible();
  expect(requests).toBe(2);
  expect(errors).toEqual([]);
});

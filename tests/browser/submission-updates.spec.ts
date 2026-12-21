import { expect, test } from '@playwright/test';

for (const route of ['proposal-requests', 'applications', 'partner-applications']) {
  test(`${route} blurs submissions while loading`, async ({ page }) => {
    let release!: () => void;
    const gate = new Promise<void>(resolve => { release = resolve; });
    await page.route('**/api/admin/intake/**', async route => {
      if (!route.request().url().endsWith('/counts')) await gate;
      await route.fulfill({ json: { records: [], counts: {} } });
    });
    try {
      await page.goto(`/admin/${route}`);
      const loading = page.getByRole('status').filter({ hasText: 'Loading submissions...' });
      await expect(loading).toBeVisible();
      await expect(loading.locator('..')).toHaveCSS('backdrop-filter', 'blur(8px)');
      release();
      await expect(loading).toHaveCount(0);
    } finally { release(); }
  });
}

test('consultant documents require three supporting documents including a license', async ({ page }) => {
  await page.goto('/contact/partner-with-us/consultant');
  await page.getByRole('button', { name: 'Add Documents', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Documents & Licenses', exact: true });
  await expect(dialog.getByText(/At least 3 supporting documents are required/)).toBeVisible();
  const save = dialog.getByRole('button', { name: 'Save Documents', exact: true });
  await expect(save).toBeDisabled();
  await dialog.getByRole('switch').check();
  await dialog.locator('#shared-folder-url').fill('https://drive.google.com/drive/folders/credentials');
  await dialog.locator('#folder-prcLicense').fill('PRC');
  await dialog.locator('#folder-secRegistration').fill('SEC');
  await expect(save).toBeDisabled();
  await dialog.locator('#folder-birRegistration').fill('BIR');
  await expect(save).toBeEnabled();
  await dialog.locator('#folder-prcLicense').clear();
  await dialog.locator('#folder-dtiRegistration').fill('DTI');
  await expect(save).toBeDisabled();
});

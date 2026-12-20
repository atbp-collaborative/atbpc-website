import { expect, test } from '@playwright/test';

test('Escape dismisses admin confirmation, CMS editors, and account provisioning', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/admin/dashboard');
  await page.getByRole('button', { name: 'Sign Out', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sign Out of Dashboard' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Sign Out of Dashboard' })).toHaveCount(0);
  await expect(page).toHaveURL(/\/admin\/dashboard$/);

  await page.goto('/admin/content');
  await page.getByRole('button', { name: 'Add Hero Slide', exact: true }).click();
  const slide = page.getByRole('heading', { name: 'Add Hero Slide', exact: true });
  await expect(slide).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(slide).toHaveCount(0);
  await page.getByRole('button', { name: 'Processes', exact: true }).click();
  await page.getByRole('button', { name: 'Add Stage Group', exact: true }).click();
  const group = page.getByRole('heading', { name: 'New Stage Group', exact: true });
  await expect(group).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(group).toHaveCount(0);

  await page.goto('/admin/super-panel');
  await page.getByRole('button', { name: 'Provision Admin Account', exact: true }).click();
  const account = page.getByRole('heading', { name: 'provision admin account', exact: true });
  await expect(account).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(account).toHaveCount(0);
});

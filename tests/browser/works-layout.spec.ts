import { expect, test } from '@playwright/test';

test('Works preserves its three-card landing and category pages keep All below the header', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/works');
  for (const category of ['shelter', 'livelihood', 'community']) {
    await expect(page.getByRole('heading', { name: category, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('button', { name: 'Filter: All', exact: true })).toHaveCount(0);
  await page.getByRole('heading', { name: 'shelter', exact: true }).click();
  await expect(page).toHaveURL(/\/works\/Shelter$/);
  const heading = page.getByRole('heading', { name: 'shelter', exact: true });
  await expect(heading).toBeVisible();
  await expect(page.getByRole('button', { name: 'Filter: All', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const viewport of [
    { width: 1908, height: 928 },
    { width: 1366, height: 600 },
    { width: 820, height: 1180 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    const header = await page.locator('#main-header').boundingBox();
    const title = await heading.boundingBox();
    const filters = await page.getByRole('button', { name: 'Filter: All', exact: true }).boundingBox();
    const footer = await page.locator('#main-footer').boundingBox();
    expect(title!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
    expect(filters!.y).toBeGreaterThanOrEqual(title!.y + title!.height);
    expect(filters!.y + filters!.height).toBeLessThan(footer!.y);
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(viewport.height + 1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    if (viewport.width === 1908) await page.screenshot({ path: test.info().outputPath('works-desktop.png') });
    if (viewport.width === 390) await page.screenshot({ path: test.info().outputPath('works-mobile.png') });
  }
});

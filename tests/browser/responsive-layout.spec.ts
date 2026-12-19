import { expect, test } from '@playwright/test';

test('navigation uses the drawer on tablets and desktop links on laptops', async ({ browser, baseURL }) => {
  test.setTimeout(90_000);
  for (const viewport of [
    { width: 820, height: 1180, hasTouch: true, drawer: true },
    { width: 1180, height: 820, hasTouch: true, drawer: true },
    { width: 1366, height: 1024, hasTouch: true, drawer: true },
    { width: 1366, height: 768, hasTouch: false, drawer: false },
    { width: 2560, height: 1440, hasTouch: false, drawer: false },
  ]) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width: viewport.width, height: viewport.height },
      hasTouch: viewport.hasTouch,
    });
    try {
      const page = await context.newPage();
      await page.goto('/contact/case-study-house/request-a-proposal');
      await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
      const toggle = page.getByRole('button', { name: 'Toggle mobile navigation menu' });
      if (viewport.drawer) {
        await expect(toggle).toBeVisible();
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await expect(page.getByRole('button', { name: 'Close menu' })).toBeVisible();
      } else {
        await expect(toggle).toBeHidden();
        await expect(page.locator('#main-header nav')).toBeVisible();
      }
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    } finally {
      await context.close();
    }
  }
});

test('portrait tablet category cards keep the mobile landscape shape', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/works/Shelter?source=mock');
  const cards = page.locator('div.group[class*="tablet-portrait:w-full"]');
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().locator('..')).toHaveCSS('flex-direction', 'column');
  const bounds = await cards.first().boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.width).toBeGreaterThan(700);
  expect(bounds!.width / bounds!.height).toBeCloseTo(1.5, 1);
});

test('people switch from vertical portrait-tablet scrolling to a landscape row', async ({ page }) => {
  await page.setViewportSize({ width: 820, height: 1180 });
  await page.goto('/studio/our-people?source=mock');
  const cards = page.locator('a.group.shrink-0[href^="/studio/our-people/"]');
  await expect(cards.first()).toBeVisible();
  await expect(cards.first().locator('..')).toHaveCSS('flex-direction', 'column');
  expect((await cards.first().boundingBox())!.width).toBeGreaterThan(700);
  expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeGreaterThan(1180);
  await page.setViewportSize({ width: 1180, height: 820 });
  await expect(cards.first().locator('..')).toHaveCSS('flex-direction', 'row');
});

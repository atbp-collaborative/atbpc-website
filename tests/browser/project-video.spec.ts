import { expect, test } from '@playwright/test';

for (const viewport of [
  { width: 390, height: 844 },
  { width: 820, height: 1180 },
  { width: 1180, height: 820 },
]) {
  test(`project video covers the page at ${viewport.width}x${viewport.height}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route('https://www.youtube.com/embed/**', route => route.fulfill({
      contentType: 'text/html',
      body: '<body style="margin:0;background:black">Video player</body>',
    }));
    await page.goto('/works/tiny-living-4?source=mock');
    const lastSlide = page.getByRole('button', { name: /^Go to slide / }).last();
    // Server-rendered buttons can appear before their React handlers attach.
    await page.waitForFunction(() => {
      const button = document.querySelector('button[aria-label^="Go to slide"]');
      return button && Object.keys(button).some(key => key.startsWith('__reactProps'));
    });
    await lastSlide.click();
    const dialog = page.getByRole('dialog', { name: 'Project video', exact: true });
    await expect(dialog).toBeVisible();
    const frame = dialog.locator('iframe');
    const bounds = await frame.boundingBox();
    expect(bounds!.width).toBeCloseTo(viewport.width * 0.9, 0);
    expect(bounds!.x).toBeCloseTo(viewport.width * 0.05, 0);
    expect(await dialog.evaluate(root => {
      if (root.parentElement !== document.body) return false;
      for (let x = 5; x < innerWidth; x += 37) {
        for (let y = 5; y < innerHeight; y += 41) {
          const hit = document.elementFromPoint(x, y);
          // Next's development toolbar lives above application UI.
          if (hit?.tagName !== 'NEXTJS-PORTAL' && !root.contains(hit)) return false;
        }
      }
      return true;
    })).toBe(true);
    await page.mouse.click(10, viewport.height / 2);
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('iframe[title="Project Video"]')).toHaveCount(0);
    await expect(page.locator('#app-root')).not.toHaveAttribute('inert');
    await lastSlide.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}

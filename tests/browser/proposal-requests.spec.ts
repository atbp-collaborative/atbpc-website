import { mockIntake } from './helpers/intake';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('proposal columns follow breakpoints and modal exports data and uploaded files', async ({ page }) => {
  test.setTimeout(120_000);
  const records: Record<string, any>[] = [{
      id: 'proposal-export', kind: 'proposal', title: 'Example business', secondary: '1M-3M', folderName: 'Proposal-export', submittedAt: '2026-12-20T01:00:00Z',
      details: { principalDecisionMakers: [{ lastName: 'Cruz', firstName: 'Ana' }], businessEntity: 'Business', constructionBudget: '1M-3M', category: 'Shelter', projectType: 'Renovation', projectAddress: { cityName: 'Quezon City', provinceName: 'Metro Manila' }, documentDelivery: { mode: 'upload' } },
      files: [{ field: 'tctDocument', name: 'title.pdf', size: 9, type: 'application/pdf' }],
    }];
  await mockIntake(page, () => records);
  await page.goto('/admin/proposal-requests');
  for (const [width, count] of [[390, 2], [640, 3], [768, 4], [1024, 5], [1280, 8], [1536, 8]]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.locator('thead th:visible')).toHaveCount(count);
    await expect(page.getByRole('columnheader', { name: 'Requester', exact: true })).toBeVisible();
    await expect(page.locator('tbody td:visible')).toHaveCount(count);
    await expect(page.getByRole('cell', { name: 'Cruz, Ana', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  await expect(page.getByRole('columnheader', { name: 'Project Site', exact: true })).toBeVisible();
  const rowZip = page.getByRole('button', { name: 'Download ZIP for Example business', exact: true });
  await expect(rowZip).toBeEnabled();
  const rowDownload = page.waitForEvent('download');
  await rowZip.click();
  expect((await rowDownload).suggestedFilename()).toBe('261220_Proposal_Cruz.zip');
  await expect(page.getByRole('columnheader', { name: 'Action', exact: true })).toHaveCSS('text-align', 'center');
  await page.getByRole('button', { name: 'View Example business', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await page.mouse.click(5, 5);
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'View Example business', exact: true }).click();
  const dataButton = dialog.getByRole('button', { name: 'Download Data', exact: true });
  await dataButton.click();
  const menu = dialog.getByRole('menu', { name: 'Download data format' });
  await expect(menu).toHaveCSS('position', 'absolute');
  await expect(menu.getByRole('menuitem', { name: 'Download as JSON' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(menu.getByRole('menuitem', { name: 'Download as CSV' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0);
  await expect(dataButton).toBeFocused();
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: 'View Example business', exact: true }).click();
  await dataButton.click();
  await dialog.getByRole('heading', { name: 'Example business' }).click();
  await expect(menu).toHaveCount(0);
  for (const format of ['JSON', 'CSV']) {
    await dataButton.click();
    const pending = page.waitForEvent('download');
    await menu.getByRole('menuitem', { name: `Download as ${format}`, exact: true }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe(`Proposal-export.${format.toLowerCase()}`);
    const content = await readFile((await download.path())!, 'utf8');
    expect(content).toContain('Cruz');
    if (format === 'JSON') expect(JSON.parse(content).details.projectType).toBe('Renovation');
    await expect(menu).toHaveCount(0);
  }
  const pending = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Download ZIP', exact: true }).click();
  const download = await pending;
  expect(download.suggestedFilename()).toBe('261220_Proposal_Cruz.zip');
  const zip = await readFile((await download.path())!);
  expect(zip.readUInt32LE(0)).toBe(0x04034b50);
  expect(zip.includes(Buffer.from('123456789'))).toBe(true);
  expect(zip.includes(Buffer.from('261220 Proposal Cruz/TCT-OCT-CCT/title.pdf'))).toBe(true);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  records[0].id = 'old-upload';
  await page.evaluate(() => window.dispatchEvent(new Event('intake-records-changed')));
  await page.getByRole('button', { name: 'View Example business', exact: true }).click();
  await dialog.getByRole('button', { name: 'Download ZIP', exact: true }).click();
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Uploaded documents are unavailable' })).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  records[0].files = [];
  records[0].details.documentDelivery = { mode: 'link', sharedFolderUrl: 'https://drive.google.com/drive/folders/example' };
  await page.evaluate(() => window.dispatchEvent(new Event('intake-records-changed')));
  await page.getByRole('button', { name: 'View Example business', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Download ZIP', exact: true })).toHaveCount(0);
  await expect(rowZip).toBeDisabled();
});

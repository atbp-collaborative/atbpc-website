import { mockIntake } from './helpers/intake';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const [kind, route] of [['application', 'applications'], ['partnership', 'partner-applications']] as const) {
  test(`${route}: responsive columns, uploaded files and Escape dismissal`, async ({ page }) => {
    test.setTimeout(120_000);
    const records: Record<string, any>[] = [{
        id: 'application-export', kind, title: 'Original title', secondary: '', folderName: 'Application-export', submittedAt: '2026-12-20T01:00:00Z',
        details: { lastName: 'Cruz', firstName: 'Ana', formType: kind === 'application' ? 'studioRegulars' : undefined,
          variant: kind === 'partnership' ? 'builder' : undefined, companyName: 'Registered Example Studio', department: 'managers', structure: '[Architect]',
          applicantAddress: { cityName: 'Quezon City', regionName: 'NCR', provinceName: 'Metro Manila', addressLine: 'Hidden street' }, documentDelivery: { mode: 'upload' } },
        files: [{ field: 'resume', name: 'resume.pdf', size: 9, type: 'application/pdf' }],
      }];
    await mockIntake(page, () => records);
    await page.goto(`/admin/${route}`);
    for (const [width, columns] of [
      [390, ['Name', 'Action']],
      [640, ['Name', 'Date / Time Submitted', 'Action']],
      [768, ['Name', 'Date / Time Submitted', 'Application Program', 'Role', 'Action']],
      [1024, ['Name', 'Date / Time Submitted', 'Application Program', 'Department', 'Role', 'Action']],
      [1280, ['Name', 'Date / Time Submitted', 'Application Program', 'Department', 'Role', 'Address', 'Action']],
      [1536, ['Name', 'Date / Time Submitted', 'Application Program', 'Department', 'Role', 'Address', 'Action']],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      const expectedColumns: string[] = columns.filter(column => kind !== 'partnership' || column !== 'Department')
        .map(column => kind === 'partnership' && column === 'Role' ? 'Trade / Product Category' : column);
      if (kind === 'partnership' && width >= 1280) expectedColumns.unshift('Company');
      await expect(page.locator('thead th:visible')).toHaveText(expectedColumns);
      await expect(page.locator('tbody td:visible')).toHaveCount(expectedColumns.length);
      await expect(page.getByRole('cell', { name: 'Cruz, Ana', exact: true })).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await expect(page.getByRole('cell', { name: 'Quezon City, Metro Manila', exact: true })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Action', exact: true })).toHaveCSS('text-align', 'center');
    const rowZip = page.getByRole('button', { name: 'Download ZIP for Original title', exact: true });
    await expect(rowZip).toBeEnabled();
    const rowDownload = page.waitForEvent('download');
    await rowZip.click();
    expect((await rowDownload).suggestedFilename()).toBe(`261220_${kind === 'application' ? 'StudioRegular' : 'Builder'}_Cruz.zip`);
    if (kind === 'partnership') await expect(page.getByRole('cell', { name: 'Registered Example Studio', exact: true })).toBeVisible();
    else await expect(page.getByRole('cell', { name: 'Managers', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    const dialog = page.getByRole('dialog');
    if (kind === 'application') {
      await expect(dialog.getByText('Studio Regulars', { exact: true })).toBeVisible();
      await expect(dialog.getByText('Managers', { exact: true })).toBeVisible();
      await expect(dialog.getByText('Architect', { exact: true })).toBeVisible();
    } else await expect(dialog.getByText('Builder', { exact: true })).toBeVisible();
    const pendingData = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download CSV', exact: true }).click();
    const data = await pendingData;
    expect(data.suggestedFilename()).toBe(`261220_${kind === 'application' ? 'StudioRegular' : 'Builder'}_Cruz.csv`);
    const csvContent = await readFile((await data.path())!, 'utf8');
    expect(csvContent).toContain(kind === 'partnership' ? 'Registered Example Studio' : 'Cruz');
    await expect(dialog.getByRole('menu')).toHaveCount(0);
    await expect(dialog.getByRole('button', { name: /JSON/ })).toHaveCount(0);
    await page.mouse.click(5, 5);
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    const pending = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download ZIP', exact: true }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe(`261220_${kind === 'application' ? 'StudioRegular' : 'Builder'}_Cruz.zip`);
    const zip = await readFile((await download.path())!);
    expect(zip.includes(Buffer.from('123456789'))).toBe(true);
    expect(zip.includes(Buffer.from(download.suggestedFilename().replace(/\.zip$/, '.csv')))).toBe(true);
    expect(zip.includes(Buffer.from(csvContent))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    records[0].id = 'legacy-upload';
    await page.evaluate(() => window.dispatchEvent(new Event('intake-records-changed')));
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    await dialog.getByRole('button', { name: 'Download ZIP', exact: true }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Uploaded documents are unavailable' })).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    records[0].files = [];
    records[0].details.documentDelivery = { mode: 'link', sharedFolderUrl: 'https://example.com/files' };
    await page.evaluate(() => window.dispatchEvent(new Event('intake-records-changed')));
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Download ZIP', exact: true })).toHaveCount(0);
    await expect(rowZip).toBeDisabled();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
  });
}

test('grow-with-us job descriptions use a noneditable bordered div', async ({ page }) => {
  for (const program of ['regular-programs', 'apprenticeship-programs']) {
    await page.goto(`/contact/grow-with-us/${program}`);
    const description = page.locator('form div.whitespace-pre-wrap');
    await expect(description).toBeVisible();
    await expect(page.locator('textarea[name="jobDescription"]')).toHaveCount(0);
    expect(await description.evaluate(element => (element as HTMLElement).isContentEditable)).toBe(false);
    await expect(description).toHaveCSS('border-top-width', '1px');
  }
});

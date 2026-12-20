import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

for (const [kind, route] of [['application', 'applications'], ['partnership', 'partner-applications']] as const) {
  test(`${route}: responsive columns, uploaded files and Escape dismissal`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(`/admin/${route}`);
    await page.evaluate(async (kind) => {
      localStorage.setItem('atbpc-intake-submissions-v1', JSON.stringify([{
        id: 'application-export', kind, title: 'Original title', secondary: '', folderName: 'Application-export', submittedAt: '2026-12-20T01:00:00Z',
        details: { lastName: 'Cruz', firstName: 'Ana', formType: kind === 'application' ? 'studioRegulars' : undefined,
          variant: kind === 'partnership' ? 'builder' : undefined, companyName: 'Registered Example Studio', department: 'managers', structure: '[Architect]',
          applicantAddress: { cityName: 'Quezon City', regionName: 'NCR', provinceName: 'Metro Manila', addressLine: 'Hidden street' }, documentDelivery: { mode: 'upload' } },
        files: [{ field: 'resume', name: 'resume.pdf', size: 9, type: 'application/pdf' }],
      }]));
      await new Promise<void>((resolve, reject) => {
        const request = indexedDB.open('atbpc-intake-files-v1', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('files');
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result;
          const transaction = db.transaction('files', 'readwrite');
          transaction.objectStore('files').put([{ field: 'resume', name: 'resume.pdf', blob: new Blob(['123456789']) }], 'application-export');
          transaction.oncomplete = () => { db.close(); resolve(); };
          transaction.onerror = () => reject(transaction.error);
        };
      });
    }, kind);
    await page.reload();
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
    await expect(page.getByRole('button', { name: 'Download Original title', exact: true })).toHaveCount(0);
    if (kind === 'partnership') await expect(page.getByRole('cell', { name: 'Registered Example Studio', exact: true })).toBeVisible();
    else await expect(page.getByRole('cell', { name: 'Managers', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    const dialog = page.getByRole('dialog');
    if (kind === 'application') {
      await expect(dialog.getByText('Studio Regulars', { exact: true })).toBeVisible();
      await expect(dialog.getByText('Managers', { exact: true })).toBeVisible();
      await expect(dialog.getByText('Architect', { exact: true })).toBeVisible();
    } else await expect(dialog.getByText('Builder', { exact: true })).toBeVisible();
    for (const format of ['JSON', 'CSV']) {
      await dialog.getByRole('button', { name: 'Download Data', exact: true }).click();
      const pendingData = page.waitForEvent('download');
      await dialog.getByRole('menuitem', { name: `Download as ${format}`, exact: true }).click();
      const data = await pendingData;
      expect(data.suggestedFilename()).toBe(`Application-export.${format.toLowerCase()}`);
      expect(await readFile((await data.path())!, 'utf8')).toContain('Cruz');
    }
    await dialog.getByRole('button', { name: 'Download Data', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(dialog.getByRole('menu')).toHaveCount(0);
    await expect(dialog).toBeVisible();
    await page.mouse.click(5, 5);
    await expect(dialog).toHaveCount(0);
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    const pending = page.waitForEvent('download');
    await dialog.getByRole('button', { name: 'Download Files', exact: true }).click();
    const download = await pending;
    expect(download.suggestedFilename()).toBe('Application-export.zip');
    expect((await readFile((await download.path())!)).includes(Buffer.from('123456789'))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await page.evaluate(() => {
      const records = JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1')!);
      records[0].id = 'legacy-upload';
      localStorage.setItem('atbpc-intake-submissions-v1', JSON.stringify(records));
      dispatchEvent(new Event('intake-records-changed'));
    });
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    await dialog.getByRole('button', { name: 'Download Files', exact: true }).click();
    await expect(page.locator('[data-sonner-toast]').filter({ hasText: 'Older submissions' })).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await page.evaluate(() => {
      const records = JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1')!);
      records[0].files = [];
      records[0].details.documentDelivery = { mode: 'link', sharedFolderUrl: 'https://example.com/files' };
      localStorage.setItem('atbpc-intake-submissions-v1', JSON.stringify(records));
      dispatchEvent(new Event('intake-records-changed'));
    });
    await page.getByRole('button', { name: 'View Original title', exact: true }).click();
    await expect(dialog.getByRole('button', { name: 'Download Files', exact: true })).toHaveCount(0);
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

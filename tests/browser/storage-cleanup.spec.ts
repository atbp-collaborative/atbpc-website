import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { mockIntake } from './helpers/intake';

test('cleanup downloads, redownloads, and purges files while preserving the row', async ({ page }) => {
  test.setTimeout(120_000);
  const records = [{ id: 'cleanup-application', kind: 'application', title: 'Cruz, Ana', secondary: 'Design',
    submittedAt: '2026-12-20T00:00:00Z', folderName: 'Application', details: { firstName: 'Ana', lastName: 'Cruz' },
    files: [{ field: 'resumeFile', name: 'Resume.pdf', size: 1234, type: 'application/pdf', path: 'cleanup-application/Resume.pdf' }] }];
  await mockIntake(page, () => records);
  await page.goto('/admin/dashboard');
  await page.getByRole('link', { name: 'Manage storage' }).click();
  await expect(page).toHaveURL(/storage-cleanup/);
  const row = page.getByRole('row').filter({ hasText: 'Cruz, Ana' });
  const purge = row.getByRole('button', { name: 'Purge files for Cruz, Ana' });
  await expect(purge).toBeDisabled();
  await expect(row).toContainText('1.2 KB');
  const firstDownload = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download ZIP for Cruz, Ana', exact: true }).click();
  const first = await firstDownload;
  await expect(row).toContainText('Yes');
  const nextDownload = page.waitForEvent('download');
  await row.getByRole('button', { name: 'Download ZIP again for Cruz, Ana', exact: true }).click();
  const second = await nextDownload;
  expect(await readFile((await first.path())!)).toEqual(await readFile((await second.path())!));
  await expect(purge).toBeEnabled();
  await purge.click();
  await page.getByRole('button', { name: 'Purge files', exact: true }).click();
  await expect(row).toContainText('Files have been downloaded and deleted from the system.');
  await expect(row).toContainText('0 B remaining');
  await expect(purge).toBeDisabled();
  await expect(row.getByRole('button', { name: 'Download ZIP again for Cruz, Ana' })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole('row').filter({ hasText: 'Cruz, Ana' })).toContainText('Files have been downloaded and deleted from the system.');
});

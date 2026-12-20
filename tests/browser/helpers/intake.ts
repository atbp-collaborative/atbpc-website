import type { Page } from '@playwright/test';

/** Isolate browser UI tests from live private submissions and storage. */
export async function mockIntake(page: Page, getRecords: () => Record<string, any>[]) {
  await page.route('**/__test-intake-document.pdf', route => route.fulfill({ contentType: 'application/pdf', body: '123456789' }));
  await page.route('**/api/admin/intake/**', route => {
    const path = new URL(route.request().url()).pathname.split('/');
    const kind = path[4];
    const id = path[5];
    if (kind === 'counts') return route.fulfill({ json: { counts: Object.fromEntries(['proposal', 'application', 'partnership'].map(key => [key, getRecords().filter(record => record.kind === key).length])) } });
    if (path[6] === 'files') {
      const record = getRecords().find(item => item.id === id);
      if (id?.includes('old-upload') || id?.includes('legacy-upload')) return route.fulfill({ status: 404, json: { error: 'Uploaded documents are unavailable.' } });
      return route.fulfill({ json: { files: (record?.files || []).map((file: Record<string, unknown>) => ({ ...file, url: new URL('/__test-intake-document.pdf', route.request().url()).href })) } });
    }
    return route.fulfill({ json: { records: getRecords().filter(item => item.kind === kind) } });
  });
}

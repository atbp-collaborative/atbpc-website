import type { Page } from '@playwright/test';

export async function fillProposal(page: Page, data: Record<string, any>) {
  const viewport = page.viewportSize();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator('select[name="businessEntity"]').selectOption(data.businessEntity);
  if (data.businessEntity === 'Business') {
    await page.locator('input[name="businessName"]').fill(data.businessName);
    await page.locator('input[name="landline"]').fill(data.landline);
  }
  await foreignAddress(page);
  const people = [...data.principalDecisionMakers, ...(data.businessEntity === 'Business' ? data.authorizedRepresentatives : [])];
  if (data.principalDecisionMakers.length > 1) await page.getByRole('button', { name: /Add another Decision Maker/i }).click();
  for (let index = 0; index < people.length; index++) {
    for (const field of ['firstName', 'lastName', 'contactNo', 'email']) {
      await page.locator(`input[name="${field}"]`).nth(index).fill(people[index][field]);
    }
  }
  await page.locator('select[name="category"]').selectOption(data.category);
  await page.locator('select[name="typology"]').selectOption(data.typology);
  if (data.projectType) await page.locator('select[name="projectType"]').selectOption(data.projectType);
  if (data.services) await page.locator('select[name="services"]').selectOption(data.services);
  if (data.scope) await page.locator('select[name="scope"]').selectOption(data.scope);
  if (data.propertyAreaType) {
    await page.getByRole('button', { name: 'Next Step' }).click();
    await page.locator('select[name="propertyAreaType"]').selectOption(data.propertyAreaType);
    await page.locator('input[name="propertyAreaSize"]').fill(data.propertyAreaSize);
    await page.getByRole('button', { name: 'Add Project Address', exact: true }).click();
    await foreignAddress(page);
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await page.locator('select[name="constructionBudget"]').selectOption(data.constructionBudget);
    await page.locator('input[name="targetDate"]').fill(data.targetDate);
    await page.locator('select[name="hasProjectManager"]').selectOption(data.hasProjectManager);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
  }
  if (viewport) await page.setViewportSize(viewport);
}

async function foreignAddress(page: Page) {
  await page.locator('select[name="country"]').selectOption('Albania');
  for (const field of ['regionName', 'provinceName', 'cityName', 'barangayName']) await page.locator(`input[name="${field}"]`).fill('Tirana');
  await page.locator('input[name="addressLine"]').fill('123 Example Street');
}

export async function mockProposalSubmission(page: Page) {
  const submitted: { data: Record<string, any>; fileCount: number } = { data: {}, fileCount: 0 };
  await page.route('**/api/intake/proposal', async route => {
    const request = route.request();
    const body = await new Request('http://localhost', { method: 'POST', headers: request.headers(), body: request.postDataBuffer()! }).formData();
    submitted.data = JSON.parse(String(body.get('data')));
    submitted.fileCount = [...body.values()].filter(value => typeof value !== 'string').length;
    await route.fulfill({ status: 201, json: { success: true, id: 'server-submission' } });
  });
  return submitted;
}

import { expect, test, type Page, type Locator } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fillProposal } from '../browser/helpers/proposal';

const run = process.env.LIVE_INTAKE_RUN || `TEST-${new Date().toISOString().replace(/[^0-9]/g, '').slice(0, 14)}`;
const directory = join(process.cwd(), 'test-results', 'live-intake', run);
type Result = { form: string; path: string; stage: string; status: string; checks: string[];
  values: Record<string, string>; errors: string[]; screenshot?: string; id?: string; httpStatus?: number;
  databaseVerified?: boolean; filesVerified?: number; adminVerified?: boolean; adminPath?: string; retryAfter?: string };
const results: Result[] = [];
const forms = [
  { name: 'Proposal', path: '/contact/case-study-house/request-a-proposal', kind: 'proposal', table: 'project_proposals', bucket: 'proposal-documents', admin: '/admin/proposal-requests' },
  { name: 'Apprenticeship', path: '/contact/grow-with-us/apprenticeship-programs', kind: 'application', table: 'career_applications', bucket: 'career-documents', admin: '/admin/applications' },
  { name: 'Studio Regulars', path: '/contact/grow-with-us/regular-programs', kind: 'application', table: 'career_applications', bucket: 'career-documents', admin: '/admin/applications' },
  ...(['builder', 'consultant', 'supplier'] as const).map(variant => ({ name: variant, path: `/contact/partner-with-us/${variant}`,
    kind: 'partnership', table: 'partner_applications', bucket: 'partner-documents', admin: '/admin/partner-applications' })),
];
const syntheticNames = ['Mara', 'Nico', 'Lia', 'Rafael', 'Elena', 'Mateo'];
const pick = <T,>(items: T[]) => items[Math.floor(Math.random() * items.length)];

async function record(page: Page, row: Result, stage: string) {
  row.stage = stage;
  row.screenshot = join(directory, `${row.form.replace(/\s+/g, '-')}-${stage}.png`);
  await page.screenshot({ path: row.screenshot, fullPage: true });
}
async function selectOne(field: Locator, preferred?: string) {
  await expect(field).toBeEnabled();
  await expect.poll(async () => (await field.locator('option').allTextContents()).length).toBeGreaterThan(1);
  const options = await field.locator('option').evaluateAll(nodes => nodes.map(node => ({ value: (node as HTMLOptionElement).value, label: node.textContent || '', disabled: (node as HTMLOptionElement).disabled })));
  const usable = options.filter(option => option.value && !option.disabled && !option.label.includes('Select '));
  const chosen = usable.find(option => preferred && option.label.toLowerCase().includes(preferred.toLowerCase())) || pick(usable);
  if (!chosen) throw new Error('No usable options in the field.');
  await field.selectOption(chosen.value);
  return chosen.label;
}
async function address(page: Page, row: Result, full = true) {
  await page.locator('select[name="country"]').selectOption('Philippines');
  await selectOne(page.locator('select[name="regionCode"]'), 'National Capital');
  await selectOne(page.locator('select[name="provinceCode"]'), 'Metro Manila');
  row.values.city = await selectOne(page.locator('select[name="cityCode"]'), 'Quezon');
  const barangay = page.locator('select[name="barangayCode"]');
  if (await barangay.count()) await selectOne(barangay);
  const street = page.locator('input[name="addressLine"]');
  if (full && await street.count()) await street.fill(`TEST ${Math.floor(10 + Math.random() * 90)} Mabini Street`);
}
async function documents(page: Page, row: Result, save: string) {
  const dialog = page.getByRole('dialog').filter({ has: page.locator('input[type="file"]') });
  const uploads = dialog.locator('input[type="file"]');
  await expect(uploads.first()).toBeAttached();
  const pdf = await PDFDocument.create(); const sheet = pdf.addPage();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  sheet.drawText(`SYNTHETIC TEST DOCUMENT: ${run}`, { x: 35, y: 740, size: 13, font });
  sheet.drawText(`${row.form} - test data only, no genuine personal documents`, { x: 35, y: 710, size: 11, font });
  const bytes = Buffer.from(await pdf.save());
  await uploads.first().setInputFiles({ name: 'invalid-test.pdf', mimeType: 'application/pdf', buffer: Buffer.from('This is not a PDF.') });
  await expect(dialog.getByText(/valid PDF/i)).toBeVisible();
  row.checks.push('Invalid PDF rejected before submission.');
  await record(page, row, 'invalid-pdf-rejected');
  for (let index = 0; index < await uploads.count(); index++) {
    await uploads.nth(index).setInputFiles({ name: `${run}-${index + 1}.pdf`, mimeType: 'application/pdf', buffer: bytes });
  }
  await expect(dialog.getByRole('button', { name: save, exact: true })).toBeEnabled();
  await dialog.getByRole('button', { name: save, exact: true }).click();
  await expect(dialog).not.toBeVisible();
  row.checks.push('Generated valid PDF documents accepted.');
}
async function consent(page: Page, name: RegExp) {
  await page.getByRole('button', { name }).filter({ visible: true }).last().click();
  const checkbox = page.getByRole('checkbox').last();
  await checkbox.check();
  await page.getByRole('button', { name: 'Confirm', exact: true }).click();
}
async function personFields(page: Page, row: Result) {
  row.values.firstName = `TEST ${pick(syntheticNames)}`;
  row.values.lastName = `Santos ${run}`;
  for (const [field, value] of Object.entries({ firstName: row.values.firstName, middleName: 'Reyes', lastName: row.values.lastName, pseudonym: 'Test applicant' })) {
    const input = page.locator(`input[name="${field}"]`); if (await input.count()) await input.fill(value);
  }
  for (const field of ['pronoun', 'titles']) {
    const select = page.locator(`select[name="${field}"]`); if (await select.count()) await selectOne(select);
  }
}
async function career(page: Page, row: Result) {
  await selectOne(page.locator('select[name="department"]'), 'Designer');
  row.values.role = await selectOne(page.locator('select[name="structure"]'), row.form === 'Apprenticeship' ? 'APP-ALE' : 'Architect');
  await personFields(page, row);
  await address(page, row);
  await page.locator('input[name="email"]').fill(`${run.toLowerCase()}-${row.form.replace(/\s/g, '').toLowerCase()}@example.com`);
  await page.locator('input[name="contactNumber"]').fill('09170000001');
  for (const field of ['portfolioLink', 'coverVideoLink']) {
    const input = page.locator(`[name="${field}"]`); if (await input.count()) await input.fill(`https://example.com/${run}/${field}`);
  }
  for (const field of ['facebook', 'instagram']) {
    const input = page.locator(`input[name="${field}"]`); if (await input.count()) await input.fill(`https://${field}.com/synthetic.atbpc.test`);
  }
  await page.getByRole('button', { name: 'Add Contact', exact: true }).click();
  for (const [field, value] of Object.entries({ 'emergency-name': 'TEST Ana Santos', 'emergency-relationship': 'Sibling', 'emergency-number': '09170000002', 'emergency-landline': '0280000000', 'emergency-email': `${run.toLowerCase()}-emergency@example.com` })) {
    await page.locator(`input[name="${field}"]`).fill(value);
  }
  await page.getByRole('button', { name: 'Save Emergency Contact', exact: true }).click();
  await page.getByRole('button', { name: /Add Documents/ }).click();
  await documents(page, row, 'Confirm');
  await consent(page, /Privacy Statement/);
}
async function partner(page: Page, row: Result) {
  row.values.companyName = `TEST ${pick(['Cedarline', 'Amihan', 'Luntian'])} ${row.form === 'supplier' ? 'Materials' : 'Collaborative'} ${run}`;
  await page.locator('input[name="companyName"]').fill(row.values.companyName);
  const field = row.form === 'supplier' ? 'category' : 'specialty';
  row.values[field] = await selectOne(page.locator(`select[name="${field}"]`));
  await page.locator('textarea[name="message"]').fill(`Synthetic ${run} test: We provide ${row.values[field]} services for residential projects and would like to collaborate with the studio. This is a test application only.`);
  await personFields(page, row);
  await page.getByRole('button', { name: 'Add Address/es', exact: true }).click();
  await selectOne(page.locator('select[name="type-0"]'), 'Office');
  await address(page, row);
  await page.locator('input[name="landline-0"]').fill('0280000000');
  await page.locator('input[name="mapLink-0"]').fill('https://maps.google.com/?q=Quezon+City');
  await page.getByRole('button', { name: 'Save Address', exact: true }).click();
  await page.getByRole('button', { name: 'Add Email/s', exact: true }).click();
  await page.locator('input[name="email-0"]').fill('invalid-address');
  await page.locator('input[name="description-0"]').fill('Partnership inquiries');
  await expect(page.getByRole('button', { name: 'Save Email', exact: true })).toBeDisabled();
  row.checks.push('Malformed email blocks saving contact details.');
  await record(page, row, 'invalid-email-rejected');
  await page.locator('input[name="email-0"]').fill(`${run.toLowerCase()}-${row.form}@example.com`);
  await page.getByRole('button', { name: 'Save Email', exact: true }).click();
  await page.getByRole('button', { name: 'Add Contact Number/s', exact: true }).click();
  await page.locator('input[name="contact-0"]').fill('123');
  await page.locator('input[name="description-0"]').fill('Business contact');
  await expect(page.getByRole('button', { name: 'Save Contact', exact: true })).toBeDisabled();
  row.checks.push('Short phone number blocks saving contact details.');
  await page.locator('input[name="contact-0"]').fill('09170000003');
  await page.getByRole('button', { name: 'Save Contact', exact: true }).click();
  if (row.form === 'builder') await page.locator('input[name="licenseLink"]').fill(`TEST-PCAB-${run}`);
  const documentButton = row.form === 'supplier' ? page.getByRole('button', { name: 'Add Catalog', exact: true })
    : page.getByRole('button', { name: /Add Documents|Add Registrations|Add Licenses/ }).first();
  await documentButton.click();
  await documents(page, row, row.form === 'supplier' ? 'Save Registrations' : 'Save Documents');
  await page.getByRole('button', { name: 'Add Links', exact: true }).click();
  for (const [field, value] of Object.entries({ facebook: 'https://facebook.com/synthetic.atbpc.test', instagram: 'https://instagram.com/synthetic.atbpc.test', websiteLink: `https://example.com/${run}` })) {
    await page.locator(`input[name="${field}"]`).fill(value);
  }
  await page.getByRole('button', { name: 'Save Links', exact: true }).click();
  await consent(page, /General Conditions/);
}
async function proposal(page: Page, row: Result) {
  row.values.companyName = `TEST Cedarline House ${run}`;
  const person = { firstName: 'TEST Mara', lastName: `Santos ${run}`, contactNo: '09170000001', email: `${run.toLowerCase()}-proposal@example.com` };
  await fillProposal(page, { businessEntity: 'Business', businessName: row.values.companyName, landline: '0280000000',
    principalDecisionMakers: [person], authorizedRepresentatives: [person], category: 'Shelter', typology: 'Tiny Living',
    projectType: 'New Structure', services: 'Comprehensive Services', scope: 'Comprehensive Design Services',
    propertyAreaType: 'tla', propertyAreaSize: String(80 + Math.floor(Math.random() * 200)), constructionBudget: '1M-3M',
    targetDate: '2027-06-01', hasProjectManager: 'No' });
  await page.getByRole('button', { name: 'Next Step', exact: true }).click();
  await page.getByRole('button', { name: 'Add Documents', exact: true }).click();
  await documents(page, row, 'Save Documents');
}
async function supabase(path: string, init?: RequestInit) {
  const response = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}${path}`, { ...init,
    headers: { apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!, Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`, ...init?.headers } });
  if (!response.ok) throw new Error(`Supabase verification returned HTTP ${response.status}`);
  return response;
}

test.beforeAll(async () => { await mkdir(directory, { recursive: true }); });
test.beforeEach(async ({ page }) => {
  // A hard guard for the user's explicit no-email instruction, never a success mock.
  for (const endpoint of ['**/api/calendar/bookings', '**/api/discovery/send', '**/api/send']) {
    await page.route(endpoint, route => route.abort('blockedbyclient'));
  }
});
test.afterAll(async () => {
  await writeFile(join(directory, 'report.json'), JSON.stringify({ run, generatedAt: new Date().toISOString(), results }, null, 2));
  const rows = results.map(row => `| ${row.form} | ${row.status} | ${row.stage} | ${row.httpStatus || ''} | ${row.id || ''} | ${row.errors.join('; ').replace(/\|/g, '/').replace(/\n/g, ' ')} |`);
  await writeFile(join(directory, 'report.md'), `# Live public form test: ${run}\n\nDiscovery submission is disabled to prevent email. Records are retained for review.\n\n| Form | Result | Stage | HTTP | Record ID | Errors / blockers |\n|---|---|---|---|---|---|\n${rows.join('\n')}\n`);
});

for (const form of forms) test(`${form.name}: real public form and Supabase persistence`, async ({ page }) => {
  const row: Result = { form: form.name, path: form.path, status: 'RUNNING', stage: 'load', checks: [], values: {}, errors: [], adminPath: form.admin };
  results.push(row);
  page.on('pageerror', error => row.errors.push(`Browser exception: ${error.message}`));
  try {
    await page.goto(form.path);
    const button = form.kind === 'proposal' ? page.getByRole('button', { name: 'Next Step', exact: true })
      : page.getByRole('button', { name: 'Submit Application', exact: true }).filter({ visible: true }).last();
    await expect(button).toBeDisabled(); row.checks.push('Empty required fields block submission.');
    row.stage = 'fill fields';
    if (form.kind === 'proposal') await proposal(page, row);
    else if (form.kind === 'application') await career(page, row);
    else await partner(page, row);
    const submit = form.kind === 'proposal' ? page.getByRole('button', { name: 'Submit Proposal', exact: true })
      : page.getByRole('button', { name: 'Submit Application', exact: true }).filter({ visible: true }).last();
    await expect(submit).toBeEnabled();
    await record(page, row, 'ready-to-submit');
    if (process.env.LIVE_INTAKE_WRITE !== '1') { row.status = 'VALIDATION READY'; return; }
    row.stage = 'live submission';
    const responsePromise = page.waitForResponse(response => response.url().endsWith(`/api/intake/${form.kind}`) && response.request().method() === 'POST', { timeout: 30_000 });
    await submit.click();
    const response = await responsePromise;
    row.httpStatus = response.status(); const body = await response.json();
    if (!response.ok()) {
      row.status = 'SUBMISSION FAILED'; row.errors.push(JSON.stringify(body));
      row.retryAfter = response.headers()['retry-after'];
      await record(page, row, 'server-rejected');
      throw new Error(`Submission HTTP ${response.status()}: ${body.error || JSON.stringify(body)}`);
    }
    row.id = body.id; expect(row.id).toBeTruthy();
    await record(page, row, 'submitted');
    row.stage = 'database verification';
    const database = await (await supabase(`/rest/v1/${form.table}?id=eq.${row.id}&select=id,intake_details,intake_files`)).json();
    expect(database).toHaveLength(1);
    expect(JSON.stringify(database[0].intake_details)).toContain(run);
    row.databaseVerified = true;
    row.filesVerified = 0;
    for (const file of database[0].intake_files) {
      const bytes = Buffer.from(await (await supabase(`/storage/v1/object/authenticated/${form.bucket}/${file.path}`)).arrayBuffer());
      expect(bytes.subarray(0, 4).toString()).toBe('%PDF'); expect(bytes.length).toBe(file.size); row.filesVerified++;
    }
    row.status = 'SAVED IN SUPABASE';
    row.stage = 'admin verification';
    const admin = await page.request.get(`/api/admin/intake/${form.kind}`);
    if (admin.status() === 401 || admin.status() === 403) {
      row.errors.push('Admin UI verification requires a real signed-in admin session with MFA.');
      row.stage = 'admin authentication required'; return;
    }
    expect(admin.ok()).toBeTruthy();
    expect((await admin.json()).records.some((item: { id: string }) => item.id === row.id)).toBe(true);
    await page.goto(form.admin);
    await expect(page.getByRole('button', { name: new RegExp(`View .*${run}`) })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: new RegExp(`View .*${run}`) })).toBeVisible();
    row.adminVerified = true; row.status = 'PASS'; await record(page, row, 'admin-verified');
  } catch (error) {
    if (row.status === 'RUNNING') row.status = 'FAILED';
    row.errors.push(error instanceof Error ? error.message : String(error));
    await record(page, row, row.stage.replace(/[^a-z0-9]/gi, '-')).catch(() => {});
    throw error;
  }
});

test('Discovery Session: validation only, no submission and no email', async ({ page }) => {
  const row: Result = { form: 'Discovery Session', path: '/contact/case-study-house/discovery-session', status: 'RUNNING', stage: 'validation', checks: [], values: {}, errors: [] };
  results.push(row);
  let posts = 0; page.on('request', request => { if (request.method() === 'POST' && /\/api\/(calendar\/bookings|discovery\/send|send)$/.test(request.url())) posts++; });
  try {
    await page.goto(row.path);
    await expect(page.getByRole('button', { name: 'Schedule Your Session', exact: true })).toBeDisabled();
    await page.locator('select[name="meetingType"]').selectOption('online');
    await page.getByRole('button', { name: 'Add Client Details', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeDisabled();
    await page.locator('input[name="firstName"]').fill(`TEST ${pick(syntheticNames)}`);
    await page.locator('input[name="lastName"]').fill(`Santos ${run}`);
    await page.locator('input[name="contactNumber"]').fill('09170000001');
    await page.locator('input[name="email"]').fill('invalid-email');
    await address(page, row, false);
    await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeDisabled(); row.checks.push('Malformed email blocks client details.');
    await page.locator('input[name="email"]').fill(`${run.toLowerCase()}-discovery@example.com`);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await page.getByRole('button', { name: 'Add Project Details', exact: true }).click();
    await page.locator('select[name="projectCategory"]').selectOption('Shelter');
    await page.locator('select[name="projectTypology"]').selectOption('Tiny Living');
    await page.locator('select[name="projectType"]').selectOption('New Structure');
    await address(page, row, false);
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    expect(posts).toBe(0);
    row.status = 'VALIDATION PASS; SUBMISSION OMITTED'; row.checks.push('No booking request or email triggered.');
    await record(page, row, 'validation-only');
  } catch (error) { row.status = 'FAILED'; row.errors.push(String(error)); await record(page, row, 'failed'); throw error; }
});

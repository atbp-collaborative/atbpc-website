import { fillAdminIntake, confirmAdminSession, selectAdminDate } from './helpers/admin-session';
import { expect, test } from '@playwright/test';
import { addDemoDays, formatDemoDate, isPublicDateAllowed, todayInManila } from '../../src/lib/calendar/calendar-demo';

test('public calendar reserves custom admin sessions and their neighboring slots', async ({ page }) => {
  let date = addDemoDays(todayInManila(), 8);
  while (!isPublicDateAllowed(date, 'online')) date = addDemoDays(date, 1);
  await page.route('**/api/calendar/availability', route => route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({ requests: [{
      meeting_type: 'online', booking_mode: 'timed', booking_date: date,
      end_date: null, start_time: '10:45:00', duration_minutes: 30,
    }], blocks: [] }),
  }));
  await page.goto('/contact/case-study-house/discovery-session');
  await page.locator('select[name="meetingType"]').selectOption('online');
  if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
  await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
  await expect(page.getByRole('button', { name: '10:00 AM, unavailable', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '2:00 PM, unavailable', exact: true })).toBeDisabled();
  await expect(page.getByRole('button', { name: '7:00 PM, available', exact: true })).toBeEnabled();
});

test('admin creation page uses public detail-modal buttons and an admin calendar', async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  if (testInfo.project.name === 'chromium') await page.setViewportSize({ width: 1920, height: 900 });
  await page.goto('/admin/calendar');
  await page.getByRole('link', { name: 'Create a session', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/calendar\/create/, { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Add Client Details', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add Project Details', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add Venue Details', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'set your preferred schedule', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Choose session date' })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Session form steps' })).toHaveCount(0);
  await fillAdminIntake(page);
  await expect(page.getByRole('button', { name: 'Edit Client Details', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit Project Details', exact: true })).toBeVisible();
  const header = page.locator('header');
  await expect(header.getByRole('button', { name: 'Create session', exact: true })).toBeInViewport();
  await expect(page.getByRole('heading', { name: 'create a discovery session', exact: true })).toHaveCount(0);
  await expect(page.getByText('for project intake, site feasibility & spatial planning consultations', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/Local preview.*changes reset/)).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Back to calendar', exact: true })).toHaveCount(0);
  await expect(page.locator('input[type="date"]')).toHaveCount(0);
  const form = page.getByRole('region', { name: 'Session creation form', exact: true });
  if (testInfo.project.name === 'chromium') expect((await form.boundingBox())!.width).toBeGreaterThan(1500);
  await form.hover();
  await page.mouse.wheel(0, 350);
  await expect.poll(() => form.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  for (const name of ['Session intake details', 'Session scheduling']) {
    expect(await page.getByRole('region', { name, exact: true }).evaluate(element => element.scrollTop)).toBe(0);
  }
  await expect(header.getByRole('button', { name: 'Create session', exact: true })).toBeInViewport();
  await form.evaluate(element => { element.scrollTop = 0; });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: `test-results/admin-create-page-${testInfo.project.name}.png`, fullPage: true });
  await page.getByRole('button', { name: 'Edit Client Details', exact: true }).click();
  await expect(page.locator('input[name="firstName"]')).toHaveValue('Preview');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Client Details', exact: true })).not.toBeVisible();
});

test('admin meet-ups preserve venue and address intake for all-day and multi-day sessions', async ({ page }) => {
  test.setTimeout(90_000);
  const bookingDate = addDemoDays(todayInManila(), 8);
  const rangeStart = addDemoDays(todayInManila(), 16);
  const rangeEnd = addDemoDays(rangeStart, 2);
  await page.goto('/admin/calendar');
  await page.getByRole('link', { name: 'Create a session', exact: true }).click();
  await fillAdminIntake(page, true);
  await selectAdminDate(page, bookingDate);
  await page.getByRole('button', { name: 'All Day', exact: true }).click();
  await confirmAdminSession(page);
  const details = page.getByRole('dialog', { name: 'Session details', exact: true });
  await expect(details).toContainText('All day');
  await expect(details).toContainText('ATBP office');
  await expect(details.getByText('Full intake details', { exact: true })).toHaveCount(0);
  await expect(details.locator('pre')).toHaveCount(0);
  await details.getByRole('button', { name: 'Cancel session', exact: true }).click();
  await expect(details.getByRole('button', { name: 'Approve', exact: true })).toBeEnabled();
  await details.getByRole('button', { name: 'Approve', exact: true }).click();
  await expect(details).toHaveCount(0);
  await expect(page.getByText('Session approved successfully.', { exact: true })).toBeVisible();
  await expect(page.getByText('Schedule no longer available', { exact: true })).toHaveCount(0);
  await page.getByRole('link', { name: 'Create a session', exact: true }).click();
  await fillAdminIntake(page, true);
  await page.getByRole('button', { name: 'Multiple Days', exact: true }).click();
  await selectAdminDate(page, rangeStart);
  await selectAdminDate(page, rangeEnd);
  await confirmAdminSession(page);
  await expect(details).toContainText('Multiple days');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: `${formatDemoDate(addDemoDays(rangeStart, 1), { month: 'long', day: 'numeric', year: 'numeric' })}, 1 sessions`, exact: true }).click();
  await expect(page.getByRole('region', { name: 'Sessions for selected day' })).toContainText('Preview Client');
});

import { expect, test } from '@playwright/test';
import { addDemoDays, todayInManila } from '../../src/lib/calendar/calendar-demo';
import { fillAdminIntake, confirmAdminSession, selectAdminDate } from './helpers/admin-session';

test('dashboard summaries, flat requests, and pinned sidebar work on short screens', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1366, height: 600 });
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('region', { name: 'Calendar summary' })).toContainText('No upcoming sessions');
  await expect(page.getByRole('region', { name: 'Requests summary' })).toContainText('This browser only');
  const requests = page.getByRole('region', { name: 'Requests summary' });
  await page.evaluate(() => {
    localStorage.setItem('atbpc-intake-submissions-v1', JSON.stringify([{ id: 'test-proposal', kind: 'proposal' }]));
    window.dispatchEvent(new Event('intake-records-changed'));
  });
  await expect(requests.getByRole('link', { name: /Proposal Requests/ })).toContainText('1');
  await page.evaluate(() => {
    localStorage.removeItem('atbpc-intake-submissions-v1');
    window.dispatchEvent(new Event('intake-records-changed'));
  });
  await expect(requests.getByRole('link', { name: /Proposal Requests/ })).toContainText('0');
  await expect(page.getByText('Microsoft 365')).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'public preview', exact: true })).toHaveCount(0);
  const sidebar = page.locator('aside').filter({ has: page.getByRole('navigation', { name: 'Admin navigation' }) }).filter({ visible: true });
  const nav = sidebar.getByRole('navigation', { name: 'Admin navigation' });
  await sidebar.getByRole('button', { name: 'Content Management' }).click();
  await expect(nav.getByRole('button')).toHaveCount(1);
  for (const name of ['Manage People', 'Manage Roles', 'Manage Projects', 'Manage Content', 'Manage General Info']) {
    const item = nav.getByRole('link', { name, exact: true });
    await expect(item).toHaveCount(1);
    await expect(item).toHaveCSS('border-left-width', '0px');
    await expect(item.locator('..')).toHaveCSS('border-left-width', '0px');
  }
  for (const name of ['Proposal Requests', 'Applications', 'Partner Applications']) {
    expect(await nav.getByRole('link', { name, exact: true }).evaluate(element => element.parentElement?.tagName)).toBe('NAV');
  }
  const dashboard = sidebar.getByRole('link', { name: 'Dashboard', exact: true });
  const avatar = sidebar.getByText('Super Admin (Dev)', { exact: true });
  const before = { dashboard: await dashboard.boundingBox(), avatar: await avatar.boundingBox() };
  expect(await nav.evaluate(element => element.scrollHeight > element.clientHeight)).toBe(true);
  await nav.evaluate(element => { element.scrollTop = element.scrollHeight; });
  expect(await dashboard.boundingBox()).toEqual(before.dashboard);
  expect(await avatar.boundingBox()).toEqual(before.avatar);
  expect(before.avatar!.y + before.avatar!.height).toBeLessThan(600);
  await expect(page.locator('button').filter({ hasText: 'Gate Pass:' }).locator('span.text-white')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await page.getByRole('button', { name: /Switch to .* Theme/ }).filter({ visible: true }).click();
  await expect(page.locator('button').filter({ hasText: 'Gate Pass:' }).locator('span.text-white')).toHaveCSS('color', 'rgb(255, 255, 255)');
  await page.screenshot({ path: 'test-results/admin-dashboard-desktop.png', fullPage: true });
});

test('calendar defaults to Schedule and creates sessions on the dedicated page', async ({ page }) => {
  test.setTimeout(120_000);
  const bookingDate = addDemoDays(todayInManila(), 8);
  const privilegedCalls: string[] = [];
  page.on('request', request => { if (request.url().includes('/api/admin/calendar')) privilegedCalls.push(request.url()); });
  await page.goto('/admin/calendar');
  await expect(page.getByRole('heading', { name: 'discovery session scheduler' })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/calendar$/);
  await expect(page.getByRole('tab').first()).toHaveText('schedule');
  await expect(page.getByRole('tab', { name: 'schedule', exact: true })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('tab', { name: 'settings', exact: true })).toHaveCount(0);
  await expect(page.getByRole('region', { name: 'Sessions for selected day' })).toContainText('No sessions on this day');
  const toolbar = page.getByRole('group', { name: 'Calendar toolbar', exact: true });
  const createLink = toolbar.getByRole('link', { name: 'Create a session', exact: true });
  await expect(createLink).toBeVisible();
  await expect(page.locator('header').getByRole('link', { name: 'View public scheduler', exact: true })).toHaveAttribute('href', '/contact/case-study-house/discovery-session');
  await expect(page.getByText(/Local preview.*changes reset/)).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'studio schedule', exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (bookingDate.slice(0, 7) !== todayInManila().slice(0, 7)) await page.getByRole('button', { name: 'Next month', exact: true }).click();
  await page.getByRole('region', { name: 'Session calendar', exact: true }).locator(`button[data-calendar-date="${bookingDate}"]`).click();
  await expect(createLink).toHaveAttribute('href', `/admin/calendar/create?date=${bookingDate}`);
  await page.getByRole('link', { name: 'Create a session', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/calendar\/create\?date=/, { timeout: 30_000 });
  await expect(page.getByRole('heading', { name: 'create a session', exact: true })).toBeVisible();
  await fillAdminIntake(page);
  await selectAdminDate(page, bookingDate);
  await page.getByLabel('Start time', { exact: true }).fill('08:15');
  await page.getByLabel('End time', { exact: true }).fill('09:00');
  await confirmAdminSession(page);
  const details = page.getByRole('dialog', { name: 'Session details', exact: true });
  await expect(details).toContainText('Preview Client');
  await expect(details).toContainText(/8:15 AM.*9:00 AM/);
  await expect(details).toContainText('approved');
  await page.keyboard.press('Escape');
  await expect(details).not.toBeVisible();
  const dayList = page.getByRole('region', { name: 'Sessions for selected day' });
  await expect(dayList).toContainText('Preview Client');
  await dayList.getByRole('button', { name: /Preview Client/ }).click();
  await expect(details).toBeVisible();
  await details.getByRole('button', { name: 'Close dialog' }).click();
  await expect(dayList.getByRole('button', { name: /Preview Client/ })).toBeFocused();
  await page.getByRole('link', { name: 'Create a session', exact: true }).click();
  await fillAdminIntake(page);
  await expect(page.getByRole('button', { name: '8:30 AM, reserved', exact: true })).toBeDisabled();
  await expect(page.getByRole('heading', { name: /Sessions on/ })).toBeVisible();
  await page.getByLabel('Start time', { exact: true }).fill('08:30');
  await page.getByLabel('End time', { exact: true }).fill('09:15');
  await expect(page.getByRole('alert').filter({ hasText: 'conflicts' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Create session', exact: true })).toBeDisabled();
  await page.locator('header').getByRole('link', { name: 'Calendar', exact: true }).click();
  await dayList.getByRole('button', { name: /Preview Client/ }).click();
  await details.getByRole('button', { name: 'Cancel session' }).click();
  await expect(details).toContainText('cancelled');
  await page.keyboard.press('Escape');
  await page.getByRole('tab', { name: 'requests', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'booking requests' })).toBeVisible();
  expect(privilegedCalls).toEqual([]);
  expect((await page.request.get('/api/admin/calendar')).status()).toBe(401);
});

test('mobile drawer pins Dashboard and profile and denies simulated editors calendar access', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 640 });
  await page.goto('/admin/dashboard');
  await page.getByRole('button', { name: 'Open sidebar menu' }).click();
  const sidebar = page.locator('aside').filter({ has: page.getByRole('navigation', { name: 'Admin navigation' }) }).filter({ visible: true });
  await sidebar.getByRole('button', { name: 'Content Management' }).click();
  const nav = sidebar.getByRole('navigation', { name: 'Admin navigation' });
  await nav.evaluate(element => { element.scrollTop = element.scrollHeight; });
  await expect(sidebar.getByRole('link', { name: 'Dashboard', exact: true })).toBeInViewport();
  await expect(sidebar.getByText('Super Admin (Dev)', { exact: true })).toBeInViewport();
  await page.getByRole('button', { name: 'Close sidebar' }).click();
  await page.evaluate(() => sessionStorage.setItem('atbpc_simulated_role_v1', 'editor'));
  await page.goto('/admin/calendar');
  await expect(page.getByText('Calendar access is available to admins.')).toBeVisible();
  await page.goto('/admin/calendar/create');
  await expect(page.getByText('Calendar access is available to admins.')).toBeVisible();
});

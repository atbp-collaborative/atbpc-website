import { expect, type Page } from '@playwright/test';
import { formatDemoDate } from '../../../src/lib/calendar/calendar-demo';

export async function selectAdminDate(page: Page, date: string) {
  const calendar = page.getByRole('region', { name: 'Choose session date', exact: true });
  const month = formatDemoDate(date, { month: 'long', year: 'numeric' });
  for (let step = 0; step < 24 && await calendar.getByRole('heading').innerText() !== month; step++) {
    await calendar.getByRole('button', { name: 'Next month', exact: true }).click();
  }
  await expect(calendar.getByRole('heading')).toHaveText(month);
  await calendar.locator(`button[data-calendar-date="${date}"]`).click();
}

export async function fillAdminIntake(page: Page, meetup = false) {
  await page.locator('select[name="meetingType"]').selectOption(meetup ? 'meet-up' : 'online');
  await page.getByRole('button', { name: 'Add Client Details', exact: true }).click();
  await page.locator('input[name="firstName"]').fill('Preview');
  await page.locator('input[name="lastName"]').fill('Client');
  await page.locator('input[name="contactNumber"]').fill('09171234567');
  await page.locator('input[name="email"]').fill('preview@example.com');
  await page.locator('select[name="country"]').selectOption('Albania');
  await page.locator('input[name="cityName"]').fill('Tirana');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Client Details', exact: true })).not.toBeVisible();
  await page.getByRole('button', { name: 'Add Project Details', exact: true }).click();
  await page.locator('select[name="projectCategory"]').selectOption('Shelter');
  await page.locator('select[name="projectTypology"]').selectOption('Tiny Living');
  await page.locator('select[name="projectType"]').selectOption('New Structure');
  await page.locator('select[name="country"]').selectOption('Albania');
  await page.locator('input[name="cityName"]').fill('Tirana');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Project Details', exact: true })).not.toBeVisible();
  if (meetup) {
    await page.getByRole('button', { name: 'Add Venue Details', exact: true }).click();
    await page.locator('input[name="venue"]').fill('ATBP office');
    await page.locator('input[name="location"]').fill('https://maps.example.com/place');
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Venue Details', exact: true })).not.toBeVisible();
  }
}

export async function confirmAdminSession(page: Page) {
  await page.getByRole('button', { name: 'Create session', exact: true }).click();
  await page.getByRole('heading', { name: 'Confirm discovery session', exact: true }).waitFor();
  await page.getByRole('button', { name: 'Create session', exact: true }).last().click();
}

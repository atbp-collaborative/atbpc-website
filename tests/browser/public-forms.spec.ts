import { expect, test } from '@playwright/test';
import { addDemoDays, demoWeekday, formatDemoDate, isPublicDateAllowed, todayInManila } from '../../src/lib/calendar/calendar-demo';

test.describe('public intake forms', () => {
  const guardedForms = [
    { name: 'supplier', path: '/contact/partner-with-us/supplier', heading: 'supply us with quality specifications' },
    { name: 'builder', path: '/contact/partner-with-us/builder', heading: 'be our partner builder' },
    { name: 'consultant', path: '/contact/partner-with-us/consultant', heading: 'be our partner consultant' },
    { name: 'regular career', path: '/contact/grow-with-us/regular-programs', heading: 'grow with us' },
    { name: 'apprenticeship', path: '/contact/grow-with-us/apprenticeship-programs', heading: 'grow with us' },
  ];

  for (const form of guardedForms) {
    test(`${form.name}: starts with submission blocked`, async ({ page }) => {
      await page.goto(form.path);
      await expect(page.getByRole('heading', { name: form.heading, exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Submit Application' }).last()).toBeDisabled();
    });
  }

  test('discovery: requires details and a timeslot', async ({ page }) => {
    await page.goto('/contact/case-study-house/discovery-session');
    await expect(page.getByRole('heading', { name: 'schedule a discovery session' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Schedule Your Session', exact: true })).toBeDisabled();
    await expect(page.getByRole('heading', { name: 'set your preferred schedule' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Select a Schedule' })).toBeVisible();
    await expect(page.getByText('Choose one preferred timeslot for your request. See reminders on charges.')).toBeVisible();
    await expect(page.getByText('Available dates follow the demo schedule.')).toHaveCount(0);
    await page.locator('select[name="meetingType"]').selectOption('online');
    await expect(page.getByText('Choose a date to see available timeslots.')).toBeVisible();
  });

  test('discovery: a pending online request blocks a neighboring meet-up start', async ({ page }) => {
    let bookingDate = addDemoDays(todayInManila(), 8);
    while (!isPublicDateAllowed(bookingDate, 'online') || !isPublicDateAllowed(bookingDate, 'meet-up')) bookingDate = addDemoDays(bookingDate, 1);
    await page.addInitScript((date) => {
      localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
        weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, blocks: [],
        requests: [{
          id: 'pending-online', name: 'Alex', email: 'alex@example.com', project: 'Consultation',
          meetingType: 'online', date, time: '10:00', duration: 30, status: 'pending', createdAt: new Date().toISOString(),
        }],
      }));
    }, bookingDate);
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    if (bookingDate.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) {
      await page.getByRole('button', { name: 'Next month' }).click();
    }
    const dateLabel = formatDemoDate(bookingDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
    await page.getByRole('button', { name: dateLabel }).click();
    await expect(page.getByRole('button', { name: '2:00 PM, unavailable' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '7:00 PM, available' })).toBeEnabled();
  });

  test('discovery: all-day meet-up selects multiple days and opens a month picker', async ({ page }) => {
    let start = addDemoDays(todayInManila(), 7);
    while (demoWeekday(start) !== 3) start = addDemoDays(start, 1);
    const end = addDemoDays(start, 1);
    await page.addInitScript(() => localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
      weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, requests: [], blocks: [],
    })));
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    await page.getByRole('button', { name: 'All Day' }).click();
    await page.getByRole('button', { name: /^Choose month,/ }).click();
    await expect(page.getByLabel('Choose a month')).toBeVisible();
    await page.getByRole('button', { name: /^Choose month,/ }).click();
    if (start.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: formatDemoDate(end, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await expect(page.getByText('2 meet-up day(s)')).toBeVisible();
    await expect(page.getByRole('button', { name: '10:00 AM, available' })).toHaveCount(0);
    const nextMonth = page.getByRole('button', { name: 'Next month' });
    for (let step = 0; step < 6 && await nextMonth.isEnabled(); step += 1) await nextMonth.click();
    await expect(nextMonth).toBeDisabled();
  });

  test('discovery: saves a one-day all-day meet-up request', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    await page.addInitScript(() => {
      localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
        weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, requests: [], blocks: [],
      }));
      const address = {
        country: 'Albania', regionCode: '', regionName: '', provinceCode: '', provinceName: '',
        cityCode: '', cityName: 'Tirana', barangayCode: '', barangayName: '', addressLine: '',
      };
      localStorage.setItem('discovery-session-form', JSON.stringify({
        firstName: 'Alex', lastName: 'Santos', contactNumber: '09171234567', email: 'alex@example.com',
        clientAddress: address, address, meetingType: 'meet-up', venue: 'ATBP office', location: 'https://maps.example.com/place',
        projectCategory: 'Shelter', projectTypology: 'Tiny Living', projectType: 'New Structure',
      }));
    });
    await page.goto('/contact/case-study-house/discovery-session');
    await page.getByRole('button', { name: 'All Day' }).click();
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await expect(page.getByText('All Day · 1 meet-up day(s)')).toBeVisible();
    await page.getByRole('button', { name: 'Add demo request' }).click();
    const requests = await page.evaluate(() => JSON.parse(localStorage.getItem('atbp_calendar_demo_v1') || '{}').requests);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ kind: 'all-day', date, endDate: date, time: '', status: 'pending' });
  });

  test('discovery: saves one 7 PM online slot', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'online')) date = addDemoDays(date, 1);
    await page.addInitScript(() => {
      localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
        weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, requests: [], blocks: [],
      }));
      const address = {
        country: 'Albania', regionCode: '', regionName: '', provinceCode: '', provinceName: '',
        cityCode: '', cityName: 'Tirana', barangayCode: '', barangayName: '', addressLine: '',
      };
      localStorage.setItem('discovery-session-form', JSON.stringify({
        firstName: 'Alex', lastName: 'Santos', contactNumber: '09171234567', email: 'alex@example.com',
        clientAddress: address, address, meetingType: 'online',
        projectCategory: 'Shelter', projectTypology: 'Tiny Living', projectType: 'New Structure',
      }));
    });
    await page.goto('/contact/case-study-house/discovery-session');
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: '7:00 PM, available' }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await page.getByRole('button', { name: 'Add demo request' }).click();
    const requests = await page.evaluate(() => JSON.parse(localStorage.getItem('atbp_calendar_demo_v1') || '{}').requests);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ kind: 'timed', date, time: '19:00', duration: 30, status: 'pending' });
  });

  test('discovery: foreign address fields keep one city marker and aligned inputs', async ({ page }, testInfo) => {
    await page.goto('/contact/case-study-house/discovery-session');

    for (const details of ['Client Details', 'Project Details']) {
      await page.getByRole('button', { name: `Add ${details}` }).click();
      await expect(page.locator('select[name="cityCode"]')).toBeVisible();
      await page.locator('select[name="country"]').selectOption('Albania');

      const city = page.locator('input[name="cityName"]');
      await expect(page.getByText('City / Municipality *', { exact: true })).toHaveCount(1);
      await expect(city).toHaveAttribute('required', '');
      for (const name of ['regionName', 'provinceName', 'cityName', 'barangayName', 'addressLine']) {
        await expect(page.locator(`input[name="${name}"]`).locator('..').locator('label')).toHaveCount(0);
      }

      if (testInfo.project.name === 'chromium') {
        const provinceBox = await page.locator('input[name="provinceName"]').boundingBox();
        const cityBox = await city.boundingBox();
        expect(provinceBox).not.toBeNull();
        expect(cityBox).not.toBeNull();
        expect(Math.abs(provinceBox!.y - cityBox!.y)).toBeLessThanOrEqual(1);
      }

      await page.getByRole('button', { name: `Close ${details}` }).click();
    }
  });

  test('proposal: optional foreign address fields do not reserve empty label rows', async ({ page }, testInfo) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Client Address' })).toBeVisible();
    await page.locator('select[name="country"]').selectOption('Albania');

    const city = page.locator('input[name="cityName"]');
    await expect(page.getByText('City / Municipality', { exact: true })).toHaveCount(1);
    await expect(city).not.toHaveAttribute('required', '');
    for (const name of ['regionName', 'provinceName', 'cityName', 'barangayName', 'addressLine']) {
      await expect(page.locator(`input[name="${name}"]`).locator('..').locator('label')).toHaveCount(0);
    }

    if (testInfo.project.name === 'chromium') {
      const provinceBox = await page.locator('input[name="provinceName"]').boundingBox();
      const cityBox = await city.boundingBox();
      expect(provinceBox).not.toBeNull();
      expect(cityBox).not.toBeNull();
      expect(Math.abs(provinceBox!.y - cityBox!.y)).toBeLessThanOrEqual(1);
    }
  });

  test('proposal: keeps draft contact details across a reload', async ({ page }) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    await page.locator('input[name="firstName"]').first().fill('Automated Test');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('proposal-form') || '{}').principalDecisionMakers?.[0]?.firstName)).toBe('Automated Test');
    await page.reload();
    await expect(page.locator('input[name="firstName"]').first()).toHaveValue('Automated Test');
    await page.getByRole('button', { name: 'Next Step' }).click();
    await expect(page.getByRole('button', { name: 'Back' })).toBeEnabled();
    await page.getByRole('button', { name: 'Back' }).click();
    await expect(page.locator('input[name="firstName"]').first()).toHaveValue('Automated Test');
  });

  test('proposal: rejects an empty request', async ({ page }, testInfo) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    const nextSteps = testInfo.project.name === 'mobile-chromium' ? 3 : 1;
    for (let step = 0; step < nextSteps; step += 1) {
      await page.getByRole('button', { name: 'Next Step' }).click();
      const visibleStep = testInfo.project.name === 'mobile-chromium' ? step + 2 : 3;
      await expect(page.getByRole('heading', { name: new RegExp(`Step ${visibleStep}\\.`) })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Submit Proposal' }).click();
    await expect(page.getByText('Business Entity is required')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Proposal Submitted Successfully' })).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(0);
  });

  test('proposal: saves a complete local request', async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const address = {
      country: 'Philippines', regionCode: '130000000', regionName: 'National Capital Region',
      provinceCode: '137400000', provinceName: 'Metro Manila', cityCode: '137404000', cityName: 'Quezon City',
      barangayCode: '137404001', barangayName: 'Bagong Pag-asa', addressLine: '123 Example St',
    };
    const person = { firstName: 'Alex', lastName: 'Santos', contactNo: '09171234567', email: 'alex@example.com' };
    const completeRequest = {
      businessEntity: 'Business', businessName: 'Automated Test Business', clientAddress: address,
      principalDecisionMakers: [person], authorizedRepresentatives: [person],
      category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure',
      services: 'Comprehensive Services', scope: 'Comprehensive Design Services',
      propertyAreaType: 'tla', propertyAreaSize: '100', projectAddress: address, mapCoordinates: null,
      constructionBudget: '1M-3M', attachments: [],
    };
    await page.addInitScript((request) => localStorage.setItem('proposal-form', JSON.stringify(request)), completeRequest);
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    const nextSteps = testInfo.project.name === 'mobile-chromium' ? 3 : 1;
    for (let step = 0; step < nextSteps; step += 1) {
      await page.getByRole('button', { name: 'Next Step' }).click();
      const visibleStep = testInfo.project.name === 'mobile-chromium' ? step + 2 : 3;
      await expect(page.getByRole('heading', { name: new RegExp(`Step ${visibleStep}\\.`) })).toBeVisible();
    }
    await page.getByRole('button', { name: 'Submit Proposal' }).click();
    await expect(page.getByRole('heading', { name: 'Proposal Submitted Successfully' })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: 'proposal', title: 'Automated Test Business' });
  });
});

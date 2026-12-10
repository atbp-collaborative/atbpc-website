import { expect, test } from '@playwright/test';
import { addDemoDays, demoWeekday, formatDemoDate, isPublicDateAllowed, todayInManila } from '../../src/lib/calendar/calendar-demo';
import { PDFDocument } from 'pdf-lib';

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

  test('career and partner consent dialogs hide the header icon and require agreement', async ({ page }) => {
    for (const form of [
      { path: '/contact/grow-with-us/regular-programs', trigger: 'Privacy Statement *' },
      { path: '/contact/partner-with-us/builder', trigger: 'General Conditions *' },
    ]) {
      await page.goto(form.path);
      await page.getByRole('button', { name: form.trigger }).last().click();
      const confirm = page.getByRole('button', { name: /^(Confirm|Understood)$/ });
      await expect(confirm).toBeDisabled();
      await expect(confirm).toHaveCSS('border-radius', '12px');
      const title = page.getByRole('heading', { name: /privacy statement|general conditions/i }).last();
      await expect(title.locator('..').locator('..').locator('svg')).toHaveCount(0);
      await page.getByRole('checkbox').last().check();
      await expect(confirm).toBeEnabled();
      await confirm.click();
    }
  });

  test('partner entry modals require every added email field', async ({ page }) => {
    await page.goto('/contact/partner-with-us/builder');
    await page.getByRole('button', { name: 'Add Email/s' }).click();
    const save = page.getByRole('button', { name: 'Save Email' });
    await expect(save).toBeDisabled();
    await expect(save).toHaveCSS('border-radius', '12px');
    await page.locator('input[name="email-0"]').fill('first@example.com');
    await expect(save).toBeDisabled();
    await page.locator('input[name="description-0"]').fill('Primary');
    await expect(save).toBeEnabled();
    await page.getByRole('button', { name: 'Add Another Email' }).click();
    const saveBoth = page.getByRole('button', { name: 'Save Emails' });
    await expect(saveBoth).toBeDisabled();
    await page.locator('input[name="email-1"]').fill('second@example.com');
    await page.locator('input[name="description-1"]').fill('Operations');
    await expect(saveBoth).toBeEnabled();
  });

  test('partner document dialogs start disabled for each variant', async ({ page }) => {
    test.setTimeout(90_000);
    for (const form of [
      { path: '/contact/partner-with-us/supplier', trigger: 'Registrations', save: 'Save Registrations' },
      { path: '/contact/partner-with-us/builder', trigger: 'Add Documents', save: 'Save Documents' },
      { path: '/contact/partner-with-us/consultant', trigger: 'Add Documents', save: 'Save Documents' },
    ]) {
      await page.goto(form.path);
      await page.getByRole('button', { name: form.trigger, exact: true }).click();
      await expect(page.getByRole('heading', { name: /^(Business Registrations|Documents|Documents & Licenses)$/ })).toBeVisible();
      const save = page.getByRole('button', { name: form.save, exact: true });
      await expect(save).toBeDisabled();
      await expect(save).toHaveCSS('border-radius', '12px');
    }
  });

  test('other partner modal actions require their visible fields', async ({ page }) => {
    await page.goto('/contact/partner-with-us/builder');
    for (const modal of [
      { trigger: 'Add Address/es', save: 'Save Address' },
      { trigger: 'Add Contact Number/s', save: 'Save Contact' },
      { trigger: 'Add Links', save: 'Save Links' },
    ]) {
      await page.getByRole('button', { name: modal.trigger, exact: true }).click();
      const save = page.getByRole('button', { name: modal.save, exact: true });
      await expect(save).toBeDisabled();
      await expect(save).toHaveCSS('border-radius', '12px');
      await page.keyboard.press('Escape');
      await expect(save).toHaveCount(0);
    }
  });

  test('career emergency and document actions require their visible fields', async ({ page }) => {
    await page.goto('/contact/grow-with-us/regular-programs');
    await page.getByRole('button', { name: 'Add Contact', exact: true }).click();
    const emergencySave = page.getByRole('button', { name: 'Save Emergency Contact' });
    await expect(emergencySave).toBeDisabled();
    await expect(emergencySave).toHaveCSS('border-radius', '12px');
    await page.keyboard.press('Escape');
    await page.locator('select[name="department"]').selectOption({ index: 1 });
    await page.locator('select[name="structure"]').selectOption({ index: 1 });
    await page.getByRole('button', { name: 'Add Documents' }).click();
    const confirm = page.getByRole('button', { name: 'Confirm', exact: true });
    await expect(confirm).toBeDisabled();
    await expect(confirm).toHaveCSS('border-radius', '12px');
  });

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

  test('discovery: Multiple Days selects a range and opens a month picker', async ({ page }) => {
    let start = addDemoDays(todayInManila(), 7);
    while (demoWeekday(start) !== 3) start = addDemoDays(start, 1);
    const end = addDemoDays(start, 1);
    await page.addInitScript(() => localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
      weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, requests: [], blocks: [],
    })));
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    await page.getByRole('button', { name: 'Multiple Days' }).click();
    await page.getByRole('button', { name: /^Choose month,/ }).click();
    await expect(page.getByLabel('Choose a month')).toBeVisible();
    await page.getByRole('button', { name: /^Choose month,/ }).click();
    if (start.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: formatDemoDate(end, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await expect(page.getByText('2 day(s)')).toBeVisible();
    await expect(page.getByRole('button', { name: '10:00 AM, available' })).toHaveCount(0);
    const nextMonth = page.getByRole('button', { name: 'Next month' });
    for (let step = 0; step < 6 && await nextMonth.isEnabled(); step += 1) await nextMonth.click();
    await expect(nextMonth).toBeDisabled();
  });

  test('discovery: saves a one-day Multiple Days request', async ({ page }) => {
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
    await page.getByRole('button', { name: 'Multiple Days' }).click();
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await expect(page.getByText('Multiple Days · 1 day(s)')).toBeVisible();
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

  test('discovery: Quick Meet-up All Day is disabled when a slot is booked', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    await page.addInitScript((bookedDate) => localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
      weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, blocks: [],
      requests: [{ id: 'booked', name: 'Alex', email: 'alex@example.com', project: 'Consultation',
        meetingType: 'meet-up', date: bookedDate, time: '19:00', status: 'pending', createdAt: new Date().toISOString() }],
    })), date);
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await expect(page.getByRole('button', { name: 'All Day, unavailable' })).toBeDisabled();
  });

  test('discovery: Quick Meet-up All Day saves a request for all three slots', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    await page.addInitScript(() => {
      localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
        weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, requests: [], blocks: [],
      }));
      const address = { country: 'Albania', regionCode: '', regionName: '', provinceCode: '', provinceName: '',
        cityCode: '', cityName: 'Tirana', barangayCode: '', barangayName: '', addressLine: '' };
      localStorage.setItem('discovery-session-form', JSON.stringify({
        firstName: 'Alex', lastName: 'Santos', contactNumber: '09171234567', email: 'alex@example.com',
        clientAddress: address, address, meetingType: 'meet-up', venue: 'ATBP office', location: 'https://maps.example.com/place',
        projectCategory: 'Shelter', projectTypology: 'Tiny Living', projectType: 'New Structure',
      }));
    });
    await page.goto('/contact/case-study-house/discovery-session');
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: 'All Day, available' }).click();
    const morning = page.getByRole('button', { name: '10:00 AM, available' });
    await expect(morning).toBeEnabled();
    expect(await morning.getAttribute('class')).toContain('bg-black/5');
    await morning.click();
    await expect(morning).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'All Day, available' }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await expect(page.getByText('All Day · all three slots')).toBeVisible();
    await page.getByRole('button', { name: 'Add demo request' }).click();
    const requests = await page.evaluate(() => JSON.parse(localStorage.getItem('atbp_calendar_demo_v1') || '{}').requests);
    expect(requests[0]).toMatchObject({ kind: 'quick-all-day', date, time: '', status: 'pending' });
  });

  test('discovery: Multiple Days supports dragging across weekend dates and clearing', async ({ page }) => {
    let start = addDemoDays(todayInManila(), 7);
    while (demoWeekday(start) !== 6 || addDemoDays(start, 1).slice(0, 7) !== start.slice(0, 7)) start = addDemoDays(start, 1);
    const end = addDemoDays(start, 1);
    await page.addInitScript(() => localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
      weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, requests: [], blocks: [],
    })));
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    await page.getByRole('button', { name: 'Multiple Days' }).click();
    if (start.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    const startButton = page.getByRole('button', { name: formatDemoDate(start, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) });
    const endButton = page.getByRole('button', { name: formatDemoDate(end, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) });
    await startButton.scrollIntoViewIfNeeded();
    await endButton.scrollIntoViewIfNeeded();
    const from = await startButton.boundingBox();
    const to = await endButton.boundingBox();
    expect(from).not.toBeNull();
    expect(to).not.toBeNull();
    await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2);
    await page.mouse.down();
    await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(page.getByText('2 day(s)')).toBeVisible();
    await expect(startButton).toHaveAttribute('aria-pressed', 'true');
    await expect(endButton).toHaveAttribute('aria-pressed', 'true');
    await startButton.click();
    await expect(page.getByText('Choose any available day of the week.')).toBeVisible();
  });

  test('discovery: Multiple Days clicks adjust either end and clear from the start date', async ({ page }) => {
    let start = addDemoDays(todayInManila(), 8);
    while (addDemoDays(start, -1).slice(0, 7) !== start.slice(0, 7) || addDemoDays(start, 7).slice(0, 7) !== start.slice(0, 7)) start = addDemoDays(start, 1);
    const firstEnd = addDemoDays(start, 3);
    const laterEnd = addDemoDays(start, 7);
    const inside = addDemoDays(start, 4);
    const before = addDemoDays(start, -1);
    await page.addInitScript(() => localStorage.setItem('atbp_calendar_demo_v1', JSON.stringify({
      weekdays: [2, 3, 4, 5], startHour: 10, endHour: 20, requests: [], blocks: [],
    })));
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    await page.getByRole('button', { name: 'Multiple Days' }).click();
    if (start.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    const button = (date: string) => page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) });
    const summary = page.locator('p').filter({ hasText: 'Multiple Days:' }).first();
    await button(start).click();
    await button(firstEnd).click();
    await expect(summary).toContainText(formatDemoDate(firstEnd));
    await button(laterEnd).click();
    await expect(summary).toContainText(formatDemoDate(laterEnd));
    await button(inside).click();
    await expect(summary).toContainText(formatDemoDate(inside));
    await expect(button(laterEnd)).toHaveAttribute('aria-pressed', 'false');
    await button(before).click();
    await expect(summary).toContainText(formatDemoDate(before));
    await expect(summary).toContainText(formatDemoDate(start));
    await expect(button(inside)).toHaveAttribute('aria-pressed', 'false');
    const clear = page.getByRole('button', { name: 'Clear Dates' });
    await expect(clear).toHaveClass(/rounded-xl/);
    await clear.click();
    await expect(page.getByText('Choose any available day of the week.')).toBeVisible();
    await button(start).click();
    await button(firstEnd).click();
    await button(start).click();
    await expect(page.getByText('Choose any available day of the week.')).toBeVisible();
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

  test('proposal: required foreign address fields do not reserve empty label rows', async ({ page }, testInfo) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Client Address' })).toBeVisible();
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
  });

  test('proposal: keeps draft contact details across a reload', async ({ page }) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    await page.locator('input[name="firstName"]').first().fill('Automated Test');
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('proposal-form') || '{}').principalDecisionMakers?.[0]?.firstName)).toBe('Automated Test');
    await page.reload();
    await expect(page.locator('input[name="firstName"]').first()).toHaveValue('Automated Test');
    await expect(page.getByRole('button', { name: 'Next Step' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0);
  });

  test('proposal: blocks an empty request', async ({ page }) => {
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Next Step' })).toBeDisabled();
    await expect(page.getByRole('button', { name: 'Back' })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Proposal Submitted Successfully' })).toHaveCount(0);
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(0);
  });

  test('proposal: private entity can continue and cancel decision maker deletion', async ({ page }) => {
    const address = {
      country: 'Philippines', regionCode: '130000000', regionName: 'National Capital Region',
      provinceCode: '137400000', provinceName: 'Metro Manila', cityCode: '137404000', cityName: 'Quezon City',
      barangayCode: '137404001', barangayName: 'Bagong Pag-asa', addressLine: '123 Example St',
    };
    const first = { firstName: 'Alex', lastName: 'Santos', contactNo: '09171234567', email: 'alex@example.com' };
    const second = { firstName: 'Jamie', lastName: 'Santos', contactNo: '09171234568', email: 'jamie@example.com' };
    await page.addInitScript((draft) => localStorage.setItem('proposal-form', JSON.stringify(draft)), {
      businessEntity: 'Private Entity', businessName: '', landline: '', authorizedRepresentatives: [{ email: 'stale-invalid-email' }],
      clientAddress: address, principalDecisionMakers: [first, second],
      category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure',
    });
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('button', { name: 'Next Step' })).toBeEnabled();
    await expect(page.locator('input[name="businessName"]')).toHaveCount(0);

    await page.locator('button[title="Remove decision maker"]').click();
    const dialog = page.getByRole('dialog', { name: 'Confirm Deletion' });
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.locator('input[name="firstName"]').nth(1)).toHaveValue('Jamie');
    await expect(page.getByRole('button', { name: 'Next Step' })).toBeEnabled();

    await page.locator('button[title="Remove decision maker"]').click();
    await page.getByRole('dialog', { name: 'Confirm Deletion' }).getByRole('button', { name: 'Delete' }).click();
    await expect(page.locator('input[name="firstName"]')).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Next Step' })).toBeEnabled();
  });

  test('proposal: uploads required documents and saves a complete local request', async ({ page }, testInfo) => {
    test.setTimeout(60_000);
    const address = {
      country: 'Philippines', regionCode: '130000000', regionName: 'National Capital Region',
      provinceCode: '137400000', provinceName: 'Metro Manila', cityCode: '137404000', cityName: 'Quezon City',
      barangayCode: '137404001', barangayName: 'Bagong Pag-asa', addressLine: '123 Example St',
    };
    const person = { firstName: 'Alex', lastName: 'Santos', contactNo: '09171234567', email: 'alex@example.com' };
    const completeRequest = {
      businessEntity: 'Business', businessName: 'Automated Test Business', landline: '0212345678', clientAddress: address,
      principalDecisionMakers: [person], authorizedRepresentatives: [person],
      category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure',
      services: 'Comprehensive Services', scope: 'Comprehensive Design Services',
      propertyAreaType: 'tla', propertyAreaSize: '100', projectAddress: address, mapCoordinates: null,
      constructionBudget: '1M-3M', targetDate: '2027-01-01', attachments: [],
      hasProjectManager: 'No',
    };
    await page.addInitScript((request) => localStorage.setItem('proposal-form', JSON.stringify(request)), completeRequest);
    await page.goto('/contact/case-study-house/request-a-proposal');
    await expect(page.getByRole('heading', { name: 'Step 1. Contact Information' })).toBeVisible();
    const nextWidth = await page.getByRole('button', { name: 'Next Step' }).evaluate(button => button.getBoundingClientRect().width);
    const nextSteps = testInfo.project.name === 'mobile-chromium' ? 3 : 1;
    for (let step = 0; step < nextSteps; step += 1) {
      await page.getByRole('button', { name: 'Next Step' }).click();
      const visibleStep = testInfo.project.name === 'mobile-chromium' ? step + 2 : 3;
      await expect(page.getByRole('heading', { name: new RegExp(`Step ${visibleStep}\\.`) })).toBeVisible();
      if (visibleStep === 3) await expect(page.getByText('Target date of start of project *', { exact: true })).toBeVisible();
    }
    const submit = page.getByRole('button', { name: 'Submit Proposal' });
    await expect(submit).toBeDisabled();
    const submitWidth = await submit.evaluate(button => button.getBoundingClientRect().width);
    const back = page.getByRole('button', { name: 'Back' });
    const backPosition = await back.evaluate(button => ({ width: button.getBoundingClientRect().width, left: button.getBoundingClientRect().left, footerLeft: button.parentElement!.getBoundingClientRect().left }));
    expect(Math.abs(nextWidth - submitWidth)).toBeLessThan(1);
    expect(Math.abs(backPosition.width - submitWidth)).toBeLessThan(1);
    expect(Math.abs(backPosition.left - backPosition.footerLeft)).toBeLessThan(1);
    const uploads = page.locator('input[type="file"]');
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const pdfBytes = Buffer.from(await pdf.save());
    for (let index = 1; index <= 3; index += 1) {
      await uploads.nth(index).setInputFiles({ name: `document-${index}.pdf`, mimeType: 'application/pdf', buffer: pdfBytes });
    }
    expect(await page.evaluate(() => localStorage.getItem('proposal-form')?.includes('data:application/pdf'))).toBe(false);
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.getByRole('heading', { name: 'Proposal Submitted Successfully' })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: 'proposal', title: 'Automated Test Business' });
  });
});

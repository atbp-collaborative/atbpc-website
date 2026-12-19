import { expect, test, type Page } from '@playwright/test';
import { addDemoDays, formatDemoDate, isPublicDateAllowed, todayInManila } from '../../src/lib/calendar/calendar-demo';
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

  test('document modal confirms dirty mode changes and closing', async ({ page }) => {
    await page.goto('/contact/partner-with-us/builder');
    await page.getByRole('button', { name: 'Add Documents' }).click();
    const modal = page.getByRole('dialog', { name: 'Documents' });
    await expect(modal.getByText('0 MB / 4 MB')).toBeVisible();
    await modal.getByRole('switch').check();
    await modal.getByLabel('Shared folder link').fill('https://drive.google.com/drive/folders/example');
    await modal.getByLabel('SEC Registration').fill('Registrations');
    await modal.getByRole('switch').click();
    const confirm = page.getByRole('alertdialog');
    await expect(confirm).toContainText('Switching methods will clear');
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await expect(modal.getByLabel('Shared folder link')).toHaveValue('https://drive.google.com/drive/folders/example');
    await modal.getByRole('button', { name: 'Close documents' }).click();
    await expect(confirm).toContainText('Discard your unsaved document changes');
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await page.keyboard.press('Escape');
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Keep editing' }).click();
    await page.mouse.click(5, 5);
    await expect(confirm).toBeVisible();
    await confirm.getByRole('button', { name: 'Discard changes' }).click();
    await expect(modal).toHaveCount(0);
    await page.getByRole('button', { name: 'Add Documents' }).click();
    await modal.getByRole('switch').check();
    await modal.getByLabel('Shared folder link').fill('https://drive.google.com/drive/folders/example');
    await modal.getByLabel('SEC Registration').fill('Registrations');
    await modal.getByRole('button', { name: 'Save Documents' }).click();
    await page.getByRole('button', { name: 'Add Documents' }).click();
    await expect(modal.getByLabel('Shared folder link')).toHaveValue('https://drive.google.com/drive/folders/example');
    await expect(modal.getByLabel('SEC Registration')).toHaveValue('Registrations');
    await modal.getByLabel('SEC Registration').fill('Edited folder');
    await modal.getByRole('switch').click();
    await expect(confirm).toContainText('Switching methods will clear');
    await confirm.getByRole('button', { name: 'Clear and switch' }).click();
    await expect(modal.getByText('0 MB / 4 MB')).toBeVisible();
    await modal.getByRole('switch').click();
    await expect(modal.getByLabel('SEC Registration')).toHaveValue('Registrations');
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

  async function mockCalendar(page: Page, requests: Record<string, unknown>[] = []) {
    await page.route('**/api/calendar/availability', async (route) => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ requests, blocks: [] }) });
    });
  }

  async function fillOnlineDetails(page: Page) {
    await page.locator('select[name="meetingType"]').selectOption('online');
    await page.getByRole('button', { name: 'Add Client Details' }).click();
    await page.locator('input[name="firstName"]').fill('Alex');
    await page.locator('input[name="lastName"]').fill('Santos');
    await page.locator('input[name="contactNumber"]').fill('09171234567');
    await page.locator('input[name="email"]').fill('alex@example.com');
    await page.locator('select[name="country"]').selectOption('Albania');
    await page.locator('input[name="cityName"]').fill('Tirana');
    await page.getByRole('button', { name: 'Done' }).click();
    await page.getByRole('button', { name: 'Add Project Details' }).click();
    await page.locator('select[name="projectCategory"]').selectOption('Shelter');
    await page.locator('select[name="projectTypology"]').selectOption('Tiny Living');
    await page.locator('select[name="projectType"]').selectOption('New Structure');
    await page.locator('select[name="country"]').selectOption('Albania');
    await page.locator('input[name="cityName"]').fill('Tirana');
    await page.getByRole('button', { name: 'Done' }).click();
  }

  async function fillMeetupDetails(page: Page) {
    await fillOnlineDetails(page);
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    await page.getByRole('button', { name: 'Add Venue Details' }).click();
    await page.locator('input[name="venue"]').fill('ATBP office');
    await page.locator('input[name="location"]').fill('https://maps.example.com/place');
    await page.getByRole('button', { name: 'Done' }).click();
  }

  test('discovery: requires details and a timeslot', async ({ page }) => {
    await mockCalendar(page);
    await page.goto('/contact/case-study-house/discovery-session');
    await expect(page.getByRole('heading', { name: 'schedule a discovery session' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Schedule Your Session', exact: true })).toBeDisabled();
    await expect(page.getByRole('heading', { name: 'set your preferred schedule' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Select a Schedule' })).toBeVisible();
    await page.locator('select[name="meetingType"]').selectOption('online');
    await expect(page.getByText('Choose a date to see available timeslots.')).toBeVisible();
  });

  test('discovery: displays the calendar when availability cannot load', async ({ page }) => {
    await page.route('**/api/calendar/availability', route => route.fulfill({
      status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Availability is temporarily unavailable.' }),
    }));
    await page.goto('/contact/case-study-house/discovery-session');
    await expect(page.getByRole('button', { name: /Choose month,/ })).toBeVisible();
    await expect(page.getByText('Availability is temporarily unavailable.')).toBeVisible();
    await page.locator('select[name="meetingType"]').selectOption('online');
    await expect(page.locator('button[data-calendar-date]:enabled')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Schedule Your Session' })).toBeDisabled();
  });

  test('discovery: a pending online request blocks a neighboring meet-up start', async ({ page }) => {
    let bookingDate = addDemoDays(todayInManila(), 8);
    while (!isPublicDateAllowed(bookingDate, 'online') || !isPublicDateAllowed(bookingDate, 'meet-up')) bookingDate = addDemoDays(bookingDate, 1);
    await mockCalendar(page, [{ meeting_type: 'online', booking_mode: 'timed', booking_date: bookingDate, end_date: null, start_time: '10:00:00' }]);
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    if (bookingDate.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(bookingDate, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await expect(page.getByRole('button', { name: '2:00 PM, unavailable' })).toBeDisabled();
    await expect(page.getByRole('button', { name: '7:00 PM, available' })).toBeEnabled();
  });

  test('discovery: Multiple Days selects a range and opens a month picker', async ({ page }) => {
    let start = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(start, 'meet-up')) start = addDemoDays(start, 1);
    const end = addDemoDays(start, 1);
    await mockCalendar(page);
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
    const nextMonth = page.getByRole('button', { name: 'Next month' });
    for (let step = 0; step < 6 && await nextMonth.isEnabled(); step += 1) await nextMonth.click();
    await expect(nextMonth).toBeDisabled();
  });

  test('discovery: sends a complete online request to the booking API', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'online')) date = addDemoDays(date, 1);
    await mockCalendar(page);
    let submitted: Record<string, unknown> | null = null;
    await page.route('**/api/calendar/bookings', async (route) => {
      submitted = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, id: 'saved-request', status: 'pending' }) });
    });
    await page.goto('/contact/case-study-house/discovery-session');
    await fillOnlineDetails(page);
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: '7:00 PM, available' }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.getByText('Request submitted for approval.')).toBeVisible();
    expect(submitted).toMatchObject({ meetingType: 'online', date, startTime: '19:00', endTime: '19:30', firstName: 'Alex', lastName: 'Santos' });
    expect(await page.evaluate(() => localStorage.getItem('atbp_calendar_demo_v1'))).toBeNull();
    expect(await page.evaluate(() => localStorage.getItem('discovery-session-form'))).toBeNull();
  });

  test('discovery: shows a server conflict without claiming success', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'online')) date = addDemoDays(date, 1);
    await mockCalendar(page);
    await page.route('**/api/calendar/bookings', async (route) => {
      await route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'That schedule is no longer available.' }) });
    });
    await page.goto('/contact/case-study-house/discovery-session');
    await fillOnlineDetails(page);
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: '7:00 PM, available' }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'That schedule is no longer available.' })).toBeVisible();
    await expect(page.getByText('Request submitted for approval.')).toHaveCount(0);
  });

  test('discovery: submits a Quick Meet-up All Day request', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    await mockCalendar(page);
    let submitted: Record<string, unknown> | null = null;
    await page.route('**/api/calendar/bookings', async (route) => {
      submitted = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, id: 'meetup-request', status: 'pending' }) });
    });
    await page.goto('/contact/case-study-house/discovery-session');
    await fillMeetupDetails(page);
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: 'All Day, available' }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.getByText('Request submitted for approval.')).toBeVisible();
    expect(submitted).toMatchObject({ meetingType: 'meet-up', bookingMode: 'timed', date, startTime: 'all-day', venue: 'ATBP office' });
  });

  test('discovery: submits a one-day Multiple Days request', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    await mockCalendar(page);
    let submitted: Record<string, unknown> | null = null;
    await page.route('**/api/calendar/bookings', async (route) => {
      submitted = route.request().postDataJSON();
      await route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ success: true, id: 'multi-request', status: 'pending' }) });
    });
    await page.goto('/contact/case-study-house/discovery-session');
    await fillMeetupDetails(page);
    await page.getByRole('button', { name: 'Multiple Days' }).click();
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await page.getByRole('button', { name: 'Schedule Your Session' }).click();
    await page.getByRole('button', { name: 'Submit request' }).click();
    await expect(page.getByText('Request submitted for approval.')).toBeVisible();
    expect(submitted).toMatchObject({ meetingType: 'meet-up', bookingMode: 'all-day', date, endDate: date, startTime: '' });
  });

  test('discovery: Quick Meet-up All Day is disabled when a slot is booked', async ({ page }) => {
    let date = addDemoDays(todayInManila(), 7);
    while (!isPublicDateAllowed(date, 'meet-up')) date = addDemoDays(date, 1);
    await mockCalendar(page, [{ meeting_type: 'meet-up', booking_mode: 'timed', booking_date: date, end_date: null, start_time: '19:00:00' }]);
    await page.goto('/contact/case-study-house/discovery-session');
    await page.locator('select[name="meetingType"]').selectOption('meet-up');
    if (date.slice(0, 7) !== addDemoDays(todayInManila(), 7).slice(0, 7)) await page.getByRole('button', { name: 'Next month' }).click();
    await page.getByRole('button', { name: formatDemoDate(date, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) }).click();
    await expect(page.getByRole('button', { name: 'All Day, unavailable' })).toBeDisabled();
  });
  test('discovery: foreign address fields keep one city marker and aligned inputs', async ({ page }, testInfo) => {
    await mockCalendar(page);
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
      category: 'Shelter', typology: 'Tiny Living', projectType: '',
    });
    await page.goto('/contact/case-study-house/request-a-proposal');
    const next = page.getByRole('button', { name: 'Next Step' });
    // An incomplete second section gates only the page containing it.
    await page.setViewportSize({ width: 1280, height: 800 });
    await expect(page.locator('select[name="projectType"]')).toBeVisible();
    await expect(next).toBeDisabled();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(next).toBeEnabled();
    await next.click();
    await expect(next).toBeDisabled();
    await page.locator('select[name="projectType"]').selectOption('New Structure');
    await expect(next).toBeEnabled();
    await page.setViewportSize({ width: 1280, height: 800 });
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

  test('proposal: saves a shared folder and document folder names', async ({ page }, testInfo) => {
    const address = {
      country: 'Philippines', regionCode: '130000000', regionName: 'National Capital Region',
      provinceCode: '137400000', provinceName: 'Metro Manila', cityCode: '137404000', cityName: 'Quezon City',
      barangayCode: '137404001', barangayName: 'Bagong Pag-asa', addressLine: '123 Example St',
    };
    const person = { firstName: 'Alex', lastName: 'Santos', contactNo: '09171234567', email: 'alex@example.com' };
    await page.addInitScript((request) => localStorage.setItem('proposal-form', JSON.stringify(request)), {
      businessEntity: 'Business', businessName: 'Linked Proposal', landline: '0212345678', clientAddress: address,
      principalDecisionMakers: [person], authorizedRepresentatives: [person],
      category: 'Shelter', typology: 'Tiny Living', projectType: 'New Structure',
      services: 'Comprehensive Services', scope: 'Comprehensive Design Services',
      propertyAreaType: 'tla', propertyAreaSize: '100', projectAddress: address, mapCoordinates: null,
      constructionBudget: '1M-3M', targetDate: '2027-01-01', attachments: [], hasProjectManager: 'No',
    });
    await page.goto('/contact/case-study-house/request-a-proposal');
    const nextSteps = testInfo.project.name === 'mobile-chromium' ? 3 : 1;
    for (let step = 0; step < nextSteps; step += 1) await page.getByRole('button', { name: 'Next Step' }).click();
    await page.getByRole('button', { name: 'Add Documents' }).click();
    const modal = page.getByRole('dialog', { name: 'Documents' });
    await modal.getByRole('switch').check();
    await modal.getByLabel('Shared folder link').fill('https://drive.google.com/drive/folders/proposal');
    await modal.getByLabel('TCT / OCT / CCT').fill('Land title');
    await modal.getByLabel('Lot Plan / Lease Plan').fill('Plans');
    await modal.getByLabel('Deed of Restrictions').fill('Restrictions');
    await modal.getByRole('button', { name: 'Save Documents' }).click();
    await expect(page.getByRole('button', { name: 'Submit Proposal' })).toBeEnabled();
    await page.getByRole('button', { name: 'Submit Proposal' }).click();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(1);
    expect(saved[0].files).toHaveLength(0);
    expect(saved[0].details.documentDelivery).toMatchObject({ mode: 'link', sharedFolderUrl: 'https://drive.google.com/drive/folders/proposal', folderNames: { tctDocument: 'Land title', lotPlanDocument: 'Plans', dorDocument: 'Restrictions' } });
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
    await page.getByRole('button', { name: 'Add Documents' }).click();
    const proposalModal = page.getByRole('dialog', { name: 'Documents' });
    const uploads = proposalModal.locator('input[type="file"]');
    const progressRing = proposalModal.locator('svg circle').nth(1);
    const startingOffset = Number(await progressRing.getAttribute('stroke-dashoffset'));
    const pdf = await PDFDocument.create();
    pdf.addPage();
    const pdfBytes = Buffer.from(await pdf.save());
    for (let index = 1; index <= 3; index += 1) {
      await uploads.nth(index).setInputFiles({ name: `document-${index}.pdf`, mimeType: 'application/pdf', buffer: pdfBytes });
    }
    await expect.poll(async () => Number(await progressRing.getAttribute('stroke-dashoffset'))).toBeLessThan(startingOffset);
    await expect(page.getByRole('dialog', { name: 'Documents' }).getByText(/MB \/ 4 MB/)).toBeVisible();
    await page.getByRole('dialog', { name: 'Documents' }).getByRole('button', { name: 'Save Documents' }).click();
    expect(await page.evaluate(() => localStorage.getItem('proposal-form')?.includes('data:application/pdf'))).toBe(false);
    await expect(submit).toBeEnabled();
    await submit.click();
    await expect(page.getByRole('heading', { name: 'Proposal Submitted Successfully' })).toBeVisible();
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('atbpc-intake-submissions-v1') || '[]'));
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ kind: 'proposal', title: 'Automated Test Business' });
  });
});

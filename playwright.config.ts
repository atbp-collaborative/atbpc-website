import { defineConfig, devices } from '@playwright/test';

const baseURL = process.env.FORMS_TEST_BASE_URL || 'http://127.0.0.1:3100';

export default defineConfig({
  testDir: './tests/browser',
  fullyParallel: true,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_BROWSER_CHANNEL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.FORMS_TEST_BASE_URL ? undefined : {
    command: 'npx next dev --port 3100',
    url: baseURL,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      NEXT_PUBLIC_SITE_LAUNCHED: 'true',
      MAINTENANCE_MODE: 'false',
    },
  },
});

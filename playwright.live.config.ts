import { defineConfig, devices } from '@playwright/test';

// Explicitly invoked live tests; kept separate from the mocked UI regression suite.
export default defineConfig({
  testDir: './tests/live', workers: 1, retries: 0, timeout: 180_000,
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/live-intake', open: 'never' }]],
  outputDir: 'test-results/live-intake/traces',
  use: { baseURL: process.env.LIVE_INTAKE_URL || 'http://localhost:3101',
    channel: 'msedge', viewport: { width: 1440, height: 1000 }, trace: 'on', screenshot: 'only-on-failure' },
  projects: [{ name: 'live-desktop', use: { ...devices['Desktop Edge'], viewport: { width: 1440, height: 1000 } } }],
});

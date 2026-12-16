import { defineConfig, devices } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4174';

export default defineConfig({
  testDir: './tests/aqa',
  globalSetup: './tests/aqa/start-frontend.ts',
  forbidOnly: Boolean(process.env.CI),
  workers: 2,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    ...devices['Desktop Chrome'],
    baseURL,
    locale: 'uk-UA',
    timezoneId: 'UTC',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'live',
      testMatch: '**/*.live.spec.ts',
      use: { baseURL: process.env.AQA_FRONTEND_URL || 'http://localhost:3000', trace: 'off', screenshot: 'off' },
    },
    { name: 'demo', testIgnore: ['**/*.regression.spec.ts', '**/*.live.spec.ts'] },
    { name: 'regressions', testMatch: '**/*.regression.spec.ts' },
  ],
});

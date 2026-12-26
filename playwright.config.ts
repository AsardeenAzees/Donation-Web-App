import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  timeout: 90000,
  expect: { timeout: 8000 },
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure' },
  globalSetup: './tests/start.mjs',
  projects: [
    { name: 'chromium', use: { browserName: 'chromium', channel: 'chromium' } },
    { name: 'firefox', use: { browserName: 'firefox' } },
    { name: 'webkit', use: { browserName: 'webkit' } },
  ],
})

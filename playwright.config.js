import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:4413';
export default defineConfig({
  testDir: './tests/browser',
  timeout: 35000,
  expect: { timeout: 6000 },
  fullyParallel: false,
  workers: 2,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL,
    locale: 'ja-JP',
    timezoneId: 'Asia/Tokyo',
    viewport: { width: 1366, height: 768 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
    actionTimeout: 8000,
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      use: { browserName: 'chromium', launchOptions: { executablePath: process.env.CHROMIUM_PATH } },
    },
    {
      name: 'webkit',
      use: { browserName: 'webkit', launchOptions: { executablePath: process.env.WEBKIT_PATH } },
    },
  ],
  webServer: {
    command: 'node tools/serve.mjs',
    env: { PORT: '4413', HOST: '127.0.0.1' },
    url: baseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 12000,
  },
});

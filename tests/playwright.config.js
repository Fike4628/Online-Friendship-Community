import { defineConfig, devices } from '@playwright/test';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// End-to-end tests run their own API (port 4100, TEST database, sandbox payments)
// and their own Vite dev server (port 5174), so they never touch development data.
const API_PORT = 4100;
const WEB_PORT = 5174;

export default defineConfig({
  testDir: './e2e',
  // Needs PAYMENT_PROVIDER=manual: run it with playwright.manual.config.js.
  testIgnore: /manual-payment\.spec\.js/,
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    channel: 'msedge', // the installed Microsoft Edge; no browser download needed
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Edge'], channel: 'msedge', viewport: { width: 1366, height: 900 } }, grepInvert: /@mobile/ },
    { name: 'mobile', use: { channel: 'msedge', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }, grep: /@mobile/ },
  ],
  webServer: [
    {
      // Migrate and empty the TEST database, then start the API.
      command: 'node --env-file=.env src/utils/migrate.js && node --env-file=.env tests/reset-db.js && node --env-file=.env src/server.js',
      cwd: '../server',
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        NODE_ENV: 'test',
        PORT: String(API_PORT),
        CLIENT_URL: `http://localhost:${WEB_PORT}`,
        PAYMENT_PROVIDER: 'sandbox',
        SANDBOX_SETTLE_MS: '1000',
        DEV_FIXED_OTP: '123456',
        UPLOAD_DIR: join(tmpdir(), 'ofc-e2e-uploads'),
      },
    },
    {
      // --bypass-lock: allow this test server next to a developer's own `npm run dev` (different port and API).
      command: `npx vite --port ${WEB_PORT} --strictPort --bypass-lock`,
      cwd: '../client',
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: { API_PROXY_TARGET: `http://localhost:${API_PORT}`, VITE_USE_MOCK_API: 'false' },
    },
  ],
});

import { defineConfig, devices } from '@playwright/test';

const WEB = 3100;
const API = 4100;
const origin = `http://localhost:${WEB}`;

/** Runs the production build, because only that one has a service worker worth testing. */
export default defineConfig({
  testDir: './browser-test',
  timeout: 90_000,
  workers: 1,
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    // The Chrome that is already on a developer's computer; CI downloads its own.
    channel: process.env.CI ? undefined : 'chrome',
    baseURL: origin,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
  },
  webServer: [
    { command: 'pnpm --filter @drms/api test:server', port: API + 1, env: { PORT: String(API), WEB_ORIGIN: origin }, timeout: 60_000 },
    { command: `pnpm build && pnpm start -p ${WEB}`, port: WEB, env: { API_ORIGIN: `http://127.0.0.1:${API}` }, timeout: 180_000 },
  ],
});

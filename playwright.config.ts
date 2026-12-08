import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 3100);
const viewport = { width: 1500, height: 900 }; // Desktop-Layout mit Seitenleisten

/**
 * Browsertests (Research.md U1): Chromium, Firefox, WebKit (Safari).
 * Lokal: `npm run e2e -- --project=chromium` (gebaut mit `npm run build`, Testdatenbank in E2E_DATABASE_URL).
 */
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  expect: { timeout: 15_000 },
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    acceptDownloads: true,
    locale: 'de-DE', // Oberfläche folgt der Browsersprache
  },
  projects: [
    { name: 'setup', testMatch: /auth\.setup\.ts/ },
    ...(
      [
        ['chromium', 'Desktop Chrome'],
        ['firefox', 'Desktop Firefox'],
        ['webkit', 'Desktop Safari'],
      ] as const
    ).map(([name, device]) => ({
      name,
      testMatch: /.*\.spec\.ts/,
      dependencies: ['setup'],
      use: { ...devices[device], viewport, storageState: 'e2e/.auth/admin.json' },
    })),
  ],
  webServer: {
    command: 'node e2e/start-server.mjs',
    url: `http://localhost:${PORT}/healthz`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { PORT: String(PORT), E2E_DATABASE_URL: process.env.E2E_DATABASE_URL ?? '' },
  },
});

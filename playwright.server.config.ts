import { defineConfig, devices } from '@playwright/test';

/**
 * The browser against the real server, as people self-host it. The main suite
 * runs in browser-only mode and never touches the API.
 *
 * Everything is throwaway: an in-memory database, its own port, and a build kept
 * out of dist/. It never reuses a running server, so it cannot reach real data.
 */
const PORT = 3210;
const OUT_DIR = 'node_modules/.cache/brassworth-e2e';

export default defineConfig({
  testDir: './tests/e2e-server',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  // One server and one database are shared, and sign-up is rate limited per address.
  workers: 1,
  reporter: [['list']],
  use: { baseURL: `http://localhost:${PORT}`, trace: 'on-first-retry' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite build --outDir ${OUT_DIR} --emptyOutDir && npm run start:server`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      VITE_STORAGE_PROVIDER: 'api',
      PORT: String(PORT),
      STATIC_ROOT: `./${OUT_DIR}`,
      DATABASE_URL: ':memory:',
      APP_SECRET: 'e2e-only-secret-not-used-anywhere-else',
    },
  },
});

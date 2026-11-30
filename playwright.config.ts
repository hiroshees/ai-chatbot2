import { defineConfig, devices } from '@playwright/test';

// E2E はアプリ全体を実ブラウザで操作する。/api/chat は各テストで差し替えるので Gemini は呼ばない
const PORT = 3000;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'mobile', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // Next.js は同じフォルダで開発サーバーを2つ起動できないため、起動済みならそれを使う
    command: `pnpm dev --port ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
});

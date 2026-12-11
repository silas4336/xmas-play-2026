// 視覺回歸測試設定（npm run test:visual；CI 見 .github/workflows/test.yml）
import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/visual',
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:8123', serviceWorkers: 'block', locale: 'zh-TW', timezoneId: 'Asia/Taipei' },
  webServer: { command: 'python3 -m http.server 8123 --bind 127.0.0.1', url: 'http://127.0.0.1:8123', reuseExistingServer: true },
  projects: [
    { name: '手機', use: { ...devices['Pixel 7'] } },
    { name: '平板', use: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
    { name: '電腦', use: { viewport: { width: 1280, height: 800 } } },
  ],
});

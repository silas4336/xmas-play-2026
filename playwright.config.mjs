// 真瀏覽器測試設定：視覺回歸（tests/visual）和瀏覽器檢查（tests/e2e）。CI 見 .github/workflows/test.yml
import { defineConfig, devices } from '@playwright/test';

// CI 上偶爾冷啟動慢、截圖會跟基準差一截（12/11 手機的「更多」「設定」各一次，重跑就過）。
// 視覺回歸在 CI 重試一次：真的改壞的畫面兩次都會不一樣，還是會失敗。
const visual = { testDir: 'tests/visual', retries: process.env.CI ? 1 : 0 };
const e2e = { testDir: 'tests/e2e' };

export default defineConfig({
  snapshotPathTemplate: '{testDir}/__screenshots__/{projectName}/{arg}{ext}',
  fullyParallel: true,
  reporter: 'list',
  use: { baseURL: 'http://127.0.0.1:8123', serviceWorkers: 'block', locale: 'zh-TW', timezoneId: 'Asia/Taipei' },
  webServer: { command: 'python3 -m http.server 8123 --bind 127.0.0.1', url: 'http://127.0.0.1:8123', reuseExistingServer: true },
  projects: [
    { name: '手機', ...visual, use: { ...devices['Pixel 7'] } },
    { name: '平板', ...visual, use: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true } },
    { name: '電腦', ...visual, use: { viewport: { width: 1280, height: 800 } } },
    { name: 'e2e-手機', ...e2e, use: { ...devices['Pixel 7'] } },
    { name: 'e2e-電腦', ...e2e, use: { viewport: { width: 1280, height: 800 } } },
    // Safari 的 WebKit 引擎（不是真的 iPhone，但版面和 CSS 行為接近）
    { name: 'e2e-iPhone', ...e2e, use: { ...devices['iPhone 13'] } },
  ],
});

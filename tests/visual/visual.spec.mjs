// 視覺回歸測試（Playwright）：手機、平板、電腦三種寬度，每頁拍一張和基準圖比對。
// 本機第一次跑：npx playwright install chromium && npm run test:visual:update 產生基準圖，之後 npm run test:visual 就會比對。
// 基準圖和作業系統字型有關，repo 裡的基準圖是 GitHub Actions（Ubuntu）拍的，只在 CI 比對；
// 自己電腦要比對請另外產生，不要把 Mac 拍的圖蓋掉 CI 的。
import { test, expect } from '@playwright/test';

const NOW = new Date('2026-12-11T16:00:00+08:00');
const state = extra => JSON.stringify({ ver: 2, onboarded: 1, tipsSeen: { read: 1, cards: 1, roles: 1, schedule: 1 }, ...extra });

const PAGES = [
  ['首頁-未選角色', '#/', {}],
  ['首頁-蕭邦', '#/', { roles: ['xiaobang'] }],
  ['劇本-第一幕-可凡', '#/read/1', { roles: ['kefan'] }],
  ['劇本-遮住台詞', '#/read/1', { roles: ['kefan'], cover: true }],
  ['劇本-只看我的', '#/read/2', { roles: ['xiaobang'], onlyMine: true }],
  ['行程', '#/schedule', { roles: ['kefan'] }],
  ['角色', '#/roles', { roles: ['kefan'] }],
  ['閃卡', '#/cards', { roles: ['kefan'] }],
  ['更多', '#/more', {}],
  ['設定', '#/settings', {}],
  ['首頁-深色', '#/', { roles: ['ruoxin'], theme: 'dark' }],
  ['劇本-深色', '#/read/3', { roles: ['ruoxin'], theme: 'dark' }],
];

for (const [name, hash, extra] of PAGES) {
  test(name, async ({ page }) => {
    await page.clock.setFixedTime(NOW);
    await page.addInitScript(s => localStorage.setItem('xmas-play-v1', s), state(extra));
    // 截圖要穩定：
    // - 還沒選角色時，網站會在 0.3 秒後自動跳出選角色視窗（那個視窗另外有一張圖），這裡先當作已經問過
    // - 「更多」頁會依瀏覽器有沒有發出「可安裝」事件，顯示按鈕或文字；固定成文字版
    await page.addInitScript(() => {
      sessionStorage.setItem('asked', '1');
      window.addEventListener('beforeinstallprompt', e => e.stopImmediatePropagation(), true);
    });
    await page.goto('/' + hash);
    await page.waitForLoadState('networkidle');
    await page.locator('#nav a').first().waitFor();
    await page.evaluate(() => document.fonts.ready);
    await expect(page).toHaveScreenshot(`${name}.png`, { fullPage: !hash.startsWith('#/read'), animations: 'disabled', maxDiffPixelRatio: 0.01 });
  });
}

test('第一次打開的導覽', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.goto('/');
  await page.getByRole('dialog', { name: '新手導覽' }).waitFor();
  await expect(page).toHaveScreenshot('導覽.png', { animations: 'disabled', maxDiffPixelRatio: 0.01 });
});

test('選角色對話框', async ({ page }) => {
  await page.clock.setFixedTime(NOW);
  await page.addInitScript(s => localStorage.setItem('xmas-play-v1', s), state({}));
  await page.goto('/#/');
  await page.getByRole('button', { name: '選擇我的角色' }).click();
  await expect(page.getByRole('dialog')).toHaveScreenshot('選角色.png', { animations: 'disabled', maxDiffPixelRatio: 0.01 });
});

test('不會水平捲動（沒有跑版）', async ({ page }) => {
  await page.addInitScript(s => localStorage.setItem('xmas-play-v1', s), state({ roles: ['kefan'], cover: true }));
  for (const h of ['#/', '#/read/1', '#/schedule', '#/roles', '#/cards', '#/settings', '#/more', '#/help', '#/print']) {
    await page.goto('/' + h);
    await page.locator('#nav a').first().waitFor();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over, `${h} 有水平捲軸`).toBeLessThanOrEqual(0);
  }
});

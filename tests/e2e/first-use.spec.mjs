// 第一次使用的人實際走一遍（手機 Chrome、電腦 Chrome、iPhone WebKit）：
// 打開 → 導覽 → 選角色 → 繼續看劇本 → 遮住台詞 → 翻開 → 背熟 → 閃卡 → 行程 → 列印頁。全程不能有程式錯誤。
import { test, expect } from '@playwright/test';

const NOW = new Date('2026-12-11T16:00:00+08:00');

test('第一次使用：從導覽到閃卡走一遍', async ({ page }) => {
  test.setTimeout(60000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.clock.setFixedTime(NOW);
  await page.goto('/');

  // 導覽三步
  const tour = page.getByRole('dialog', { name: '新手導覽' });
  await expect(tour).toBeVisible();
  await tour.getByRole('button', { name: '下一步' }).click();
  await tour.getByRole('button', { name: '下一步' }).click();
  await tour.getByRole('button', { name: '開始使用' }).click();

  // 選角色：蕭邦（第一幕沒有戲）
  const picker = page.getByRole('dialog');
  await expect(picker).toContainText('你是哪個角色');
  await picker.getByRole('checkbox', { name: /蕭邦/ }).check();
  await picker.getByRole('button', { name: '完成' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.locator('#app')).toContainText('你的角色：蕭邦');

  // 繼續看劇本 → 直接到他第一次出場的第二幕
  const cta = page.getByRole('link', { name: /繼續看劇本/ });
  await expect(cta).toContainText('第二幕');
  await cta.click();
  await expect(page).toHaveTitle(/第二幕/);
  const mine = page.locator('.line.mine');
  expect(await mine.count()).toBeGreaterThan(0);

  // 第一次進劇本頁會有提示，關掉或略過都不能擋住操作
  await page.getByRole('button', { name: /遮住我的台詞/ }).click();
  const say = page.locator('.line.mine .say.covered').first();
  await say.scrollIntoViewIfNeeded();
  await expect(say).toHaveAttribute('aria-expanded', 'false');
  await say.click();
  await expect(say).toHaveAttribute('aria-expanded', 'true');
  const chk = say.locator('xpath=..').locator('[data-chk]');
  await chk.click();
  await expect(chk).toHaveAttribute('aria-pressed', 'true');

  // 閃卡
  await page.goto('/#/cards');
  await page.getByRole('button', { name: /開始練習/ }).click();
  await page.getByRole('button', { name: '看答案' }).first().click();
  await page.getByRole('button', { name: /記得/ }).click();
  await expect(page.locator('#app')).toContainText(/2\//);

  // 行程和列印頁打得開
  await page.goto('/#/schedule');
  await expect(page.locator('h1')).toContainText('行程');
  await page.goto('/#/print');
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#nav')).toBeHidden();
  await page.emulateMedia({ media: 'screen' });

  expect(errors, errors.join('\n')).toEqual([]);
});

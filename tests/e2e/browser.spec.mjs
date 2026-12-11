// 真瀏覽器的檢查（Chrome 和 Safari 的 WebKit 引擎）：jsdom 沒有排版和顏色，這些只能在這裡驗。
// - axe 完整規則（含色彩對比）
// - 點擊目標至少 24×24（WCAG 2.5.8，含間距例外）
// - Tab 走一遍：每個焦點都看得到外框、沒有被固定的頂端列或底部選單整個蓋住（WCAG 2.4.7、2.4.11）
// - 320px 小手機不會有東西超出畫面
// - 離線：裝好 service worker 後斷網重新整理還能看劇本（只在 Chrome 跑）
// - 減少動態效果
import { test, expect } from '@playwright/test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const AXE = require.resolve('axe-core/axe.min.js');
const NOW = new Date('2026-12-11T16:00:00+08:00');
const base = { ver: 2, onboarded: 1, tipsSeen: { read: 1, cards: 1, roles: 1, schedule: 1 } };

// 先到同網域但不會執行網站程式的檔案寫好 localStorage，再打開要測的頁面
async function open(page, hash, extra = {}) {
  await page.clock.setFixedTime(NOW);
  await page.goto('/icons/icon.svg');
  await page.evaluate(s => localStorage.setItem('xmas-play-v1', s), JSON.stringify({ ...base, ...extra }));
  await page.goto('/' + hash);
  await page.locator('#nav a').first().waitFor();
}

async function axe(page) {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async () => {
    const r = await window.axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } });
    return r.violations.map(v => `${v.id}（${v.nodes.length} 處）：${v.nodes.slice(0, 3).map(n => n.target.join(' ') + ' ' + (n.failureSummary || '').split('\n').slice(1, 2).join('')).join('｜')}`);
  });
}

// 太小又離別的目標太近的點擊目標
function smallTargets(page) {
  return page.evaluate(() => {
    const sel = 'button, a[href], input:not([type=hidden]), select, textarea, summary, [role=button], [role=switch], [role=tab], [tabindex="0"]';
    const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && !el.closest('[inert],[hidden]'); };
    const els = [...document.querySelectorAll(sel)].filter(vis);
    const rects = els.map(e => e.getBoundingClientRect());
    const out = [];
    els.forEach((el, i) => {
      let r = rects[i];
      // 包在 <label> 裡的核取方塊：整個標籤都可以按，用標籤的大小算
      const lab = el.tagName === 'INPUT' && (el.closest('label') || (el.id && document.querySelector(`label[for="${el.id}"]`)));
      if (lab) r = lab.getBoundingClientRect();
      if (r.width >= 24 && r.height >= 24) return;
      // 句子裡的文字連結是例外
      if (el.tagName === 'A' && el.parentElement && /\S/.test([...el.parentElement.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent).join(''))) return;
      // 間距例外：以目標中心畫 24px 的圓，不碰到別的目標（或別的目標的圓）就算過
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const clash = rects.some((o, j) => {
        if (j === i || els[j].contains(el) || el.contains(els[j])) return false;
        const ox = o.left + o.width / 2, oy = o.top + o.height / 2;
        const oSmall = o.width < 24 || o.height < 24;
        if (oSmall) return Math.hypot(cx - ox, cy - oy) < 24;
        const dx = Math.max(o.left - cx, 0, cx - o.right), dy = Math.max(o.top - cy, 0, cy - o.bottom);
        return Math.hypot(dx, dy) < 12;
      });
      if (clash) out.push(`${el.tagName.toLowerCase()}${el.className ? '.' + String(el.className).split(' ').join('.') : ''} 「${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 12)}」 ${Math.round(r.width)}×${Math.round(r.height)}`);
    });
    return out;
  });
}

const ROUTES = [['#/', {}], ['#/', { roles: ['xiaobang'] }], ['#/read/1', { roles: ['kefan'] }], ['#/read/1', { roles: ['kefan'], cover: true }],
  ['#/schedule', { roles: ['kefan'], showPast: true }], ['#/roles', { roles: ['kefan'] }], ['#/cards', { roles: ['kefan'] }], ['#/more', {}], ['#/crew', {}],
  ['#/settings', { roles: ['kefan'] }], ['#/help', {}], ['#/print', { roles: ['kefan'] }]];

for (const theme of ['light', 'dark']) {
  test(`axe 完整規則與點擊目標（${theme === 'dark' ? '深色' : '淺色'}）`, async ({ page }) => {
    test.setTimeout(90000);
    const problems = [];
    for (const [hash, extra] of ROUTES) {
      await open(page, hash, { ...extra, theme });
        for (const v of await axe(page)) problems.push(`${hash} ${JSON.stringify(extra)} ${v}`);
      for (const s of await smallTargets(page)) problems.push(`${hash} 點擊目標太小：${s}`);
    }
    expect(problems, problems.join('\n')).toEqual([]);
  });
}

test('對話框裡也通過 axe（搜尋、場景目錄、字體、更多選項、選角色）', async ({ page }) => {
  test.setTimeout(60000);
  const problems = [];
  for (const [hash, opener] of [['#/read/1', '[data-do=search]'], ['#/read/1', '[data-do=scenes]'], ['#/read/1', '[data-do=fontsheet]'], ['#/read/1', '[data-do=opts]'], ['#/', '[data-do=pick]']]) {
    await open(page, hash, { roles: ['kefan'] });
    const btn = page.locator(opener).filter({ visible: true }).first();
    // 電腦版的場景目錄直接放在左邊，沒有按鈕；其他按鈕一定要有
    if (!(await btn.count())) { if (opener !== '[data-do=scenes]') problems.push(`${hash} 找不到看得到的 ${opener}`); continue; }
    await btn.click({ timeout: 5000 });
    await page.locator('#overlay [role=dialog]').waitFor();
    for (const v of await axe(page)) problems.push(`${hash} ${opener} ${v}`);
    for (const s of await smallTargets(page)) problems.push(`${hash} ${opener} 點擊目標太小：${s}`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

test('Tab 走一遍劇本頁：焦點外框看得到，也沒有被頂端列或底部選單蓋住', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit 預設 Tab 不會停在連結（Safari 要開「按 Tab 鍵反白」），結果不代表使用者');
  await open(page, '#/read/1', { roles: ['kefan'], cover: true });
  // 先捲到中間，讓頂端列進入收起狀態，再往下 Tab
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 3));
  await page.waitForTimeout(300);
  const problems = [];
  for (let i = 0; i < 60; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const b = el.getBoundingClientRect(), s = getComputedStyle(el);
      const name = `${el.tagName.toLowerCase()}「${(el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 14)}」`;
      const ring = (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || (s.boxShadow && s.boxShadow !== 'none');
      const pts = [[0.5, 0.5], [0.1, 0.1], [0.9, 0.1], [0.1, 0.9], [0.9, 0.9]].map(([x, y]) => [b.left + b.width * x, b.top + b.height * y]);
      const seen = pts.some(([x, y]) => { if (x < 0 || y < 0 || x > innerWidth || y > innerHeight) return false; const t = document.elementFromPoint(x, y); return t && (t === el || el.contains(t) || t.contains(el)); });
      return { name, ring, seen };
    });
    if (!r) continue;
    if (!r.ring) problems.push(`${r.name} 沒有焦點外框`);
    if (!r.seen) problems.push(`${r.name} 被蓋住或在畫面外`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

test('320px 寬的小手機：沒有東西超出畫面', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const problems = [];
  for (const [hash, extra] of ROUTES) {
    await open(page, hash, extra);
    const over = await page.evaluate(() => {
      const W = document.documentElement.clientWidth, out = [];
      if (document.documentElement.scrollWidth > W) out.push(`整頁寬 ${document.documentElement.scrollWidth}`);
      for (const el of document.querySelectorAll('#app *, #nav *')) {
        const r = el.getBoundingClientRect();
        if (r.width && r.right > W + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('.tabs, .rrow, [style*="overflow"]')) out.push(`${el.tagName.toLowerCase()}.${el.className} 右邊到 ${Math.round(r.right)}`);
        // 文字被截掉（按鈕或標籤裡放不下）
        if ((el.tagName === 'BUTTON' || el.tagName === 'A') && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === 'hidden') out.push(`${el.tagName.toLowerCase()}「${el.textContent.trim().slice(0, 10)}」文字被截掉`);
      }
      return out.slice(0, 8);
    });
    for (const o of over) problems.push(`${hash} ${o}`);
  }
  expect(problems, problems.join('\n')).toEqual([]);
});

test('減少動態效果：不平滑捲動、沒有長動畫', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await open(page, '#/read/1', { roles: ['kefan'] });
  const r = await page.evaluate(() => {
    const long = [...document.querySelectorAll('*')].filter(el => {
      const s = getComputedStyle(el);
      const ms = v => Math.max(...v.split(',').map(x => parseFloat(x) * (x.trim().endsWith('ms') ? 1 : 1000)));
      return ms(s.transitionDuration) > 100 || (s.animationName !== 'none' && ms(s.animationDuration) > 100);
    }).slice(0, 5).map(el => el.tagName.toLowerCase() + '.' + el.className);
    return { smooth: getComputedStyle(document.documentElement).scrollBehavior, long };
  });
  expect(r.smooth).not.toBe('smooth');
  expect(r.long).toEqual([]);
});

test.describe('離線', () => {
  test.use({ serviceWorkers: 'allow' });
  test('裝好之後斷網，重新整理還能看劇本和行程', async ({ page, context, browserName }) => {
    test.skip(browserName !== 'chromium', 'Playwright 只在 Chromium 支援攔截 service worker 的離線模式');
    await open(page, '#/', { roles: ['kefan'] });
    await page.evaluate(async () => { await navigator.serviceWorker.ready; });
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await context.setOffline(true);
    await page.goto('/#/read/2');
    await page.locator('.line').first().waitFor({ timeout: 5000 });
    expect(await page.locator('.line').count()).toBeGreaterThan(50);
    await page.goto('/#/schedule');
    await expect(page.locator('h1')).toContainText('行程');
    await context.setOffline(false);
  });
});

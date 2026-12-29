'use strict';
// 手機設在別的時區（例如人在洛杉磯或東京）時，行程還是照台灣時間：日期、星期、「今天／明天」、行事曆檔都一樣。
// node --test 每個檔案各自一個行程，所以這裡改時區不會影響其他測試。
process.env.TZ = 'America/Los_Angeles';
const test = require('node:test');
const assert = require('node:assert');
let H = null, why = '';
try { require.resolve('jsdom'); require.resolve('axe-core'); H = require('./helpers/load-app.cjs'); } catch (e) { why = '需要先安裝 jsdom 和 axe-core（npm install）'; }
const t = (name, fn) => test(name, { skip: H ? false : why }, fn);

t('洛杉磯時區：12/22 台灣晚上 18:30 還是顯示 12/22 週二、就是今天', async () => {
  const app = await H.loadApp({ hash: '#/', state: { roles: ['xiaobang'] }, now: '2026-12-22T18:30:00+08:00' });
  assert.match(app.$('.next-date').textContent, /^12\/22週二 13:00/);
  assert.match(app.$('#app').textContent, /就是今天/);
  app.close();
});

t('洛杉磯時區：行程頁的日期、星期和「今天」照台灣時間', async () => {
  const app = await H.loadApp({ hash: '#/schedule', state: { roles: ['xiaobang'] }, now: '2026-12-24T09:00:00+08:00' });
  const today = app.$('.ev.today');
  assert.ok(today, '沒有標出今天');
  assert.match(today.querySelector('.d').textContent, /^24週四$/);
  assert.match(today.textContent, /正式演出/);
  app.close();
});

t('洛杉磯時區：行事曆檔的 12/24 演出是台灣 19:30（UTC 11:30）', async () => {
  const app = await H.loadApp({ hash: '#/schedule', state: {}, now: '2026-12-11T16:00:00+08:00' });
  let blob = null;
  app.window.URL.createObjectURL = b => { blob = b; return 'blob:x'; };
  app.window.URL.revokeObjectURL = () => {};
  app.window.HTMLAnchorElement.prototype.click = function () {};
  app.click(app.$('[data-do=ics]'));
  const txt = (await blob.text()).replace(/\r\n /g, '');
  assert.match(txt, /DTSTART:20261224T113000Z\r\nDTEND:20261224T140000Z\r\nSUMMARY:聖誕劇｜正式演出：矽谷場｜正式演出/);
  app.close();
});

t('丟本、演出前後的邊界：12/24 23:00 顯示 12/25；12/25 17:30 之後顯示全部結束', async () => {
  for (const [now, want] of [['2026-12-24T22:29:00+08:00', /^12\/24/], ['2026-12-24T23:00:00+08:00', /^12\/25/], ['2026-12-25T16:59:00+08:00', /^12\/25/]]) {
    const app = await H.loadApp({ hash: '#/', state: { roles: ['xiaobang'] }, now });
    assert.match(app.$('.next-date').textContent, want, now);
    app.close();
  }
  const app = await H.loadApp({ hash: '#/', state: { roles: ['xiaobang'] }, now: '2026-12-25T17:30:00+08:00' });
  assert.match(app.$('#app').textContent, /所有行程都結束了/);
  app.close();
});

'use strict';
/* 在 jsdom 裡實際操作劇本網站：路由、選角色、鍵盤操作、對話框、閃卡、備份、朗讀，並用 axe-core 檢查 WCAG 2.2 A/AA。
   需要 devDependencies：jsdom、axe-core。沒安裝時整組跳過（會印出原因），不會假裝通過。 */
const test = require('node:test');
const assert = require('node:assert/strict');

let H = null, why = '';
try { require.resolve('jsdom'); require.resolve('axe-core'); H = require('./helpers/load-app.cjs'); } catch (e) { why = '需要先安裝 jsdom 和 axe-core（npm install）'; }
const t = (name, fn) => test(name, { skip: H ? false : why }, fn);
const NOW = '2026-12-11T16:00:00+08:00';
const ROUTES = ['#/', '#/read/1', '#/read/2', '#/read/3', '#/schedule', '#/more', '#/roles', '#/crew', '#/settings', '#/cards', '#/print', '#/help'];
const fmt = v => v.map(x => `${x.id}: ${x.help}（${x.nodes.length} 處，例如 ${x.nodes[0].target.join(' ')}）`).join('\n');

for (const [label, state, width] of [
  ['手機、還沒選角色', {}, 390],
  ['手機、選了蕭邦、遮住台詞', { roles: ['xiaobang'], cover: true, onlyMine: true }, 390],
  ['電腦、選了若心、深色', { roles: ['ruoxin'], theme: 'dark', showPast: true }, 1280],
]) {
  t(`每一頁都能打開、沒有錯誤、通過 axe（${label}）`, async () => {
    for (const r of ROUTES) {
      const app = await H.loadApp({ hash: r, state, width, now: NOW });
      try {
        assert.equal(app.errors.length, 0, `${r} 有錯誤：${app.errors.join(', ')}`);
        assert.ok(app.$('#app').children.length > 0, `${r} 是空白的`);
        assert.ok(app.$('#app h1'), `${r} 沒有頁面標題（h1）`);
        assert.match(app.document.title, /聖誕劇劇本/);
        const v = await H.axe(app);
        assert.equal(v.length, 0, `${r} 無障礙問題：\n${fmt(v)}`);
      } finally { app.close(); }
    }
  });
}

t('第一次打開：導覽是對話框、焦點在裡面、Esc 關閉後接著選角色', async () => {
  const app = await H.loadApp({ hash: '#/', now: NOW });
  await app.tick(350);
  const dlg = app.$('#overlay [role=dialog]');
  assert.ok(dlg, '沒有出現導覽');
  assert.equal(dlg.getAttribute('aria-modal'), 'true');
  assert.ok(dlg.contains(app.document.activeElement), '焦點不在導覽裡');
  assert.match(app.$('#tourstep').textContent, /第 1 步，共 3 步/);
  app.click(app.$('[data-tour=next]'));
  assert.match(app.$('#tourstep').textContent, /第 2 步/);
  app.key('Escape');
  await app.tick();
  const picker = app.$('#overlay [role=dialog]');
  assert.ok(picker && /你是哪個角色/.test(picker.textContent), '略過導覽後沒有請使用者選角色');
  assert.equal(JSON.parse(app.window.localStorage.getItem('xmas-play-v1')).onboarded, 1);
  assert.equal((await H.axe(app)).length, 0);
  app.close();
});

t('選角色：勾選蕭邦後，劇本裡蕭邦的台詞被標出來', async () => {
  const app = await H.loadApp({ hash: '#/', state: {}, now: NOW });
  app.click(app.$('[data-do=pick]'));
  const box = app.$('#overlay input[value=xiaobang]');
  box.checked = true;
  app.click(app.$('[data-do=saveRoles]'));
  assert.ok(app.$('#overlay').hidden, '完成後對話框沒有關');
  assert.match(app.$('.who-me').textContent, /蕭邦/);
  // 蕭邦第一幕沒有戲：還沒開始看時，「繼續看劇本」要帶到第二幕
  assert.match(app.$('.cta1 a').textContent, /第二幕/);
  app.click(app.$('.cta1 a')); await app.go(app.$('.cta1 a').getAttribute('href'));
  assert.match(app.$('.tabs a[aria-current=page]').textContent, /第二幕/);
  const mine = app.$$('.line.mine');
  assert.ok(mine.length > 0, '沒有標出蕭邦的台詞');
  assert.ok(mine.every(l => /蕭邦/.test(l.querySelector('.who').textContent)));
  app.close();
});

t('首頁：下一次排練是全劇時顯示「全劇」（和行程頁一致）', async () => {
  const app = await H.loadApp({ hash: '#/', state: { roles: ['xiaobang'] }, now: NOW });
  assert.match(app.$('.card').textContent, /第二十三次排練/);
  assert.match(app.$('.card').textContent, /全劇/);
  assert.doesNotMatch(app.$('.card').textContent, /第一幕、第二幕、第三幕/);
  app.close();
});

t('換頁：標題跟著變、焦點移到新頁面的標題', async () => {
  const app = await H.loadApp({ hash: '#/', state: { roles: ['xiaobang'] }, now: NOW });
  await app.go('#/schedule');
  assert.equal(app.document.title, '排練行程｜2026 聖誕劇劇本');
  assert.equal(app.document.activeElement, app.$('#app h1'));
  assert.equal(app.$('#nav a[aria-current=page]').textContent, '行程');
  app.close();
});

t('劇本頁鍵盤：空白鍵往下一句；焦點在按鈕上時空白鍵交給按鈕', async () => {
  const app = await H.loadApp({ hash: '#/read/1', state: { roles: ['kefan'] }, now: NOW });
  assert.equal(app.document.title, '劇本・第一幕｜2026 聖誕劇劇本');
  app.key(' ', app.document.body);
  assert.ok(app.$('.line.cursor'), '空白鍵沒有標出目前這句');
  const first = app.$('.line.cursor').dataset.id;
  app.key('ArrowDown', app.document.body);
  assert.notEqual(app.$('.line.cursor').dataset.id, first, '方向鍵沒有往下');
  const btn = app.$('[data-do=search]'); btn.focus();
  const before = app.$('.line.cursor').dataset.id;
  const ev = new app.window.KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true });
  btn.dispatchEvent(ev);
  assert.equal(ev.defaultPrevented, false, '空白鍵被搶走，按鈕按不下去');
  assert.equal(app.$('.line.cursor').dataset.id, before);
  app.close();
});

t('背台詞：遮住的台詞可以用鍵盤翻開，狀態會告訴螢幕閱讀器', async () => {
  const app = await H.loadApp({ hash: '#/read/1', state: { roles: ['kefan'], cover: true }, now: NOW });
  const say = app.$('.say.covered');
  assert.ok(say, '沒有遮住的台詞');
  assert.equal(say.getAttribute('role'), 'button');
  assert.equal(say.getAttribute('tabindex'), '0');
  assert.equal(say.getAttribute('aria-expanded'), 'false');
  // 不用 aria-label：它會蓋掉內容，翻開後螢幕閱讀器念不到台詞（也違反 WCAG 2.5.3 名稱要包含看得到的字）
  assert.equal(say.getAttribute('aria-label'), null);
  assert.match(say.querySelector('.covst').textContent, /已遮住/);
  say.focus(); app.key('Enter', say);
  assert.ok(say.classList.contains('revealed'), 'Enter 沒有翻開台詞');
  assert.equal(say.getAttribute('aria-expanded'), 'true');
  assert.match(say.querySelector('.covst').textContent, /再遮住/);
  const chk = say.closest('.line').querySelector('[data-chk]');
  assert.equal(chk.getAttribute('aria-pressed'), 'false');
  app.click(chk);
  assert.equal(chk.getAttribute('aria-pressed'), 'true');
  app.close();
});

t('對話框：搜尋打開後焦點在輸入框、Tab 不跑出去、Esc 關閉並回到搜尋按鈕', async () => {
  const app = await H.loadApp({ hash: '#/read/1', state: { roles: ['kefan'] }, now: NOW });
  const btn = app.$('[data-do=search]'); btn.focus(); app.click(btn);
  const q = app.$('#q');
  assert.equal(app.document.activeElement, q);
  assert.equal(q.getAttribute('aria-label'), '搜尋台詞、角色');
  q.value = '郵輪'; q.dispatchEvent(new app.window.Event('input'));
  assert.ok(app.$$('.hit').length > 0, '搜尋沒有結果');
  assert.match(app.$('#hitcount').textContent, /找到 \d+ 筆/);
  const hits = app.$$('#overlay .hit'); hits[hits.length - 1].focus();
  app.key('Tab'); assert.ok(app.$('#overlay').contains(app.document.activeElement), 'Tab 跑出對話框');
  app.key('Escape');
  assert.ok(app.$('#overlay').hidden);
  assert.equal(app.document.activeElement, app.$('[data-do=search]'), '關閉後焦點沒有回到搜尋按鈕');
  app.close();
});

t('搜尋結果：點了會跳到那一句，同一句再點一次也會跳', async () => {
  const app = await H.loadApp({ hash: '#/read/2', state: { roles: ['kefan'] }, now: NOW });
  app.click(app.$('[data-do=search]'));
  const q = app.$('#q'); q.value = '郵輪'; q.dispatchEvent(new app.window.Event('input'));
  const hit = app.$('.hit'), href = hit.getAttribute('href');
  app.click(hit); await app.tick();
  assert.equal(app.window.location.hash, href);
  assert.ok(app.$('#overlay').hidden);
  assert.ok(app.$('.line.cursor'), '沒有標出搜尋到的那一句');
  const id = app.$('.line.cursor').dataset.id;
  app.key('ArrowDown', app.document.body); // 移開
  app.click(app.$('[data-do=search]'));
  const q2 = app.$('#q'); q2.value = '郵輪'; q2.dispatchEvent(new app.window.Event('input'));
  app.click(app.$('.hit')); await app.tick();
  assert.equal(app.$('.line.cursor').dataset.id, id, '同一個搜尋結果第二次點沒有跳回去');
  app.close();
});

t('選項開關：切換後焦點留在同一個按鈕、狀態有 aria-pressed', async () => {
  const app = await H.loadApp({ hash: '#/read/1', state: { roles: ['kefan'] }, now: NOW });
  const b = app.$('[data-opt=onlyMine]'); b.focus(); app.click(b);
  const nb = app.$('[data-opt=onlyMine]');
  assert.equal(nb.getAttribute('aria-pressed'), 'true');
  assert.equal(app.document.activeElement, nb, '重繪後焦點掉了');
  // 更多選項裡的開關
  app.click(app.$('[data-do=opts]'));
  const sw = app.$('#overlay [data-opt=cover]');
  assert.equal(sw.getAttribute('role'), 'switch');
  assert.equal(app.document.getElementById(sw.getAttribute('aria-labelledby')).textContent, '遮住我的台詞');
  sw.focus(); app.click(sw);
  const sw2 = app.$('#overlay [data-opt=cover]');
  assert.equal(sw2.getAttribute('aria-checked'), 'true');
  assert.equal(app.document.activeElement, sw2, '對話框裡切換開關後焦點掉了');
  app.close();
});

t('設定頁：開關、滑桿、下拉選單都有名稱，切換深色會套用', async () => {
  const app = await H.loadApp({ hash: '#/settings', state: { roles: ['kefan'] }, now: NOW });
  for (const sw of app.$$('[role=switch]')) assert.ok(app.document.getElementById(sw.getAttribute('aria-labelledby')).textContent.trim());
  const sel = app.$('#set-theme'); sel.value = 'dark'; sel.dispatchEvent(new app.window.Event('input', { bubbles: true }));
  assert.equal(app.document.documentElement.dataset.theme, 'dark');
  const r = app.$('#set-font'); r.value = '24'; r.dispatchEvent(new app.window.Event('input', { bubbles: true }));
  assert.equal(app.document.documentElement.style.getPropertyValue('--fs'), '24px');
  assert.equal(r.getAttribute('aria-valuetext'), '24 像素');
  app.close();
});

t('閃卡：開始、看答案、記得／忘了、練完會統計', async () => {
  const app = await H.loadApp({ hash: '#/cards', state: { roles: ['xiaobang'], cards: { scope: 2, deck: 'all', shuffle: false } }, now: NOW });
  const start = app.$('[data-fc=start]');
  const n = +start.textContent.match(/(\d+) 張/)[1];
  app.click(start);
  for (let i = 0; i < n; i++) {
    app.click(app.$('button[data-fc=reveal]'));
    app.click(app.$(i % 2 ? '[data-fc=bad]' : '[data-fc=ok]'));
  }
  assert.match(app.$('#app').textContent, /練習完成/);
  assert.match(app.$('#app').textContent, new RegExp(`記得 ${Math.ceil(n / 2)} 句`));
  app.close();
});

t('行程：匯出的 .ics 每場排練都有，演出排在最後', async () => {
  const app = await H.loadApp({ hash: '#/schedule', state: {}, now: NOW });
  let blob = null;
  app.window.URL.createObjectURL = b => { blob = b; return 'blob:x'; };
  app.window.URL.revokeObjectURL = () => {};
  app.window.HTMLAnchorElement.prototype.click = function () {};
  app.click(app.$('[data-do=ics]'));
  const raw = await blob.text();
  for (const line of raw.split('\r\n')) assert.ok(Buffer.byteLength(line) <= 75, `太長：${line}`);
  const txt = raw.replace(/\r\n /g, ''); // 把折行接回來再比對
  const evs = JSON.parse(H.read('data/schedule.json')).events;
  const n = evs.reduce((s, e) => s + (e.parts ? e.parts.length : 1), 0);
  assert.equal((txt.match(/BEGIN:VEVENT/g) || []).length, n);
  const uids = txt.match(/UID:[^\r\n]+/g);
  assert.equal(new Set(uids).size, uids.length, 'UID 重複');
  assert.match(txt, /SUMMARY:聖誕劇｜正式演出/);
  // 12/24 下午集合、晚上 19:30 演出，要分成兩筆，晚上那筆是演出時間
  assert.match(txt, /DTSTART:20261224T050000Z\r\nDTEND:20261224T113000Z\r\nSUMMARY:聖誕劇｜正式演出：矽谷場｜集合服化/);
  assert.match(txt, /DTSTART:20261224T113000Z\r\nDTEND:20261224T140000Z\r\nSUMMARY:聖誕劇｜正式演出：矽谷場｜正式演出/);
  // 12/22 晚上兩次總彩各一筆
  assert.match(txt, /DTSTART:20261222T090000Z\r\nDTEND:20261222T113000Z\r\nSUMMARY:聖誕劇｜[^\r]*總彩（第一次）/);
  assert.match(txt, /DTSTART:20261222T113000Z\r\nDTEND:20261222T133000Z\r\nSUMMARY:聖誕劇｜[^\r]*總彩（第二次）/);
  assert.doesNotMatch(txt, /一小時後排練\r\n[\s\S]*?SUMMARY:聖誕劇｜正式演出/);
  assert.ok(txt.startsWith('BEGIN:VCALENDAR') && txt.trim().endsWith('END:VCALENDAR'));
  assert.match(txt, /DTSTAMP:\d{8}T\d{6}Z/);
  app.close();
});

t('備份：匯出再匯入，角色和筆記都回來；同一個檔案可以再匯入一次', async () => {
  const app = await H.loadApp({ hash: '#/settings', state: { roles: ['kefan'], notes: { 'a1-7805c8': '這裡停一拍' } }, now: NOW });
  let blob = null;
  app.window.URL.createObjectURL = b => { blob = b; return 'blob:x'; };
  app.window.URL.revokeObjectURL = () => {};
  app.window.HTMLAnchorElement.prototype.click = function () {};
  app.click(app.$('[data-do=export]'));
  const txt = await blob.text();
  app.window.localStorage.clear();
  const app2 = await H.loadApp({ hash: '#/settings', state: {}, now: NOW });
  const input = app2.$('#importfile');
  const file = new app2.window.File([txt], 'backup.json', { type: 'application/json' });
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  input.dispatchEvent(new app2.window.Event('change', { bubbles: true }));
  await app2.tick(50);
  const S = JSON.parse(app2.window.localStorage.getItem('xmas-play-v1'));
  assert.deepEqual(S.roles, ['kefan']);
  assert.equal(S.notes['a1-7805c8'], '這裡停一拍');
  assert.equal(input.value, '', '匯入後沒有清掉選擇，同一個檔案不能再匯入');
  app.close(); app2.close();
});

t('筆記：存了之後顯示在台詞下面，焦點回到那句的筆記按鈕', async () => {
  const app = await H.loadApp({ hash: '#/read/1', state: { roles: ['kefan'] }, now: NOW });
  const nb = app.$('.line.mine .nb'); const id = nb.dataset.note; nb.focus(); app.click(nb);
  assert.ok(app.$('#overlay [role=dialog]'));
  app.$('#notetxt').value = '轉身看若心';
  app.click(app.$('[data-do=saveNote]'));
  assert.match(app.$(`.line[data-id="${id}"] .note-box`).textContent, /轉身看若心/);
  assert.equal(app.document.activeElement, app.$(`[data-note="${id}"]`), '存完筆記焦點沒有回到筆記按鈕');
  app.close();
});

t('朗讀：遮住台詞時，念別人的台詞，輪到自己會停下來等', async () => {
  const app = await H.loadApp({ hash: '#/read/1', state: { roles: ['ruoxin'], cover: true, tts: { mine: 'pause', narr: false, name: false } }, now: NOW, tts: true });
  app.click(app.$('#ttsbtn'));
  for (let i = 0; i < 40 && app.$('#ttsbtn').getAttribute('aria-pressed') === 'true'; i++) await app.tick(20);
  assert.ok(app.window.__spoken.length > 0, '沒有念任何台詞');
  assert.ok(app.$('.line.cursor').dataset.mine, '沒有停在自己的台詞');
  assert.equal(app.$('#ttsbtn').getAttribute('aria-pressed'), 'false');
  app.close();
});

t('按返回鍵換頁時，開著的選單會收起來，頁面不會被卡住', async () => {
  const app = await H.loadApp({ hash: '#/read/1', state: { roles: ['kefan'] }, now: NOW });
  app.click(app.$('[data-do=scenes]'));
  assert.equal(app.$('#overlay').hidden, false);
  await app.go('#/schedule');
  assert.ok(app.$('#overlay').hidden, '換頁後選單還開著');
  assert.equal(app.$('#app').inert, false);
  assert.equal(app.document.activeElement, app.$('#app h1'));
  app.close();
});

t('首頁：12/22 晚上還在總彩時，「下一次」仍是 12/22；12/24 演出中仍是 12/24', async () => {
  for (const [now, want] of [['2026-12-22T18:30:00+08:00', '12/22'], ['2026-12-22T22:00:00+08:00', '12/22'], ['2026-12-22T22:45:00+08:00', '12/23'], ['2026-12-24T20:00:00+08:00', '12/24']]) {
    const app = await H.loadApp({ hash: '#/', state: { roles: ['xiaobang'] }, now });
    assert.match(app.$('.next-date').textContent, new RegExp('^' + want), `${now} 應該顯示 ${want}`);
    app.close();
  }
  const app = await H.loadApp({ hash: '#/schedule', state: { roles: ['xiaobang'] }, now: '2026-12-22T18:30:00+08:00' });
  assert.ok([...app.document.querySelectorAll('.ev:not(.past) h3')].some(h => /總綵排/.test(h.textContent)), '行程頁把正在進行的總彩當成已過');
  app.close();
});

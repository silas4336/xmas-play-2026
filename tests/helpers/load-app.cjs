'use strict';
// 劇組在台灣，網站用手機的當地時間算行程；測試固定用台北時間，不管跑測試的電腦在哪個時區
process.env.TZ = 'Asia/Taipei';
/* 在 jsdom 裡載入整個劇本網站（index.html + app.js + data/*.json），給 DOM 測試用。
   用到 devDependencies 的 jsdom、axe-core（npm ci 會裝好）。 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');

const ROOT = path.join(__dirname, '..', '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

/**
 * @param {object} o
 * @param {object} [o.state] 預先放進 localStorage 的設定（會和預設值合併）
 * @param {string} [o.hash] 開啟時的網址 hash
 * @param {number} [o.width] 視窗寬度（影響 matchMedia）
 * @param {string} [o.now] 假裝現在的時間（ISO 字串）
 * @param {boolean} [o.tts] 模擬瀏覽器支援語音朗讀
 */
async function loadApp(o = {}) {
  const width = o.width || 390;
  const dom = new JSDOM(read('index.html'), {
    url: 'https://example.test/xmas-play-2026/' + (o.hash || ''),
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  const w = dom.window;
  Object.defineProperty(w, 'innerWidth', { value: width, configurable: true });
  w.matchMedia = q => {
    const m = /min-width:\s*(\d+)px/.exec(q);
    const max = /max-width:\s*(\d+)px/.exec(q);
    let matches = false;
    if (m) matches = width >= +m[1];
    else if (max) matches = width <= +max[1];
    else if (/prefers-reduced-motion/.test(q)) matches = !!o.reducedMotion;
    return { matches, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} };
  };
  w.scrollTo = () => {};
  w.Element.prototype.scrollIntoView = function () { w.__scrolledTo = this; };
  w.HTMLElement.prototype.focus = (orig => function (...a) { return orig.apply(this, a); })(w.HTMLElement.prototype.focus);
  if (!w.CSS) w.CSS = {};
  if (!w.CSS.escape) w.CSS.escape = s => String(s).replace(/[^a-zA-Z0-9_-]/g, c => '\\' + c);
  w.fetch = async url => {
    const rel = String(url).replace(/^.*xmas-play-2026\//, '').replace(/^\.?\//, '').split('?')[0];
    const body = read(rel);
    return { ok: true, status: 200, json: async () => JSON.parse(body), text: async () => body };
  };
  if (o.tts) {
    const spoken = [];
    w.SpeechSynthesisUtterance = function (t) { this.text = t; };
    w.speechSynthesis = {
      speak(u) { spoken.push(u.text); setTimeout(() => u.onend && u.onend(), 0); },
      cancel() {}, getVoices: () => [], addEventListener() {},
    };
    w.__spoken = spoken;
  }
  if (o.now) {
    const fixed = new w.Date(o.now).getTime();
    const RealDate = w.Date;
    class FakeDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(fixed); } static now() { return fixed; } }
    w.Date = FakeDate;
  }
  if (o.state) w.localStorage.setItem('xmas-play-v1', JSON.stringify({ ver: 2, onboarded: 1, ...o.state }));
  const errors = [];
  w.addEventListener('error', e => errors.push(e.error || e.message));
  w.eval(read('app.js'));
  // 等資料載入、第一次畫面完成
  for (let i = 0; i < 50 && !w.document.querySelector('#nav a'); i++) await new Promise(r => setTimeout(r, 10));
  const go = async hash => { w.location.hash = hash; await new Promise(r => setTimeout(r, 20)); };
  const click = el => el.dispatchEvent(new w.MouseEvent('click', { bubbles: true }));
  const key = (k, el = w.document.activeElement || w.document.body) => el.dispatchEvent(new w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
  const tick = (ms = 20) => new Promise(r => setTimeout(r, ms));
  return { dom, window: w, document: w.document, $: s => w.document.querySelector(s), $$: s => [...w.document.querySelectorAll(s)], go, click, key, tick, errors, close: () => w.close() };
}

async function axe(app, opts = {}) {
  const src = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  app.window.eval(src);
  const res = await app.window.axe.run(app.document, {
    runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    rules: { 'color-contrast': { enabled: false } }, // jsdom 沒有排版，對比度另外用 tests/contrast.test.cjs 算
    ...opts,
  });
  return res.violations;
}

module.exports = { loadApp, axe, ROOT, read };

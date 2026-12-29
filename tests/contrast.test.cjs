'use strict';
/* 色彩對比（WCAG 2.2 AA）：直接讀 style.css 的顏色變數來算，不需要瀏覽器也不需要安裝套件 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'style.css'), 'utf8');

function vars(block) {
  const o = {}; for (const m of block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})/gi)) o[m[1]] = m[2]; return o;
}
const light = vars(css.match(/:root\s*\{([^}]*)\}/)[1]);
const dark = { ...light, ...vars(css.match(/:root\[data-theme="dark"\]\s*\{([^}]*)\}/)[1]) };
const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
const lum = c => { const [r, g, b] = c.map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const mix = (a, b, t) => a.map((v, i) => v * t + b[i] * (1 - t));
function hsl(h, s, l) {
  const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  return [0, 8, 4].map(n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))));
}

for (const [name, T] of [['淺色', light], ['深色', dark]]) {
  const c = k => rgb(T[k]);
  test(`${name}：一般文字至少 4.5:1`, () => {
    const pairs = [
      ['ink', 'bg'], ['ink', 'card'], ['ink', 'mine-bg'], ['ink', 'line'], ['muted', 'bg'], ['muted', 'card'], ['muted', 'mine-bg'],
      ['accent', 'bg'], ['accent', 'card'], ['accent', 'mine-bg'], ['accent-ink', 'accent'], ['good-ink', 'good'], ['good-text', 'card'],
    ];
    for (const [f, b] of pairs) { const r = ratio(c(f), c(b)); assert.ok(r >= 4.5, `${f} 在 ${b} 上只有 ${r.toFixed(2)}:1`); }
    // 被遮住台詞的提示字（底色是半透明的金色）
    const hintBg = mix(c('mine-bd'), c('mine-bg'), 0.22);
    assert.ok(ratio(c('ink'), hintBg) >= 4.5, '遮住台詞的提示字對比不足');
    // 綠色小標籤（底色是 18% 的綠）
    assert.ok(ratio(c('good-text'), mix(c('good'), c('card'), 0.18)) >= 4.5, '「已背」標籤對比不足');
  });
  test(`${name}：按鈕與圖示等介面元件至少 3:1`, () => {
    // 筆記圖示按鈕：muted 色、85% 不透明
    for (const b of ['bg', 'card', 'mine-bg']) {
      const r = ratio(mix(c('muted'), c(b), 0.85), c(b)); assert.ok(r >= 3, `筆記按鈕在 ${b} 上只有 ${r.toFixed(2)}:1`);
    }
    assert.ok(ratio(c('muted'), c('card')) >= 3, '關閉狀態的開關外框對比不足');
    assert.ok(ratio(c('good-ink'), c('good')) >= 3, '開啟狀態的開關圓鈕對比不足');
  });
}

test('角色名的顏色：所有角色在白底、自己台詞的黃底上都至少 4.5:1', () => {
  const lightness = +css.match(/color:\s*hsl\(var\(--h\)\s*55%\s*(\d+)%\)/)[1] / 100;
  const darkL = +css.match(/\.who\s*\{\s*color:\s*hsl\(var\(--h\)\s*60%\s*(\d+)%\)/)[1] / 100;
  const roles = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'data', 'script.json'), 'utf8')).roles;
  roles.forEach((r, i) => {
    const h = (i * 47) % 360; // 和 app.js 的 hue 算法一樣
    for (const b of ['card', 'mine-bg', 'bg']) {
      const lr = ratio(hsl(h, 0.55, lightness), rgb(light[b]));
      assert.ok(lr >= 4.5, `淺色：${r.name}（hue ${h}）在 ${b} 上只有 ${lr.toFixed(2)}:1`);
      const dr = ratio(hsl(h, 0.6, darkL), rgb(dark[b]));
      assert.ok(dr >= 4.5, `深色：${r.name}（hue ${h}）在 ${b} 上只有 ${dr.toFixed(2)}:1`);
    }
  });
});

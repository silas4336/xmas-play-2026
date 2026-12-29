'use strict';
/* 資料檢查：不需要安裝任何套件，`node --test tests/` 就能跑 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const json = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const script = json('data/script.json');
const schedule = json('data/schedule.json');
const crew = json('data/crew.json');

test('劇本：三幕、每句台詞 id 不重複、說話的人都在角色表裡', () => {
  assert.equal(script.acts.length, 3);
  const roleIds = new Set(script.roles.map(r => r.id));
  const ids = new Set(), sceneIds = new Set();
  for (const a of script.acts) {
    assert.ok(a.scenes.length > 0, `第${a.n}幕沒有場景`);
    for (const sc of a.scenes) {
      assert.ok(!sceneIds.has(sc.id), `場景 id 重複：${sc.id}`); sceneIds.add(sc.id);
      for (const it of sc.items) {
        assert.ok(['line', 'stage'].includes(it.t), `未知的項目類型 ${it.t}`);
        if (it.t !== 'line') { assert.ok(it.text && it.text.trim(), '空白的舞台指示'); continue; }
        assert.ok(!ids.has(it.id), `台詞 id 重複：${it.id}`); ids.add(it.id);
        assert.ok(it.who.length > 0, `${it.id} 沒有說話的人`);
        for (const w of it.who) assert.ok(roleIds.has(w), `${it.id} 的角色 ${w} 不在角色表`);
        assert.ok(it.text.trim(), `${it.id} 台詞是空的`);
      }
    }
  }
});

test('劇本：角色表的「每幕句數」和實際台詞一致', () => {
  const count = {};
  for (const a of script.acts) for (const sc of a.scenes) for (const it of sc.items) if (it.t === 'line')
    for (const w of it.who) { count[w] = count[w] || { 1: 0, 2: 0, 3: 0 }; count[w][a.n]++; }
  for (const r of script.roles) for (const n of [1, 2, 3])
    assert.equal(r.lines[n], (count[r.id] || {})[n] || 0, `${r.name} 第${n}幕句數不符`);
});

test('劇本：角色 id 不重複、分類只有 main／dance／minor', () => {
  const ids = script.roles.map(r => r.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const r of script.roles) assert.ok(['main', 'dance', 'minor'].includes(r.group), `${r.name} 分類是 ${r.group}`);
});

test('行程：日期時間格式正確、依時間排序、幕次只有 1～3', () => {
  let prev = '';
  for (const e of schedule.events) {
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/, e.title);
    assert.match(e.time, /^\d{2}:\d{2}$/, e.title);
    assert.ok(!Number.isNaN(new Date(`${e.date}T${e.time}:00`).getTime()), `${e.title} 日期無效`);
    const k = e.date + e.time;
    assert.ok(k >= prev, `${e.title} 沒有照時間排序`); prev = k;
    assert.ok(['rehearsal', 'dress', 'show'].includes(e.kind), `${e.title} 類型是 ${e.kind}`);
    for (const n of e.acts) assert.ok([1, 2, 3].includes(n), `${e.title} 幕次 ${n}`);
    assert.equal(typeof e.note, 'string');
    if (e.parts) { // 一天分好幾段：第一段要等於 time，之後照時間排序，每段都有名稱
      assert.ok(Array.isArray(e.parts) && e.parts.length >= 2, `${e.title} parts 至少兩段`);
      assert.equal(e.parts[0].time, e.time, `${e.title} 第一段應該等於 time`);
      let t0 = '';
      for (const pt of e.parts) {
        assert.match(pt.time, /^\d{2}:\d{2}$/, `${e.title} parts 時間`);
        assert.ok(pt.time > t0, `${e.title} parts 沒有照時間排序`); t0 = pt.time;
        assert.ok(typeof pt.label === 'string' && pt.label.trim(), `${e.title} parts 缺名稱`);
      }
    }
  }
  assert.ok(schedule.events.some(e => e.kind === 'show'), '行程裡沒有正式演出');
  for (const m of schedule.milestones) assert.match(m.date, /^\d{4}-\d{2}-\d{2}$/);
});

test('劇組名單：每一列都有職務和名字', () => {
  assert.ok(crew.length > 0);
  for (const c of crew) { assert.ok(c.role && c.role.trim()); assert.ok(c.names && c.names.trim()); }
});

test('離線快取：sw.js 列出的檔案都存在，manifest 的圖示也都存在', () => {
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const shell = JSON.parse(sw.match(/const SHELL = (\[[\s\S]*?\]);/)[1].replace(/'/g, '"'));
  for (const f of shell) if (f !== './') assert.ok(fs.existsSync(path.join(ROOT, f)), `sw.js 快取的 ${f} 不存在`);
  assert.match(sw, /const VERSION = 'xmas-play-v\d+'/);
  const mf = json('manifest.webmanifest');
  for (const ic of mf.icons) assert.ok(fs.existsSync(path.join(ROOT, ic.src)), `manifest 圖示 ${ic.src} 不存在`);
});

test('部署：GitHub Pages 會複製的檔案都存在', () => {
  const wf = fs.readFileSync(path.join(ROOT, '.github/workflows/pages.yml'), 'utf8');
  const line = wf.split('\n').find(l => l.includes('cp -r'));
  const files = line.replace(/.*cp -r /, '').replace(/ _site\/.*/, '').trim().split(/\s+/);
  for (const f of files) assert.ok(fs.existsSync(path.join(ROOT, f)), `部署會找不到 ${f}`);
});

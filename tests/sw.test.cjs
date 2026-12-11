'use strict';
// service worker 的快取策略：網站檔案先給快取（快），data/ 先上網拿新的（行程改了馬上看到），沒網路時都用快取。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

function load({ online = true, server = {} } = {}) {
  const store = new Map(), handlers = {};
  const cache = {
    match: async req => store.get(new URL(req.url).pathname),
    put: async (req, res) => { store.set(new URL(req.url).pathname, res); },
    addAll: async () => {},
  };
  const net = { online, calls: 0, server };
  const ctx = {
    self: { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} } },
    location: { origin: 'https://example.test' },
    caches: { open: async () => cache, keys: async () => [] },
    URL, setTimeout, Promise, Error,
    Response: { error: () => ({ type: 'error', ok: false }) },
    fetch: async req => {
      net.calls++;
      if (!net.online) throw new TypeError('Failed to fetch');
      const p = new URL(req.url).pathname;
      const body = net.server[p] || 'x';
      return { ok: true, body, clone() { return { ok: true, body }; } };
    },
  };
  ctx.self.location = ctx.location;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'), ctx);
  const get = async url => {
    let p = null;
    handlers.fetch({ request: { url, method: 'GET' }, respondWith: x => { p = x; } });
    return p ? p : 'passthrough';
  };
  return { get, store, net };
}

test('data/：有網路就拿新的，並更新快取', async () => {
  const sw = load({ server: { '/data/schedule.json': '新行程' } });
  sw.store.set('/data/schedule.json', { ok: true, body: '舊行程' });
  const r = await sw.get('https://example.test/data/schedule.json');
  assert.equal(r.body, '新行程');
  assert.equal(sw.store.get('/data/schedule.json').body, '新行程');
});

test('data/：沒網路時用快取；快取也沒有就回網路錯誤', async () => {
  const sw = load({ online: false });
  sw.store.set('/data/schedule.json', { ok: true, body: '舊行程' });
  assert.equal((await sw.get('https://example.test/data/schedule.json')).body, '舊行程');
  assert.equal((await sw.get('https://example.test/data/crew.json')).type, 'error');
});

test('網站檔案：先給快取，背景更新', async () => {
  const sw = load({ server: { '/app.js': '新版' } });
  sw.store.set('/app.js', { ok: true, body: '舊版' });
  assert.equal((await sw.get('https://example.test/app.js')).body, '舊版');
  await new Promise(r => setTimeout(r, 0));
  assert.equal(sw.store.get('/app.js').body, '新版');
});

test('問卷和別的網站不經過 service worker', async () => {
  const sw = load();
  assert.equal(await sw.get('https://example.test/survey/index.html'), 'passthrough');
  assert.equal(await sw.get('https://other.test/a.js'), 'passthrough');
});

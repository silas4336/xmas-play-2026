// Lighthouse：手機和電腦各跑首頁、劇本、行程，印出四項分數和沒過的檢查。
// 用法：npm run test:lighthouse（需要 Chrome；CI 用 Playwright 裝的 Chromium）
// 門檻在 MIN；低於門檻就失敗。效能分數在 CI 機器上會有幾分的浮動，門檻比其他三項低一點。
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const require = createRequire(import.meta.url);
const PORT = 8124;
const BASE = `http://127.0.0.1:${PORT}/`;
const PAGES = [['首頁', ''], ['劇本第一幕', '#/read/1'], ['行程', '#/schedule']];
const MIN = { performance: 0.9, accessibility: 1, 'best-practices': 0.95, seo: 0.95 };
const OUT = 'lighthouse-report';

const chromePath = process.env.CHROME_PATH || require('@playwright/test').chromium.executablePath();
const server = spawn('python3', ['-m', 'http.server', String(PORT), '--bind', '127.0.0.1'], { stdio: 'ignore' });
const wait = ms => new Promise(r => setTimeout(r, ms));
for (let i = 0; i < 50; i++) { try { await fetch(BASE); break; } catch { await wait(100); } }

mkdirSync(OUT, { recursive: true });
const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new', '--no-sandbox', '--disable-gpu'] });
const rows = [], fails = [];
try {
  for (const preset of ['mobile', 'desktop']) {
    for (const [name, hash] of PAGES) {
      const config = preset === 'desktop' ? (await import('lighthouse/core/config/desktop-config.js')).default : undefined;
      const { lhr } = await lighthouse(BASE + hash, { port: chrome.port, output: 'json', logLevel: 'error', locale: 'zh-TW' }, config);
      const sc = Object.fromEntries(Object.entries(lhr.categories).map(([k, c]) => [k, c.score]));
      rows.push({ 裝置: preset === 'mobile' ? '手機' : '電腦', 頁面: name, 效能: sc.performance, 無障礙: sc.accessibility, 最佳做法: sc['best-practices'], SEO: sc.seo,
        LCP: lhr.audits['largest-contentful-paint'].displayValue, CLS: lhr.audits['cumulative-layout-shift'].displayValue, TBT: lhr.audits['total-blocking-time'].displayValue });
      writeFileSync(`${OUT}/${preset}-${name}.json`, JSON.stringify(lhr));
      for (const [k, c] of Object.entries(lhr.categories)) {
        if (c.score < MIN[k]) fails.push(`${preset} ${name} ${c.title} ${Math.round(c.score * 100)} < ${MIN[k] * 100}`);
        // 沒拿滿分的檢查都印出來，方便看要修什麼
        for (const ref of c.auditRefs) {
          const a = lhr.audits[ref.id];
          if (ref.weight > 0 && a.score !== null && a.score < 1) console.log(`  [${preset} ${name}] ${c.title}：${a.id} ${a.score} ${a.displayValue || ''}`);
        }
      }
    }
  }
} finally {
  await chrome.kill();
  server.kill();
}
console.table(rows.map(r => ({ ...r, 效能: Math.round(r.效能 * 100), 無障礙: Math.round(r.無障礙 * 100), 最佳做法: Math.round(r.最佳做法 * 100), SEO: Math.round(r.SEO * 100) })));
if (process.env.GITHUB_STEP_SUMMARY) {
  const md = ['| 裝置 | 頁面 | 效能 | 無障礙 | 最佳做法 | SEO | LCP | CLS | TBT |', '|---|---|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.裝置} | ${r.頁面} | ${Math.round(r.效能 * 100)} | ${Math.round(r.無障礙 * 100)} | ${Math.round(r.最佳做法 * 100)} | ${Math.round(r.SEO * 100)} | ${r.LCP} | ${r.CLS} | ${r.TBT} |`)];
  writeFileSync(process.env.GITHUB_STEP_SUMMARY, `## Lighthouse\n\n${md.join('\n')}\n`, { flag: 'a' });
}
if (fails.length) { console.error('低於門檻：\n' + fails.join('\n')); process.exit(1); }
console.log('Lighthouse 全部達到門檻');

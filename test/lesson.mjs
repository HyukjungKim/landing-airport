// 연습 라운드를 끝까지 눌러 본다. 서버를 먼저 켜 둔다.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = new URL('../shots/', import.meta.url).pathname; mkdirSync(SHOTS, { recursive: true });
const br = await chromium.launch(), p = await (await br.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, ignoreHTTPSErrors: true })).newPage();
p.setDefaultTimeout(10000); p.on('pageerror', e => { throw e; });
await p.goto(process.env.URL || 'http://localhost:8787'); await p.click('[data-do=lesson]'); await p.waitForTimeout(300); await p.screenshot({ path: SHOTS + 'L-goal.png' }); await p.click('[data-do=ready]');
for (const [d, slot, step] of [[0, 'axis'], [1, 'engine'], [2, 'coffee'], [3, 'radio0', -1]]) {
  await p.waitForSelector(`[data-die="${d}"]:not([disabled])`); await p.waitForTimeout(150); await p.screenshot({ path: `${SHOTS}L-${slot}-why.png` });
  await p.click(`[data-die="${d}"]:not([disabled])`); if (step) await p.click(`[data-step="${step}"]`);
  await p.waitForTimeout(300); await p.screenshot({ path: `${SHOTS}L-${slot}.png` });
  await p.click(`[data-slot="${slot}"]`); await p.click('[data-do=confirm]');
}
await p.waitForSelector('#sheet:not([hidden])'); await p.screenshot({ path: SHOTS + 'L-end.png' });
console.log('연습 라운드 완료:', await p.textContent('#sheet h2')); await br.close();

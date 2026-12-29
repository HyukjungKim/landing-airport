// 폐공항에서만 소리가 나고, 끄면 조용해지는지. 서버를 먼저 켜 둔다.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = process.env.URL || 'http://localhost:8787', br = await chromium.launch();
const phone = async () => {
  const c = await br.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true });
  await c.addInitScript(() => { const A = window.AudioContext; window.AudioContext = class extends A { constructor() { super(); window.ac = this; } }; const g = A.prototype.createDynamicsCompressor; A.prototype.createDynamicsCompressor = function () { const n = g.call(this); window.ear = this.createAnalyser(); n.connect(window.ear); return n; }; });
  const p = await c.newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => { throw e; }); return p;
};
const loud = p => p.evaluate(() => { if (!window.ear) return 0; const d = new Float32Array(window.ear.fftSize); window.ear.getFloatTimeDomainData(d); return Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length); });
const [a, b] = [await phone(), await phone()];
await a.goto(URL_); await a.click('[data-do=create]'); await a.waitForSelector('.code'); await a.click('[data-port=shadow]');
await b.goto(`${URL_}/?room=${await a.textContent('.code')}`); await b.waitForSelector('.code');
assert.equal(await loud(a), 0, '대기실은 조용해야 해요');
await a.click('[data-do=start]:not([disabled])'); await a.waitForSelector('.game.haunt'); await a.waitForTimeout(3500);
const on = await loud(a); assert.ok(on > .01, `소리가 나지 않아요: ${on}`);
await a.click('[data-do=sound]'); await a.waitForTimeout(4500);
const off = await loud(a); assert.ok(off < on / 10, `꺼지지 않아요: ${off}`);
console.log(`소리 켬 ${on.toFixed(3)}, 끔 ${off.toFixed(4)}`); await br.close();

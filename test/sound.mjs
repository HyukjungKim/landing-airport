// 비행 중에만 소리가 나고, 끄면 조용해지는지. 효과음의 크기도 잰다. 서버를 먼저 켜 둔다.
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
await a.goto(URL_);
// 효과음마다 따로 구워서, 들릴 만큼 크고 깨지지 않을 만큼 작고 제때 끝나는지 잰다
const heard = await a.evaluate(async () => {
  const { build, load } = await import('/sound.js'), rate = 24000, out = {};
  const render = async (sec, go, tapes = clips) => { const c = new OfflineAudioContext(1, rate * sec, rate), g = c.createGain(); g.gain.value = .55; g.connect(c.destination); go(build(c, g, tapes), g); const d = (await c.startRendering()).getChannelData(0); const rms = (x, y) => Math.sqrt(d.slice(x * rate, y * rate).reduce((q, v) => q + v * v, 0) / ((y - x) * rate)); return { peak: d.reduce((q, v) => Math.max(q, Math.abs(v)), 0), rms: rms(0, sec), tail: rms(sec - .5, sec) }; };
  const clips = await load(new OfflineAudioContext(1, 1, rate)); if (Object.keys(clips).length !== 15) throw new Error('녹음을 다 받지 못했어요: ' + Object.keys(clips));
  const names = c => { const g = new OfflineAudioContext(1, 1, rate); return Object.keys(build(g, g.destination)[c]); };
  await Promise.all([...names('play').map(async k => { out[k] = await render(12, p => p.play[k](.01)); }), ...names('beds').map(async k => { out['bed ' + k] = await render(8, (p, g) => p.beds[k](g)); }),
    // 녹음을 못 받았을 때도 모두 들려야 한다
    ...names('play').filter(k => k !== 'far').map(async k => { out[k + '-'] = await render(12, p => p.play[k](.01), {}); }), ...names('beds').map(async k => { out['bed ' + k + '-'] = await render(8, (p, g) => p.beds[k](g), {}); })]);
  return out;
});
for (const [k, v] of Object.entries(heard)) {
  console.log(k.padEnd(10), 'peak', v.peak.toFixed(3), 'rms', v.rms.toFixed(4));
  assert.ok(v.peak > .02 && v.peak < 1, `${k} 크기: ${v.peak}`); if (!k.startsWith('bed')) assert.ok(v.tail < .002, `${k}이 끝나지 않아요`);
}
await a.click('[data-do=create]'); await a.waitForSelector('.code');
await b.goto(`${URL_}/?room=${await a.textContent('.code')}`); await b.waitForSelector('.code');
{ const port = process.env.AIRPORT || 'cat';
  await a.click(`[data-port=${port}]`); await a.waitForTimeout(500);
  assert.ok(await loud(a) < .001, '대기실은 조용해야 해요');
  await a.click('[data-do=start]:not([disabled])'); await a.waitForSelector('.game'); await a.waitForTimeout(3500);
  const on = await loud(a); assert.ok(on > .004, `소리가 나지 않아요: ${on}`);
  await a.click('[data-do=sound]'); await a.waitForTimeout(1500);
  const off = await loud(a); assert.ok(off < on / 10, `꺼지지 않아요: ${off}`);
  console.log(`${port}: 소리 켬 ${on.toFixed(3)}, 끔 ${off.toFixed(4)}`);
}
await br.close();

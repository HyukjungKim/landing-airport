// 혼자 해보기: 연습 세 가지를 끝까지 눌러 보고, 컴퓨터와 기장, 부기장으로 한 판씩 난다. 서버를 먼저 켜 둔다.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { choose } from '../public/bot.js';
import { view } from '../public/engine.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const SHOTS = new URL('../shots/', import.meta.url).pathname, URL_ = process.env.URL || 'http://localhost:8787'; mkdirSync(SHOTS, { recursive: true });
const [W, H] = (process.env.SCREEN || '390x664').split('x').map(Number), br = await chromium.launch();
const phone = async () => { const p = await (await br.newContext({ viewport: { width: W, height: H }, hasTouch: true, reducedMotion: 'reduce', ignoreHTTPSErrors: true })).newPage(); p.setDefaultTimeout(15000); p.on('pageerror', e => { throw e; }); await p.goto(URL_, { waitUntil: 'commit' }); await p.waitForFunction(() => document.querySelector('.sky')?.style.opacity === '1', null, { timeout: 40000 }); return p; };
const shot = (p, n) => p.screenshot({ path: `${SHOTS}L${W}-${n}.png` });
const fits = async (p, n) => { const bad = await p.evaluate(() => { const t = document.querySelector('.coach'), c = document.querySelector('#sheet:not([hidden]) .card'), y = document.querySelector('.tray'); return [t && t.scrollHeight > t.clientHeight + 1 && '안내 넘침', c && c.scrollHeight > c.clientHeight + 1 && '덮개 넘침', y && y.scrollHeight > y.clientHeight + 1 && '아래 칸 넘침: ' + y.innerText.replace(/\n+/g, ' | ')].filter(Boolean); }); if (bad.length) console.log(n, bad.join(', ')); };
async function lessons(p) {
  await p.click('[data-do=practice]'); await fits(p, '고르기'); await shot(p, 'menu');
  const moves = [[[0, 'axis'], [1, 'engine'], [2, 'coffee'], [3, 'radio0', -1]], [[0, 'gear2'], [1, 'brake2'], [2, 'axis'], [3, 'engine']], [[0, 'flap0'], [1, 'flap1'], [2, 'axis'], [3, 'engine']]];
  for (const [i, m] of moves.entries()) {
    await p.click(`#sheet [data-do=lesson][data-n="${i}"]`); await p.waitForTimeout(300); await fits(p, `${i} 목표`); await shot(p, `${i}-goal`); await p.click('[data-do=ready]');
    for (const [d, slot, step] of m) {
      await p.waitForSelector(`[data-die="${d}"]:not([disabled])`); await p.waitForTimeout(150); await fits(p, `${i} ${slot}`); await shot(p, `${i}-${slot}-why`);
      await p.click(`[data-die="${d}"]`); if (step) await p.click(`[data-step="${step}"]`);
      await p.click(`[data-slot="${slot}"]`); await fits(p, `${i} ${slot} 결과`); await shot(p, `${i}-${slot}`); await p.click('[data-do=confirm]');
    }
    await p.waitForSelector('#sheet:not([hidden])'); await fits(p, `${i} 끝`); await shot(p, `${i}-end`); console.log('연습 완료:', await p.textContent('#sheet h2'));
  }
}
async function flight(p, seat, port) {
  const game = () => p.evaluate(() => JSON.parse(sessionStorage.getItem('fog.solo')).game); let again = false;
  await p.click(`[data-port=${port}]`); await p.click('[data-do=practice]'); await p.click(`[data-do=solo][data-seat="${seat}"]`);
  for (;;) {
    const s = await game();
    if (s.phase === 'over') { await p.waitForSelector('#sheet:not([hidden])'); await shot(p, `solo${seat}-end`); console.log(`컴퓨터와 ${port}, ${seat ? '부기장' : '기장'}:`, s.result.text); break; }
    if (s.phase === 'brief') { await fits(p, `${port} 회의`); if (s.round === 1) await shot(p, `solo${seat}-brief`); await p.click('[data-do=ready]'); continue; }
    if (s.turn !== seat) { if (s.round === 2 && !again) { again = true; await p.reload(); assert.equal((await game()).seq >= s.seq, true); } await p.waitForTimeout(120); continue; }
    const x = choose(view({ ...s, event: s.event?.ghost === undefined ? s.event : null }, seat), seat);
    await p.click(`[data-die="${x.die}"]`); for (let i = 0; i < Math.abs(x.delta); i++) await p.click(`[data-step="${Math.sign(x.delta)}"]`);
    if (x.slot === 'drop') await p.click('[data-do=drop]'); else { await p.click(`[data-slot="${x.slot}"]`); await p.click('[data-do=confirm]'); }
    if (s.round === 1) await shot(p, `solo${seat}-play`);
    await p.waitForFunction(n => JSON.parse(sessionStorage.getItem('fog.solo')).game.seq > n, s.seq);
  }
  await p.click('[data-do=lobby]'); await p.waitForSelector('[data-do=practice]'); assert.equal(await p.evaluate(() => sessionStorage.getItem('fog.solo')), null);
}
const [a, b, c] = [await phone(), await phone(), await phone()]; // 풍경 준비가 무거워 차례로 연다
await Promise.all([lessons(a), flight(b, 0, 'cat'), flight(c, 1, process.env.AIRPORT || 'shadow')]); await br.close();

// 브라우저 창 2개로 처음부터 끝까지. 서버를 먼저 켜 둔다: npm run dev
// 화면의 버튼만 눌러 봇의 판단대로 두고, 착륙할 때까지 바로 다시 도전한다.
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { choose } from '../public/bot.js';
const { chromium } = createRequire(import.meta.url)('playwright');
const URL_ = process.env.URL || 'http://localhost:8787', SHOTS = new URL('../shots/', import.meta.url).pathname;
mkdirSync(SHOTS, { recursive: true });
const browser = await chromium.launch(), errors = [];
const shot = (p, n) => p.screenshot({ path: `${SHOTS}${NAME}${n}.png` });
async function phone(w = 390, h = 664) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: true, isMobile: w < 700, reducedMotion: 'reduce', ignoreHTTPSErrors: true });
  // 서버가 이 창에 보낸 것만 엿본다
  await ctx.addInitScript(() => { const W = window.WebSocket; window.WebSocket = class extends W { constructor(...a) { super(...a); (window.socks ??= []).push(this); this.addEventListener('message', e => { if (e.data[0] === '{') { const m = JSON.parse(e.data); if (m.type === 'state') window.last = m; } }); } }; });
  const p = await ctx.newPage(); p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  return p;
}
const last = p => p.evaluate(() => window.last);
const until = (p, f, a) => p.waitForFunction(f, a, { timeout: 15000 });
const go = (p, k) => p.click(`[data-do="${k}"]`);

const SCREENS = (process.env.SCREENS || '390x664,360x640').split(',').map(x => x.split('x').map(Number)); // 큰 화면: SCREENS=1280x650,820x1106
const a = await phone(...SCREENS[0]), b = await phone(...SCREENS[1]);
const PORT = process.env.AIRPORT || 'cat', NAME = (process.env.SCREENS ? SCREENS[0][0] + '-' : '') + (PORT === 'cat' ? '' : PORT + '-'); // 다른 공항은 결말까지 한 판만
await a.goto(URL_); await a.waitForTimeout(600); await shot(a, '1-home');
await go(a, 'create'); await a.waitForSelector('.code');
const code = await a.textContent('.code');
await b.goto(URL_); await b.fill('#code', code); await b.click('.enter button');
await until(a, () => window.last?.here[1]);
if (PORT !== 'cat') await b.click(`[data-port=${PORT}]`);
for (const p of [a, b]) await until(p, id => window.last?.airport === id, PORT);
await a.waitForTimeout(300); await shot(a, '2-lobby');
await go(a, 'start');
let seen = {}, rejoined = false, games = 1;
const ps = [a, b];
const DEADLINE = Date.now() + 100e3;
for (;;) {
  assert.ok(Date.now() < DEADLINE, '시간 안에 착륙하지 못했어요');
  await a.waitForSelector('.game');
  const m = await last(a), s = m.game;
  if (s.phase === 'over') {
    await until(ps[1], () => window.last.game?.phase === 'over');
    await a.waitForSelector('#sheet:not([hidden])'); await ps[1].waitForSelector('#sheet:not([hidden])');
    if (!seen[s.result.code]) { seen[s.result.code] = s.result.text; await shot(a, `9-${s.result.code}`); }
    assert.equal(s.airport, PORT);
    if (rejoined && (s.result.win || PORT !== 'cat')) break; // 재접속까지 확인했을 때만 끝낸다
    games++; await go(a, 'again');
    for (const p of ps) await until(p, () => window.last.game?.phase === 'brief');
    continue;
  }
  if (s.phase === 'brief') {
    if (s.round === 1 && games === 1) await shot(a, '3-brief');
    const news = games === 1 && s.event && !seen.weather && (seen.weather = 1);
    if (news) await shot(a, 'w1-brief');
    for (const p of ps) await go(p, 'ready');
    for (const p of ps) await until(p, r => window.last.game.round === r && window.last.game.phase !== 'brief', s.round);
    if (news) await shot(a, 'w2-roll');
    continue;
  }
  const seat = s.turn, p = ps[seat];
  await until(p, q => window.last.game.seq >= q, s.seq);
  const v = await last(p);
  assert.equal(v.game.events, undefined, '앞으로 올 날씨가 새어 나왔어요');
  if (PORT === 'shadow') { const both = await Promise.all(ps.map(last)), e = both.map(m => m.game.event?.ghost); assert.ok(both.every(m => m.game.event?.seer === undefined)); if (e[0] !== undefined && both[0].game.seq === both[1].game.seq) { assert.deepEqual(e.map(x => typeof x).sort(), ['boolean', 'number']); const sum = m => m.game.planes.reduce((x, y) => x + y); assert.equal(Math.abs(sum(both[0]) - sum(both[1])), 1); } }
  assert.deepEqual(v.game.dice[1 - seat].filter(x => x !== null), [], '상대의 눈이 새어 나왔어요');
  if (s.round === 2 && !rejoined) {
    rejoined = true;
    const before = v.game;
    // 1) 새로 고침 2) 저장된 것이 모두 지워진 폰에서 방 번호만으로 이어받기
    await b.reload(); await until(b, () => window.last?.game);
    assert.equal((await last(b)).seat, 1); assert.equal((await last(b)).game.seq, before.seq);
    await b.context().close(); await until(a, () => window.last.here[1] === false); await shot(a, '6-away');
    const c = ps[1] = await phone(360, 640);
    await c.goto(`${URL_}/?room=${code}`); await until(c, () => window.last?.game);
    assert.equal((await last(c)).seat, 1); assert.equal((await last(c)).game.seq, before.seq);
    await until(a, () => window.last.here[1]);
    // 3) 세 번째 사람은 들어올 수 없다
    const d = await phone(); await d.goto(`${URL_}/?room=${code}`); await d.waitForSelector('#toast.on'); assert.match(await d.textContent('#toast'), /모두 찼/); await d.context().close();
    console.log('재접속 확인: 새로 고침, 다른 폰으로 이어받기, 세 번째 사람 거절');
    continue;
  }
  const x = choose(v.game, seat);
  await p.click(`[data-die="${x.die}"]`);
  for (let i = 0; i < Math.abs(x.delta); i++) await p.click(`[data-step="${Math.sign(x.delta)}"]`);
  if (x.slot === 'drop') await go(p, 'drop');
  else {
    if (games === 1 && s.round === 1 && !seen['pick' + seat]) { seen['pick' + seat] = 1; await shot(p, `4-pick${seat}`); }
    await p.click(`[data-slot="${x.slot}"]`);
    if (games === 1 && ((s.round === 1 && !seen['look' + seat]) || (x.slot.startsWith('radio') && !seen.radio))) { const k = x.slot.startsWith('radio') ? 'radio' : 'look' + seat; seen[k] = 1; await shot(p, `5-${k}`); }
    await go(p, 'confirm');
  }
  for (const q of ps) await until(q, n => window.last.game.seq > n, v.game.seq);
}
if (PORT === 'cat') { // 이기면 같은 방에서 바로 다음 공항으로
  await go(a, 'next'); for (const p of ps) await until(p, () => window.last.airport === 'canyon' && window.last.game?.phase === 'brief');
  assert.equal((await last(a)).game.planes.reduce((x, y) => x + y), 7);
}
else { // 한 사람이 대기실로 돌아가면 상대의 결과 창도 닫힌다
  await go(a, 'lobby'); for (const p of ps) { await p.waitForSelector('.code'); await until(p, () => document.querySelector('#sheet').hidden); }
}
console.log(`${PORT}: ${games}번째 비행에서 끝. 만난 결말:`, Object.entries(seen).filter(x => typeof x[1] === 'string'));
assert.ok(rejoined); assert.deepEqual(errors, []);
await browser.close();

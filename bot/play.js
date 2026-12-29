import { act, newGame, ready, view } from '../public/engine.js';
import { choose } from '../public/bot.js';

// 씨앗을 고정해 같은 결과를 다시 얻는다
export function rngFrom(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// 봇은 말을 못 하므로, 가짜 비행기는 상대가 이미 알려 준 것으로 친다
const told = s => view(s.event?.ghost === undefined ? s : { ...s, event: null }, s.turn);
export function playOne(seed, layout, airport) {
  const rng = rngFrom(seed);
  let s = newGame({ airport, layout, rng });
  while (s.phase !== 'over') s = s.phase === 'brief' ? ready(ready(s, 0), 1, true, rng) : act(s, s.turn, choose(told(s), s.turn));
  return s;
}
export function many(n, layout, seed = 1, airport) {
  const why = {};
  for (let i = 0; i < n; i++) { const { code } = playOne(seed * 100003 + i, layout, airport).result; why[code] = (why[code] || 0) + 1; }
  return { rate: (why.landed || 0) / n, why };
}

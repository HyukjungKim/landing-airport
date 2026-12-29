// 자동 플레이 봇. 혼자 날 때 옆자리를 맡고, 검사에도 쓴다. view()로 가려진 상태만 받으므로 상대의 남은 눈은 모른다.
import { CONFIG as C } from './config.js';
import { act, actions, brakePower, limits, moveFor, owed, roundsOf, runwayOf, slotsFor, windOf } from './engine.js';

const LATE = 40, EARLY = 4; // 예정보다 늦은 칸, 앞선 칸의 가치. 여러 값을 돌려 보고 정했다
const SIX = [1, 2, 3, 4, 5, 6];
const sum = a => a.reduce((x, y) => x + y, 0);
// 상대에게 주사위가 k개 남았을 때, 상대가 고를 수 있는 가장 좋은 값의 기댓값
function best(k, f) {
  const v = SIX.map(f).sort((a, b) => a - b);
  return k ? sum(v.map((x, i) => x * (((i + 1) / 6) ** k - (i / 6) ** k))) : Math.min(...v);
}
const tiltScore = (s, t) => {
  const a = Math.abs(t);
  return a >= C.tiltCrash ? -300 : s.round === roundsOf(s) ? (a ? -150 : 0) : -[0, 3, 11][a] * (s.round === roundsOf(s) - 1 ? 1.6 : 1);
};
// 엔진 합이 total일 때 도착할 칸의 가치
function goScore(s, total) {
  if (s.round === roundsOf(s)) return total <= brakePower(s) ? 0 : total <= 6 && s.dice[0].length ? -25 : -150;
  const move = moveFor(s, total), left = roundsOf(s) - 1 - s.round; // 앞으로 더 움직일 수 있는 라운드
  for (let i = 0; i < move; i++) if (s.pos + i >= runwayOf(s) || s.planes[s.pos + i]) return -300;
  const need = runwayOf(s) - s.pos - move;
  if (need > left * 2) return -300;
  let v = need > left ? -LATE * (need - left) : EARLY * (left - need);
  v -= 5 * s.planes[s.pos + move];
  return v;
}
function score(s, seat) {
  if (s.result) return s.result.win ? 1000 : -1000;
  let v = 0;
  const mate = 1 - seat, left = roundsOf(s) - s.round, mine = s.dice[seat];
  if (s.phase === 'place') {
    if (mine.length < owed(s, seat)) return -1100; // 필수 칸을 못 채우느니 실제 원인으로 실패하게 한다
    const { axis, engine } = s.slots;
    const pair = (p, f) => p[0] !== null && p[1] !== null ? f(p[0], p[1])
      : p[mate] === null && p[seat] === null ? Math.max(...mine.map(d => best(s.dice[mate].length, u => seat ? f(u, d.v) : f(d.v, u)))) - 1
      : p[seat] !== null ? best(s.dice[mate].length, u => seat ? f(u, p[1]) : f(p[0], u))
      : Math.max(...mine.map(d => seat ? f(p[0], d.v) : f(d.v, p[1])));
    v += pair(axis, (a, b) => axis.includes(null) ? tiltScore(s, s.tilt + b - a + windOf(s)) : tiltScore(s, s.tilt));
    if (engine.includes(null)) v += pair(engine, (a, b) => goScore(s, a + b)); else v += s.round === roundsOf(s) ? goScore(s, sum(engine)) : pace(s);
    // 남은 주사위로 할 수 있는 일이 많을수록 좋다
    for (const d of mine) if (slotsFor(s, seat, d.v).some(k => /gear|flap|brake/.test(k))) v += 2.5;
  } else v += tiltScore(s, s.tilt) + pace(s);
  s.planes.forEach((n, i) => { v -= n * (i < s.pos ? 1000 : 9 + Math.max(0, 3 - (i - s.pos)) * 2.5 + (left < 2 ? 12 : 0)); });
  const todo = [C.gears.length - s.gears.filter(Boolean).length, C.flaps.length - s.flaps.length, C.brakes.length - s.brakes.length];
  const late = 1 + Math.max(0, 4 - left) * .5;
  v -= todo[0] * 9 * late + todo[1] * 10 * late + todo[2] * 6 * late;
  return v + [0, 4, 6.5, 8][s.coffee];
}
const pace = s => { const left = roundsOf(s) - 1 - s.round, need = runwayOf(s) - s.pos; return (need > left ? -LATE * (need - left) : EARLY * (left - need)) - 5 * s.planes[s.pos]; };

export function choose(view, seat) {
  let top = -Infinity, pick = null;
  for (const a of actions(view, seat)) {
    const x = score(act(view, seat, a), seat) - Math.abs(a.delta) * .5;
    if (x > top) { top = x; pick = a; }
  }
  return pick;
}

// 주사위가 원하는 대로 나온다고 해도 깰 수 없는 배치를 찾는다. 커피는 쓰지 않는 것으로 본다.
import { CONFIG as C } from '../public/config.js';
import { newGame } from '../public/engine.js';
import { rngFrom } from './play.js';

// 번개가 어떤 순서로 쳐도 깰 수 있는지, 예보 여러 가지로 확인한다
export const fair = (a, layout, tries = 60) => a.weather ? Array.from({ length: tries }, (_, i) => newGame({ airport: a.id, layout, rng: rngFrom(i * 7919 + 1) })).every(s => solvable(layout, s)) : solvable(layout, a);

export function solvable(planes, { rounds = C.rounds, runway = C.runway, events = [] } = {}) {
  const seen = new Set();
  // 무전 n번을 pos에서 앞쪽 비행기에 쓰는 모든 방법
  const clear = (pl, pos, n) => {
    if (!n) return [pl];
    const out = [];
    for (let i = pos; i <= Math.min(runway, pos + 5); i++) if (pl[i]) { const q = [...pl]; q[i]--; out.push(...clear(q, pos, n - 1)); }
    out.push(pl);
    return [...new Map(out.map(q => [q.join(), q])).values()]; // 많이 치운 것부터
  };
  const go = (round, pos, pl, gears, flaps, brakes) => {
    if (pl.some((n, i) => n && i < pos)) return false;
    if (round > rounds) return pos === runway && !pl.some(Boolean) && gears === C.gears.length && flaps === C.flaps.length && brakes > 0;
    if (round === rounds && pos !== runway) return false;
    const left = rounds - round + 1, jam = pl.reduce((x, y) => x + y, 0); // 남은 주사위로 어림없으면 바로 그만둔다
    if (jam > 3 * left || runway - pos > 2 * (left - 1) || jam + C.gears.length - gears + C.flaps.length - flaps + (brakes ? 0 : 1) > 4 * left) return false;
    const key = [round, pos, pl, gears, flaps, brakes].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    const spare = C.dice - 2, bolt = events[round - 1]?.bolt, up = (k, n) => bolt === k ? 0 : n; // 번개에 고장 난 장치는 못 쓴다
    for (let r0 = Math.min(spare, up('radio', C.radios[0])); r0 >= 0; r0--) for (let r1 = Math.min(spare, up('radio', C.radios[1])); r1 >= 0; r1--)
      for (let g = 0; g <= Math.min(spare - r0, up('gear', C.gears.length - gears)); g++)
        for (const before of clear(pl, pos, r0 + r1)) // 무전을 먼저 쓰고 나아가는 순서
          for (let move = 0; move <= (round === rounds ? 0 : 2); move++) {
            if (pos + move > runway || (move && before[pos]) || (move === 2 && before[pos + 1])) continue;
            if (go(round + 1, pos + move, before, gears + g, Math.min(C.flaps.length, flaps + up('flap', spare - r1)), Math.min(C.brakes.length, brakes + up('brake', spare - r0 - g)))) return true;
          }
    return false;
  };
  return go(1, 0, planes, 0, 0, 0);
}

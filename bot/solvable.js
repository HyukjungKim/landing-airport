// 주사위가 원하는 대로 나온다고 해도 깰 수 없는 배치를 찾는다. 커피는 쓰지 않는 것으로 본다.
import { CONFIG as C } from '../public/config.js';

export function solvable(planes) {
  const seen = new Set();
  // 무전 n번을 pos에서 앞쪽 비행기에 쓰는 모든 방법
  const clear = (pl, pos, n) => {
    if (!n) return [pl];
    const out = [pl];
    for (let i = pos; i <= Math.min(C.runway, pos + 5); i++) if (pl[i]) { const q = [...pl]; q[i]--; out.push(...clear(q, pos, n - 1)); }
    return out;
  };
  const go = (round, pos, pl, gears, flaps, brakes) => {
    if (pl.some((n, i) => n && i < pos)) return false;
    if (round > C.rounds) return pos === C.runway && !pl.some(Boolean) && gears === C.gears.length && flaps === C.flaps.length && brakes > 0;
    if (round === C.rounds && pos !== C.runway) return false;
    const key = [round, pos, pl, gears, flaps, brakes].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    const spare = C.dice - 2;
    for (let r0 = 0; r0 <= Math.min(spare, C.radios[0]); r0++) for (let r1 = 0; r1 <= Math.min(spare, C.radios[1]); r1++)
      for (let g = 0; g <= Math.min(spare - r0, C.gears.length - gears); g++)
        for (const before of clear(pl, pos, r0 + r1)) // 무전을 먼저 쓰고 나아가는 순서
          for (let move = 0; move <= (round === C.rounds ? 0 : 2); move++) {
            if (pos + move > C.runway || (move && before[pos]) || (move === 2 && before[pos + 1])) continue;
            if (go(round + 1, pos + move, before, gears + g, Math.min(C.flaps.length, flaps + spare - r1), Math.min(C.brakes.length, brakes + spare - r0 - g))) return true;
          }
    return false;
  };
  return go(1, 0, planes, 0, 0, 0);
}

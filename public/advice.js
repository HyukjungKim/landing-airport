// "이걸 왜 하지?"에 짧게 답하는 문구. 규칙 판정은 하지 않는다.
import { CONFIG as C, PEOPLE } from './config.js';
import { brakePower, limits } from './engine.js';

export const WHY = {
  axis: `수평 맞추기. 두 눈의 차이만큼 큰 쪽으로 기울고, ${C.tiltCrash}칸 기울면 추락해요.`,
  engine: '앞으로 가기. 두 사람 눈의 합이 클수록 멀리 가요.',
  gear: '착륙에 꼭 필요해요. 내릴수록 제자리에 머물기 쉬워져요.',
  flap: '착륙에 꼭 필요해요. 펼수록 2칸씩 튀어 나가지 않아요.',
  brake: '착륙할 때 멈추는 힘이에요. 마지막 엔진 합 이상이어야 멈춰요.',
  radio: '길을 막은 비행기 치우기. 2를 놓으면 항로 2번 칸의 비행기가 비켜요.',
  coffee: '필요한 눈이 없을 때 써요. 1잔으로 주사위 눈을 1 올리거나 내려요.',
};

// 지금 가장 급한 일부터 순서대로
export function advice(s) {
  const out = [], { low, high } = limits(s), need = C.runway - s.pos, left = C.rounds - s.round, moved = !s.slots.engine.includes(null), ahead = s.planes.slice(s.pos);
  if (s.round === C.rounds) {
    const b = brakePower(s);
    if (ahead.some(Boolean)) out.push('비행기가 남았어요. 무전 1로 치워야 착륙해요.');
    if (!moved) out.push(b < 2 ? '멈출 힘이 없어요. 브레이크부터 채워요.' : `마지막! 엔진 합을 ${b} 이하로 맞춰야 멈춰요.`);
  } else if (!moved) {
    if (s.planes[s.pos]) out.push('바로 앞에 비행기! 무전 1로 치우기 전에 나아가면 부딪혀요.');
    if (!need) out.push(`활주로에 왔어요. 엔진 합을 ${low} 이하로 해서 제자리를 지켜요.`);
    else if (need > left) out.push(`늦었어요! 이번에 2칸 가요. 엔진 합 ${high + 1} 이상.`);
    else if (need === left) out.push(`이번에 1칸 가요. 엔진 합 ${low + 1}~${high}.`);
    else out.push(`여유 있어요. 엔진 합 ${high} 이하면 돼요.`);
  }
  if (s.tilt && s.slots.axis.includes(null)) out.push(`${s.tilt < 0 ? '왼쪽' : '오른쪽'}으로 기울었어요. 기울기에 ${PEOPLE[s.tilt < 0 ? 1 : 0].sub} 더 큰 눈을 놓아요.`);
  if (s.round < C.rounds && s.planes[s.pos + 1]) out.push(`${moved ? '앞' : '다음'} 칸에 비행기가 있어요. 무전 2로 미리 치워요.`);
  if (s.round < C.rounds && moved && s.planes[s.pos]) out.unshift('지금 칸에 비행기가 있어요. 무전 1로 치워 둬요.');
  if (s.gears.includes(null) || s.flaps.length < C.flaps.length) out.push('남는 주사위로 바퀴와 날개를 준비해요.');
  return out;
}

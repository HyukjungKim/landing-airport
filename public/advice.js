// "이걸 왜 하지?"에 짧게 답하는 문구. 규칙 판정은 하지 않는다.
import { CONFIG as C, PEOPLE } from './config.js';
import { after, brakePower, brokenOf, limits, roundsOf, runwayOf, windOf } from './engine.js';

export const WHY = {
  axis: `수평 맞추기. 두 눈의 차이만큼 큰 쪽으로 기울고, ${C.tiltCrash}칸 기울면 추락해요.`,
  engine: '앞으로 가기. 두 사람 눈의 합이 클수록 멀리 가요.',
  gear: '착륙에 꼭 필요해요. 내릴수록 제자리에 머물기 쉬워져요.',
  flap: '착륙에 꼭 필요해요. 펼수록 2칸씩 튀어 나가지 않아요.',
  brake: '착륙할 때 멈추는 힘이에요. 마지막 엔진 합 이상이어야 멈춰요.',
  radio: '길을 막은 비행기 치우기. 2를 놓으면 항로 2번 칸의 비행기가 비켜요.',
  coffee: '필요한 눈이 없을 때 써요. 1잔으로 주사위 눈을 1 올리거나 내려요.',
};

const side = n => n < 0 ? '왼쪽' : '오른쪽';
export const DEVICE = { radio: '무전', coffee: '커피', gear: '바퀴', flap: '날개', brake: '브레이크' };
// 이번 라운드의 천재지변
// known: 혼자 날 때처럼 옆자리도 가짜를 알고 있으면 true
export function alertOf(s, seat, known) {
  const w = windOf(s), b = brokenOf(s), g = s.event?.ghost, talk = s.phase === 'brief', mate = PEOPLE[seat === undefined ? s.event?.seer ?? 1 : 1 - seat];
  if (s.event?.omen) return '너무 조용해요. 지금 비행기들의 위치를 둘 다 외워 두세요.';
  if (g === true) return talk ? `가짜가 하나 섞였어요. ${mate.top} 알아요. 물어보세요!` : '가짜 비행기가 하나 있어요. 기억을 믿으세요.';
  if (g >= 0 && known) return `${g - s.pos + 1}번 칸은 가짜예요. 지나가도 되니 무전을 아끼세요.`;
  if (g >= 0) return talk ? `${g - s.pos + 1}번 칸에 가짜가 있어요! ${mate.top} 모르니 알려 주세요.` : `${g - s.pos + 1}번 칸에 가짜 비행기가 있어요. ${mate.top} 진짜로 보고 있어요.`;
  if (w && talk) {
    const due = s.tilt + w, i = due < 0 ? 1 : 0;
    return `${side(w)}으로 강풍 ${Math.abs(w)}칸! ` + (due ? `기울기에 ${i === seat ? '내가' : PEOPLE[i].sub} ${Math.abs(due)} 더 큰 눈.` : '기울기에 둘이 같은 눈.');
  }
  if (w) return `강풍! 이번 라운드는 ${side(w)}으로 ${Math.abs(w)}칸 밀려요.`;
  if (b) return `번개! 이번 라운드에는 ${DEVICE[b]} 칸이 고장 났어요.`;
  return null;
}

// 지금 가장 급한 일부터 순서대로
// seat을 주면 그 사람에게 말하듯 한다
export function advice(s, seat) {
  const out = [], { low, high } = limits(s), need = runwayOf(s) - s.pos, left = roundsOf(s) - s.round, moved = !s.slots.engine.includes(null), ahead = s.planes.slice(s.pos);
  if (s.round === roundsOf(s)) {
    const b = brakePower(s);
    if (ahead.some(Boolean)) out.push('비행기가 남았어요. 무전 1로 치워야 착륙해요.');
    if (!moved) out.push(b < 2 ? '멈출 힘이 없어요. 브레이크부터 채워요.' : `마지막! 엔진 합을 ${b} 이하로 맞춰야 멈춰요.`);
  } else if (!moved) {
    if (s.planes[s.pos]) out.push('바로 앞에 비행기! 무전 1로 치워야 나아가요.');
    if (!need) out.push(`활주로에 왔어요. 엔진 합을 ${low} 이하로 해서 제자리를 지켜요.`);
    else if (need > left) out.push(`늦었어요! 이번에 2칸 가요. 엔진 합 ${high + 1} 이상.`);
    else if (need === left) out.push(`이번에 1칸 가요. 엔진 합 ${low + 1}~${high}.`);
    else out.push(`여유 있어요. 엔진 합 ${high} 이하면 돼요.`);
  }
  const due = s.tilt + windOf(s); // 바람까지 더하면 기울 만큼
  if (s.slots.axis.includes(null)) {
    const mine = seat !== undefined && s.slots.axis[seat] === null, mate = mine ? s.slots.axis[1 - seat] : null;
    if (mate !== null) { // 상대가 이미 놓았으면 필요한 눈을 바로 말한다
      const v = seat ? mate - due : mate + due, tip = v >= 1 && v <= 6 ? `기울기에 ${after(v, '을', '를')} 놓으면 수평이에요.` : `기울기에 ${v > 6 ? '가장 큰' : '가장 작은'} 눈을 놓아 버텨요.`;
      due ? out.unshift(tip) : out.push(tip);
    } else {
    const big = due && `기울기에 ${(due < 0 ? 1 : 0) === seat ? '내가' : PEOPLE[due < 0 ? 1 : 0].sub} ${Math.abs(due)} 더 큰 눈.`;
    if (windOf(s)) out.unshift(due ? `버티려면 ${big}` : '바람 덕분에 두 눈이 같으면 수평이 돼요.');
    else if (due) out.push(`${side(due)}으로 기울었어요. ${big}`);
    }
  }
  if (s.round < roundsOf(s) && s.planes[s.pos + 1]) out.push(`${moved ? '앞' : '다음'} 칸에 비행기가 있어요. 무전 2로 미리 치워요.`);
  if (s.round < roundsOf(s) && moved && s.planes[s.pos]) out.unshift('지금 칸에 비행기가 있어요. 무전 1로 치워 둬요.');
  if (s.gears.includes(null) || s.flaps.length < C.flaps.length) out.push('남는 주사위로 바퀴와 날개를 준비해요.');
  if (s.phase === 'brief' && windOf(s) && s.slots.axis.includes(null)) out.push(out.shift()); // 회의 때는 바람 이야기가 경고에 이미 있다
  return s.event?.ghost === true ? out.map(t => /비행기/.test(t) ? t + ' 진짜일까요?' : t) : out;
}

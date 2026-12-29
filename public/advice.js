// "이걸 왜 하지?"에 짧게 답하는 문구. 규칙 판정은 하지 않는다.
import { CONFIG as C, PEOPLE } from './config.js';
import { after, brakePower, brokenOf, limits, roundsOf, runwayOf, windOf, span } from './engine.js';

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
// seat을 주면 그 사람에게 말하듯 한다. 주사위를 놓는 동안에는 그 사람이 지금 할 수 있는 일만 말한다
export function advice(s, seat) {
  const out = [], { low, high } = limits(s), need = runwayOf(s) - s.pos, last = roundsOf(s), left = last - s.round, moved = !s.slots.engine.includes(null), ahead = s.planes.slice(s.pos);
  const me = s.phase === 'place' && seat !== undefined, [axis, engine] = [s.slots.axis, s.slots.engine], next = C.brakes[s.brakes.length], power = brakePower(s);
  // 엔진 합이 from~to가 되게 한다. 상대가 이미 놓았으면 내가 놓을 눈으로 바꿔 말하고, 내가 이미 놓았으면 말하지 않는다
  const thrust = (from, to, open, then) => {
    if (me && engine[seat] !== null) return;
    if (!me || engine[1 - seat] === null) return out.push(open);
    const mate = engine[1 - seat], fit = [1, 2, 3, 4, 5, 6].filter(v => v + mate >= from && v + mate <= to);
    out.push(fit.length === 6 ? `엔진에 아무 눈이나 놓아도 ${then}` : fit.length ? `엔진에 ${after(span(fit), '을', '를')} 놓으면 ${then}` : `엔진에 가장 ${from - mate > 6 ? '큰' : '작은'} 눈을 놓아요.`);
  };
  const have = me ? [1, 2, 3, 4, 5, 6].filter(u => s.dice[seat].some(d => d && Math.abs(u - d.v) <= s.coffee)) : []; // 커피까지 써서 만들 수 있는 눈
  const lack = [['바퀴', '내려야', s.gears.flatMap((v, i) => v ? [] : [C.gears[i]]), 0], ['날개', '펴야', C.flaps.slice(s.flaps.length), 1]].filter(x => x[2].length);
  const talk = s.slots.radio.flat().includes(null) && brokenOf(s) !== 'radio'; // 아직 무전을 쓸 수 있는지
  if (s.round === last) {
    if (!me && lack.length) out.push(`${lack.map(x => `${x[0]} ${x[2].length}개`).join(', ')}를 더 준비해야 착륙해요.`);
    for (const [name, verb, left, who] of lack) if (me && (who === seat && (who ? left[0] : left.flat()).some(v => have.includes(v)))) out.push(`${name} ${left.length}개를 더 ${verb} 착륙해요. ${who ? `다음은 ${left[0].join('·')}` : left.map(g => g.join('·')).join(', ')}.`);
    if (ahead.some(Boolean)) out.unshift('비행기가 남았어요. 무전 1로 치워야 착륙해요.');
    if (!moved && power < 2 && (!me || seat === 0)) out.push('멈출 힘이 없어요. 브레이크부터 채워요.');
    if (!moved && power >= 2) thrust(2, power, `마지막! 엔진 합을 ${power} 이하로 맞춰야 멈춰요.`, '멈출 수 있어요.');
    else if (!moved && me && seat === 1 && engine[1] === null) out.push('엔진 합이 작아야 멈춰요. 작은 눈을 남겨 둬요.');
    if (power >= 2 && next && (!me || seat === 0)) out.push(`브레이크에 ${after(next, '을', '를')} 채우면 더 잘 멈춰요.`);
  } else if (!moved) {
    if (s.planes[s.pos] && talk) out.push('바로 앞에 비행기! 무전 1로 치워야 나아가요.');
    if (need > left && high < 12 && s.planes[s.pos + 1] && talk) out.push('늦었어요! 2칸 가려면 무전 2로 다음 칸을 치워요.');
    if (s.planes[s.pos] && !talk) thrust(2, low, `앞이 막혔는데 무전을 못 써요. 엔진 합 ${low} 이하로 멈춰 있어요.`, '제자리를 지켜요.');
    else if (!need) thrust(2, low, `활주로에 왔어요. 엔진 합을 ${low} 이하로 해서 제자리를 지켜요.`, '제자리를 지켜요.');
    else if (need > left && high >= 12) out.push('늦었어요. 날개를 다 펴서 이제 1칸씩만 갈 수 있어요.');
    else if (need > left) thrust(high + 1, 12, `늦었어요! 이번에 2칸 가요. 엔진 합 ${high === 11 ? 12 : `${high + 1} 이상`}.`, '2칸 가요.');
    else if (need === left) thrust(low + 1, high, `이번에 1칸 가요. 엔진 합 ${low + 1}~${high}.`, '1칸 가요.');
    else thrust(2, high, `여유 있어요. 엔진 합 ${high} 이하면 돼요.`, '돼요. 여유 있어요.');
  }
  const due = s.tilt + windOf(s); // 바람까지 더하면 기울 만큼
  if (axis.includes(null) && !(me && axis[seat] !== null)) {
    const mate = me ? axis[1 - seat] : null;
    if (mate !== null) { // 상대가 이미 놓았으면 필요한 눈을 바로 말한다
      const v = seat ? mate - due : mate + due, known = s.dice[seat].some(Boolean);
      const near = [...have].sort((a, b) => Math.abs(a - v) - Math.abs(b - v))[0];
      const tip = v < 1 || v > 6 ? `기울기에 ${v > 6 ? '가장 큰' : '가장 작은'} 눈을 놓아 버텨요.` : !known || have.includes(v) ? `기울기에 ${after(v, '을', '를')} 놓으면 수평이에요.` : `기울기에 ${after(v, '이', '가')} 필요한데 없어요. 가장 가까운 눈은 ${after(near, '이에요', '예요')}.`;
      due ? out.unshift(tip) : out.push(tip);
    } else {
      const big = due && `기울기에 ${(due < 0 ? 1 : 0) === seat ? '내가' : PEOPLE[due < 0 ? 1 : 0].sub} ${Math.abs(due)} 더 큰 눈.`;
      if (windOf(s)) out.unshift(due ? `버티려면 ${big}` : '바람 덕분에 두 눈이 같으면 수평이 돼요.');
      else if (due) out.push(`${side(due)}으로 기울었어요. ${big}`);
      else if (me) out.push('기울기는 꼭 놓아요. 둘의 눈이 비슷해야 수평이에요.');
    }
  }
  if (left && talk && s.planes[s.pos + 1]) out.push(`${moved ? '앞' : '다음'} 칸에 비행기가 있어요. 무전 2로 미리 치워요.`);
  if (left && talk && moved && s.planes[s.pos]) out.unshift('지금 칸에 비행기가 있어요. 무전 1로 치워 둬요.');
  const todo = [['gear', '바퀴', s.gears.includes(null), 0], ['flap', '날개', s.flaps.length < C.flaps.length, 1], ['brake', '브레이크', !!next, 0]].filter(([k, , on, who]) => on && k !== brokenOf(s) && (!me || who === seat)).map(x => x[1]);
  if (left && left <= 2 && !me && (next || lack.length)) out.splice(1, 0, `곧 착륙! ${[...lack.map(x => `${x[0]} ${x[2].length}개`), next && '브레이크'].filter(Boolean).join(', ')}${next ? '를' : ''} 미리 채워요.`); // 마지막 라운드에 다 채우기는 어렵다
  else if (left && todo.length) out.push(`남는 주사위로 ${todo.join(', ')}를 준비해요.`);
  else if (left && me && s.coffee < C.coffeeMax && brokenOf(s) !== 'coffee') out.push('남는 주사위는 커피로 바꿔 둬요.');
  if (s.phase === 'brief' && windOf(s) && axis.includes(null)) out.push(out.shift()); // 회의 때는 바람 이야기가 경고에 이미 있다
  return s.event?.ghost === true ? out.map(t => /비행기/.test(t) ? t + ' 진짜일까요?' : t) : out;
}

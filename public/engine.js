// 규칙 엔진. 화면과 서버를 모르는 순수 함수만 둔다. 자리 0 = 기장, 1 = 부기장.
import { AIRPORTS, CONFIG as C, PEOPLE } from './config.js';

const sum = a => a.reduce((x, y) => x + y, 0);
const roll = rng => 1 + Math.floor(rng() * 6);
const emptySlots = () => ({ axis: [null, null], engine: [null, null], radio: C.radios.map(n => Array(n).fill(null)) });

// 공항마다 비행 길이가 다르다
export const roundsOf = s => s.rounds ?? C.rounds;
export const runwayOf = s => s.runway ?? C.runway;
// 이번 라운드의 천재지변. 작전 회의 때부터 둘 다 안다
export const windOf = s => s.event?.wind || 0;
export const brokenOf = s => s.event?.bolt || null;

// 번개는 첫 라운드와 마지막 라운드를 빼고 장치마다 한 번씩, 강풍은 번개가 없는 라운드에 분다
function forecast(a, rounds, rng) {
  const out = Array(rounds).fill(null), has = k => a.weather?.includes(k);
  if (has('bolt')) {
    const free = Array.from({ length: rounds - 2 }, (_, i) => i + 1);
    for (const bolt of C.bolts) out[free.splice(Math.floor(rng() * free.length), 1)[0]] = { bolt };
  }
  if (has('wind')) for (let i = 0; i < rounds; i++) if (!out[i]) { const w = a.winds ?? C.winds, wind = w[Math.floor(rng() * w.length)]; if (wind) out[i] = { wind }; }
  // 마지막 라운드를 빼고 라운드마다 가짜 비행기 하나. 진실은 seer 자리에만 보인다
  if (has('ghost')) for (let i = 0; i < rounds - 1; i++) out[i] = { spook: rng(), seer: rng() < .5 ? 0 : 1, late: i + 1 >= C.ghost.from && rng() < C.ghost.late };
  return out;
}
// 라운드가 시작될 때 이번 일을 꺼낸다. 가짜는 무전이 닿는 칸 가운데 자리가 남은 곳에 나타난다
function arrive(s) {
  const e = s.events?.[s.round - 1] ?? null;
  if (e?.spook === undefined) { s.event = e; return s; }
  const cells = s.planes.map((n, i) => i).filter(i => i >= s.pos && i < s.pos + 6 && s.planes[i] < 2);
  s.event = cells.length ? { ghost: cells[Math.floor(e.spook * cells.length)], seer: e.seer, late: e.late } : null;
  return s;
}

export function newGame({ airport = 'cat', layout, rng = Math.random } = {}) {
  const a = AIRPORTS.find(x => x.id === airport && x.open);
  if (!a) throw new Error('아직 갈 수 없는 공항이에요');
  const rounds = a.rounds ?? C.rounds, events = forecast(a, rounds, rng);
  return arrive({
    rounds, runway: a.runway ?? C.runway, events, event: null,
    airport, seq: 0, round: 1, phase: 'brief', ready: [false, false], dice: [[], []], turn: 0,
    pos: 0, planes: [...(layout || a.layouts[Math.floor(rng() * a.layouts.length)])], tilt: 0,
    gears: C.gears.map(() => null), flaps: [], brakes: [], coffee: 0, slots: emptySlots(), last: null, result: null,
    tally: { cleared: [0, 0], coffee: [0, 0], lean: 0 }, // 비행이 끝난 뒤의 요약. 규칙에는 쓰지 않는다
  });
}

// 숫자 뒤에 붙는 말. 1, 3, 6, 7, 8, 0은 받침이 있다: 3을, 4를
export const after = (n, yes, no) => `${n}${/[013678]$/.test(n) ? yes : no}`;
export const firstSeat = round => (round - 1) % 2;
export const limits = s => ({ low: C.engine.low + s.gears.filter(Boolean).length, high: C.engine.high + s.flaps.length });
export const brakePower = s => s.brakes.length ? C.brakes[s.brakes.length - 1] : 0;
export const moveFor = (s, total) => { const { low, high } = limits(s); return total <= low ? 0 : total <= high ? 1 : 2; };
// m칸 나아가면 만나는 위험: 비행기(crash), 가짜일 수도 있는 비행기(maybe), 활주로 지나침(over)
export const hazard = (s, m) => [0, 1].slice(0, m).map(i => s.planes[s.pos + i] ? s.event?.ghost === true ? 'maybe' : 'crash' : s.pos + i >= runwayOf(s) ? 'over' : '').find(Boolean) || '';
export const radioCell = (s, v) => s.pos + v - 1;
// 아직 비어 있는 필수 칸 수
export const owed = (s, seat) => ['axis', 'engine'].filter(k => s.slots[k][seat] === null).length;

// 작전 회의를 마친다. 둘 다 준비하면 주사위를 굴린다.
export function ready(state, seat, on = true, rng = Math.random) {
  if (state.phase !== 'brief') throw new Error('지금은 작전 회의 시간이 아니에요');
  const s = structuredClone(state);
  s.ready[seat] = on; s.seq++;
  if (s.ready.every(Boolean)) {
    s.phase = 'place'; s.turn = firstSeat(s.round); s.last = null;
    s.dice = [0, 1].map(() => Array.from({ length: C.dice }, (_, id) => ({ id, v: roll(rng) })));
  }
  return s;
}

// 눈이 v인 주사위를 놓을 수 있는 칸
export function slotsFor(s, seat, v) {
  const out = [], broken = brokenOf(s), fits = ([a, b]) => v === a || v === b;
  for (const k of ['axis', 'engine']) if (s.slots[k][seat] === null) out.push(k);
  if (seat === 0) {
    C.gears.forEach((g, i) => { if (!s.gears[i] && fits(g)) out.push('gear' + i); });
    if (C.brakes[s.brakes.length] === v) out.push('brake' + s.brakes.length);
  } else if (s.flaps.length < C.flaps.length && fits(C.flaps[s.flaps.length])) out.push('flap' + s.flaps.length);
  const r = s.slots.radio[seat].indexOf(null);
  if (r >= 0) out.push('radio' + r);
  if (s.coffee < C.coffeeMax) out.push('coffee');
  return broken ? out.filter(k => !k.startsWith(broken)) : out;
}
// 커피 없이 놓을 수 있는 주사위가 하나도 없을 때만 내려놓을 수 있다
export const canDrop = (s, seat) => s.dice[seat].length > 0 && s.dice[seat].every(d => !slotsFor(s, seat, d.v).length);

export function actions(s, seat) {
  if (s.phase !== 'place' || s.turn !== seat) return [];
  const out = [];
  for (const d of s.dice[seat]) {
    for (let delta = -s.coffee; delta <= s.coffee; delta++) {
      const v = d.v + delta;
      if (v < 1 || v > 6) continue;
      for (const slot of slotsFor(s, seat, v)) if (slot !== 'coffee' || !delta) out.push({ die: d.id, slot, delta });
    }
    if (canDrop(s, seat)) out.push({ die: d.id, slot: 'drop', delta: 0 });
  }
  return out;
}

const fail = (s, code, text) => { s.phase = 'over'; s.result = { win: false, code, text }; };

export function act(state, seat, action) {
  if (state.phase !== 'place') throw new Error('지금은 주사위를 놓을 수 없어요');
  if (state.turn !== seat) throw new Error(`${PEOPLE[1 - seat].of} 차례예요`);
  const { die, slot, delta = 0 } = action || {};
  const s = structuredClone(state), d = s.dice[seat].find(x => x.id === die);
  if (!d) throw new Error('이미 놓은 주사위예요');
  if (!Number.isInteger(delta) || Math.abs(delta) > s.coffee) throw new Error('커피가 모자라요');
  const v = d.v + delta;
  if (v < 1 || v > 6) throw new Error('주사위 눈은 1부터 6까지예요');
  if (slot === 'drop' ? delta || !canDrop(s, seat) : !slotsFor(s, seat, v).includes(slot) || (slot === 'coffee' && delta)) throw new Error('그 칸에는 놓을 수 없어요');

  s.seq++;
  s.dice[seat] = s.dice[seat].filter(x => x !== d);
  s.coffee -= Math.abs(delta);
  const notes = [], kind = slot.replace(/\d$/, '');
  if (kind === 'axis' || kind === 'engine') {
    const pair = s.slots[kind];
    pair[seat] = v;
    if (pair[1 - seat] !== null) (kind === 'axis' ? lean : thrust)(s, notes);
  } else if (kind === 'gear') { s.gears[+slot[4]] = v; notes.push(`엔진 합 ${limits(s).low}까지 제자리예요.`); }
  else if (kind === 'flap') { s.flaps.push(v); notes.push(`엔진 합 ${limits(s).high}까지 1칸만 가요.`); }
  else if (kind === 'brake') { s.brakes.push(v); notes.push(`제동력이 ${after(v, '이', '가')} 됐어요.`); }
  else if (kind === 'radio') {
    s.slots.radio[seat][+slot[5]] = v;
    const cell = radioCell(s, v);
    if (s.planes[cell]) { s.planes[cell]--; if (s.tally) s.tally.cleared[seat]++; notes.push(`${v}번 칸의 비행기가 비켜 갔어요.`); }
    else if (s.event?.ghost === cell) { s.event = null; notes.push('가짜였어요! 안개로 흩어졌어요.'); }
    else notes.push(`${v}번 칸에는 비행기가 없었어요.`);
  } else if (kind === 'coffee') { s.coffee++; if (s.tally) s.tally.coffee[seat]++; notes.push('커피를 한 잔 내렸어요.'); }
  else notes.push('놓을 곳이 없어 내려놓았어요.');
  s.last = { seat, slot, v, delta, round: s.round, notes };

  if (s.phase === 'over') return s;
  s.turn = 1 - seat;
  if (!s.dice[0].length && !s.dice[1].length) endRound(s);
  return s;
}

function lean(s, notes) {
  const [a, b] = s.slots.axis;
  const wind = windOf(s), by = b - a + wind; // 음수 = 기장 쪽(왼쪽)
  s.tilt += by;
  if (s.tally) s.tally.lean = Math.max(s.tally.lean, Math.abs(s.tilt));
  // 몇 칸 움직였는지가 아니라 지금 어떻게 됐는지를 말한다. 자세계와 기준판의 말과 같아야 한다
  const lean = `${s.tilt > 0 ? '오른쪽' : '왼쪽'}으로 ${Math.abs(s.tilt)}칸`;
  notes.push(!s.tilt ? wind ? '강풍을 버텨 수평이에요.' : '수평이에요.' : !by ? `${lean} 기운 그대로예요.` : `${wind * s.tilt > 0 ? '강풍에 밀려 ' : ''}${lean} 기울었어요.`);
  if (Math.abs(s.tilt) >= C.tiltCrash) fail(s, 'tilt', `비행기가 ${s.tilt < 0 ? '왼쪽' : '오른쪽'}으로 너무 기울어 균형을 잃었어요.`);
}

function thrust(s, notes) {
  const total = sum(s.slots.engine);
  if (s.round === roundsOf(s)) return notes.push(total <= brakePower(s) ? `엔진 합 ${total}, 제동력 ${brakePower(s)}. 멈출 수 있어요.` : `엔진 합 ${total}. 제동력이 ${total} 이상이어야 멈춰요.`);
  const move = moveFor(s, total); let through = '';
  for (let i = 0; i < move; i++) {
    if (s.planes[s.pos]) return fail(s, 'collision', '앞을 막은 비행기를 비키게 하지 않고 나아가다 부딪혔어요.');
    if (s.pos === runwayOf(s)) return fail(s, 'overshoot', '속도를 줄이지 못해 활주로를 지나쳤어요.');
    if (s.event?.ghost === s.pos) { s.event = null; through = '가짜를 뚫고 '; }
    s.pos++;
  }
  notes.push(move ? `엔진 합 ${total}, ${through}${move}칸 나아갔어요.` : `엔진 합 ${total}, 제자리에 머물렀어요.`);
}

function endRound(s) {
  for (const seat of [0, 1]) for (const [k, name] of [['axis', '기울기'], ['engine', '엔진']])
    if (s.slots[k][seat] === null) return fail(s, 'missing', `${PEOPLE[seat].of} ${name} 칸이 빈 채로 라운드가 끝났어요.`);
  if (s.round === roundsOf(s)) return land(s);
  s.round++; s.phase = 'brief'; s.ready = [false, false]; s.slots = emptySlots(); arrive(s);
  if (s.round === roundsOf(s) && s.pos !== runwayOf(s)) fail(s, 'late', `마지막 라운드가 됐는데 활주로까지 ${runwayOf(s) - s.pos}칸이 남았어요.`);
}

// 착륙 조건 점검표. 화면의 할 일 목록에도 쓴다.
export function checklist(s) {
  const total = s.slots.engine.includes(null) ? null : sum(s.slots.engine);
  return {
    planes: sum(s.planes), tilt: s.tilt, gears: C.gears.length - s.gears.filter(Boolean).length,
    flaps: C.flaps.length - s.flaps.length, brake: total !== null && total <= brakePower(s), total,
  };
}

function land(s) {
  const c = checklist(s);
  const why = [
    ['planes', c.planes > 0, `다른 비행기 ${c.planes}대가 아직 활주로 길목에 남아 있었어요.`],
    ['level', c.tilt !== 0, `비행기가 ${c.tilt < 0 ? '왼쪽' : '오른쪽'}으로 기운 채 땅에 닿았어요.`],
    ['gears', c.gears > 0, `바퀴 ${c.gears}개를 내리지 못한 채 땅에 닿았어요.`],
    ['flaps', c.flaps > 0, `날개 ${c.flaps}개를 펴지 못한 채 땅에 닿았어요.`],
    ['brake', !c.brake, `엔진 합 ${after(c.total, '을', '를')} 제동력 ${after(brakePower(s), '으로는', '로는')} 멈출 수 없었어요.`],
  ].find(w => w[1]);
  if (why) return fail(s, why[0], why[2]);
  s.phase = 'over'; s.result = { win: true, code: 'landed', text: '안개를 뚫고 사뿐히 내려앉았어요.' };
}

// 한 사람에게 보내도 되는 상태. 상대의 남은 주사위는 개수만 남긴다.
export function view(s, seat) {
  const { events, ...open } = s; // 앞으로 올 천재지변은 알려 주지 않는다
  const out = { ...open, dice: s.dice.map((d, i) => i === seat ? d : d.map(() => null)) }, e = s.event;
  if (e?.ghost === undefined || s.phase === 'over') return out;
  if (e.late && s.phase === 'brief') out.event = { omen: true };
  else if (e.seer === seat) out.event = { ghost: e.ghost }; // 어느 것이 가짜인지 안다
  else { out.event = { ghost: true }; out.planes = s.planes.map((n, i) => n + (i === e.ghost ? 1 : 0)); } // 가짜가 진짜처럼 보인다
  return out;
}

export const span = a => a.length ? (a.length === 1 ? `${a[0]}` : `${a[0]}~${a.at(-1)}`) : null;
const SIX = [1, 2, 3, 4, 5, 6];
// 아직 놓지 않았으니 '나아갔어요'가 아니라 '나아가요'라고 말한다
const SOON = [['나아가다 부딪혔어요', '나아가면 부딪혀요'], ['나아갔어요', '나아가요'], ['머물렀어요', '머물러요'], ['기울었어요', '기울어요'], ['기울지 않았어요', '기울지 않아요'], ['지나갔어요', '지나가요'], ['지나쳤어요', '지나쳐요'], ['잃었어요', '잃어요'], ['닿았어요', '닿아요'], ['끝났어요', '끝나요'], ['없었어요', '없어요'], ['내려앉았어요', '내려앉아요'], ['남아 있었어요', '남아 있어요'], ['칸이 남았어요', '칸이 남아요'], ['내려놓았어요', '내려놓아요']];
const soon = t => SOON.reduce((x, [a, b]) => x.replaceAll(a, b), t);
export function preview(s, seat, action) { const r = look(s, seat, action); return { ...r, text: soon(r.text) }; }
// 놓기 전 결과 미리보기. view()로 가려진 상태에서도 쓸 수 있다.
function look(s, seat, action) {
  const next = act(s, seat, action), kind = action.slot.replace(/\d$/, ''), v = next.last.v, mate = PEOPLE[1 - seat].sub;
  const bad = next.result && !next.result.win;
  let text = next.last.notes.join(' ');
  const doubt = s.event?.ghost === true;
  if (bad) text = doubt && next.result.code === 'collision' ? '앞의 비행기가 진짜라면 부딪혀요. 가짜라면 지나갈 수 있어요.' : next.result.text;
  else if (next.result) text = next.result.text;
  else if (kind === 'coffee') text = '커피 1잔을 얻어요. 나중에 주사위 눈을 1 바꿀 수 있어요.';
  else if (kind === 'radio') text = s.planes[radioCell(s, v)] ? `${v}번 칸의 비행기가 비켜요. 그 칸을 지나도 안전해져요.${doubt ? ' 가짜라면 헛수고예요.' : ''}` : `${v}번 칸에는 비행기가 없어요. 놓아도 효과가 없어요.`;
  else if (kind === 'gear' || kind === 'flap') text = `착륙 준비 하나 완료! ${next.last.notes[0]}`;
  else if (kind === 'brake') text = `마지막 라운드에 엔진 합 ${v}까지 멈출 수 있어요.`;
  else if (kind === 'axis' && s.slots.axis[1 - seat] === null) {
    const safe = SIX.filter(u => Math.abs(s.tilt + windOf(s) + (seat ? v - u : u - v)) < C.tiltCrash), flat = SIX.find(u => s.tilt + windOf(s) + (seat ? v - u : u - v) === 0);
    text = safe.length ? `${mate} ${after(span(safe), '을', '를')} 놓으면 버텨요.${flat ? ` ${after(flat, '이면', '면')} 수평이에요.` : ''}` : `${mate} 무엇을 놓아도 추락해요.`;
    if (!safe.length) return { text, bad: true, next };
  } else if (kind === 'engine' && s.slots.engine[1 - seat] === null) {
    if (s.round === roundsOf(s)) { const fits = SIX.filter(u => u + v <= brakePower(s)); text = fits.length ? `${mate} ${after(span(fits), '을', '를')} 놓으면 멈출 수 있어요.` : `제동력이 ${v + 1} 이상이어야 멈춰요. 지금은 ${after(brakePower(s), '이에요', '예요')}.`; }
    else text = `${mate} ` + [0, 1, 2].map(m => [span(SIX.filter(u => moveFor(s, u + v) === m)), m]).filter(x => x[0]).map(([r, m]) => {
      const end = { crash: ' 가다 부딪힘', maybe: ' 가다 부딪힐 수도', over: ' 가서 지나침' }[hazard(s, m)] || ''; // 길이 막혀 있으면 미리 알린다
      return `${r === '1~6' ? '무엇을 놓아도' : after(r, '이면', '면')} ${m}칸${end}`;
    }).join(', ') + '.';
  }
  // 마지막 라운드에는 이 수로 착륙이 불가능해지는지 미리 알려 준다
  if (!bad && s.round === roundsOf(s)) {
    const most = Math.max(...C.brakes), [a, b] = next.slots.engine, least = (a ?? 1) + (b ?? 1), tilted = !next.slots.axis.includes(null) && next.tilt;
    if (kind === 'engine' && least > most) return { text: `엔진 합이 ${least}${next.slots.engine.includes(null) ? ' 이상이 돼요' : '이 돼요'}. 제동력은 ${most}까지라 멈출 수 없어요.`, bad: true, next };
    if (kind === 'axis' && tilted) return { text: `${next.last.notes[0]} 기운 채로는 착륙할 수 없어요.`, bad: true, next };
  }
  const lost = next.phase === 'place' && next.dice[seat].length < owed(next, seat);
  if (!bad && lost) return { text: '이렇게 놓으면 필수 칸을 다 채울 수 없어요.', bad: true, next };
  return { text, bad: !!bad, next };
}

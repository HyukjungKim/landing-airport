// 가운데 기준판. 고른 칸마다 "어떤 눈이면 어떻게 되는지"를 숫자 칸과 색으로 보여 준다. 규칙 판정은 엔진에 맡긴다.
import { CONFIG as C, PEOPLE } from './config.js';
import { brakePower, brokenOf, hazard, moveFor, radioCell, roundsOf, runwayOf, windOf } from './engine.js';

const SIX = [1, 2, 3, 4, 5, 6];
// 결과가 같은 이웃 칸을 하나로 묶는다. of(x)는 [긴 이름, 색, 짧은 이름]
function group(list, of) {
  const zones = [];
  for (const x of list) {
    const [text, kind, short = text, alone] = of(x), last = zones.at(-1);
    if (last && !alone && last.text === text && last.kind === kind) last.n++; else zones.push({ n: 1, text, kind, short });
  }
  return zones;
}
// 여러 글자가 좁은 칸을 넘치지 않게 짧은 이름을 고른다. 기준판의 폭은 글자 18개쯤이다
const fit = (zones, cols) => zones.map(z => ({ ...z, text: z.text.replace(/ /g, '').length > z.n * 18 / cols + .3 ? z.short : z.text }));

// 아무 칸도 고르지 않았을 때 보여 줄 것. 내 차례의 안내(tip)가 말하는 칸을 보여 주고, 없으면 엔진을, 엔진을 이미 놓았으면 남은 기울기를 보여 준다
const TOLD = [[/기울기|수평/, 'axis'], [/무전 \d/, 'radio'], [/엔진/, 'engine'], [/바퀴/, 'gear'], [/날개/, 'flap'], [/브레이크/, 'brake'], [/커피/, 'coffee']];
export const mainTopic = (s, seat, tip = '') => TOLD.find(x => x[0].test(tip))?.[1] ?? (s.phase === 'place' && s.slots.engine[seat] !== null && s.slots.axis[seat] === null ? 'axis' : 'engine');

// v: 고른 주사위의 눈, aim: 그 주사위를 이 칸에 올려 본 상태인지
export function gauge(s, seat, topic, { v = null, aim = false } = {}) {
  const last = s.round === roundsOf(s), mate = PEOPLE[1 - seat].sub, power = brakePower(s);
  const board = (title, list, of, mark = null, show = x => x) => ({ topic, title: [].concat(title), cells: list.map(x => ({ t: show(x), on: x === mark })), zones: fit(group(list, of), list.length) });
  const out = !['axis', 'engine'].includes(topic) && brokenOf(s) === topic, name = t => out ? '번개로 고장! 이번 라운드에는 못 놓아요' : t;

  if (topic === 'axis' || topic === 'engine') {
    const placed = s.slots[topic], both = !placed.includes(null), pair = placed.map((p, i) => p ?? (i === seat && aim ? v : null));
    const move = total => {
      if (last) return total <= power ? ['멈춤', 'good'] : ['못 멈춤', 'bad'];
      const m = moveFor(s, total), h = hazard(s, m), word = { crash: '충돌', maybe: '충돌?', over: '지나침' }[h];
      return h ? [`${m}칸 ${word}`, 'bad', word] : [`${m}칸`, ['zero', 'one', 'two'][m]];
    };
    const lean = t => Math.abs(t) >= C.tiltCrash ? ['추락', 'bad'] : !t ? ['수평', 'good'] : last ? ['착륙 실패', 'warn', '실패'] : ['기울어짐', 'warn', '기울어'];
    const result = topic === 'axis' ? ([a, b]) => lean(s.tilt + windOf(s) + b - a) : ([a, b]) => move(a + b);
    const label = topic === 'axis' ? '기울기' : '엔진';
    if (!both) {
      const open = placed[1 - seat] !== null ? seat : pair[seat] !== null ? 1 - seat : null; // 한쪽 눈을 알면 다른 쪽이 놓을 눈마다 결과를 보여 준다
      if (open !== null) return board(`${label}에 ${open === seat ? '내가' : mate} 놓을 눈`, SIX, u => result(pair.map((p, i) => i === open ? u : p)), open === seat ? v : null);
    }
    if (topic === 'axis') return both ? board('지금 기울기 (몇 칸)', [-3, -2, -1, 0, 1, 2, 3], lean, s.tilt, Math.abs)
      : board([`◀ ${PEOPLE[0].sub} 큼`, '눈의 차이', `${PEOPLE[1].sub} 큼 ▶`], Array.from({ length: 11 }, (_, i) => i - 5), d => result([0, d]), null, Math.abs);
    return board(last ? power ? `엔진 합이 제동력 ${power} 이하면 멈춤` : '제동력 0이라 못 멈춰요. 브레이크 먼저!' : '엔진: 두 주사위의 합', Array.from({ length: 11 }, (_, i) => i + 2), move, both ? placed[0] + placed[1] : null);
  }
  if (topic === 'gear') return board(name('바퀴: 이 눈을 놓으면 내려와요'), SIX, u => { const i = C.gears.findIndex(g => g.includes(u)); return s.gears[i] ? ['완료', 'good', '완료'] : ['필요', ['next', 'zero'][i % 2]]; }, v);
  const step = (i, n) => i < n ? 'good' : i === n ? 'next' : 'later';
  if (topic === 'flap') return board(name('날개: 왼쪽부터 이 눈을 놓아요'), [0, 1, 2, 3], i => [['완료', '지금', '나중'][Math.sign(i - s.flaps.length) + 1], step(i, s.flaps.length)], null, i => C.flaps[i].join('·'));
  if (topic === 'brake') return board(name('브레이크: 엔진 합을 멈추는 힘'), [0, 1, 2], i => [`합 ${C.brakes[i]}까지`, step(i, s.brakes.length)], null, i => C.brakes[i]);
  if (topic === 'radio') return board(name('무전: 놓은 눈 = 항로의 칸 번호'), SIX, u => { const c = radioCell(s, u); return c > runwayOf(s) ? ['밖', 'later'] : s.event?.ghost === c ? ['가짜', 'later'] : s.planes[c] ? [`${s.planes[c]}대`, 'warn', undefined, true] : ['없음', 'later']; }, v);
  return board(name('커피 1잔으로 눈을 1 바꿔요'), [1, 2, 3], i => [`눈 ±${i}`, i <= s.coffee ? 'good' : 'later'], null, i => `${i}잔`);
}

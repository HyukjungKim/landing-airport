import test from 'node:test';
import assert from 'node:assert/strict';
import { gauge, mainTopic } from '../public/gauge.js';
import { act, newGame, ready, view } from '../public/engine.js';
import { CONFIG as C } from '../public/config.js';

const g = (o = {}, slots = {}) => { const s = { ...newGame({ layout: [0, 0, 0, 0, 0, 0, 0] }), phase: 'place', ...o }; Object.assign(s.slots, slots); return s; };
const flat = x => { let i = 0; return x.zones.flatMap(z => x.cells.slice(i, i += z.n).map(c => `${c.t}${z.text}`)); };
test('엔진: 둘 다 비었으면 합, 상대가 놓았으면 내가 놓을 눈마다 결과를 보여 준다', () => {
  assert.deepEqual(gauge(g(), 0, 'engine').zones.map(z => [z.n, z.text]), [[3, '0칸'], [4, '1칸'], [4, '2칸']]);
  const x = gauge(g({}, { engine: [null, 3] }), 0, 'engine');
  assert.match(x.title[0], /내가 놓을 눈/); assert.deepEqual(flat(x), ['10칸', '21칸', '31칸', '41칸', '51칸', '62칸']);
  assert.match(gauge(g({}, { engine: [3, null] }), 0, 'engine').title[0], /솜사탕이 놓을 눈/);
  assert.equal(gauge(g({}, { engine: [3, 4] }), 0, 'engine').cells.find(c => c.on).t, 7);
});
test('엔진: 길을 막은 비행기는 충돌, 마지막 라운드는 멈춤 여부', () => {
  assert.ok(gauge(g({ planes: [0, 1, 0, 0, 0, 0, 0] }), 0, 'engine').zones.some(z => /충돌/.test(z.text) && z.kind === 'bad'));
  const x = gauge(g({ round: 7, pos: 6, brakes: [2, 4] }, { engine: [null, 1] }), 0, 'engine');
  assert.deepEqual(x.zones.map(z => [z.n, z.text]), [[3, '멈춤'], [3, '못 멈춤']]);
});
test('기울기: 어디까지 수평, 기울어짐, 추락인지 보여 준다', () => {
  const x = gauge(g({}, { axis: [5, null] }), 1, 'axis');
  assert.deepEqual(flat(x), ['1추락', '2추락', '3기울어짐', '4기울어짐', '5수평', '6기울어']);
  assert.deepEqual(gauge(g(), 0, 'axis').zones.map(z => [z.n, z.text]), [[3, '추락'], [2, '기울어'], [1, '수평'], [2, '기울어'], [3, '추락']]);
  assert.equal(gauge(g({ event: { wind: 1 } }, { axis: [5, null] }), 1, 'axis').zones.find(z => z.text === '수평').kind, 'good');
  assert.match(flat(gauge(g({ event: { wind: 1 } }, { axis: [5, null] }), 1, 'axis')).join(), /4수평/);
});
test('기준판이 말하는 결과는 실제로 놓은 결과와 같다', () => {
  for (const mine of [0, 1]) for (let mate = 1; mate <= 6; mate++) for (const o of [{}, { tilt: 1 }, { event: { wind: -1 } }, { gears: [1, null, null], flaps: [1, 2] }]) for (const k of ['axis', 'engine']) {
    const pair = [null, null]; pair[1 - mine] = mate;
    const s = g({ ...o, turn: mine }, { [k]: pair }), told = gauge(s, mine, k).zones.flatMap(z => Array(z.n).fill(z.kind));
    for (let v = 1; v <= 6; v++) {
      s.dice = [[], []]; s.dice[mine] = [0, 1, 2, 3].map(id => ({ id, v }));
      const n = act(s, mine, { die: 0, slot: k }), real = k === 'engine' ? ['zero', 'one', 'two'][n.pos] : Math.abs(n.tilt) >= C.tiltCrash ? 'bad' : n.tilt ? 'warn' : 'good';
      assert.equal(told[v - 1], real, `${k} ${mine} 상대 ${mate} 나 ${v}`);
    }
  }
});
test('나머지 칸도 모두 기준이 있고, 칸 수와 묶음 수가 맞는다', () => {
  const s = view(ready(ready(newGame({ airport: 'shadow' }), 0), 1), 0);
  for (const k of ['axis', 'engine', 'gear', 'flap', 'brake', 'radio', 'coffee']) { const x = gauge(s, 0, k); assert.equal(x.zones.reduce((a, z) => a + z.n, 0), x.cells.length, k); assert.ok(x.title.join('').length <= 24, x.title.join('')); }
  assert.match(gauge(g({ event: { bolt: 'radio' } }), 0, 'radio').title[0], /고장/);
  assert.equal(gauge(g({ planes: [0, 1, 1, 0, 0, 0, 0] }), 0, 'radio').zones.filter(z => z.text === '1대').length, 2); // 칸마다 1대씩
  assert.match(gauge(g({ planes: [0, 2, 0, 0, 0, 0, 0] }), 0, 'radio').zones[1].text, /2대/);
  assert.equal(mainTopic(g({}, { engine: [3, null] }), 0), 'axis'); assert.equal(mainTopic(g(), 0), 'engine');
});

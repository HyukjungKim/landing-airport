import test from 'node:test';
import assert from 'node:assert/strict';
import { advice, alertOf, WHY } from '../public/advice.js';
import { newGame, preview } from '../public/engine.js';
const g = o => ({ ...newGame({ layout: [0, 0, 0, 0, 0, 0, 0] }), ...o });
const first = o => advice(g(o))[0];
const DONE = { gears: [1, 3, 5], flaps: [1, 2, 4, 5] }; // 착륙 준비가 끝난 상태
test('가장 급한 일을 먼저 알려 준다', () => {
  assert.match(first({}), /1칸 가요. 엔진 합 5~8/);
  assert.match(first({ round: 4, pos: 2 }), /2칸 가요. 엔진 합 9 이상/);
  assert.match(first({ round: 3, pos: 4 }), /여유/);
  assert.match(first({ round: 5, pos: 6, gears: [1, null, null] }), /5 이하로 해서 제자리/);
  assert.match(first({ planes: [1, 0, 0, 0, 0, 0, 0] }), /무전 1/);
  assert.match(first({ round: 7, pos: 6, brakes: [2, 4], ...DONE }), /4 이하/);
  assert.match(first({ round: 7, pos: 6, ...DONE }), /브레이크부터/);
});
test('기울면 어느 쪽이 큰 눈을 놓을지 알려 준다', () => {
  assert.ok(advice(g({ tilt: -1 })).some(t => /왼쪽.*솜사탕이/.test(t)));
  assert.ok(advice(g({ tilt: 1 })).some(t => /오른쪽.*누룽지가/.test(t)));
});
test('안내는 짧다', () => { for (const t of Object.values(WHY)) assert.ok(t.length <= 46, t); });
test('미리보기는 커피와 무전의 쓸모를 말한다', () => {
  const s = { ...g({ planes: [0, 1, 0, 0, 0, 0, 0] }), phase: 'place', dice: [[2, 2, 2, 2].map((v, id) => ({ id, v })), [null, null, null, null]] };
  assert.match(preview(s, 0, { die: 0, slot: 'coffee' }).text, /눈을 1/);
  assert.match(preview(s, 0, { die: 0, slot: 'radio0' }).text, /비켜요/);
});
test('천재지변: 무엇이 달라지고 어떻게 버티는지 알려 준다', () => {
  assert.match(alertOf(g({ event: { wind: -2 } })), /왼쪽으로 강풍 2칸! .*솜사탕이 2 더 큰/);
  assert.match(first({ phase: 'place', event: { wind: -2 } }), /솜사탕이 2 더 큰/);
  assert.match(first({ phase: 'place', tilt: 1, event: { wind: -1 } }), /같으면 수평/);
  assert.match(alertOf(g({ event: { bolt: 'radio' } })), /무전 칸이 고장/);
  assert.equal(alertOf(g({})), null);
});

test('바람이 불어도 작전 회의에서 가장 급한 일이 밀려나지 않는다', () => {
  const event = { wind: 1 };
  assert.match(first({ event, planes: [1, 0, 0, 0, 0, 0, 0] }), /바로 앞에 비행기/);
  assert.match(first({ event, round: 7, pos: 6, brakes: [2, 4, 6], ...DONE }), /6 이하/);
});
test('나에게는 "내가"라고 말하고, 상대가 놓았으면 필요한 눈을 바로 말한다', () => {
  const s = g({ phase: 'place', event: { wind: -1 } });
  assert.match(advice(s, 1)[0], /내가 1 더 큰/); assert.match(advice(s, 0)[0], /솜사탕이 1 더 큰/);
  s.slots.axis = [3, null]; assert.match(advice(s, 1)[0], /4를 놓으면 수평/);
  s.slots.axis = [6, null]; assert.match(advice(s, 1)[0], /가장 큰/);
});
test('마지막 라운드에 착륙이 불가능해지는 수는 경고한다', () => {
  const s = (o, slots) => { const x = { ...g({ round: 7, pos: 6, brakes: [2, 4, 6], ...o }), phase: 'place', dice: [[6, 4, 1].map((v, id) => ({ id, v })), [null, null]] }; Object.assign(x.slots, slots); return x; };
  assert.ok(preview(s({}, { engine: [null, 2], axis: [3, 3] }), 0, { die: 0, slot: 'engine' }).bad);
  assert.ok(preview(s({}, { axis: [3, 3] }), 0, { die: 0, slot: 'engine' }).bad); // 6을 놓으면 합이 7 이상
  assert.ok(!preview(s({}, { engine: [null, 2], axis: [3, 3] }), 0, { die: 1, slot: 'engine' }).bad);
  assert.ok(preview(s({}, { axis: [null, 3], engine: [1, 1] }), 0, { die: 1, slot: 'axis' }).bad);
});
test('주사위를 놓는 동안에는 내가 지금 할 수 있는 일만 말한다', () => {
  const s = (o, slots, mine = [1, 2, 3, 6]) => { const x = { ...g({ phase: 'place', ...o }), dice: [mine.map((v, id) => ({ id, v })), mine.map((v, id) => ({ id, v }))] }; Object.assign(x.slots, slots); return x; };
  assert.match(advice(s({}, { engine: [1, null] }), 1)[0], /엔진에 4~6을 놓으면 1칸/); // 합 5~8
  assert.ok(!advice(s({ tilt: 1 }, { axis: [4, null] }), 0).some(t => /기울기/.test(t))); // 내 기울기는 이미 놓았다
  assert.ok(!advice(s({}, { engine: [4, null] }), 0).some(t => /엔진/.test(t)));
  assert.match(advice(s({ event: { wind: 1 } }, { axis: [5, null] }, [1, 2]), 1)[0], /4가 필요한데 없어요. 가장 가까운 눈은 2예요/);
  assert.ok(advice(s({}, {}), 0).some(t => /바퀴, 브레이크를/.test(t))); assert.ok(advice(s({}, {}), 1).some(t => /날개를/.test(t)));
  assert.ok(advice(g({ round: 6, pos: 5 })).slice(0, 2).some(t => /브레이크를 미리/.test(t)));
});
test('미리보기는 아직 일어나지 않은 일로 말한다', () => {
  const s = { ...g({}), phase: 'place', dice: [[4, 4].map((v, id) => ({ id, v })), [null]] }; s.slots.engine = [null, 3];
  assert.match(preview(s, 0, { die: 0, slot: 'engine' }).text, /1칸 나아가요/);
});
test('마지막 라운드에 바퀴와 날개가 남았으면 알려 준다', () => {
  assert.match(first({ round: 7, pos: 6, gears: [1, 3, 5], flaps: [1, 2, 4] }), /날개 1개를 더 준비해야/);
  const s = { ...g({ phase: 'place', round: 7, pos: 6, brakes: [2, 4, 6], gears: [1, 3, 5], flaps: [1, 2, 4] }), dice: [[{ id: 0, v: 2 }], [{ id: 0, v: 5 }]] };
  assert.match(advice(s, 1)[0], /날개 1개를 더 펴야 착륙해요. 다음은 5·6/); assert.ok(!advice(s, 0).some(t => /날개/.test(t)));
});
test('무전을 쓸 수 없으면 무전으로 치우라고 하지 않는다', () => {
  const t = advice(g({ planes: [1, 1, 0, 0, 0, 0, 0], event: { bolt: 'radio' } }));
  assert.ok(!t.some(x => /무전 \d/.test(x))); assert.match(t[0], /앞이 막혔는데/);
});
test('기울기 결과는 지금 어떻게 됐는지로 말한다', () => {
  const s = { ...g({ phase: 'place', tilt: -1 }), dice: [[4, 3, 1, 1].map((v, id) => ({ id, v })), [null]] }; s.slots.axis = [null, 5];
  assert.match(preview(s, 0, { die: 0, slot: 'axis' }).text, /^수평이에요/); // 안내가 말한 4
  assert.match(preview(s, 0, { die: 1, slot: 'axis' }).text, /오른쪽으로 1칸 기울어요/);
});
test('할 수 없는 엔진 합은 말하지 않는다', () => {
  assert.match(first({ round: 5, pos: 3, flaps: [1, 2, 4, 5] }), /1칸씩만/); assert.match(first({ round: 5, pos: 3, flaps: [1, 2, 4] }), /엔진 합 12\.$/);
});

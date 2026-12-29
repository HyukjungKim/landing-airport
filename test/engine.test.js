import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG as C } from '../public/config.js';
import { act, actions, brokenOf, canDrop, newGame, preview, ready, slotsFor, view } from '../public/engine.js';

const D = a => a.map((v, id) => ({ id, v }));
// 놓는 중인 상태를 바로 만든다
const at = (o = {}, a = [1, 1, 1, 1], b = [1, 1, 1, 1]) => ({ ...newGame({ layout: [0, 0, 0, 0, 0, 0, 0] }), phase: 'place', dice: [D(a), D(b)], ...o });
const put = (s, v, slot, delta = 0) => act(s, s.turn, { die: s.dice[s.turn].find(d => d.v === v).id, slot, delta });
const run = (s, ...moves) => moves.reduce((x, m) => put(x, ...m), s);
const slots = (axis, engine) => ({ axis, engine, radio: [[null], [null, null]] });
const done = { round: 7, pos: 6, gears: [1, 3, 5], flaps: [1, 2, 4, 5], brakes: [2, 4], slots: slots([3, 3], [2, 2]), coffee: 0 };
// 마지막 두 개를 커피에 놓아 라운드를 끝낸다
const finish = o => run(at({ ...done, ...o }, [1], [1]), [1, 'coffee'], [1, 'coffee']);

test('둘 다 준비해야 굴린다', () => {
  let s = ready(newGame(), 0);
  assert.equal(s.phase, 'brief');
  s = ready(s, 0, false); assert.equal(s.ready[0], false);
  s = ready(ready(s, 0), 1);
  assert.equal(s.phase, 'place');
  assert.deepEqual(s.dice.map(d => d.length), [4, 4]);
});
test('선은 라운드마다 바뀌고 번갈아 놓는다', () => {
  let s = run(at(), [1, 'axis'], [1, 'axis'], [1, 'engine'], [1, 'engine'], [1, 'gear0'], [1, 'flap0'], [1, 'coffee'], [1, 'coffee']);
  assert.deepEqual([s.round, s.phase, s.pos], [2, 'brief', 0]);
  s = ready(ready(s, 0), 1);
  assert.equal(s.turn, 1);
  assert.throws(() => act(s, 0, { die: 0, slot: 'axis' }), /솜사탕의 차례/);
});
test('기울기: 차이만큼 큰 쪽으로 기울고 누적된다', () => {
  assert.equal(run(at({ tilt: 1 }, [4], [2, 2]), [4, 'axis'], [2, 'axis']).tilt, -1);
  assert.equal(run(at({}, [2], [3, 2]), [2, 'axis'], [3, 'axis']).tilt, 1);
});
test('추락: 3칸 이상 기울면 바로 끝난다', () => {
  for (const [a, b] of [[5, 2], [2, 5], [6, 1]]) assert.equal(run(at({}, [a], [b, 1]), [a, 'axis'], [b, 'axis']).result.code, 'tilt');
  assert.equal(run(at({ tilt: 2 }, [2], [3, 1]), [2, 'axis'], [3, 'axis']).result.code, 'tilt');
  assert.equal(run(at({}, [4], [2, 1]), [4, 'axis'], [2, 'axis']).result, null);
});
test('엔진: 경계값마다 0, 1, 2칸', () => {
  for (const [a, b, n] of [[2, 2, 0], [2, 3, 1], [4, 4, 1], [4, 5, 2]]) assert.equal(run(at({}, [a], [b, 1]), [a, 'engine'], [b, 'engine']).pos, n);
});
test('바퀴는 하한, 날개는 상한을 올린다', () => {
  assert.equal(run(at({ gears: [1, null, null] }, [2], [3, 1]), [2, 'engine'], [3, 'engine']).pos, 0);
  assert.equal(run(at({ flaps: [1] }, [4], [5, 1]), [4, 'engine'], [5, 'engine']).pos, 1);
});
test('바퀴는 아무 순서, 날개와 브레이크는 차례대로', () => {
  assert.ok(slotsFor(at(), 0, 5).includes('gear2'));
  assert.ok(!slotsFor(at(), 0, 4).some(x => x.startsWith('brake')));
  assert.ok(slotsFor(at({ brakes: [2] }), 0, 4).includes('brake1'));
  assert.ok(!slotsFor(at(), 1, 4).some(x => x.startsWith('flap')));
  assert.ok(slotsFor(at({ flaps: [1, 3] }), 1, 4).includes('flap2'));
  assert.ok(!slotsFor(at(), 1, 2).some(x => /gear|brake/.test(x)));
});
test('무전: 현재 칸부터 세어 한 대만 치운다', () => {
  const planes = [0, 1, 0, 2, 0, 0, 0];
  assert.deepEqual(put(at({ pos: 1, planes }, [3]), 3, 'radio0').planes, [0, 1, 0, 1, 0, 0, 0]);
  assert.deepEqual(put(at({ pos: 1, planes }, [1]), 1, 'radio0').planes, [0, 0, 0, 2, 0, 0, 0]);
  assert.deepEqual(put(at({ pos: 5, planes }, [6]), 6, 'radio0').planes, planes);
});
test('커피: 최대 3잔, 눈을 바꾸고 1~6을 벗어나지 못한다', () => {
  assert.equal(put(at(), 1, 'coffee').coffee, 1);
  assert.ok(!slotsFor(at({ coffee: 3 }), 0, 1).includes('coffee'));
  const s = put(at({ coffee: 3 }, [3]), 3, 'gear2', 2);
  assert.deepEqual([s.coffee, s.gears[2]], [1, 5]);
  assert.throws(() => put(at({ coffee: 1 }, [3]), 3, 'gear2', 2), /모자라/);
  assert.throws(() => put(at({ coffee: 1 }, [6]), 6, 'axis', 1), /1부터 6/);
  assert.throws(() => put(at({ coffee: 1 }, [3]), 3, 'coffee', 1), /놓을 수 없/);
});
test('충돌: 비행기가 있는 칸에서 전진하면 끝난다', () => {
  const go = (planes, a, b) => run(at({ planes }, [a], [b, 1]), [a, 'engine'], [b, 'engine']);
  assert.equal(go([1, 0, 0, 0, 0, 0, 0], 3, 3).result.code, 'collision');
  assert.equal(go([1, 0, 0, 0, 0, 0, 0], 1, 1).result, null);
  assert.equal(go([0, 1, 0, 0, 0, 0, 0], 3, 3).result, null); // 도착한 칸에 있는 것은 괜찮다
  assert.equal(go([0, 1, 0, 0, 0, 0, 0], 6, 6).result.code, 'collision'); // 지나가는 칸
});
test('충돌: 활주로를 지나치면 끝난다', () => {
  assert.equal(run(at({ pos: 6 }, [3], [3, 1]), [3, 'engine'], [3, 'engine']).result.code, 'overshoot');
  assert.equal(run(at({ pos: 5 }, [6], [6, 1]), [6, 'engine'], [6, 'engine']).result.code, 'overshoot');
});
test('필수 칸을 비운 채 라운드가 끝나면 실패', () => {
  assert.equal(finish({ round: 3, slots: slots([3, 3], [null, 2]) }).result.code, 'missing');
  assert.equal(finish({ slots: slots([3, null], [2, 2]) }).result.code, 'missing');
});
test('7라운드 시작에 활주로가 아니면 실패', () => {
  assert.equal(finish({ round: 6, pos: 5 }).result.code, 'late');
  assert.deepEqual([finish({ round: 6 }).phase, finish({ round: 6 }).round], ['brief', 7]);
});
test('7라운드에는 전진하지 않는다', () => {
  const s = run(at({ round: 7, pos: 6 }, [6, 1], [6, 1]), [6, 'engine'], [6, 'engine']);
  assert.deepEqual([s.pos, s.result], [6, null]);
});
test('착륙 성공과 조건별 실패', () => {
  assert.equal(finish({}).result.win, true);
  assert.equal(finish({ planes: [0, 0, 0, 0, 0, 0, 1] }).result.code, 'planes');
  assert.equal(finish({ tilt: 1 }).result.code, 'level');
  assert.equal(finish({ gears: [1, null, 5] }).result.code, 'gears');
  assert.equal(finish({ flaps: [1, 2, 4] }).result.code, 'flaps');
  assert.equal(finish({ brakes: [2] }).result.code, 'brake');
  assert.equal(finish({ brakes: [] }).result.code, 'brake');
});
test('막혔을 때만 내려놓을 수 있다', () => {
  const s = at({ ...done, round: 3, coffee: 3, slots: { axis: [3, 3], engine: [2, 2], radio: [[1], [null, null]] } }, [1], [1]);
  assert.ok(canDrop(s, 0));
  assert.equal(put(s, 1, 'drop').dice[0].length, 0);
  assert.throws(() => put(at(), 1, 'drop'), /놓을 수 없/);
});
test('상대의 남은 눈은 보이지 않고, 가려진 상태로도 미리보기가 된다', () => {
  const s = at({}, [4, 3, 2, 1], [6, 5, 6, 5]), v = view(s, 0);
  assert.deepEqual(v.dice[1], [null, null, null, null]);
  for (const a of actions(v, 0)) assert.ok(preview(v, 0, a).text);
});
test('미리보기: 추락과 필수 칸 누락을 경고한다', () => {
  assert.ok(preview(at({ slots: slots([null, 6], [null, null]) }, [1, 1]), 0, { die: 0, slot: 'axis' }).bad);
  assert.ok(preview(at({}, [1, 1]), 0, { die: 0, slot: 'coffee' }).bad);
  assert.ok(!preview(at({}, [1, 1, 1]), 0, { die: 0, slot: 'coffee' }).bad);
});
test('엉뚱한 입력을 거절한다', () => {
  for (const a of [null, {}, { die: 9, slot: 'axis' }, { die: 0, slot: 'gear2' }, { die: 0, slot: 'axis', delta: .5 }]) assert.throws(() => act(at(), 0, a));
});
test('무작위로 끝까지 두어도 막히지 않는다', () => {
  for (let i = 0; i < 300; i++) {
    let s = newGame(), n = 0;
    while (s.phase !== 'over') {
      if (s.phase === 'brief') s = ready(ready(s, 0), 1);
      const list = actions(s, s.turn);
      assert.ok(list.length);
      s = act(s, s.turn, list[Math.floor(Math.random() * list.length)]);
      assert.ok(++n < 60);
    }
    assert.ok(s.round <= C.rounds && s.result.text);
  }
});

test('강풍: 기울기가 정해질 때 바람만큼 더 기운다', () => {
  const event = { wind: 1 };
  assert.equal(run(at({ event }, [3], [3, 1]), [3, 'axis'], [3, 'axis']).tilt, 1);
  assert.equal(run(at({ event }, [4], [3, 1]), [4, 'axis'], [3, 'axis']).tilt, 0);
  assert.equal(run(at({ event }, [2], [4, 1]), [2, 'axis'], [4, 'axis']).result.code, 'tilt');
  assert.match(preview(at({ event }, [4, 1]), 0, { die: 0, slot: 'axis' }).text, /3이면 수평/);
});
test('번개: 고장 난 장치에는 놓을 수 없고, 장치마다 한 번씩만 고장 난다', () => {
  for (const [bolt, seat, v] of [['radio', 0, 1], ['coffee', 1, 1], ['gear', 0, 1], ['flap', 1, 1], ['brake', 0, 2]]) {
    assert.ok(slotsFor(at(), seat, v).some(k => k.startsWith(bolt)));
    assert.ok(!slotsFor(at({ event: { bolt } }), seat, v).some(k => k.startsWith(bolt)));
  }
  for (let i = 0; i < 50; i++) for (const airport of ['thunder', 'aurora']) {
    const { events } = newGame({ airport }), hit = events.map(e => e?.bolt).filter(Boolean);
    assert.deepEqual([...hit].sort(), [...C.bolts].sort()); assert.equal(events[0]?.bolt, undefined); assert.equal(events.at(-1)?.bolt, undefined);
  }
});
test('날씨는 이번 라운드 것만 보내고, 라운드가 바뀌면 다음 것이 온다', () => {
  const s = { ...at({}, [1], [1]), events: [null, { bolt: 'radio' }], slots: slots([1, 1], [1, 1]) };
  assert.equal(view(s, 0).events, undefined);
  assert.equal(brokenOf(run(s, [1, 'coffee'], [1, 'coffee'])), 'radio');
});
test('긴 비행: 공항마다 라운드와 거리가 다르다', () => {
  const s = newGame({ airport: 'aurora' });
  assert.deepEqual([s.rounds, s.runway, s.planes.length], [10, 9, 10]);
  assert.equal(run(at({ rounds: 10, runway: 9, round: 7, pos: 6, planes: Array(10).fill(0) }, [3], [3, 1]), [3, 'engine'], [3, 'engine']).pos, 7);
});

test('가짜 비행기: 한 사람에게만 정체가 보이고 규칙에는 영향이 없다', () => {
  const s = at({ event: { ghost: 1, seer: 0, late: false }, planes: [0, 0, 1, 0, 0, 0, 0] }, [6, 1, 2], [6, 1]);
  assert.deepEqual([view(s, 0).event, view(s, 0).planes[1]], [{ ghost: 1 }, 0]);
  assert.deepEqual([view(s, 1).event, view(s, 1).planes[1]], [{ ghost: true }, 1]);
  const flown = run(s, [6, 'engine'], [6, 'engine']);
  assert.deepEqual([flown.pos, flown.event, flown.result], [2, null, null]);
  assert.match(flown.last.notes[0], /뚫고/);
  const called = run(s, [2, 'radio0']);
  assert.deepEqual([called.event, called.planes[2]], [null, 1]);
});
test('굴린 뒤에 나타나는 가짜는 작전 회의 때 자리를 알려 주지 않는다', () => {
  const s = { ...at({ event: { ghost: 1, seer: 0, late: true } }), phase: 'brief' };
  for (const seat of [0, 1]) assert.deepEqual([view(s, seat).event, view(s, seat).planes[1]], [{ omen: true }, 0]);
});
test('가짜 비행기는 마지막 라운드를 빼고 라운드마다 무전이 닿는 빈자리에 나타난다', () => {
  for (let i = 0; i < 60; i++) { const s = newGame({ airport: 'shadow' }); assert.equal(s.events.filter(Boolean).length, 6); assert.equal(s.events[6], null); assert.ok(s.event.ghost >= 0 && s.event.ghost < 6 && s.planes[s.event.ghost] < 2); }
});
test('비행 요약: 비킨 비행기, 내린 커피, 가장 기운 때를 사람마다 센다', () => {
  let s = ready(ready(newGame({ layout: [0, 1, 0, 0, 0, 0, 0] }), 0), 1);
  s.dice = [[2, 5, 3, 3], [3, 3, 1, 1]].map(a => a.map((v, id) => ({ id, v })));
  for (const [seat, die, slot] of [[0, 0, 'radio0'], [1, 2, 'coffee'], [0, 1, 'axis'], [1, 0, 'axis']]) s = act(s, seat, { die, slot });
  assert.deepEqual(s.tally, { cleared: [1, 0], coffee: [0, 1], lean: 2 });
  delete s.tally; act(s, 0, { die: 2, slot: 'coffee' }); // 기록이 없던 때 시작한 게임도 이어진다
});
test('엔진 미리보기는 길을 막은 비행기와 활주로를 지나칠 위험을 알려 준다', () => {
  const s = o => ({ ...newGame({ layout: [0, 1, 0, 0, 0, 0, 0] }), phase: 'place', dice: [[6, 6, 6, 6].map((v, id) => ({ id, v })), [null, null, null, null]], ...o });
  const text = x => preview(x, 0, { die: 0, slot: 'engine' }).text;
  assert.match(text(s({})), /1~2면 1칸, 3~6이면 2칸 가다 부딪힘/);
  assert.match(text(s({ pos: 6, planes: [0, 0, 0, 0, 0, 0, 0] })), /1칸 가서 지나침/);
  assert.doesNotMatch(text(s({ planes: [0, 0, 0, 0, 0, 0, 0] })), /부딪|지나/);
});

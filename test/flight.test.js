import test from 'node:test';
import assert from 'node:assert/strict';
import { FLIGHT as F } from '../public/config.js';
import { newFlight, nudge, settle, stepFlight } from '../public/flight.js';
const run = (f, s, dt = 1 / 30, see = () => {}) => { for (let t = 0; t < s; t += dt) see(stepFlight(f, dt)); return f; };

test('기울면 살짝 지나쳤다가 제자리로 돌아온다', () => {
  const f = newFlight(); f.calm = 0; f.target = F.tilt; let top = 0;
  run(f, 12, 1 / 30, x => { top = Math.max(top, x.roll.x); });
  assert.ok(top > F.tilt * 1.15 && top < F.tilt * 1.6, String(top));
  assert.ok(Math.abs(f.roll.x - F.tilt) < .001);
});
test('돌풍은 늘 흔들지만 기울기 한 칸으로 헷갈릴 만큼은 아니다', () => {
  for (const calm of [1, F.danger]) { const f = newFlight(); f.calm = calm; let roll = 0, pitch = 0; run(f, 600, 1 / 30, x => { roll = Math.max(roll, Math.abs(x.roll.x)); pitch = Math.max(pitch, Math.abs(x.pitch.x)); }); console.log('calm', calm, 'roll', roll.toFixed(3), 'pitch', pitch.toFixed(3)); assert.ok(roll > .01 && roll < F.tilt / 2); assert.ok(pitch > .005 && pitch < .06); }
});
test('충격은 출렁이고 가라앉는다', () => {
  for (const k in F.nudge) { const f = newFlight(); f.calm = 0; nudge(f, k); let top = 0; run(f, 15, 1 / 30, x => { top = Math.max(top, Math.abs(x.heave.x)); }); assert.ok(top > .01 && top < .3); assert.ok(Math.abs(f.heave.x) < .001); }
});
test('화면이 멈췄다 돌아와도 튀지 않는다', () => { const f = newFlight(); f.target = .26; run(f, 60, 5); assert.ok(Math.abs(f.roll.x) < .5); settle(f); assert.equal(f.roll.x, .26); });

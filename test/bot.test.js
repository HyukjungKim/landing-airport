import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS } from '../public/config.js';
import { playOne } from '../bot/play.js';
import { fair, solvable } from '../bot/solvable.js';

test('열린 공항의 배치는 모두 깰 수 있다', () => { for (const a of AIRPORTS.filter(x => x.open)) { assert.ok(a.layouts.length); for (const l of a.layouts) assert.ok(fair(a, l, 8), l.join()); } });
test('깰 수 없는 배치를 가려낸다', () => assert.equal(solvable([0, 3, 3, 3, 3, 3, 3]), false));
test('봇은 같은 씨앗으로 같은 판을 끝까지 둔다', () => assert.deepEqual(playOne(7).result, playOne(7).result));

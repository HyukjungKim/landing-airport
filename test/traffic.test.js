import test from 'node:test';
import assert from 'node:assert/strict';
import { AIRPORTS, TRAFFIC as T } from '../public/config.js';

test('창밖의 비행기는 어떤 배치와 위치에서도 서로 겹치지 않는다', () => {
  for (const l of AIRPORTS.flatMap(a => a.layouts)) for (let pos = 0; pos < l.length; pos++) {
    const seen = l.flatMap((n, i) => i < pos || i - pos >= T.ahead ? [] : T.lanes[i].slice(0, n).map(([x, y]) => ({ x, y, r: T.wing / (T.near + (i - pos) * T.step) })));
    assert.equal(seen.length, l.slice(pos, pos + T.ahead).reduce((a, b) => a + b, 0), '자리가 모자라요');
    seen.forEach((a, i) => seen.slice(i + 1).forEach(b => assert.ok(Math.hypot(a.x - b.x, (a.y - b.y) * 1.6) > a.r + b.r - .01, `${l} ${pos}`)));
  }
});

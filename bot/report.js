// npm run bot [판수] : 공항마다 배치별로 자동 플레이하고 성공률과 실패 원인을 보고한다
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { AIRPORTS } from '../public/config.js';
import { many } from './play.js';
import { fair } from './solvable.js';

const NAME = { landed: '착륙 성공', tilt: '기울어 추락', collision: '비행기와 충돌', overshoot: '활주로 지나침', late: '활주로 미도착', missing: '필수 칸 누락', planes: '비행기 남음', level: '기운 채 착륙', gears: '바퀴 미완료', flaps: '날개 미완료', brake: '제동 실패' };
if (!isMainThread) parentPort.postMessage(many(workerData.n, workerData.layout, workerData.seed, workerData.airport));
else {
  const n = Number(process.argv[2]) || 1000;
  for (const a of AIRPORTS.filter(x => x.open)) {
    const good = a.layouts.filter(l => fair(a, l) || console.log(`제외: ${l.join(' ')} (깰 수 없음)`));
    const per = Math.ceil(n / good.length), total = {};
    const rows = await Promise.all(good.map((layout, seed) => new Promise((ok, no) => new Worker(new URL(import.meta.url), { workerData: { n: per, layout, seed: seed + 1, airport: a.id } }).on('message', ok).on('error', no))));
    console.log(`\n${a.name}: ${per * good.length}판`);
    rows.forEach((r, i) => { console.log(`  배치 ${good[i].join(' ')}  성공 ${(r.rate * 100).toFixed(1)}%`); for (const k in r.why) total[k] = (total[k] || 0) + r.why[k]; });
    for (const [k, v] of Object.entries(total).sort((x, y) => y[1] - x[1])) console.log(`  ${NAME[k]}: ${v}판 (${(v / per / good.length * 100).toFixed(1)}%)`);
    if (good.length < a.layouts.length) process.exitCode = 1;
  }
}

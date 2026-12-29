// 비행기의 흔들림. 보트의 buoyancy를 비행기로 옮긴 모형이다.
// 양 날개 끝, 기수, 꼬리가 저마다 다른 돌풍을 받고, 그 차이가 기체를 돌리면 spring-damper가 제자리로 되돌린다.
import { FLIGHT as F } from './config.js';

const wrap = n => { const x = Math.sin(n * 127.1) * 43758.5453; return (x - Math.floor(x)) * 2 - 1; };
const smooth = x => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return wrap(i) * (1 - u) + wrap(i + 1) * u; };
// 한 지점이 받는 돌풍. 큰 너울과 잔떨림을 겹친다
const gust = (point, t) => smooth(t * F.gust.slow + point * 37.7) * .75 + smooth(t * F.gust.fast + point * 91.3) * .25;

export function newFlight() {
  const axis = () => ({ x: 0, v: 0 });
  return { t: 0, target: 0, calm: 1, roll: axis(), pitch: axis(), yaw: axis(), heave: axis() };
}
export function stepFlight(f, seconds) {
  const n = Math.max(1, Math.ceil(Math.min(seconds, .25) * 120)), dt = Math.min(seconds, .25) / n;
  for (let i = 0; i < n; i++) {
    f.t += dt;
    const [left, right, nose, tail] = [0, 1, 2, 3].map(p => gust(p, f.t) * f.calm), g = F.gust;
    const force = { roll: (left - right) * g.roll, pitch: (nose - tail) * g.pitch, yaw: (nose + left - right) * g.yaw, heave: (left + right + nose + tail) / 4 * g.heave };
    for (const k in force) {
      const { hz, damping } = F.spring[k], w = 2 * Math.PI * hz, a = f[k];
      a.v += (w * w * ((k === 'roll' ? f.target : 0) + force[k] - a.x) - 2 * damping * w * a.v) * dt;
      a.x += a.v * dt;
    }
  }
  return f;
}
// 바퀴를 내리거나 땅에 닿을 때의 충격
export function nudge(f, name) { for (const [k, v] of Object.entries(F.nudge[name])) f[k].v += v; }
export function settle(f) { for (const k of ['roll', 'pitch', 'yaw', 'heave']) f[k] = { x: k === 'roll' ? f.target : 0, v: 0 }; }

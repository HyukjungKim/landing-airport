// 계기판 그림. 모두 이 게임을 위해 새로 그린 SVG
const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
export const die = (v, cls = '') => `<svg class="die ${cls}" viewBox="0 0 40 40" aria-hidden="true"><rect x="1.5" y="1.500" width="37" height="37" rx="6" class="die-side"/><rect x="3" y="2.500" width="34" height="33.500" rx="5" class="die-face"/>${v ? PIPS[v].map(([x, y]) => `<circle cx="${11 + x * 9}" cy="${10.3 + y * 9}" r="3.100" class="pip"/>`).join('') : ''}</svg>`;
// 어깨 견장: 기장 네 줄, 부기장 세 줄
export const badge = seat => `<svg class="badge" viewBox="0 0 30 44" aria-hidden="true"><path d="M3 9l12-7 12 7v33H3z" fill="#10151b" stroke="#4d5862"/><circle cx="15" cy="10" r="2" fill="#d9b45b"/>${Array.from({ length: seat ? 3 : 4 }, (_, i) => `<rect x="3.500" y="${36 - i * 6}" width="23" height="3.400" fill="#d9b45b"/>`).join('')}</svg>`;
export const cup = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 13h22l-3 23H12z" fill="#e9e4d8"/><path d="M10 20h20l-1 9H11z" fill="#8a5a3a"/><path d="M8 9h24v4H8z" fill="#2a3138" stroke="#6c7782"/></svg>';

// 창틀. 가운데 기둥은 풍경을 가리지 않게 위쪽에만 둔다
export const frameArt = `<svg class="frame" viewBox="0 0 390 180" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="pillar" x1="0" x2="1"><stop offset="0" stop-color="#0b0e12"/><stop offset="1" stop-color="#2b323a"/></linearGradient></defs>
  <path d="M0 0H390V180H0z M34 13Q26 13 23 22L6 158Q5 168 14 168H376Q385 168 384 158L367 22Q364 13 356 13z" fill="#171c22" fill-rule="evenodd"/>
  <path d="M34 13Q26 13 23 22L6 158Q5 168 14 168H376Q385 168 384 158L367 22Q364 13 356 13z" fill="none" stroke="#3c454f" stroke-width="2"/><path d="M34 16Q28 16 26 23L9 158Q9 165 15 165H375Q381 165 381 158L364 23Q362 16 356 16z" fill="none" stroke="#000" stroke-opacity=".6" stroke-width="3"/>
  <path d="M60 16L30 165H70L112 16z" fill="#fff" opacity=".025"/><path d="M0 180V171Q195 160 390 171V180z" fill="#0c0f13"/></svg>`;

// 항법 표시기. 우리 위치, 활주로, 다른 비행기(마름모)를 한 줄로 보여 준다
export function navArt(s, hit, runway) {
  const gap = 336 / runway, X = i => 26 + i * gap, w = Math.min(25, gap / 2);
  const label = `항로. 활주로까지 ${runway - s.pos}칸. ` + s.planes.map((n, i) => n && i >= s.pos ? `${i - s.pos + 1}번 칸에 비행기 ${n}대` : '').filter(Boolean).join(', ');
  return `<svg viewBox="0 0 390 52" role="img" aria-label="${label}"><path d="M${X(0)} 32H${X(runway)}" stroke="#c86fd6" stroke-width="2"/><path d="M${X(runway) - 15} 27h30v10h-30z" fill="#20262d" stroke="#e8edf2" stroke-width="1.500"/><path d="M${X(runway) - 10} 32h20" stroke="#e8edf2" stroke-dasharray="4 3"/>
  ${s.planes.map((n, i) => {
    const k = i - s.pos + 1, near = k >= 1 && k <= 6, warn = n && i === s.pos;
    return `<g transform="translate(${X(i)} 0)">${hit === i ? `<rect x="${-w}" y="1.500" width="${w * 2}" height="47" rx="6" fill="#4fd8ff22" stroke="#4fd8ff" stroke-width="2"/>` : ''}
      ${i === s.pos || i === runway ? '' : `<circle cy="32" r="3.500" fill="${k < 1 ? '#5b6670' : '#c86fd6'}"/>`}
      ${Array.from({ length: n }, (_, j) => `<path d="M${(j - (n - 1) / 2) * Math.min(17, gap * .4)} 4l7 7-7 7-7-7z" fill="${warn ? '#ff5a4d' : '#ffb638'}"/>`).join('')}
      ${s.event?.ghost === i ? `<path d="M${n * Math.min(17, gap * .4) / 2 + (n ? 3 : 0)} 4l7 7-7 7-7-7z" fill="none" stroke="#9fb8a8" stroke-width="1.500" stroke-dasharray="3 2"/>` : ''}
      ${i === s.pos ? '<path d="M0 22l3 6 10 6v3l-10-2-1 5 3 3H-5l3-3-1-5-10 2v-3l10-6z" transform="translate(0 6.500) scale(.8) rotate(90 0 32)" fill="#fff"/>' : ''}
      ${near ? `<text x="${i === runway ? 21 : k === 1 ? -15 : 0}" y="${i === runway ? 22 : 49}" text-anchor="middle" class="num">${k}</text>` : ''}</g>`;
  }).join('')}</svg>`;
}

// 자세계. #horizon을 돌려 기울기를 보여 준다
const tick = t => { const a = t * 20 * Math.PI / 180, x = Math.sin(a), y = -Math.cos(a), red = Math.abs(t) === 3; return `<path d="M${x * 37} ${y * 37}L${x * (red ? 46 : 43)} ${y * (red ? 46 : 43)}" stroke="${red ? '#ff5a4d' : t ? '#e8edf2' : '#5fe08a'}" stroke-width="${red ? 4 : 2.500}"/>`; };
export const attitude = `<svg id="adi" viewBox="-50 -48 100 96" role="img"><defs><clipPath id="ball"><circle r="35"/></clipPath></defs><circle r="47" fill="#0a0d10"/>
  <g clip-path="url(#ball)"><g id="horizon"><rect x="-60" y="-60" width="120" height="60" fill="#2f7fc0"/><rect x="-60" width="120" height="60" fill="#6e4a2c"/><path d="M-60 0H60M-9-10H9M-14-20H14M-9 10H9M-14 20H14" stroke="#fff" stroke-width="1.300"/></g></g>
  ${[-3, -2, -1, 0, 1, 2, 3].map(tick).join('')}<g id="bug"><path d="M0-36l4 7h-8z" fill="#ffd23f"/></g><path d="M-24 0h13l4 5M24 0H11L7 5" fill="none" stroke="#ffd23f" stroke-width="3.500"/><circle r="2.200" fill="#ffd23f"/></svg>`;

// 기체 상태도. 앞에서 본 모습에 바퀴와 날개가 실제로 내려오고 펴진다
export function synoptic(s) {
  const leg = (x, on, y) => on ? `<g class="leg"><path d="M${x} ${y}V34" stroke="#cfd8e0" stroke-width="2.500"/><rect x="${x - 5}" y="31" width="4" height="10" rx="1.500" fill="#5fe08a"/><rect x="${x + 1}" y="31" width="4" height="10" rx="1.500" fill="#5fe08a"/></g>` : `<rect x="${x - 5}" y="${y + 2}" width="10" height="4" rx="1" fill="none" stroke="#66717c" stroke-dasharray="2 2"/>`;
  const flap = (x, on) => `<path d="M${x} ${on ? 13 : 8}h13v${on ? 7 : 3}h-13z" fill="${on ? '#5fe08a' : '#38424c'}" stroke="#0a0d10"/>`;
  const gears = s.gears.filter(Boolean).length;
  return `<svg viewBox="-62 -30 124 78" role="img" aria-label="바퀴 ${gears}개 내림, 날개 ${s.flaps.length}개 폄"><path d="M-58 4L-10 6H10L58 4 10 13H-10z" fill="#9aa7b3"/><path d="M-2-28h4l2 20h-8z" fill="#7d8a96"/><path d="M-18-13Q0-17 18-13 0-10-18-13z" fill="#9aa7b3"/>${[-46, -30, 17, 33].map((x, i) => flap(x, s.flaps.length > i)).join('')}<circle cy="4" r="12" fill="#b9c4ce"/><path d="M-8-1Q0-8 8-1L6 2H-6z" fill="#10202c"/><circle cx="-24" cy="16" r="6" fill="#5d6873"/><circle cx="-24" cy="16" r="3" fill="#12171c"/><circle cx="24" cy="16" r="6" fill="#5d6873"/><circle cx="24" cy="16" r="3" fill="#12171c"/>${leg(-13, s.gears[0], 13)}${leg(0, s.gears[1], 15)}${leg(13, s.gears[2], 13)}</svg>`;
}

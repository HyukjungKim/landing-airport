// 계기판 그림. 모두 이 게임을 위해 새로 그린 SVG
const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
export const die = (v, cls = '') => `<svg class="die ${cls}" viewBox="0 0 40 40" aria-hidden="true"><rect x="1.5" y="1.500" width="37" height="37" rx="6" class="die-side"/><rect x="3" y="2.500" width="34" height="33.500" rx="5" class="die-face"/>${v ? PIPS[v].map(([x, y]) => `<circle cx="${11 + x * 9}" cy="${10.3 + y * 9}" r="3.100" class="pip"/>`).join('') : ''}</svg>`;
// 어깨 견장: 기장 네 줄, 부기장 세 줄
export const badge = seat => `<svg class="badge" viewBox="0 0 30 44" aria-hidden="true"><path d="M3 9l12-7 12 7v33H3z" fill="#10151b" stroke="#4d5862"/><circle cx="15" cy="10" r="2" fill="#d9b45b"/>${Array.from({ length: seat ? 3 : 4 }, (_, i) => `<rect x="3.500" y="${36 - i * 6}" width="23" height="3.400" fill="#d9b45b"/>`).join('')}</svg>`;
export const cup = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M9 13h22l-3 23H12z" fill="#e9e4d8"/><path d="M10 20h20l-1 9H11z" fill="#8a5a3a"/><path d="M8 9h24v4H8z" fill="#2a3138" stroke="#6c7782"/></svg>';

// 조종석 앞창. 실제 여객기처럼 정면 유리 두 장(1번)과 옆으로 밀어 여는 유리(2번)를 비스듬한 기둥이 나눈다.
// 기장 자리에서 본 모습이고, 부기장은 좌우를 뒤집는다. 그래서 가운데 기둥이 활주로를 가리지 않는다.
const PANES = [
  'M87 14Q175 6 261 10Q267 10.500 267.500 17L273 150Q273 156 267 156Q150 154 46 166Q35 167 38 157L75 23Q78 15 87 14z',
  'M288 10Q323 11 347 18Q353 20 355 27L383 148Q384 156 376 156Q335 153 297 154Q291 154 290.500 148L282 17Q281.500 10 288 10z',
  'M0 33Q28 23 54 18Q62 17 60 25L20 162Q18 169 10 170L0 172z', 'M371 28Q381 31 390 35V146z',
];
const glass = PANES.join('');
const windows = `<svg class="frame" viewBox="0 0 390 180" preserveAspectRatio="none" aria-hidden="true"><defs>
  <linearGradient id="shell" x2="0" y2="1"><stop stop-color="#1b252b"/><stop offset=".55" stop-color="#34444c"/><stop offset="1" stop-color="#2a2a28"/></linearGradient>
  <linearGradient id="post" x2="1" y2="0"><stop stop-color="#0b1013"/><stop offset=".3" stop-color="#52656e"/><stop offset=".62" stop-color="#2c3a42"/><stop offset="1" stop-color="#0a0e11"/></linearGradient>
  <linearGradient id="lit" x2="0" y2="1"><stop offset=".55" stop-color="#ffb060" stop-opacity="0"/><stop offset="1" stop-color="#ffb060" stop-opacity=".30"/></linearGradient>
  <linearGradient id="glare" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".07"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
  <path d="M0 0H390V180H0z${glass}" fill="url(#shell)" fill-rule="evenodd"/>
  <path d="M268 8H281L291 160H273z M63 14L74 18 36 166 18 172z M356 18L368 24 392 160 384 158z" fill="url(#post)"/>
  <path d="M0 0H390V180H0z${glass}" fill="url(#lit)" fill-rule="evenodd"/>
  <g fill="none"><path d="${glass}" stroke="#05080a" stroke-width="5"/><path d="${glass}" stroke="#7d919b" stroke-opacity=".55" stroke-width="1"/>
  <path d="M67 26L29 160M277 20L282 150M362 32L386 146" stroke="#0a0e11" stroke-width="2.600" stroke-linecap="round" stroke-dasharray="0 11"/><path d="M67.500 25.300L29.500 159.300M277.500 19.300L282.500 149.300" stroke="#90a3ac" stroke-opacity=".6" stroke-width="1" stroke-linecap="round" stroke-dasharray="0 11"/></g>
  <path d="M96 13L190 9 120 156 52 164z" fill="url(#glare)"/>
  <path d="M250 157L176 146M176 146l-52 5" stroke="#080b0d" stroke-width="2.200" fill="none"/><path d="M308 156l44-7" stroke="#080b0d" stroke-width="2" fill="none"/></svg>`;
// 천장 스위치판. 가까운 위쪽이 넓다. 첫 화면과 대기실에서만 보인다
const switches = () => {
  let out = '', n = 7; const rnd = () => (n = n * 16807 % 2147483647) / 2147483647;
  for (let row = 0; row < 4; row++) {
    const y = 5 + row * 10.5, half = 132 - row * 13, step = 9.4 - row * .75;
    for (let x = -half + 7; x < half - 5; x += step) {
      if (rnd() < .12) continue;
      const k = rnd(), X = 262 + x, warm = k < .9 ? '#ffb45c' : k < .96 ? '#5fe08a' : '#ff6a4d', o = (.45 + rnd() * .5).toFixed(2);
      out += k < .45 ? `<path d="M${X.toFixed(1)} ${y}v4.500" stroke="#c9d3d8" stroke-width="1.500" stroke-linecap="round"/><path d="M${(X - 2).toFixed(1)} ${y + 7}h4" stroke="${warm}" stroke-opacity="${o}"/>` : k < .72 ? `<circle cx="${X.toFixed(1)}" cy="${y + 2.500}" r="2.700" fill="#11181c" stroke="${warm}" stroke-opacity="${o}"/><path d="M${X.toFixed(1)} ${y + 2.500}v-2" stroke="#e6ecef"/>` : `<rect x="${(X - 2.800).toFixed(1)}" y="${y}" width="5.600" height="5" rx=".8" fill="${warm}" fill-opacity="${(o * .55).toFixed(2)}" stroke="#0b0f12" stroke-width=".7"/>`;
    }
  }
  return out;
};
const overhead = `<svg class="overhead" viewBox="0 0 390 52" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H390V52H0z" fill="#1b252b"/><path d="M116 0H390V22L354 50H176z" fill="#0b1013"/><path d="M122 0H390V20L351 47H180z" fill="#26343b"/>${[170, 216, 262, 308, 354].map(x => `<path d="M${x} 0L${262 + (x - 262) * .68} 47" stroke="#0c1215" stroke-width="1.600"/>`).join('')}${switches()}</svg>`;
// 창 아래 차양과 자동 조종 조작판
const knob = (x, r = 4.2) => `<circle cx="${x}" cy="19" r="${r}" fill="#101619" stroke="#6b7c85"/><path d="M${x} 19v-${r - .6}" stroke="#ffd9a0" stroke-width="1.200"/>`;
const readout = (x, t) => `<rect x="${x}" y="13.500" width="30" height="11" rx="1.500" fill="#050708" stroke="#46555d" stroke-width=".8"/><text x="${x + 15}" y="22.200" text-anchor="middle">${t}</text>`;
const dash = `<svg class="dash" viewBox="0 0 390 34" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="hood" x2="0" y2="1"><stop stop-color="#3a474e"/><stop offset=".16" stop-color="#1a2226"/><stop offset="1" stop-color="#0c1013"/></linearGradient></defs>
  <path d="M0 34V13Q70 7 150 5Q275 1 390 9V34z" fill="url(#hood)"/><path d="M0 13Q70 7 150 5Q275 1 390 9" fill="none" stroke="#8a7a62" stroke-opacity=".8"/>
  <g class="mcp"><rect x="96" y="10" width="268" height="18" rx="3" fill="#222e34" stroke="#0a0e10"/>${readout(104, '142')}${knob(144)}${readout(158, '073')}${knob(198)}${readout(212, '3000')}${knob(252)}${readout(266, '-700')}${knob(306)}${[318, 333, 348].map((x, i) => `<rect x="${x}" y="13.500" width="11" height="11" rx="1.500" fill="#12191d" stroke="#5c6b73" stroke-width=".8"/><path d="M${x + 3} 16.500h5" stroke="${i ? '#5fe08a' : '#ffb638'}" stroke-width="1.600"/>`).join('')}</g></svg>`;
export const cockpitArt = seat => `<div class="shellwork ${seat ? 'right' : ''}">${windows}${overhead}</div><div class="shellwork">${dash}</div>`;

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

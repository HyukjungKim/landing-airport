// 그림은 모두 이 게임을 위해 새로 그린 SVG
const PIPS = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
export const die = (v, cls = '') => `<svg class="die ${cls}" viewBox="0 0 40 40" aria-hidden="true"><rect x="1.5" y="3" width="37" height="36" rx="9" class="die-side"/><rect x="1.5" y="1" width="37" height="35" rx="9" class="die-face"/>${v ? PIPS[v].map(([x, y]) => `<circle cx="${11 + x * 9}" cy="${9.5 + y * 9}" r="3.3" class="pip"/>`).join('') : '<path d="M12 23q4-6 8-3t8-4" class="fogmark"/>'}</svg>`;

// 옆에서 본 우리 비행기
export const plane = `<g class="ship"><path d="M-24-3l-5-11h7l8 8z" fill="#c9582f"/><path d="M-25-1q3-9 19-9H8q14 0 16 8 0 8-14 9H-12Q-24 7-25-1z" fill="#f2895b"/><path d="M-22 3q16 6 40 1-4 3-10 3H-12q-7 0-10-4z" fill="#c9582f"/><path d="M4-10Q6-17 13-15q7 2 7 8z" fill="#cfeaf0"/><path d="M-9 1l-9 12h8L5 1z" fill="#ffd98a"/><circle cx="-10" cy="-4" r="2.4" fill="#fff3d6"/><circle cx="-2" cy="-4" r="2.4" fill="#fff3d6"/><ellipse cx="26" cy="-1" rx="1.8" ry="10" fill="#fff3d6" opacity=".75" class="prop"/><circle cx="25" cy="-1" r="2.4" fill="#5b3a52"/></g>`;
const other = c => `<path d="M12-2l5-8h-5l-6 5z" fill="${c}"/><path d="M13 0q-2-6-11-6h-8q-8 0-9 5 0 5 8 5H4q8 0 9-4z" fill="${c}"/><path d="M2 0l5 8H1l-7-8z" fill="#fff3d6"/><circle cx="-9" cy="-2" r="1.8" fill="#fff3d6"/>`;
const COLORS = ['#8fb8e8', '#d9a3d0', '#a6cf9a'];

// 잠든 고양이를 닮은 섬
export const island = `<path d="M-8 60Q-6 34 22 24q26-10 50 4l3-15 9 9q8-3 15 1l9-7 1 16q10 12 2 28z" fill="#3e6b5c"/><path d="M22 24q26-10 50 4" fill="none" stroke="#7fae8a" stroke-width="2.5" stroke-linecap="round"/><path d="M80 37q3 3 6 0M94 38q3 3 6 0" stroke="#1f3b38" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M89 43l2 2 2-2" stroke="#e8a59a" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M-8 58q-14-2-12-12 2-7 9-4" stroke="#3e6b5c" stroke-width="7" fill="none" stroke-linecap="round"/><g fill="#ffd98a" class="lamps"><circle cx="16" cy="36" r="2"/><circle cx="27" cy="33" r="2"/><circle cx="38" cy="31.5" r="2"/><circle cx="49" cy="31.5" r="2"/><circle cx="60" cy="33" r="2"/></g>`;
const defs = id => `<defs><linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1c2342"/><stop offset=".6" stop-color="#46466f"/><stop offset="1" stop-color="#a5748a"/></linearGradient><filter id="blur${id}" x="-20%" y="-60%" width="140%" height="220%"><feGaussianBlur stdDeviation="7"/></filter></defs>`;
const stars = '<g fill="#fff3d6">' + [[18, 20, 1.2], [62, 38, .9], [96, 14, 1.4], [150, 28, .9], [188, 12, 1.1], [232, 34, 1.3], [262, 16, .9], [300, 42, 1], [372, 60, 1.1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('') + '</g>';
const moon = '<circle cx="338" cy="28" r="15" fill="#ffe3a6"/><circle cx="331" cy="24" r="13" fill="#2b3056" opacity=".88"/>';

const X = i => 34 + i * 52, Y = i => 62 + i * 6;
// 항로. 뼈대는 한 번만 그리고 바뀌는 부분은 paintRoute가 고친다
export const route = `<svg viewBox="0 0 390 168" preserveAspectRatio="xMidYMid slice" id="route" role="img">${defs('r')}
  <rect width="390" height="168" fill="url(#skyr)"/>${stars}${moon}
  <path d="M0 140q60-10 130-3t150-2 110 3v30H0z" fill="#33446b"/><path d="M0 153q90-8 190 0t200-3v18H0z" fill="#26345a"/>
  <g transform="translate(268 95)">${island}</g>
  <path d="M${X(0)} ${Y(0) + 15}L${X(6)} ${Y(6) + 15}" stroke="#fff3d6" stroke-opacity=".5" stroke-width="2" stroke-dasharray="1 8" stroke-linecap="round"/>
  <g id="fog" filter="url(#blurr)" fill="#e4e4ef"><g class="drift"><ellipse cx="150" cy="118" rx="70" ry="13" opacity=".4"/><ellipse cx="225" cy="76" rx="62" ry="17" opacity=".42"/><ellipse cx="300" cy="112" rx="85" ry="21" opacity=".55"/><ellipse cx="370" cy="78" rx="60" ry="19" opacity=".5"/><ellipse cx="440" cy="110" rx="90" ry="34" opacity=".6"/><ellipse cx="560" cy="90" rx="110" ry="40" opacity=".6"/></g></g>
  <g id="cells"></g><g id="us">${plane}</g></svg>`;
export function paintRoute(root, s, hit) {
  const el = root.querySelector('#route');
  el.setAttribute('aria-label', `항로. 활주로까지 ${6 - s.pos}칸. ` + s.planes.map((n, i) => n && i >= s.pos ? `${i - s.pos + 1}번째 칸에 비행기 ${n}대` : '').filter(Boolean).join(', '));
  el.querySelector('#cells').innerHTML = s.planes.map((n, i) => {
    const k = i - s.pos + 1, near = k >= 1 && k <= 6;
    return `<g transform="translate(${X(i)} ${Y(i)})" class="cell ${hit === i ? 'hit' : ''}">${hit === i ? '<circle r="25" cy="-6" class="ring"/>' : ''}${Array.from({ length: n }, (_, j) => `<g transform="translate(${n > 1 ? (j ? 5 : -5) : 0} ${(i === s.pos ? -26 : -3) - j * 17})">${other(COLORS[(i + j) % 3])}</g>`).join('')}
      <circle cy="15" r="9.5" class="${i === s.pos ? 'dot here' : near ? 'dot' : 'dot off'}"/>${near ? `<text y="19.2" text-anchor="middle">${k}</text>` : ''}</g>`;
  }).join('');
  el.querySelector('#us').style.transform = `translate(${X(s.pos)}px, ${Y(s.pos) - 2}px)`;
  el.querySelector('#fog').style.transform = `translateX(${s.pos * 30}px)`;
}

// 뒤에서 본 비행기 (기울기 계기판)
export const rear = '<path d="M-44 1Q-20-6 0-6T44 1q-20 7-44 5T-44 1z" fill="#ffd98a"/><path d="M-3-24h6l2 18h-10z" fill="#c9582f"/><path d="M-15-19Q0-24 15-19 0-15-15-19z" fill="#f2895b"/><circle r="11" fill="#f2895b"/><circle r="6.5" fill="#fff3d6"/><circle cx="-22" cy="4" r="4" fill="#5b3a52"/><circle cx="22" cy="4" r="4" fill="#5b3a52"/>';

export const cat = '<g><path d="M-19-6l-3-19 15 9zM19-6l3-19-15 9z" fill="#b87840"/><path d="M-16-10l-2-9 8 5zM16-10l2-9-8 5z" fill="#f0b9a0"/><ellipse rx="22" ry="19" fill="#d9995a"/><path d="M-22-3Q-20-20 0-20T22-3Q0-11-22-3z" fill="#7a4a3a"/><ellipse cx="-8" cy="-9" rx="6.5" ry="5" fill="#cfeaf0" stroke="#ffd98a" stroke-width="2"/><ellipse cx="8" cy="-9" rx="6.5" ry="5" fill="#cfeaf0" stroke="#ffd98a" stroke-width="2"/><circle cx="-8" cy="3" r="2.6" fill="#3b2a3a"/><circle cx="8" cy="3" r="2.6" fill="#3b2a3a"/><ellipse cy="9" rx="8" ry="5.5" fill="#f7dfb8"/><path d="M-2 6h4l-2 2.5z" fill="#c9582f"/><path d="M0 8.500q-3 4-5 1M0 8.500q3 4 5 1" stroke="#7a4a3a" stroke-width="1.4" fill="none" stroke-linecap="round"/></g>';
export const rabbit = '<g><path d="M-13-12Q-20-40-9-41-1-40-4-14zM13-12Q20-40 9-41 1-40 4-14z" fill="#f6dfe6"/><path d="M-11-17q-4-17 0-19 4 2 3 19zM11-17q4-17 0-19-4 2-3 19z" fill="#e9a5b8"/><ellipse rx="21" ry="19" fill="#f6dfe6"/><path d="M-21-3Q-19-19 0-19T21-3Q0-10-21-3z" fill="#4c8580"/><ellipse cx="-8" cy="-9" rx="6.500" ry="5" fill="#cfeaf0" stroke="#ffd98a" stroke-width="2"/><ellipse cx="8" cy="-9" rx="6.500" ry="5" fill="#cfeaf0" stroke="#ffd98a" stroke-width="2"/><circle cx="-8" cy="3" r="2.600" fill="#3b2a3a"/><circle cx="8" cy="3" r="2.600" fill="#3b2a3a"/><circle cx="-14" cy="8" r="3.200" fill="#f2b7c4"/><circle cx="14" cy="8" r="3.200" fill="#f2b7c4"/><path d="M-2 6h4l-2 2.500z" fill="#d3738d"/><path d="M0 8.500v2.500" stroke="#a96a7c" stroke-width="1.500"/></g>';
export const face = seat => `<svg class="face" viewBox="-25 -43 50 63" aria-hidden="true">${seat ? rabbit : cat}</svg>`;
export const cup = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M8 15h20v11q0 8-10 8T8 26z" fill="#fff3d6"/><path d="M28 18q7-1 7 5t-8 6" fill="none" stroke="#fff3d6" stroke-width="3"/><ellipse cx="18" cy="15.500" rx="10" ry="3" fill="#7a4a3a"/><path d="M14 10q-2-3 0-5M21 10q-2-3 0-5" stroke="#fff3d6" stroke-width="1.800" fill="none" stroke-linecap="round" opacity=".7"/></svg>';

// 첫 화면과 결과 화면의 큰 그림
export const scene = mood => {
  const id = mood, ship = mood === 'win' ? 'translate(196 176) scale(1.500)' : mood === 'lose' ? 'translate(168 128) rotate(14) scale(1.700)' : 'translate(170 142) rotate(-5) scale(2.600)';
  return `<svg class="scene" viewBox="0 0 390 270" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${defs(id)}<rect width="390" height="270" fill="url(#sky${id})"/>${stars}<g transform="translate(-20 26)">${moon}</g>
  <path d="M0 214q60-14 130-4t150-3 110 4v60H0z" fill="#33446b"/>
  <g transform="${mood === 'win' ? 'translate(98 150) scale(1.900)' : 'translate(268 164) scale(1.050)'}">${island}</g>
  <g filter="url(#blur${id})" fill="#e4e4ef" class="drift"><ellipse cx="60" cy="196" rx="100" ry="20" opacity=".6"/><ellipse cx="330" cy="176" rx="90" ry="${mood === 'win' ? 8 : 17}" opacity=".5"/><ellipse cx="190" cy="240" rx="200" ry="24" opacity=".7"/></g>
  <g transform="${ship}"><g class="${mood === 'win' ? '' : 'bob'}">${mood === 'home' ? `<g transform="translate(-9 -14) scale(.3)">${rabbit}</g><g transform="translate(7 -15) scale(.32)">${cat}</g>` : ''}${plane}</g></g>
  <g filter="url(#blur${id})" fill="#e4e4ef"><ellipse cx="${mood === 'lose' ? 190 : 80}" cy="${mood === 'lose' ? 168 : 262}" rx="130" ry="18" opacity=".65"/></g></svg>`;
};

// 조종석 내부. tools/bake.mjs가 미리 그려 둔 그림을 창 모양에 맞게 골라 풍경 위에 얹는다. 유리 자리는 투명하다
export const SHAPES = { 'home-tall': .82, 'home-low': .53, 'game-tall': .42, 'game-low': .28,
  'wide-home-tall': 1.15, 'wide-home-mid': .72, 'wide-home-low': .5, 'wide-game-tall': .5, 'wide-game-mid': .33, 'wide-game-low': .24 }; // 세로 / 가로. wide는 태블릿과 컴퓨터용
const pic = globalThis.document?.createElement('img');
let host = null, place = 0;
const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => fit());
if (pic) { pic.className = 'cabin'; pic.alt = ''; pic.draggable = false; pic.onload = () => pic.classList.add('on'); }

function fit() {
  if (!host?.isConnected) return;
  const { width, height } = host.getBoundingClientRect(); if (!width || !height) return;
  const kind = (width > 480 ? 'wide-' : '') + (host.closest('.game') && !(host.closest('.landing') && height / width > .6) ? 'game' : 'home'), gap = n => Math.abs(Math.log(height / width / SHAPES[n]));
  const name = Object.keys(SHAPES).filter(n => n.startsWith(kind)).sort((a, b) => gap(a) - gap(b))[0], src = `/cabin/${name}-${place}.webp`;
  if (pic.getAttribute('src') !== src) pic.src = src; // 새 그림이 올 때까지 앞 그림이 남아 있다
}
// 부기장은 좌우를 뒤집는다
export function mountCabin(el, scene, seat) {
  if (!el) return;
  place = scene; pic.classList.toggle('right', seat === 1);
  if (pic.parentNode !== el) { const sky = el.querySelector('.sky'); sky ? sky.after(pic) : el.prepend(pic); }
  if (host !== el) { if (host) watch?.unobserve(host); host = el; watch?.observe(el); }
  fit();
}

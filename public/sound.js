// 으스스한 배경음. 녹음 파일 없이 그 자리에서 합성한다: 낮은 바람, 어긋난 울림, 무전 잡음, 삐걱임.
export const SOUND = { volume: .55, fade: 2.5 };

function noise(ctx, seconds = 4) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0);
  let low = 0;
  for (let i = 0; i < d.length; i++) { low = low * .985 + (Math.random() * 2 - 1) * .12; d[i] = low; }
  const n = Math.min(4000, d.length); for (let i = 0; i < n; i++) d[i] = d[i] * i / n + d[d.length - n + i] * (1 - i / n) * .5; // 이음매를 부드럽게
  return b;
}
const gainTo = (ctx, out, v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };

// ctx에 소리를 짓고, 한 번씩 나는 소리를 부르는 함수를 돌려준다
export function build(ctx, out) {
  const src = noise(ctx);
  const wind = ctx.createBufferSource(); wind.buffer = src; wind.loop = true;
  const band = ctx.createBiquadFilter(); band.type = 'bandpass'; band.frequency.value = 380; band.Q.value = 2.2;
  wind.connect(band); band.connect(gainTo(ctx, out, 1.5)); wind.start();
  const sway = (hz, depth, param) => { const o = ctx.createOscillator(); o.frequency.value = hz; o.connect(gainTo(ctx, param, depth)); o.start(); };
  sway(.07, 170, band.frequency); sway(.031, 90, band.frequency);
  for (const [hz, v] of [[110, .05], [116.5, .045], [164.8, .018], [233, .010]]) { // 살짝 어긋난 음이 서로 울렁인다
    const o = ctx.createOscillator(), g = gainTo(ctx, out, v); o.type = hz < 120 ? 'triangle' : 'sine'; o.frequency.value = hz; o.connect(g); sway(.05 + hz / 4000, v * .6, g.gain); o.start();
  }
  const radio = (at = ctx.currentTime) => { // 멀리서 끊기는 무전
    const n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = gainTo(ctx, out, 0); n.buffer = src; n.playbackRate.value = 3; f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 1.4;
    n.connect(f); f.connect(g); n.start(at, Math.random() * 2, 2.4);
    let t = at; for (let i = 0; i < 7; i++) { g.gain.setTargetAtTime(i % 2 ? .05 : 1.1 + Math.random(), t, .02); t += .08 + Math.random() * .3; } g.gain.setTargetAtTime(0, t, .05);
  };
  const creak = (at = ctx.currentTime) => { // 쇠가 천천히 휘는 소리
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = gainTo(ctx, out, 0), hz = 170 + Math.random() * 90; o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 720; f.Q.value = 7;
    o.frequency.setValueAtTime(hz, at); o.frequency.linearRampToValueAtTime(hz * 1.35, at + 1.1); o.frequency.linearRampToValueAtTime(hz * .8, at + 2.2);
    o.connect(f); f.connect(g); g.gain.setTargetAtTime(.10, at, .5); g.gain.setTargetAtTime(0, at + 1.3, .3); o.start(at); o.stop(at + 3.5);
  };
  const breath = (at = ctx.currentTime) => { // 그림자가 나타날 때. 갑자기 커지지 않고 서서히 다가온다
    for (const [hz, v] of [[311, .045], [329.6, .04], [466, .018]]) { const o = ctx.createOscillator(), g = gainTo(ctx, out, 0); o.frequency.setValueAtTime(hz * .94, at); o.frequency.linearRampToValueAtTime(hz, at + 2.5); o.connect(g); g.gain.linearRampToValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 1.8); g.gain.linearRampToValueAtTime(0, at + 5); o.start(at); o.stop(at + 5.1); }
  };
  return { radio, creak, breath };
}

let ctx = null, main = null, parts = null, on = false, muted = false, next = 0, timer = 0;
const level = () => { if (main) main.gain.setTargetAtTime(on && !muted && !document.hidden ? SOUND.volume : 0, ctx.currentTime, SOUND.fade / 4); };
function tick() {
  if (!on || muted || document.hidden || ctx.state !== 'running') return;
  if (ctx.currentTime > next) { (Math.random() < .55 ? parts.radio : parts.creak)(); next = ctx.currentTime + 9 + Math.random() * 12; }
}
// 화면을 누른 뒤에만 소리를 낼 수 있다. 누를 때마다 불러도 된다
export function wake() {
  if (!on || muted) return;
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  if (!ctx) {
    ctx = new A(); main = ctx.createGain(); main.gain.value = 0;
    const cap = ctx.createDynamicsCompressor(); main.connect(cap); cap.connect(ctx.destination);
    parts = build(ctx, main); next = ctx.currentTime + 6; timer = setInterval(tick, 500);
  }
  if (ctx.state !== 'running') ctx.resume().then(level, () => {});
  level();
}
export function haunt(want) { if (want === on) return; on = want; if (on && navigator.userActivation?.hasBeenActive) wake(); level(); if (!on && ctx) setTimeout(() => { if (!on) ctx.suspend(); }, SOUND.fade * 1000); }
export function mute(want) { muted = want; if (!muted) wake(); level(); }
export function omen() { if (on && !muted && ctx?.state === 'running') parts.breath(); }
document.addEventListener('visibilitychange', () => { if (!ctx) return; level(); if (document.hidden) ctx.suspend(); else if (on && !muted) ctx.resume().catch(() => {}); });

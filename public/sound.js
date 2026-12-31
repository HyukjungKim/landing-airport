// 게임의 모든 소리. 실제 녹음(public/sound, 출처는 README)에 그 자리에서 합성한 소리를 섞는다.
// 녹음을 아직 못 받았거나 받지 못하면 합성한 소리만으로도 모두 들린다
// 배경음은 공항마다 다르고(엔진과 바람, 비, 눈보라, 폐공항의 울림), 효과음은 놓은 칸과 기체의 움직임을 들려준다
export const SOUND = { volume: .55, fade: 2.5 };
const LOOPS = { cabin: 12, rain: 14, breath: 12, rumble: 6, static: 5 }; // 이음매 없이 되풀이되는 녹음과 한 바퀴의 길이(초)
const CLIPS = [...Object.keys(LOOPS), 'thunder1', 'thunder2', 'thunder3', 'motor', 'thud', 'metal', 'latch', 'creak1', 'creak2', 'clap'];
// 녹음을 받아 clips에 채운다. 받지 못한 것은 비워 둔다
export const load = (ctx, clips = {}) => Promise.all(CLIPS.map(async k => { try { const r = await fetch(`/sound/${k}.mp3`); if (r.ok) clips[k] = await ctx.decodeAudioData(await r.arrayBuffer()); } catch { /* 합성한 소리만 쓴다 */ } })).then(() => clips);

function noise(ctx, seconds = 4, white = false) {
  const b = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate), d = b.getChannelData(0);
  let low = 0;
  for (let i = 0; i < d.length; i++) { const r = Math.random() * 2 - 1; low = low * .985 + r * .12; d[i] = white ? r * .5 : low; }
  const n = Math.min(4000, d.length); for (let i = 0; i < n; i++) d[i] = d[i] * i / n + d[d.length - n + i] * (1 - i / n) * .5; // 이음매를 부드럽게
  return b;
}
const gainTo = (ctx, out, v) => { const g = ctx.createGain(); g.gain.value = v; g.connect(out); return g; };

// ctx에 소리를 짓는다. beds: 배경음을 시작하는 함수들, play: 한 번씩 나는 소리들
export function build(ctx, out, clips = {}) {
  const src = noise(ctx), hiss = noise(ctx, 3, true);
  const filter = (to, type, hz, q = 1) => { const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = hz; f.Q.value = q; f.connect(to); return f; };
  const loop = (buffer, to, rate = 1) => { const n = ctx.createBufferSource(); n.buffer = buffer; n.loop = true; n.playbackRate.value = rate; n.connect(to); n.start(); return n; };
  const sway = (hz, depth, param) => { const o = ctx.createOscillator(); o.frequency.value = hz; o.connect(gainTo(ctx, param, depth)); o.start(); };
  const hum = (to, hz, v, type) => { const o = ctx.createOscillator(), g = gainTo(ctx, to, v); o.type = type; o.frequency.value = hz; o.connect(g); o.start(); return g; };
  // 짧은 소리의 재료: 서서히 커졌다 작아지는 잡음과 음
  const puff = (at, { hz, to = hz, q = 1, v, rise = .004, fall, type = 'bandpass', white = true }) => {
    const g = gainTo(ctx, out, 0), f = filter(g, type, hz, q), n = ctx.createBufferSource(); n.buffer = white ? hiss : src; n.loop = true; n.connect(f);
    f.frequency.setValueAtTime(hz, at); f.frequency.exponentialRampToValueAtTime(to, at + rise + fall);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + rise); g.gain.exponentialRampToValueAtTime(v / 500, at + rise + fall); g.gain.linearRampToValueAtTime(0, at + rise + fall + .02);
    n.start(at, Math.random() * 2); n.stop(at + rise + fall + .05);
  };
  const tone = (at, { hz, to = hz, v, rise = .005, hold = 0, fall, type = 'sine', cut = 0 }) => {
    const g = gainTo(ctx, out, 0), o = ctx.createOscillator(); o.type = type; o.connect(cut ? filter(g, 'lowpass', cut) : g);
    o.frequency.setValueAtTime(hz, at); o.frequency.exponentialRampToValueAtTime(to, at + rise + hold + fall);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + rise); g.gain.setValueAtTime(v, at + rise + hold); g.gain.exponentialRampToValueAtTime(v / 500, at + rise + hold + fall); g.gain.linearRampToValueAtTime(0, at + rise + hold + fall + .02);
    o.start(at); o.stop(at + rise + hold + fall + .05);
  };
  // 녹음 틀기. 되풀이되는 녹음은 한 바퀴 안에서 돌린다
  const tape = (name, to, rate = 1) => { const n = ctx.createBufferSource(); n.buffer = clips[name]; n.playbackRate.value = rate; if (LOOPS[name]) { n.loop = true; n.loopStart = .1; n.loopEnd = .1 + LOOPS[name]; } n.connect(to); return n; };
  const clip = (name, at, v, rate = 1) => { if (clips[name]) tape(name, gainTo(ctx, out, v), rate).start(at); return !!clips[name]; };
  const under = (name, to, v) => { if (clips[name]) tape(name, gainTo(ctx, to, v)).start(0, Math.random() * 4 + .1); return !!clips[name]; }; // 배경에 깔기
  const swell = (name, at, v, rise, hold, fall, rate = 1) => { // 서서히 커졌다 작아지게 깔기
    if (!clips[name]) return false;
    const g = gainTo(ctx, out, 0), n = tape(name, g, rate); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + rise); g.gain.setValueAtTime(v, at + rise + hold); g.gain.linearRampToValueAtTime(0, at + rise + hold + fall);
    n.start(at, Math.random() * 3 + .1); n.stop(at + rise + hold + fall + .05); return true;
  };
  const any = (...a) => a[Math.floor(Math.random() * a.length)];
  const bell = (at, hz, v, fall) => { tone(at, { hz, v, fall }); tone(at, { hz: hz * 2, v: v * .3, fall: fall * .6 }); };
  const tock = (at, v = .5) => { v *= 1.7; puff(at, { hz: 1900 + Math.random() * 1100, q: 2.5, v, fall: .035 }); tone(at, { hz: 420 + Math.random() * 120, to: 210, v: v * .45, fall: .06 }); };
  const clunk = (at, v = .5) => { tone(at, { hz: 190, to: 85, v, fall: .22 }); puff(at, { hz: 700, q: 1, v: v * .7, fall: .09 }); };

  const cabin = (to, v = 1) => { // 엔진과 객실의 고른 소리. 폰 스피커에서도 들리도록 너무 낮지 않게
    if (under('cabin', to, .5 * v)) v *= .45; // 실제 비행기 안에서 녹음한 소리
    loop(src, filter(gainTo(ctx, to, .17 * v), 'lowpass', 520, .4)); loop(hiss, filter(gainTo(ctx, to, .022 * v), 'bandpass', 900, .5));
    sway(.09, .005 * v, hum(to, 146, .009 * v, 'triangle').gain); hum(to, 147.3, .008 * v, 'triangle'); hum(to, 292.5, .004 * v, 'sine');
  };
  const gale = (to, v, hz) => { const g = gainTo(ctx, to, v), f = filter(g, 'bandpass', hz, 2.4); loop(src, f); sway(.13, hz * .4, f.frequency); sway(.047, hz * .25, f.frequency); sway(.11, v * .6, g.gain); };
  const beds = {
    calm: to => cabin(to),
    windy: to => { cabin(to, .8); gale(to, .75, 520); },
    storm: to => { cabin(to, .8); if (!under('rain', to, .42)) loop(hiss, filter(gainTo(ctx, to, .075), 'highpass', 2600, .4)); gale(to, .35, 340); },
    snow: to => { cabin(to, .7); gale(to, .7, 780); gale(to, .35, 1250); },
    haunt: to => {
      under('cabin', to, .22);
      const band = filter(gainTo(ctx, to, 1.5), 'bandpass', 380, 2.2); loop(src, band); sway(.07, 170, band.frequency); sway(.031, 90, band.frequency);
      for (const [hz, v] of [[110, .05], [116.5, .045], [164.8, .018], [233, .010]]) sway(.05 + hz / 4000, v * .6, hum(to, hz, v, hz < 120 ? 'triangle' : 'sine').gain); // 살짝 어긋난 음이 서로 울렁인다
    },
  };

  const chatter = (at, words, v) => { // 멀리서 끊기는 무전
    swell('static', at, .16 * v, .03, words * .17 + .1, .12);
    const g = gainTo(ctx, out, 0), n = ctx.createBufferSource(); n.buffer = src; n.playbackRate.value = 3; n.connect(filter(g, 'bandpass', 1700, 1.4)); n.start(at, Math.random() * 2, words * .23 + .6);
    let t = at; for (let i = 0; i < words; i++) { g.gain.setTargetAtTime(i % 2 ? .05 : v * (1 + Math.random()), t, .02); t += .08 + Math.random() * .26; } g.gain.setTargetAtTime(0, t, .05);
  };
  const play = {
    murmur: at => chatter(at, 7, 1.1),
    far: at => clip(any('thunder1', 'thunder2', 'thunder3'), at, .22, .75), // 멀리서 치는 천둥
    creak: at => { // 쇠가 천천히 휘는 소리
      if (clip(any('creak1', 'creak2'), at, .16, .5 + Math.random() * .25)) return;
      const o = ctx.createOscillator(), g = gainTo(ctx, out, 0), hz = 170 + Math.random() * 90; o.type = 'sawtooth'; o.connect(filter(g, 'bandpass', 720, 7));
      o.frequency.setValueAtTime(hz, at); o.frequency.linearRampToValueAtTime(hz * 1.35, at + 1.1); o.frequency.linearRampToValueAtTime(hz * .8, at + 2.2);
      g.gain.setTargetAtTime(.45, at, .5); g.gain.setTargetAtTime(0, at + 1.3, .3); o.start(at); o.stop(at + 3.5);
    },
    breath: at => { // 그림자가 나타날 때. 갑자기 커지지 않고 서서히 다가온다
      swell('breath', at, .3, 1.8, .6, 2.4, .8);
      for (const [hz, v] of [[311, .045], [329.6, .04], [466, .018]]) { const o = ctx.createOscillator(), g = gainTo(ctx, out, 0); o.frequency.setValueAtTime(hz * .94, at); o.frequency.linearRampToValueAtTime(hz, at + 2.5); o.connect(g); g.gain.linearRampToValueAtTime(0, at); g.gain.linearRampToValueAtTime(v, at + 1.8); g.gain.linearRampToValueAtTime(0, at + 5); o.start(at); o.stop(at + 5.1); }
    },
    roll: at => { let t = at; clip('thud', at, .2, 1.5); clip('thud', at + .12, .14, 1.9); for (let i = 0; i < 9; i++) { tock(t, .55 - i * .045); t += .045 + i * .012 + Math.random() * .03; } },
    place: at => { tock(at, .45); clip('thud', at, .2, 1.7); },
    axis: at => { tock(at); puff(at + .05, { hz: 300, to: 480, q: 1.2, v: .5, rise: .3, fall: .5, white: false }); },
    engine: at => { tock(at); puff(at + .05, { hz: 260, to: 900, q: .9, v: 1.3, rise: .9, fall: 1.1, white: false }); tone(at + .05, { hz: 150, to: 290, v: .05, rise: .8, fall: 1.1, type: 'sawtooth', cut: 900 }); },
    gear: at => { tock(at, .4); if (clip('motor', at + .06, .62)) { clip('metal', at + 1.15, .55, .9); return clunk(at + 1.2, .4); } tone(at + .08, { hz: 118, to: 150, v: .16, rise: .08, hold: .55, fall: .12, type: 'sawtooth', cut: 800 }); clunk(at + .8, .6); clunk(at + .92, .35); },
    flap: at => { tock(at, .4); if (clip('motor', at + .06, .34, 1.5)) return void clip('latch', at + .85, .22); tone(at + .08, { hz: 330, to: 410, v: .07, rise: .06, hold: .5, fall: .15, type: 'sawtooth', cut: 1500 }); clunk(at + .74, .28); },
    brake: at => { clunk(at, .5); clip('latch', at, .32, .8); puff(at + .06, { hz: 3200, to: 1500, q: .7, v: .16, rise: .02, fall: .4 }); },
    radio: at => { puff(at, { hz: 2100, q: 1, v: .28, fall: .07 }); chatter(at + .1, 5, .9); puff(at + .95, { hz: 1700, q: 1, v: .22, fall: .06 }); },
    coffee: at => { tock(at, .3); for (let i = 0; i < 11; i++) tone(at + .1 + i * .065 + Math.random() * .03, { hz: 430 + i * 38, to: 640 + i * 52, v: .16, fall: .06 }); puff(at + .1, { hz: 1500, to: 2300, q: .8, v: .16, rise: .1, fall: .75 }); },
    turn: at => { bell(at, 659, .24, .7); bell(at + .16, 880, .21, .9); }, // 내 차례를 알리는 객실 차임
    warn: at => { for (const t of [0, .24]) tone(at + t, { hz: 494, v: .24, hold: .09, fall: .06, type: 'triangle' }); },
    thunder: at => { if (clip(any('thunder1', 'thunder2', 'thunder3'), at, 1.25)) return puff(at + .12, { hz: 200, to: 80, q: .4, v: .8, rise: .25, fall: 3, white: false }); puff(at, { hz: 1100, to: 200, q: .5, v: .8, rise: .03, fall: .5, white: false }); puff(at + .12, { hz: 260, to: 90, q: .4, v: 1.7, rise: .25, fall: 3.2, white: false }); },
    final: at => puff(at, { hz: 700, to: 260, q: .8, v: 1.2, rise: 2.6, fall: 1.2, white: false }), // 엔진을 줄이며 내려간다
    touch: at => { // 바퀴가 닿고, 역추진하며 달리다 선다
      swell('rumble', at + .05, .75, .08, 1.2, 3.2);
      for (const [t, v] of [[0, .42], [.14, .34]]) { puff(at + t, { hz: 1500, to: 900, q: 5, v, rise: .015, fall: .2 }); clunk(at + t, .75); }
      puff(at + .1, { hz: 240, to: 110, q: .5, v: 1.5, rise: .1, fall: 4, white: false }); puff(at + .5, { hz: 420, to: 260, q: .7, v: 1.8, rise: .9, fall: 2.2, white: false });
    },
    win: at => { [523, 659, 784, 1047].forEach((hz, i) => bell(at + i * .17, hz, .15, 1.8)); clip('clap', at + .5, .5); }, // 무사히 내리면 승객들이 손뼉을 친다
    crash: at => { clip('metal', at, .8, .55); swell('rumble', at, .8, .02, .3, 1.6); tone(at, { hz: 150, to: 48, v: .7, fall: .9 }); puff(at, { hz: 520, to: 120, q: .5, v: 1.4, rise: .02, fall: 1.6, white: false }); tone(at + .5, { hz: 330, to: 220, v: .1, rise: .1, fall: 1.4, type: 'triangle' }); },
  };
  return { beds, play };
}

const BED = ['calm', 'calm', 'calm', 'windy', 'storm', 'snow', 'haunt']; // 풍경 번호마다
let ctx = null, main = null, parts = null, taped = false, bed = null, muted = false, next = 0;
const layers = {};
const running = () => bed && !muted && ctx?.state === 'running' && !document.hidden;
const level = () => {
  if (!main) return;
  main.gain.setTargetAtTime(bed && !muted && !document.hidden ? SOUND.volume : 0, ctx.currentTime, bed && !muted ? SOUND.fade / 4 : .15);
  if (bed && taped && !layers[bed]) parts.beds[bed](layers[bed] = gainTo(ctx, main, 0));
  for (const k in layers) layers[k].gain.setTargetAtTime(k === bed ? 1 : 0, ctx.currentTime, SOUND.fade / 4);
};
function tick() {
  if (!running() || ctx.currentTime < next) return;
  if (next) parts.play[bed === 'haunt' && Math.random() > .55 ? 'creak' : bed === 'storm' && Math.random() > .4 ? 'far' : 'murmur'](ctx.currentTime);
  next = ctx.currentTime + (bed === 'haunt' ? 9 : 22) + Math.random() * (bed === 'haunt' ? 12 : 25); // 보통 공항에서는 무전이 드물게 들린다
}
// 화면을 누른 뒤에만 소리를 낼 수 있다. 누를 때마다 불러도 된다
export function wake() {
  if (!bed || muted) return;
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  if (!ctx) {
    ctx = new A(); main = ctx.createGain(); main.gain.value = 0;
    const cap = ctx.createDynamicsCompressor(); main.connect(cap); cap.connect(ctx.destination);
    const clips = {}, go = () => { if (!taped) { taped = true; level(); } }; // 배경음은 녹음을 받은 뒤에, 늦어도 4초 뒤에 시작한다
    parts = build(ctx, main, clips); setInterval(tick, 500); load(ctx, clips).then(go); setTimeout(go, 4000);
  }
  if (ctx.state !== 'running') ctx.resume().then(level, () => {});
  level();
}
// 비행 중인 공항의 풍경 번호. 비행 중이 아니면 null
export function ambience(scene) {
  const want = scene === null ? null : BED[scene] ?? 'calm';
  if (want === bed) return;
  bed = want; next = 0;
  if (bed && navigator.userActivation?.hasBeenActive) wake();
  level();
  if (!bed && ctx) setTimeout(() => { if (!bed) ctx.suspend(); }, SOUND.fade * 1000);
}
export function mute(want) { muted = want; if (!muted) wake(); level(); }
export function play(name, wait = 0) { if (running()) parts.play[name](ctx.currentTime + .01 + wait); }
document.addEventListener('visibilitychange', () => { if (!ctx) return; level(); if (document.hidden) ctx.suspend(); else if (bed && !muted) ctx.resume().catch(() => {}); });

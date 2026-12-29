import { AIRPORTS, CONFIG as C, CRUISE, PEOPLE } from './config.js';
import { act, after, brakePower, canDrop, checklist, newGame, preview, radioCell, ready, slotsFor, brokenOf, roundsOf, runwayOf, view, windOf } from './engine.js';
import { gauge, mainTopic } from './gauge.js';
import { mountCabin } from './cabin.js';
import { choose } from './bot.js';
import { ambience, mute, play, wake } from './sound.js';
import { DEVICE, WHY, advice, alertOf } from './advice.js';
import { attitude, badge, cup, die, navArt, speaker, synoptic } from './art.js';
import { mountSky, setSky, watchSway } from './sky.js';

const $ = (q, el = document) => el.querySelector(q), app = $('#app'), sheet = $('#sheet');
const store = (box, k, v) => { try { if (v === undefined) return JSON.parse(box.getItem('fog.' + k)); v === null ? box.removeItem('fog.' + k) : box.setItem('fog.' + k, JSON.stringify(v)); } catch { return null; } };
const airport = id => AIRPORTS.find(a => a.id === id && a.open) || AIRPORTS[0], airportName = id => airport(id).name;
const ports = id => `<div class="picker"><ul class="ports" aria-label="공항 고르기">${AIRPORTS.map((a, i) => `<li><button data-port="${a.id}" aria-pressed="${a.id === id}"><b>${a.name}</b><span>${a.special ? '번외' : `${i + 1}단계`} ${a.level}</span><span class="tag">${a.tag}</span></button></li>`).join('')}</ul><p class="small">${airport(id).about}</p></div>`;
let port = airport(store(localStorage, 'port')).id;
let toastTimer;
const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3500); };

let net = null; // { code, token, ws, msg, up }
let lesson = null; // 따라 하는 연습
let solo = null; // 컴퓨터와 혼자 날기: { game, seat }
let sel = null; // { die, delta, slot }
let myTurn = false, overSeen = false, lastOmen = 0;
let quiet = store(localStorage, 'quiet') === true; mute(quiet);
const WINDOW = `<div class="glass"></div>`;
const now = () => lesson ? { game: lesson.game, seat: lesson.seat, here: [true, true] } : solo ? { game: view(told(solo.game, solo.seat), solo.seat), seat: solo.seat, here: [true, true] } : net?.msg;

/* ---------- 연결 ---------- */
async function api(path, body = {}) {
  const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null);
  const o = await r?.json().catch(() => null);
  if (!o) throw new Error('인터넷 연결을 확인해 주세요');
  if (o.error) throw new Error(o.error);
  return o;
}
function enter({ code, token }) {
  leave(false);
  store(sessionStorage, 'seat', { code, token }); store(localStorage, 'seat', { code, token });
  history.replaceState(null, '', '/?room=' + code);
  net = { code, token, ws: null, msg: null, up: false, tries: 0 };
  dial(net); render();
}
function dial(n) {
  if (net !== n) return;
  clearTimeout(n.retry);
  const ws = n.ws = new WebSocket(`${location.origin.replace('http', 'ws')}/api/rooms/${n.code}/ws?token=${n.token}`);
  n.heard = Date.now();
  ws.onmessage = e => {
    if (net !== n || n.ws !== ws) return;
    n.heard = Date.now();
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    n.busy = false;
    if (m.type === 'error') { toast(m.message); return render(); }
    n.up = true; n.tries = 0;
    if (m.game?.seq !== n.msg?.game?.seq || m.game?.phase !== n.msg?.game?.phase) sel = null;
    n.msg = m; render();
  };
  ws.onclose = e => {
    if (net !== n || n.ws !== ws) return;
    if (e.code === 4004) { store(localStorage, 'seat', null); leave(); return toast('이 자리는 다른 화면에서 이어받았거나 방이 사라졌어요'); }
    n.up = n.busy = false; render();
    n.retry = setTimeout(() => dial(n), Math.min(8000, 500 * 2 ** n.tries++));
  };
}
setInterval(() => {
  if (!net) return;
  if (net.ws.readyState === 1) net.ws.send('ping');
  if (Date.now() - net.heard > 22000 && net.ws.readyState < 2) redial();
}, 10000);
function redial() { const n = net, old = n.ws; n.up = false; dial(n); old.onclose = old.onmessage = null; old.close(); render(); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && net) { if (net.ws.readyState > 1 || Date.now() - net.heard > 15000) redial(); awake(); } });
addEventListener('online', () => net && redial());
function send(m) {
  if (!net || net.ws.readyState !== 1) return toast('다시 연결하는 중이에요. 잠시만 기다려 주세요');
  net.busy = true; net.ws.send(JSON.stringify(m)); render();
}
function leave(draw = true) {
  if (net) { const n = net; net = null; clearTimeout(n.retry); n.ws?.close(); }
  lesson = solo = sel = null; store(sessionStorage, 'solo', null); sheet.hidden = true; overSeen = false;
  store(sessionStorage, 'seat', null);
  if (draw) { history.replaceState(null, '', '/'); render(); }
}
let lock;
async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* 지원하지 않는 화면 */ } }

/* ---------- 첫 화면과 대기실 ---------- */
function home() {
  const last = store(localStorage, 'seat');
  app.innerHTML = `<main class="home">${WINDOW}<div class="body">
    <div><h1>안개 속 활주로</h1><p>둘이서 주사위를 나눠 놓아 비행기를 내리는 협동 게임이에요.</p></div>
    ${last ? `<button class="btn" data-do="resume">${last.code}번 방 이어서 하기</button>` : ''}
    <button class="btn ${last ? 'quiet' : ''}" data-do="create">방 만들기</button>
    <form class="enter"><input id="code" inputmode="numeric" autocomplete="off" maxlength="6" placeholder="방 번호 6자리" aria-label="방 번호 6자리"><button class="btn quiet">들어가기</button></form>
    <button class="btn quiet" data-do="practice">처음이라면, 혼자 해보기</button>
    ${ports(port)}
  </div></main>`;
}
function lobby({ seat, here, joined, code, airport: id }) {
  const full = here[0] && here[1];
  app.innerHTML = `<main class="home wait">${WINDOW}<div class="body">
    <div><div class="code">${code}</div><p class="small">같이 할 사람에게 이 번호나 초대 링크를 보내 주세요.</p></div>
    <button class="btn ${full ? 'quiet' : ''}" data-do="share">초대 링크 보내기</button>
    <button class="btn" data-do="start" ${full ? '' : 'disabled'}>${full ? '출발하기' : PEOPLE[1 - seat].obj + ' 기다리고 있어요'}</button>
    <div class="seats">${PEOPLE.map((p, i) => `<div class="seat ${i === seat ? 'me' : ''} ${here[i] ? '' : 'away'}">${badge(i)}<b>${p.name}</b><span class="small">${p.role}, ${i === seat ? '나' : here[i] ? '들어옴' : joined[i] ? '연결 끊김' : '대기 중'}</span></div>`).join('')}</div>
    ${ports(id)}
    <button class="btn quiet" data-do="swap">${PEOPLE[1 - seat].role}으로 역할 바꾸기</button>
    <div class="row"><button class="link" data-do="help">규칙 보기</button><button class="link" data-do="leave">나가기</button></div>
  </div></main>`;
}

/* ---------- 조종석 ---------- */
const lessonStep = () => lesson && lesson.steps[lesson.n];
function frame() {
  if ($('.game')) return;
  app.innerHTML = `<main class="game"><header class="bar"></header><div class="glass"><div class="lamps"></div></div><div class="nav"></div><div class="news" aria-live="polite"></div>
    <section class="deck" aria-label="조종석 계기판">
      <div class="line duo"><div class="group c0" data-g="axis0"></div><div class="dial" id="tilt" data-why="axis"></div><div class="group c1" data-g="axis1"></div></div>
      <div class="line duo"><div class="group c0" data-g="engine0"></div><div class="dial" id="engine"></div><div class="group c1" data-g="engine1"></div></div>
      <div class="line parts"><div class="group c0" data-g="gears"></div><div class="group c1" data-g="flaps"></div></div>
      <div class="line gearbox"><div class="group c0" data-g="brakes"></div><div class="group c0" data-g="radio0"></div><div class="group c1" data-g="radio1"></div></div>
      <div class="group cs" data-g="coffee"></div>
    </section><section class="tray"></section></main>`;
  $('#tilt').innerHTML = `${attitude}<div class="craft"></div>`;
}
let topic = null; // 기준을 보려고 눌러 본 칸
const zoneStart = (g, i) => { let n = 0; return i > 0 && g.zones.some(z => (n += z.n) === i); };
const gaugeText = g => { let i = 0; return g.zones.map(z => `${g.cells.slice(i, i += z.n).map(c => c.t).join(', ')}: ${z.text}`).join('. '); };
const m0 = () => now().game;
function slot(id, { v, who, label, mine, legal, extra = '' }) {
  const can = mine && legal.includes(id), pick = can && sel?.slot === id;
  const shown = pick ? die(sel.v, 't' + who) : v ? die(v, 't' + who) : brokenOf(m0()) === id.replace(/\d$/, '') ? '고장' : label;
  const out = !v && brokenOf(m0()) === id.replace(/\d$/, '');
  return `<button class="slot k-${id.replace(/\d$/, '')} ${out ? 'out' : ''} ${v ? 'full' : ''} ${pick ? 'pick ghost' : can ? 'can' : ''}" ${can ? `data-slot="${id}"` : 'disabled'} aria-label="${extra} ${v ? `${v} 놓임` : can ? '놓을 수 있음' : '비어 있음'}">${shown}</button>`;
}
const group = (key, title, inner) => { const why = key.replace(/\d$/, '').replace(/^(gear|flap|brake)s$/, '$1'); $(`[data-g=${key}]`).dataset.why = why; $(`[data-g=${key}]`).innerHTML = `<h3><button data-why="${why}" aria-label="${title} 설명">${title}<i>?</i></button></h3><div class="slots">${inner}</div>`; };

function cockpit({ game: s, seat }, legal) {
  const me = i => seat === i;
  $('.deck').classList.toggle('dim', !!sel);
  for (const i of [0, 1]) for (const [k, n] of [['axis', '기울기'], ['engine', '엔진']])
    group(k + i, n, slot(k, { v: s.slots[k][i], who: i, label: '필수', mine: me(i), legal, extra: `${PEOPLE[i].role} ${n}` }));
  group('gears', '바퀴 내리기', C.gears.map((g, i) => slot('gear' + i, { v: s.gears[i], who: 0, label: g.join('·'), mine: me(0), legal, extra: `바퀴 ${g.join(', ')}` })).join(''));
  group('flaps', '날개 펴기 (왼쪽부터)', C.flaps.map((g, i) => slot('flap' + i, { v: s.flaps[i], who: 1, label: g.join('·'), mine: me(1), legal, extra: `날개 ${g.join(', ')}` })).join(''));
  const radio = (i, j) => slot('radio' + j, { v: s.slots.radio[i][j], who: i, label: '무전', mine: me(i), legal, extra: `${PEOPLE[i].role} 무전` });
  group('brakes', `브레이크 (제동력 ${brakePower(s)})`, C.brakes.map((b, i) => slot('brake' + i, { v: s.brakes[i], who: 0, label: b, mine: me(0), legal, extra: `브레이크 ${b}` })).join(''));
  group('radio0', '무전', radio(0, 0));
  group('radio1', '무전', radio(1, 0) + radio(1, 1));
  group('coffee', `커피 ${s.coffee}잔`, Array.from({ length: C.coffeeMax }, (_, i) => {
    const next = i === s.coffee, can = next && legal.includes('coffee'), pick = can && sel?.slot === 'coffee';
    return `<button class="slot k-coffee ${i >= s.coffee && brokenOf(s) === 'coffee' ? 'out' : ''} ${i < s.coffee ? 'full' : ''} ${pick ? 'pick' : can ? 'can' : ''}" ${can ? 'data-slot="coffee"' : 'disabled'} aria-label="커피 ${i + 1}번 자리">${pick ? die(sel.v, 't' + seat) : i < s.coffee ? cup : brokenOf(s) === 'coffee' ? '고장' : '빈 잔'}</button>`;
  }).join(''));

  const lean = s.tilt ? `${s.tilt < 0 ? '왼쪽' : '오른쪽'} ${Math.abs(s.tilt)}칸` : '수평';
  $('#adi').setAttribute('aria-label', `자세계. ${lean}`);
  $('.craft').innerHTML = `${synoptic(s)}<b class="${Math.abs(s.tilt) === 2 ? 'warn' : s.tilt ? '' : 'good'}">${lean}</b>`;
  // 가운데 기준판: 올려 본 칸, 눌러 본 칸, 연습에서 놓을 칸 순서로 그 칸의 기준을 보여 준다
  const on = (sel?.slot || topic || lessonStep()?.slot || mainTopic(s, seat, !lesson && s.phase === 'place' && s.turn === seat ? advice(s, seat)[0] : '')).replace(/\d$/, ''), g = gauge(s, seat, on, { v: sel?.v, aim: sel?.slot === on });
  for (const el of document.querySelectorAll('.group')) el.classList.toggle('lit', el.dataset.why === on);
  $('#engine').dataset.why = on;
  $('#engine').innerHTML = `<div class="gauge" style="--n:${g.cells.length}" role="img" aria-label="${g.title.join(', ')}. ${gaugeText(g)}"><p>${g.title.map(t => `<span>${t}</span>`).join('')}</p>${g.zones.map(z => `<b style="grid-column:span ${z.n}">${z.text}</b>`).join('')}${g.zones.flatMap(z => Array(z.n).fill(z.kind)).map((k, i, a) => `<i class="z-${k} ${g.cells[i].on ? 'on' : ''} ${zoneStart(g, i) ? 'cut' : ''}">${g.cells[i].t}</i>`).join('')}</div>`;
}

const PLACE = { axis: '기울기', engine: '엔진', gear: '바퀴', flap: '날개', brake: '브레이크', radio: '무전', coffee: '커피', drop: '바닥' };
const said = (l, seat) => `${l.seat === seat ? '내가' : PEOPLE[l.seat].sub} ${PLACE[l.slot.replace(/\d$/, '')]}에 ${l.v}${l.delta ? `(커피 ${Math.abs(l.delta)}잔)` : ''}. ${l.notes.join(' ')}`;
function todo(s) {
  const c = checklist(s), missed = s.phase === 'over' && s.round === roundsOf(s) && s.pos === runwayOf(s); // 착륙에 실패했으면 무엇이 모자랐는지 표시한다
  const item = (ok, t) => `<span class="${ok ? 'ok' : missed ? 'no' : ''}">${ok ? '✓ ' : missed ? '✕ ' : ''}${t}</span>`;
  return `<div class="todo">${item(s.pos === runwayOf(s), s.pos === runwayOf(s) ? '활주로 도착' : `활주로까지 ${runwayOf(s) - s.pos}칸`)}${item(!c.planes, c.planes ? `비행기 ${c.planes}대` : '비행기 없음')}${item(!c.gears, c.gears ? `바퀴 ${c.gears}개 남음` : '바퀴 완료')}${item(!c.flaps, c.flaps ? `날개 ${c.flaps}개 남음` : '날개 완료')}${item(!c.tilt, c.tilt ? `기울기 ${Math.abs(c.tilt)}칸` : '수평')}${item(missed ? c.brake : brakePower(s) === Math.max(...C.brakes), `제동력 ${brakePower(s)}${missed && c.total ? `, 엔진 합 ${c.total}` : ''}`)}</div>`;
}
function tray({ game: s, seat, here }, look) {
  const mate = 1 - seat, wait = !here[mate], step = lessonStep(), el = $('.tray');
  if (s.phase === 'brief') {
    const mine = s.ready[seat];
    const tips = step ? [step.why, step.todo] : [alertOf(s, seat, !!solo), ...advice(s, seat)].filter(Boolean).slice(0, 2);
    el.innerHTML = `<div class="brief"><h2>${step ? step.title : `${s.round}라운드 작전 회의`}</h2>${tips.map((t, i) => `<p class="tip ${!i && !step && alertOf(s, seat, !!solo) ? 'storm' : ''}">${t}</p>`).join('')}${step ? '' : todo(s)}</div>
      <button class="btn ${mine ? 'quiet' : ''}" data-do="ready">${step ? '주사위 굴리기' : mine ? '준비 취소' : '준비 완료'}</button>${step ? '' : `<p class="small">${s.ready[mate] ? `${PEOPLE[mate].name}: 준비 완료` : `${PEOPLE[mate].name}: ${wait ? '연결 끊김' : '생각하는 중'}`}. ${(s.round - 1) % 2 === seat ? '내가' : PEOPLE[mate].sub} 먼저 놓아요.</p>`}`;
    return;
  }
  const turn = s.phase === 'place' && s.turn === seat, d = sel && s.dice[seat].find(x => x.id === sel.die);
  const say = step || s.phase === 'over' ? '' : !turn ? `${PEOPLE[mate].sub} 놓을 차례예요.` : !sel ? `<span><b>내 차례!</b> ${advice(s, seat)[0] || '남은 주사위를 골라 밝은 칸에 놓으세요.'}</span>` : look ? look.text : canDrop(s, seat) ? '놓을 수 있는 칸이 없어요. 하나를 내려놓아 주세요.' : slotsFor(s, seat, sel.v).length ? '밝은 칸을 눌러 보세요. 놓으면 어떻게 되는지 알려 줘요.' : '이 눈으로 놓을 칸이 없어요.';
  const next = step && turn ? guideFor(step, d, look) : {};
  el.innerHTML = `<div class="who" ${step ? 'hidden' : ''}><span class="theirs">${badge(mate)}${PEOPLE[mate].name} ${s.dice[mate].map(() => die(0)).join('') || '다 놓음'}</span><span class="hush">${lesson ? '연습' : s.phase === 'over' ? '' : solo ? '컴퓨터와 날기' : '쉿, 대화 금지'}</span></div>
    <div class="hand">${s.dice[seat].map(x => `<button class="d ${sel?.die === x.id ? 'on' : ''} ${next.die === x.id ? 'pulse' : ''}" data-die="${x.id}" ${turn ? '' : 'disabled'} aria-label="주사위 ${x.v}" aria-pressed="${sel?.die === x.id}">${die(x.id === sel?.die ? sel.v : x.v, 't' + seat)}</button>`).join('') || '<span class="small">내 주사위를 모두 놓았어요.</span>'}
      ${d && s.coffee ? `<div class="step"><button data-step="-1" class="${next.minus ? 'pulse' : ''}" aria-label="커피로 눈 1 줄이기" ${ok(s, d, sel.delta - 1) ? '' : 'disabled'}>−</button><span>커피<br>${Math.abs(sel.delta)}/${s.coffee}</span><button data-step="1" aria-label="커피로 눈 1 늘리기" ${ok(s, d, sel.delta + 1) ? '' : 'disabled'}>+</button></div>` : ''}</div>
    ${step ? `<div class="coach">${turn ? `<p>${look ? look.text : step.why}</p><b>${next.text}</b>` : `<p>${PEOPLE[mate].sub} 주사위를 놓고 있어요.</p>`}</div>` : `<div class="say ${look?.bad ? 'bad' : ''}" aria-live="polite">${say}</div>`}
    ${turn && canDrop(s, seat) && sel && !sel.slot ? '<button class="btn quiet" data-do="drop">이 주사위 내려놓기</button>' : `<button class="btn ${look && step ? 'pulse' : ''}" data-do="confirm" ${look && !net?.busy ? '' : 'disabled'}>${look ? '여기에 확정' : '확정'}</button>`}`;
}
// 연습에서 지금 눌러야 할 것 하나만 가리킨다
function guideFor(step, d, look) {
  if (look) return { text: '확정을 누르세요.' };
  if (!d || d.v !== step.from) return { die: step.die, text: `주사위 ${after(step.from, '을', '를')} 누르세요.` };
  if (sel.v !== step.v) return { minus: true, text: `− 를 눌러 ${after(step.from, '을', '를')} ${step.v}로 바꾸세요.` };
  return { text: `반짝이는 ${PLACE[step.slot.replace(/\d$/, '')]} 칸을 누르세요.` };
}
const ok = (s, d, delta) => Math.abs(delta) <= s.coffee && d.v + delta >= 1 && d.v + delta <= 6;

function render() {
  const place = airport(now()?.game?.airport ?? net?.msg?.airport ?? port), spooky = place.id === 'shadow' && !!now()?.game;
  ambience(now()?.game ? place.scene : null);
  const m = now(), key = document.activeElement?.dataset;
  const focus = key && (key.do ? `[data-do="${key.do}"]` : key.die ? `[data-die="${key.die}"]` : key.slot ? `[data-slot="${key.slot}"]` : key.step ? `[data-step="${key.step}"]` : null);
  if (!net && !lesson && !solo) home();
  else if (!m) app.innerHTML = `<main class="home">${WINDOW}<div class="body"><h1>${net.code}번 방으로 가는 중</h1><button class="link" data-do="leave">첫 화면으로</button></div></main>`;
  else if (!m.game) { if (overSeen) { overSeen = false; sheet.hidden = true; } lobby(m); if (!net.up) toast('다시 연결하는 중이에요'); }
  else {
    frame(); awake();
    const s = m.game, mine = s.phase === 'place' && s.turn === m.seat, d = sel && s.dice[m.seat].find(x => x.id === sel.die);
    if (!mine || !d) sel = null;
    if (sel) sel.v = d.v + sel.delta;
    let legal = sel ? slotsFor(s, m.seat, sel.v).filter(k => k !== 'coffee' || !sel.delta) : [];
    if (lesson && sel) legal = legal.filter(k => k === lessonStep()?.slot && sel.v === lessonStep().v);
    if (sel?.slot && !legal.includes(sel.slot)) sel.slot = null;
    const look = sel?.slot ? preview(s, m.seat, { die: sel.die, slot: sel.slot, delta: sel.delta }) : null;
    $('.game').classList.toggle('haunt', spooky);
    const seen = s.event?.ghost !== undefined ? s.round : 0; if (seen && seen !== lastOmen) play('breath'); lastOmen = seen;
    $('.bar').innerHTML = `<b>${s.round}라운드</b><span class="pips" aria-hidden="true">${Array.from({ length: roundsOf(s) }, (_, i) => `<i class="${i + 1 < s.round ? 'past' : i + 1 === s.round ? 'now' : ''}"></i>`).join('')}</span><button class="icon" data-do="sound" aria-pressed="${!quiet}" aria-label="소리">${speaker(!quiet)}</button><button class="icon" data-do="help">규칙</button><button class="icon" data-do="menu">${net ? net.code : '나가기'}</button>`;
    $('.nav').innerHTML = navArt(s, sel?.slot?.startsWith('radio') ? radioCell(s, sel.v) : lessonStep()?.cell ?? null, runwayOf(s));
    const lost = s.result && !s.result.win, c = checklist(s), lamp = (on, k, t) => `<i class="${on ? k : ''}">${t}</i>`;
    $('.lamps').innerHTML = lamp(s.planes[s.pos] > 0, 'red', '앞 비행기') + lamp(Math.abs(s.tilt) >= 2, 'red', '기울기') + lamp(!c.gears, 'green', '바퀴 완료') + lamp(!c.flaps, 'green', '날개 완료') + (airport(s.airport).weather ? lamp(windOf(s) || brokenOf(s) || s.event?.ghost !== undefined, spooky ? 'ghost' : 'amber', spooky ? (s.event?.ghost === true ? '가짜 있음' : s.event?.ghost >= 0 ? '가짜 보임' : '조용함') : windOf(s) ? `강풍 ${windOf(s) < 0 ? '◀' : '▶'}${Math.abs(windOf(s))}` : brokenOf(s) ? `${DEVICE[brokenOf(s)]} 고장` : '날씨 맑음') : '');
    setSky({ pos: s.pos, tilt: s.tilt, planes: s.planes, runway: runwayOf(s), place: airport(s.airport).scene, fog: airport(s.airport).fog * (s.result?.win ? .25 : 1), alarm: lost ? 1 : 0, gears: C.gears.length - c.gears, flaps: s.flaps.length, landed: !!s.result?.win, live: true, seat: m.seat, wind: windOf(s), strike: brokenOf(s) || seen ? s.round : 0 });
    const news = $('.news'), down = net && !net.up, gone = net && !m.here[1 - m.seat];
    news.className = 'news' + (down || gone ? ' alert' : '');
    const text = down ? '연결이 끊겨 다시 연결하는 중이에요.' : gone ? `${PEOPLE[1 - m.seat].of} 연결이 끊겼어요. 돌아오면 이어서 해요.` : s.last ? said(s.last, m.seat) : s.phase === 'brief' ? airportName(s.airport) + '에 접근 중' : '주사위를 굴렸어요.';
    if (news.textContent !== text) news.textContent = text;
    news.style.fontSize = ''; for (let px = 13.5; news.scrollWidth > news.clientWidth && px >= 11.5; px -= .5) news.style.fontSize = px + 'px'; // 끝에 있는 결과가 잘리지 않게
    cockpit(m, legal); tray(m, look); const live = heard(s, m.seat);
    if (s.phase !== 'over') { if (overSeen) { overSeen = false; sheet.hidden = true; } scenery(null); }
    else if (!overSeen) { overSeen = true; if (s.result.win && live && !calm) scenery(s); else setTimeout(() => now()?.game?.phase === 'over' && ending(now().game), live ? 1100 : 0); }
  }
  { // 내 차례가 되면 탭 제목과 짧은 진동으로도 알린다
    const turn = !!m?.game && !lesson && m.game.phase === 'place' && m.game.turn === m.seat;
    if (turn && !myTurn && navigator.userActivation?.hasBeenActive) try { navigator.vibrate?.(40); } catch { /* 지원하지 않는 기기 */ }
    myTurn = turn; document.title = turn ? '내 차례! 안개 속 활주로' : '안개 속 활주로'; $('.tray')?.classList.toggle('turn', turn);
  }
  if (!m?.game) { before = null; scenery(null); setSky({ pos: 4.9, planes: [0, 0, 0, 0, 0, 1], fog: .75, place: airport(m ? m.airport : port).scene }); }
  mountSky($('.glass'));
  mountCabin($('.glass'), place.scene, m?.game ? m.seat : 0);
  if (focus && document.activeElement === document.body) $(focus)?.focus({ preventScroll: true });
}

/* ---------- 소리와 착륙 장면 ---------- */
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
let before = null, film = null; // before: 앞서 그린 게임, film: 착륙 장면
// 앞서 그린 게임과 비교해 방금 일어난 일을 들려준다. 새로 들어왔거나 다시 연결된 것이면 false
function heard(s, seat) {
  const old = before, l = s.last; before = s;
  if (!old || old.airport !== s.airport || s.seq < old.seq || s.seq > old.seq + 2) return false;
  if (s.seq === old.seq) return true;
  if (old.phase === 'brief' && s.phase === 'place') play('roll');
  else if (l && old.phase === 'place') {
    const kind = l.slot.replace(/\d$/, ''), both = s.phase === 'over' || s.round > old.round || !s.slots[kind]?.includes(null);
    play(kind === 'drop' || (kind === 'engine' && !both) || (kind === 'axis' && !both) ? 'place' : kind);
    if (Math.abs(s.tilt) === C.tiltCrash - 1 && Math.abs(old.tilt) < C.tiltCrash - 1) play('warn', .7);
  }
  if (s.phase === 'over') play(s.result.win ? 'final' : 'crash', .4);
  else if (s.phase === 'brief' && s.round > old.round && brokenOf(s)) play('thunder', .8);
  else if (s.phase === 'place' && s.turn === seat && !lesson && (old.turn !== seat || old.phase !== 'place')) play('turn', old.phase === 'place' ? .5 : 1);
  return true;
}
// 착륙 장면: 창이 커지고, 내려와 바퀴가 닿고, 멈춘 뒤에 결과가 나온다. 화면을 누르면 건너뛴다
function scenery(s) {
  if (!s) { if (film) { film.forEach(clearTimeout); film = null; } $('.game')?.classList.remove('landing'); $('.call')?.remove(); return; }
  const box = document.createElement('p'); box.className = 'call'; box.setAttribute('aria-live', 'polite');
  const at = (sec, f) => setTimeout(f, sec * 1000), say = t => { box.textContent = t; box.classList.remove('in'); void box.offsetWidth; box.classList.add('in'); };
  $('.game').classList.add('landing'); $('.glass').append(box); say('활주로가 보여요');
  film = [at(CRUISE.touch - 1.3, () => say('곧 바퀴가 닿아요')), at(CRUISE.touch, () => { say('착지!'); play('touch'); try { navigator.vibrate?.([60, 80, 40]); } catch { /* 지원하지 않는 기기 */ } }),
    at(CRUISE.touch + 1.7, () => say('속도를 줄이고 있어요')), at(CRUISE.stop, () => { say(`${airportName(s.airport)} 도착`); play('win'); }), at(CRUISE.stop + 1.3, finale)];
}
function finale() { if (!film) return; film.forEach(clearTimeout); film = null; $('.call')?.remove(); if (now()?.game?.phase === 'over') ending(now().game); }

/* ---------- 덮개 ---------- */
function open(html, keep) { sheet.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`; sheet.hidden = false; sheet.dataset.keep = keep ? '1' : ''; sheet.className = ''; $('button', sheet)?.focus({ preventScroll: true }); }
// 비행 요약. 예전 버전에서 시작한 게임에는 기록이 없다
function report(s) {
  const t = s.tally; if (!t) return '';
  const sum = a => a[0] + a[1], who = a => sum(a) ? PEOPLE.map((p, i) => a[i] ? `${p.name} ${a[i]}` : '').filter(Boolean).join(', ') : '없음', c = checklist(s), spare = brakePower(s) - c.total;
  const tile = (name, big, small) => `<div><dt>${name}</dt><dd><b>${big}</b><span>${small}</span></dd></div>`;
  return `<dl class="report">${tile('비킨 비행기', `${sum(t.cleared)}대`, who(t.cleared))}${tile('내린 커피', `${sum(t.coffee)}잔`, who(t.coffee))}${tile('가장 기운 때', t.lean ? `${t.lean}칸` : '수평', t.lean >= C.tiltCrash ? '추락' : t.lean === C.tiltCrash - 1 ? (s.result.win ? '아슬아슬' : '위험') : t.lean ? '안정적' : '완벽해요')}${s.result.win ? tile('남은 제동력', spare, spare ? '여유 있게' : '딱 맞춰') : tile('활주로까지', `${runwayOf(s) - s.pos}칸`, `${s.round}라운드`)}</dl>${s.result.win ? '' : todo(s)}`;
}
function ending(s) {
  if (lesson) return lessonEnd();
  const next = s.result.win && AIRPORTS.slice(AIRPORTS.findIndex(a => a.id === s.airport) + 1).find(a => a.open);
  open(`<h2 class="${s.result.win ? 'good' : 'warn'}">${s.result.win ? '착륙 성공' : '이번 비행은 여기까지'}</h2><p>${s.result.text}</p>${report(s)}
    ${next ? `<button class="btn" data-do="next" data-to="${next.id}">다음은 ${next.name} (${next.level})</button>` : ''}<div class="pair"><button class="btn ${next ? 'quiet' : ''}" data-do="again">${s.result.win ? '한 번 더 날기' : '다시 도전'}</button><button class="btn quiet" data-do="lobby">${solo ? '첫 화면으로' : '공항·역할 바꾸기'}</button></div>`, true);
  sheet.className = 'clear';
}
const CHEAT = `<dl class="cheat">
  <div class="must"><dt>기울었다</dt><dd><b>기울기</b> 매번 꼭. 둘의 눈을 비슷하게</dd></div>
  <div class="must"><dt>앞으로 가야 한다</dt><dd><b>엔진</b> 매번 꼭. 합이 클수록 멀리</dd></div>
  <div><dt>비행기가 길을 막았다</dt><dd><b>무전</b> 그 칸 번호의 눈을 놓기</dd></div>
  <div><dt>필요한 눈이 없다</dt><dd><b>커피</b> 1잔으로 눈을 1 바꾸기</dd></div>
  <div><dt>착륙 준비</dt><dd><b>바퀴, 날개, 브레이크</b> 남는 주사위로 미리</dd></div></dl>`;
const help = () => { const s = now()?.game || {}; open(`<h2>이럴 땐 여기에 놓아요</h2><p>${roundsOf(s)}라운드 안에 활주로까지 ${runwayOf(s)}칸을 날아가 수평으로 내려앉으면 성공이에요. 칸 이름을 누르면 가운데 숫자판에 그 칸의 기준이 나와요.</p>${CHEAT}
  <div><h3>천재지변이 있는 공항</h3><ul><li><b>강풍</b>: 두 사람이 기울기를 다 놓는 순간, 정해진 쪽으로 더 기울어요. 방향은 작전 회의 때 알려 줘요.</li><li><b>번개</b>: 장치 하나가 그 라운드 동안 고장 나요. 무전, 커피, 바퀴, 날개, 브레이크가 한 번씩 순서 없이 고장 나고, 첫 라운드와 마지막 라운드에는 치지 않아요.</li><li><b>가짜 비행기</b>: 라운드마다 하나씩 나타나고, 한 사람에게만 점선으로 보여요. 다른 사람에게는 진짜처럼 보여요. 부딪히지 않으니 그냥 지나가도 되고, 무전을 쓰면 헛수고예요. 주사위를 굴린 뒤에 나타날 때도 있으니, 작전 회의 때 본 위치를 외워 두세요.</li></ul></div>
  <div><h3>한 라운드</h3><p>각자 주사위 ${C.dice}개를 굴려 번갈아 하나씩 놓아요. 굴린 뒤에는 서로 말하지 않아요.</p></div>
  <div><h3>자세한 규칙</h3><ul><li>엔진: 처음에는 합이 ${C.engine.low} 이하면 제자리, ${C.engine.high} 이하면 1칸, 넘으면 2칸 가요.</li><li>바퀴는 하나마다 제자리 범위를, 날개는 하나마다 1칸 범위를 1씩 늘려요.</li><li>브레이크는 2, 4, 6 순서예요. 마지막에 채운 숫자가 멈추는 힘이에요.</li><li>비행기가 있는 칸에서 나아가거나 활주로를 지나치면 충돌해요.</li></ul></div>
  <div><h3>착륙하려면</h3><p>마지막 라운드를 활주로에서 시작해야 해요. 끝날 때 다른 비행기가 없고, 수평이고, 바퀴와 날개가 끝났고, 엔진 합이 제동력 이하면 성공이에요.</p></div>
  <button class="btn" data-do="close">닫기</button>`); };

/* ---------- 혼자 해보기 ---------- */
// 연습은 내가 먼저 놓는 라운드에서 시작한다. dice: [기장, 부기장]의 눈, mate: 내가 하나 놓을 때마다 옆자리가 놓는 [칸, 주사위]
const LESSONS = [
  { name: '기본 조작', about: '기울기, 엔진, 커피, 무전', seat: 0, start: { layout: [0, 0, 1, 0, 1, 0, 1] },
    dice: [[4, 3, 6, 3], [3, 4, 2, 5]], mate: [['axis', 0], ['engine', 1], ['flap0', 2], ['coffee', 3]], steps: [
      { title: '목표: 고양이섬에 착륙하기', why: '7라운드 안에 6칸 앞 활주로로 가서, 수평으로 내려요.', todo: '칸 이름을 누르면 가운데 숫자판에 그 칸의 기준이 나와요.' },
      { die: 0, from: 4, v: 4, slot: 'axis', why: '나와 솜사탕의 눈이 비슷하면 수평! 3칸 기울면 추락해요.' },
      { die: 1, from: 3, v: 3, slot: 'engine', why: '이제 앞으로 가요. 둘의 합이 5~8이면 1칸!' },
      { die: 2, from: 6, v: 6, slot: 'coffee', cell: 2, why: '2번 칸을 비행기가 막았어요. 무전에 2를 놓아야 비키는데, 2가 없네요. 커피로 만들어요!' },
      { die: 3, from: 3, v: 2, slot: 'radio0', cell: 2, why: '커피 1잔으로 3을 2로! 무전에 놓으면 2번 칸 비행기가 비켜요.' },
    ], end: ['길이 열렸어요!', '앞을 막던 비행기가 사라졌어요. 이제 이렇게만 기억하면 돼요.'], cheat: true },
  { name: '브레이크와 착륙', about: '바퀴, 브레이크, 멈추기', seat: 0, start: { layout: [0, 0, 0, 0, 0, 0, 0] }, state: { round: 7, pos: 6, gears: [1, 3, null], flaps: [2, 3, 4], brakes: [2, 4] },
    dice: [[5, 6, 3, 2], [6, 1, 3, 3]], mate: [['flap3', 0], ['coffee', 1], ['axis', 2], ['engine', 3]], steps: [
      { title: '목표: 마지막 라운드에 착륙하기', why: '활주로에 도착했어요. 바퀴, 날개, 수평, 브레이크가 모두 맞아야 착륙해요.', todo: '나는 기장이에요. 바퀴와 브레이크를 맡아요.' },
      { die: 0, from: 5, v: 5, slot: 'gear2', why: '바퀴 하나가 덜 내려왔어요. 5·6 칸에 5를 놓으면 끝!' },
      { die: 1, from: 6, v: 6, slot: 'brake2', why: '브레이크는 2, 4, 6 순서로 채워요. 6까지 채우면 엔진 합 6까지 멈춰요.' },
      { die: 2, from: 3, v: 3, slot: 'axis', why: '기운 채 땅에 닿으면 실패해요. 솜사탕과 눈을 맞춰 수평!' },
      { die: 3, from: 2, v: 2, slot: 'engine', why: '마지막에는 엔진 합이 속도예요. 제동력 6보다 크면 못 멈추니 작은 눈을 놓아요.' },
    ], end: ['착륙 성공!', '바퀴 3개, 날개 4개, 수평, 엔진 합은 제동력 이하. 이 네 가지가 맞으면 착륙이에요. 길목에 다른 비행기도 없어야 해요.'] },
  { name: '날개와 부기장', about: '날개로 속도 줄이기', seat: 1, start: { layout: [0, 0, 1, 1, 0, 0, 1] }, state: { round: 2, pos: 1 },
    dice: [[1, 6, 4, 4], [2, 3, 4, 5]], mate: [['gear0', 0], ['coffee', 1], ['axis', 2], ['engine', 3]], steps: [
      { title: '목표: 날개로 속도 줄이기', why: '다음 칸을 비행기가 막았어요. 이번에는 딱 1칸만 가야 해요.', todo: '나는 부기장 솜사탕이에요. 날개를 맡아요.' },
      { die: 0, from: 2, v: 2, slot: 'flap0', why: '날개는 왼쪽부터 펴요. 하나 펼 때마다 1칸만 가는 범위가 1씩 늘어요.' },
      { die: 1, from: 3, v: 3, slot: 'flap1', why: '하나 더! 이제 엔진 합 10까지는 1칸만 가요.' },
      { die: 2, from: 4, v: 4, slot: 'axis', why: '매 라운드 꼭 놓는 칸이에요. 누룽지와 비슷한 눈으로 수평!' },
      { die: 3, from: 5, v: 5, slot: 'engine', why: '날개가 없었다면 합 9는 2칸이라 부딪혀요. 지금은 5도 괜찮아요.' },
    ], end: ['딱 1칸만 갔어요!', '엔진 합이 9였지만 날개 덕분에 부딪히지 않았어요. 착륙하려면 날개 4개를 모두 펴야 해요.'] },
];
function practice() {
  open(`<h2>혼자 해보기</h2><h3>따라 하는 연습</h3>
    ${LESSONS.map((l, i) => `<button class="btn quiet two" data-do="lesson" data-n="${i}"><b>${i + 1}. ${l.name}</b><span>${l.about}</span></button>`).join('')}
    <h3>컴퓨터와 끝까지 날기</h3><p class="small">${airportName(port)}에서 착륙까지 한 판. 공항은 첫 화면에서 골라요.</p>
    <div class="pair"><button class="btn" data-do="solo" data-seat="0">기장으로</button><button class="btn" data-do="solo" data-seat="1">부기장으로</button></div>
    <button class="link" data-do="close">닫기</button>`);
}
function startLesson(n) {
  const l = LESSONS[n];
  leave(false); history.replaceState(null, '', '/');
  lesson = { ...l, id: n, n: 0, mate: [...l.mate], game: { ...newGame(l.start), ...structuredClone(l.state || {}) } };
  render();
}
function lessonMove(action) {
  const l = lesson;
  l.game = act(l.game, l.seat, action); l.n++; sel = null;
  render();
  setTimeout(() => {
    if (lesson !== l) return;
    const [slot, id] = l.mate.shift();
    l.game = act(l.game, 1 - l.seat, { die: id, slot }); render();
    if (l.game.phase === 'brief') setTimeout(() => lesson === l && lessonEnd(), 1200); // 착륙했으면 착륙 장면이 끝난 뒤 ending()이 부른다
  }, 1100);
}
function lessonEnd() {
  const { id, end, cheat } = lesson, next = LESSONS[id + 1];
  open(`<h2>${end[0]}</h2><p>${end[1]}</p>${cheat ? CHEAT : ''}
    ${next ? `<button class="btn" data-do="lesson" data-n="${id + 1}">다음 연습: ${next.name}</button>` : '<button class="btn" data-do="practice">컴퓨터와 끝까지 날기</button>'}
    <div class="pair"><button class="btn quiet" data-do="create">방 만들기</button><button class="btn quiet" data-do="leave">첫 화면으로</button></div>`, true);
  if (lesson.game.phase === 'over') sheet.className = 'clear';
}

// 혼자 날 때는 옆자리와 말할 수 없으니, 가짜 비행기는 둘 다 아는 것으로 한다
const told = (s, seat) => s.event?.ghost === undefined ? s : { ...s, event: { ...s.event, seer: seat } };
function startSolo(id, seat) {
  leave(false); history.replaceState(null, '', '/');
  solo = { seat }; soloMove(newGame({ airport: id }));
}
function soloMove(game) {
  const bot = 1 - solo.seat;
  solo.game = game.phase === 'brief' && !game.ready[bot] ? ready(game, bot) : game;
  store(sessionStorage, 'solo', solo); sel = null; render(); botTurn();
}
function botTurn() {
  const me = solo, { game: s, seat } = me, bot = 1 - seat;
  if (s.phase !== 'place' || s.turn !== bot) return;
  setTimeout(() => { if (solo === me && me.game === s) soloMove(act(s, bot, choose(view(s.event?.ghost === undefined ? s : { ...s, event: null }, bot), bot))); }, s.last ? 1300 : 1900);
}

/* ---------- 입력 ---------- */
const guard = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message); } };
let making = false;
const DO = {
  sound: () => { quiet = !quiet; toast(quiet ? '소리를 껐어요' : '소리를 켰어요'); store(localStorage, 'quiet', quiet); mute(quiet); render(); },
  create: guard(async () => { if (making) return; making = true; try { enter(await api('/api/rooms', { airport: port })); } finally { making = false; } }),
  resume: guard(async () => join(store(localStorage, 'seat')?.code)),
  practice: () => { if (lesson) leave(); practice(); }, lesson: b => startLesson(+b.dataset.n), solo: b => startSolo(port, +b.dataset.seat),
  share: async () => {
    const url = `${location.origin}/?room=${net.code}`;
    try { if (navigator.share) return await navigator.share({ title: '안개 속 활주로', text: `${net.code}번 방에서 기다릴게요`, url }); await navigator.clipboard.writeText(url); toast('초대 링크를 복사했어요'); }
    catch (e) { if (e.name !== 'AbortError') toast(`방 번호 ${net.code}를 알려 주세요`); }
  },
  swap: () => { sheet.hidden = true; send({ type: 'swap' }); },
  lobby: () => { if (solo) return leave(); sheet.hidden = true; send({ type: 'lobby' }); },
  next: b => solo ? startSolo(b.dataset.to, solo.seat) : send({ type: 'again', airport: b.dataset.to }),
  start: () => send({ type: 'start' }), again: () => solo ? startSolo(solo.game.airport, solo.seat) : send({ type: 'again' }),
  ready: () => {
    if (solo) return soloMove(ready(solo.game, solo.seat));
    if (lesson) { if (lesson.n) return; lesson.game = ready(ready(lesson.game, 0), 1); lesson.game.dice = lesson.dice.map(a => a.map((v, id) => ({ id, v }))); lesson.n = 1; return render(); }
    const { game, seat } = net.msg; send({ type: 'ready', on: !game.ready[seat], round: game.round });
  },
  confirm: () => {
    if (!sel?.slot) return;
    const action = { die: sel.die, slot: sel.slot, delta: sel.delta };
    lesson ? lessonMove(action) : solo ? soloMove(act(solo.game, solo.seat, action)) : send({ type: 'act', seq: net.msg.game.seq, action });
  },
  drop: () => { const action = { die: sel.die, slot: 'drop', delta: 0 }; solo ? soloMove(act(solo.game, solo.seat, action)) : send({ type: 'act', seq: net.msg.game.seq, action }); },
  help, close: () => { sheet.hidden = true; if (now()?.game?.phase === 'over') ending(now().game); },
  menu: () => lesson ? leave() : solo ? open(`<h2>그만 날까요?</h2><p>나가면 이번 비행은 사라져요.</p><button class="btn" data-do="close">계속하기</button><button class="btn quiet" data-do="leave">첫 화면으로 나가기</button>`) : open(`<h2>${net.code}번 방</h2><p>나가도 자리는 그대로 남아요. 방 번호로 다시 들어오면 이어서 할 수 있어요.</p><button class="btn" data-do="close">계속하기</button><button class="btn quiet" data-do="share">초대 링크 보내기</button><button class="btn quiet" data-do="leave">첫 화면으로 나가기</button>`),
  leave: () => leave(),
};
async function join(code) {
  if (!/^\d{6}$/.test(code || '')) throw new Error('방 번호 6자리를 입력해 주세요');
  const old = store(localStorage, 'seat');
  enter(await api(`/api/rooms/${code}/join`, old?.code === code ? { token: old.token } : {}).catch(e => { if (old?.code === code && /없는 방/.test(e.message)) { store(localStorage, 'seat', null); render(); } throw e; }));
}
document.addEventListener('click', e => {
  wake();
  const b = e.target.closest('button');
  if (film && !b) return finale();
  if (e.target === sheet && !sheet.dataset.keep) return DO.close();
  if (b?.dataset.port) {
    if (net) { if (b.dataset.port !== net.msg?.airport) send({ type: 'airport', airport: b.dataset.port }); return; }
    port = b.dataset.port; store(localStorage, 'port', port); return render();
  }
  const why = e.target.closest('[data-why]');
  if (why && !b?.dataset.slot) {
    const g = why.closest('.group'), mates = now()?.game && !b && g && (g.classList.contains('c0') ? 0 : g.classList.contains('c1') ? 1 : now().seat) !== now().seat;
    if (now()?.game) { topic = why.dataset.why; if (sel) sel.slot = null; render(); }
    return toast((mates ? `여기는 ${PEOPLE[1 - now().seat].of} 칸이에요. ` : '') + WHY[why.dataset.why]);
  }
  if (!b || b.disabled) return;
  if (b.dataset.die || b.dataset.slot || b.dataset.do === 'confirm') $('#toast').classList.remove('on'); // 다음 행동을 하면 안내가 창을 가리지 않는다
  if (b.dataset.do === 'confirm' || b.dataset.do === 'ready') topic = null;
  if (b.dataset.do) return DO[b.dataset.do](b);
  if (b.dataset.die) { const id = +b.dataset.die; sel = sel?.die === id ? null : { die: id, delta: 0, slot: null }; }
  else if (b.dataset.step) sel.delta += +b.dataset.step;
  else if (b.dataset.slot) { sel.slot = b.dataset.slot; topic = null; }
  else return;
  render();
});
document.addEventListener('submit', guard(async e => { e.preventDefault(); await join($('#code').value.trim()); }));
addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden && !sheet.dataset.keep) DO.close(); });

watchSway(roll => { // 오른쪽이 내려가면 음수. 한 칸이 20도
  const ball = $('#horizon'), bug = $('#bug');
  if (ball) { ball.style.transform = `rotate(${roll * 20}deg)`; bug.style.transform = `rotate(${-roll * 20}deg)`; }
});

const room = new URLSearchParams(location.search).get('room'), seatNow = store(sessionStorage, 'seat');
const flying = store(sessionStorage, 'solo');
if (room && seatNow?.code === room) enter(seatNow);
else if (!room && flying?.game) { solo = flying; render(); botTurn(); }
else { render(); if (room) guard(join)(room).then(() => { if (!net) history.replaceState(null, '', '/'); }); }
window.booted = true; try { sessionStorage.removeItem('retry'); } catch { /* 저장소를 못 쓰는 창 */ }

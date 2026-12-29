import { AIRPORTS, CONFIG as C, PEOPLE } from './config.js';
import { act, brakePower, canDrop, checklist, limits, newGame, preview, radioCell, ready, slotsFor } from './engine.js';
import { attitude, badge, cup, die, frameArt, navArt, synoptic } from './art.js';
import { mountSky, setSky, watchSway } from './sky.js';

const $ = (q, el = document) => el.querySelector(q), app = $('#app'), sheet = $('#sheet');
const store = (box, k, v) => { try { if (v === undefined) return JSON.parse(box.getItem('fog.' + k)); v === null ? box.removeItem('fog.' + k) : box.setItem('fog.' + k, JSON.stringify(v)); } catch { return null; } };
const airportName = id => AIRPORTS.find(a => a.id === id).name;
let toastTimer;
const toast = t => { const el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('on'), 3500); };

let net = null; // { code, token, ws, msg, up }
let lesson = null; // 연습 라운드
let sel = null; // { die, delta, slot }
let overSeen = false;
const WINDOW = `<div class="glass">${frameArt}</div>`;
const now = () => lesson ? { game: lesson.game, seat: 0, here: [true, true] } : net?.msg;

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
  lesson = sel = null; sheet.hidden = true; overSeen = false;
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
    <button class="btn quiet" data-do="lesson">처음이라면, 혼자 연습 라운드</button>
    <ul class="ports">${AIRPORTS.map(a => `<li class="${a.open ? '' : 'off'}"><span>${a.name}</span><span>${a.open ? a.level : `${a.level}, 준비 중`}</span></li>`).join('')}</ul>
  </div></main>`;
}
function lobby({ seat, here, joined, code, airport }) {
  const full = here[0] && here[1];
  app.innerHTML = `<main class="home wait">${WINDOW}<div class="body">
    <div><p>${airportName(airport)}</p><div class="code">${code}</div><p class="small">짝에게 이 번호나 초대 링크를 보내 주세요.</p></div>
    <button class="btn ${full ? 'quiet' : ''}" data-do="share">초대 링크 보내기</button>
    <div class="seats">${PEOPLE.map((p, i) => `<div class="seat ${i === seat ? 'me' : ''} ${here[i] ? '' : 'away'}">${badge(i)}<b>${p.name}</b><span class="small">${p.role}, ${i === seat ? '나' : here[i] ? '짝' : joined[i] ? '연결 끊김' : '기다리는 중'}</span></div>`).join('')}</div>
    <button class="btn quiet" data-do="swap">${PEOPLE[1 - seat].role}으로 역할 바꾸기</button>
    <button class="btn" data-do="start" ${full ? '' : 'disabled'}>${full ? '출발하기' : '짝을 기다리고 있어요'}</button>
    <div class="row"><button class="link" data-do="help">규칙 보기</button><button class="link" data-do="leave">나가기</button></div>
  </div></main>`;
}

/* ---------- 조종석 ---------- */
const lessonStep = () => lesson && lesson.steps[lesson.n];
function frame() {
  if ($('.game')) return;
  app.innerHTML = `<main class="game"><header class="bar"></header><div class="glass">${frameArt}<div class="lamps"></div></div><div class="nav"></div><div class="news" aria-live="polite"></div>
    <section class="deck" aria-label="조종석 계기판">
      <div class="line duo"><div class="group c0" data-g="axis0"></div><div class="dial" id="tilt"></div><div class="group c1" data-g="axis1"></div></div>
      <div class="line duo"><div class="group c0" data-g="engine0"></div><div class="dial" id="engine"></div><div class="group c1" data-g="engine1"></div></div>
      <div class="line parts"><div class="group c0" data-g="gears"></div><div class="group c1" data-g="flaps"></div></div>
      <div class="line gearbox"><div class="group c0" data-g="brakes"></div><div class="group c0" data-g="radio0"></div><div class="group c1" data-g="radio1"></div></div>
      <div class="group cs" data-g="coffee"></div>
    </section><section class="tray"></section></main>`;
  $('#tilt').innerHTML = `${attitude}<div class="craft"></div>`;
}
function slot(id, { v, who, label, mine, legal, extra = '' }) {
  const can = mine && legal.includes(id), pick = can && sel?.slot === id;
  const shown = pick ? die(sel.v, 't' + who) : v ? die(v, 't' + who) : label;
  return `<button class="slot ${v ? 'full' : ''} ${pick ? 'pick ghost' : can ? 'can' : ''}" ${can ? `data-slot="${id}"` : 'disabled'} aria-label="${extra} ${v ? `${v} 놓임` : can ? '놓을 수 있음' : '비어 있음'}">${shown}</button>`;
}
const group = (key, title, inner) => { $(`[data-g=${key}]`).innerHTML = `<h3>${title}</h3><div class="slots">${inner}</div>`; };

function cockpit({ game: s, seat }, legal) {
  const me = i => seat === i, { low, high } = limits(s);
  $('.deck').classList.toggle('dim', !!sel);
  for (const i of [0, 1]) for (const [k, n] of [['axis', '기울기'], ['engine', '엔진']])
    group(k + i, n + (k === 'axis' ? ' ROLL' : ' THR'), slot(k, { v: s.slots[k][i], who: i, label: '필수', mine: me(i), legal, extra: `${PEOPLE[i].role} ${n}` }));
  group('gears', '바퀴 GEAR', C.gears.map((g, i) => slot('gear' + i, { v: s.gears[i], who: 0, label: g.join('·'), mine: me(0), legal, extra: `바퀴 ${g.join(', ')}` })).join(''));
  group('flaps', '날개 FLAPS (왼쪽부터)', C.flaps.map((g, i) => slot('flap' + i, { v: s.flaps[i], who: 1, label: g.join('·'), mine: me(1), legal, extra: `날개 ${g.join(', ')}` })).join(''));
  const radio = (i, j) => slot('radio' + j, { v: s.slots.radio[i][j], who: i, label: '무전', mine: me(i), legal, extra: `${PEOPLE[i].role} 무전` });
  group('brakes', `브레이크 (제동력 ${brakePower(s)})`, C.brakes.map((b, i) => slot('brake' + i, { v: s.brakes[i], who: 0, label: b, mine: me(0), legal, extra: `브레이크 ${b}` })).join(''));
  group('radio0', '무전 COMM', radio(0, 0));
  group('radio1', '무전 COMM', radio(1, 0) + radio(1, 1));
  group('coffee', `커피 ${s.coffee}잔, 눈 ±1`, Array.from({ length: C.coffeeMax }, (_, i) => {
    const next = i === s.coffee, can = next && legal.includes('coffee'), pick = can && sel?.slot === 'coffee';
    return `<button class="slot ${i < s.coffee ? 'full' : ''} ${pick ? 'pick' : can ? 'can' : ''}" ${can ? 'data-slot="coffee"' : 'disabled'} aria-label="커피 ${i + 1}번 자리">${pick ? die(sel.v, 't' + seat) : i < s.coffee ? cup : '빈 잔'}</button>`;
  }).join(''));

  const lean = s.tilt ? `${s.tilt < 0 ? '왼쪽' : '오른쪽'} ${Math.abs(s.tilt)}칸` : '수평';
  $('#adi').setAttribute('aria-label', `자세계. ${lean}`);
  $('.craft').innerHTML = `${synoptic(s)}<b class="${Math.abs(s.tilt) === 2 ? 'warn' : s.tilt ? '' : 'good'}">${lean}</b>`;
  const X = v => (v - 1.500) * 18, last = s.round === C.rounds, brake = brakePower(s), [a, b] = s.slots.engine, total = a !== null && b !== null ? a + b : null;
  const zones = last ? [[2, brake, '멈춤', '#1f7a45'], [Math.max(2, brake + 1), 12, '못 멈춤', '#a3302a']] : [[2, low, '0칸', '#2c5f8a'], [low + 1, high, '1칸', '#4c8580'], [high + 1, 12, '2칸', '#a8651a']];
  $('#engine').innerHTML = `<svg viewBox="0 0 202 42" role="img" aria-label="엔진 합 ${zones.filter(z => z[1] >= z[0]).map(z => `${z[0]}~${z[1]}은 ${z[2]}`).join(', ')}${total ? `. 지금 합 ${total}` : ''}">${zones.filter(z => z[1] >= z[0]).map(([p, q, t, c]) => `<rect x="${X(p) - 8}" y="17" width="${(q - p + 1) * 18 - 2}" height="19" rx="2" fill="${c}"/><text x="${(X(p) + X(q)) / 2 + 1}" y="12.500" text-anchor="middle">${t}</text>`).join('')}
    ${Array.from({ length: 11 }, (_, i) => `<text x="${X(i + 2) + 1}" y="30.500" text-anchor="middle" style="fill:#fff">${i + 2}</text>`).join('')}${total ? `<circle cx="${X(total) + 1}" cy="26.500" r="11" fill="none" stroke="#4fd8ff" stroke-width="3"/>` : ''}</svg>`;
}

const PLACE = { axis: '기울기', engine: '엔진', gear: '바퀴', flap: '날개', brake: '브레이크', radio: '무전', coffee: '커피', drop: '바닥' };
const said = l => `${PEOPLE[l.seat].sub} ${PLACE[l.slot.replace(/\d$/, '')]}에 ${l.v}. ${l.notes.join(' ')}`;
function todo(s) {
  const c = checklist(s), item = (ok, t) => `<span class="${ok ? 'ok' : ''}">${ok ? '✓ ' : ''}${t}</span>`;
  return `<div class="todo">${item(s.pos === C.runway, s.pos === C.runway ? '활주로 도착' : `활주로까지 ${C.runway - s.pos}칸`)}${item(!c.planes, `비행기 ${c.planes}대`)}${item(!c.gears, `바퀴 ${c.gears}개 남음`)}${item(!c.flaps, `날개 ${c.flaps}개 남음`)}${item(!c.tilt, c.tilt ? `기울기 ${Math.abs(c.tilt)}칸` : '수평')}</div>`;
}
function tray({ game: s, seat, here }, look) {
  const mate = 1 - seat, wait = !here[mate], step = lessonStep(), el = $('.tray');
  if (s.phase === 'brief') {
    const mine = s.ready[seat];
    el.innerHTML = `<div class="brief"><h2>${s.round}라운드 작전 회의</h2><p class="small">${step ? step.say : s.round === C.rounds ? '마지막이에요. 엔진 합을 제동력 이하로 맞추고 수평으로 내려요.' : `지금은 마음껏 이야기해요. 이번에는 ${PEOPLE[(s.round - 1) % 2].sub} 먼저 놓아요.`}</p>${todo(s)}</div>
      <button class="btn ${mine ? 'quiet' : ''}" data-do="ready">${mine ? '준비 취소' : '준비 완료'}</button><p class="small">${s.ready[mate] ? `${PEOPLE[mate].name}: 준비 완료` : `${PEOPLE[mate].name}: ${wait ? '연결 끊김' : '생각하는 중'}`}</p>`;
    return;
  }
  const turn = s.phase === 'place' && s.turn === seat, d = sel && s.dice[seat].find(x => x.id === sel.die);
  const say = step ? '' : !turn ? `${PEOPLE[mate].sub} 놓을 차례예요.` : !sel ? '내 차례예요. 주사위를 하나 고르세요.' : look ? look.text : canDrop(s, seat) ? '놓을 수 있는 칸이 없어요. 하나를 내려놓아 주세요.' : slotsFor(s, seat, sel.v).length ? '밝은 칸 가운데 하나를 고르세요.' : '이 눈으로 놓을 칸이 없어요.';
  el.innerHTML = `<div class="who"><span class="theirs">${badge(mate)}${PEOPLE[mate].name} ${s.dice[mate].map(() => die(0)).join('') || '다 놓음'}</span><span class="hush">${step ? '연습 라운드' : '쉿, 대화 금지'}</span></div>
    <div class="hand">${s.dice[seat].map(x => `<button class="d ${sel?.die === x.id ? 'on' : ''}" data-die="${x.id}" ${turn ? '' : 'disabled'} aria-label="주사위 ${x.v}" aria-pressed="${sel?.die === x.id}">${die(x.id === sel?.die ? sel.v : x.v, 't' + seat)}</button>`).join('') || '<span class="small">내 주사위를 모두 놓았어요.</span>'}
      ${d && s.coffee ? `<div class="step"><button data-step="-1" aria-label="커피로 눈 1 줄이기" ${ok(s, d, sel.delta - 1) ? '' : 'disabled'}>−</button><span>커피<br>${Math.abs(sel.delta)}/${s.coffee}</span><button data-step="1" aria-label="커피로 눈 1 늘리기" ${ok(s, d, sel.delta + 1) ? '' : 'disabled'}>+</button></div>` : ''}</div>
    ${step ? `<div class="coach">${look ? `${look.text} 확정을 눌러요.` : step.say}</div>` : `<div class="say ${look?.bad ? 'bad' : ''}" aria-live="polite">${say}</div>`}
    ${turn && canDrop(s, seat) && sel && !sel.slot ? '<button class="btn quiet" data-do="drop">이 주사위 내려놓기</button>' : `<button class="btn" data-do="confirm" ${look && !net?.busy ? '' : 'disabled'}>${look ? '여기에 확정' : '확정'}</button>`}`;
}
const ok = (s, d, delta) => Math.abs(delta) <= s.coffee && d.v + delta >= 1 && d.v + delta <= 6;

function render() {
  const m = now(), key = document.activeElement?.dataset;
  const focus = key && (key.do ? `[data-do="${key.do}"]` : key.die ? `[data-die="${key.die}"]` : key.slot ? `[data-slot="${key.slot}"]` : key.step ? `[data-step="${key.step}"]` : null);
  if (!net && !lesson) home();
  else if (!m) app.innerHTML = `<main class="home">${WINDOW}<div class="body"><h1>${net.code}번 방으로 가는 중</h1><button class="link" data-do="leave">첫 화면으로</button></div></main>`;
  else if (!m.game) { lobby(m); if (!net.up) toast('다시 연결하는 중이에요'); }
  else {
    frame(); awake();
    const s = m.game, mine = s.phase === 'place' && s.turn === m.seat, d = sel && s.dice[m.seat].find(x => x.id === sel.die);
    if (!mine || !d) sel = null;
    if (sel) sel.v = d.v + sel.delta;
    let legal = sel ? slotsFor(s, m.seat, sel.v).filter(k => k !== 'coffee' || !sel.delta) : [];
    if (lesson && sel) legal = legal.filter(k => k === lessonStep()?.slot && sel.v === lessonStep().v);
    if (sel?.slot && !legal.includes(sel.slot)) sel.slot = null;
    const look = sel?.slot ? preview(s, m.seat, { die: sel.die, slot: sel.slot, delta: sel.delta }) : null;
    $('.bar').innerHTML = `<b>${s.round}라운드</b><span class="pips" aria-hidden="true">${Array.from({ length: C.rounds }, (_, i) => `<i class="${i + 1 < s.round ? 'past' : i + 1 === s.round ? 'now' : ''}"></i>`).join('')}</span><button class="icon" data-do="help">규칙</button><button class="icon" data-do="menu">${lesson ? '나가기' : net.code}</button>`;
    $('.nav').innerHTML = navArt(s, sel?.slot?.startsWith('radio') ? radioCell(s, sel.v) : null, C.runway);
    const lost = s.result && !s.result.win, c = checklist(s), lamp = (on, k, t) => `<i class="${on ? k : ''}">${t}</i>`;
    $('.lamps').innerHTML = lamp(s.planes[s.pos] > 0, 'red', '앞 비행기') + lamp(Math.abs(s.tilt) >= 2, 'red', '기울기') + lamp(!c.gears, 'green', '바퀴 완료') + lamp(!c.flaps, 'green', '날개 완료');
    setSky({ pos: s.pos, tilt: s.tilt, planes: s.planes, runway: C.runway, fog: s.result?.win ? .25 : 1, alarm: lost ? 1 : 0, gears: C.gears.length - c.gears, flaps: s.flaps.length, landed: !!s.result?.win, live: true });
    const news = $('.news'), down = net && !net.up, gone = net && !m.here[1 - m.seat];
    news.className = 'news' + (down || gone ? ' alert' : '');
    const text = down ? '연결이 끊겨 다시 연결하는 중이에요.' : gone ? `${PEOPLE[1 - m.seat].of} 연결이 끊겼어요. 돌아오면 이어서 해요.` : s.last ? said(s.last) : s.phase === 'brief' ? airportName(s.airport) + '에 접근 중' : '주사위를 굴렸어요.';
    if (news.textContent !== text) news.textContent = text;
    cockpit(m, legal); tray(m, look);
    if (s.phase !== 'over') { if (overSeen) { overSeen = false; sheet.hidden = true; } }
    else if (!overSeen) { overSeen = true; setTimeout(() => now()?.game?.phase === 'over' && ending(now().game), 1100); }
  }
  if (!m?.game) setSky({ pos: 3.4, planes: [0, 0, 0, 0, 0, 1], fog: .75 });
  mountSky($('.glass'));
  if (focus && document.activeElement === document.body) $(focus)?.focus({ preventScroll: true });
}

/* ---------- 덮개 ---------- */
function open(html, keep) { sheet.innerHTML = `<div class="card" role="dialog" aria-modal="true">${html}</div>`; sheet.hidden = false; sheet.dataset.keep = keep ? '1' : ''; sheet.className = ''; $('button', sheet)?.focus({ preventScroll: true }); }
function ending(s) {
  open(`<h2 class="${s.result.win ? 'good' : 'warn'}">${s.result.win ? '착륙 성공' : '이번 비행은 여기까지'}</h2><p>${s.result.text}</p><p class="small">${s.result.win ? `${airportName(s.airport)}에 도착했어요.` : `${s.round}라운드, 활주로까지 ${C.runway - s.pos}칸`}</p>
    <button class="btn" data-do="again">${s.result.win ? '한 번 더 날기' : '바로 다시 도전'}</button><button class="btn quiet" data-do="swap">역할 바꾸러 대기실로</button>`, true);
  sheet.className = 'clear';
}
const help = () => open(`<h2>규칙 한눈에 보기</h2>
  <div><h3>라운드 진행</h3><p>${C.rounds}라운드 동안 각자 주사위 ${C.dice}개를 굴려 번갈아 하나씩 놓아요. 굴리기 전에는 마음껏 이야기하고, 굴린 뒤에는 말하지 않아요.</p></div>
  <div><h3>꼭 채우는 칸</h3><ul><li>기울기: 두 눈의 차이만큼 큰 쪽으로 기울어요. ${C.tiltCrash}칸이면 추락해요.</li><li>엔진: 처음에는 합이 ${C.engine.low} 이하면 0칸, ${C.engine.high} 이하면 1칸, 넘으면 2칸 가요.</li></ul></div>
  <div><h3>나머지 칸</h3><ul><li>바퀴(기장): 아무 순서로 내려요. 하나마다 0칸으로 머무는 범위가 1 늘어요.</li><li>날개(부기장): 왼쪽부터 펴요. 하나마다 1칸만 가는 범위가 1 늘어요.</li><li>브레이크(기장): 2, 4, 6 순서예요. 마지막에 채운 숫자가 제동력이에요.</li><li>무전: 놓은 눈과 같은 번호의 칸에서 비행기 1대를 비키게 해요.</li><li>커피: 아무 눈이나 놓아 1잔을 얻고, 1잔으로 주사위 눈을 1 바꿔요.</li></ul></div>
  <div><h3>착륙</h3><p>마지막 라운드가 시작될 때 활주로에 있어야 해요. 마지막 라운드가 끝날 때 다른 비행기가 없고, 수평이고, 바퀴와 날개를 모두 마치고, 엔진 합이 제동력 이하면 성공이에요.</p></div>
  <div><h3>충돌</h3><p>다른 비행기가 있는 칸에서 나아가거나 활주로를 지나치면 부딪혀요.</p></div>
  <button class="btn" data-do="close">닫기</button>`);

/* ---------- 연습 라운드 ---------- */
function startLesson() {
  leave(false); history.replaceState(null, '', '/');
  lesson = { game: newGame({ layout: [0, 0, 1, 0, 1, 0, 1] }), n: 0, mate: [['axis', 0], ['engine', 1], ['flap0', 2], ['coffee', 3]], steps: [
    { say: '나는 기장 누룽지예요. 실제로는 여기서 짝과 작전을 짜요. 준비되면 눌러 보세요.' },
    { v: 4, slot: 'axis', say: '4를 고르고 기울기 칸에 놓아요. 두 사람 눈의 차이만큼 큰 쪽으로 기울어요.' },
    { v: 3, slot: 'engine', say: '짝이 3을 놓아 1칸 기울었어요. 이번엔 3을 엔진에 놓아요. 합이 5~8이면 1칸 가요.' },
    { v: 6, slot: 'coffee', say: '합이 7이라 1칸 나아갔어요. 6은 커피 칸에 놓아 커피 한 잔으로 바꿔요.' },
    { v: 2, slot: 'radio0', say: '항로 2번 칸의 노란 마름모가 다른 비행기예요. 3을 고르고 − 를 눌러 2로 만든 뒤 무전에 놓아요.' },
  ] };
  render();
}
function lessonMove(action) {
  const l = lesson;
  l.game = act(l.game, 0, action); l.n++; sel = null; l.hold = true;
  render();
  setTimeout(() => {
    if (lesson !== l) return;
    const [slot, id] = l.mate.shift();
    l.game = act(l.game, 1, { die: id, slot }); render();
    if (l.game.phase === 'brief') setTimeout(() => lesson === l && open(`<h2>연습을 마쳤어요</h2><p>기울기, 엔진, 커피, 무전을 모두 써 봤어요. 짝이 편 날개처럼, 남은 라운드에 이 일들을 마치면 착륙해요.</p>
      <ul><li>비행기를 모두 비키게 하고 활주로에 도착하기</li><li>바퀴 3개를 내리고 날개 4개를 펴기</li><li>브레이크를 채워 마지막 엔진 합을 견디기</li><li>수평으로 내려앉기</li></ul>
      <button class="btn" data-do="create">방 만들고 짝 부르기</button><button class="btn quiet" data-do="leave">첫 화면으로</button>`, true), 1200);
  }, 1100);
}

/* ---------- 입력 ---------- */
const guard = f => async (...a) => { try { await f(...a); } catch (e) { toast(e.message); } };
let making = false;
const DO = {
  create: guard(async () => { if (making) return; making = true; try { enter(await api('/api/rooms', { airport: 'cat' })); } finally { making = false; } }),
  resume: guard(async () => join(store(localStorage, 'seat')?.code)),
  lesson: startLesson,
  share: async () => {
    const url = `${location.origin}/?room=${net.code}`;
    try { if (navigator.share) return await navigator.share({ title: '안개 속 활주로', text: `${net.code}번 방에서 기다릴게요`, url }); await navigator.clipboard.writeText(url); toast('초대 링크를 복사했어요'); }
    catch (e) { if (e.name !== 'AbortError') toast(`방 번호 ${net.code}를 알려 주세요`); }
  },
  swap: () => { sheet.hidden = true; send({ type: 'swap' }); },
  start: () => send({ type: 'start' }), again: () => send({ type: 'again' }),
  ready: () => {
    if (lesson) { if (lesson.n) return; lesson.game = ready(ready(lesson.game, 0), 1); lesson.game.dice = [[4, 3, 6, 3], [3, 4, 2, 5]].map(a => a.map((v, id) => ({ id, v }))); lesson.n = 1; return render(); }
    const { game, seat } = net.msg; send({ type: 'ready', on: !game.ready[seat], round: game.round });
  },
  confirm: () => {
    if (!sel?.slot) return;
    const action = { die: sel.die, slot: sel.slot, delta: sel.delta };
    lesson ? lessonMove(action) : send({ type: 'act', seq: net.msg.game.seq, action });
  },
  drop: () => send({ type: 'act', seq: net.msg.game.seq, action: { die: sel.die, slot: 'drop', delta: 0 } }),
  help, close: () => { sheet.hidden = true; if (now()?.game?.phase === 'over') ending(now().game); },
  menu: () => lesson ? leave() : open(`<h2>${net.code}번 방</h2><p>나가도 자리는 그대로 남아요. 방 번호로 다시 들어오면 이어서 할 수 있어요.</p><button class="btn" data-do="close">계속하기</button><button class="btn quiet" data-do="share">초대 링크 보내기</button><button class="btn quiet" data-do="leave">첫 화면으로 나가기</button>`),
  leave: () => leave(),
};
async function join(code) {
  if (!/^\d{6}$/.test(code || '')) throw new Error('방 번호 6자리를 입력해 주세요');
  const old = store(localStorage, 'seat');
  enter(await api(`/api/rooms/${code}/join`, old?.code === code ? { token: old.token } : {}).catch(e => { if (old?.code === code && /없는 방/.test(e.message)) { store(localStorage, 'seat', null); render(); } throw e; }));
}
document.addEventListener('click', e => {
  const b = e.target.closest('button');
  if (e.target === sheet && !sheet.dataset.keep) return DO.close();
  if (!b || b.disabled) return;
  if (b.dataset.do) return DO[b.dataset.do]();
  if (b.dataset.die) { const id = +b.dataset.die; sel = sel?.die === id ? null : { die: id, delta: 0, slot: null }; }
  else if (b.dataset.step) sel.delta += +b.dataset.step;
  else if (b.dataset.slot) sel.slot = b.dataset.slot;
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
if (room && seatNow?.code === room) enter(seatNow);
else { render(); if (room) guard(join)(room).then(() => { if (!net) history.replaceState(null, '', '/'); }); }

import { DurableObject } from 'cloudflare:workers';
import { act, newGame, ready, view } from './public/engine.js';

const json = (o, status = 200) => Response.json(o, { status });
const KEEP = 14 * 24 * 3600e3; // 이 기간 동안 쓰지 않은 방은 지운다
const STALE = 27e3; // 화면은 10초마다 신호를 보낸다. 이만큼 끊기면 자리를 비운 것으로 본다
const rng = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

export default {
  async fetch(req, env) {
    const { pathname } = new URL(req.url);
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
    const room = code => env.ROOMS.get(env.ROOMS.idFromName(code));
    if (pathname === '/api/rooms' && req.method === 'POST') {
      const { airport } = await req.json().catch(() => ({})) || {};
      try { newGame({ airport }); } catch (e) { return json({ error: e.message }, 400); }
      for (let i = 0; i < 8; i++) {
        const code = String(100000 + Math.floor(rng() * 900000)), r = await room(code).open(code, airport || 'cat');
        if (r) return json(r);
      }
      return json({ error: '방을 만들지 못했어요. 다시 눌러 주세요' }, 503);
    }
    const m = pathname.match(/^\/api\/rooms\/(\d{6})\/(join|ws)$/);
    if (!m) return json({ error: '방 번호 6자리를 확인해 주세요' }, 404);
    if (m[2] === 'ws') return room(m[1]).fetch(req);
    if (req.method !== 'POST') return json({ error: '잘못된 요청이에요' }, 405);
    const { token } = await req.json().catch(() => ({})) || {};
    const r = await room(m[1]).join(token);
    return r.error ? json(r, 409) : json(r);
  },
};

// 방 하나 = 객체 하나. 전체 상태는 여기에만 있고 각자에게 보이는 것만 보낸다. 자리 0 = 기장, 1 = 부기장.
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  load() { return this.ctx.storage.get('room'); }
  async save(r) { r.touched = Date.now(); await this.ctx.storage.put('room', r); await this.arm(r); }

  socks(token, except) { return this.ctx.getWebSockets(token).filter(w => w !== except && w.readyState === 1); }
  seen(token, except) { return Math.max(0, ...this.socks(token, except).map(w => Math.max(w.deserializeAttachment()?.at || 0, +(this.ctx.getWebSocketAutoResponseTimestamp(w) || 0)))); }
  present(token, except) { return !!token && Date.now() - this.seen(token, except) < STALE; }
  // 신호가 말없이 끊긴 사람을 상대에게 알리려고, 접속한 사람이 있는 동안에만 자주 깨어난다
  async arm(r) {
    const live = r.seats.filter(t => this.present(t)).map(t => this.seen(t));
    await this.ctx.storage.setAlarm(live.length ? Math.max(Math.min(...live) + STALE + 300, Date.now() + 1000) : r.touched + KEEP);
  }

  async open(code, airport) {
    if (await this.load()) return null;
    const token = crypto.randomUUID();
    await this.save({ code, airport, seats: [token, null], game: null });
    return { code, token };
  }
  // 예전 자리표가 있으면 그 자리로, 없으면 빈자리나 연결이 끊긴 자리로 앉힌다
  async join(old) {
    const r = await this.load();
    if (!r) return { error: '없는 방이에요. 번호를 확인해 주세요' };
    const mine = typeof old === 'string' ? r.seats.indexOf(old) : -1, open = r.seats.findIndex(t => !this.present(t));
    if (mine >= 0 && (open < 0 || !this.present(old))) return { code: r.code, token: old };
    const empty = r.seats.indexOf(null), seat = empty >= 0 ? empty : open;
    if (seat < 0) return { error: '두 자리가 모두 찼어요. 방금 끊겼다면 30초 뒤에 다시 들어와 주세요' };
    for (const w of r.seats[seat] ? this.ctx.getWebSockets(r.seats[seat]) : []) w.close(4004, 'moved');
    const token = r.seats[seat] = crypto.randomUUID();
    await this.save(r);
    this.tell(r);
    return { code: r.code, token };
  }
  async fetch(req) {
    if (req.headers.get('Upgrade') !== 'websocket') return json({ error: '잘못된 요청이에요' }, 426);
    const r = await this.load(), token = new URL(req.url).searchParams.get('token');
    const [client, server] = Object.values(new WebSocketPair());
    if (!r || !token || !r.seats.includes(token)) { server.accept(); server.close(4004, 'gone'); } else {
      this.ctx.acceptWebSocket(server, [token]);
      server.serializeAttachment({ at: Date.now() });
      await this.save(r);
      this.tell(r);
    }
    return new Response(null, { status: 101, webSocket: client });
  }
  tell(r, leaving) {
    const here = r.seats.map(t => this.present(t, leaving));
    r.seats.forEach((t, seat) => {
      const msg = JSON.stringify({ type: 'state', code: r.code, airport: r.airport, seat, here, joined: r.seats.map(Boolean), game: r.game && view(r.game, seat) });
      for (const w of t ? this.socks(t, leaving) : []) try { w.send(msg); } catch { /* 끊긴 연결 */ }
    });
  }
  async webSocketMessage(ws, text) {
    const r = await this.load(), token = this.ctx.getTags(ws)[0], seat = r ? r.seats.indexOf(token) : -1;
    if (seat < 0) return;
    try {
      const m = JSON.parse(text), idle = !r.game || r.game.phase === 'over';
      if (m.type === 'swap' && idle) { r.seats.reverse(); r.game = null; }
      else if (m.type === 'lobby' && idle) r.game = null;
      else if (m.type === 'airport' && !r.game) { newGame({ airport: m.airport }); r.airport = m.airport; }
      else if ((m.type === 'start' && !r.game) || (m.type === 'again' && r.game?.phase === 'over')) {
        if (!r.seats.every(t => this.present(t))) throw new Error('두 사람이 모두 들어와야 출발할 수 있어요');
        const airport = m.airport || r.airport;
        r.game = newGame({ airport, rng }); r.airport = airport;
      } else if (m.type === 'ready' && r.game && m.round === r.game.round && r.game.phase === 'brief') r.game = ready(r.game, seat, m.on !== false, rng);
      else if (m.type === 'act' && r.game && m.seq === r.game.seq) r.game = act(r.game, seat, m.action);
      else return this.tell(r); // 늦게 도착한 요청에는 지금 상태를 다시 알려 준다
      await this.save(r);
      this.tell(r);
    } catch (e) { ws.send(JSON.stringify({ type: 'error', message: e instanceof SyntaxError ? '잘못된 요청이에요' : e.message })); }
  }
  async webSocketClose(ws) {
    try { ws.close(1000); } catch { /* 이미 닫힘 */ }
    const r = await this.load();
    if (!r) return;
    await this.arm(r);
    this.tell(r, ws);
  }
  webSocketError(ws) { return this.webSocketClose(ws); }
  async alarm() {
    const r = await this.load();
    if (!r) return;
    if (r.seats.some(t => this.present(t)) || Date.now() < r.touched + KEEP) { this.tell(r); return this.arm(r); }
    for (const w of this.ctx.getWebSockets()) w.close(1000);
    await this.ctx.storage.deleteAll();
  }
}

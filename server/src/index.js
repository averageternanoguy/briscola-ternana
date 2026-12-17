/*
 * Briscola Ternana - server per le partite online (Cloudflare Workers + Durable Objects).
 *
 *  POST /api/rooms          crea un tavolo privato, risponde { code }
 *  GET  /ws/room/:CODE      WebSocket del tavolo   (?pid=&name=&icon=)
 *  GET  /ws/queue           WebSocket della coda pubblica (?pid=&name=&icon=)
 *
 * Ogni tavolo e' un Durable Object "Room": tiene il mazzo e applica le regole
 * con lo stesso motore del gioco (js/engine.js). Ai giocatori manda solo quello
 * che possono vedere: le carte dell'avversario e il mazzo restano coperti.
 */
import { DurableObject } from 'cloudflare:workers';
import E from '../../js/engine.js';

const CODE_LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // niente I e O: si confondono con 1 e 0
const AWAY_MS = 30000;        // tempo per rientrare a partita iniziata
const TAUNT_MS = 5000;        // attesa minima tra due battute
const TAUNTS = 8;
const ROOM_TTL_MS = 20 * 60000; // un tavolo senza nessuno collegato si chiude dopo 20 minuti
const QUEUE_MS = 60000;       // la coda pubblica aspetta al massimo un minuto
const ICONS = ['thyrus', 'pressa', 'pampepato', 'cascata', 'lancia', 'fontana', 'ciriole', 'acciaieria', 'valentino', 'api'];

/* ---------------- helpers ---------------- */
function randomCode() {
  const a = new Uint32Array(4); crypto.getRandomValues(a);
  return Array.from(a, (n) => CODE_LETTERS[n % CODE_LETTERS.length]).join('');
}
function cleanName(s) {
  s = String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  return s || 'Ternano';
}
function cleanIcon(s) { return ICONS.includes(s) ? s : ICONS[0]; }
function cleanPid(s) { s = String(s || ''); return /^[A-Za-z0-9_-]{8,40}$/.test(s) ? s : null; }
function who(url) {
  const q = url.searchParams;
  return { pid: cleanPid(q.get('pid')), name: cleanName(q.get('name')), icon: cleanIcon(q.get('icon')) };
}
function allowed(env, origin) {
  if (!origin) return true; // app nativa / test: nessun Origin
  return String(env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).includes(origin);
}
function cors(env, req, res) {
  const o = req.headers.get('Origin');
  if (o && allowed(env, o)) {
    res.headers.set('Access-Control-Allow-Origin', o);
    res.headers.set('Vary', 'Origin');
  }
  return res;
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json' } });
function send(ws, msg) { try { ws.send(JSON.stringify(msg)); } catch (e) { /* chiuso */ } }
// WebSocket aperto solo per dire perche' non si entra
function refuse(code) {
  const pair = new WebSocketPair();
  pair[1].accept();
  send(pair[1], { t: 'error', code });
  pair[1].close(4000, code);
  return new Response(null, { status: 101, webSocket: pair[0] });
}

async function createRoom(env, isPublic) {
  for (let i = 0; i < 8; i++) {
    const code = randomCode();
    const stub = env.ROOM.get(env.ROOM.idFromName(code));
    const r = await stub.fetch('https://room/init', { method: 'POST', body: JSON.stringify({ code, public: !!isPublic }) });
    if (r.ok) return code;
  }
  throw new Error('no free code');
}

/* ---------------- worker ---------------- */
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin');
    if (req.method === 'OPTIONS') {
      const r = new Response(null, { status: 204, headers: { 'Access-Control-Allow-Methods': 'POST, GET, OPTIONS', 'Access-Control-Allow-Headers': 'content-type', 'Access-Control-Max-Age': '86400' } });
      return cors(env, req, r);
    }
    if (!allowed(env, origin)) return new Response('origin not allowed', { status: 403 });

    if (url.pathname === '/api/rooms' && req.method === 'POST') {
      const code = await createRoom(env, false);
      return cors(env, req, json({ code }));
    }
    const m = url.pathname.match(/^\/ws\/room\/([A-Za-z]{4})$/);
    if (m) {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
      const code = m[1].toUpperCase();
      return env.ROOM.get(env.ROOM.idFromName(code)).fetch(req);
    }
    if (url.pathname === '/ws/queue') {
      if (req.headers.get('Upgrade') !== 'websocket') return new Response('websocket only', { status: 426 });
      return env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(req);
    }
    if (url.pathname === '/') return new Response('Briscola Ternana: server online ok');
    return new Response('not found', { status: 404 });
  }
};

/* ---------------- vista di un giocatore ----------------
 * Ogni giocatore si vede sempre come giocatore 0. Le carte coperte diventano 'x'. */
function viewState(s, p) {
  const f = (i) => (i == null ? i : (i === p ? 0 : 1));
  const opp = 1 - p;
  const last = s.deck.length - 1;
  return {
    seed: 0,
    dealer: f(s.dealer),
    trumpCard: s.trumpCard,
    trumpSuit: s.trumpSuit,
    deck: s.deck.map((c, i) => (i === last ? c : 'x')), // l'ultima e' la briscola scoperta
    hands: [s.hands[p].slice(), s.hands[opp].map((c) => (c === s.trumpCard && s.trumpHolder === opp ? c : 'x'))],
    table: s.table.map((t) => ({ player: f(t.player), card: t.card })),
    leader: f(s.leader),
    turn: f(s.turn),
    points: [s.points[p], s.points[opp]],
    captured: [s.captured[p].slice(), s.captured[opp].slice()],
    trickNumber: s.trickNumber,
    history: s.history.map((t) => ({ number: t.number, leader: f(t.leader), plays: t.plays.map((x) => ({ player: f(x.player), card: x.card })), winner: f(t.winner), points: t.points })),
    trumpHolder: f(s.trumpHolder),
    over: s.over
  };
}
function viewRes(res, p) {
  const f = (i) => (i == null ? i : (i === p ? 0 : 1));
  const events = res.events.map((ev) => {
    const e = Object.assign({}, ev);
    if ('player' in e) e.player = f(e.player);
    if (e.from) e.from = e.from.map(f);
    if (e.type === 'cardDrawn' && e.player === 1 && !e.isTrumpCard) e.card = 'x';
    if (e.type === 'gameOver') { e.points = p === 0 ? e.points.slice() : [e.points[1], e.points[0]]; e.winner = f(e.winner); }
    return e;
  });
  return { events, trickComplete: res.trickComplete, trickWinner: f(res.trickWinner), trickPoints: res.trickPoints, gameOver: res.gameOver, nextTurn: f(res.nextTurn) };
}

/* ---------------- Room ---------------- */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.d = null;
    ctx.blockConcurrencyWhile(async () => { this.d = (await ctx.storage.get('r')) || null; });
  }
  async save() { await this.ctx.storage.put('r', this.d); }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === '/init') {
      if (this.d) return new Response('taken', { status: 409 });
      const b = await req.json();
      this.d = { code: b.code, public: !!b.public, created: Date.now(), touched: Date.now(), players: [], phase: 'waiting', state: null, result: null, rematch: [false, false], taunt: [0, 0], dealer: 1, games: 0 };
      await this.save();
      await this.ctx.storage.setAlarm(Date.now() + ROOM_TTL_MS);
      return new Response('ok');
    }
    // WebSocket di un giocatore
    const me = who(url);
    if (!me.pid) return refuse('badplayer');
    if (!this.d) return refuse('notfound');
    let seat = this.d.players.findIndex((pl) => pl.pid === me.pid);
    if (seat < 0) {
      if (this.d.players.length >= 2) return refuse('full');
      if (this.d.phase !== 'waiting') return refuse('notfound');
      this.d.players.push({ pid: me.pid, name: me.name, icon: me.icon, connected: true, awayAt: 0, left: false });
      seat = this.d.players.length - 1;
    }
    // chiude eventuali socket vecchi dello stesso giocatore (rientro)
    for (const ws of this.ctx.getWebSockets('p' + seat)) { try { ws.close(4001, 'replaced'); } catch (e) { /* */ } }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], ['p' + seat]);
    pair[1].serializeAttachment({ seat });
    const pl = this.d.players[seat];
    const wasAway = !pl.connected || pl.awayAt;
    pl.connected = true; pl.awayAt = 0; pl.name = me.name; pl.icon = me.icon;
    this.d.touched = Date.now();

    // il nuovo socket riceve subito chi c'e' al tavolo, poi l'eventuale partita
    this.sendRoom();
    let started = false;
    if (this.d.phase === 'waiting' && this.d.players.length === 2) { this.startGame(); started = true; }
    await this.save();
    if (!started) {
      if (this.d.phase !== 'waiting') this.sendSync(seat, pair[1]);
      if (wasAway && this.d.phase === 'playing') this.toSeat(1 - seat, { t: 'back' });
    }
    await this.scheduleAlarm();
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  socketsOf(seat) { return this.ctx.getWebSockets('p' + seat); }
  toSeat(seat, msg) { for (const ws of this.socketsOf(seat)) send(ws, msg); }
  playerInfo(pl) { return pl ? { name: pl.name, icon: pl.icon, connected: !!pl.connected && !pl.awayAt, left: !!pl.left } : null; }
  sendRoom() {
    for (let s = 0; s < this.d.players.length; s++) {
      this.toSeat(s, { t: 'room', code: this.d.code, public: this.d.public, phase: this.d.phase, me: this.playerInfo(this.d.players[s]), opp: this.playerInfo(this.d.players[1 - s]) });
    }
  }
  resultFor(seat) {
    const r = this.d.result;
    if (!r) return null;
    return { winner: r.winner == null ? null : (r.winner === seat ? 0 : 1), reason: r.reason, points: seat === 0 ? r.points : [r.points[1], r.points[0]] };
  }
  sendSync(seat, ws) {
    const msg = { t: 'sync', phase: this.d.phase, state: this.d.state ? viewState(this.d.state, seat) : null, result: this.resultFor(seat), rematch: { me: this.d.rematch[seat], opp: this.d.rematch[1 - seat] }, games: this.d.games };
    const opp = this.d.players[1 - seat];
    if (opp && opp.awayAt) msg.oppAwayMs = Math.max(0, AWAY_MS - (Date.now() - opp.awayAt));
    if (ws) send(ws, msg); else this.toSeat(seat, msg);
  }

  startGame() {
    this.d.state = E.createGame({ dealer: this.d.dealer });
    this.d.dealer = 1 - this.d.dealer;
    this.d.phase = 'playing';
    this.d.result = null;
    this.d.rematch = [false, false];
    this.d.games++;
    for (let s = 0; s < 2; s++) this.toSeat(s, { t: 'start', state: viewState(this.d.state, s), games: this.d.games });
  }

  endGame(winner, reason) {
    const pts = this.d.state ? this.d.state.points.slice() : [0, 0];
    this.d.phase = 'over';
    this.d.result = { winner, reason, points: pts };
    this.d.rematch = [false, false];
    if (reason !== 'normal') for (let s = 0; s < 2; s++) this.toSeat(s, { t: 'end', result: this.resultFor(s) });
  }

  async webSocketMessage(ws, raw) {
    if (!this.d) return;
    let m; try { m = JSON.parse(raw); } catch (e) { return; }
    const { seat } = ws.deserializeAttachment() || {};
    if (seat !== 0 && seat !== 1) return;
    this.d.touched = Date.now();
    const st = this.d.state;
    switch (m.t) {
      case 'ping': send(ws, { t: 'pong' }); return;
      case 'sync': this.sendSync(seat, ws); return;
      case 'play': {
        if (this.d.phase !== 'playing' || !st || st.turn !== seat || !st.hands[seat].includes(m.card)) {
          send(ws, { t: 'error', code: 'badmove' }); this.sendSync(seat, ws); return;
        }
        const res = E.playCard(st, seat, m.card);
        for (let s = 0; s < 2; s++) this.toSeat(s, { t: 'played', player: s === seat ? 0 : 1, card: m.card, res: viewRes(res, s), state: viewState(st, s) });
        if (res.gameOver) {
          const sc = E.score(st);
          this.endGame(sc.winner, 'normal');
        }
        await this.save();
        return;
      }
      case 'taunt': {
        const n = m.n | 0;
        if (n < 0 || n >= TAUNTS) return;
        const now = Date.now();
        if (now - this.d.taunt[seat] < TAUNT_MS - 300) return; // troppo presto: ignorata
        this.d.taunt[seat] = now;
        this.toSeat(1 - seat, { t: 'taunt', n });
        await this.save();
        return;
      }
      case 'rematch': {
        if (this.d.phase !== 'over') return;
        const opp = this.d.players[1 - seat];
        if (!opp || opp.left) { send(ws, { t: 'left' }); return; }
        this.d.rematch[seat] = true;
        if (this.d.rematch[0] && this.d.rematch[1]) this.startGame();
        else this.toSeat(1 - seat, { t: 'rematch' });
        await this.save();
        return;
      }
      case 'leave': {
        await this.leave(seat);
        try { ws.close(1000, 'bye'); } catch (e) { /* */ }
        return;
      }
    }
  }

  async leave(seat) {
    const pl = this.d.players[seat];
    if (!pl) return;
    if (this.d.phase === 'waiting') {
      this.d.players.splice(seat, 1);
      if (!this.d.players.length) { await this.close(); return; }
    } else {
      pl.left = true; pl.connected = false; pl.awayAt = 0;
      if (this.d.phase === 'playing') this.endGame(1 - seat, 'left');
      else this.toSeat(1 - seat, { t: 'left' });
    }
    await this.save();
    this.sendRoom();
  }

  async webSocketClose(ws, code) {
    try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch (e) { /* gia' chiuso */ }
    await this.dropped(ws);
  }
  async webSocketError(ws) { await this.dropped(ws); }
  async dropped(ws) {
    if (!this.d) return;
    const { seat } = ws.deserializeAttachment() || {};
    const pl = this.d.players[seat];
    if (!pl || pl.left) return;
    // un altro socket dello stesso giocatore e' ancora aperto (rientro gia' fatto)
    if (this.socketsOf(seat).some((s) => s !== ws && s.readyState === 1)) return;
    pl.connected = false;
    if (this.d.phase === 'playing') {
      pl.awayAt = Date.now();
      this.toSeat(1 - seat, { t: 'away', ms: AWAY_MS });
    }
    this.d.touched = Date.now();
    await this.save();
    await this.scheduleAlarm();
  }

  async scheduleAlarm() {
    if (!this.d) return;
    let next = this.d.touched + ROOM_TTL_MS;
    for (const pl of this.d.players) if (pl.awayAt) next = Math.min(next, pl.awayAt + AWAY_MS);
    await this.ctx.storage.setAlarm(next);
  }

  async alarm() {
    if (!this.d) return;
    const now = Date.now();
    if (this.d.phase === 'playing') {
      const gone = this.d.players.findIndex((pl) => pl.awayAt && now - pl.awayAt >= AWAY_MS - 200);
      if (gone >= 0) {
        this.d.players[gone].awayAt = 0;
        this.endGame(1 - gone, 'forfeit');
        this.d.touched = now;
        await this.save();
        this.sendRoom();
      }
    }
    const anyone = this.ctx.getWebSockets().some((s) => s.readyState === 1);
    if (!anyone && now - this.d.touched >= ROOM_TTL_MS - 1000) { await this.close(); return; }
    await this.scheduleAlarm();
  }

  async close() {
    for (const ws of this.ctx.getWebSockets()) { try { ws.close(4002, 'closed'); } catch (e) { /* */ } }
    this.d = null;
    await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.deleteAll();
  }
}

/* ---------------- Lobby (coda pubblica) ---------------- */
export class Lobby extends DurableObject {
  async fetch(req) {
    const me = who(new URL(req.url));
    if (!me.pid) return refuse('badplayer');
    const now = Date.now();
    // il primo che aspetta da piu' tempo (non se stesso)
    const waiting = this.ctx.getWebSockets('q')
      .map((ws) => ({ ws, a: ws.deserializeAttachment() }))
      .filter((w) => w.a && w.a.pid !== me.pid && w.ws.readyState === 1 && now - w.a.at < QUEUE_MS)
      .sort((x, y) => x.a.at - y.a.at);
    // stesso giocatore gia' in coda (secondo tab): chiudo il vecchio
    for (const ws of this.ctx.getWebSockets('q')) {
      const a = ws.deserializeAttachment();
      if (a && a.pid === me.pid) { try { ws.close(4001, 'replaced'); } catch (e) { /* */ } }
    }
    const pair = new WebSocketPair();
    if (waiting.length) {
      const other = waiting[0];
      const code = await createRoom(this.env, true);
      pair[1].accept();
      send(pair[1], { t: 'matched', code });
      send(other.ws, { t: 'matched', code });
      try { other.ws.close(1000, 'matched'); } catch (e) { /* */ }
      pair[1].close(1000, 'matched');
      return new Response(null, { status: 101, webSocket: pair[0] });
    }
    this.ctx.acceptWebSocket(pair[1], ['q']);
    pair[1].serializeAttachment({ pid: me.pid, at: now });
    send(pair[1], { t: 'queued', ms: QUEUE_MS });
    await this.ctx.storage.setAlarm(now + QUEUE_MS + 1000);
    return new Response(null, { status: 101, webSocket: pair[0] });
  }
  async webSocketMessage(ws, raw) { if (raw === '{"t":"ping"}') send(ws, { t: 'pong' }); }
  async webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code, 'bye'); } catch (e) { /* */ } }
  async alarm() {
    const now = Date.now();
    let next = 0;
    for (const ws of this.ctx.getWebSockets('q')) {
      const a = ws.deserializeAttachment();
      if (!a || now - a.at >= QUEUE_MS) { send(ws, { t: 'timeout' }); try { ws.close(1000, 'timeout'); } catch (e) { /* */ } }
      else next = Math.max(next, a.at + QUEUE_MS + 1000);
    }
    if (next) await this.ctx.storage.setAlarm(next);
  }
}

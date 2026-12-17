/*
 * Prova del server online contro "wrangler dev" (npm run dev, porta 8787).
 * Uso: node test/online.test.js [http://127.0.0.1:8787] [--forfeit]
 */
'use strict';
const BASE = process.argv.find((a) => a.startsWith('http')) || 'http://127.0.0.1:8787';
const WSB = BASE.replace(/^http/, 'ws');
const FORFEIT = process.argv.includes('--forfeit');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0;
const ok = (c, msg) => { if (c) console.log('  ok   ' + msg); else { fails++; console.log('  FAIL ' + msg); } };

class Client {
  constructor(name, pid) { this.name = name; this.pid = pid || 'pid_' + name + '_' + Math.random().toString(36).slice(2, 10); this.msgs = []; this.waiters = []; }
  open(path) {
    return new Promise((res, rej) => {
      const q = `pid=${this.pid}&name=${encodeURIComponent(this.name)}&icon=pressa`;
      this.ws = new WebSocket(`${WSB}${path}?${q}`);
      this.ws.onopen = () => res(this);
      this.ws.onerror = (e) => rej(e);
      this.ws.onclose = () => { this.closed = true; };
      this.ws.onmessage = (e) => {
        const m = JSON.parse(e.data); this.msgs.push(m);
        if (m.state) this.state = m.state;
        this.waiters = this.waiters.filter((w) => { if (w.f(m)) { w.res(m); return false; } return true; });
      };
    });
  }
  next(t, ms = 5000) {
    const f = typeof t === 'function' ? t : (m) => m.t === t;
    const i = this.msgs.findIndex(f);
    if (i >= 0) return Promise.resolve(this.msgs.splice(i, 1)[0]);
    return new Promise((res, rej) => {
      const w = { f: (m) => { if (f(m)) { this.msgs.splice(this.msgs.indexOf(m), 1); return true; } return false; }, res };
      this.waiters.push(w);
      setTimeout(() => rej(new Error(this.name + ' timeout waiting ' + t)), ms);
    });
  }
  send(o) { this.ws.send(JSON.stringify(o)); }
  close() { try { this.ws.close(); } catch (e) { /* */ } }
}

async function playOut(a, b) {
  const byTurn = () => (a.state.turn === 0 ? [a, b] : [b, a]);
  let plays = 0;
  while (!a.state.over) {
    const [me, other] = byTurn();
    const hand = me.state.hands[0];
    if (other.state.hands[1].some((c) => c !== 'x' && c !== other.state.trumpCard)) ok(false, 'avversario vede le mie carte');
    me.send({ t: 'play', card: hand[Math.floor(Math.random() * hand.length)] });
    await Promise.all([me.next('played'), other.next('played')]);
    plays++;
  }
  return plays;
}

(async () => {
  console.log('crea tavolo privato');
  const r = await fetch(BASE + '/api/rooms', { method: 'POST', headers: { Origin: 'https://averageternanoguy.github.io' } });
  const { code } = await r.json();
  ok(/^[A-Z]{4}$/.test(code), 'codice ' + code);
  ok(r.headers.get('access-control-allow-origin') === 'https://averageternanoguy.github.io', 'CORS per GitHub Pages');
  const bad = await fetch(BASE + '/api/rooms', { method: 'POST', headers: { Origin: 'https://evil.example' } });
  ok(bad.status === 403, 'origine sconosciuta rifiutata');

  const a = await new Client('Federico').open('/ws/room/' + code);
  let m = await a.next('room');
  ok(m.code === code && m.opp === null && m.phase === 'waiting', 'host in attesa');
  const b = await new Client('Marco').open('/ws/room/' + code.toLowerCase());
  const [sa, sb] = await Promise.all([a.next('start'), b.next('start')]);
  ok(sa.state.hands[0].length === 3 && sb.state.hands[0].length === 3, 'partita iniziata, 3 carte a testa');
  ok(sa.state.hands[1].every((c) => c === 'x'), 'carte avversario coperte');
  ok(sa.state.deck.slice(0, -1).every((c) => c === 'x') && sa.state.deck[sa.state.deck.length - 1] === sa.state.trumpCard, 'mazzo coperto, briscola visibile');
  ok(sa.state.turn !== sb.state.turn, 'turni speculari');

  const c = new Client('Terzo');
  await c.open('/ws/room/' + code); m = await c.next('error');
  ok(m.code === 'full', 'terzo giocatore: tavolo pieno');
  const d = new Client('Nessuno'); await d.open('/ws/room/ZZZZ'); m = await d.next('error');
  ok(m.code === 'notfound', 'codice inesistente');

  // mossa fuori turno
  const [notTurn] = a.state.turn === 0 ? [b] : [a];
  notTurn.send({ t: 'play', card: notTurn.state.hands[0][0] });
  m = await notTurn.next('error'); ok(m.code === 'badmove', 'mossa fuori turno rifiutata');

  // battute con attesa di 5 secondi
  a.send({ t: 'taunt', n: 1 });
  m = await b.next('taunt'); ok(m.n === 1, 'battuta arriva all\'avversario');
  a.send({ t: 'taunt', n: 2 });
  await sleep(600);
  ok(!b.msgs.some((x) => x.t === 'taunt'), 'seconda battuta entro 5 s ignorata');

  // rientro durante la partita
  a.close(); m = await b.next('away'); ok(m.ms === 30000, 'avversario avvisato: 30 s per rientrare');
  const a2 = new Client('Federico', a.pid); await a2.open('/ws/room/' + code);
  m = await a2.next('sync'); ok(m.phase === 'playing' && m.state.hands[0].length >= 2, 'rientro: stato della partita ripreso');
  a2.state = m.state;
  m = await b.next('back'); ok(!!m, 'avversario avvisato del rientro');

  if (FORFEIT) {
    a2.close(); await b.next('away');
    console.log('  aspetto 31 s per la sconfitta a tavolino...');
    m = await b.next('end', 40000); ok(m.result.winner === 0 && m.result.reason === 'forfeit', 'vittoria a tavolino dopo 30 s');
  } else {
    const n = await playOut(a2, b);
    ok(n === 40, 'partita completa, 40 carte giocate');
    const pa = a2.state.points, pb = b.state.points;
    ok(pa[0] + pa[1] === 120 && pa[0] === pb[1], 'punti totali 120 e uguali per i due');
    // rivincita
    a2.send({ t: 'rematch' }); m = await b.next('rematch'); ok(!!m, 'richiesta rivincita arrivata');
    b.send({ t: 'rematch' });
    const [r1] = await Promise.all([a2.next('start'), b.next('start')]);
    ok(r1.games === 2, 'rivincita partita');
    // abbandono volontario
    a2.send({ t: 'leave' }); m = await b.next('end'); ok(m.result.winner === 0 && m.result.reason === 'left', 'chi esce perde a tavolino');
  }
  a2.close(); b.close(); c.close(); d.close();

  console.log('coda pubblica');
  const q1 = await new Client('Uno').open('/ws/queue');
  m = await q1.next('queued'); ok(m.ms === 60000, 'in coda, timeout 60 s');
  const q2 = await new Client('Due').open('/ws/queue');
  const [m1, m2] = await Promise.all([q1.next('matched'), q2.next('matched')]);
  ok(m1.code === m2.code, 'abbinati allo stesso tavolo ' + m1.code);
  const p1 = await new Client('Uno', q1.pid).open('/ws/room/' + m1.code);
  const p2 = await new Client('Due', q2.pid).open('/ws/room/' + m1.code);
  await Promise.all([p1.next('start'), p2.next('start')]);
  ok(true, 'partita pubblica iniziata');
  p1.close(); p2.close();

  console.log(fails ? `\n${fails} controlli FALLITI` : '\nTutto ok');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });

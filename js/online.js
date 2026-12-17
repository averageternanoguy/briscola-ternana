/*
 * Briscola Ternana - collegamento al server delle partite online.
 * window.BriscolaNet:
 *   SERVER                       indirizzo del server (Cloudflare Worker)
 *   createRoom()                 -> Promise<code>
 *   room(code, me, on)           -> Conn: tavolo (privato o pubblico), si ricollega da solo
 *   queue(me, on)                -> Conn: coda pubblica
 * me = { pid, name, icon }; on(msg) riceve ogni messaggio del server,
 * piu' { t: 'net', status: 'open' | 'lost' | 'closed' }.
 */
(function () {
  'use strict';

  // Indirizzo del server: si puo' cambiare per le prove con ?server=... (resta salvato)
  const DEFAULT_SERVER = 'https://briscola-ternana.averageternanoguy.workers.dev';
  let SERVER = DEFAULT_SERVER;
  try {
    const q = new URLSearchParams(location.search).get('server');
    if (q) localStorage.setItem('briscolaTernana.server', q);
    SERVER = localStorage.getItem('briscolaTernana.server') || DEFAULT_SERVER;
  } catch (e) { /* private mode */ }
  const WS = () => SERVER.replace(/^http/, 'ws');

  function newPid() {
    const a = new Uint8Array(12); crypto.getRandomValues(a);
    return 'p' + Array.from(a, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
  }

  async function createRoom() {
    const r = await fetch(SERVER + '/api/rooms', { method: 'POST' });
    if (!r.ok) throw new Error('server ' + r.status);
    return (await r.json()).code;
  }

  class Conn {
    constructor(path, me, on, retry) {
      this.path = path; this.me = me; this.on = on; this.retry = retry;
      this.closed = false; this.tries = 0; this.ws = null; this.ping = 0; this.seen = Date.now();
      this.onVisible = () => {
        if (document.visibilityState !== 'visible' || this.closed) return;
        if (!this.ws || this.ws.readyState > 1) this.connect();
        else if (Date.now() - this.seen > 12000) this.drop();   // tornato dopo un po': meglio ricollegarsi subito
        else this.send({ t: 'ping' });
      };
      document.addEventListener('visibilitychange', this.onVisible);
      this.connect();
    }
    connect() {
      clearTimeout(this.timer);
      const q = 'pid=' + encodeURIComponent(this.me.pid) + '&name=' + encodeURIComponent(this.me.name) + '&icon=' + encodeURIComponent(this.me.icon);
      let ws;
      try { ws = new WebSocket(WS() + this.path + '?' + q); } catch (e) { this.lost(); return; }
      this.ws = ws;
      ws.onopen = () => {
        if (ws !== this.ws) return;
        this.tries = 0; this.seen = Date.now();
        this.on({ t: 'net', status: 'open' });
        clearInterval(this.ping);
        // il server risponde a ogni ping: se tace da 25 s la linea e' morta, ci si ricollega
        this.ping = setInterval(() => {
          if (Date.now() - this.seen > 25000) { this.drop(); return; }
          this.send({ t: 'ping' });
        }, 8000);
      };
      ws.onmessage = (e) => {
        if (ws !== this.ws) return;
        this.seen = Date.now();
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (m.t === 'pong') return;
        if (window.__netlog) window.__netlog.push(m.t + (m.code ? ':' + m.code : ''));
        if (m.t === 'error' && ['notfound', 'full', 'badplayer'].includes(m.code)) this.retry = false;
        this.on(m);
      };
      ws.onclose = (e) => {
        if (ws !== this.ws) return;
        clearInterval(this.ping);
        if (this.closed) return;
        // chiuso dal server di proposito: non ci si ricollega
        if (!this.retry || e.code === 4000 || e.code === 4001 || e.code === 4002) { this.closed = true; this.cleanup(); this.on({ t: 'net', status: 'closed', code: e.code }); return; }
        this.lost();
      };
    }
    // linea morta: si abbandona il socket senza aspettare la chiusura e se ne apre un altro
    drop() {
      const old = this.ws; this.ws = null;
      clearInterval(this.ping);
      if (old) { old.onclose = old.onmessage = old.onopen = null; try { old.close(); } catch (e) { /* */ } }
      if (!this.closed) this.lost();
    }
    lost() {
      this.on({ t: 'net', status: 'lost' });
      const wait = Math.min(4000, 500 * Math.pow(1.6, this.tries++));
      this.timer = setTimeout(() => { if (!this.closed) this.connect(); }, wait);
    }
    send(o) {
      if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify(o)); return true; }
      return false;
    }
    cleanup() { clearTimeout(this.timer); clearInterval(this.ping); document.removeEventListener('visibilitychange', this.onVisible); }
    close() {
      this.closed = true; this.cleanup();
      if (this.ws) { try { this.ws.close(1000); } catch (e) { /* */ } }
    }
  }

  window.BriscolaNet = {
    get SERVER() { return SERVER; },
    newPid,
    createRoom,
    room: (code, me, on) => new Conn('/ws/room/' + code, me, on, true),
    queue: (me, on) => new Conn('/ws/queue', me, on, false)
  };
})();

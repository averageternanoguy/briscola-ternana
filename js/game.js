/*
 * Briscola Ternana - front-end controller (screens, table, animations, sounds, stats).
 * Uses window.BriscolaEngine (rules) and window.BriscolaAI (computer) as-is.
 */
(function () {
  'use strict';

  /* =====================================================================
   * CONFIG: names and lines are meant to be edited by the owner.
   * ===================================================================== */
  const OPPONENTS = {
    // score: true = punteggio visibile durante la partita (a Inguastito si conta a mente)
    facile:     { name: 'Lu Fiju',      label: 'Facile',     img: 'avv_facile',     score: true },
    normale:    { name: 'Lu Bardascio', label: 'Normale',    img: 'avv_normale',    score: true },
    inguastito: { name: 'Lu Vecchiu',   label: 'Inguastito', img: 'avv_inguastito', score: false }
  };

  // Battute dell'avversario. Ogni voce e' una lista: ne viene scelta una a caso.
  // inizio: inizio partita | prendeCarico: l'avversario prende un tuo carico (asso o tre)
  // perdeCarico: l'avversario perde un suo carico | ultimaMano: ultima mano
  // vince: l'avversario vince | perde: l'avversario perde | patta: 60 a 60
  const LINES = {
    facile: {
      inizio: ["Eccoce"],
      prendeCarico: ["Quisti fanno mucchiu"],
      perdeCarico: ["Pozzi cecatte"],
      ultimaMano: ["Prepàrate che mo' te sdrumo pure l'urdime tre!"],
      vince: ["Vatte a ffà 'na passeggiata a Piediluco a schiaritte l'idee, va'!"],
      perde: ["C'hai avuto più culo che anima"],
      patta: ["Manco a fallo apposta!"]
    },
    normale: {
      inizio: ["Eccoce"],
      prendeCarico: ["Quisti fanno mucchiu"],
      perdeCarico: ["Pozzi cecatte"],
      ultimaMano: ["Prepàrate che mo' te sdrumo pure l'urdime tre!"],
      vince: ["Vatte a ffà 'na passeggiata a Piediluco a schiaritte l'idee, va'!"],
      perde: ["C'hai avuto più culo che anima"],
      patta: ["Manco a fallo apposta!"]
    },
    inguastito: {
      inizio: ["Ciao lè"],
      prendeCarico: ["Te lu si fatto frega come un bambacione"],
      perdeCarico: ["Non c'ho mancu una lira pe cacciamme n'occhiu"],
      ultimaMano: ["Occhio che mo' te sfilo pure le mutanne!"],
      vince: ["Vattene a giocà a bocce, che è mejo!"],
      perde: ["Te sei sarvato perché stavo a cchiacchierà"],
      patta: ["T'è annata bene che non mè scappata nemmanco na briscola"]
    }
  };

  const LEVELS = ['facile', 'normale', 'inguastito'];
  const ACES = ['bastoni_1', 'coppe_1', 'denari_1', 'spade_1'];
  const ATG_URL = 'https://www.instagram.com/averageternanoguy/';

  /* ===================================================================== */
  const E = window.BriscolaEngine, AI = window.BriscolaAI, SFX = window.BriscolaAudio, SHARE = window.BriscolaShare, TR = window.BriscolaTrofei;
  const $ = (s) => document.querySelector(s);
  const stage = $('#stage'), board = $('#board'), gameEl = $('#game');
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // speed factor (tests can set window.__speed < 1)
  const SP = () => (typeof window.__speed === 'number' ? window.__speed : 1) * localSpeed;
  let localSpeed = 1;

  /* ---------------- persistence ---------------- */
  const STORE_KEY = 'briscolaTernana.v1';
  const defaults = () => ({ sound: true, music: false, level: 'normale', stats: { facile: { w: 0, l: 0, d: 0 }, normale: { w: 0, l: 0, d: 0 }, inguastito: { w: 0, l: 0, d: 0 } }, streak: 0, best: 0, online: { name: '', icon: '', w: 0, l: 0, d: 0, streak: 0, best: 0 }, pid: '' });
  let store = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (raw) { store = Object.assign(defaults(), raw); store.stats = Object.assign(defaults().stats, raw.stats || {}); store.online = Object.assign(defaults().online, raw.online || {}); }
  } catch (e) { /* private mode */ }
  TR.ensure(store);
  const save = () => { try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { /* ignore */ } };

  /* ---------------- assets ---------------- */
  let WEBP = true;
  const cardSrc = (id) => WEBP ? 'assets/cards/webp/332/' + id + '.webp' : 'assets/cards/' + id + '.png';
  const artSrc = (name) => 'assets/art/' + name + (WEBP ? '.webp' : '.jpg');
  const tableSrc = () => 'assets/art/tavolo.jpg';
  const titleSrc = () => 'assets/art/title.' + (WEBP ? 'webp' : 'png');

  function webpSupport() {
    return new Promise((res) => {
      const im = new Image();
      im.onload = () => res(im.width === 1);
      im.onerror = () => res(false);
      im.src = 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA';
    });
  }

  function preload(list, onProgress) {
    let done = 0;
    return Promise.all(list.map((src) => new Promise((res) => {
      const im = new Image();
      const fin = () => { done++; onProgress(done / list.length); res(im); };
      im.onload = () => (im.decode ? im.decode().catch(() => {}).then(fin) : fin());
      im.onerror = fin;
      im.src = src;
    })));
  }

  /* ---------------- screens ---------------- */
  let current = 'loading';
  function show(id) {
    document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('is-active', s.id === id));
    current = id;
    if (id === 'home') animateHomeFan();
  }

  /* ---------------- layout ---------------- */
  let W = 390, H = 844, BW = 110, BH = 174, safe = { t: 0, r: 0, b: 0, l: 0 }, L = null;
  const probe = $('#safe-probe');
  const bubble = $('#bubble');

  // Where things are on the tablecloth photo (raw 864x1536 px; drawn 'cover', centred, on the stage).
  // Plate of pampepato top-right, wine glass bottom-right: cards and piles keep off them.
  const PHOTO = { w: 864, h: 1536, plate: { x: 766, y: 279, r: 296 }, glassTop: 1030 };
  function photo() {
    const k = Math.max(W / PHOTO.w, H / PHOTO.h);
    const ox = (W - PHOTO.w * k) / 2, oy = (H - PHOTO.h * k) / 2;
    const pl = PHOTO.plate;
    const P = { x: ox + pl.x * k, y: oy + pl.y * k, r: pl.r * k };
    return {
      plateLeftAt: (y) => { const d = P.r * P.r - (y - P.y) * (y - P.y); return d > 0 ? P.x - Math.sqrt(d) : W; },
      plateBottomAt: (x) => { const d = P.r * P.r - (x - P.x) * (x - P.x); return d > 0 ? P.y + Math.sqrt(d) : 0; },
      glassTop: oy + PHOTO.glassTop * k
    };
  }

  function computeLayout() {
    const r = stage.getBoundingClientRect();
    W = r.width; H = r.height;
    const cs = getComputedStyle(probe);
    safe = { t: parseFloat(cs.paddingTop) || 0, r: parseFloat(cs.paddingRight) || 0, b: parseFloat(cs.paddingBottom) || 0, l: parseFloat(cs.paddingLeft) || 0 };
    BW = Math.round(clamp(Math.min(W * 0.29, (H - safe.t - safe.b) * 0.135), 80, 150));
    BH = BW * 1049 / 664;
    gameEl.style.setProperty('--cw', BW + 'px');
    const ph = photo();

    const handY = H - safe.b - BH * 0.5 - Math.max(12, H * 0.016);
    const ds = 0.66, ps = 0.5, os = 0.47;
    const dw = BW * ds, dh = BH * ds;

    // --- top-left column: avatar plate, his hand right under it, then the speech bubble.
    // (the top-right corner is the plate of pampepato: only the menu button floats there)
    const hudEl = $('#hud-opp');
    const hb = hudEl.getBoundingClientRect();
    const hudL = hb.width ? hb.left - r.left : safe.l + 12, hudR = hb.width ? hb.right - r.left : safe.l + 190;
    const hudB = hb.height ? hb.bottom - r.top : safe.t + 74;
    const ow = BW * os, oh = BH * os, oSpan = ow * (1 + 0.62 * 2) + 8;
    const oppY = hudB + 6 + oh / 2;
    const oppX = Math.max(safe.l + 10 + oSpan / 2, (hudL + hudR) / 2 - 6);
    const bubbleTop = Math.round(oppY + oh / 2 + 12);
    bubble.style.top = bubbleTop + 'px';
    bubble.style.maxWidth = Math.round(clamp(Math.min(ph.plateLeftAt(bubbleTop), ph.plateLeftAt(bubbleTop + 60)) - 12 - (safe.l + 14), 170, 260)) + 'px';

    // --- right column: captured piles between the plate and the wine glass
    const pileX = W - safe.r - BW * ps / 2 - 16;
    const pH = BH * ps;
    const pile0Y = Math.min(ph.glassTop - pH * 0.5 - 2, handY - BH * 0.5 - pH * 0.5 - 30);
    const pile1Y = Math.max(ph.plateBottomAt(pileX - BW * ps * 0.5) + pH * 0.5 + 8, bubbleTop + pH * 0.5);

    // --- centre: played cards between the bubble zone and the "tocca a te" pill
    const z0 = bubbleTop + 62;                     // room for a two-line bubble
    const z1 = handY - BH * 0.5 - 50;              // top of the turn pill
    const ts = clamp((z1 - z0) / (BH * 1.62), 0.7, 0.88);
    const ty = (z0 + z1) / 2;
    const deckX = safe.l + 14 + dw / 2;
    const trumpOff = dw * 0.92;                    // ~77% of the briscola shows: suit and value readable
    const trumpRight = deckX + trumpOff + dh / 2;
    const pileLeft = pileX - BW * ps * 0.62;
    const tx = clamp((trumpRight + pileLeft) / 2, W * 0.5, W * 0.62);
    L = {
      handY, z0, z1, ty, ds, ps, os, ts, dw, dh, tx,
      deck: { x: deckX, y: ty - dh * 0.06, r: -2, s: ds },
      trump: { x: deckX + trumpOff, y: ty - dh * 0.02, r: 88, s: ds },
      pile: [
        { x: pileX, y: pile0Y, r: -5, s: ps },
        { x: pileX + 2, y: pile1Y, r: 6, s: ps }
      ],
      oppY, oppX
    };
    // HUD bits positioned from the layout
    const dc = $('#deck-count');
    const dcY = Math.round(L.deck.y + dh / 2 + 12);
    dc.style.transform = `translate(${Math.round(deckX - dw / 2 - 2)}px, ${dcY}px)`;
    const sb = $('#scoreboard');
    sb.style.left = Math.round(deckX - dw / 2 - 2) + 'px';
    sb.style.top = Math.round(Math.min(dcY + 40, handY - BH * 0.5 - 24 - sb.offsetHeight)) + 'px';
    $('#turn-pill').style.top = Math.round(handY - BH / 2 - 44) + 'px';
    const bt = Math.round(handY - BH / 2 - 64);
    $('#btn-batt').style.top = bt + 'px';
    $('#my-bubble').style.top = (bt - 58) + 'px';
  }

  function handPose(i, n) {
    const off = i - (n - 1) / 2;
    const sp = BW * 0.94;
    return { x: W / 2 + off * sp, y: L.handY + off * off * 7, r: off * 5, s: 1 };
  }
  function oppPose(i, n) {
    const off = i - (n - 1) / 2;
    const sp = BW * L.os * 0.62;
    return { x: L.oppX + off * sp, y: L.oppY - off * off * 3, r: 180 - off * 7, s: L.os };
  }
  function tablePose(player, rot) {
    return player === 0
      ? { x: L.tx + BW * 0.08, y: L.ty + BH * L.ts * 0.3, r: rot, s: L.ts }
      : { x: L.tx - BW * 0.08, y: L.ty - BH * L.ts * 0.3, r: rot, s: L.ts };
  }

  /* ---------------- sprites ---------------- */
  const EASE_SETTLE = 'cubic-bezier(.3, 1.35, .5, 1)';
  const EASE_RISE = 'cubic-bezier(.25, .6, .4, 1)';
  const EASE_OUT_BACK = 'cubic-bezier(.34, 1.3, .64, 1)';

  class Sprite {
    constructor(id, faceUp) {
      this.id = id; this.faceUp = !!faceUp;
      const el = document.createElement('div');
      el.className = 'card' + (faceUp ? '' : ' down');
      const sh = document.createElement('div'); sh.className = 'card-shadow';
      const inner = document.createElement('div'); inner.className = 'card-inner';
      const front = document.createElement('img'); front.className = 'face face-front'; front.alt = '';
      const back = document.createElement('img'); back.className = 'face face-back'; back.alt = ''; back.src = cardSrc('back');
      if (faceUp) front.src = cardSrc(id);
      inner.append(front, back); el.append(sh, inner);
      board.appendChild(el);
      Object.assign(this, { el, sh, inner, front, p: { x: 0, y: 0, r: 0, s: 1 } });
    }
    tf(p) { return `translate(${(p.x - BW / 2).toFixed(2)}px, ${(p.y - BH / 2).toFixed(2)}px) rotate(${p.r.toFixed(2)}deg) scale(${p.s})`; }
    set(p) {
      this.p = { x: p.x, y: p.y, r: p.r, s: p.s };
      this.el.style.transform = this.tf(this.p);
      if (p.z != null) this.el.style.zIndex = p.z;
    }
    reveal() { if (!this.front.getAttribute('src')) this.front.src = cardSrc(this.id); }
    to(p, o = {}) {
      const dur = Math.max(1, (o.dur || 400) * SP());
      const from = this.p;
      if (p.z != null) this.el.style.zIndex = p.z;
      const anims = [];
      const lift = o.lift || 0;
      let frames;
      if (lift) {
        const mid = { x: from.x + (p.x - from.x) * 0.55, y: from.y + (p.y - from.y) * 0.55, r: from.r + (p.r - from.r) * 0.6, s: (from.s + (p.s - from.s) * 0.55) * (1 + lift) };
        frames = [
          { transform: this.tf(from), easing: EASE_RISE },
          { transform: this.tf(mid), offset: 0.5, easing: o.settle || EASE_SETTLE },
          { transform: this.tf(p) }
        ];
        anims.push(this.sh.animate([
          { transform: 'none', opacity: 1 },
          { transform: `translate(${lift * 70}px, ${lift * 110}px) scale(${1 + lift * 0.4})`, opacity: 0.5, offset: 0.5 },
          { transform: 'none', opacity: 1 }
        ], { duration: dur, easing: 'ease-in-out' }));
      } else {
        frames = [{ transform: this.tf(from) }, { transform: this.tf(p) }];
      }
      anims.push(this.el.animate(frames, { duration: dur, easing: lift ? 'linear' : (o.easing || EASE_OUT_BACK), fill: 'forwards' }));
      if (o.flip != null && o.flip !== this.faceUp) {
        const up = o.flip;
        if (up) this.reveal();
        const fd = dur * (o.flipPart || 0.75);
        anims.push(this.inner.animate([
          { transform: up ? 'rotateY(180deg)' : 'rotateY(0deg)' },
          { transform: up ? 'rotateY(0deg)' : 'rotateY(180deg)' }
        ], { duration: fd, delay: (dur - fd) * 0.35, easing: 'cubic-bezier(.45,.05,.35,1)', fill: 'forwards' }));
        if (o.flipSound !== false) setTimeout(() => SFX.play('flick'), (dur - fd) * 0.35);
      }
      return Promise.all(anims.map((a) => a.finished.catch(() => {}))).then(() => {
        if (o.flip != null) { this.faceUp = o.flip; this.el.classList.toggle('down', !o.flip); }
        this.set(p);
        anims.forEach((a) => a.cancel());
      });
    }
    glow(on) {
      if (on) {
        const g = document.createElement('div'); g.className = 'glow';
        this.inner.appendChild(g);
        g.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260 * SP(), fill: 'forwards', easing: 'ease-out' });
        this.g = g;
      } else if (this.g) { this.g.remove(); this.g = null; }
    }
    remove() { this.el.remove(); }
  }

  class Stack {
    constructor(src) {
      const el = document.createElement('div'); el.className = 'stack empty';
      const body = document.createElement('div'); body.className = 's-body';
      const top = document.createElement('img'); top.className = 's-top'; top.alt = ''; top.src = src;
      el.append(body, top); board.appendChild(el);
      Object.assign(this, { el, body, top, n: 0, p: { x: 0, y: 0, r: 0, s: 1 } });
    }
    set(p) { this.p = p; this.el.style.transform = Sprite.prototype.tf.call(this, p); if (p.z != null) this.el.style.zIndex = p.z; }
    count(n) {
      this.n = n;
      this.el.classList.toggle('empty', n <= 0);
      const layers = clamp(Math.ceil(n / 4), 1, 7);
      const sc = 1 / (this.p.s || 1);           // keep edge thickness constant on screen
      const parts = [];
      for (let k = 1; k <= layers; k++) {
        const c = k % 2 ? '#e6dfcf' : '#d3cab6';
        parts.push(`${(k * 0.55 * sc).toFixed(2)}px ${(k * 0.75 * sc).toFixed(2)}px 0 ${c}`);
      }
      parts.push(`${((layers * 0.55 + 1) * sc).toFixed(2)}px ${((layers * 0.75 + 2) * sc).toFixed(2)}px ${(3 * sc).toFixed(1)}px rgba(40,6,2,.38)`);
      parts.push(`${((layers * 0.6 + 4) * sc).toFixed(2)}px ${((layers * 0.8 + 8) * sc).toFixed(2)}px ${(14 * sc).toFixed(1)}px rgba(40,6,2,.30)`);
      this.body.style.boxShadow = parts.join(',');
    }
  }

  /* ---------------- match state ---------------- */
  let token = 0;
  let paused = false;
  let G = null;
  let nextDealer = 1;           // 1 = computer deals, so the player leads the first match
  const ABORT = { abort: true };

  function rawSleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
  async function wait(ms, my) {
    await rawSleep(ms * SP());
    while (paused) await rawSleep(120);
    if (my !== token) throw ABORT;
  }
  const check = (my) => { if (my !== token) throw ABORT; };

  function clearBoard() {
    board.innerHTML = '';
    hideBubble(true);
    $('#turn-pill').classList.remove('show');
    $('#count-layer').classList.remove('show');
    $('#hud-opp').classList.remove('thinking');
    $('#scoreboard').classList.remove('on');
  }

  function setOpponentHud(level) {
    $('#hud-opp').classList.toggle('is-online', level === 'online');
    gameEl.classList.toggle('online', level === 'online');
    if (level === 'online') {
      const opp = G && G.online ? G.online.opp : { name: '?' };
      paintPic($('#opp-pic'), opp);
      $('#opp-name').textContent = opp.name;
      const b = $('#opp-badge'); b.className = 'badge'; b.textContent = 'Online';
      $('#sb-opp-name').textContent = opp.name;
      $('#scoreboard').classList.add('on');
      updateScore(true);
      return;
    }
    const o = OPPONENTS[level];
    const av = $('#opp-avatar');
    av.className = 'avatar lv-' + level;
    av.querySelector('img').src = artSrc(o.img);
    $('#opp-name').textContent = o.name;
    const b = $('#opp-badge'); b.className = 'badge lv-' + level; b.textContent = o.label;
    $('#sb-opp-name').textContent = o.name;
    $('#scoreboard').classList.toggle('on', !!o.score);
    updateScore(true);
  }

  // live score (Facile / Normale only): bumps the number of whoever just took the trick
  function updateScore(reset, who) {
    const els = [$('#sb-me'), $('#sb-opp')];
    els.forEach((el, i) => {
      const v = reset || !G ? 0 : G.state.points[i];
      if (el.textContent === String(v)) return;
      el.textContent = v;
      if (!reset && i === who) {
        const row = el.parentNode;
        row.classList.remove('bump'); void row.offsetWidth; row.classList.add('bump');
      }
    });
  }

  function updateDeckCount() {
    const n = G.state.deck.length;
    const dc = $('#deck-count');
    dc.querySelector('b').textContent = n;
    dc.querySelector('span').textContent = n === 1 ? 'carta: la briscola' : 'nel mazzo';
    dc.classList.toggle('hidden', n === 0);
  }

  async function startMatch(level) {
    token++;
    const my = token;
    paused = false; localSpeed = 1;
    store.level = level; save();
    clearBoard();
    setOpponentHud(level);
    show('game');
    computeLayout();
    const state = E.createGame({ dealer: nextDealer });
    nextDealer = 1 - nextDealer;
    G = {
      level, state, my,
      hand: [], opp: [], table: [],
      deck: new Stack(cardSrc('back')),
      piles: [new Stack(cardSrc('back')), new Stack(cardSrc('back'))],
      trump: null, lastLine: -9, result: null,
      tr: TR.newMatch(level)
    };
    G.deck.set(Object.assign({}, L.deck, { z: 10 }));
    G.piles.forEach((p, i) => { p.set(Object.assign({}, L.pile[i], { z: 12 })); p.count(0); });
    $('#deck-count').classList.add('hidden');
    try {
      await deal(my);
      say('inizio', 2600, true);
      await loop(my);
    } catch (e) {
      if (e !== ABORT) { console.error(e); }
    }
  }

  async function deal(my) {
    const s = G.state;
    await wait(350, my);
    // deck drops on the table
    G.deck.count(40);
    G.deck.el.animate([
      { transform: Sprite.prototype.tf.call(G.deck, Object.assign({}, L.deck, { s: L.ds * 1.25, y: L.deck.y - 30 })), opacity: 0 },
      { transform: Sprite.prototype.tf.call(G.deck, L.deck), opacity: 1 }
    ], { duration: 420 * SP(), easing: EASE_OUT_BACK });
    SFX.play('shuffle');
    await wait(700, my);
    const first = 1 - s.dealer;
    let left = 40;
    const flights = [];
    const counts = [0, 0];
    for (let i = 0; i < 6; i++) {
      const who = i % 2 === 0 ? first : s.dealer;
      const id = s.hands[who][counts[who]];
      const idx = counts[who]++;
      const sp = new Sprite(id, false);
      sp.set(Object.assign({}, L.deck, { z: 50 + i }));
      left--; G.deck.count(left);
      if (who === 0) {
        G.hand.push(sp);
        flights.push(sp.to(Object.assign(handPose(idx, 3), { z: 30 + idx }), { dur: 560, lift: 0.1, flip: true, flipSound: false }));
      } else {
        G.opp.push(sp);
        flights.push(sp.to(Object.assign(oppPose(idx, 3), { z: 25 + idx }), { dur: 520, lift: 0.08 }));
      }
      SFX.play('slide');
      await wait(150, my);
    }
    await Promise.all(flights); check(my);
    // briscola: comes off the deck, flips and slides under it
    const t = new Sprite(s.trumpCard, false);
    t.set(Object.assign({}, L.deck, { z: 49 }));
    left--; G.deck.count(left);
    G.trump = t;
    await t.to(Object.assign({}, L.deck, { x: L.deck.x + L.dw * 1.1, y: L.deck.y - 6, r: 10, z: 49 }), { dur: 380, lift: 0.14, flip: true, settle: 'ease-out' });
    check(my);
    t.el.style.zIndex = 9;
    await t.to(Object.assign({}, L.trump, { z: 9 }), { dur: 420, easing: EASE_OUT_BACK });
    SFX.play('place');
    check(my);
    updateDeckCount();
    G.deck.count(s.deck.length - 1);
    for (const sp of G.hand) { sp.el.addEventListener('click', onCardClick); bindPress(sp); }
  }

  async function loop(my) {
    while (!G.state.over) {
      check(my);
      if (G.state.turn === 0) {
        const id = await playerChoice(my);
        await doPlay(0, id, my);
      } else {
        await aiTurn(my);
      }
    }
  }

  /* ---------------- player input ---------------- */
  let choose = null;
  function setPlayable(on) {
    G.hand.forEach((sp) => sp.el.classList.toggle('playable', on));
    $('#turn-pill').classList.toggle('show', on);
  }
  function onCardClick(ev) {
    if (!choose || paused) return;
    const el = ev.currentTarget;
    const sp = G.hand.find((s) => s.el === el);
    if (!sp) return;
    const fn = choose; choose = null;
    fn(sp.id);
  }
  function bindPress(sp) {
    sp.el.addEventListener('pointerdown', () => { if (choose) sp.el.classList.add('pressed'); });
    const off = () => sp.el.classList.remove('pressed');
    sp.el.addEventListener('pointerup', off); sp.el.addEventListener('pointerleave', off); sp.el.addEventListener('pointercancel', off);
  }
  function autoplayAllowed() {
    return window.__autoplay && !(typeof window.__pauseWhen === 'function' && window.__pauseWhen(G.state));
  }
  function playerChoice(my) {
    return new Promise((resolve, reject) => {
      setPlayable(true);
      choose = (id) => { setPlayable(false); resolve(id); };
      // test hook: computer plays for you
      const tick = () => {
        if (my !== token) { choose = null; reject(ABORT); return; }
        if (!choose) return;
        if (autoplayAllowed() && !paused) {
          const id = AI.chooseCard(E.observe(G.state, 0), 'normale', Math.random);
          const fn = choose; choose = null; fn(id);
        } else setTimeout(tick, 250 * Math.max(SP(), 0.2));
      };
      setTimeout(tick, 300 * SP());
    });
  }

  /* ---------------- computer turn ---------------- */
  async function aiTurn(my) {
    const hud = $('#hud-opp');
    hud.classList.add('thinking');
    const dots = !bubbleBusy();
    if (dots) showDots();
    await wait(rand(600, 900), my);
    const id = AI.chooseCard(E.observe(G.state, 1), G.level, Math.random);
    hud.classList.remove('thinking');
    if (dots) hideBubble();
    await doPlay(1, id, my);
  }

  /* ---------------- playing a card ---------------- */
  async function doPlay(player, id, my, net) {
    const list = player === 0 ? G.hand : G.opp;
    let k = list.findIndex((s) => s.id === id);
    if (k < 0 && player === 1) k = Math.max(0, list.findIndex((s) => s.id === 'x'));
    const sp = list.splice(k, 1)[0];
    if (player === 0) sp.el.classList.remove('playable', 'pressed');
    const rot = rand(-8, 8);
    sp.tableRot = rot; sp.owner = player;
    let res;
    if (net) { res = net.res; G.state = net.state; if (player === 1) { sp.id = id; } }
    else res = E.playCard(G.state, player, id);
    G.table.push(sp);
    SFX.play(player === 0 ? 'flick' : 'slide');
    const fly = sp.to(Object.assign(tablePose(player, rot), { z: 20 + G.table.length }), { dur: 520, lift: 0.14, flip: true, flipSound: false });
    // close the gap in the hand
    if (player === 0) G.hand.forEach((s, i) => s.to(Object.assign(handPose(i, G.hand.length), { z: 30 + i }), { dur: 320 }));
    else G.opp.forEach((s, i) => s.to(Object.assign(oppPose(i, G.opp.length), { z: 25 + i }), { dur: 320 }));
    await fly; check(my);
    SFX.play('place');
    if (res.trickComplete) await resolveTrick(res, my);
  }

  async function resolveTrick(res, my) {
    await wait(520, my);
    const w = res.trickWinner;
    const winSprite = G.table.find((s) => s.owner === w);
    winSprite.glow(true);
    SFX.play('glow');
    // opponent remarks on carichi
    for (const ev of res.events) {
      if (ev.type !== 'carico') continue;
      if (ev.player === 1 && ev.from.indexOf(0) >= 0) say('prendeCarico');
      else if (ev.player === 0 && ev.from.indexOf(1) >= 0) say('perdeCarico');
    }
    await wait(720, my);
    // cards slide to the winner's pile
    const pile = G.piles[w];
    const pp = L.pile[w];
    const moves = G.table.map((s, i) => {
      s.glow(false);
      return rawSleep(i * 70 * SP()).then(() => s.to(Object.assign({}, pp, { r: pp.r + rand(-6, 6), z: 14 + i }), { dur: 460, flip: false, flipPart: 0.6, flipSound: false, easing: 'cubic-bezier(.3,.9,.4,1)' }));
    });
    SFX.play('slide');
    await Promise.all(moves); check(my);
    G.table.forEach((s) => s.remove());
    G.table = [];
    pile.count(pile.n + 2);
    SFX.play('place');
    if (G.online || OPPONENTS[G.level].score) updateScore(false, w);
    if (G.tr) trophies(TR.onTrick(G.tr, res, G.state));

    // draws: winner first
    const draws = [];
    for (const ev of res.events) {
      if (ev.type === 'cardDrawn') {
        draws.push(drawCard(ev, my));
        await wait(170, my);
      } else if (ev.type === 'lastTrick') {
        // shown after the draws below
      }
    }
    await Promise.all(draws); check(my);
    if (res.events.some((e) => e.type === 'deckEmpty')) { G.deck.count(0); }
    updateDeckCount();
    if (res.events.some((e) => e.type === 'deckEmpty')) say('ultimaMano', 2400, true);
    if (res.gameOver) await endSequence(my);
  }

  function drawCard(ev, my) {
    let sp;
    if (ev.isTrumpCard) {
      sp = G.trump; G.trump = null;
    } else {
      sp = new Sprite(ev.card, false);
      sp.set(Object.assign({}, L.deck, { z: 50 }));
    }
    // face-down stack shows the cards still to draw, minus the face-up briscola
    G.deck.count(Math.max(0, ev.deckCount - (G.trump ? 1 : 0)));
    const remaining = ev.deckCount;
    const dc = $('#deck-count'); dc.querySelector('b').textContent = remaining;
    SFX.play('slide');
    if (ev.player === 0) {
      G.hand.push(sp);
      sp.el.addEventListener('click', onCardClick); bindPress(sp);
      const n = G.hand.length;
      G.hand.forEach((h, i) => { if (h !== sp) h.to(Object.assign(handPose(i, n), { z: 30 + i }), { dur: 300 }); });
      return sp.to(Object.assign(handPose(n - 1, n), { z: 30 + n - 1 }), { dur: 560, lift: 0.12, flip: true });
    }
    G.opp.push(sp);
    const n = G.opp.length;
    G.opp.forEach((h, i) => { if (h !== sp) h.to(Object.assign(oppPose(i, n), { z: 25 + i }), { dur: 300 }); });
    return sp.to(Object.assign(oppPose(n - 1, n), { z: 25 + n - 1 }), { dur: 520, lift: 0.08, flip: false });
  }

  /* ---------------- speech bubble ---------------- */
  let bubbleTimer = 0, bubbleUntil = 0;
  function bubbleBusy() { return Date.now() < bubbleUntil; }
  function showBubble(text, ms) {
    clearTimeout(bubbleTimer);
    bubble.classList.remove('dots');
    $('#bubble-text').textContent = text;
    bubble.classList.add('show');
    bubbleUntil = Date.now() + ms;
    bubbleTimer = setTimeout(() => hideBubble(), ms);
  }
  function showDots() {
    clearTimeout(bubbleTimer);
    bubble.classList.add('dots', 'show');
    $('#bubble-text').innerHTML = '<i></i><i></i><i></i>';
  }
  function hideBubble(now) {
    clearTimeout(bubbleTimer);
    bubbleUntil = 0;
    bubble.classList.remove('show');
    if (now) bubble.classList.remove('dots');
  }
  function say(key, ms, force) {
    if (!G) return;
    const lines = (LINES[G.level] || {})[key];
    if (!lines || !lines.length) return;
    const trick = G.state.trickNumber;
    if (!force && trick - G.lastLine < 2) return;   // don't chatter every trick
    G.lastLine = trick;
    showBubble(pick(lines), ms || 2600);
  }

  /* ---------------- end of match: count the points ---------------- */
  async function endSequence(my) {
    $('#turn-pill').classList.remove('show');
    await wait(600, my);
    const layer = $('#count-layer');
    const plates = [$('#count-me'), $('#count-opp')];
    plates[1].querySelector('.cp-name').textContent = G.online ? G.online.opp.name : OPPONENTS[G.level].name;
    plates.forEach((p) => { p.querySelector('.cp-num').textContent = '0'; });
    const cs = 0.44;
    const cw = BW * cs, ch = BH * cs;
    // two symmetric groups: name plate, then the cards counted underneath it
    const plateTop = [Math.round(H * 0.5 - 8), Math.round(safe.t + 100)];
    const rowsY = [plateTop[0] + 78 + ch / 2, plateTop[1] + 78 + ch / 2];
    plates.forEach((p, i) => { p.style.top = plateTop[i] + 'px'; });
    layer.querySelector('.count-hint').style.top = Math.round(H - safe.b - 44) + 'px';
    layer.classList.add('show');
    hideBubble(true);
    const skip = () => { localSpeed = 0.15; };
    layer.addEventListener('pointerdown', skip, { once: true });
    await wait(500, my);

    const totals = [0, 0];
    for (const side of [1, 0]) {
      const cards = G.state.captured[side].filter((id) => E.card(id).points > 0);
      const n = cards.length;
      const perRow = n > 10 ? Math.ceil(n / 2) : n;
      const usable = W - safe.l - safe.r - 40;
      const step = perRow > 1 ? Math.min(cw * 0.9, (usable - cw) / (perRow - 1)) : 0;
      const pile = G.piles[side];
      const num = plates[side].querySelector('.cp-num');
      const flights = [];
      for (let k = 0; k < n; k++) {
        const row = Math.floor(k / perRow), col = k % perRow;
        const inRow = row === 0 ? Math.min(perRow, n) : n - perRow;
        const x = W / 2 + (col - (inRow - 1) / 2) * step;
        const y = rowsY[side] + row * ch * 1.04;
        const sp = new Sprite(cards[k], false);
        sp.set(Object.assign({}, L.pile[side], { z: 100 + k }));
        pile.count(Math.max(0, pile.n - 1));
        const pts = E.card(cards[k]).points;
        flights.push(sp.to({ x, y, r: rand(-4, 4), s: cs, z: 100 + k }, { dur: 380, lift: 0.1, flip: true, flipSound: false }).then(() => {
          totals[side] += pts;
          num.textContent = totals[side];
          num.classList.remove('pop'); void num.offsetWidth; num.classList.add('pop');
          SFX.play('count');
        }));
        SFX.play('flick');
        await wait(190, my);
      }
      await Promise.all(flights); check(my);
      pile.count(0);
      num.textContent = G.state.points[side];
      await wait(500, my);
    }
    await wait(1100, my);
    layer.removeEventListener('pointerdown', skip);
    localSpeed = 1;
    finishMatch();
  }

  /* ---------------- result ---------------- */
  function finishMatch() {
    if (G.online) { finishOnline(); return; }
    const sc = E.score(G.state);
    const me = sc.points[0], opp = sc.points[1];
    const outcome = sc.draw ? 'draw' : (sc.winner === 0 ? 'win' : 'lose');
    G.result = { outcome, me, opp };
    const st = store.stats[G.level];
    if (outcome === 'win') { st.w++; store.streak++; store.best = Math.max(store.best, store.streak); }
    else if (outcome === 'lose') { st.l++; store.streak = 0; }
    else { st.d++; }
    const endIds = TR.onEnd(G.tr, { outcome, me, opp, captured: G.state.captured[0] }, store);
    save();
    renderResult();
    show('result');
    SFX.play(outcome === 'win' ? 'win' : outcome === 'lose' ? 'lose' : 'draw');
    if (outcome === 'win') confetti();
    setTimeout(() => $('#res-bubble').classList.add('show'), 450);
    setTimeout(() => trophies(endIds), 1300);
  }

  /* ---------------- trofei ---------------- */
  const trQueue = [];
  let trBusy = false;
  function trophies(ids, online) {
    const fresh = online ? TR.unlockOn(store, ids || []) : TR.unlock(store, ids || []);
    if (!fresh.length) return;
    save();
    fresh.forEach((id) => trQueue.push(id));
    if (!trBusy) nextTrophy();
  }
  function nextTrophy() {
    const id = trQueue.shift();
    if (!id) { trBusy = false; return; }
    trBusy = true;
    const t = TR.BY_ID[id] || TR.BY_ID_ON[id], tier = TR.TIERS[t.tier];
    const el = $('#trophy-pop');
    el.style.setProperty('--tc', tier.color);
    el.className = 'trophy-pop tier-' + t.tier;
    el.querySelector('img').src = t.img;
    el.querySelector('em').textContent = tier.label + ' · trofeo sbloccato';
    el.querySelector('p').textContent = t.desc;
    void el.offsetWidth;
    el.classList.add('show');
    SFX.play(tier.sound);
    setTimeout(() => { el.classList.remove('show'); setTimeout(nextTrophy, 420); }, t.tier === 'leggendario' ? 3600 : 2800);
  }
  function renderTrophies() {
    const n = TR.count(store), tot = TR.LIST.length;
    $('#tr-count').textContent = n + ' / ' + tot;
    $('#tr-bar').style.width = Math.round(n / tot * 100) + '%';
    const list = $('#tr-list');
    list.innerHTML = '';
    TR.TIER_ORDER.forEach((tid) => {
      const tier = TR.TIERS[tid];
      const h = document.createElement('div');
      h.className = 'tr-tier'; h.style.setProperty('--tc', tier.color); h.textContent = tier.label;
      list.appendChild(h);
      TR.LIST.filter((t) => t.tier === tid).forEach((t) => {
        const got = !!store.trofei[t.id];
        const row = document.createElement('div');
        row.className = 'tr-row' + (got ? '' : ' locked');
        row.style.setProperty('--tc', tier.color);
        row.innerHTML = '<img alt="" src="' + t.img + '"><p></p>' + (got ? '' : '<span class="tr-lock" aria-label="Da sbloccare"></span>');
        row.querySelector('p').textContent = t.desc;
        list.appendChild(row);
      });
    });
    const nOn = TR.countOn(store);
    const sep = document.createElement('div');
    sep.className = 'tr-sep';
    sep.innerHTML = '<span>Trofei online</span><b>' + nOn + ' / ' + TR.LIST_ON.length + '</b>';
    list.appendChild(sep);
    TR.TIER_ORDER.forEach((tid) => {
      const tier = TR.TIERS[tid];
      const h = document.createElement('div');
      h.className = 'tr-tier'; h.style.setProperty('--tc', tier.color); h.textContent = tier.label;
      list.appendChild(h);
      TR.LIST_ON.filter((t) => t.tier === tid).forEach((t) => {
        const got = !!store.trofeiOn[t.id];
        const row = document.createElement('div');
        row.className = 'tr-row' + (got ? '' : ' locked');
        row.style.setProperty('--tc', tier.color);
        row.innerHTML = '<img alt="" src="' + t.img + '"><p></p>' + (got ? '' : '<span class="tr-lock" aria-label="Da sbloccare"></span>');
        row.querySelector('p').textContent = t.desc;
        list.appendChild(row);
      });
    });
    const badge = $('#btn-trofei .tr-n');
    if (badge) badge.textContent = n;
  }

  function renderResult() {
    const isOn = !!G.online;
    $('#res-avatar').hidden = isOn; $('#res-pic').hidden = !isOn;
    $('#btn-share').hidden = isOn;
    $('#btn-share').parentNode.classList.toggle('single', isOn);
    $('#btn-rematch').disabled = false;
    $('#btn-change').textContent = isOn ? 'Esci' : 'Cambia avversario';
    $('#btn-rematch').classList.remove('waiting', 'wants');
    $('#btn-rematch').querySelector('span').textContent = 'RIVINCITA';
    if (isOn) { renderOnlineResult(); return; }
    const r = G.result, o = OPPONENTS[G.level];
    const t = $('#res-title');
    t.textContent = r.outcome === 'win' ? 'HAI VINTO' : r.outcome === 'lose' ? 'HAI PERSO' : 'PATTA';
    t.className = 'result-title' + (r.outcome === 'win' ? ' win' : '');
    $('#res-me').textContent = r.me;
    $('#res-opp').textContent = r.opp;
    $('#res-opp-name').textContent = o.name;
    const av = $('#res-avatar'); av.className = 'avatar avatar-xl lv-' + G.level; av.querySelector('img').src = artSrc(o.img);
    const key = r.outcome === 'win' ? 'perde' : r.outcome === 'lose' ? 'vince' : 'patta';
    const rb = $('#res-bubble'); rb.classList.remove('show'); rb.querySelector('span').textContent = pick(LINES[G.level][key]);
    const sub = r.outcome === 'win'
      ? (store.streak > 1 ? 'Serie di ' + store.streak + ' vittorie di fila!' : o.name + ' a livello ' + o.label + ': battuto.')
      : r.outcome === 'lose' ? 'Ti sono mancati ' + (61 - r.me) + (61 - r.me === 1 ? ' punto' : ' punti') + '.'
      : '60 a 60: tutto da rifare.';
    $('#res-sub').textContent = sub;
  }

  function confetti() {
    const cv = $('#confetti');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    cv.width = W * dpr; cv.height = H * dpr;
    const ctx = cv.getContext('2d'); ctx.scale(dpr, dpr);
    const cols = ['#2E7759', '#C53417', '#FFD129', '#FDFAF3'];
    const ps = Array.from({ length: 90 }, () => ({
      x: rand(0, W), y: rand(-H * 0.5, -10), vx: rand(-30, 30), vy: rand(120, 260),
      r: rand(0, 6.28), vr: rand(-6, 6), w: rand(6, 11), h: rand(10, 16), c: pick(cols)
    }));
    let last = performance.now(), t0 = last;
    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      ctx.clearRect(0, 0, W, H);
      for (const p of ps) {
        p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.scale(1, Math.cos(p.r * 1.7));
        ctx.fillStyle = p.c; ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      if (now - t0 < 4200 && current === 'result') requestAnimationFrame(step);
      else ctx.clearRect(0, 0, W, H);
    };
    requestAnimationFrame(step);
  }

  async function shareResult() {
    if (!G || !G.result) return;
    const o = OPPONENTS[G.level], r = G.result;
    const btn = $('#btn-share'); btn.disabled = true;
    try {
      const blob = await SHARE.render({
        outcome: r.outcome, name: o.name, levelLabel: o.label, level: G.level, me: r.me, opp: r.opp,
        portrait: 'assets/art/' + o.img + '.jpg', table: tableSrc(), logo: 'assets/art/logo_white.png',
        title: titleSrc(), cards: ACES.map(cardSrc)
      });
      window.__lastShareBlob = blob;
      const text = r.outcome === 'win' ? 'Ho battuto ' + o.name + ' a Briscola Ternana (' + r.me + ' a ' + r.opp + ')'
        : r.outcome === 'lose' ? o.name + ' mi ha battuto a Briscola Ternana (' + r.me + ' a ' + r.opp + ')'
        : 'Patta con ' + o.name + ' a Briscola Ternana (60 a 60)';
      const how = await SHARE.share(blob, text);
      if (how === 'downloaded') toast('Immagine salvata');
    } catch (e) {
      console.error(e); toast('Condivisione non riuscita');
    } finally { btn.disabled = false; }
  }

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
  }

  /* ---------------- home ---------------- */
  function renderHome() {
    const wrap = $('#opponents');
    wrap.innerHTML = '';
    LEVELS.forEach((lv) => {
      const o = OPPONENTS[lv], st = store.stats[lv];
      const b = document.createElement('button');
      b.className = 'opp-card'; b.setAttribute('role', 'radio'); b.dataset.level = lv;
      b.setAttribute('aria-checked', String(store.level === lv));
      b.setAttribute('aria-label', o.name + ', ' + o.label);
      b.innerHTML = `<div class="avatar lv-${lv}"><img alt="" src="${artSrc(o.img)}"></div>
        <span class="oc-name"></span><span class="badge lv-${lv}">${o.label}</span>
        <span class="oc-rec">${st.w}V · ${st.l}P</span>`;
      b.querySelector('.oc-name').textContent = o.name;
      b.addEventListener('click', () => {
        store.level = lv; save(); SFX.play('tap');
        wrap.querySelectorAll('.opp-card').forEach((c) => c.setAttribute('aria-checked', String(c.dataset.level === lv)));
      });
      wrap.appendChild(b);
    });
    const tot = LEVELS.reduce((a, lv) => ({ w: a.w + store.stats[lv].w, l: a.l + store.stats[lv].l }), { w: 0, l: 0 });
    $('#stats-strip').innerHTML =
      `<div class="st"><b>${tot.w}</b>vinte</div><div class="st"><b>${tot.l}</b>perse</div><div class="st st-gold"><b>${store.best}</b>record</div>`;
    renderSoundBtn();
    renderTrophies();
  }

  // the four aces fanned behind the title
  const FAN = [
    { a: -30, x: -72, y: 4 }, { a: -10, x: -25, y: -12 }, { a: 10, x: 25, y: -12 }, { a: 30, x: 72, y: 4 }
  ];
  function animateHomeFan() {
    document.querySelectorAll('.fan-card').forEach((im, i) => {
      if (!im.getAttribute('src')) im.src = cardSrc(im.dataset.card);
      const f = FAN[i];
      const end = `translate(calc(-50% + ${f.x}px), calc(-72% + ${f.y}px)) rotate(${f.a}deg)`;
      im.style.transform = end; im.style.opacity = 1;
      im.animate([
        { transform: 'translate(-50%, -40%) rotate(0deg)', opacity: 0 },
        { transform: end, opacity: 1 }
      ], { duration: 700, delay: 120 + i * 70, easing: EASE_OUT_BACK, fill: 'backwards' });
    });
  }

  function renderSoundBtn() {
    const b = $('#btn-sound-home');
    b.innerHTML = store.sound
      ? '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
      : '<svg viewBox="0 0 24 24" width="24" height="24"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    b.setAttribute('aria-label', store.sound ? 'Suoni attivi' : 'Suoni disattivati');
    $('#m-sound').setAttribute('aria-pressed', String(store.sound));
    $('#m-music').setAttribute('aria-pressed', String(store.music));
  }
  function setSound(on) { store.sound = on; save(); SFX.setSound(on); renderSoundBtn(); }
  function setMusic(on) { store.music = on; save(); SFX.setMusic(on); renderSoundBtn(); }

  /* ---------------- modals ---------------- */
  function openModal(id) { $('#' + id).classList.add('open'); }
  function closeModal(id) { $('#' + id).classList.remove('open'); }

  function quitToHome() {
    netClose(true);
    token++; G = null; paused = false; choose = null; localSpeed = 1;
    closeModal('menu');
    clearBoard();
    renderHome();
    show('home');
  }

  /* ---------------- galleria delle 40 carte ---------------- */
  const GAL_SEMI = [['denari', 'Denari'], ['coppe', 'Coppe'], ['spade', 'Spade'], ['bastoni', 'Bastoni']];
  const GAL_RANGO = [['1', 'Asso', 11], ['3', 'Tre', 10], ['re', 'Re', 4], ['cavallo', 'Cavallo', 3], ['fante', 'Fante', 2], ['7', 'Sette', 0], ['6', 'Sei', 0], ['5', 'Cinque', 0], ['4', 'Quattro', 0], ['2', 'Due', 0]];
  let galBuilt = false;
  function buildGallery() {
    const box = $('#carte-list');
    box.innerHTML = '';
    GAL_SEMI.forEach(([seme, nome]) => {
      const sec = document.createElement('section');
      sec.innerHTML = '<div class="cg-head"><h4>' + nome + '</h4><span>10 carte · 30 punti</span></div><div class="cg-grid"></div>';
      const grid = sec.querySelector('.cg-grid');
      GAL_RANGO.forEach(([r, rn, pt]) => {
        const id = seme + '_' + r, label = rn + ' di ' + nome + (pt ? ' · ' + pt + ' punti' : ' · 0 punti');
        const b = document.createElement('button');
        b.className = 'cg-card'; b.type = 'button'; b.setAttribute('aria-label', label);
        b.innerHTML = '<img loading="lazy" alt="' + label + '" src="' + cardSrc(id) + '">' + (pt ? '<span class="pt">' + pt + '</span>' : '');
        b.addEventListener('click', () => {
          const z = $('#carte-zoom');
          z.querySelector('img').src = cardSrc(id); z.querySelector('img').alt = label;
          z.querySelector('.cz-pt').textContent = rn + ' di ' + nome + ' · ' + pt + (pt === 1 ? ' punto' : ' punti');
          z.classList.add('open');
        });
        grid.appendChild(b);
      });
      box.appendChild(sec);
    });
    galBuilt = true;
  }

  /* ---------------- wiring ---------------- */
  function wire() {
    $('#rules-carte').addEventListener('click', () => { SFX.play('tap'); if (!galBuilt) buildGallery(); $('#carte-list').scrollTop = 0; $('#carte-zoom').classList.remove('open'); openModal('carte'); });
    $('#carte-close').addEventListener('click', () => closeModal('carte'));
    $('#carte').addEventListener('click', (e) => { if (e.target.id === 'carte') closeModal('carte'); });
    $('#carte-zoom').addEventListener('click', () => $('#carte-zoom').classList.remove('open'));
    $('#btn-play').addEventListener('click', () => { SFX.play('tap'); startMatch(store.level); });
    $('#btn-rules').addEventListener('click', () => { SFX.play('tap'); openModal('rules'); });
    $('#rules-close').addEventListener('click', () => closeModal('rules'));
    $('#btn-trofei').addEventListener('click', () => { SFX.play('tap'); renderTrophies(); openModal('trofei'); $('#tr-list').scrollTop = 0; });
    $('#trofei-close').addEventListener('click', () => closeModal('trofei'));
    $('#trofei').addEventListener('click', (e) => { if (e.target.id === 'trofei') closeModal('trofei'); });
    $('#rules').addEventListener('click', (e) => { if (e.target.id === 'rules') closeModal('rules'); });
    $('#btn-sound-home').addEventListener('click', () => { setSound(!store.sound); SFX.play('tap'); });
    $('#btn-menu').addEventListener('click', () => {
      const on = !!(G && G.online);
      if (!on) paused = true;
      $('#m-quit').textContent = on ? 'Abbandona (perdi a tavolino)' : 'Abbandona la partita';
      SFX.play('tap'); openModal('menu');
    });
    $('#m-resume').addEventListener('click', () => { closeModal('menu'); paused = false; });
    $('#menu').addEventListener('click', (e) => { if (e.target.id === 'menu') { closeModal('menu'); paused = false; } });
    $('#m-sound').addEventListener('click', () => setSound(!store.sound));
    $('#m-music').addEventListener('click', () => setMusic(!store.music));
    $('#m-rules').addEventListener('click', () => openModal('rules'));
    $('#m-quit').addEventListener('click', quitToHome);
    $('#btn-rematch').addEventListener('click', () => { SFX.play('tap'); if (G && G.online) askRematch(); else startMatch(G ? G.level : store.level); });
    $('#btn-change').addEventListener('click', () => { SFX.play('tap'); quitToHome(); });
    wireOnline();
    window.BriscolaInstalla.start({ store, save, openModal, closeModal, tap: () => SFX.play('tap') });
    $('#btn-share').addEventListener('click', shareResult);

    // audio unlock on first gesture (and again if the context gets suspended)
    const unlock = () => SFX.unlock();
    document.addEventListener('pointerdown', unlock, true);
    document.addEventListener('keydown', unlock, true);

    // no long-press menus, no pinch / double-tap zoom
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
    document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) e.preventDefault(); }, { passive: false });

    let rt = 0;
    window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(relayout, 80); });
  }

  // Snap everything to the new layout (rotation, resize)
  function relayout() {
    computeLayout();
    if (!G) return;
    G.hand.forEach((s, i) => s.set(Object.assign(handPose(i, G.hand.length), { z: 30 + i })));
    G.opp.forEach((s, i) => s.set(Object.assign(oppPose(i, G.opp.length), { z: 25 + i })));
    G.table.forEach((s, i) => s.set(Object.assign(tablePose(s.owner, s.tableRot), { z: 21 + i })));
    G.deck.set(Object.assign({}, L.deck, { z: 10 })); G.deck.count(G.deck.n);
    if (G.trump) G.trump.set(Object.assign({}, L.trump, { z: 9 }));
    G.piles.forEach((p, i) => { p.set(Object.assign({}, L.pile[i], { z: 12 })); p.count(p.n); });
  }

  /* =====================================================================
   * ONLINE: tavolo privato, coda pubblica, partita contro un'altra persona.
   * Il server tiene il mazzo e le regole; qui si anima quello che manda.
   * ===================================================================== */
  const NET = window.BriscolaNet;
  // Battute online (scelte da Federico): l'ordine conta, il server manda il numero
  const TAUNTS = ['Ciao lè', 'Daje!', 'Pozzi fa bau', "C'hai più culo che anima", 'Quisti fanno mucchiu', 'Pozzi arde', 'Te lu si fatto frega come un bambacione', "Do' vai, pe' tetti?"];
  const TAUNT_MS = 5000;
  // Icone del profilo (gli id sono gli stessi del server). Se manca l'icona si usa l'iniziale del nome.
  const ICONS = ['thyrus', 'pressa', 'pampepato', 'cascata', 'lancia', 'fontana', 'ciriole', 'acciaieria', 'valentino', 'api'].map((id) => ({ id, src: 'assets/icone/' + id + '.webp' }));
  const PIC_COLORS = ['#2E7759', '#C53417', '#3b6fb6', '#8a5a2b', '#7a3fa0', '#c48a12', '#1f7f86', '#b8456b', '#4b5a2a', '#5a5f6b'];
  const QUEUE_MS = 60000;

  let conn = null;          // collegamento attivo (tavolo o coda)
  let onMode = null;        // 'room' | 'queue'
  let room = null;          // { code, opp }
  let msgQ = [], msgWake = null;
  let searchTimer = 0, awayTimer = 0, tauntTimer = 0, myBubbleTimer = 0;
  let joinQuiet = false;

  const hashStr = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; };
  function meInfo() {
    if (!store.pid) { store.pid = NET.newPid(); save(); }
    return { pid: store.pid, name: store.online.name || 'Ternano', icon: store.online.icon || '' };
  }
  function paintPic(el, who) {
    el.classList.add('pic'); el.classList.remove('empty');
    const ic = ICONS.find((i) => i.id === who.icon);
    if (ic) { el.innerHTML = '<img alt="" src="' + ic.src + '">'; return; }
    const name = String(who.name || '?').trim();
    el.textContent = (name.charAt(0) || '?').toUpperCase();
    el.style.setProperty('--pc', PIC_COLORS[hashStr(name.toLowerCase()) % PIC_COLORS.length]);
  }
  const oppInfo = () => (room && room.opp) || (G && G.online && G.online.opp) || { name: 'Avversario', icon: '' };

  /* ---------- profilo ---------- */
  let profileThen = null;
  function openProfile(then) {
    profileThen = then || null;
    $('#pf-name').value = store.online.name || '';
    const grid = $('#pf-icons');
    grid.innerHTML = '';
    grid.hidden = !ICONS.length; grid.previousElementSibling.hidden = !ICONS.length;
    ICONS.forEach((ic) => {
      const b = document.createElement('button');
      b.className = 'pic'; b.setAttribute('role', 'radio'); b.dataset.icon = ic.id;
      b.setAttribute('aria-checked', String(store.online.icon === ic.id));
      b.innerHTML = '<img alt="" src="' + ic.src + '">';
      b.addEventListener('click', () => { grid.querySelectorAll('.pic').forEach((x) => x.setAttribute('aria-checked', String(x === b))); });
      grid.appendChild(b);
    });
    openModal('profile');
    setTimeout(() => $('#pf-name').focus(), 250);
  }
  function saveProfile() {
    const name = $('#pf-name').value.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14);
    if (!name) { toast('Scrivi un nome'); $('#pf-name').focus(); return; }
    const sel = $('#pf-icons [aria-checked="true"]');
    store.online.name = name;
    if (sel) store.online.icon = sel.dataset.icon;
    else if (!store.online.icon && ICONS.length) store.online.icon = ICONS[hashStr(name) % ICONS.length].id;
    save();
    $('#pf-name').blur();
    closeModal('profile');
    renderOnline();
    const t = profileThen; profileThen = null;
    if (t) t();
  }

  /* ---------- schermate ---------- */
  function renderOnline() {
    const me = meInfo();
    paintPic($('#on-pic'), me);
    $('#on-name').textContent = me.name;
    const st = store.online, n = st.w + st.l + st.d;
    $('#on-stats').textContent = n ? 'Online: ' + st.w + ' vinte · ' + st.l + ' perse' + (st.best > 1 ? ' · record ' + st.best + ' di fila' : '') : 'Le partite online contano anche per i trofei online.';
  }
  function goOnline(then) {
    const go = () => { renderOnline(); show('online'); if (then) then(); };
    if (!store.online.name) openProfile(go); else go();
  }
  function backFromOnline() {
    netClose(true);
    if (current === 'online') { renderHome(); show('home'); return; }
    renderOnline(); show('online');
  }

  function netClose(leave) {
    clearInterval(searchTimer); searchTimer = 0;
    if (conn) {
      if (leave && onMode === 'room') conn.send({ t: 'leave' });
      const c = conn; conn = null;
      setTimeout(() => c.close(), leave ? 120 : 0);
    }
    onMode = null; room = null; msgQ = [];
    hideAway(); closeBatt();
    $('#conn-lost').classList.remove('show');
    const w = msgWake; msgWake = null; if (w) w();
  }

  async function createPrivate() {
    const btns = [$('#on-create'), $('#nf-create')];
    btns.forEach((b) => { b.disabled = true; });
    try {
      const code = await NET.createRoom();
      enterRoom(code, false);
    } catch (e) {
      console.error(e); toast('Server non raggiungibile, riprova tra poco');
    } finally { btns.forEach((b) => { b.disabled = false; }); }
  }

  // quiet: resta sulla schermata attuale finche' il server non conferma il tavolo
  function enterRoom(code, quiet) {
    netClose(false);
    code = code.toUpperCase();
    onMode = 'room';
    room = { code, opp: null };
    joinQuiet = !!quiet;
    renderRoom();
    if (!quiet) show('room');
    conn = NET.room(code, meInfo(), onMsg);
  }
  function renderRoom() {
    if (!room) return;
    $('#room-code').querySelectorAll('b').forEach((b, i) => { b.textContent = room.code[i] || ''; });
    const me = meInfo();
    paintPic($('#room-me-pic'), me); $('#room-me-name').textContent = me.name;
    const o = room.opp, op = $('#room-opp-pic');
    if (o) {
      paintPic(op, o); $('#room-opp-name').textContent = o.name; $('#room-opp-name').style.opacity = 1;
      $('#room-opp-st').className = 'st ok'; $('#room-opp-st').textContent = 'Entrato';
    } else {
      op.className = 'pic empty'; op.textContent = '?'; op.style.removeProperty('--pc');
      $('#room-opp-name').textContent = 'Avversario'; $('#room-opp-name').style.opacity = .55;
      $('#room-opp-st').className = 'st wait'; $('#room-opp-st').innerHTML = 'Aspetto<span class="dots"><i></i><i></i><i></i></span>';
    }
  }
  function roomLink() { return location.origin + location.pathname + '?t=' + room.code; }
  function shareWhatsApp() {
    if (!room) return;
    const text = 'Giochiamo a Briscola Ternana? Entra al mio tavolo: ' + roomLink() + ' (codice ' + room.code + ')';
    window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
  }
  async function copyLink() {
    if (!room) return;
    try { await navigator.clipboard.writeText(roomLink()); toast('Link copiato'); }
    catch (e) { toast(roomLink()); }
  }

  /* ---------- entra con codice ---------- */
  function openJoin() {
    $('#join-input').value = '';
    renderJoin();
    show('join');
    setTimeout(() => $('#join-input').focus(), 350);
  }
  function renderJoin() {
    const inp = $('#join-input');
    const v = inp.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4);
    if (inp.value !== v) inp.value = v;
    $('#join-code').querySelectorAll('b').forEach((b, i) => { b.textContent = v[i] || ''; b.classList.toggle('cur', i === v.length); });
    $('#join-go').disabled = v.length !== 4;
  }
  function doJoin() {
    const v = $('#join-input').value;
    if (v.length !== 4) return;
    $('#join-input').blur();
    $('#join-go').disabled = true;
    enterRoom(v, true);
  }

  /* ---------- coda pubblica ---------- */
  function startSearch() {
    netClose(false);
    onMode = 'queue';
    show('search');
    const t0 = Date.now(), arc = $('#search-arc'), left = $('#search-left');
    const tick = () => {
      const ms = Math.max(0, QUEUE_MS - (Date.now() - t0));
      const s = Math.ceil(ms / 1000);
      left.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      arc.style.strokeDashoffset = (747.7 * (1 - ms / QUEUE_MS)).toFixed(1);
      if (ms <= 0) notFound();
    };
    tick();
    searchTimer = setInterval(tick, 250);
    conn = NET.queue(meInfo(), onMsg);
  }
  function notFound() {
    netClose(false);
    show('notfound');
    SFX.play('lose');
  }

  /* ---------- messaggi dal server ---------- */
  function onMsg(m) {
    switch (m.t) {
      case 'net':
        if (m.status === 'open') $('#conn-lost').classList.remove('show');
        else if (m.status === 'lost' && G && G.online && current === 'game') $('#conn-lost').classList.add('show');
        else if (m.status === 'closed' && onMode === 'room' && conn && !G) { /* chiuso dal server */ }
        return;
      case 'error':
        if (m.code === 'badmove') return;
        if (onMode === 'room') {
          toast(m.code === 'full' ? 'Il tavolo è già pieno' : 'Tavolo non trovato: controlla il codice');
          netClose(false);
          if (current === 'join') { $('#join-go').disabled = false; setTimeout(() => $('#join-input').focus(), 100); }
          else if (current !== 'online') { renderOnline(); show('online'); }
        }
        return;
      case 'queued': return;
      case 'matched': { clearInterval(searchTimer); searchTimer = 0; const c = conn; conn = null; if (c) c.close(); enterRoom(m.code, true); return; }
      case 'timeout': if (onMode === 'queue') notFound(); return;
      case 'room':
        if (!room) return;
        room.opp = m.opp;
        if (G && G.online && m.opp) {
          G.online.opp = m.opp;
          if (current === 'game') { paintPic($('#opp-pic'), m.opp); $('#opp-name').textContent = m.opp.name; $('#sb-opp-name').textContent = m.opp.name; }
        }
        renderRoom();
        if (joinQuiet && m.phase === 'waiting') { joinQuiet = false; show('room'); }
        return;
      case 'start': joinQuiet = false; startOnline(m.state); return;
      case 'played': msgQ.push(m); wakeLoop(); return;
      case 'sync': handleSync(m); return;
      case 'taunt': if (G && G.online && TAUNTS[m.n]) { showBubble(TAUNTS[m.n], 2800); SFX.play('tap'); } return;
      case 'away': showAway(m.ms); return;
      case 'back': hideAway(); toast(oppInfo().name + ' è rientrato'); return;
      case 'end': if (G && G.online) { hideAway(); token++; wakeLoop(); finishOnline(m.result); } return;
      case 'rematch':
        if (current === 'result') {
          $('#res-sub').textContent = oppInfo().name + ' vuole la rivincita!';
          if (!$('#btn-rematch').classList.contains('waiting')) $('#btn-rematch').classList.add('wants');
        }
        return;
      case 'left':
        if (room && room.opp) room.opp.left = true;
        if (current === 'result') {
          $('#res-sub').textContent = oppInfo().name + ' se n\'è andato.';
          const b = $('#btn-rematch'); b.disabled = true; b.classList.remove('wants', 'waiting');
        }
        return;
    }
  }
  function wakeLoop() { const w = msgWake; msgWake = null; if (w) w(); }
  function nextPlayed(my) {
    return new Promise((resolve, reject) => {
      const tick = () => {
        if (my !== token) { reject(ABORT); return; }
        const i = msgQ.findIndex((x) => x.t === 'played');
        if (i >= 0) { resolve(msgQ.splice(i, 1)[0]); return; }
        msgWake = tick;
      };
      tick();
    });
  }

  /* ---------- partita ---------- */
  function newOnlineG(state, my) {
    clearBoard();
    const prev = G && G.online ? G.online : { opp: oppInfo() };
    G = {
      level: 'online', online: prev, state, my,
      hand: [], opp: [], table: [],
      deck: new Stack(cardSrc('back')),
      piles: [new Stack(cardSrc('back')), new Stack(cardSrc('back'))],
      trump: null, lastLine: -9, result: null, tr: null
    };
    G.online.opp = oppInfo();
    G.online.waitMine = false;
    setOpponentHud('online');
    show('game');
    computeLayout();
    G.deck.set(Object.assign({}, L.deck, { z: 10 }));
    G.piles.forEach((p, i) => { p.set(Object.assign({}, L.pile[i], { z: 12 })); p.count(0); });
  }
  async function startOnline(state) {
    token++;
    const my = token;
    paused = false; localSpeed = 1;
    hideAway(); closeBatt();
    closeModal('menu');
    msgQ = msgQ.filter((x) => x.t !== 'played');
    newOnlineG(state, my);
    $('#btn-batt').classList.remove('cool');
    $('#deck-count').classList.add('hidden');
    try {
      await deal(my);
      await onlineLoop(my);
    } catch (e) { if (e !== ABORT) console.error(e); }
  }
  async function onlineLoop(my) {
    while (!G.state.over) {
      check(my);
      if (G.state.turn === 0) {
        const id = await playerChoice(my);
        G.online.waitMine = true;
        if (!conn || !conn.send({ t: 'play', card: id })) $('#conn-lost').classList.add('show');
      } else {
        $('#hud-opp').classList.add('thinking');
      }
      const m = await nextPlayed(my);
      $('#hud-opp').classList.remove('thinking');
      G.online.waitMine = false;
      await doPlay(m.player, m.card, my, m);
    }
  }
  const sig = (s) => [s.trickNumber, s.turn, s.table.map((t) => t.card).join(), s.hands[0].join(), s.hands[1].length, s.deck.length, s.points.join()].join('|');
  function handleSync(m) {
    $('#conn-lost').classList.remove('show');
    if (m.phase === 'waiting' || !G || !G.online) return;
    if (m.oppAwayMs != null) showAway(m.oppAwayMs); else hideAway();
    if (m.phase === 'over' && m.result) {
      if (G.result) return;
      if (G.state && G.state.over) return;            // sta contando i punti: arriva da solo al risultato
      token++; wakeLoop(); finishOnline(m.result);
      return;
    }
    if (m.phase === 'playing' && m.state) {
      if (sig(G.state) === sig(m.state) && !G.online.waitMine) return;
      restoreOnline(m.state);
    }
  }
  // ricostruisce il tavolo all'istante (dopo un rientro)
  function restoreOnline(state) {
    token++;
    const my = token;
    wakeLoop();
    msgQ = msgQ.filter((x) => x.t !== 'played');
    newOnlineG(state, my);
    const n = state.deck.length;
    if (n > 0) { G.trump = new Sprite(state.trumpCard, true); G.trump.set(Object.assign({}, L.trump, { z: 9 })); }
    G.deck.count(Math.max(0, n - 1));
    updateDeckCount();
    G.piles.forEach((p, i) => p.count(state.captured[i].length));
    state.hands[0].forEach((id, i, a) => {
      const sp = new Sprite(id, true); sp.set(Object.assign(handPose(i, a.length), { z: 30 + i }));
      sp.el.addEventListener('click', onCardClick); bindPress(sp); G.hand.push(sp);
    });
    state.hands[1].forEach((id, i, a) => {
      const sp = new Sprite(id, false); sp.set(Object.assign(oppPose(i, a.length), { z: 25 + i })); G.opp.push(sp);
    });
    state.table.forEach((t, i) => {
      const sp = new Sprite(t.card, true); sp.owner = t.player; sp.tableRot = 0;
      sp.set(Object.assign(tablePose(t.player, 0), { z: 21 + i })); G.table.push(sp);
    });
    updateScore(false, -1);
    onlineLoop(my).catch((e) => { if (e !== ABORT) console.error(e); });
  }

  function finishOnline(forced) {
    if (!G || !G.online || G.result) return;
    hideAway(); closeBatt();
    $('#conn-lost').classList.remove('show');
    $('#count-layer').classList.remove('show');
    let outcome, pts;
    if (forced) { outcome = forced.winner === 0 ? 'win' : forced.winner === 1 ? 'lose' : 'draw'; pts = forced.points || G.state.points; }
    else { const sc = E.score(G.state); outcome = sc.draw ? 'draw' : (sc.winner === 0 ? 'win' : 'lose'); pts = sc.points; }
    G.result = { outcome, me: pts[0], opp: pts[1], reason: forced ? forced.reason : 'normal' };
    const st = store.online;
    if (outcome === 'win') { st.w++; st.streak++; st.best = Math.max(st.best, st.streak); }
    else if (outcome === 'lose') { st.l++; st.streak = 0; }
    else st.d++;
    save();
    trophies(TR.onEndOnline({ outcome, me: pts[0], reason: G.result.reason, priv: onMode === 'room', games: st.w + st.l + st.d, wins: st.w, streak: st.streak }), true);
    renderResult();
    show('result');
    SFX.play(outcome === 'win' ? 'win' : outcome === 'lose' ? 'lose' : 'draw');
    if (outcome === 'win') confetti();
  }
  function renderOnlineResult() {
    const r = G.result, o = oppInfo();
    const t = $('#res-title');
    t.textContent = r.outcome === 'win' ? 'HAI VINTO' : r.outcome === 'lose' ? 'HAI PERSO' : 'PATTA';
    t.className = 'result-title' + (r.outcome === 'win' ? ' win' : '');
    $('#res-me').textContent = r.me;
    $('#res-opp').textContent = r.opp;
    $('#res-opp-name').textContent = o.name;
    paintPic($('#res-pic'), o);
    const rb = $('#res-bubble'); rb.classList.remove('show'); rb.querySelector('span').textContent = '';
    const st = store.online;
    let sub;
    if (r.reason === 'forfeit') sub = r.outcome === 'win' ? o.name + ' non è rientrato: vinci a tavolino.' : 'Non sei rientrato in tempo: persa a tavolino.';
    else if (r.reason === 'left') sub = r.outcome === 'win' ? o.name + ' ha abbandonato: vinci a tavolino.' : 'Hai abbandonato la partita.';
    else if (r.outcome === 'win') sub = st.streak > 1 ? 'Serie di ' + st.streak + ' vittorie online di fila!' : 'Hai battuto ' + o.name + '.';
    else if (r.outcome === 'lose') sub = 'Ti sono mancati ' + (61 - r.me) + (61 - r.me === 1 ? ' punto' : ' punti') + '.';
    else sub = '60 a 60: tutto da rifare.';
    $('#res-sub').textContent = sub;
    const gone = r.reason !== 'normal' || !conn || (room && room.opp && room.opp.left);
    $('#btn-rematch').disabled = !!gone;
  }
  function askRematch() {
    if (!conn || !conn.send({ t: 'rematch' })) { toast('Connessione persa'); return; }
    const b = $('#btn-rematch');
    b.classList.remove('wants'); b.classList.add('waiting');
    b.querySelector('span').textContent = 'ASPETTO…';
  }

  /* ---------- scollegato ---------- */
  function showAway(ms) {
    const o = oppInfo();
    paintPic($('#away-pic'), o);
    $('#away-title').textContent = String(o.name).toUpperCase() + " S'È SCOLLEGATO";
    const end = Date.now() + ms, el = $('#away-count');
    clearInterval(awayTimer);
    const tick = () => { const s = Math.max(0, Math.ceil((end - Date.now()) / 1000)); el.textContent = '0:' + String(s).padStart(2, '0'); };
    tick(); awayTimer = setInterval(tick, 250);
    $('#away').classList.add('open');
  }
  function hideAway() { clearInterval(awayTimer); $('#away').classList.remove('open'); }

  /* ---------- battute ---------- */
  function openBatt() { if (G && G.online && !$('#btn-batt').classList.contains('cool')) { gameEl.classList.add('batt-open'); SFX.play('tap'); } }
  function closeBatt() { gameEl.classList.remove('batt-open'); }
  function sendTaunt(n) {
    closeBatt();
    if (!conn || !conn.send({ t: 'taunt', n })) { toast('Connessione persa'); return; }
    const mb = $('#my-bubble');
    mb.textContent = TAUNTS[n];
    mb.classList.add('show');
    clearTimeout(myBubbleTimer); myBubbleTimer = setTimeout(() => mb.classList.remove('show'), 2600);
    const b = $('#btn-batt');
    b.classList.remove('cool'); void b.offsetWidth; b.classList.add('cool');
    clearTimeout(tauntTimer); tauntTimer = setTimeout(() => b.classList.remove('cool'), TAUNT_MS);
  }

  function wireOnline() {
    $('#btn-online').addEventListener('click', () => { SFX.play('tap'); goOnline(); });
    document.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => { SFX.play('tap'); backFromOnline(); }));
    $('#on-profile').addEventListener('click', () => { SFX.play('tap'); openProfile(); });
    $('#pf-ok').addEventListener('click', saveProfile);
    $('#pf-name').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveProfile(); });
    $('#profile').addEventListener('click', (e) => { if (e.target.id === 'profile' && store.online.name) closeModal('profile'); });
    $('#on-create').addEventListener('click', () => { SFX.play('tap'); createPrivate(); });
    $('#nf-create').addEventListener('click', () => { SFX.play('tap'); createPrivate(); });
    $('#on-join').addEventListener('click', () => { SFX.play('tap'); openJoin(); });
    $('#on-search').addEventListener('click', () => { SFX.play('tap'); startSearch(); });
    $('#nf-retry').addEventListener('click', () => { SFX.play('tap'); startSearch(); });
    $('#room-wa').addEventListener('click', shareWhatsApp);
    $('#room-copy').addEventListener('click', copyLink);
    $('#join-input').addEventListener('input', renderJoin);
    $('#join-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') doJoin(); });
    $('#join-go').addEventListener('click', () => { SFX.play('tap'); doJoin(); });
    $('#btn-batt').addEventListener('click', openBatt);
    $('#batt-dim').addEventListener('click', closeBatt);
    $('#batt-close').addEventListener('click', closeBatt);
    const grid = $('#batt-grid');
    TAUNTS.forEach((t, n) => {
      const b = document.createElement('button'); b.textContent = t;
      b.addEventListener('click', () => sendTaunt(n));
      grid.appendChild(b);
    });
  }
  // link d'invito: ?t=CODICE
  function openInvite() {
    const code = (new URLSearchParams(location.search).get('t') || '').toUpperCase();
    if (!/^[A-Z]{4}$/.test(code)) return;
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* */ }
    goOnline(() => enterRoom(code, true));
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    WEBP = await webpSupport();
    SFX.setSound(store.sound);
    SFX.setMusic(store.music);
    wire();
    computeLayout();
    const list = E.CARDS.map((c) => cardSrc(c.id)).concat([cardSrc('back'), tableSrc(), 'assets/art/tavolo.webp', 'assets/art/logo_white.webp', titleSrc()])
      .concat(LEVELS.map((lv) => artSrc(OPPONENTS[lv].img)));
    const fill = $('#loading-fill');
    const fonts = document.fonts ? Promise.all([document.fonts.load('40px Anton'), document.fonts.load('700 16px Inter'), document.fonts.load('800 16px Inter')]).catch(() => {}) : Promise.resolve();
    await Promise.race([Promise.all([preload(list, (f) => { fill.style.width = Math.round(f * 100) + '%'; }), fonts]), rawSleep(9000)]);
    renderHome();
    show('home');
    openInvite();
    if ('serviceWorker' in navigator && /^https?:/.test(location.protocol) && !window.__noSW) {
      navigator.serviceWorker.register('sw.js').then((r) => r.update()).catch(() => {});
      // a new version took over: reload once so the new cards/art show at once
      const hadController = !!navigator.serviceWorker.controller;
      let reloaded = false;
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController || reloaded || current === 'game') return;
        reloaded = true; location.reload();
      });
    }
  }

  // debug / test hooks
  window.__bt = {
    get G() { return G; },
    start: (lv) => startMatch(lv || store.level),
    say: (text, ms) => showBubble(text, ms || 600000),
    show,
    get screen() { return current; },
    share: () => SHARE.render({
      outcome: G.result.outcome, name: OPPONENTS[G.level].name, levelLabel: OPPONENTS[G.level].label, level: G.level,
      me: G.result.me, opp: G.result.opp, portrait: 'assets/art/' + OPPONENTS[G.level].img + '.jpg', table: tableSrc(),
      logo: 'assets/art/logo_white.png', title: titleSrc(), cards: ACES.map(cardSrc)
    }),
    OPPONENTS, LINES, ATG_URL, TAUNTS,
    get online() { return { conn, onMode, room }; },
    trophies: (ids) => trophies(ids), get store() { return store; }, openTrophies: () => { renderTrophies(); openModal('trofei'); }
  };

  boot();
})();

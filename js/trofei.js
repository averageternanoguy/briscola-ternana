/*
 * Briscola Ternana - trofei (achievements).
 * window.BriscolaTrofei:
 *   TIERS, LIST
 *   newMatch(level)                   -> per-match tracker
 *   onTrick(tracker, res, state)      -> ids unlocked during play (carichi)
 *   onEnd(tracker, data, store)       -> ids unlocked at the end of the match
 * store.trofei = { id: timestamp }, store.tcount = { games, vecchiuRun, levelsRun: [] }.
 */
(function () {
  'use strict';

  var TIERS = {
    normale: { label: 'Normale', color: '#3fbf6f', sound: 't_normale' },
    raro: { label: 'Raro', color: '#3d8bff', sound: 't_raro' },
    superraro: { label: 'Super raro', color: '#a54dff', sound: 't_superraro' },
    epico: { label: 'Epico', color: '#ff4d3d', sound: 't_epico' },
    leggendario: { label: 'Leggendario', color: '#ffc83d', sound: 't_leggendario' }
  };
  var TIER_ORDER = ['normale', 'raro', 'superraro', 'epico', 'leggendario'];

  var LIST = [
    ['prima', 'normale', 'Hai vinto la prima partita'],
    ['carico', 'normale', "Hai preso un carico all'avversario"],
    ['caricoBriscola', 'normale', 'Hai preso un carico con una briscola'],
    ['dieci', 'normale', 'Hai giocato 10 partite'],
    ['bardascio', 'raro', 'Hai battuto Lu Bardascio'],
    ['tre', 'raro', 'Hai vinto 3 partite di fila'],
    ['ottanta', 'raro', 'Hai vinto con almeno 80 punti'],
    ['assi', 'raro', 'Hai preso tutti e 4 gli assi in una partita'],
    ['vecchiu', 'superraro', 'Hai battuto Lu Vecchiu'],
    ['sessantuno', 'superraro', 'Hai vinto con 61 punti esatti'],
    ['patta', 'superraro', 'Hai pareggiato 60 a 60'],
    ['senzaBriscole', 'superraro', 'Hai vinto senza giocare nemmeno una briscola'],
    ['cento', 'epico', 'Hai fatto almeno 100 punti contro Lu Vecchiu'],
    ['vecchiu5', 'epico', 'Hai battuto Lu Vecchiu 5 volte di fila'],
    ['assiTre', 'epico', 'Hai preso tutti gli assi e tutti i tre in una partita'],
    ['rimonta', 'epico', "Hai vinto all'ultima mano quando eri sotto"],
    ['cappotto', 'leggendario', 'Cappotto: hai vinto 120 a 0'],
    ['vecchiu25', 'leggendario', 'Hai battuto Lu Vecchiu 25 volte'],
    ['tuttiLivelli', 'leggendario', 'Hai vinto a tutti e tre i livelli senza perdere neanche una partita in mezzo'],
    ['tutti', 'leggendario', 'Hai sbloccato tutti gli altri trofei']
  ].map(function (a, i) {
    return { id: a[0], tier: a[1], desc: a[2], img: 'assets/trofei/t' + (i < 9 ? '0' : '') + (i + 1) + '.webp' };
  });
  var BY_ID = {};
  LIST.forEach(function (t) { BY_ID[t.id] = t; });

  // Trofei online: contano anche le partite private; salvati a parte in store.trofeiOn
  var LIST_ON = [
    ['oPrima', 'normale', 'Hai giocato la prima partita online'],
    ['oVittoria', 'normale', 'Hai vinto la prima partita online'],
    ['oAmico', 'raro', 'Hai giocato con un amico in una partita privata'],
    ['oTre', 'raro', 'Hai vinto 3 partite online di fila'],
    ['oDieci', 'superraro', 'Hai vinto 10 partite online'],
    ['oNovanta', 'superraro', 'Hai vinto online con almeno 90 punti'],
    ['oVenticinque', 'epico', 'Hai vinto 25 partite online'],
    ['oCinque', 'epico', 'Hai vinto 5 partite online di fila'],
    ['oCappotto', 'leggendario', 'Cappotto online: hai vinto 120 a 0'],
    ['oCento', 'leggendario', 'Hai vinto 100 partite online']
  ].map(function (a, i) {
    return { id: a[0], tier: a[1], desc: a[2], img: 'assets/trofei/o' + (i < 9 ? '0' : '') + (i + 1) + '.webp' };
  });
  var BY_ID_ON = {};
  LIST_ON.forEach(function (t) { BY_ID_ON[t.id] = t; });

  // data: { outcome, me, reason, priv, games, wins, streak } (statistiche gia' aggiornate con questa partita)
  function onEndOnline(data) {
    var out = [], win = data.outcome === 'win', normal = data.reason === 'normal';
    if (data.games >= 1) out.push('oPrima');
    if (win) out.push('oVittoria');
    if (data.priv) out.push('oAmico');
    if (win && data.streak >= 3) out.push('oTre');
    if (data.wins >= 10) out.push('oDieci');
    if (win && normal && data.me >= 90) out.push('oNovanta');
    if (data.wins >= 25) out.push('oVenticinque');
    if (win && data.streak >= 5) out.push('oCinque');
    if (win && normal && data.me === 120) out.push('oCappotto');
    if (data.wins >= 100) out.push('oCento');
    return out;
  }
  function unlockOn(store, ids) {
    if (!store.trofeiOn || typeof store.trofeiOn !== 'object') store.trofeiOn = {};
    var fresh = [];
    ids.forEach(function (id) {
      if (BY_ID_ON[id] && !store.trofeiOn[id] && fresh.indexOf(id) < 0) { store.trofeiOn[id] = Date.now(); fresh.push(id); }
    });
    return fresh;
  }
  function countOn(store) {
    if (!store.trofeiOn) return 0;
    return LIST_ON.filter(function (t) { return store.trofeiOn[t.id]; }).length;
  }

  function ensure(store) {
    if (!store.trofei || typeof store.trofei !== 'object') store.trofei = {};
    if (!store.trofeiOn || typeof store.trofeiOn !== 'object') store.trofeiOn = {};
    if (!store.tcount || typeof store.tcount !== 'object') store.tcount = {};
    var c = store.tcount;
    if (typeof c.games !== 'number') c.games = 0;
    if (typeof c.vecchiuRun !== 'number') c.vecchiuRun = 0;
    if (!Array.isArray(c.levelsRun)) c.levelsRun = [];
    return store;
  }

  function newMatch(level) {
    return { level: level, usedTrump: false, behindBeforeLast: false, found: [] };
  }

  // Called after every completed trick (res from engine.playCard)
  function onTrick(tr, res, state) {
    var out = [];
    var last = state.history[state.history.length - 1];
    if (!last) return out;
    last.plays.forEach(function (p) {
      if (p.player === 0 && cardOf(p.card).suit === state.trumpSuit) tr.usedTrump = true;
    });
    res.events.forEach(function (ev) {
      if (ev.type === 'carico' && ev.player === 0 && ev.from.indexOf(1) >= 0) {
        out.push('carico');
        var mine = last.plays.filter(function (p) { return p.player === 0; })[0];
        if (mine && cardOf(mine.card).suit === state.trumpSuit) out.push('caricoBriscola');
      }
      if (ev.type === 'lastTrick') tr.behindBeforeLast = state.points[0] < state.points[1];
    });
    return out;
  }

  // data: { outcome: 'win'|'lose'|'draw', me, opp, captured: [ids of my cards] }
  function onEnd(tr, data, store) {
    ensure(store);
    var c = store.tcount, out = [];
    var win = data.outcome === 'win', lv = tr.level;
    c.games++;
    if (lv === 'inguastito') c.vecchiuRun = win ? c.vecchiuRun + 1 : 0;
    if (data.outcome === 'lose') c.levelsRun = [];
    else if (win && c.levelsRun.indexOf(lv) < 0) c.levelsRun.push(lv);

    var mine = data.captured || [];
    var has = function (rank) { return mine.filter(function (id) { return cardOf(id).rank === rank; }).length === 4; };

    if (win) out.push('prima');
    if (c.games >= 10) out.push('dieci');
    if (win && lv === 'normale') out.push('bardascio');
    if (win && store.streak >= 3) out.push('tre');
    if (win && data.me >= 80) out.push('ottanta');
    if (has(1)) out.push('assi');
    if (win && lv === 'inguastito') out.push('vecchiu');
    if (win && data.me === 61) out.push('sessantuno');
    if (data.outcome === 'draw') out.push('patta');
    if (win && !tr.usedTrump) out.push('senzaBriscole');
    if (lv === 'inguastito' && data.me >= 100) out.push('cento');
    if (c.vecchiuRun >= 5) out.push('vecchiu5');
    if (has(1) && has(3)) out.push('assiTre');
    if (win && tr.behindBeforeLast) out.push('rimonta');
    if (data.me === 120) out.push('cappotto');
    if (store.stats && store.stats.inguastito && store.stats.inguastito.w >= 25) out.push('vecchiu25');
    if (c.levelsRun.length >= 3) out.push('tuttiLivelli');
    return out;
  }

  // Marks ids as unlocked; returns only the new ones (plus 'tutti' when it completes)
  function unlock(store, ids) {
    ensure(store);
    var fresh = [];
    ids.forEach(function (id) {
      if (BY_ID[id] && !store.trofei[id] && fresh.indexOf(id) < 0) { store.trofei[id] = Date.now(); fresh.push(id); }
    });
    if (fresh.length && !store.trofei.tutti) {
      var all = LIST.every(function (t) { return t.id === 'tutti' || store.trofei[t.id]; });
      if (all) { store.trofei.tutti = Date.now(); fresh.push('tutti'); }
    }
    return fresh;
  }

  function count(store) {
    ensure(store);
    return LIST.filter(function (t) { return store.trofei[t.id]; }).length;
  }

  var E = (typeof window !== 'undefined' && window.BriscolaEngine) || (typeof require === 'function' ? require('./engine.js') : null);
  function cardOf(id) { return E.card(id); }

  var api = { LIST_ON: LIST_ON, BY_ID_ON: BY_ID_ON, onEndOnline: onEndOnline, unlockOn: unlockOn, countOn: countOn, TIERS: TIERS, TIER_ORDER: TIER_ORDER, LIST: LIST, BY_ID: BY_ID, ensure: ensure, newMatch: newMatch, onTrick: onTrick, onEnd: onEnd, unlock: unlock, count: count };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else window.BriscolaTrofei = api;
}());

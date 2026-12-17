// node test/trofei.js : plays many AI vs AI games and checks the trophy logic stays consistent
const E = require('../js/engine.js'), AI = require('../js/ai.js'), TR = require('../js/trofei.js');
let ok = 0, fail = 0;
const t = (name, cond) => { if (cond) ok++; else { fail++; console.log('FAIL', name); } };
const store = { stats: { facile: { w: 0, l: 0, d: 0 }, normale: { w: 0, l: 0, d: 0 }, inguastito: { w: 0, l: 0, d: 0 } }, streak: 0 };
TR.ensure(store);
const seen = {};
const levels = ['facile', 'normale', 'inguastito'];
for (let g = 0; g < 300; g++) {
  const lv = levels[g % 3];
  const s = E.createGame({ dealer: g % 2 });
  const tr = TR.newMatch(lv);
  const inplay = [];
  while (!s.over) {
    const p = s.turn;
    const id = AI.chooseCard(E.observe ? E.observe(s, p) : E.getObservation(s, p), p === 0 ? 'normale' : lv);
    const res = E.playCard(s, p, id);
    if (res.trickComplete) TR.onTrick(tr, res, s).forEach((x) => inplay.push(x));
  }
  const sc = E.score(s);
  const outcome = sc.draw ? 'draw' : sc.winner === 0 ? 'win' : 'lose';
  const st = store.stats[lv];
  if (outcome === 'win') { st.w++; store.streak++; } else if (outcome === 'lose') { st.l++; store.streak = 0; } else st.d++;
  const end = TR.onEnd(tr, { outcome, me: sc.points[0], opp: sc.points[1], captured: s.captured[0] }, store);
  const all = inplay.concat(end);
  all.forEach((id) => { t('known id ' + id, !!TR.BY_ID[id]); seen[id] = (seen[id] || 0) + 1; });
  if (all.includes('caricoBriscola')) t('caricoBriscola implies carico', all.includes('carico'));
  if (end.includes('senzaBriscole')) t('senzaBriscole only on wins', outcome === 'win');
  if (end.includes('sessantuno')) t('61', sc.points[0] === 61);
  if (end.includes('patta')) t('patta', sc.draw);
  if (end.includes('assi')) t('assi', s.captured[0].filter((c) => E.card(c).rank === 1).length === 4);
  TR.unlock(store, all);
}
t('games counted', store.tcount.games === 300);
t('tutti not unlocked early', !store.trofei.tutti || TR.LIST.every((x) => store.trofei[x.id]));
const all = TR.LIST.map((x) => x.id);
const s2 = { stats: { inguastito: { w: 0 } } };
const fresh = TR.unlock(s2, all.filter((x) => x !== 'tutti'));
t('tutti unlocks when all others', fresh.includes('tutti') && TR.count(s2) === 20);
t('no duplicate unlock', TR.unlock(s2, ['prima']).length === 0);
console.log('seen in 300 games:', JSON.stringify(seen));
console.log(ok + ' ok, ' + fail + ' fail');
process.exit(fail ? 1 : 0);

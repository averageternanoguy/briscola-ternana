/*
 * Rule tests + AI tournament.
 * Usage: node test/run.js [--games N] [--workers K] [--only rules]
 */
'use strict';
var path = require('path');
var os = require('os');
var wt = require('worker_threads');
var E = require(path.join(__dirname, '..', 'js', 'engine.js'));
var AI = require(path.join(__dirname, '..', 'js', 'ai.js'));

function now() { return performance.now(); }

// Play one game; returns points and inguastito decision timings
function playGame(seed, dealer, diffs) {
  var s = E.createGame({ seed: seed, dealer: dealer });
  var rngs = [E.mulberry32(seed ^ 0x9e3779b9), E.mulberry32(seed ^ 0x85ebca6b)];
  var times = [];
  while (!E.isOver(s)) {
    var p = s.turn;
    var obs = E.observe(s, p);
    var t0 = now();
    var id = AI.chooseCard(obs, diffs[p], rngs[p]);
    var dt = now() - t0;
    if (diffs[p] === 'inguastito' && obs.hand.length > 1) times.push(dt);
    E.playCard(s, p, id);
  }
  return { points: s.points.slice(), times: times };
}

function runMatch(a, b, games, offset) {
  var r = { a: a, b: b, games: 0, win: 0, draw: 0, loss: 0, ptsA: 0, ptsB: 0, tMax: 0, tSum: 0, tN: 0 };
  for (var g = 0; g < games; g++) {
    var seed = (offset + g) * 7919 + 13;
    // Alternate seats and dealer: A is player 0 on even games, player 1 on odd
    var aSeat = g % 2;
    var diffs = aSeat === 0 ? [a, b] : [b, a];
    var res = playGame(seed, Math.floor(g / 2) % 2, diffs);
    var pa = res.points[aSeat], pb = res.points[1 - aSeat];
    r.games++; r.ptsA += pa; r.ptsB += pb;
    if (pa > 60) r.win++; else if (pa === 60) r.draw++; else r.loss++;
    res.times.forEach(function (t) { r.tSum += t; r.tN++; if (t > r.tMax) r.tMax = t; });
  }
  return r;
}

if (!wt.isMainThread) {
  var d = wt.workerData;
  wt.parentPort.postMessage(runMatch(d.a, d.b, d.games, d.offset));
  return;
}

// ---------------- Rule tests ----------------
var passed = 0, failed = 0;
function check(name, cond) {
  if (cond) passed++; else { failed++; console.log('  FAIL: ' + name); }
}

function ruleTests() {
  var T = E.trickWinner;
  check('deck has 40 cards', E.CARDS.length === 40);
  check('total points 120', E.CARDS.reduce(function (s, c) { return s + c.points; }, 0) === 120);
  check('card ids', E.card('denari_1').points === 11 && E.card('coppe_re').rank === 10 &&
    E.card('spade_fante').rank === 8 && E.card('bastoni_cavallo').points === 3 && E.card('coppe_3').points === 10);
  // Trick resolution (trump = denari)
  check('same suit higher strength wins (3 beats re)', T('coppe_re', 'coppe_3', 'denari') === 1);
  check('same suit: asso beats 3', T('coppe_3', 'coppe_1', 'denari') === 1);
  check('same suit: 2 loses to 4', T('coppe_4', 'coppe_2', 'denari') === 0);
  check('same suit: leader re beats fante', T('spade_re', 'spade_fante', 'denari') === 0);
  check('off-suit non-trump: leader wins', T('coppe_2', 'spade_1', 'denari') === 0);
  check('trump on non-trump wins', T('coppe_1', 'denari_2', 'denari') === 1);
  check('non-trump on trump loses', T('denari_2', 'coppe_1', 'denari') === 0);
  check('trump vs trump by strength', T('denari_3', 'denari_1', 'denari') === 1 && T('denari_re', 'denari_7', 'denari') === 0);
  // Strength order
  var order = ['1', '3', 're', 'cavallo', 'fante', '7', '6', '5', '4', '2'];
  var ok = true;
  for (var i = 0; i + 1 < order.length; i++) ok = ok && E.card('spade_' + order[i]).strength > E.card('spade_' + order[i + 1]).strength;
  check('strength order', ok);

  // Deal
  var s = E.createGame({ seed: 42, dealer: 0 });
  check('3 cards each', s.hands[0].length === 3 && s.hands[1].length === 3);
  check('deck 34 incl. trump', s.deck.length === 34);
  check('trump is last deck card', s.deck[33] === s.trumpCard);
  check('non-dealer leads', s.turn === 1 && s.leader === 1);
  check('same seed same deal', JSON.stringify(E.createGame({ seed: 42, dealer: 0 })) === JSON.stringify(s));
  var all = s.hands[0].concat(s.hands[1], s.deck);
  check('40 distinct cards in play', new Set(all).size === 40);

  // Observation does not leak hidden info
  var ob = E.observe(s, 0);
  check('observation hides opponent hand / deck', ob.hand.length === 3 && !('hands' in ob) && !('deck' in ob) && ob.opponentHandSize === 3 && ob.deckCount === 34);
  check('unseen = 40 - 3 own - trump', E.unseenCards(ob).length === 36);

  // Illegal moves
  var threw = false;
  try { E.playCard(s, 0, s.hands[0][0]); } catch (e) { threw = true; }
  check('out-of-turn play rejected', threw);
  threw = false;
  try { E.playCard(s, 1, s.hands[0][0]); } catch (e) { threw = true; }
  check('card not in hand rejected', threw);

  // Draw order: winner draws first; full game invariants
  var rng = E.mulberry32(7);
  for (var g = 0; g < 300; g++) {
    var st = E.createGame({ seed: 1000 + g, dealer: g % 2 });
    var tricks = 0, drawOk = true, lastOk = true, trumpEvent = 0, carOk = true, lastTrickEv = 0, overEv = 0;
    while (!E.isOver(st)) {
      var p = st.turn;
      var mv = E.legalMoves(st, p);
      var deckBefore = st.deck.slice();
      var res = E.playCard(st, p, mv[Math.floor(rng() * mv.length)]);
      if (res.trickComplete) {
        tricks++;
        var draws = res.events.filter(function (e) { return e.type === 'cardDrawn'; });
        if (deckBefore.length) {
          drawOk = drawOk && draws.length === 2 && draws[0].player === res.trickWinner &&
            draws[0].card === deckBefore[0] && draws[1].card === deckBefore[1];
          if (deckBefore.length === 2) lastOk = lastOk && draws[1].card === st.trumpCard && draws[1].player === 1 - res.trickWinner;
        } else drawOk = drawOk && draws.length === 0;
        var tw = res.events.filter(function (e) { return e.type === 'trickWon'; })[0];
        var hasCar = tw.cards.some(function (id) { return E.card(id).isCarico; });
        carOk = carOk && hasCar === res.events.some(function (e) { return e.type === 'carico'; });
        if (!E.isOver(st)) drawOk = drawOk && st.turn === res.trickWinner && st.hands[0].length === st.hands[1].length;
      }
      res.events.forEach(function (e) {
        if (e.type === 'trumpDrawn') trumpEvent++;
        if (e.type === 'lastTrick') lastTrickEv++;
        if (e.type === 'gameOver') overEv++;
      });
    }
    var sc = E.score(st);
    if (!(tricks === 20 && sc.points[0] + sc.points[1] === 120 && drawOk && lastOk && trumpEvent === 1 && carOk &&
      lastTrickEv === 1 && overEv === 1 && st.history.length === 20 && st.hands[0].length === 0 && st.hands[1].length === 0)) {
      check('random game ' + g + ' invariants (tricks=' + tricks + ' draw=' + drawOk + ' last=' + lastOk + ')', false);
      break;
    }
    var w = sc.points[0] > 60 ? 0 : sc.points[1] > 60 ? 1 : null;
    if (w !== sc.winner) { check('winner computed', false); break; }
  }
  check('300 random games: 20 tricks, 120 points, draw order, trump drawn last, events', true);

  // AI fairness: AI result must not depend on hidden info (same observation -> same move)
  var s1 = E.createGame({ seed: 5, dealer: 0 });
  var o1 = E.observe(s1, 1);
  var s2 = E.cloneState(s1);
  // Swap opponent hand with deck cards (except trump): observation unchanged
  var tmp = s2.hands[0]; s2.hands[0] = s2.deck.slice(0, 3); s2.deck.splice(0, 3); s2.deck = tmp.concat(s2.deck);
  var o2 = E.observe(s2, 1);
  check('observations equal across hidden permutations', JSON.stringify(o1) === JSON.stringify(o2));
  var m1 = AI.chooseCard(o1, 'inguastito', E.mulberry32(9), { budgetMs: 1e9, maxSamples: 50 });
  var m2 = AI.chooseCard(o2, 'inguastito', E.mulberry32(9), { budgetMs: 1e9, maxSamples: 50 });
  check('inguastito decision independent of hidden cards', m1 === m2);

  // Every difficulty returns a legal card
  ['facile', 'normale', 'inguastito'].forEach(function (d) {
    var st = E.createGame({ seed: 77 });
    var legal = true;
    while (!E.isOver(st)) {
      var p = st.turn, ob2 = E.observe(st, p);
      var id = AI.chooseCard(ob2, d, E.mulberry32(st.trickNumber));
      legal = legal && st.hands[p].indexOf(id) >= 0;
      E.playCard(st, p, id);
    }
    check(d + ' always plays a legal card', legal);
  });

  console.log('Rule tests: ' + passed + ' passed, ' + failed + ' failed');
}

// ---------------- Tournament ----------------
function merge(parts) {
  var r = parts[0];
  for (var i = 1; i < parts.length; i++) {
    var q = parts[i];
    ['games', 'win', 'draw', 'loss', 'ptsA', 'ptsB', 'tSum', 'tN'].forEach(function (k) { r[k] += q[k]; });
    r.tMax = Math.max(r.tMax, q.tMax);
  }
  return r;
}

function runParallel(a, b, games, workers, offset) {
  var per = Math.ceil(games / workers);
  var jobs = [];
  for (var w = 0; w < workers; w++) {
    var n = Math.min(per, games - w * per);
    if (n <= 0) break;
    // Keep n even so seats alternate evenly
    jobs.push(new Promise(function (resolve, reject) {
      var wk = new wt.Worker(__filename, { workerData: { a: a, b: b, games: n, offset: offset + w * per } });
      wk.on('message', resolve); wk.on('error', reject);
    }));
  }
  return Promise.all(jobs).then(merge);
}

function pct(x, n) { return (100 * x / n).toFixed(1) + '%'; }

function report(r) {
  var line = r.a + ' vs ' + r.b + ' (' + r.games + ' games): W ' + pct(r.win, r.games) + '  D ' + pct(r.draw, r.games) +
    '  L ' + pct(r.loss, r.games) + '  avg pts ' + (r.ptsA / r.games).toFixed(1) + '-' + (r.ptsB / r.games).toFixed(1);
  if (r.tN) line += '  | inguastito ms/decision: avg ' + (r.tSum / r.tN).toFixed(1) + ', max ' + r.tMax.toFixed(1) + ' (' + r.tN + ' decisions)';
  console.log(line);
  return r;
}

async function main() {
  var args = process.argv.slice(2);
  function arg(name, def) { var i = args.indexOf(name); return i >= 0 ? args[i + 1] : def; }
  var games = parseInt(arg('--games', '1000'), 10);
  var workers = parseInt(arg('--workers', String(Math.max(1, Math.min(4, os.cpus().length)))), 10);
  ruleTests();
  if (arg('--only') === 'rules') { process.exit(failed ? 1 : 0); }

  console.log('\nTournament: ' + games + ' games per match, ' + workers + ' worker(s), alternating seat and dealer');
  var r1 = report(await runParallel('normale', 'facile', games, workers, 0));
  var r2 = report(await runParallel('inguastito', 'normale', games, workers, 100000));
  var r3 = report(await runParallel('inguastito', 'facile', games, workers, 200000));

  var tMax = Math.max(r2.tMax, r3.tMax), tAvg = (r2.tSum + r3.tSum) / (r2.tN + r3.tN);
  var targets = [
    ['normale beats facile > 70%', r1.win / r1.games > 0.70],
    ['inguastito beats normale > 58%', r2.win / r2.games > 0.58],
    ['inguastito max decision < 250 ms (' + tMax.toFixed(1) + ')', tMax < 250],
    ['inguastito avg decision < 80 ms (' + tAvg.toFixed(1) + ')', tAvg < 80]
  ];
  console.log('\nTargets:');
  targets.forEach(function (t) { console.log('  ' + (t[1] ? 'OK  ' : 'MISS') + ' ' + t[0]); });
  process.exit(failed ? 1 : 0);
}

main().catch(function (e) { console.error(e); process.exit(1); });

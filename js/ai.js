/*
 * Briscola Ternana - computer player.
 * chooseCard(observation, difficulty, rng) -> cardId
 * difficulty: 'facile' | 'normale' | 'inguastito'
 * Uses only the observation (own hand + public info), never hidden state.
 * UMD: window.BriscolaAI in the browser, module.exports in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'));
  else root.BriscolaAI = factory(root.BriscolaEngine);
}(typeof self !== 'undefined' ? self : this, function (E) {
  'use strict';

  // ---- Compact card tables (cards as ints 0..39) ----
  var N = 40;
  var PTS = new Int8Array(N), STR = new Int8Array(N), SUIT = new Int8Array(N), RANK = new Int8Array(N);
  var IDX = {};
  E.CARDS.forEach(function (c) {
    PTS[c.index] = c.points; STR[c.index] = c.strength; SUIT[c.index] = c.suitIndex; RANK[c.index] = c.rank;
    IDX[c.id] = c.index;
  });
  function toId(i) { return E.CARDS[i].id; }

  var now = (typeof performance !== 'undefined' && performance.now)
    ? function () { return performance.now(); } : function () { return Date.now(); };

  // true if follow beats lead
  function beats(lead, follow, trump) {
    if (SUIT[follow] === SUIT[lead]) return STR[follow] > STR[lead];
    return SUIT[follow] === trump;
  }

  // Value of keeping a card for later (cost of spending it now)
  function keepCost(c, trump) {
    if (SUIT[c] === trump) {
      var r = RANK[c];
      if (r === 1) return 16;
      if (r === 3) return 12;
      return 4 + STR[c] * 0.3 + PTS[c] * 0.5;
    }
    return STR[c] * 0.05;
  }

  // ---- Heuristic ("normale") policy. Returns index into hand. ----
  function heuristicIndex(hand, n, lead, trump) {
    var best = 0, bestV = -1e9;
    for (var i = 0; i < n; i++) {
      var c = hand[i], v;
      if (lead < 0) {
        // Leading: expose as few points / trumps as possible
        v = -keepCost(c, trump) - (SUIT[c] === trump ? PTS[c] * 0.5 : PTS[c] * 0.9);
      } else {
        var tp = PTS[lead] + PTS[c];
        v = (beats(lead, c, trump) ? tp : -tp) - keepCost(c, trump);
      }
      if (v > bestV) { bestV = v; best = i; }
    }
    return best;
  }

  // Noisy heuristic for rollouts
  function rolloutIndex(hand, n, lead, trump, rng) {
    if (n > 1 && rng() < 0.12) return Math.floor(rng() * n);
    return heuristicIndex(hand, n, lead, trump);
  }

  // ---- Observation helpers ----
  function readObs(obs) {
    var hand = obs.hand.map(function (id) { return IDX[id]; });
    var trump = E.SUITS.indexOf(obs.trumpSuit);
    var lead = -1;
    if (obs.table.length === 1) lead = IDX[obs.table[0].card];
    return { hand: hand, trump: trump, lead: lead };
  }

  function chooseFacile(obs, rng) {
    var o = readObs(obs), h = o.hand;
    if (rng() < 0.55) return toId(h[Math.floor(rng() * h.length)]);
    // Otherwise dump the lowest-point card (ignores trumps)
    var best = 0;
    for (var i = 1; i < h.length; i++) {
      if (PTS[h[i]] < PTS[h[best]] || (PTS[h[i]] === PTS[h[best]] && STR[h[i]] < STR[h[best]])) best = i;
    }
    return toId(h[best]);
  }

  function chooseNormale(obs) {
    var o = readObs(obs);
    return toId(o.hand[heuristicIndex(o.hand, o.hand.length, o.lead, o.trump)]);
  }

  // ---- Inguastito: determinized Monte Carlo + exact endgame ----

  // Final utility from "me" final points: point diff plus a bonus for winning
  function utility(myPts) {
    var d = 2 * myPts - 120;
    return d + (myPts > 60 ? 40 : myPts < 60 ? -40 : 0);
  }

  function removeAt(a, i) { var c = a[i]; a[i] = a[a.length - 1]; a.pop(); return c; }

  // Play out the game with the noisy heuristic. Players: 0 = me, 1 = opponent.
  // h: [hand0, hand1] (mutated), deck from pos, leader with lead card already on table (or -1).
  function rollout(h, deck, pos, trump, leader, lead, p0, rng) {
    var pts0 = p0;
    for (;;) {
      if (lead < 0) {
        var hl = h[leader];
        if (hl.length === 0) break;
        lead = removeAt(hl, rolloutIndex(hl, hl.length, -1, trump, rng));
      }
      var f = 1 - leader, hf = h[f];
      var c = removeAt(hf, rolloutIndex(hf, hf.length, lead, trump, rng));
      var w = beats(lead, c, trump) ? f : leader;
      if (w === 0) pts0 += PTS[lead] + PTS[c];
      if (pos < deck.length) { h[w].push(deck[pos++]); h[1 - w].push(deck[pos++]); }
      leader = w; lead = -1;
    }
    return utility(pts0);
  }

  // Exact alpha-beta over a fully known position (opponent hand and deck order known).
  // Returns utility for me (player 0).
  function solve(h, deck, pos, trump, leader, lead, pts0, alpha, beta) {
    var mover, hm, i, v, best, c;
    if (lead < 0) {
      mover = leader; hm = h[mover];
      if (hm.length === 0) return utility(pts0);
      best = mover === 0 ? -1e9 : 1e9;
      for (i = 0; i < hm.length; i++) {
        c = hm[i];
        hm.splice(i, 1);
        v = solve(h, deck, pos, trump, leader, c, pts0, alpha, beta);
        hm.splice(i, 0, c);
        if (mover === 0) { if (v > best) best = v; if (best > alpha) alpha = best; }
        else { if (v < best) best = v; if (best < beta) beta = best; }
        if (alpha >= beta) break;
      }
      return best;
    }
    mover = 1 - leader; hm = h[mover];
    best = mover === 0 ? -1e9 : 1e9;
    for (i = 0; i < hm.length; i++) {
      c = hm[i];
      hm.splice(i, 1);
      v = afterTrick(h, deck, pos, trump, leader, lead, c, pts0, alpha, beta);
      hm.splice(i, 0, c);
      if (mover === 0) { if (v > best) best = v; if (best > alpha) alpha = best; }
      else { if (v < best) best = v; if (best < beta) beta = best; }
      if (alpha >= beta) break;
    }
    return best;
  }

  function afterTrick(h, deck, pos, trump, leader, lead, c, pts0, alpha, beta) {
    var w = beats(lead, c, trump) ? 1 - leader : leader;
    var np = w === 0 ? pts0 + PTS[lead] + PTS[c] : pts0;
    if (pos < deck.length) {
      h[w].push(deck[pos]); h[1 - w].push(deck[pos + 1]);
      var v = solve(h, deck, pos + 2, trump, w, -1, np, alpha, beta);
      h[w].pop(); h[1 - w].pop();
      return v;
    }
    return solve(h, deck, pos, trump, w, -1, np, alpha, beta);
  }

  var SOLVE_MAX_DECK = 4;      // exact search per sample when this few cards are left in the deck
  var DEFAULT_BUDGET_MS = 70;  // soft time cap per decision
  var MAX_SAMPLES = 600;       // iteration cap per decision

  function chooseInguastito(obs, rng, opts) {
    opts = opts || {};
    var budget = opts.budgetMs != null ? opts.budgetMs : DEFAULT_BUDGET_MS;
    var maxSamples = opts.maxSamples || MAX_SAMPLES;
    var o = readObs(obs), hand = o.hand, trump = o.trump, lead = o.lead;
    if (hand.length === 1) return toId(hand[0]);

    var unseen = E.unseenCards(obs).map(function (id) { return IDX[id]; });
    var known = obs.opponentKnownCards.map(function (id) { return IDX[id]; });
    var oppUnknown = obs.opponentHandSize - known.length;
    var deckHidden = obs.deckCount - (obs.trumpInDeck ? 1 : 0);
    var trumpIdx = IDX[obs.trumpCard];
    var myPts = obs.myPoints;
    // Me = 0, opponent = 1. If responding, opponent led.
    var leader = lead >= 0 ? 1 : 0;
    var nC = hand.length;
    var sums = new Float64Array(nC);
    var exact = obs.deckCount <= SOLVE_MAX_DECK;
    var allKnown = unseen.length === 0 || (oppUnknown === unseen.length && deckHidden === 0);
    var t0 = now();
    var samples = 0;
    var pool = unseen.slice();

    while (samples < maxSamples) {
      // Determinize: random split of unseen cards consistent with the observation
      E.shuffle(pool, rng);
      var opp = known.concat(pool.slice(0, oppUnknown));
      var deck = pool.slice(oppUnknown, oppUnknown + deckHidden);
      if (obs.trumpInDeck) deck.push(trumpIdx);

      for (var k = 0; k < nC; k++) {
        var h0 = hand.slice(); var c = h0.splice(k, 1)[0];
        var h = [h0, opp.slice()];
        var v;
        if (exact) {
          if (leader === 0) v = solve(h, deck, 0, trump, 0, c, myPts, -1e9, 1e9);
          else v = afterTrick(h, deck, 0, trump, 1, lead, c, myPts, -1e9, 1e9);
        } else {
          if (leader === 0) {
            // Opponent responds to my lead, then play out
            var h1 = h[1];
            var r = removeAt(h1, rolloutIndex(h1, h1.length, c, trump, rng));
            var w = beats(c, r, trump) ? 1 : 0;
            var p = w === 0 ? myPts + PTS[c] + PTS[r] : myPts;
            var pos = 0;
            if (deck.length) { h[w].push(deck[0]); h[1 - w].push(deck[1]); pos = 2; }
            v = rollout(h, deck, pos, trump, w, -1, p, rng);
          } else {
            var w2 = beats(lead, c, trump) ? 0 : 1;
            var p2 = w2 === 0 ? myPts + PTS[lead] + PTS[c] : myPts;
            var pos2 = 0;
            if (deck.length) { h[w2].push(deck[0]); h[1 - w2].push(deck[1]); pos2 = 2; }
            v = rollout(h, deck, pos2, trump, w2, -1, p2, rng);
          }
        }
        sums[k] += v;
      }
      samples++;
      if (allKnown) break; // single exact determinization suffices
      if (now() - t0 > budget) break;
    }

    var best = 0;
    for (var j = 1; j < nC; j++) if (sums[j] > sums[best]) best = j;
    return toId(hand[best]);
  }

  function chooseCard(obs, difficulty, rng, opts) {
    rng = rng || Math.random;
    if (!obs.hand.length) throw new Error('Empty hand');
    if (difficulty === 'facile') return chooseFacile(obs, rng);
    if (difficulty === 'inguastito') return chooseInguastito(obs, rng, opts);
    return chooseNormale(obs);
  }

  return { chooseCard: chooseCard, DIFFICULTIES: ['facile', 'normale', 'inguastito'] };
}));

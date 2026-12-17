/*
 * Briscola Ternana - game engine (2 players, 40-card Italian deck).
 * UMD: window.BriscolaEngine in the browser, module.exports in Node.
 * Players are 0 and 1. State is a plain JSON-serializable object.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BriscolaEngine = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var SUITS = ['bastoni', 'coppe', 'denari', 'spade'];
  var RANK_KEYS = [null, '1', '2', '3', '4', '5', '6', '7', 'fante', 'cavallo', 're'];
  var RANK_LABELS = [null, 'Asso', 'Due', 'Tre', 'Quattro', 'Cinque', 'Sei', 'Sette', 'Fante', 'Cavallo', 'Re'];
  // Indexed by rank 1..10
  var POINTS = [0, 11, 0, 10, 0, 0, 0, 0, 2, 3, 4];
  // Higher = stronger: Asso > 3 > Re > Cavallo > Fante > 7 > 6 > 5 > 4 > 2
  var STRENGTH = [0, 10, 1, 9, 2, 3, 4, 5, 6, 7, 8];
  var TOTAL_POINTS = 120;
  var TRICKS = 20;

  var CARDS = [];   // index = suitIndex * 10 + (rank - 1)
  var BY_ID = {};
  SUITS.forEach(function (suit, s) {
    for (var r = 1; r <= 10; r++) {
      var c = {
        id: suit + '_' + RANK_KEYS[r],
        suit: suit,
        suitIndex: s,
        rank: r,
        points: POINTS[r],
        strength: STRENGTH[r],
        index: s * 10 + r - 1,
        label: RANK_LABELS[r] + ' di ' + suit.charAt(0).toUpperCase() + suit.slice(1),
        isCarico: r === 1 || r === 3
      };
      Object.freeze(c);
      CARDS.push(c);
      BY_ID[c.id] = c;
    }
  });
  Object.freeze(CARDS);

  function card(id) {
    var c = BY_ID[id];
    if (!c) throw new Error('Unknown card: ' + id);
    return c;
  }

  // Seedable PRNG, returns floats in [0, 1)
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  // Returns 0 if the lead card wins, 1 if the follow card wins.
  function trickWinner(leadId, followId, trumpSuit) {
    var a = card(leadId), b = card(followId);
    if (a.suit === b.suit) return b.strength > a.strength ? 1 : 0;
    return b.suit === trumpSuit ? 1 : 0;
  }

  function createGame(opts) {
    opts = opts || {};
    var seed = opts.seed != null ? (opts.seed >>> 0) : ((Date.now() ^ Math.floor(Math.random() * 4294967296)) >>> 0);
    var dealer = opts.dealer === 0 || opts.dealer === 1 ? opts.dealer : 1;
    var rng = mulberry32(seed);
    var ids = shuffle(CARDS.map(function (c) { return c.id; }), rng);
    var first = 1 - dealer;
    var hands = [[], []];
    // Deal one at a time, non-dealer first
    for (var i = 0; i < 6; i++) hands[i % 2 === 0 ? first : dealer].push(ids[i]);
    var trumpCard = ids[6];
    // Face-up trump goes under the deck: it is the last card drawn
    var deck = ids.slice(7).concat([trumpCard]);
    return {
      seed: seed,
      dealer: dealer,
      trumpCard: trumpCard,
      trumpSuit: card(trumpCard).suit,
      deck: deck,               // deck[0] is the next card drawn, last is trumpCard
      hands: hands,
      table: [],                // [{player, card}] for the trick in progress
      leader: first,
      turn: first,
      points: [0, 0],
      captured: [[], []],
      trickNumber: 1,           // 1..20, current trick
      history: [],              // completed tricks
      trumpHolder: null,        // player who drew the face-up trump (while in hand)
      over: false
    };
  }

  function cloneState(state) { return JSON.parse(JSON.stringify(state)); }

  function legalMoves(state, player) {
    if (state.over || state.turn !== player) return [];
    return state.hands[player].slice(); // no obligation to follow suit
  }

  function isOver(state) { return state.over; }

  function score(state) {
    var p = state.points;
    var winner = null;
    if (state.over) winner = p[0] > 60 ? 0 : p[1] > 60 ? 1 : null;
    return { points: p.slice(), over: state.over, winner: winner, draw: state.over && winner === null };
  }

  function playCard(state, player, cardId) {
    if (state.over) throw new Error('Game is over');
    if (state.turn !== player) throw new Error('Not player ' + player + "'s turn");
    var hand = state.hands[player];
    var pos = hand.indexOf(cardId);
    if (pos < 0) throw new Error('Card ' + cardId + ' not in hand of player ' + player);
    hand.splice(pos, 1);
    if (cardId === state.trumpCard && state.trumpHolder === player) state.trumpHolder = null;

    var events = [{ type: 'cardPlayed', player: player, card: cardId, trickNumber: state.trickNumber }];
    var res = { events: events, trickComplete: false, trickWinner: null, trickPoints: 0, gameOver: false };
    state.table.push({ player: player, card: cardId });

    if (state.table.length === 1) {
      state.turn = 1 - player;
      res.nextTurn = state.turn;
      return res;
    }

    // Resolve trick
    var lead = state.table[0], follow = state.table[1];
    var w = trickWinner(lead.card, follow.card, state.trumpSuit) === 0 ? lead.player : follow.player;
    var cards = [lead.card, follow.card];
    var pts = card(lead.card).points + card(follow.card).points;
    state.points[w] += pts;
    state.captured[w].push(lead.card, follow.card);
    var trick = {
      number: state.trickNumber, leader: lead.player,
      plays: state.table.slice(), winner: w, points: pts
    };
    state.history.push(trick);
    state.table = [];
    var isLast = state.trickNumber === TRICKS;
    events.push({ type: 'trickWon', player: w, points: pts, cards: cards, trickNumber: trick.number, last: isLast });
    var carichi = cards.filter(function (id) { return card(id).isCarico; });
    if (carichi.length) {
      // A carico taken: "from" is who played each carico
      events.push({
        type: 'carico', player: w, cards: carichi,
        from: trick.plays.filter(function (p) { return card(p.card).isCarico; }).map(function (p) { return p.player; }),
        points: pts
      });
    }

    // Winner draws first, then loser
    if (state.deck.length > 0) {
      var order = [w, 1 - w];
      for (var k = 0; k < 2; k++) {
        var c = state.deck.shift();
        state.hands[order[k]].push(c);
        var isTrump = c === state.trumpCard;
        events.push({ type: 'cardDrawn', player: order[k], card: c, isTrumpCard: isTrump, deckCount: state.deck.length });
        if (isTrump) {
          state.trumpHolder = order[k];
          events.push({ type: 'trumpDrawn', player: order[k], card: c });
        }
      }
      if (state.deck.length === 0) events.push({ type: 'deckEmpty' });
    }

    res.trickComplete = true;
    res.trickWinner = w;
    res.trickPoints = pts;

    if (isLast) {
      state.over = true;
      state.turn = null;
      var sc = score(state);
      events.push({ type: 'gameOver', points: sc.points, winner: sc.winner, draw: sc.draw });
      res.gameOver = true;
      res.nextTurn = null;
      return res;
    }
    state.trickNumber++;
    state.leader = w;
    state.turn = w;
    if (state.trickNumber === TRICKS) events.push({ type: 'lastTrick', trickNumber: TRICKS });
    res.nextTurn = w;
    return res;
  }

  // What a player legitimately knows. Never exposes the opponent hand or deck order.
  function observe(state, player) {
    var opp = 1 - player;
    var played = [];
    state.history.forEach(function (t) { t.plays.forEach(function (p) { played.push(p.card); }); });
    var trumpInDeck = state.deck.length > 0;
    return {
      player: player,
      opponent: opp,
      hand: state.hands[player].slice(),
      trumpCard: state.trumpCard,
      trumpSuit: state.trumpSuit,
      trumpInDeck: trumpInDeck,
      deckCount: state.deck.length,
      opponentHandSize: state.hands[opp].length,
      // The face-up trump drawn by the opponent is public until played
      opponentKnownCards: state.trumpHolder === opp ? [state.trumpCard] : [],
      table: state.table.map(function (p) { return { player: p.player, card: p.card }; }),
      leader: state.leader,
      turn: state.turn,
      trickNumber: state.trickNumber,
      myPoints: state.points[player],
      opponentPoints: state.points[opp],
      played: played,
      history: state.history.map(function (t) {
        return { number: t.number, leader: t.leader, plays: t.plays.slice(), winner: t.winner, points: t.points };
      })
    };
  }

  // Cards whose position is hidden from the observer (opponent hand + face-down deck)
  function unseenCards(obs) {
    var known = {};
    obs.hand.forEach(function (id) { known[id] = 1; });
    obs.played.forEach(function (id) { known[id] = 1; });
    obs.table.forEach(function (p) { known[p.card] = 1; });
    obs.opponentKnownCards.forEach(function (id) { known[id] = 1; });
    if (obs.trumpInDeck) known[obs.trumpCard] = 1;
    return CARDS.filter(function (c) { return !known[c.id]; }).map(function (c) { return c.id; });
  }

  return {
    SUITS: SUITS, CARDS: CARDS, TOTAL_POINTS: TOTAL_POINTS, TRICKS: TRICKS,
    POINTS: POINTS, STRENGTH: STRENGTH,
    card: card, mulberry32: mulberry32, shuffle: shuffle,
    trickWinner: trickWinner, createGame: createGame, cloneState: cloneState,
    legalMoves: legalMoves, playCard: playCard, isOver: isOver, score: score,
    observe: observe, unseenCards: unseenCards
  };
}));

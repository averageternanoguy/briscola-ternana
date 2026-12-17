/*
 * Briscola Ternana - synthesized sound effects + optional music (WebAudio, no files).
 * window.BriscolaAudio: unlock(), play(name), setSound(bool), setMusic(bool)
 */
(function () {
  'use strict';
  var ctx = null, master = null, sfxBus = null, musicBus = null, noiseBuf = null;
  var soundOn = true, musicOn = false, musicTimer = null, musicNext = 0, musicStep = 0;

  function ensure() {
    if (ctx) return ctx;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain(); master.gain.value = 0.9;
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    master.connect(comp); comp.connect(ctx.destination);
    sfxBus = ctx.createGain(); sfxBus.gain.value = soundOn ? 1 : 0; sfxBus.connect(master);
    musicBus = ctx.createGain(); musicBus.gain.value = 0; musicBus.connect(master);
    // 1 s of white noise, reused by every noisy sound
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  // Must be called from a user gesture (first tap) on iOS/Chrome.
  function unlock() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
    // play a silent buffer: required by older iOS Safari
    var b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.start(0);
    if (musicOn) startMusic();
  }

  function ready() { return ctx && ctx.state === 'running'; }

  function noise(t, dur, opts) {
    var src = ctx.createBufferSource(); src.buffer = noiseBuf;
    var f = ctx.createBiquadFilter(); f.type = opts.type || 'bandpass';
    f.frequency.setValueAtTime(opts.f0, t);
    if (opts.f1) f.frequency.exponentialRampToValueAtTime(opts.f1, t + dur);
    f.Q.value = opts.q || 1;
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain || 0.3, t + (opts.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(opts.bus || sfxBus);
    src.start(t, Math.random() * 0.5, dur + 0.05);
  }

  function tone(t, freq, dur, opts) {
    opts = opts || {};
    var o = ctx.createOscillator(); o.type = opts.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t + dur);
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(opts.gain || 0.2, t + (opts.attack || 0.006));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(opts.bus || sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }

  function trophy(t, notes, sparkle) {
    notes.forEach(function (f, i) {
      var last = i === notes.length - 1;
      tone(t + i * 0.085, f, last ? 0.85 : 0.2, { gain: 0.12, type: 'triangle' });
      tone(t + i * 0.085, f * 2, last ? 0.6 : 0.12, { gain: 0.035, type: 'sine' });
    });
    for (var k = 0; k < sparkle * 5; k++) {
      tone(t + 0.25 + k * 0.06 + Math.random() * 0.03, 2400 + Math.random() * 1800, 0.12, { gain: 0.02, type: 'sine' });
    }
  }

  var SOUNDS = {
    // card sliding across the cloth
    slide: function (t) {
      noise(t, 0.16, { f0: 2400, f1: 900, q: 0.8, gain: 0.16, attack: 0.02 });
    },
    // quick flick when lifting/flipping a card
    flick: function (t) {
      noise(t, 0.06, { f0: 4200, f1: 2500, q: 1.4, gain: 0.18, attack: 0.002 });
    },
    // soft thud of a card landing on cloth
    place: function (t) {
      tone(t, 140, 0.09, { to: 70, gain: 0.32, type: 'sine' });
      noise(t, 0.07, { type: 'lowpass', f0: 1400, f1: 300, q: 0.7, gain: 0.22, attack: 0.002 });
    },
    // riffle shuffle: a burst of tiny flicks
    shuffle: function (t) {
      for (var i = 0; i < 18; i++) {
        var tt = t + i * 0.028 + Math.random() * 0.01;
        noise(tt, 0.035, { f0: 3000 + Math.random() * 2000, q: 2, gain: 0.08 + Math.random() * 0.05, attack: 0.002 });
      }
      noise(t + 0.55, 0.12, { type: 'lowpass', f0: 1200, f1: 400, gain: 0.2 });
    },
    tick: function (t) {
      tone(t, 1320, 0.05, { gain: 0.07, type: 'triangle' });
    },
    count: function (t) {
      tone(t, 880, 0.08, { gain: 0.08, type: 'triangle' });
      tone(t, 1760, 0.06, { gain: 0.03, type: 'sine' });
    },
    tap: function (t) {
      tone(t, 520, 0.05, { to: 380, gain: 0.08, type: 'triangle' });
    },
    glow: function (t) {
      tone(t, 1568, 0.25, { gain: 0.035, type: 'sine', attack: 0.01 });
      tone(t + 0.04, 2093, 0.22, { gain: 0.025, type: 'sine', attack: 0.01 });
    },
    win: function (t) {
      var notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
      var times = [0, 0.11, 0.22, 0.33, 0.5, 0.6];
      notes.forEach(function (f, i) {
        tone(t + times[i], f, i === notes.length - 1 ? 0.9 : 0.22, { gain: 0.16, type: 'triangle' });
        tone(t + times[i], f * 2, 0.18, { gain: 0.04, type: 'sine' });
      });
      tone(t + 0.6, 523.25, 0.9, { gain: 0.08, type: 'triangle' });
      tone(t + 0.6, 659.25, 0.9, { gain: 0.07, type: 'triangle' });
    },
    lose: function (t) {
      var notes = [392, 349.23, 311.13, 261.63];
      notes.forEach(function (f, i) {
        tone(t + i * 0.24, f, i === 3 ? 0.9 : 0.3, { gain: 0.13, type: 'triangle', attack: 0.02 });
      });
      tone(t + 0.72, 130.81, 0.9, { gain: 0.08, type: 'sine' });
    },
    // trophy unlocked: one chime per rarity, richer as it gets rarer
    t_normale: function (t) { trophy(t, [783.99, 1046.5], 0); },
    t_raro: function (t) { trophy(t, [659.25, 987.77, 1318.5], 0); },
    t_superraro: function (t) { trophy(t, [587.33, 880, 1174.66, 1760], 1); },
    t_epico: function (t) { trophy(t, [523.25, 783.99, 1046.5, 1318.5, 1567.98], 2); },
    t_leggendario: function (t) {
      trophy(t, [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093], 3);
      [523.25, 659.25, 783.99].forEach(function (f) { tone(t + 0.62, f, 1.6, { gain: 0.06, type: 'triangle', attack: 0.04 }); });
    },
    draw: function (t) {
      tone(t, 523.25, 0.3, { gain: 0.12, type: 'triangle' });
      tone(t + 0.18, 659.25, 0.5, { gain: 0.12, type: 'triangle' });
    }
  };

  function play(name, delay) {
    if (!soundOn || !ready() || !SOUNDS[name]) return;
    try { SOUNDS[name](ctx.currentTime + 0.005 + (delay || 0)); } catch (e) { /* ignore */ }
  }

  // ---- gentle procedural music: plucked mandolin-like arpeggios (off by default) ----
  var PROG = [
    [196.0, 246.94, 293.66, 392.0],   // G
    [261.63, 329.63, 392.0, 523.25],  // C
    [293.66, 369.99, 440.0, 587.33],  // D
    [196.0, 246.94, 293.66, 392.0]    // G
  ];
  var PATTERN = [0, 2, 1, 3, 2, 1];   // 6/8 feel
  function pluck(t, f, g) {
    tone(t, f, 0.45, { gain: g, type: 'triangle', attack: 0.004, bus: musicBus });
    tone(t, f * 2, 0.18, { gain: g * 0.25, type: 'sine', attack: 0.002, bus: musicBus });
  }
  function scheduleMusic() {
    var stepDur = 0.2;
    while (musicNext < ctx.currentTime + 0.3) {
      var bar = Math.floor(musicStep / 12) % PROG.length;
      var chord = PROG[bar];
      var i = musicStep % 12;
      pluck(musicNext, chord[PATTERN[i % 6]], i % 6 === 0 ? 0.09 : 0.055);
      if (i === 0) tone(musicNext, chord[0] / 2, 1.2, { gain: 0.07, type: 'sine', bus: musicBus });
      musicStep++;
      musicNext += stepDur;
    }
  }
  function startMusic() {
    if (!ready() || musicTimer) return;
    musicBus.gain.cancelScheduledValues(ctx.currentTime);
    musicBus.gain.setTargetAtTime(0.55, ctx.currentTime, 0.4);
    musicNext = ctx.currentTime + 0.1;
    musicTimer = setInterval(scheduleMusic, 100);
  }
  function stopMusic() {
    if (!musicTimer) return;
    clearInterval(musicTimer); musicTimer = null;
    if (ctx) musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
  }

  window.BriscolaAudio = {
    unlock: unlock,
    play: play,
    setSound: function (on) { soundOn = !!on; if (sfxBus) sfxBus.gain.value = on ? 1 : 0; },
    setMusic: function (on) { musicOn = !!on; if (on) { if (ready()) startMusic(); } else stopMusic(); },
    get sound() { return soundOn; },
    get music() { return musicOn; }
  };
})();

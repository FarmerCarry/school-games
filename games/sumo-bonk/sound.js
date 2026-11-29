/* Sumo Bonk — synthesized sound effects (WebAudio only). No background music: every sound is a
 * one-shot caused by a move or a match event. */
(function () {
  'use strict';
  var A = Kit.audio;
  var enabled = true;
  // Own tiny synth (same options as Kit.audio.tone/noise) so sounds stay soft: square/saw
  // tones pass a low-pass filter (no fizzy buzz), noise fades in over 3 ms (no click) and
  // loops its buffer so long bursts (the crowd cheer) never cut off abruptly.
  var noiseBuf = null;
  var TYPES = { s: 'sine', t: 'triangle', q: 'square', w: 'sawtooth' };
  function T(freq, to, ty, dur, vol, delay) {
    var ctx = A.ctx;
    if (!enabled || !ctx || A.muted) return;
    var t0 = ctx.currentTime + (delay || 0), d = dur || 0.12, v = vol == null ? 0.3 : vol;
    var type = TYPES[ty] || ty || 'square';
    var osc = ctx.createOscillator(), g = ctx.createGain(), node = osc;
    osc.type = type;
    osc.frequency.setValueAtTime(freq || 440, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + d);
    if (type === 'square' || type === 'sawtooth') {
      var f = ctx.createBiquadFilter();
      f.type = 'lowpass'; f.Q.value = 0.6;
      f.frequency.value = Math.min(5000, Math.max(freq || 440, to || 0) * 3.5);
      osc.connect(f); node = f;
    }
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    node.connect(g); g.connect(A.master);
    osc.start(t0); osc.stop(t0 + d + 0.03);
  }
  function N(dur, vol, filter, to, delay, atk) {
    var ctx = A.ctx;
    if (!enabled || !ctx || A.muted) return;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      var dd = noiseBuf.getChannelData(0);
      for (var i = 0; i < dd.length; i++) dd[i] = Math.random() * 2 - 1;
    }
    var t0 = ctx.currentTime + (delay || 0), d = dur || 0.25, v = vol == null ? 0.3 : vol;
    var src = ctx.createBufferSource(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    src.buffer = noiseBuf; src.loop = true;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(filter || 4000, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + d);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + (atk || 0.003));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
    src.connect(f); f.connect(g); g.connect(A.master);
    src.start(t0, Math.random() * 0.5); src.stop(t0 + d + 0.03);
  }
  function rnd(a, b) { return a + Math.random() * (b - a); }

  var SFX = {
    setEnabled: function (v) { enabled = !!v; },
    jump: function () { T(200, 560, 's', 0.17, 0.32); T(420, 900, 't', 0.1, 0.07, 0.02); },
    superJump: function () { T(150, 760, 's', 0.3, 0.34); T(300, 1200, 't', 0.22, 0.08); },
    hup: function () { T(250, 170, 'q', 0.06, 0.08); },
    dash: function () { N(0.24, 0.2, 3200, 500); T(110, 230, 'w', 0.14, 0.06); },
    dive: function () { T(1250, 360, 's', 0.28, 0.12); N(0.2, 0.1, 2200, 600); },
    bonk: function (power) {
      var p = Math.min(2, power || 1), r = rnd(0.9, 1.15) / (0.75 + p * 0.25);
      T(880 * r, 240 * r, 'q', 0.12, 0.16);
      T(170, 48, 's', 0.26, 0.55);
      N(0.16, 0.32, 2600, 280);
      T(1600 * r, 2400 * r, 't', 0.08, 0.05, 0.05);
    },
    clash: function () {
      T(150, 420, 's', 0.4, 0.38); T(157, 440, 's', 0.4, 0.2, 0.015);
      T(160, 45, 's', 0.25, 0.5); N(0.2, 0.28, 1800, 200);
    },
    stomp: function () { T(520, 140, 'q', 0.1, 0.14); T(220, 620, 's', 0.22, 0.3, 0.05); },
    boing: function () { T(130, 300, 's', 0.2, 0.26); },
    tramp: function () { T(110, 380, 's', 0.26, 0.3); T(220, 520, 't', 0.16, 0.06); },
    land: function (v) { var vol = Math.min(0.45, 0.12 + (v || 400) / 2600); T(125, 52, 's', 0.13, vol); N(0.08, vol * 0.3, 700); },
    slamLand: function () { T(100, 38, 's', 0.35, 0.6); N(0.3, 0.35, 900, 120); },
    teeter: function () { T(620, 720, 't', 0.07, 0.07); T(720, 560, 't', 0.08, 0.07, 0.08); },
    fall: function () { T(1300, 260, 's', 0.75, 0.13); },
    splash: function () {
      N(0.55, 0.42, 3200, 180);
      for (var i = 0; i < 5; i++) T(rnd(500, 900), rnd(1100, 1600), 's', 0.06, 0.08, 0.12 + i * rnd(0.05, 0.09));
    },
    ready: function () { T(130, 58, 's', 0.3, 0.5); N(0.05, 0.14, 1400); },
    go: function () {
      T(110, 46, 's', 0.35, 0.55); T(392, 0, 't', 0.4, 0.18);
      T(523, 0, 't', 0.45, 0.14, 0.04); N(0.12, 0.18, 3000, 800);
    },
    point: function () { [659, 784, 1047].forEach(function (f, i) { T(f, 0, 't', 0.14, 0.28, i * 0.08); }); },
    draw: function () { T(400, 300, 't', 0.25, 0.2); T(400, 300, 't', 0.25, 0.2, 0.25); },
    matchWin: function () {
      [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { T(f, 0, 't', i === 6 ? 0.5 : 0.15, 0.3, i * 0.11); T(f / 2, 0, 'q', 0.12, 0.05, i * 0.11); });
    },
    matchLose: function () {
      [[392, 370], [370, 349], [349, 330], [330, 247]].forEach(function (n, i) { T(n[0], n[1], 't', i === 3 ? 0.7 : 0.26, 0.28, i * 0.3); });
    },
    cheer: function (big) {
      N(big ? 1.4 : 0.8, big ? 0.15 : 0.09, 1800, 600, 0, 0.12);
      for (var i = 0; i < (big ? 10 : 5); i++) N(0.03, 0.09, 3200, 0, rnd(0.05, big ? 1.0 : 0.6));
    },
    ooh: function () { T(330, 250, 't', 0.5, 0.1); T(415, 320, 't', 0.5, 0.07); },
    siren: function () { T(600, 950, 'q', 0.2, 0.08); T(600, 950, 'q', 0.2, 0.08, 0.25); },
    wind: function () { N(1.0, 0.12, 900, 300); },
    click: function () { T(720, 0, 'q', 0.04, 0.1); },
    tick: function () { T(980, 1300, 'q', 0.04, 0.08); },
    locked: function () { T(160, 0, 'q', 0.1, 0.12); T(120, 0, 'q', 0.12, 0.12, 0.1); },
    unlock: function () { [784, 988, 1175, 1568, 1976].forEach(function (f, i) { T(f, 0, 'q', 0.09, 0.12, i * 0.07); }); },
    star: function (i) { T(900 + (i || 0) * 60, 0, 'q', 0.05, 0.08); },
    pause: function () { T(520, 390, 't', 0.12, 0.18); }
  };

  window.SBSound = SFX;
})();

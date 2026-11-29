/* Paint Tanks — synthesized sound effects (WebAudio via Kit.audio). */
(function () {
  'use strict';
  var A = Kit.audio, S = { enabled: true }, lastT = {}, noiseBuf = null;
  var WAVE = { s: 'sine', t: 'triangle', q: 'square', w: 'sawtooth' };
  function gate(n, g) { var t = performance.now(); if (lastT[n] && t - lastT[n] < g) return false; lastT[n] = t; return true; }
  function env(ctx, node, t0, dur, vol, at) {
    var g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    node.connect(g); g.connect(A.master);
  }
  function tn(f, to, tp, d, v, dl, at) {
    var ctx = A.ctx; if (!S.enabled || !ctx || A.muted) return;
    var t0 = ctx.currentTime + (dl || 0), dur = d || 0.12, type = WAVE[tp] || tp || 'square';
    var o = ctx.createOscillator(), node = o;
    o.type = type; o.frequency.setValueAtTime(f || 440, t0);
    if (to) o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t0 + dur);
    if (type === 'square' || type === 'sawtooth') {
      var fl = ctx.createBiquadFilter(); fl.type = 'lowpass'; fl.Q.value = 0.6;
      fl.frequency.value = Math.min(5000, Math.max(f || 440, to || 0) * 3.5);
      o.connect(fl); node = fl;
    }
    env(ctx, node, t0, dur, v == null ? 0.3 : v, at || 0.005);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  function ns(d, v, flt, to, dl) {
    var ctx = A.ctx; if (!S.enabled || !ctx || A.muted) return;
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      for (var arr = noiseBuf.getChannelData(0), i = 0; i < arr.length; i++) arr[i] = Math.random() * 2 - 1;
    }
    var t0 = ctx.currentTime + (dl || 0), dur = d || 0.25;
    var src = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    src.buffer = noiseBuf; src.loop = true; f.type = 'lowpass'; f.frequency.setValueAtTime(flt || 4000, t0);
    if (to) f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t0 + dur);
    env(ctx, f, t0, dur, v == null ? 0.3 : v, 0.003);
    src.connect(f); src.start(t0, Math.random() * 0.5); src.stop(t0 + dur + 0.03);
  }
  function seq(arr, tp, d, v, step) { arr.forEach(function (f, i) { tn(f, 0, tp, d, v, i * step); }); }
  var CUES = {
    giant: [[260, 70, 't', 0.28, 0.35], [0, 0.2, 0.2, 900, 150]],
    boom: [[0, 0.45, 0.5, 1600, 90], [180, 42, 'w', 0.34, 0.28], [420, 110, 't', 0.2, 0.18, 0.04]],
    splat: [[0, 0.4, 0.45, 2400, 180], [240, 55, 'w', 0.28, 0.18], [1300, 700, 's', 0.05, 0.12, 0.12], [1100, 600, 's', 0.05, 0.1, 0.2]],
    oops: [[440, 400, 't', 0.18, 0.2, 0.3], [370, 250, 't', 0.35, 0.2, 0.5]],
    shield: [[300, 1000, 't', 0.2, 0.28], [1200, 1800, 's', 0.12, 0.12, 0.08]],
    speed: [[0, 0.3, 0.18, 1200, 5000], [300, 1200, 'w', 0.25, 0.08]],
    beep: [[660, 0, 'q', 0.09, 0.14]],
    go: [[880, 0, 'q', 0.1, 0.14], [1320, 0, 'q', 0.22, 0.14, 0.09]],
    roundDraw: [[400, 300, 't', 0.2, 0.2], [400, 300, 't', 0.2, 0.2, 0.22]],
    point: [[988, 0, 'q', 0.06, 0.14], [1480, 0, 'q', 0.14, 0.14, 0.06]],
    click: [[660, 0, 'q', 0.05, 0.12]],
    buy: [[988, 0, 'q', 0.07, 0.16], [1319, 0, 'q', 0.2, 0.16, 0.07]],
    nope: [[200, 150, 'q', 0.15, 0.14]]
  };
  Object.keys(CUES).forEach(function (k) {
    S[k] = function () { CUES[k].forEach(function (c) { c[0] ? tn(c[0], c[1], c[2], c[3], c[4], c[5]) : ns(c[1], c[2], c[3], c[4], c[5]); }); };
  });

  S.fire = function (p) { if (!gate('f', 30)) return; p = p || 1; tn(620 * p, 240 * p, 's', 0.09, 0.28); ns(0.06, 0.12, 2600, 800); };
  S.bounce = function (n) { if (gate('b', 45)) tn(420 + n * 70, 300 + n * 40, 't', 0.06, 0.12); };
  S.boing = function () { if (!gate('g', 80)) return; tn(260, 680, 's', 0.13, 0.24); tn(520, 360, 't', 0.1, 0.14, 0.07); };
  S.pop = function () { if (gate('p', 60)) tn(900, 1500, 's', 0.05, 0.1); };
  S.pickup = function () { seq([660, 880, 1100, 1320], 'q', 0.07, 0.12, 0.045); };
  S.crate = function () { if (gate('c', 100)) tn(300, 900, 's', 0.12, 0.18); };
  S.roundWin = function () { seq([523, 659, 784, 1047], 't', 0.14, 0.26, 0.08); };
  S.fanfare = function () {
    var n = [523, 523, 523, 659, 784, 659, 784, 1047], d = [0, 0.12, 0.24, 0.36, 0.52, 0.72, 0.84, 1.0];
    n.forEach(function (f, i) { tn(f, 0, 'q', i === 7 ? 0.5 : 0.12, 0.14, d[i]); tn(f / 2, 0, 't', 0.14, 0.2, d[i]); });
  };
  S.lose = function () { seq([392, 330, 262, 196], 't', 0.22, 0.26, 0.15); };
  S.coin = function () { if (gate('o', 85)) tn(1568 + Math.random() * 120, 0, 't', 0.06, 0.07); };
  S.hover = function () { if (gate('h', 60)) tn(880, 0, 's', 0.03, 0.05); };
  S.star = function (i) { tn(880 + i * 220, 0, 'q', 0.12, 0.14); tn(1320 + i * 330, 0, 's', 0.2, 0.12, 0.05); };
  window.TS_SND = S;
})();

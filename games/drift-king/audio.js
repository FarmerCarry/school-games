/*
 * Drift King — sound: engine hum, tyre screech and effects (no background music).
 * Everything is synthesised with WebAudio through Kit.audio (shared master gain,
 * so the mute button silences all of it). The engine runs only while driving.
 */
(function (root) {
  'use strict';
  var DK = root.DK || (root.DK = {});
  var A = Kit.audio;
  var S = DK.snd = {};

  var eng = null;       // engine nodes
  var scr = null;       // screech nodes
  var fading = [];      // subgraphs currently fading out

  function ctx() { return A.ctx; }
  function disc(nodes) {
    for (var i = 0; i < nodes.length; i++) {
      try { nodes[i].disconnect(); } catch (e) { /* ignore */ }
    }
  }
  function killFading(t) {
    for (var i = 0; i < fading.length; i++) {
      var f = fading[i];
      f.src.onended = null;
      for (var j = 0; j < f.stops.length; j++) {
        try { f.stops[j].stop(t); } catch (e) { /* ignore */ }
      }
      disc(f.nodes);
    }
    fading.length = 0;
  }
  function stopSub(obj, stops, t, tau, dur, now, running) {
    var rec = { src: stops[0], stops: stops, nodes: obj.nodes };
    var end = function () {
      rec.src.onended = null;
      var i = fading.indexOf(rec);
      if (i >= 0) fading.splice(i, 1);
      disc(rec.nodes);
    };
    try {
      rec.src.onended = end;
      fading.push(rec);
      obj.g.gain.setTargetAtTime(0.0001, t, tau);
      var stopAt = t + (now ? 0 : dur);
      for (var i = 0; i < stops.length; i++) stops[i].stop(stopAt);
      if (!running || now) end();
    } catch (e) { end(); }
  }

  function noiseBuffer(c) {
    var b = c.createBuffer(1, c.sampleRate, c.sampleRate);
    var d = b.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  // Engine: a mellow sawtooth + triangle sub through a soft low-pass (a purr, not a buzz).
  // Tyre squeal: a TONAL "eeee" (triangle, ~800-1300 Hz) with a slow wobble and a fast rubbery
  // flutter, band-limited so it never gets shrill, plus just a touch of low grit.
  S.startEngine = function (pitch) {
    var c = ctx();
    if (!c || !A.master) return;
    S.stopEngine(true);
    try {
      var o1 = c.createOscillator(), o2 = c.createOscillator();
      var f = c.createBiquadFilter(), g = c.createGain(), m2 = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'triangle';
      f.type = 'lowpass'; f.frequency.value = 480; f.Q.value = 0.9;
      m2.gain.value = 0.8;
      g.gain.value = 0.0001;
      o1.connect(f); o2.connect(m2); m2.connect(f); f.connect(g); g.connect(A.master);
      o1.start(); o2.start();
      g.gain.setTargetAtTime(0.05, c.currentTime, 0.2);
      // squeal
      var so = c.createOscillator(), wob = c.createOscillator(), flt = c.createOscillator();
      var wg = c.createGain(), fg = c.createGain(), bp = c.createBiquadFilter(), lp = c.createBiquadFilter(), g2 = c.createGain();
      so.type = 'triangle'; so.frequency.value = 900;
      wob.type = 'sine'; wob.frequency.value = 5.5; wg.gain.value = 22;
      flt.type = 'sine'; flt.frequency.value = 31; fg.gain.value = 14;
      wob.connect(wg); wg.connect(so.frequency); flt.connect(fg); fg.connect(so.frequency);
      bp.type = 'bandpass'; bp.frequency.value = 1000; bp.Q.value = 1.2;
      lp.type = 'lowpass'; lp.frequency.value = 2600; lp.Q.value = 0.5;
      g2.gain.value = 0;
      so.connect(bp); bp.connect(lp); lp.connect(g2);
      // grit: noise low-passed well below the hiss range, very quiet
      var src = c.createBufferSource();
      if (S._nbCtx !== c) { S._nb = noiseBuffer(c); S._nbCtx = c; }
      src.buffer = S._nb; src.loop = true;
      var nf = c.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.value = 900; nf.Q.value = 0.3;
      var ng = c.createGain(); ng.gain.value = 0.12;
      src.connect(nf); nf.connect(ng); ng.connect(g2);
      g2.connect(A.master);
      so.start(); wob.start(); flt.start(); src.start();
      eng = { o1: o1, o2: o2, f: f, g: g, nodes: [o1, o2, m2, f, g], pitch: pitch || 1 };
      scr = { so: so, wob: wob, flt: flt, src: src, bp: bp, g: g2, nodes: [so, wob, flt, wg, fg, bp, lp, src, nf, ng, g2], on: 0 };
    } catch (e) { eng = null; scr = null; }
  };

  S.updateEngine = function (speed, slip, air) {
    var c = ctx();
    if (!c || !eng) return;
    var t = c.currentTime;
    var sl = Math.abs(slip);
    var base = (52 + speed * 6.5 + sl * 26 + (air ? 30 : 0)) * eng.pitch;
    eng.o1.frequency.setTargetAtTime(base, t, 0.06);
    eng.o2.frequency.setTargetAtTime(base * 0.5, t, 0.06);
    eng.f.frequency.setTargetAtTime(360 + speed * 38 + sl * 250, t, 0.1);
    var k = air ? 0 : Math.max(0, Math.min(1, (sl - 0.12) * 2.2));
    // fade in a little slower than it fades out, so short wiggles don't "chirp"
    scr.g.gain.setTargetAtTime(k * 0.06, t, k > scr.on ? 0.06 : 0.05);
    scr.on = k;
    var sf = 820 + sl * 420 + speed * 12;
    scr.so.frequency.setTargetAtTime(sf, t, 0.08);
    scr.bp.frequency.setTargetAtTime(sf * 1.1, t, 0.08);
  };

  S.stopEngine = function (now) {
    var c = ctx();
    if (!c) return;
    var t = c.currentTime, running = c.state === 'running';
    if (now || !running) killFading(t);
    if (eng) {
      var e = eng; eng = null;
      stopSub(e, [e.o1, e.o2], t, now ? 0.01 : 0.15, 0.6, now, running);
    }
    if (scr) {
      var s = scr; scr = null;
      stopSub(s, [s.src, s.so, s.wob, s.flt], t, 0.02, 0.2, now, running);
    }
  };

  if (root.addEventListener) root.addEventListener('pagehide', function () { S.stopEngine(true); });

  /* ----------------------------------------------------------- effects */
  function tn(f, d, v, dl, ty, to) {
    var o = { freq: f, type: ty || 'triangle', dur: d, vol: v };
    if (dl) o.delay = dl;
    if (to) o.to = to;
    A.tone(o);
  }
  function seq(fs, d, v, step, ty, mul) {
    for (var i = 0; i < fs.length; i++) tn(fs[i] * (mul || 1), d, v, i * step, ty);
  }
  S.coin = function (streak) {
    var k = Math.pow(2, Math.min(streak, 12) / 24);
    tn(988 * k, 0.06, 0.13, 0, 'square');
    tn(1480 * k, 0.14, 0.13, 0.055, 'square');
  };
  S.gem = function () { seq([1047, 1319, 1568, 2093], 0.12, 0.2, 0.04); };
  S.perfect = function (combo) {
    var b = 523 * Math.pow(2, Math.min(combo - 1, 10) / 12);
    tn(b, 0.1, 0.25); tn(b * 1.26, 0.1, 0.25, 0.06); tn(b * 1.5, 0.18, 0.25, 0.12);
    if (combo >= 5) tn(b * 2, 0.25, 0.18, 0.18, 'sine');
  };
  S.turbo = function (tier) {
    seq([1, 1.25, 1.5, 1.875, 2.25], 0.16, 0.18, 0.05, 'triangle', tier > 1 ? 659 : 523);
    A.noise({ dur: 0.28, vol: 0.12, filter: 1400, to: 4200 });
  };
  S.close = function () { tn(300, 0.2, 0.2, 0, 'sine', 900); };
  S.jump = function () { A.noise({ dur: 0.35, vol: 0.18, filter: 2500, to: 600 }); tn(220, 0.3, 0.2, 0, 'triangle', 660); };
  S.land = function () { tn(140, 0.15, 0.35, 0, 'triangle', 60); A.noise({ dur: 0.15, vol: 0.2, filter: 900, to: 200 }); };
  S.fall = function () { tn(900, 1.1, 0.22, 0, 'sine', 180); tn(180, 0.12, 0.12, 0, 'square', 90); };
  S.poof = function () { A.noise({ dur: 0.5, vol: 0.28, filter: 1400, to: 120 }); tn(200, 0.3, 0.2, 0, 'sine', 80); };
  S.zone = function () { seq([659, 784, 988, 1319], 0.22, 0.2, 0.09); };
  S.click = function () { tn(700, 0.04, 0.12, 0, 'square'); tn(1050, 0.05, 0.1, 0.035, 'square'); };
  S.buy = function () { Kit.sfx.power(); tn(1568, 0.3, 0.2, 0.26); };
  S.deny = function () { tn(200, 0.1, 0.14, 0, 'square'); tn(150, 0.14, 0.14, 0.1, 'square'); };
  S.best = function () {
    var fs = [523, 659, 784, 1047, 1319, 1568];
    seq(fs, 0.14, 0.12, 0.08, 'square'); seq(fs, 0.14, 0.2, 0.08, 'triangle', 0.5);
  };
  S.gift = function () { A.noise({ dur: 0.3, vol: 0.25, filter: 3000, to: 500 }); Kit.sfx.win(); };
  S.mission = function () { seq([784, 1047, 1319], 0.1, 0.12, 0.07, 'square'); };
  S.start = function () { tn(330, 0.15, 0.14, 0, 'square', 660); tn(660, 0.15, 0.12, 0.12, 'square', 990); };
  S.flick = function () { tn(180, 0.05, 0.12, 0, 'triangle', 120); };
})(typeof window !== 'undefined' ? window : globalThis);

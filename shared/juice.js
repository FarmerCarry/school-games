/*
 * Juice — procedural sound effects for games and the portal (docs/ARCHITECTURE.md "Juice").
 * Plain script (no modules). A game loads it after kit.js and gets Kit.juice; the
 * portal loads it before js/site.js and gets window.Juice.
 *
 *   J.tap()  J.select()  J.back()  J.toggle(on)  J.error()  J.hover() (very soft)
 *   J.streak(n)      pluck climbing a pentatonic ladder with the combo count n = 1, 2, 3…
 *   J.impact(power)  0..1: click + noise burst + pitched thump
 *   J.chime(level)   1..3: bell partials, sparkle at higher levels
 *   J.coin(n)        n = 1..5 climbs the same ladder for quick pickups
 *   J.pop(size)  J.whoosh(speed)  J.jump(h)  J.land(power)   (0..1)
 *   J.star(i)        1..3: ascending star award
 *   J.levelUp()  J.fail()  J.countdown(i)   (3, 2, 1 beep; 0 is "go")
 *   J.setQuiet(on)   an extra quiet switch: no sound at all while on
 *
 * Games play through the Kit audio graph: Kit creates Kit.audio.ctx on the first key
 * press or click and mute turns Kit.audio.master down. The portal creates its own
 * AudioContext on the first key press or click and follows sg:site:muted, read again at
 * every sound.
 * Nothing plays before a user gesture or while muted (no audio nodes are created then).
 *
 * Every sound is one short one-shot synthesised on the spot: no files, no loops, no
 * music. Voices -> juice bus -> limiter -> master. At most 14 voices sound at once
 * (busy gameplay sounds are skipped when full; UI and reward cues always play), the
 * same sound again within 25 ms is dropped, each play varies its pitch by up to 2 %,
 * and every source stops within 1.5 s of its start. Odd arguments fall back to defaults.
 */
(function () {
  'use strict';
  var W = window, Kit = W.Kit, kit = Kit && Kit.audio;
  if (Kit ? Kit.juice : W.Juice) return;
  var own = null, master = null, up = false, quiet = false, gestured = false, bus = null, buf = null, last = {}, ends = [], mRaw, mVal = false;
  var C, T, P, L, M = Math, rnd = M.random, flr = M.floor; // context, start time, pitch factor and length of the voice being built
  var WAVES = ['sine', 'triangle'], FILTERS = ['lowpass', 'highpass', 'bandpass'];
  var J = {};

  var num = (x, lo = 0, hi = 1, fb = 0.5) => typeof x === 'number' && x === x ? (x < lo ? lo : x > hi ? hi : x) : fb;
  var set = (p, v, t) => p.setValueAtTime(v, t);
  var exp = (p, v, t) => p.exponentialRampToValueAtTime(v, t);
  // The portal's own stored switch: sg:site:muted.
  function siteMuted() {
    try {
      var r = W.localStorage.getItem('sg:site:muted');
      return r === mRaw ? mVal : (mVal = !!JSON.parse(mRaw = r));
    } catch (e) { return mVal = false; }
  }
  var muted = () => quiet || (kit ? kit.muted : siteMuted());

  // Portal only: an own context on the first unmuted gesture, resumed by later ones.
  function unlock(force) {
    gestured = true;
    if (force !== 1 && !own && muted()) return;
    var AC = W.AudioContext || W.webkitAudioContext;
    try {
      if (!own && AC) {
        own = new AC(); master = own.createGain();
        master.gain.value = (up = !muted()) ? 0.5 : 0;
        master.connect(own.destination);
      }
      if (own && own.state === 'suspended') { var p = own.resume(); if (p && p.catch) p.catch(() => { /* a later gesture retries */ }); }
    } catch (e) { own = master = null; }
  }
  // Cut what is still sounding when the portal mutes (another tab, or setQuiet), and
  // turn the master up again at the next sound after the portal's own unmute (which
  // fires no storage event in this page).
  function paint() { if (master) try { master.gain.setTargetAtTime((up = !muted()) ? 0.5 : 0, own.currentTime, 0.015); } catch (e) { /* ignore */ } }
  if (!kit && W.addEventListener) {
    ['pointerdown', 'keydown'].forEach(t => W.addEventListener(t, unlock, true));
    W.addEventListener('storage', e => { if (!e.key || e.key === 'sg:site:muted') paint(); });
  }

  // The context to play in, or null before the first gesture or while muted.
  // The bus, limiter and noise buffer are made once per context.
  function live() {
    if (muted()) return null;
    if (!kit && !own && gestured) unlock(1);
    var c = kit ? kit.ctx : own;
    if (!c) return null;
    if (!up) paint();
    if (!bus || bus.context !== c) {
      var limit = c.createDynamicsCompressor(), n = c.sampleRate, data;
      // Ratio 12, attack 3 ms. A new compressor starts fully turned down and recovers
      // at its release speed, which would swallow the first sounds: release starts at
      // 2 ms and becomes 250 ms once it has settled.
      limit.threshold.value = -6; limit.knee.value = 4;
      set(limit.release, 0.002, c.currentTime); set(limit.release, 0.25, c.currentTime + 0.05);
      bus = c.createGain();
      bus.connect(limit).connect(kit ? kit.master : master);
      buf = c.createBuffer(1, n, n); data = buf.getChannelData(0);
      for (var i = 0; i < n; i++) data[i] = rnd() * 2 - 1;
    }
    return c;
  }

  // Shared envelope: silent start, attack a, exponential fall to -60 dB at len.
  function voice(src, head, d, len, v, a) {
    var g = C.createGain(), t = T + d;
    len = M.min(len, 1.4); L = M.max(L, d + len);
    set(g.gain, 0, t);
    g.gain.linearRampToValueAtTime(v, t + a);
    exp(g.gain, v / 1000, t + len);
    head.connect(g); g.connect(bus);
    // An oscillator ignores the offset; noise starts at a random point of its buffer.
    src.start(t, rnd() * 0.4); src.stop(t + len + 0.02);
  }
  // A frequency f at time t, gliding to `to` over len s (with the voice's pitch factor).
  function sweep(param, f, to, t, len) {
    set(param, f * P, t);
    if (to) exp(param, to * P, t + len);
  }
  // Oscillator wave w (WAVES) at frequency f for len s at peak v, after delay d,
  // gliding to `to` over `glide` s (default len).
  function tone(w, f, len, v, d, to, glide) {
    var o = C.createOscillator();
    o.type = WAVES[w];
    sweep(o.frequency, f, to, T + (d = d || 0), glide || len);
    voice(o, o, d, len, v, 0.003);
  }
  var tones = list => { for (var i = 0; i < list.length; i++) tone(...list[i]); };
  // White noise through filter k (FILTERS) from f, sweeping to `to`; q for the band-pass.
  function noise(k, f, len, v, to, d, q, a) {
    var s = C.createBufferSource(), fl = C.createBiquadFilter();
    s.buffer = buf; fl.type = FILTERS[k];
    if (q) fl.Q.value = q;
    sweep(fl.frequency, f, to, T + (d = d || 0), len);
    s.connect(fl);
    voice(s, fl, d, M.min(len, 0.5), v, a || 0.002);
  }
  // A glockenspiel-like strike: partials of a struck bar, the high ones fading first.
  var bell = (f, d, len, v) => tones([[0, f, len, v, d], [0, f * 2.76, len * 0.4, v * 0.3, d], [0, f * 5.4, len * 0.15, v * 0.12, d]]);
  // Major pentatonic steps above a base note: 0, 2, 4, 7, 9 semitones, then the next octave.
  var ladder = i => 2 ** ((12 * flr(i / 5) + [0, 2, 4, 7, 9][i % 5]) / 12);
  function sparkle(f, d, count) { for (var i = 0; i < count; i++) tone(0, f * ladder(i * 2), 0.12, 0.05, d + i * 0.045); }

  // Low-priority gameplay sounds (skipped when 14 voices are active).
  var LOW_DEFS = {
    tap: () => { tone(0, 1100, 0.07, 0.18, 0, 650, 0.03); noise(1, 2500, 0.012, 0.07); },
    hover: [[0, 1500, 0.04, 0.05, 0, 1700]],
    streak: n => {
      var i = flr(num(n, 1, 13, 1)) - 1, f = 392 * ladder(i);
      tones([[1, f * 1.04, 0.3, 0.26 + i * 0.008, 0, f, 0.015], [0, f * 2, 0.11, 0.09]]);
    },
    impact: power => {
      var p = num(power);
      noise(1, 3000, 0.01, 0.1 + 0.1 * p);
      noise(0, 1500 + 3500 * p, 0.08 + 0.17 * p, 0.14 + 0.16 * p, 200);
      tone(0, 160 + 60 * p, 0.14 + 0.2 * p, 0.22 + 0.2 * p, 0, 45, 0.06 + 0.08 * p);
    },
    coin: n => {
      var r = ladder(flr(num(n, 1, 5, 1)) - 1);
      tones([[1, 988 * r, 0.07, 0.24], [1, 1319 * r, 0.24, 0.26, 0.065], [0, 2638 * r, 0.1, 0.06, 0.065]]);
    },
    pop: size => {
      var s = num(size), f = 500 + 700 * (1 - s);
      tone(0, f, 0.05 + 0.07 * s, 0.36, 0, f * 2.2);
      noise(1, 4000, 0.006, 0.08);
    },
    whoosh: speed => {
      var s = num(speed), len = 0.42 - 0.22 * s;
      noise(2, 300 + 300 * s, len, 0.6, 1800 + 2200 * s, 0, 1.4, len * 0.45);
    },
    jump: h => {
      var s = num(h), len = 0.13 + 0.08 * s;
      tones([[1, 260, len, 0.28, 0, 520 + 360 * s, len * 0.8], [0, 520, len * 0.7, 0.06, 0, 1040 + 720 * s, len * 0.8]]);
    },
    land: power => {
      var p = num(power);
      tone(0, 130, 0.08 + 0.08 * p, 0.25 + 0.2 * p, 0, 50);
      noise(0, 900, 0.06 + 0.04 * p, 0.1 + 0.12 * p, 150);
    }
  };
  // High-priority UI and reward cues (always play even when 14 voices are active).
  var HI_DEFS = {
    select: [[1, 784, 0.1, 0.24], [1, 1175, 0.18, 0.24, 0.06], [0, 2350, 0.1, 0.06, 0.06]],
    back: [[1, 784, 0.09, 0.24], [1, 523, 0.15, 0.24, 0.06]],
    toggle: on => { tone(0, on ? 600 : 900, 0.09, 0.22, 0, on ? 900 : 600, 0.04); noise(1, 3000, 0.01, 0.08); },
    error: [[1, 330, 0.12, 0.24, 0, 315], [1, 262, 0.18, 0.24, 0.13, 245]],
    chime: level => {
      var n = M.round(num(level, 1, 3, 1));
      bell(1047, 0, 0.9, 0.3);
      if (n > 1) bell(1568, 0.08, 0.8, 0.22);
      if (n > 2) { bell(2093, 0.16, 0.7, 0.16); sparkle(2637, 0.22, 4); }
    },
    star: i => {
      var n = M.round(num(i, 1, 3, 1)), f = [1047, 1319, 1568][n - 1];
      tone(1, f * 0.75, 0.3, 0.18, 0, f, 0.035);
      bell(f, 0.03, 0.6, 0.22 + 0.03 * n);
      if (n > 2) sparkle(f * 2, 0.12, 3);
    },
    levelUp: () => {
      [523, 659, 784, 1047, 1319].forEach((f, i) => tone(1, f, 0.18, 0.22, i * 0.055));
      bell(1047, 0.3, 0.9, 0.2);
      bell(1568, 0.3, 0.9, 0.24);
      sparkle(3136, 0.34, 3);
    },
    fail: [[1, 392, 0.18, 0.22, 0, 380], [1, 311, 0.18, 0.22, 0.17, 300], [1, 262, 0.45, 0.24, 0.34, 233, 0.4]],
    countdown: i => tones(num(i, 0, 9, 1) >= 1 ? [[0, 880, 0.13, 0.22], [1, 880, 0.13, 0.09]] : [[1, 1760, 0.36, 0.2], [0, 880, 0.36, 0.16]])
  };

  [LOW_DEFS, HI_DEFS].forEach((defs, hi) => {
    Object.keys(defs).forEach(name => {
      var build = defs[name];
      J[name] = x => {
        var c, now;
        try {
          if (!(c = live())) return;
          now = c.currentTime;
          if (now - last[name] < 0.025) return;
          ends = ends.filter(end => end > now);
          if (ends.length >= 14 && !hi) return;
          last[name] = now; C = c; T = now; P = 1 + (rnd() - 0.5) * 0.04; L = 0;
          if (typeof build === 'function') build(x); else tones(build);
          ends.push(now + L);
        } catch (e) { /* a sound effect never breaks the page */ }
      };
    });
  });
  J.setQuiet = on => { quiet = !!on; paint(); };

  if (Kit) Kit.juice = J; else W.Juice = J;
})();

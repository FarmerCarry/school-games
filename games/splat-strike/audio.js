/*
 * Splat Strike — audio.js
 * Toy-blaster sound effects, all synthesised with WebAudio. No background music: every sound
 * is a one-shot caused by the player or a game event.
 * Chain: voices -> (panner) -> sfx gain -> compressor -> Kit.audio.master (so the shared
 * mute button works). No noise beds: noise is only used in short, filtered bursts.
 */
(function () {
  'use strict';
  var SS = window.SS;
  var A = Kit.audio;

  function ctx() { return (A.ctx && !A.muted && A.ctx.state === 'running') ? A.ctx : null; }
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  var noiseBuf = null;
  function noise(c) {
    if (!noiseBuf) {
      noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
      var d = noiseBuf.getChannelData(0), b0 = 0, b1 = 0;
      // slightly pink noise: softer than white, less hiss
      for (var i = 0; i < d.length; i++) { var w = Math.random() * 2 - 1; b0 = 0.97 * b0 + w * 0.3; b1 = 0.6 * b1 + w * 0.5; d[i] = (b0 + b1) * 0.55; }
    }
    return noiseBuf;
  }
  var bus = null;
  function out(c) {
    if (!bus || bus.c !== c) {
      var comp = c.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.18;
      comp.connect(A.master);
      var sfx = c.createGain(); sfx.gain.value = 1.7; sfx.connect(comp);
      bus = { c: c, comp: comp, sfx: sfx };
    }
    return bus;
  }
  // destination for a sound: straight to the sfx bus, or through a stereo panner
  function dest(c, pan) {
    var b = out(c);
    if (!pan || !c.createStereoPanner) return b.sfx;
    var p = c.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(b.sfx);
    return p;
  }
  var TMAP = { s: 'sine', t: 'triangle', q: 'square' };
  function osc(c, d, t, f, to, dur, vol, ty, lp, att, slide) {
    var s = c.createOscillator(), g = c.createGain(), node = s;
    s.type = TMAP[ty] || ty || 'sine';
    s.frequency.setValueAtTime(f, t);
    if (to) s.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + (slide || dur));
    if (lp) {
      var fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.setValueAtTime(lp, t); fl.Q.value = 0.8;
      s.connect(fl); node = fl;
    }
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol == null ? 0.2 : vol, t + (att || 0.004));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    node.connect(g); g.connect(d);
    s.start(t); s.stop(t + dur + 0.02);
  }
  function nz(c, d, t, bp, freq, to, q, dur, vol) {
    var s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = noise(c);
    f.type = bp ? 'bandpass' : 'lowpass';
    f.frequency.setValueAtTime(freq || 2000, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    f.Q.value = q || 0.9;
    g.gain.value = 0;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol == null ? 0.2 : vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(d);
    s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.02);
  }
  function bell(c, d, t, f, dur, vol) {
    osc(c, d, t, f, 0, dur, vol, 's', 0, 0.002);
    osc(c, d, t, f * 2.01, 0, dur * 0.5, vol * 0.3, 's', 0, 0.002);
    osc(c, d, t, f * 3.0, 0, dur * 0.22, vol * 0.12, 's', 0, 0.002);
  }
  // simple rate limiter per sound key
  var lastAt = {};
  function gate(key, gap, c) { var t = c.currentTime; if (lastAt[key] && t - lastAt[key] < gap) return false; lastAt[key] = t; return true; }
  var live = 0, liveT = 0;
  function budget(c, cost) {
    if (c.currentTime - liveT > 0.1) { liveT = c.currentTime; live = 0; }
    if (live + cost > 26) return false;
    live += cost; return true;
  }
  function withSfx(fn, gKey, gGap) {
    return function (a, b, e, f) {
      var c = ctx(); if (!c || (gKey && !gate(gKey, gGap, c))) return;
      fn(c, out(c).sfx, c.currentTime, a, b, e, f);
    };
  }

  var S = {
    // blaster shots. kind 0 auto, 1 splat shotgun, 2 sniper. vol 0..1, pan -1..1
    fire: function (kind, vol, pan, mine) {
      var c = ctx(); if (!c) return;
      if (!mine && !gate('f' + kind, kind === 0 ? 0.05 : 0.08, c)) return;
      if (!budget(c, mine ? 1 : 3)) return;
      var t = c.currentTime, d = dest(c, pan), v = vol == null ? 1 : vol, j = 1 + (Math.random() - 0.5) * 0.08;
      if (kind === 0) {
        osc(c, d, t, 820 * j, 260, 0.075, 0.2 * v, 't', 2600);
        osc(c, d, t, 180 * j, 90, 0.07, 0.2 * v);
        if (mine) nz(c, d, t, 1, 1500, 0, 1.2, 0.035, 0.09 * v);
      } else if (kind === 1) {
        osc(c, d, t, 230 * j, 62, 0.2, 0.34 * v);
        osc(c, d, t, 520 * j, 150, 0.12, 0.14 * v, 't', 1800);
        nz(c, d, t, 1, 900, 300, 0.8, 0.16, 0.2 * v);
      } else {
        osc(c, d, t, 1500 * j, 180, 0.24, 0.16 * v, 't', 3000);
        osc(c, d, t, 300 * j, 70, 0.18, 0.28 * v);
        nz(c, d, t, 1, 1800, 500, 1, 0.1, 0.1 * v);
        if (mine) osc(c, d, t + 0.05, 2400, 900, 0.18, 0.03);
      }
    },
    empty: withSfx(function (c, d, t) { osc(c, d, t, 1400, 0, 0.03, 0.08, 't'); osc(c, d, t + 0.05, 900, 0, 0.03, 0.06, 't'); }, 'empty', 0.2),
    hitTick: withSfx(function (c, d, t, head) {
      osc(c, d, t, 1900, 1450, 0.048, 0.22, 't');
      osc(c, d, t, 3300, 2900, 0.026, 0.07);
      if (head) { bell(c, d, t + 0.01, 1760, 0.22, 0.12); bell(c, d, t + 0.06, 2637, 0.2, 0.06); }
    }, 'tick', 0.03),
    squelch: function (vol, pan) {
      var c = ctx(); if (!c || !gate('sq', 0.04, c) || !budget(c, 2)) return;
      var t = c.currentTime, d = dest(c, pan), v = vol == null ? 1 : vol;
      nz(c, d, t, 1, 700, 240, 2.2, 0.1, 0.3 * v);
      osc(c, d, t, 320, 120, 0.08, 0.2 * v);
    },
    wallSplat: function (vol, pan) {
      var c = ctx(); if (!c || !gate('ws', 0.06, c) || !budget(c, 1)) return;
      nz(c, dest(c, pan), c.currentTime, 0, 900, 200, 0, 0.07, 0.09 * (vol == null ? 1 : vol));
    },
    pop: function (vol, pan) {
      var c = ctx(); if (!c || !budget(c, 4)) return;
      var t = c.currentTime, d = dest(c, pan), v = vol == null ? 1 : vol;
      osc(c, d, t, 420, 1250, 0.09, 0.28 * v, 's', 0, 0, 0.07);
      nz(c, d, t + 0.02, 0, 1600, 250, 0, 0.22, 0.2 * v);
      osc(c, d, t + 0.03, 140, 50, 0.2, 0.25 * v);
      for (var i = 0; i < 3; i++) osc(c, d, t + 0.08 + i * 0.045, mtof(84 + [0, 4, 7][i]), 0, 0.08, 0.05 * v, 't');
    },
    confirm: withSfx(function (c, d, t, n) {
      var base = 76 + Math.min(4, (n || 1) - 1) * 2;
      bell(c, d, t + 0.04, mtof(base), 0.18, 0.12);
      bell(c, d, t + 0.1, mtof(base + 4), 0.18, 0.11);
      bell(c, d, t + 0.16, mtof(base + 7), 0.3, 0.12);
    }),
    hurt: withSfx(function (c, d, t, vol) {
      var v = vol == null ? 1 : vol;
      osc(c, d, t, 200, 80, 0.12, 0.3 * v); nz(c, d, t, 0, 700, 150, 0, 0.1, 0.18 * v);
    }, 'hurt', 0.07),
    splatted: withSfx(function (c, d, t) {
      osc(c, d, t, 600, 90, 0.5, 0.2, 't', 1500); nz(c, d, t, 0, 1400, 120, 0, 0.4, 0.25);
      [67, 64, 60].forEach(function (n, i) { osc(c, d, t + 0.25 + i * 0.12, mtof(n), 0, 0.18, 0.09, 't'); });
    }),
    step: function (surface, vol, pan) {
      var c = ctx(); if (!c || !budget(c, 1)) return;
      var t = c.currentTime, d = dest(c, pan), v = vol == null ? 1 : vol, j = 0.9 + Math.random() * 0.2;
      if (surface === 'snow') nz(c, d, t, 1, 1300 * j, 0, 0.7, 0.07, 0.07 * v);
      else if (surface === 'metal') osc(c, d, t, 420 * j, 300, 0.05, 0.05 * v, 't');
      else if (surface === 'tile') osc(c, d, t, 260 * j, 150, 0.04, 0.06 * v, 't', 900);
      else nz(c, d, t, 0, 600 * j, 0, 0, 0.06, 0.08 * v);
      osc(c, d, t, 110 * j, 70, 0.05, 0.09 * v);
    },
    jump: withSfx(function (c, d, t) { osc(c, d, t, 260, 520, 0.1, 0.08, 't'); }),
    land: withSfx(function (c, d, t, hard) {
      osc(c, d, t, hard ? 150 : 120, 55, 0.1, hard ? 0.22 : 0.14);
      nz(c, d, t, 0, 500, 0, 0, 0.07, hard ? 0.12 : 0.07);
    }, 'land', 0.15),
    reload: withSfx(function (c, d, t) {
      osc(c, d, t, 1200, 0, 0.025, 0.1, 't');
      nz(c, d, t + 0.18, 0, 700, 300, 0, 0.16, 0.08);
      osc(c, d, t + 0.2, 330, 440, 0.12, 0.05);
    }),
    reloadDone: withSfx(function (c, d, t) {
      osc(c, d, t, 900, 0, 0.025, 0.1, 't');
      osc(c, d, t + 0.06, 1350, 0, 0.035, 0.12, 't');
      nz(c, d, t + 0.06, 1, 2200, 0, 2, 0.03, 0.05);
    }),
    swap: withSfx(function (c, d, t) { osc(c, d, t, 700, 0, 0.025, 0.08, 't'); osc(c, d, t + 0.07, 1000, 0, 0.03, 0.09, 't'); }),
    throwB: withSfx(function (c, d, t) { osc(c, d, t, 300, 700, 0.14, 0.12, 't'); nz(c, d, t, 1, 1200, 2400, 0, 0.12, 0.05); }),
    balloon: function (vol, pan) {
      var c = ctx(); if (!c) return;
      var t = c.currentTime, d = dest(c, pan), v = vol == null ? 1 : vol;
      osc(c, d, t, 900, 200, 0.06, 0.2 * v, 't');
      nz(c, d, t, 0, 1800, 160, 0, 0.35, 0.32 * v);
      osc(c, d, t + 0.01, 120, 40, 0.35, 0.35 * v);
      for (var i = 0; i < 4; i++) osc(c, d, t + 0.1 + i * 0.05, 500 + Math.random() * 500, 900 + Math.random() * 400, 0.05, 0.05 * v);
    },
    pickup: withSfx(function (c, d, t, type) {
      var notes = type === 'hp' ? [72, 76, 79, 84] : type === 'ammo' ? [67, 71, 74] : [72, 76, 79, 84, 88, 91];
      if (type === 'ammo') osc(c, d, t, 240, 160, 0.08, 0.14, 't');
      notes.forEach(function (n, i) { bell(c, d, t + 0.03 + i * 0.055, mtof(n), 0.18, 0.08); });
    }),
    heartbeat: withSfx(function (c, d, t) { osc(c, d, t, 70, 45, 0.14, 0.12); osc(c, d, t + 0.2, 62, 40, 0.16, 0.09); }),
    shield: withSfx(function (c, d, t) { osc(c, d, t, 300, 900, 0.35, 0.08, 's', 0, 0.05); bell(c, d, t + 0.2, 1320, 0.3, 0.05); }),
    shieldHit: withSfx(function (c, d, t) { osc(c, d, t, 1600, 1200, 0.06, 0.05, 't'); }, 'shh', 0.08),
    count: withSfx(function (c, d, t, i) { bell(c, d, t, mtof(i > 0 ? 72 : 84), i > 0 ? 0.25 : 0.6, 0.14); if (i <= 0) bell(c, d, t + 0.02, mtof(79), 0.5, 0.08); }),
    callout: withSfx(function (c, d, t, level) {
      var seq = level >= 3 ? [72, 76, 79, 84, 88, 91, 96] : level === 2 ? [72, 76, 79, 84, 88] : [74, 79, 83];
      seq.forEach(function (n, i) { osc(c, d, t + i * 0.05, mtof(n), 0, 0.14, 0.07, 't'); osc(c, d, t + i * 0.05, mtof(n), 0, 0.1, 0.03, 'q', 2200); });
    }),
    roundEnd: withSfx(function (c, d, t, win) {
      var seq = win ? [67, 72, 76, 79, 84, 79, 84, 88] : [72, 67, 64, 60, 64, 67];
      seq.forEach(function (n, i) { osc(c, d, t + i * 0.11, mtof(n), 0, 0.2, 0.12, 't'); osc(c, d, t + i * 0.11, mtof(n - 12), 0, 0.2, 0.06); });
      if (win) bell(c, d, t + seq.length * 0.11, mtof(96), 0.8, 0.08);
    }),
    start: withSfx(function (c, d, t) { [60, 64, 67, 72].forEach(function (n, i) { osc(c, d, t + i * 0.07, mtof(n), 0, 0.16, 0.1, 't'); }); }),
    level: withSfx(function (c, d, t) { [72, 76, 79, 84, 79, 84, 88, 91].forEach(function (n, i) { bell(c, d, t + i * 0.08, mtof(n), 0.25, 0.08); }); }),
    coin: withSfx(function (c, d, t, i) { bell(c, d, t, mtof(84 + (i || 0) % 8), 0.12, 0.06); }, 'coin', 0.04),
    buy: withSfx(function (c, d, t) { [84, 88, 91, 96].forEach(function (n, i) { bell(c, d, t + i * 0.06, mtof(n), 0.2, 0.09); }); }),
    deny: withSfx(function (c, d, t) { osc(c, d, t, 220, 0, 0.1, 0.12, 't'); osc(c, d, t + 0.11, 175, 0, 0.16, 0.12, 't'); }),
    click: withSfx(function (c, d, t) { osc(c, d, t, 880, 1250, 0.05, 0.1, 't'); }),
    hover: withSfx(function (c, d, t) { osc(c, d, t, 1300, 0, 0.025, 0.03); }, 'hov', 0.05),
    glint: function (vol, pan) { var c = ctx(); if (!c || !gate('glint', 0.4, c)) return; var t = c.currentTime, d = dest(c, pan), v = vol == null ? 1 : vol; bell(c, d, t, 1976, 0.3, 0.05 * v); bell(c, d, t + 0.07, 2637, 0.25, 0.03 * v); },
    zoom: withSfx(function (c, d, t, inn) { osc(c, d, t, inn ? 500 : 700, inn ? 800 : 450, 0.07, 0.05, 't'); })
  };
  SS.sfx = S;
})();

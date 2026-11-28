/* Tunnel Blitz — an original tunnel dodger for Recess Arcade.
 * Pseudo-3D: the tunnel is a polygon tube projected onto a 2D canvas.
 * The ship always sits at the bottom of the screen; ←/→ spin the whole tunnel.
 *
 * World units: the tunnel radius is 1. D = distance flown (camera position).
 * Angles are in "tunnel space"; screen angle = tunnel angle + rot.
 */
(function () {
  'use strict';
  var TB = window.TB, M = Math, abs = M.abs, min = M.min, max = M.max, flr = M.floor, sin = M.sin, cos = M.cos;
  function ran() { return M.random(); }
  function blend(g, on) { g.globalCompositeOperation = on ? 'lighter' : 'source-over'; }
  function disc(g, x, y, r, col) { g.fillStyle = col; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
  function arcLine(g, x, y, r, col, lw, a0, a1) { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, a0 || 0, a1 == null ? TAU : a1); g.stroke(); }
  var TAU = M.PI * 2, PI = M.PI;

  var W = 1280, H = 720, CX = 640, CY = 336;
  var F = 520;            // focal length (px)
  var NEAR = 0.42, FAR = 36, RING = 1;
  var WS = 0.55;          // world scale: world units per displayed metre (keeps obstacles big on screen)
  var ZS = 1.9;           // ship depth in front of the camera
  var SHIP_R = 0.78;      // ship distance from the tunnel axis
  var HIT = 0.085;        // half-width of the ship hitbox (radians) — forgiving
  var NEARMISS = 0.17;    // gap (radians) that still counts as a CLOSE! call
  var ORB_R = 0.74;
  var SHIP_X = CX, SHIP_Y = CY + SHIP_R * F / ZS;
  var SHIP_SCALE = 34;

  /* ------------------------------------------------------------ helpers */
  function mod(a, m) { a %= m; return a < 0 ? a + m : a; }
  function angDiff(a, b) { return mod(a - b + PI, TAU) - PI; }
  function rnd(a, b) { return a + ran() * (b - a); }
  function rsign() { return ran() < 0.5 ? -1 : 1; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(3) + ')'; }
  function rgb(r, g, b) { return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')'; }
  function hsv(h, s, v, out) {
    h = mod(h, 360) / 60; var i = flr(h), f = h - i;
    var p = v * (1 - s), q = v * (1 - s * f), t = v * (1 - s * (1 - f)), r, g, b;
    switch (i) { case 0: r = v; g = t; b = p; break; case 1: r = q; g = v; b = p; break; case 2: r = p; g = v; b = t; break;
      case 3: r = p; g = q; b = v; break; case 4: r = t; g = p; b = v; break; default: r = v; g = p; b = q; }
    out = out || [0, 0, 0]; out[0] = r * 255; out[1] = g * 255; out[2] = b * 255; return out;
  }
  function mix(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
  var WHITE = [255, 255, 255];

  /* ------------------------------------------------------------- saving */
  var store = Kit.store('tunnel-blitz');
  var DEFAULT_SAVE = {
    best: 0, bestD: 0, bestZone: 1, orbs: 0, ships: ['blitz'], tunnels: ['grid'], ship: 'blitz', tunnel: 'grid',
    mdone: [], mSeen: -1, runs: 0, orbsTotal: 0, closeTotal: 0, recOrbs: 0, recClose: 0, recStreak: 0, recShield: 0
  };
  function loadSave() {
    var s = store.get('save', null), d = JSON.parse(JSON.stringify(DEFAULT_SAVE));
    if (s && typeof s === 'object') {
      for (var k in d) {
        if (s[k] == null) continue;
        if (Array.isArray(d[k])) { if (Array.isArray(s[k])) d[k] = s[k]; }
        else if (typeof s[k] === typeof d[k]) d[k] = s[k];
      }
    }
    if (d.ships.indexOf('blitz') < 0) d.ships.push('blitz');
    if (d.tunnels.indexOf('grid') < 0) d.tunnels.push('grid');
    if (d.ships.indexOf(d.ship) < 0) d.ship = 'blitz';
    if (d.tunnels.indexOf(d.tunnel) < 0) d.tunnel = 'grid';
    return d;
  }
  var save = loadSave();
  // A failed write (full or blocked storage) shows the shared warning with a retry button;
  // the in-memory save stays intact, and the warning clears after the next good write.
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    var ok = store.set('save', save);
    if (ok) saveUI.saved(); else saveUI.failed();
    return ok;
  }

  function shipSkin() { for (var i = 0; i < TB.SHIPS.length; i++) if (TB.SHIPS[i].id === save.ship) return TB.SHIPS[i]; return TB.SHIPS[0]; }

  /* -------------------------------------------------------------- zones */
  var ROMAN = ['', ' 2', ' 3', ' 4', ' 5', ' 6', ' 7', ' 8'];
  var ZT = [null];
  (function () {
    var s = 0;
    // Zones last 16 s each and the generator reads the next one, so build more than
    // any run can reach (1000 zones is over 4 hours; 60 ran out after 16 minutes).
    for (var k = 1; k <= 1000; k++) {
      var z = TB.ZDEF[(k - 1) % 8];
      var vn = k <= 8 ? 15 + 3 * (k - 1) : min(46, 36 + 2 * (k - 8));
      var v = vn * WS;
      var loop = min(7, flr((k - 1) / 8));
      ZT.push({ k: k, start: s, len: v * 16, v: v, vn: vn, N: z.N, col: z.col, alt: z.alt, bg: z.bg, name: z.name + ROMAN[loop],
        rainbow: !!z.rainbow });
      s += v * 16;
    }
  })();
  var zCache = 1;
  function zoneAt(d) {
    var k = zCache;
    if (ZT[k].start > d) k = 1;
    while (k < ZT.length - 1 && ZT[k + 1].start <= d) k++;
    zCache = k;
    return k;
  }
  function rotMaxFor(v) { return min(6.4, 4.5 + (v / WS - 15) * 0.07); }

  var TMP_C = [0, 0, 0];
  function zoneCol(Z, k, time) { // main colour of a zone (rainbow zones cycle)
    if (!Z.rainbow) return Z.col;
    return hsv(k * 22 + time * 50, 0.9, 1, TMP_C);
  }

  function params(k) {
    var i = min(k, 9) - 1, Z = ZT[k];
    var late = k > 9 ? max(0.82, 1 - 0.025 * (k - 9)) : 1;
    return {
      k: k, v: Z.v, N: Z.N, Z: Z,
      gapW: max(0.66, [2.1, 1.75, 1.45, 1.25, 1.1, 0.98, 0.9, 0.82, 0.76][i] * (k > 9 ? late : 1)),
      rowT: [1.1, 0.95, 0.86, 0.8, 0.74, 0.7, 0.66, 0.62, 0.58][i] * late,
      shift: [1.3, 1.7, 2.1, 2.4, 2.7, 2.9, 3.1, 3.14, 3.14][i],
      rm: rotMaxFor(Z.v)
    };
  }

  // Pattern weights by zone. Each zone has a "signature" pattern that shows up most.
  var WEIGHTS = [
    null,
    { half: 4, wall: 4, twoGaps: 2, spiral: 1 },
    { wall: 3, half: 1, slalom: 4, twoGaps: 1, spiral: 2, bars: 1 },
    { wall: 3, slalom: 2, bars: 4, spiral: 2, twoGaps: 1, spinWall: 1 },
    { wall: 2, slalom: 2, bars: 2, checker: 4, spiral: 2, spinWall: 1, zigzag: 1 },
    { wall: 2, slalom: 2, bars: 2, checker: 2, spiral: 4, spinWall: 2, zigzag: 1 },
    { wall: 2, slalom: 2, bars: 2, checker: 2, spiral: 2, spinWall: 2, zigzag: 4 },
    { wall: 1, slalom: 2, bars: 2, checker: 2, spiral: 2, spinWall: 4, zigzag: 2 },
    { wall: 1, slalom: 2, bars: 3, checker: 2, spiral: 2, spinWall: 3, zigzag: 3, twoGaps: 1 }
  ];

  /* ------------------------------------------------------------ canvas */
  function $(id) { return document.getElementById(id); }
  var canvas = $('game');
  var ui = $('ui');
  var view = Kit.fit(canvas, W, H, {
    maxDpr: 1.5,
    onResize: function (v) {
      ui.style.left = canvas.style.left;
      ui.style.top = canvas.style.top;
      ui.style.transform = 'scale(' + v.scale + ')';
      frozen = false; // resizing clears the canvas
    }
  });
  var ctx = view.ctx;
  // A restored 2D context has lost its pixels and transform.
  canvas.addEventListener('contextrestored', function () { view.resize(); });

  /* -------------------------------------------------------------- audio */
  var A = Kit.audio;
  // Air rush while you spin, the only continuous sound (there is no background music).
  // Brown noise (deep "whoosh", no hiss) through a low-pass that opens up the faster you
  // spin; silent when you are not turning. It is built the first time you spin, so the
  // title, pause and results screens never start an audio source.
  var Wind = (function () {
    var g = null, f = null, lvl = -1;
    function ensure() {
      var ac = A.ctx;
      if (!ac || !A.master) return false;
      var bn = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), bd = bn.getChannelData(0), last = 0;
      for (var i = 0; i < bd.length; i++) { last = (last + 0.02 * (ran() * 2 - 1)) / 1.02; bd[i] = last * 3.5; }
      var src = ac.createBufferSource(); src.buffer = bn; src.loop = true;
      f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300; f.Q.value = 0.6;
      g = ac.createGain(); g.gain.value = 0;
      src.connect(f); f.connect(g); g.connect(A.master);
      src.start();
      return true;
    }
    return {
      // level 0..1 = how hard you are spinning
      set: function (level) {
        if (A.muted) level = 0;
        level = M.round(level * 20) / 20; // only touch the audio graph when it really changes
        if (!g && (!level || !ensure())) return;
        if (level === lvl) return;
        lvl = level;
        g.gain.setTargetAtTime(0.09 * level * level, A.ctx.currentTime, 0.06);
        f.frequency.setTargetAtTime(220 + 520 * level, A.ctx.currentTime, 0.08);
      }
    };
  })();

  var Sfx = {
    orb: function (n) {
      var f = 820 * M.pow(2, min(n, 14) / 12);
      A.tone({ freq: f, type: 'sine', dur: 0.09, vol: 0.2 });
      A.tone({ freq: f * 1.5, type: 'triangle', dur: 0.12, vol: 0.1, delay: 0.04 });
    },
    close: function (n) {
      var base = 1320 * M.pow(2, min(n - 1, 8) / 12);
      [1, 1.26, 1.5, 2].forEach(function (m, i) { A.tone({ freq: base * m, type: 'sine', dur: 0.09, vol: 0.12, delay: i * 0.03 }); });
      A.noise({ dur: 0.2, vol: 0.07, filter: 9000, to: 2500 });
    },
    whoosh: function () { A.noise({ dur: 0.14, vol: 0.05, filter: 2600, to: 400 }); },
    shieldGet: function () { [392, 523, 659, 784, 1047].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.1, vol: 0.2, delay: i * 0.045 }); }); },
    shieldBreak: function () {
      A.noise({ dur: 0.35, vol: 0.28, filter: 4000, to: 400 });
      A.tone({ freq: 900, to: 200, type: 'triangle', dur: 0.25, vol: 0.18 });
      for (var i = 0; i < 5; i++) A.tone({ freq: rnd(2500, 4200), type: 'triangle', dur: 0.06, vol: 0.06, delay: 0.03 + i * 0.03 });
    },
    overdrive: function () {
      [523, 659, 784, 1047, 1319, 1568].forEach(function (f, i) { A.tone({ freq: f, to: f * 1.06, type: 'triangle', dur: 0.15, vol: 0.17, delay: i * 0.04 }); });
      A.noise({ dur: 0.35, vol: 0.09, filter: 1200, to: 5200 });
    },
    boost: function () {
      A.tone({ freq: 360, to: 1440, type: 'triangle', dur: 0.26, vol: 0.2 });
      A.noise({ dur: 0.28, vol: 0.12, filter: 900, to: 4200 });
    },
    crash: function () {
      A.noise({ dur: 0.7, vol: 0.42, filter: 2000, to: 70 });
      A.tone({ freq: 300, to: 40, type: 'triangle', dur: 0.6, vol: 0.32 });
      for (var i = 0; i < 8; i++) A.tone({ freq: rnd(2000, 4400), type: 'triangle', dur: 0.07, vol: 0.07, delay: 0.02 + i * 0.035 });
    },
    zone: function () {
      A.tone({ freq: 200, to: 1200, type: 'triangle', dur: 0.45, vol: 0.12 });
      A.noise({ dur: 0.5, vol: 0.1, filter: 400, to: 3500 });
      [523, 659, 784, 1047].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.3, vol: 0.13, delay: 0.32 + i * 0.02 }); });
    },
    go: function () {
      A.tone({ freq: 523, type: 'triangle', dur: 0.1, vol: 0.2 });
      A.tone({ freq: 1047, type: 'triangle', dur: 0.22, vol: 0.2, delay: 0.09 });
      A.noise({ dur: 0.4, vol: 0.1, filter: 600, to: 3500 });
    },
    newBest: function () { [659, 784, 988, 1319].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.18, delay: i * 0.07 }); }); },
    mission: function () { [784, 988, 1175, 1568].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.22, delay: i * 0.08 }); }); },
    buy: function () { [988, 1319, 1568, 1976, 2637].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.1, vol: 0.17, delay: i * 0.05 }); }); },
    deny: function () { A.tone({ freq: 180, type: 'triangle', dur: 0.16, vol: 0.2 }); A.tone({ freq: 130, type: 'triangle', dur: 0.2, vol: 0.18, delay: 0.1 }); },
    click: function () { A.tone({ freq: 660, to: 880, type: 'triangle', dur: 0.06, vol: 0.16 }); },
    equip: function () { Kit.sfx.pop(); },
    pause: function () { A.tone({ freq: 660, to: 330, type: 'triangle', dur: 0.15, vol: 0.18 }); },
    resume: function () { A.tone({ freq: 330, to: 660, type: 'triangle', dur: 0.15, vol: 0.18 }); }
  };

  /* -------------------------------------------------------- game state */
  var G = {
    state: 'title', modal: null,
    t: 0, D: 0, v: 12, rot: 0, rotVel: 0, lastInp: 0,
    zone: 1, runT: 0, score: 0, bonus: 0,
    orbsRun: 0, closeRun: 0, streak: 0, lastCloseT: -9, lastCloseRow: -1, bestStreak: 0, shieldsRun: 0,
    orbStreak: 0, orbStreakT: 0,
    shield: false, invuln: 0, ov: 0, ovS: false, bsT: 0, bsN: 0,
    dyingT: 0, overT: 0, shake: 0, flash: 0, flashCol: [255, 255, 255],
    squash: 0, bump: 0, fovKick: 0, beat: 0, passedBest: false, runActive: false, ringD: 0,
    runMissions: [], lastWhoosh: 0,
    autopilot: false, invincible: false, dispScore: 0
  };
  var obs = [], pick = [], path = [];
  var cam = { D: 0, rot: 0, bx: 0, by: 0, f: F };

  /* ---------------------------------------------------------- generator */
  var gen = null;
  function genReset(startD, a) {
    gen = { d: startD, a: a == null ? PI / 2 : a, half: PI, plen: 0, row: 0, shieldD: startD + 280, boostD: startD + 75 };
  }
  function snapGap(c, w, N) {
    var ca = PI / N, v0 = PI / 2 + PI / N;
    var g = max(1, M.round(w / ca));
    var s = M.round((c - v0) / ca - g / 2);
    var a0 = v0 + s * ca;
    return [a0, a0 + g * ca];
  }
  function addOrb(d, a, kind) {
    if (pick.length > 90) return;
    pick.push({ d: d, a: a, kind: kind || 'orb', taken: false });
  }
  function addBlock(d, a0, a1, o) {
    if (obs.length > 280) return;
    obs.push({ d: d, len: o.len || 0.6, a0: a0, a1: a1, rIn: o.rIn == null ? 0.2 : o.rIn, spin: o.spin || 0,
      N: o.N, c: o.c, cLite: mix(o.c, WHITE, 0.14), row: gen.row, broken: 0, minGap: 9, done: false });
    obs[obs.length - 1].spin /= WS;
  }
  // A ring of blocks with the given gaps cut out. gaps: [[a0,a1], ...]
  function addRing(d, gaps, o) {
    var gs = gaps.map(function (g) { var s = mod(g[0], TAU); return [s, s + (g[1] - g[0])]; });
    gs.sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < gs.length; i++) {
      var s = gs[i][1], e = i < gs.length - 1 ? gs[i + 1][0] : gs[0][0] + TAU;
      if (e - s > 0.03) addBlock(d, s, e, o);
    }
  }
  // Moves the generator to the next row, keeping it reachable in time.
  function adv(P, lim, nc, half, len, minT, trail, react) {
    len = len || 0.6;
    var da = abs(angDiff(nc, gen.a));
    var move = min(PI - half, max(0, da + gen.half - half)) + 0.12;
    var need = move / (P.rm * 0.7) + (react == null ? 0.26 : react);
    var sp = gen.plen + P.v * max(minT || P.rowT, need);
    var nd = gen.d + sp;
    if (nd + len > lim) return -1;
    var prevEnd = gen.d + gen.plen;
    if (trail && ran() < 0.45) {
      var dd = nd - 1.5 - prevEnd, dA = angDiff(nc, gen.a);
      for (var i = 1; i <= 3; i++) addOrb(prevEnd + dd * i / 4, gen.a + dA * i / 4);
    }
    gen.row++;
    gen.d = nd; gen.a = nc; gen.half = half; gen.plen = len;
    path.push({ d: nd, a: nc, len: len });
    if (P.k >= 2 && nd > gen.shieldD && !G.shield) {
      addOrb(nd - 0.7, nc, 'shield');
      gen.shieldD = nd + P.v * rnd(35, 50);
    } else if (nd - prevEnd > 4.2 && nd > gen.boostD) {
      addOrb(prevEnd + (nd - prevEnd) * 0.45, nc + rsign() * rnd(0.55, 0.95), 'boost');
      gen.boostD = nd + P.v * rnd(10, 15);
    }
    return nd;
  }
  var HAZ = [
    [[255, 58, 96], [255, 152, 28]], [[235, 255, 48], [25, 238, 255]], [[255, 48, 125], [255, 130, 26]],
    [[24, 235, 255], [185, 95, 255]], [[255, 198, 28], [255, 64, 96]], [[30, 238, 255], [60, 255, 175]],
    [[255, 52, 92], [255, 168, 32]]
  ];
  function colOf(P, alt) {
    if (P.Z.rainbow) return hsv(gen.row * 47 + 180, 0.9, 1).slice();
    return HAZ[(P.k - 1) % 8][alt ? 1 : 0];
  }
  function gapOrb(d, a, chance) { if (ran() < chance) addOrb(d - 0.7, a); }

  var PAT = {
    wall: function (P, lim) {
      var gp = snapGap(gen.a + rsign() * rnd(min(0.9, P.gapW * 0.45), P.shift), P.gapW, P.N);
      var nc = (gp[0] + gp[1]) / 2, d = adv(P, lim, nc, (gp[1] - gp[0]) / 2, 0.6, 0, true);
      if (d < 0) return false;
      addRing(d, [gp], { rIn: 0.2, N: P.N, c: colOf(P) });
      gapOrb(d, nc, 0.4);
      return true;
    },
    half: function (P, lim) {
      var n = 1 + (ran() < 0.5 ? 1 : 0);
      for (var i = 0; i < n; i++) {
        var gp = snapGap(gen.a + rsign() * rnd(0.9, 1.8), PI, P.N);
        var nc = (gp[0] + gp[1]) / 2, d = adv(P, lim, nc, (gp[1] - gp[0]) / 2, 0.6, 0, true);
        if (d < 0) return false;
        addRing(d, [gp], { rIn: 0.2, N: P.N, c: colOf(P, i % 2) });
        gapOrb(d, nc, 0.45);
      }
      return true;
    },
    twoGaps: function (P, lim) {
      var w = P.gapW * 0.85;
      var g1 = snapGap(gen.a + rnd(-P.shift * 0.5, P.shift * 0.5), w, P.N);
      var c1 = (g1[0] + g1[1]) / 2;
      var g2 = snapGap(c1 + PI + rnd(-0.4, 0.4), w, P.N);
      var d = adv(P, lim, c1, (g1[1] - g1[0]) / 2, 0.6, 0, false);
      if (d < 0) return false;
      addRing(d, [g1, g2], { rIn: 0.2, N: P.N, c: colOf(P) });
      var c2 = (g2[0] + g2[1]) / 2; // bonus orbs down the far gap
      addOrb(d - 2.2, c2); addOrb(d - 1.4, c2); addOrb(d - 0.6, c2);
      return true;
    },
    slalom: function (P, lim) {
      var n = P.k <= 2 ? 3 : 3 + flr(ran() * 3);
      var gw = (P.k <= 2 ? 0.95 : 0.78) * PI, len = min(2.0, max(1.2, P.v * 0.13));
      var c = gen.a + rnd(-0.6, 0.6), side = rsign();
      for (var i = 0; i < n; i++) {
        var gp = snapGap(c + (i % 2) * side * gw, gw, P.N);
        var nc = (gp[0] + gp[1]) / 2, d = adv(P, lim, nc, (gp[1] - gp[0]) / 2, len, 0, false);
        if (d < 0) return false;
        addRing(d, [gp], { rIn: 0.3, len: len, N: P.N, c: colOf(P, i % 2) });
        gapOrb(d + len * 0.5 + 0.7, nc, 0.5);
      }
      return true;
    },
    spiral: function (P, lim) {
      var n = 5 + flr(ran() * 4) + (P.k >= 5 ? 2 : 0);
      var step = rsign() * rnd(0.32, 0.5) * (P.k >= 5 ? 1.15 : 1);
      var w = max(1.0, P.gapW), c = gen.a + rnd(-0.5, 0.5), col = colOf(P, true);
      for (var i = 0; i < n; i++) {
        var d = adv(P, lim, c, w / 2, 0.5, 0.2, false, i === 0 ? null : 0.06);
        if (d < 0) return false;
        addRing(d, [[c - w / 2, c + w / 2]], { rIn: 0.4, len: 0.5, N: P.N, c: P.Z.rainbow ? colOf(P) : col });
        if (i % 2 === 1 && i < n - 1) addOrb(d + 0.3 * P.v * 0.2, c + step * 0.5);
        c += step;
      }
      return true;
    },
    zigzag: function (P, lim) {
      var n = 4 + flr(ran() * 3), dir = rsign(), w = max(0.66, P.gapW * 0.85);
      for (var i = 0; i < n; i++) {
        var gp = snapGap(gen.a + dir * rnd(0.9, 1.7), w, P.N);
        dir = -dir;
        var nc = (gp[0] + gp[1]) / 2, d = adv(P, lim, nc, (gp[1] - gp[0]) / 2, 0.6, 0, false);
        if (d < 0) return false;
        addRing(d, [gp], { rIn: 0.2, N: P.N, c: colOf(P, i % 2) });
        gapOrb(d, nc, 0.45);
      }
      return true;
    },
    bars: function (P, lim) {
      var rows = 1 + flr(ran() * 3);
      for (var r = 0; r < rows; r++) {
        var B = P.k < 4 ? 2 : [2, 3, 3, 4][flr(ran() * 4)];
        if (P.k >= 7 && B === 2) B = 3;
        var bw = 0.36, step = TAU / B;
        var target = gen.a + rnd(-P.shift * 0.5, P.shift * 0.5);
        var spin = rsign() * rnd(0.035, 0.06) * (P.k >= 5 ? 1.25 : 1);
        var d = adv(P, lim, target, (step - bw) / 2, 0.6, 0, true);
        if (d < 0) return false;
        var col = colOf(P, true);
        for (var i = 0; i < B; i++) {
          var bc = target + step / 2 + i * step;
          addBlock(d, bc - bw / 2, bc + bw / 2, { rIn: 0, spin: spin, len: 0.6, N: P.N, c: col });
        }
      }
      return true;
    },
    spinWall: function (P, lim) {
      var rows = 1 + flr(ran() * 3);
      for (var r = 0; r < rows; r++) {
        var w = P.gapW * 1.1;
        var gp = snapGap(gen.a + rsign() * rnd(0.5, P.shift), w, P.N);
        var spin = rsign() * rnd(0.03, 0.055) * (1 + 0.05 * P.k);
        var nc = (gp[0] + gp[1]) / 2, d = adv(P, lim, nc, (gp[1] - gp[0]) / 2, 0.6, 0, true);
        if (d < 0) return false;
        addRing(d, [gp], { rIn: 0.2, N: P.N, c: colOf(P, r % 2), spin: spin });
      }
      return true;
    },
    checker: function (P, lim) {
      var sideA = TAU / P.N, m = max(1, M.round(0.62 / sideA)), t = sideA * m;
      var T = flr(TAU / (2 * t));
      if (T < 2) return PAT.wall(P, lim);
      var v0 = PI / 2 + PI / P.N, ph = ran() < 0.5 ? 0 : 1;
      var rows = 2 + flr(ran() * 3);
      for (var r = 0; r < rows; r++) {
        var want = r === 0 ? gen.a + rnd(-0.4, 0.4) : gen.a + rsign() * t;
        var best = null, bestD = 99;
        for (var i = 0; i < T; i++) {
          var gs = v0 + (2 * i + ph + 1) * t, ge = i < T - 1 ? gs + t : v0 + ph * t + TAU;
          var gc = (gs + ge) / 2, dd = abs(angDiff(gc, want));
          if (dd < bestD) { bestD = dd; best = [gc, (ge - gs) / 2]; }
        }
        var d = adv(P, lim, best[0], best[1], 0.6, 0.5, false);
        if (d < 0) return false;
        var col = colOf(P, r % 2);
        for (i = 0; i < T; i++) {
          var bs = v0 + (2 * i + ph) * t;
          addBlock(d, bs, bs + t, { rIn: 0.42, len: 0.6, N: P.N, c: col });
        }
        gapOrb(d, best[0], 0.45);
        ph ^= 1;
      }
      return true;
    }
  };

  function pickPattern(k) {
    var w = WEIGHTS[min(k, 8)], tot = 0, n;
    for (n in w) if (n !== gen.last) tot += w[n];
    var r = ran() * tot;
    for (n in w) { if (n === gen.last) continue; r -= w[n]; if (r <= 0) return n; }
    return 'wall';
  }
  function genStep() {
    var k = zoneAt(gen.d), P = params(k), lim = ZT[k + 1].start - 8;
    if (gen.d > lim - P.v * 0.6) { // clear air before each zone gate
      var nz = ZT[k + 1];
      gen.d = nz.start + nz.v * 0.8; gen.half = PI; gen.plen = 0; gen.last = '';
      return;
    }
    // warm-up: the first rows of a run are always gentle
    var name = (gen.row < 3 && k === 1) ? (gen.row === 0 ? 'half' : 'wall') : pickPattern(k);
    if (!PAT[name](P, lim)) { gen.d = lim; return; }
    gen.last = name;
    gen.d += P.v * rnd(0.2, 0.45);
  }

  /* --------------------------------------------------------- particles */
  var PS = [], MAXP = 450;
  function part(x, y, vx, vy, life, size, col, type, grav, spin) {
    if (PS.length >= MAXP) return null;
    var p = { x: x, y: y, vx: vx, vy: vy, life: life, max: life, size: size, col: col, type: type || 0, g: grav || 0,
      a: ran() * TAU, va: spin || 0 };
    PS.push(p);
    return p;
  }
  function burst(x, y, n, col, speed, life, size, type, grav) {
    for (var i = 0; i < n; i++) {
      var a = ran() * TAU, s = speed * (0.35 + ran() * 0.65);
      part(x, y, cos(a) * s, sin(a) * s, life * (0.6 + ran() * 0.4), size * (0.6 + ran() * 0.6), col, type, grav, rnd(-8, 8));
    }
  }
  function updateParts(dt) {
    for (var i = PS.length - 1; i >= 0; i--) {
      var p = PS[i];
      p.life -= dt;
      if (p.life <= 0) { PS[i] = PS[PS.length - 1]; PS.pop(); continue; }
      p.vy += p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.a += p.va * dt;
      if (p.type !== 4) { p.vx *= 1 - dt * 1.2; p.vy *= 1 - dt * 1.2; }
    }
  }
  function drawParts(g) {
    for (var i = 0; i < PS.length; i++) {
      var p = PS[i], f = p.life / p.max, s = p.size;
      g.globalAlpha = min(1, f * 1.5);
      if (p.type === 3) { // shard (normal blend)
        blend(g, 0);
        g.save(); g.translate(p.x, p.y); g.rotate(p.a);
        g.fillStyle = p.col; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.8, s * 0.7); g.lineTo(-s * 0.7, s * 0.5); g.closePath(); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 2; g.stroke();
        g.restore();
        continue;
      }
      blend(g, 1);
      g.fillStyle = p.col; g.strokeStyle = p.col;
      if (p.type === 1) { // spark streak
        g.lineWidth = s * 0.5; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05); g.stroke();
      } else if (p.type === 2) { // twinkle star
        var k = s * (0.5 + f);
        g.beginPath(); g.moveTo(p.x, p.y - k); g.lineTo(p.x + k * 0.25, p.y); g.lineTo(p.x, p.y + k); g.lineTo(p.x - k * 0.25, p.y); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(p.x - k, p.y); g.lineTo(p.x, p.y + k * 0.25); g.lineTo(p.x + k, p.y); g.lineTo(p.x, p.y - k * 0.25); g.closePath(); g.fill();
      } else if (p.type === 4) { // expanding ring
        g.lineWidth = 6 * f + 1; g.beginPath(); g.arc(p.x, p.y, s * (1 - f) + 4, 0, TAU); g.stroke();
      } else {
        g.beginPath(); g.arc(p.x, p.y, s * (0.4 + 0.6 * f), 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
    blend(g, 0);
  }

  // Speed streaks flying past near the walls (3D).
  var STREAKS = [];
  for (var si = 0; si < 34; si++) STREAKS.push({ a: ran() * TAU, r: rnd(0.55, 0.95), d: rnd(0, FAR) });

  /* ---------------------------------------------------- pops & banners */
  var pops = [], banner = null;
  function pop(text, x, y, col, size, life) {
    if (pops.length > 12) pops.shift();
    pops.push({ text: text, x: x, y: y, col: col || '#fff', size: size || 40, t: 0, life: life || 0.9 });
  }
  function showBanner(title, sub, col, life) { banner = { title: title, sub: sub, col: col, t: 0, life: life || 1.8 }; }

  /* -------------------------------------------------------- projection */
  var px = 0, py = 0;
  function proj(a, r, z) {
    var s = cam.f * r / z, zz = z / FAR; zz *= zz;
    a += cam.rot;
    px = CX + cos(a) * s + cam.bx * zz;
    py = CY + sin(a) * s + cam.by * zz;
  }
  function polyR(a, N) {
    var seg = TAU / N, t = mod(a - (PI / 2 + PI / N), seg) - seg / 2;
    return cos(PI / N) / cos(t);
  }
  var ARC = [];
  function arcAngles(A0, B0, N) {
    ARC.length = 0; ARC.push(A0);
    var seg = TAU / N, v0 = PI / 2 + PI / N;
    var v = v0 + (flr((A0 - v0) / seg) + 1) * seg;
    while (v < B0 - 1e-6) { ARC.push(v); v += seg; }
    ARC.push(B0);
    return ARC;
  }
  function fog(z) { var f = clamp(1.12 - z / FAR, 0, 1); return f * M.sqrt(f); }

  /* ------------------------------------------------------------ tunnel */
  var VAX = [], VAY = [], VBX = [], VBY = [], FC = [0, 0, 0], OVR_C = [0, 0, 0], OVR_M = [0, 0, 0];
  function faceColor(style, j, k, N, col, time, beat) { // returns strength; colour in FC
    FC[0] = col[0]; FC[1] = col[1]; FC[2] = col[2];
    var odd = (j + k) & 1;
    switch (style) {
      case 'stripes': return (k & 3) < 2 ? 0.22 : 0.05;
      case 'stars': return 0.05 + odd * 0.03;
      case 'checker': return odd ? 0.04 : 0.34;
      case 'rainbow': hsv(k * 26 + time * 60, 0.85, 1, FC); return 0.2 + odd * 0.06;
      case 'pulse': return (odd ? 0.08 : 0.13) + beat * ((k & 3) === 0 ? 0.25 : 0.08);
      case 'lava':
        var s = 0.5 + 0.5 * sin(j * 1.7 + k * 0.45 + time * 2.2);
        FC[0] = 255; FC[1] = 60 + 150 * s; FC[2] = 20; return 0.1 + 0.22 * s;
      case 'zebra':
        if (((j + k) & 3) < 2) { FC[0] = lerp(col[0], 255, 0.7); FC[1] = lerp(col[1], 255, 0.7); FC[2] = lerp(col[2], 255, 0.7); return 0.38; }
        return 0.02;
      case 'candy':
        if (((j * 2 + k) & 3) < 2) { FC[0] = 255; FC[1] = 110; FC[2] = 200; return 0.32; }
        FC[0] = 255; FC[1] = 250; FC[2] = 255; return 0.16;
      case 'galaxy':
        hsv(265 + 55 * sin(j * 0.9 + k * 0.33 + time * 0.6), 0.75, 1, FC); return 0.09 + odd * 0.03;
      default: return (odd ? 0.17 : 0.35) + ((k & 3) === 0 ? 0.12 : 0);
    }
  }
  function drawTunnel(g, style, time, beat, fixedZone, boost) {
    boost = boost || 1;
    var D = cam.D;
    var kStart = flr((D + NEAR) / RING), kEnd = flr((D + FAR) / RING);
    var starsStyle = style === 'stars' || style === 'galaxy';
    // Weak rainbow tints over the dark base read as olive and brown, so the default
    // grid paints rainbow zones stronger. Bought styles keep their own palettes.
    var rainbowBoost = style === 'grid' ? 1.8 : 1;
    for (var k = kEnd; k >= kStart; k--) {
      var dA = k * RING, zA = dA - D, zB = zA + RING;
      var ringVisible = zA >= NEAR;
      if (zA < NEAR) zA = NEAR;
      if (zB > FAR) zB = FAR;
      if (zB <= zA) continue;
      var Z = ZT[fixedZone || zoneAt(dA)], N = Z.N;
      var col = zoneCol(Z, k, time), bg = Z.bg;
      if (G.ov > 0 && !fixedZone) {
        var ov = min(1, G.ov) * 0.6;
        hsv(k * 28 + time * 190, 0.95, 1, OVR_C);
        OVR_M[0] = lerp(col[0], OVR_C[0], ov); OVR_M[1] = lerp(col[1], OVR_C[1], ov); OVR_M[2] = lerp(col[2], OVR_C[2], ov);
        col = OVR_M;
      }
      var seg = TAU / N, v0 = PI / 2 + PI / N, j;
      for (j = 0; j < N; j++) {
        var a = v0 + j * seg;
        proj(a, 1, zA); VAX[j] = px; VAY[j] = py;
        proj(a, 1, zB); VBX[j] = px; VBY[j] = py;
      }
      var fo = fog((zA + zB) * 0.5), fb = fo * boost * (Z.rainbow ? rainbowBoost : 1), perF = style === 'lava' || style === 'galaxy';
      for (var p2 = 0; p2 < (perF ? N : 2); p2++) {
        var sm = -1; g.beginPath();
        for (j = perF ? p2 : 0; j < (perF ? p2 + 1 : N); j++) {
          if (!perF) {
            var gr2 = style === 'stripes' ? 0 : (style === 'zebra' ? j + k : style === 'candy' ? j * 2 + k : (j + k) * 2) & 2;
            if (gr2 !== p2 * 2) continue;
          }
          if (sm < 0) sm = j;
          var n2 = (j + 1) % N;
          g.moveTo(VAX[j], VAY[j]); g.lineTo(VAX[n2], VAY[n2]); g.lineTo(VBX[n2], VBY[n2]); g.lineTo(VBX[j], VBY[j]); g.closePath();
        }
        if (sm >= 0) {
          var s = min(1, faceColor(style, sm, k, N, col, time, beat) * fb);
          g.fillStyle = rgb(bg[0] + (FC[0] - bg[0]) * s, bg[1] + (FC[1] - bg[1]) * s, bg[2] + (FC[2] - bg[2]) * s);
          g.fill();
        }
      }
      if (starsStyle) {
        g.fillStyle = rgba(WHITE, 0.8 * fo);
        for (j = 0; j < N; j++) {
          var h = ((j * 73856093) ^ (k * 19349663)) >>> 0;
          if (h % 3 === 0) {
            var n3 = (j + 1) % N, u = ((h >> 4) % 100) / 100, w = ((h >> 11) % 100) / 100;
            var ss = clamp(10 / zA, 1, 5) * (style === 'galaxy' ? 0.6 + 0.4 * sin(time * 5 + h) : 1);
            g.fillRect(lerp(lerp(VAX[j], VAX[n3], u), lerp(VBX[j], VBX[n3], u), w) - ss / 2, lerp(lerp(VAY[j], VAY[n3], u), lerp(VBY[j], VBY[n3], u), w) - ss / 2, ss, ss);
          }
        }
      }
      // edge lines
      var bright = (k & 7) === 0;
      var la = fo * (style === 'stripes' || style === 'zebra' || style === 'candy' ? 0.32 : 0.68);
      g.strokeStyle = rgba(col, la);
      g.lineWidth = clamp(3.4 / zA, 0.7, 2.5);
      g.beginPath();
      for (j = 0; j < N; j++) { g.moveTo(VAX[j], VAY[j]); g.lineTo(VBX[j], VBY[j]); }
      g.stroke();
      if (style === 'grid' && (k & 3) === 0 && zA < 26) {
        g.strokeStyle = rgba(mix(col, WHITE, 0.45), fo * 0.48);
        g.lineWidth = clamp(2.6 / zA, 0.7, 2.2);
        g.beginPath();
        for (j = 0; j < N; j++) {
          n2 = (j + 1) % N;
          g.moveTo((VAX[j] + VAX[n2]) * 0.5, (VAY[j] + VAY[n2]) * 0.5);
          g.lineTo((VBX[j] + VBX[n2]) * 0.5, (VBY[j] + VBY[n2]) * 0.5);
        }
        g.stroke();
      }
      if (ringVisible && (style !== 'stripes' || (k & 3) === 0)) {
        var pulse = style === 'pulse' ? beat * 1.6 : beat * 0.5;
        g.strokeStyle = rgba(bright ? mix(col, WHITE, 0.6) : col, min(1, fo * ((bright ? 1 : 0.44) + pulse * 0.4)));
        g.lineWidth = clamp((bright ? 7.5 : 3.2) / zA, 0.7, bright ? 6.5 : 3.2) * (1 + pulse * 0.6);
        g.beginPath();
        g.moveTo(VAX[0], VAY[0]);
        for (j = 1; j < N; j++) g.lineTo(VAX[j], VAY[j]);
        g.closePath(); g.stroke();
      }
    }
  }

  /* --------------------------------------------------------- obstacles */
  function drawBlock(g, o, shipD) {
    var zN = o.d - cam.D, zF = zN + o.len;
    if (zF <= NEAR || zN >= FAR) return;
    var off = o.spin * (o.d - shipD), A0 = o.a0 + off, B0 = o.a1 + off;
    var z0 = max(zN, NEAR);
    // Obstacles come out of the fog sooner than the tunnel walls, so they read from mid-distance.
    var fa = M.sqrt(fog(z0)) * min(1, (FAR - z0) / 6);
    if (o.broken) fa *= max(0, 1 - o.broken * 4);
    if (fa <= 0.01) return;
    var c = o.c, N = o.N, arcs = arcAngles(A0, B0, N), n = arcs.length, i, a, pr;
    var lw = clamp(7 / z0, 1.5, 6);
    // inner face (long slabs only)
    if (o.len > 1 && o.rIn > 0.05) {
      var zf = min(zF, FAR);
      g.beginPath();
      for (i = 0; i < n; i++) { a = arcs[i]; proj(a, polyR(a, N) * o.rIn, zf); if (i) g.lineTo(px, py); else g.moveTo(px, py); }
      for (i = n - 1; i >= 0; i--) { a = arcs[i]; proj(a, polyR(a, N) * o.rIn, z0); g.lineTo(px, py); }
      g.closePath();
      g.fillStyle = rgba([c[0] * 0.45, c[1] * 0.45, c[2] * 0.45], 0.8 * fa);
      g.fill();
      g.strokeStyle = rgba(c, 0.8 * fa); g.lineWidth = lw * 0.6; g.stroke();
      // side edges of the slab along the wall
      g.beginPath();
      proj(A0, polyR(A0, N), z0); g.moveTo(px, py); proj(A0, polyR(A0, N), zf); g.lineTo(px, py);
      proj(B0, polyR(B0, N), z0); g.moveTo(px, py); proj(B0, polyR(B0, N), zf); g.lineTo(px, py);
      g.stroke();
    }
    if (zN < NEAR) return;
    // front face
    g.beginPath();
    for (i = 0; i < n; i++) { a = arcs[i]; proj(a, polyR(a, N), zN); if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    if (o.rIn > 0.02) {
      for (i = n - 1; i >= 0; i--) { a = arcs[i]; proj(a, polyR(a, N) * o.rIn, zN); g.lineTo(px, py); }
    } else { proj(0, 0, zN); g.lineTo(px, py); }
    g.closePath();
    g.fillStyle = rgba(o.cLite, 0.88 * fa);
    g.fill();
    g.strokeStyle = rgba([c[0] * 0.25, c[1] * 0.25, c[2] * 0.25], 0.85 * fa); g.lineWidth = lw * 1.6; g.stroke();
    blend(g, 1);
    g.strokeStyle = rgba(c, 0.48 * fa); g.lineWidth = lw * 2.5; g.stroke();
    g.strokeStyle = rgba(mix(c, WHITE, 0.78), 0.98 * fa); g.lineWidth = lw * 1.1; g.stroke();
    // inner trim line for depth
    g.beginPath();
    for (i = 0; i < n; i++) { a = arcs[i]; pr = polyR(a, N) * (0.84 + o.rIn * 0.06); proj(a, pr, zN); if (i) g.lineTo(px, py); else g.moveTo(px, py); }
    g.strokeStyle = rgba(mix(c, WHITE, 0.45), 0.72 * fa); g.lineWidth = lw * 0.65; g.stroke();
    blend(g, 0);
  }

  function drawPickup(g, p) {
    var z = p.d - cam.D;
    if (z < ZS - 0.7 || z > FAR) return;
    var fa = fog(z) * min(1, (FAR - z) / 6) * min(1, (z - ZS + 0.7) / 0.6);
    proj(p.a, ORB_R, z);
    var s = cam.f / z * (p.kind === 'boost' ? 0.21 : p.kind === 'shield' ? 0.13 : 0.085) * (1 + 0.12 * sin(G.t * 9 + p.d));
    blend(g, 1);
    if (p.kind === 'boost') {
      disc(g, px, py, s * 1.65, 'rgba(255,190,40,' + (0.24 * fa) + ')');
      arcLine(g, px, py, s, 'rgba(255,210,60,' + fa + ')', max(2, s * 0.2));
      g.strokeStyle = 'rgba(255,250,200,' + (0.9 * fa) + ')'; g.lineWidth = max(1.5, s * 0.14);
      g.lineCap = 'round'; g.lineJoin = 'round';
      for (var ci = 0; ci < 2; ci++) {
        var cy = py + (ci - 0.35) * s * 0.42;
        g.beginPath(); g.moveTo(px - s * 0.42, cy + s * 0.22); g.lineTo(px, cy - s * 0.2); g.lineTo(px + s * 0.42, cy + s * 0.22); g.stroke();
      }
    } else if (p.kind === 'shield') {
      disc(g, px, py, s * 1.9, 'rgba(80,200,255,' + (0.25 * fa) + ')');
      arcLine(g, px, py, s, 'rgba(160,240,255,' + fa + ')', max(1.5, s * 0.18));
      g.fillStyle = 'rgba(255,255,255,' + fa + ')';
      g.beginPath();
      g.moveTo(px, py - s * 0.6); g.lineTo(px + s * 0.5, py - s * 0.35); g.lineTo(px + s * 0.4, py + s * 0.25);
      g.lineTo(px, py + s * 0.6); g.lineTo(px - s * 0.4, py + s * 0.25); g.lineTo(px - s * 0.5, py - s * 0.35); g.closePath(); g.fill();
    } else {
      disc(g, px, py, s * 2, 'rgba(255,190,40,' + (0.28 * fa) + ')');
      disc(g, px, py, s, 'rgba(255,210,60,' + fa + ')');
      disc(g, px - s * 0.25, py - s * 0.25, s * 0.42, 'rgba(255,255,230,' + fa + ')');
    }
    blend(g, 0);
  }

  function drawGate(g, k) {
    var Z = ZT[k], z = Z.start - cam.D;
    if (z < NEAR + 0.2 || z > FAR) return;
    var fa = fog(z) * min(1, (FAR - z) / 5), col = zoneCol(Z, 0, G.t), N = Z.N, seg = TAU / N, v0 = PI / 2 + PI / N;
    blend(g, 1);
    for (var pass = 0; pass < 2; pass++) {
      g.beginPath();
      for (var j = 0; j <= N; j++) { proj(v0 + j * seg, pass ? 0.93 : 0.99, z); if (j) g.lineTo(px, py); else g.moveTo(px, py); }
      g.strokeStyle = rgba(pass ? WHITE : col, (pass ? 0.9 : 0.5) * fa);
      g.lineWidth = clamp((pass ? 10 : 30) / z, 1, pass ? 10 : 34);
      g.stroke();
    }
    blend(g, 0);
    // zone number floating in the middle
    proj(0, 0, z);
    var fs = clamp(360 / z, 8, 220);
    if (fs > 10) {
      g.font = '700 ' + fs.toFixed(0) + 'px Fredoka, "Segoe UI", sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
      g.fillStyle = rgba(col, 0.9 * fa);
      g.fillText('المنطقة ' + k, px, py);
    }
  }

  // The gold ring marks the record SCORE (distance + bonus): it reaches the ship exactly when
  // floor(G.D / WS) + G.bonus passes save.best, so it slides closer as near misses add bonus.
  function bestRingD() { return (save.best + 1 - G.bonus) * WS + ZS; }
  function bestRingOn() { return save.best >= 55 && G.runActive; }
  function drawBestRing(g) {
    if (!bestRingOn()) return;
    var z = G.ringD - cam.D;
    if (z < NEAR + 0.2 || z > FAR) return;
    var fa = fog(z), N = ZT[zoneAt(G.ringD)].N, seg = TAU / N, v0 = PI / 2 + PI / N;
    g.beginPath();
    for (var j = 0; j <= N; j++) { proj(v0 + j * seg, 0.97, z); if (j) g.lineTo(px, py); else g.moveTo(px, py); }
    blend(g, 1);
    g.strokeStyle = 'rgba(255, 190, 40,' + (0.45 * fa) + ')';
    g.lineWidth = clamp(40 / z, 2, 40);
    g.stroke();
    g.strokeStyle = 'rgba(255, 235, 120,' + fa + ')';
    g.lineWidth = clamp(14 / z, 1.5, 14);
    g.setLineDash([clamp(50 / z, 3, 50), clamp(30 / z, 2, 30)]);
    g.stroke(); g.setLineDash([]);
    blend(g, 0);
    proj(PI * 1.5 - cam.rot, 0.62, z);
    var fs = clamp(150 / z, 10, 70);
    g.font = '700 ' + fs.toFixed(0) + 'px Fredoka, "Segoe UI", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillStyle = 'rgba(255, 220, 80,' + fa + ')';
    g.fillText('الأفضل', px, py);
  }

  /* --------------------------------------------------------------- ship */
  function drawShip(g) {
    var sk = shipSkin(), rm = rotMaxFor(G.v);
    var bank = -G.rotVel / rm * 0.4;
    var sway = -G.rotVel / rm * 14;
    var sq = G.squash, bmp = G.bump;
    var sx = 1 + 0.16 * sq + 0.12 * bmp, sy = 1 - 0.12 * sq + 0.12 * bmp;
    var bob = G.state === 'title' ? sin(G.t * 3) * 5 : sin(G.t * 11) * 1.2;
    var x = SHIP_X + sway, y = SHIP_Y + bob;
    // glow cast on the floor
    var Z = ZT[G.zone], col = zoneCol(Z, 0, G.t);
    blend(g, 1);
    g.fillStyle = rgba(col, 0.18);
    g.beginPath(); g.ellipse(x, SHIP_Y + 26, 58, 12, 0, 0, TAU); g.fill();
    blend(g, 0);
    g.save();
    g.translate(x, y); g.rotate(bank); g.scale(SHIP_SCALE * sx, SHIP_SCALE * sy);
    var fl = 0.3 + clamp((G.v / WS - 12) / 30, 0, 1) * 0.35 + (G.bsT > 0 ? 0.32 : 0) + (G.ov > 0 ? 0.18 : 0);
    TB.drawShip(g, sk, G.t, fl);
    g.restore();
    if (G.ov > 0) {
      var or = SHIP_SCALE * (G.ovS ? 1.62 : 1.38) * (1 + 0.05 * sin(G.t * 14));
      var oc = hsv(G.t * 260, 0.9, 1, OVR_C);
      blend(g, 1);
      disc(g, x, y, or, rgba(oc, G.ovS ? 0.16 : 0.08));
      arcLine(g, x, y, or, rgba(oc, G.ovS ? 0.95 : 0.55), G.ovS ? 4 : 2.5, -PI / 2, -PI / 2 + TAU * clamp(G.ov / 5, 0, 1));
      blend(g, 0);
    }
    if (G.shield || G.invuln > 0) {
      var blink = G.invuln > 0 && !G.shield ? (flr(G.t * 16) % 2 ? 0.2 : 0.7) : 1;
      var r = SHIP_SCALE * 1.45 * (1 + 0.04 * sin(G.t * 7));
      blend(g, 1);
      disc(g, x, y, r, 'rgba(80,200,255,' + (0.14 * blink) + ')');
      arcLine(g, x, y, r, 'rgba(170,240,255,' + (0.85 * blink) + ')', 3);
      arcLine(g, x, y, r * 0.8, 'rgba(255,255,255,' + (0.6 * blink) + ')', 3, -2.4 + sin(G.t * 2) * 0.2, -1.6);
      blend(g, 0);
    }
  }

  /* ----------------------------------------------------------- the HUD */
  var FONT = 'Fredoka, "Segoe UI", sans-serif';
  function roundRect(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  var ARABIC = /[\u0600-\u06FF]/;
  function textOutlined(g, text, x, y, size, fill, stroke) {
    g.direction = ARABIC.test(text) ? 'rtl' : 'ltr';
    g.font = '700 ' + size + 'px ' + FONT;
    g.lineJoin = 'round';
    g.lineWidth = max(4, size * 0.16);
    g.strokeStyle = stroke || 'rgba(0,0,0,0.55)';
    g.strokeText(text, x, y);
    g.fillStyle = fill;
    g.fillText(text, x, y);
  }
  function drawHUD(g) {
    var Z = ZT[G.zone], col = zoneCol(Z, 0, G.t);
    g.textBaseline = 'alphabetic';
    // score
    g.textAlign = 'center';
    var sc = Kit.fmt(G.score);
    var pulse = 1 + G.bump * 0.06;
    g.save(); g.translate(CX, 66); g.scale(pulse, pulse);
    textOutlined(g, sc, 0, 0, 56, '#ffffff');
    g.restore();
    g.font = '700 24px ' + FONT;
    var w = g.measureText(sc).width * 56 / 24;
    g.textAlign = 'right';
    textOutlined(g, 'م', CX - w / 2 - 12, 64, 28, 'rgba(255,255,255,0.8)');
    g.textAlign = 'center';
    if (save.best > 0) {
      var beat = G.passedBest;
      textOutlined(g, beat ? 'رقم قياسي جديد!' : 'الأفضل ' + Kit.fmt(save.best), CX, 98, 21, beat ? '#ffd23f' : 'rgba(255,255,255,0.75)');
    }
    // zone badge
    var bx = 18, by = 16;
    g.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(g, bx, by, 250, 84, 16); g.fill();
    g.strokeStyle = rgba(col, 0.9); g.lineWidth = 3; g.stroke();
    g.textAlign = 'right';
    textOutlined(g, 'المنطقة ' + G.zone, bx + 236, by + 34, 28, rgba(col, 1));
    textOutlined(g, Z.name, bx + 236, by + 60, 16, 'rgba(255,255,255,0.9)');
    var prog = clamp((G.D + ZS - Z.start) / Z.len, 0, 1);
    g.fillStyle = 'rgba(255,255,255,0.15)'; roundRect(g, bx + 14, by + 68, 222, 8, 4); g.fill();
    g.fillStyle = rgba(col, 1); roundRect(g, bx + 236 - max(8, 222 * prog), by + 68, max(8, 222 * prog), 8, 4); g.fill();
    // orbs
    var oy = by + 114;
    g.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(g, bx, oy - 20, 124, 40, 20); g.fill();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(bx + 22, oy, 11, 0, TAU); g.fill();
    g.fillStyle = '#fffbe0'; g.beginPath(); g.arc(bx + 19, oy - 3, 4, 0, TAU); g.fill();
    g.textAlign = 'left';
    textOutlined(g, '' + G.orbsRun, bx + 42, oy + 10, 26, '#ffffff');
    if (G.shield) {
      g.fillStyle = 'rgba(0,0,0,0.45)'; roundRect(g, bx + 132, oy - 20, 118, 40, 20); g.fill();
      g.strokeStyle = '#8ff4ff'; g.lineWidth = 3; g.beginPath(); g.arc(bx + 154, oy, 11, 0, TAU); g.stroke();
      textOutlined(g, 'درع', bx + 176, oy + 8, 22, '#8ff4ff');
    }
    if (G.ov > 0) {
      var ox = bx + (G.shield ? 258 : 132), oc2 = hsv(G.t * 240, 0.85, 1, OVR_C);
      g.fillStyle = 'rgba(0,0,0,0.5)'; roundRect(g, ox, oy - 20, 146, 40, 20); g.fill();
      g.strokeStyle = rgba(oc2, 0.95); g.lineWidth = 3; g.stroke();
      g.fillStyle = rgba(oc2, 0.85); roundRect(g, ox + 12, oy + 9, max(6, 122 * clamp(G.ov / 5, 0, 1)), 5, 3); g.fill();
      g.textAlign = 'center';
      textOutlined(g, '⚡ ×2', ox + 73, oy + 3, 20, '#fff27a');
    }
  }

  function drawPops(g) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (var i = 0; i < pops.length; i++) {
      var p = pops[i], f = p.t / p.life;
      var s = f < 0.15 ? lerp(0.4, 1.25, f / 0.15) : f < 0.3 ? lerp(1.25, 1, (f - 0.15) / 0.15) : 1;
      g.save();
      g.globalAlpha = f > 0.7 ? 1 - (f - 0.7) / 0.3 : 1;
      g.translate(p.x, p.y - f * 50); g.scale(s, s);
      textOutlined(g, p.text, 0, 0, p.size, p.col, 'rgba(0,0,0,0.6)');
      g.restore();
    }
    if (banner) {
      var b = banner, t = b.t / b.life;
      var sc = t < 0.12 ? lerp(2.2, 1, t / 0.12) : 1;
      var al = t > 0.8 ? 1 - (t - 0.8) / 0.2 : min(1, t / 0.08);
      // after a moment the banner glides up, shrinks and dims, so the tunnel centre
      // (where the next rows come from) is clear again while the text is still showing
      var up = clamp((t - 0.25) / 0.2, 0, 1); up = up * up * (3 - 2 * up);
      sc *= lerp(1, 0.75, up); al = min(al, lerp(1, 0.6, up));
      g.save(); g.globalAlpha = al;
      g.translate(CX, lerp(250, 165, up)); g.scale(sc, sc);
      textOutlined(g, b.title, 0, 0, 92, b.col, 'rgba(0,0,0,0.6)');
      if (b.sub) textOutlined(g, b.sub, 0, 70, 34, '#ffffff', 'rgba(0,0,0,0.6)');
      g.restore();
    }
    g.globalAlpha = 1;
    g.textBaseline = 'alphabetic';
  }

  /* ------------------------------------------------------------ render */
  var vignette = null, vSpr = null, vKey = -1;
  function drawVortex(g, gx, gy, col, r, a) {
    var k = ((col[0] & 248) << 16) | ((col[1] & 248) << 8) | (col[2] & 248);
    if (vKey !== k) {
      vKey = k; vSpr = vSpr || document.createElement('canvas'); vSpr.width = vSpr.height = 128;
      var gg = vSpr.getContext('2d'), gr = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, '#fff'); gr.addColorStop(0.32, rgba(mix(col, WHITE, 0.5), 0.78)); gr.addColorStop(1, rgba(col, 0));
      gg.fillStyle = gr; gg.fillRect(0, 0, 128, 128);
    }
    g.globalAlpha = a; g.drawImage(vSpr, gx - r, gy - r, r * 2, r * 2); g.globalAlpha = 1;
  }
  // A paused scene is static, so once its effects settle it is kept instead of redrawn
  // every frame. Resize, context restore, late fonts and motion changes draw it again.
  var frozen = false;
  // Reduced motion calms shake, flashes, zoom and confetti.
  var reduced = Kit.motion.reduced();
  Kit.motion.onChange(function (r) { reduced = r; frozen = false; });
  function render() {
    if (frozen && G.state === 'paused') return;
    var g = ctx;
    var shipD = G.D + ZS;
    var zk = G.zone, Z = ZT[zk];
    // camera
    cam.D = G.D; cam.rot = G.rot;
    var bd = G.D / WS;
    cam.bx = (sin(bd * 0.011) * 0.8 + sin(bd * 0.0063 + 1.3) * 0.5) * 28;
    cam.by = (sin(bd * 0.0085 + 2.1) * 0.7 + sin(bd * 0.0051) * 0.4) * 18;
    cam.f = F * (1 - (reduced ? 0 : 0.1 * G.fovKick));
    var bg = Z.bg;
    g.fillStyle = rgb(bg[0], bg[1], bg[2]);
    g.fillRect(0, 0, W, H);
    g.save();
    if (G.shake > 0.1 && !reduced) g.translate((ran() - 0.5) * G.shake * 2, (ran() - 0.5) * G.shake * 2);
    proj(0, 0, FAR);
    var gx = px, gy = py, col = zoneCol(Z, 0, G.t);
    drawVortex(g, gx, gy, col, 105, 0.86 + G.beat * 0.14);
    drawTunnel(g, save.tunnel, G.t, G.beat, 0);
    blend(g, 1);
    drawVortex(g, gx, gy, col, 54, 0.48 + G.beat * 0.15);
    // speed streaks
    g.lineCap = 'round';
    var sl = clamp(G.v * 0.1, 0.5, 2.5);
    for (var i = 0; i < STREAKS.length; i++) {
      var s = STREAKS[i], z = s.d - G.D;
      if (z < NEAR + sl || z > FAR) continue;
      proj(s.a, s.r, z); var x1 = px, y1 = py;
      proj(s.a, s.r, z + sl);
      g.strokeStyle = rgba(mix(col, WHITE, 0.6), 0.5 * fog(z));
      g.lineWidth = clamp(4 / z, 0.5, 4);
      g.beginPath(); g.moveTo(x1, y1); g.lineTo(px, py); g.stroke();
    }
    blend(g, 0);
    // depth-sorted things
    var list = DRAW; list.length = 0;
    for (i = 0; i < obs.length; i++) list.push(obs[i]);
    for (i = 0; i < pick.length; i++) if (!pick[i].taken) list.push(pick[i]);
    list.sort(byFar);
    var gateK = zoneAt(G.D + FAR) ;
    var gates = [];
    for (var k = zk + 1; k <= gateK; k++) gates.push(k);
    var gi = gates.length - 1;
    drawBestRingOrdered(g, list, gates, gi, shipD);
    // ship
    if (G.state !== 'dying' && G.state !== 'over') drawShip(g);
    drawParts(g);
    g.restore();
    // flash
    if (G.flash > 0.01) {
      g.fillStyle = rgba(G.flashCol, reduced ? min(G.flash * 0.7, 0.2) : G.flash * 0.7);
      g.fillRect(0, 0, W, H);
    }
    if (!vignette) {
      vignette = g.createRadialGradient(CX, CY, 260, CX, CY, 780);
      vignette.addColorStop(0, 'rgba(0,0,0,0)'); vignette.addColorStop(1, 'rgba(0,0,0,0.55)');
    }
    g.fillStyle = vignette; g.fillRect(0, 0, W, H);
    if (G.state === 'play' || G.state === 'dying' || G.state === 'paused') drawHUD(g);
    if (G.state !== 'paused') drawPops(g);
    // freeze once the shake, flash and zoom kick have settled
    frozen = G.state === 'paused' && G.shake <= 0.1 && G.flash <= 0.01 && G.fovKick <= 0;
  }
  var DRAW = [];
  function farOf(o) { return o.len != null ? o.d + o.len : o.d; }
  function byFar(a, b) { return farOf(b) - farOf(a); }
  function drawBestRingOrdered(g, list, gates, gi, shipD) {
    var bestDrawn = !bestRingOn();
    for (var i = 0; i < list.length; i++) {
      var o = list[i], f = farOf(o);
      while (gi >= 0 && ZT[gates[gi]].start > f) { drawGate(g, gates[gi]); gi--; }
      if (!bestDrawn && G.ringD > f) { drawBestRing(g); bestDrawn = true; }
      if (o.len != null) drawBlock(g, o, shipD); else drawPickup(g, o);
    }
    while (gi >= 0) { drawGate(g, gates[gi]); gi--; }
    if (!bestDrawn) drawBestRing(g);
  }

  /* ------------------------------------------------------------ gameplay */
  var mouse = { down: false, x: CX };
  function theta() { return PI / 2 - G.rot; }

  function botTarget() {
    var sD = G.D + ZS;
    for (var i = 0; i < path.length; i++) if (path[i].d + path[i].len > sD - 0.05) return path[i].a;
    return null;
  }
  function botInput() { var t = botTarget(); return t == null ? 0 : steerTo(t); }
  function steerTo(a) {
    var th = theta();
    var d = angDiff(a, th);
    if (abs(d) < 0.05) return 0;
    if (abs(d) < abs(G.rotVel) * 0.06) return 0;
    return d > 0 ? -1 : 1;
  }

  function resetWorld(speed) {
    obs.length = 0; pick.length = 0; path.length = 0;
    G.D = 0; G.rot = 0; G.rotVel = 0; G.v = speed; G.zone = 1; zCache = 1;
    // Streaks left far down the previous run's tunnel would never come back into view.
    for (var i = 0; i < STREAKS.length; i++) STREAKS[i].d = rnd(NEAR + 1, FAR);
    genReset(13, PI / 2);
  }

  function startGame() {
    hideAll();
    Kit.keys.reset();
    resetWorld(ZT[1].v);
    G.state = 'play'; G.runActive = true; G.committed = false;
    G.runT = 0; G.lastWhoosh = 0; G.score = 0; G.bonus = 0; G.orbsRun = 0; G.closeRun = 0; G.streak = 0; G.bestStreak = 0; G.lastCloseT = -9;
    G.lastCloseRow = -1; G.shieldsRun = 0; G.shield = false; G.invuln = 0; G.ov = 0; G.ovS = false; G.bsT = 0; G.bsN = 0;
    G.passedBest = false; G.runMissions = [];
    G.orbStreak = 0; G.zoneOrbs = 0; G.flash = 0.6; G.flashCol = ZT[1].col; G.fovKick = 1; G.dispScore = 0; G.missionTimer = 0;
    G.ringD = bestRingD();
    PS.length = 0; pops.length = 0;
    save.runs++; persist();
    Kit.stats.round('endless');
    showBanner('انطلق!', 'استعد للسرعة!', rgba(ZT[1].col, 1), 0.95);
    Sfx.go();
    $('pauseBtn').hidden = false;
    checkMissions();
  }

  function enterZone(k) {
    G.zone = k;
    var Z = ZT[k], col = zoneCol(Z, 0, G.t);
    if (G.state !== 'play') return;
    showBanner('المنطقة ' + k, Z.name + ' - أسرع!', rgba(col, 1), 2);
    G.flash = 0.55; G.flashCol = col.slice(); G.fovKick = 1; G.shake = max(G.shake, 6);
    Sfx.zone();
    // reward for reaching a new zone: bonus orbs (makes shop unlocks come faster)
    var zb = min(40, 5 * (k - 1));
    if (zb > 0) {
      G.orbsRun += zb; G.zoneOrbs = (G.zoneOrbs || 0) + zb;
      // shown under the orb counter (it floats up into it), away from the tunnel centre
      pop('+' + zb, 96, 200, '#ffd23f', 40, 1.4);
      pop('مكافأة المنطقة', 96, 236, '#fff6c0', 22, 1.4);
      Sfx.orb(10);
    }
    for (var i = 0; i < 40; i++) {
      var a = ran() * TAU, sp = rnd(300, 900);
      part(CX, CY, cos(a) * sp, sin(a) * sp, rnd(0.4, 0.9), rnd(3, 7), rgba(col, 1), 1);
    }
    checkMissions();
  }

  function nearMiss() {
    G.closeRun++;
    G.streak = (G.runT - G.lastCloseT < 3.5) ? G.streak + 1 : 1;
    G.lastCloseT = G.runT;
    if (G.streak > G.bestStreak) G.bestStreak = G.streak;
    var pts = min(50, 10 * G.streak);
    G.bonus += pts;
    var col = rgba(mix(zoneCol(ZT[G.zone], 0, G.t), WHITE, 0.3), 1);
    pop('على الحافة!', SHIP_X + rnd(-20, 20), SHIP_Y - 92, col, 44 + min(G.streak, 5) * 3, 0.9);
    if (G.streak > 1) pop('×' + G.streak, SHIP_X - 150, SHIP_Y - 40, '#ff5ad0', 40 + min(G.streak, 6) * 4, 0.9);
    pop('+' + pts, SHIP_X + 110, SHIP_Y - 40, '#ffd23f', 28, 0.8);
    for (var i = 0; i < 14; i++) {
      var a = rnd(-PI, 0), sp = rnd(150, 420);
      part(SHIP_X + rnd(-30, 30), SHIP_Y - 10, cos(a) * sp, sin(a) * sp, rnd(0.4, 0.8), rnd(7, 13), i % 2 ? '#ffffff' : col, 2, 300);
    }
    G.bump = 1; G.flash = max(G.flash, 0.12); G.flashCol = [255, 255, 255];
    Sfx.close(G.streak);
    if (G.closeRun >= 3 && G.streak >= 3 && G.streak % 3 === 0) {
      G.ov = 5; G.ovS = true;
      showBanner('الاندفاع الذهبي! ⚡', 'درع قوس قزح ×2!', '#ffd23f', 1.7);
      G.flash = max(G.flash, 0.4); G.flashCol = [255, 220, 80]; G.fovKick = max(G.fovKick, 0.85); G.shake = max(G.shake, 7);
      burst(SHIP_X, SHIP_Y, 20, '#ffd23f', 440, 0.65, 8, 2, 0);
      part(SHIP_X, SHIP_Y, 0, 0, 0.5, 130, '#ff5ad0', 4);
      Sfx.overdrive();
    }
  }

  function collect(p) {
    p.taken = true;
    if (p.kind === 'boost') {
      G.bsT = 1.6; G.bsN++;
      var bp = G.ov > 0 ? 50 : 25;
      G.bonus += bp; G.fovKick = 1.15; G.bump = 1; G.squash = 0.8;
      G.flash = max(G.flash, 0.22); G.flashCol = [255, 215, 70]; G.shake = max(G.shake, 5);
      pop('بوابة سرعة! ⚡', SHIP_X, SHIP_Y - 102, '#ffd23f', 42, 0.95);
      pop('+' + bp, SHIP_X + 110, SHIP_Y - 46, '#fff6c0', 30, 0.85);
      burst(SHIP_X, SHIP_Y, 18, '#ffd23f', 480, 0.55, 7, 1, 0);
      part(SHIP_X, SHIP_Y, 0, 0, 0.45, 130, '#ffd23f', 4);
      Sfx.boost();
      return;
    }
    if (p.kind === 'shield') {
      G.shield = true; G.shieldsRun++;
      pop('درع!', SHIP_X, SHIP_Y - 100, '#8ff4ff', 46, 1);
      burst(SHIP_X, SHIP_Y, 24, '#8ff4ff', 400, 0.6, 7, 2, 0);
      part(SHIP_X, SHIP_Y, 0, 0, 0.5, 90, '#8ff4ff', 4);
      Sfx.shieldGet();
      return;
    }
    var mult = G.ov > 0 ? 2 : 1;
    G.orbsRun += mult;
    if (mult > 1) G.bonus += 4;
    G.orbStreak = G.orbStreakT > 0 ? G.orbStreak + 1 : 0;
    G.orbStreakT = 1.2;
    G.bump = max(G.bump, 0.6);
    pop('+' + mult, SHIP_X + rnd(-40, 40), SHIP_Y - 60, mult > 1 ? '#fff27a' : '#ffd23f', mult > 1 ? 34 : 28, 0.6);
    burst(SHIP_X, SHIP_Y - 20, 10, '#ffd23f', 320, 0.45, 6, 2, 200);
    part(SHIP_X, SHIP_Y - 10, 0, 0, 0.35, 50, '#ffd23f', 4);
    Sfx.orb(G.orbStreak);
  }

  function breakRow(o, fCol, msg, mCol, rb) {
    G.invuln = 1.1; o.broken = 0.001;
    for (var i = 0; i < obs.length; i++) if (obs[i].row === o.row) obs[i].broken = 0.001;
    G.shake = 12; G.flash = 0.45; G.flashCol = fCol;
    pop(msg, CX, SHIP_Y - 120, mCol, 40, 1.2);
    for (i = 0; i < 22; i++) {
      var a = ran() * TAU, sp = rnd(200, 660);
      part(SHIP_X, SHIP_Y - 20, cos(a) * sp, sin(a) * sp - 100, rnd(0.6, 1.1), rnd(10, 20), rb ? rgba(hsv(i * 28, 0.9, 1, OVR_C), 1) : rgba(o.c, 1), 3, 700, rnd(-10, 10));
    }
    Sfx.shieldBreak();
  }
  function hitBlock(o) {
    if (G.invincible || G.invuln > 0) return;
    if (G.ov > 0 && G.ovS) { G.ovS = false; breakRow(o, [255, 215, 70], 'تحطيم قوس قزح!', '#ffd23f', 1); return; }
    if (G.shield) { G.shield = false; breakRow(o, [140, 230, 255], 'الدرع أنقذك!', '#8ff4ff', 0); return; }
    die(o);
  }

  function die(o) {
    G.state = 'dying'; G.dyingT = 0;
    G.shake = 24; G.flash = 1; G.flashCol = [255, 255, 255];
    $('pauseBtn').hidden = true;
    var sk = shipSkin(), cols = [sk.body, sk.trim, sk.dark, sk.flame[1]];
    if (sk.rainbow) cols = ['#ff5a5a', '#ffd23f', '#3ddc84', '#19e6ff', '#b44dff'];
    for (var i = 0; i < 22; i++) {
      var a = rnd(-PI, 0.3) + (ran() < 0.2 ? PI : 0), sp = rnd(250, 820);
      part(SHIP_X + rnd(-20, 20), SHIP_Y + rnd(-15, 15), cos(a) * sp, sin(a) * sp, rnd(1.0, 1.8), rnd(9, 22), cols[i % cols.length], 3, 900, rnd(-14, 14));
    }
    var oc = rgba(o ? o.c : WHITE, 1);
    for (i = 0; i < 40; i++) {
      a = ran() * TAU; sp = rnd(200, 1100);
      part(SHIP_X, SHIP_Y, cos(a) * sp, sin(a) * sp, rnd(0.4, 1.0), rnd(4, 9), i % 3 ? oc : '#ffffff', 1, 400);
    }
    part(SHIP_X, SHIP_Y, 0, 0, 0.6, 260, '#ffffff', 4);
    part(SHIP_X, SHIP_Y, 0, 0, 0.9, 420, oc, 4);
    Sfx.crash();
    Wind.set(0);
    // play stats: a crash ends the run (quits from pause or menu are counted by Kit)
    Kit.stats.end('end', G.score);
    finalizeRun();
  }

  function finalizeRun() {
    if (!G.runActive) return;
    checkMissions();
    G.runActive = false;
    G.wasBest = G.score > save.best;
    G.prevBest = save.best;
    if (G.wasBest) { save.best = G.score; save.bestD = G.D; }
    save.bestZone = max(save.bestZone, G.zone);
    save.orbs += G.orbsRun; save.orbsTotal += G.orbsRun; save.closeTotal += G.closeRun;
    save.recOrbs = max(save.recOrbs, G.orbsRun - (G.zoneOrbs || 0)); // picked orbs only (zone bonus excluded)
    save.recClose = max(save.recClose, G.closeRun);
    save.recStreak = max(save.recStreak, G.bestStreak);
    save.recShield = max(save.recShield, G.shieldsRun);
    persist();
    checkMissions();
  }

  /* ------------------------------------------------------------ missions */
  function doneCount() { var n = 0; for (var i = 0; i < TB.MISSIONS.length; i++) if (save.mdone[i]) n++; return n; }
  function activeMissions() {
    var out = [];
    for (var i = 0; i < TB.MISSIONS.length && out.length < 3; i++) if (!save.mdone[i]) out.push(i);
    return out;
  }
  function mVal(m) {
    var r = G.runActive;
    switch (m.t) {
      case 'dist': return max(save.best, r ? G.score : 0);
      case 'zone': return max(save.bestZone, r ? G.zone : 0);
      case 'orbsRun': return max(save.recOrbs, r ? G.orbsRun - (G.zoneOrbs || 0) : 0);
      case 'closeRun': return max(save.recClose, r ? G.closeRun : 0);
      case 'combo': return max(save.recStreak, r ? G.bestStreak : 0);
      case 'shield': return max(save.recShield, r ? G.shieldsRun : 0);
      case 'runs': return save.runs;
      case 'orbsTotal': return save.orbsTotal + (r ? G.orbsRun : 0);
      case 'closeTotal': return save.closeTotal + (r ? G.closeRun : 0);
    }
    return 0;
  }
  function checkMissions() {
    for (var guard = 0; guard < 10; guard++) {
      var act = activeMissions(), done = -1;
      for (var i = 0; i < act.length; i++) if (mVal(TB.MISSIONS[act[i]]) >= TB.MISSIONS[act[i]].n) { done = act[i]; break; }
      if (done < 0) break;
      var m = TB.MISSIONS[done];
      save.mdone[done] = 1; save.orbs += m.r; persist();
      G.runMissions.push(done);
      toast('مهمة منجزة! ' + TB.missionText(m), false, '+' + m.r);
      Sfx.mission();
    }
    refreshBadges();
  }
  var toastBox = $('toasts');
  function toast(text, gold, reward) {
    var el = document.createElement('div');
    el.className = 'toast' + (gold ? ' gold' : '');
    el.innerHTML = '<i class="orb"></i>';
    el.appendChild(document.createTextNode(text));
    if (reward) { var rb = document.createElement('bdi'); rb.dir = 'ltr'; rb.className = 'rew'; rb.textContent = reward; el.appendChild(rb); }
    toastBox.appendChild(el);
    while (toastBox.children.length > 3) toastBox.removeChild(toastBox.firstChild);
    setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 2700);
  }

  /* -------------------------------------------------------------- update */
  function update(dt) {
    G.t += dt;
    // beat pulse for the walls, on the game clock (about 132 bpm in play, 96 on the title)
    if (G.state === 'paused') G.beat = 0; // keep the scene behind the pause panel still
    else { var ph = (G.t * (G.state === 'play' ? 2.2 : 1.6)) % 1; G.beat = max(0, 1 - ph * 5); }
    G.shake = max(0, G.shake - dt * 45);
    G.flash = max(0, G.flash - dt * 2.2);
    G.squash = max(0, G.squash - dt * 5);
    G.bump = max(0, G.bump - dt * 5);
    G.fovKick = max(0, G.fovKick - dt * 1.6);
    G.orbStreakT -= dt;
    for (var i = pops.length - 1; i >= 0; i--) { pops[i].t += dt; if (pops[i].t >= pops[i].life) pops.splice(i, 1); }
    if (banner) { banner.t += dt; if (banner.t >= banner.life) banner = null; }

    if (G.state === 'play') updatePlay(dt);
    else if (G.state === 'title') updateAttract(dt);
    else if (G.state === 'dying') {
      G.dyingT += dt;
      updateParts(dt * (G.dyingT < 0.35 ? 0.35 : 1));
      if (G.dyingT > 1.05) showOver();
    } else if (G.state === 'over') {
      G.overT += dt;
      G.rot += dt * 0.12;
      updateParts(dt);
      if (G.dispScore < G.score) {
        G.dispScore = min(G.score, G.dispScore + max(1, G.score * dt * 1.6));
        $('oScore').textContent = Kit.fmt(G.dispScore);
      }
      if (G.wasBest && !reduced && ran() < dt * 14) confetti(1);
    }
    if (G.state !== 'play') Wind.set(0);
    Kit.keys.endFrame();
  }

  function updateStreaks() {
    for (var i = 0; i < STREAKS.length; i++) {
      var s = STREAKS[i];
      if (s.d - G.D < NEAR) { s.d = G.D + rnd(FAR * 0.4, FAR); s.a = ran() * TAU; s.r = rnd(0.55, 0.95); }
    }
  }

  function updateAttract(dt) {
    G.v += (11 * WS - G.v) * dt;
    var inp = botInput();
    var rm = rotMaxFor(G.v) * 0.8;
    G.rotVel += (inp * rm - G.rotVel) * (1 - M.exp(-dt * 10));
    G.rot += G.rotVel * dt;
    G.D += G.v * dt;
    var k = zoneAt(G.D + ZS);
    if (k !== G.zone) G.zone = k;
    if (G.D > ZT[2].start - 22) { resetWorld(11 * WS); } // loop the demo inside zone 1
    while (gen.d < G.D + FAR + 16) genStep();
    cleanup();
    updateStreaks();
    updateParts(dt);
  }

  function cleanup() {
    var i;
    for (i = obs.length - 1; i >= 0; i--) if (obs[i].d + obs[i].len < G.D - 1) { obs[i] = obs[obs.length - 1]; obs.pop(); }
    for (i = pick.length - 1; i >= 0; i--) if (pick[i].d < G.D - 1 || pick[i].taken) { pick[i] = pick[pick.length - 1]; pick.pop(); }
    while (path.length && path[0].d + path[0].len < G.D + ZS - 6) path.shift();
  }

  function updatePlay(dt) {
    G.runT += dt;
    var inp = 0;
    if (Kit.keys.anyDown(['ArrowLeft', 'KeyA'])) inp -= 1;
    if (Kit.keys.anyDown(['ArrowRight', 'KeyD'])) inp += 1;
    if (mouse.down) inp += mouse.x < CX ? -1 : 1;
    inp = clamp(inp, -1, 1);
    if (G.autopilot === 'sloppy') { // test bot that notices each new gap late (human-like)
      G.lagBuf = G.lagBuf || [];
      G.lagBuf.push(botTarget());
      var lt = G.lagBuf.length > G.lagN ? G.lagBuf.shift() : null;
      inp = lt == null ? 0 : steerTo(lt);
    } else if (G.autopilot) inp = botInput();
    var rm = rotMaxFor(G.v);
    if (inp !== 0 && inp !== G.lastInp) G.squash = 1;
    G.lastInp = inp;
    G.rotVel += (inp * rm - G.rotVel) * (1 - M.exp(-dt * (inp === 0 ? 20 : 24))); // snappy: full spin speed in ~0.1 s, quick stop
    G.rot += G.rotVel * dt;
    Wind.set(min(1, abs(G.rotVel) / rm));
    // drift sparks off the wing tip when spinning hard
    if (abs(G.rotVel) > rm * 0.7 && ran() < 0.6) {
      var sgn = G.rotVel > 0 ? 1 : -1;
      part(SHIP_X + sgn * 30, SHIP_Y + 14, sgn * rnd(60, 200), rnd(40, 160), 0.3, rnd(3, 5), rgba(zoneCol(ZT[G.zone], 0, G.t), 1), 1);
    }
    // engine sparkles
    var sk = shipSkin();
    if (ran() < (G.bsT > 0 || G.ov > 0 ? 0.95 : 0.7)) {
      var ecol = G.ov > 0 || sk.rainbow ? 'hsl(' + ((G.t * 320) % 360) + ',100%,62%)' : (G.bsT > 0 ? '#ffd23f' : sk.flame[1]);
      part(SHIP_X + rnd(-10, 10), SHIP_Y + 26, rnd(-30, 30), rnd(120, G.bsT > 0 ? 360 : 260), 0.25, rnd(3, G.bsT > 0 ? 8 : 6), ecol, G.bsT > 0 ? 1 : 0);
    }

    // speed and zones
    if (G.ov > 0) { G.ov = max(0, G.ov - dt); if (!G.ov) G.ovS = false; }
    if (G.bsT > 0) G.bsT = max(0, G.bsT - dt);
    var sD0 = G.D + ZS;
    var k = zoneAt(sD0);
    if (k !== G.zone) enterZone(k);
    var Z = ZT[k];
    var tv = Z.v + clamp((sD0 - Z.start) / Z.len, 0, 1) * 1.5 * WS + (G.bsT > 0 ? 7.5 * WS * (G.bsT / 1.6) : 0);
    G.v += (tv - G.v) * (1 - M.exp(-dt * (G.bsT > 0 ? 6 : 2.5)));
    var prevS = sD0;
    G.D += G.v * dt;
    var sD = G.D + ZS, th = theta();
    G.score = flr(G.D / WS) + G.bonus;
    if (!G.passedBest && save.best >= 100 && G.score > save.best) {
      G.passedBest = true;
      // a near-miss bonus can break the record before the easing ring catches up: meet the ship now
      G.ringD = min(G.ringD, G.D + ZS);
      showBanner('رقم قياسي جديد!', 'استمر!', '#ffd23f', 1.6);
      Sfx.newBest(); confetti(30);
    }
    // ease the gold ring toward the record so a near-miss bonus slides it closer instead of jumping
    if (!G.passedBest) G.ringD += (bestRingD() - G.ringD) * (1 - M.exp(-dt * 6));
    if (G.invuln > 0) G.invuln -= dt;

    while (gen.d < G.D + FAR + 16) genStep();

    // obstacles
    var lastRowPassed = -1;
    for (var i = 0; i < obs.length; i++) {
      var o = obs[i];
      if (o.broken) { o.broken += dt; continue; }
      if (o.done) continue;
      if (o.d + o.len < prevS - 0.05) {
        o.done = true;
        if (o.minGap < NEARMISS && o.row !== G.lastCloseRow && G.state === 'play') { G.lastCloseRow = o.row; nearMiss(); }
        if (o.row !== lastRowPassed) { lastRowPassed = o.row; if (G.runT - G.lastWhoosh > 0.25) { G.lastWhoosh = G.runT; Sfx.whoosh(); } }
        continue;
      }
      if (o.d > sD + 0.05) continue;
      var off = o.spin * (o.d - sD), A0 = o.a0 + off, span = o.a1 - o.a0;
      var x = mod(th + HIT - A0, TAU);
      if (x < span + 2 * HIT) {
        if (G.invincible || G.invuln > 0) continue;
        hitBlock(o);
        if (G.state !== 'play') return;
        continue;
      }
      var gd = min(x - span - 2 * HIT, TAU - x);
      if (gd < o.minGap) o.minGap = gd;
    }
    // pickups
    for (i = 0; i < pick.length; i++) {
      var p = pick[i];
      if (p.taken) continue;
      if (G.ov > 0 && p.kind === 'orb' && p.d > prevS - 0.5 && p.d < sD + 9) p.a += angDiff(th, p.a) * min(1, dt * 11);
      if (p.d > sD + 0.4 || p.d < prevS - 0.4) continue;
      var rad = p.kind === 'boost' ? 0.34 : (G.ov > 0 ? 0.42 : 0.27);
      if (abs(angDiff(p.a, th)) < rad) collect(p);
    }
    cleanup();
    updateStreaks();
    updateParts(dt);
    G.missionTimer = (G.missionTimer || 0) - dt;
    if (G.missionTimer <= 0) { G.missionTimer = 0.3; checkMissions(); }
  }

  function confetti(n) {
    var cols = ['#ffd23f', '#ff5ad0', '#19e6ff', '#7dff3a', '#ffffff', '#ff7a1f'];
    if (reduced) n = min(n, 6);
    for (var i = 0; i < n; i++) {
      part(rnd(0, W), -10, rnd(-60, 60), rnd(80, 260), rnd(1.6, 2.6), rnd(7, 12), cols[i % cols.length], 3, 160, rnd(-6, 6));
    }
  }

  /* ------------------------------------------------------------------ UI */
  var screens = ['title', 'hangar', 'missions', 'pause', 'over'];
  function hideAll() { screens.forEach(function (s) { $(s).hidden = true; }); G.modal = null; blurActive(); }
  function blurActive() { try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* ignore */ } }

  function showTitle() {
    hideAll();
    G.state = 'title'; G.runActive = false; G.ov = 0; G.ovS = false; G.bsT = 0;
    resetWorld(11 * WS);
    PS.length = 0; pops.length = 0; banner = null;
    $('title').hidden = false;
    $('pauseBtn').hidden = true;
    $('tBest').textContent = Kit.fmt(save.best) + ' م';
    $('tZone').textContent = save.bestZone;
    $('tOrbs').textContent = Kit.fmt(save.orbs);
    refreshBadges();
  }

  function cheapestLocked() {
    var best = null;
    TB.SHIPS.concat(TB.TUNNELS).forEach(function (it) {
      var owned = save.ships.indexOf(it.id) >= 0 || save.tunnels.indexOf(it.id) >= 0;
      if (!owned && (!best || it.price < best.price)) best = it;
    });
    return best;
  }
  function refreshBadges() {
    var c = cheapestLocked();
    $('hangarBadge').hidden = !(c && save.orbs >= c.price);
    var mb = $('missionBadge');
    mb.hidden = doneCount() === save.mSeen || activeMissions().length === 0;
    mb.textContent = '!';
  }

  function showOver() {
    G.state = 'over'; G.overT = 0;
    hideAll();
    $('over').hidden = false;
    G.dispScore = 0;
    $('oScore').textContent = '0';
    $('oNewBest').hidden = !G.wasBest;
    var line = $('oLine');
    line.className = 'oline';
    if (G.wasBest) line.textContent = G.prevBest > 0 ? 'رقمك السابق: ' + Kit.fmt(G.prevBest) + ' م' : 'أول رقم قياسي لك!';
    else if (save.best - G.score <= max(40, save.best * 0.15)) { line.textContent = 'قريب جدًا! ينقصك ' + Kit.fmt(save.best - G.score + 1) + ' م فقط لتحطيم رقمك!'; line.className = 'oline close'; }
    else line.textContent = 'أفضل نتيجة: ' + Kit.fmt(save.best) + ' م';
    var Z = ZT[G.zone];
    $('oZone').textContent = G.zone;
    $('oZone').style.color = rgba(zoneCol(Z, 0, G.t), 1);
    $('oOrbs').textContent = G.orbsRun;
    $('oClose').textContent = G.closeRun;
    var om = $('oMissions'); om.innerHTML = '';
    G.runMissions.forEach(function (i, n) {
      if (n > 2) return;
      var d = document.createElement('div'); d.className = 'om';
      d.textContent = '✔ ' + TB.missionText(TB.MISSIONS[i]) + ' ';
      var rb = document.createElement('bdi'); rb.dir = 'ltr'; rb.className = 'rew';
      rb.innerHTML = '+' + TB.MISSIONS[i].r + ' <i class="orb"></i>';
      d.appendChild(rb);
      om.appendChild(d);
    });
    if (G.runMissions.length > 3) {
      var more = document.createElement('div'); more.className = 'om';
      var mn = G.runMissions.length - 3;
      more.textContent = mn === 1 ? 'ومهمة أخرى!' : mn === 2 ? 'ومهمتان أخريان!' : 'و' + TB.count(mn, ['', '', 'مهمات', 'مهمة']) + ' أخرى!';
      om.appendChild(more);
    }
    showUnlock(true);
    if (G.wasBest && G.prevBest > 0) { Sfx.newBest(); confetti(60); }
    else if (G.wasBest) confetti(40);
    refreshBadges();
  }
  function showUnlock(anim) {
    var c = cheapestLocked(), u = $('oUnlock');
    if (!c) { u.hidden = true; return; }
    var ready = save.orbs >= c.price, pct = min(100, save.orbs / c.price * 100).toFixed(1) + '%';
    u.hidden = false; u.className = 'unlock' + (ready ? ' ready' : '');
    $('oUnlockText').innerHTML = ready ? 'يمكنك الآن فتح <b>' + c.name + '</b> من المتجر!'
      : 'باقٍ لك <b>' + Kit.fmt(c.price - save.orbs) + '</b> <i class="orb"></i> لتفتح <b>' + c.name + '</b>!';
    if (anim) { $('oUnlockFill').style.width = '0%'; setTimeout(function () { $('oUnlockFill').style.width = pct; }, 60); }
    else $('oUnlockFill').style.width = pct;
  }

  function pauseGame() {
    if (G.state !== 'play') return;
    G.state = 'paused';
    $('pause').hidden = false;
    $('pauseBtn').hidden = true;
    mouse.down = false;
    Wind.set(0);
    Sfx.pause();
  }
  function resumeGame() {
    if (G.state !== 'paused') return;
    hideAll();
    G.state = 'play';
    $('pauseBtn').hidden = false;
    Kit.keys.reset();
    Sfx.resume();
  }
  function toMenu() {
    if (G.runActive) finalizeRun();
    showTitle();
  }

  /* hangar */
  var hangarTab = 'ships';
  function openHangar() {
    G.modal = 'hangar';
    $('hangar').hidden = false;
    renderHangar();
  }
  function closeModal() {
    if (!G.modal) return;
    $(G.modal).hidden = true;
    G.modal = null;
    blurActive();
    if (G.state === 'title') { $('tOrbs').textContent = Kit.fmt(save.orbs); }
    if (G.state === 'over') showOver2();
    refreshBadges();
    Sfx.click();
  }
  function showOver2() { $('over').hidden = false; showUnlock(false); }
  function renderHangar() {
    $('hOrbs').textContent = Kit.fmt(save.orbs);
    var items = hangarTab === 'ships' ? TB.SHIPS : TB.TUNNELS;
    var owned = hangarTab === 'ships' ? save.ships : save.tunnels;
    var eq = hangarTab === 'ships' ? save.ship : save.tunnel;
    var grid = $('grid');
    grid.innerHTML = '';
    items.forEach(function (it, idx) {
      var card = document.createElement('div');
      var have = owned.indexOf(it.id) >= 0;
      var cls = have ? (eq === it.id ? 'equipped' : 'owned') : (save.orbs >= it.price ? 'buy' : 'locked');
      card.className = 'card ' + cls;
      card.setAttribute('data-id', it.id);
      var cv = document.createElement('canvas'); cv.width = 340; cv.height = 208;
      card.appendChild(cv);
      var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = it.name; card.appendChild(nm);
      var pr = document.createElement('div'); pr.className = 'pr';
      if (have) pr.textContent = eq === it.id ? 'مُختارة' : 'اختر';
      else pr.innerHTML = '<i class="orb"></i> ' + Kit.fmt(it.price);
      card.appendChild(pr);
      card.addEventListener('click', function () { hangarClick(it, card); });
      grid.appendChild(card);
      drawPreview(cv, it, idx);
    });
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('on', t.getAttribute('data-tab') === hangarTab); });
  }
  function hangarClick(it, card) {
    var isShip = hangarTab === 'ships';
    var owned = isShip ? save.ships : save.tunnels;
    if (owned.indexOf(it.id) >= 0) {
      if (isShip) save.ship = it.id; else save.tunnel = it.id;
      persist(); Sfx.equip(); renderHangar();
      return;
    }
    if (save.orbs < it.price) {
      card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake');
      Sfx.deny();
      return;
    }
    save.orbs -= it.price;
    owned.push(it.id);
    if (isShip) save.ship = it.id; else save.tunnel = it.id;
    persist();
    Sfx.buy();
    toast('تم الفتح: ' + it.name + '!', true);
    renderHangar();
    var c2 = document.querySelector('.card[data-id="' + it.id + '"]');
    if (c2) c2.classList.add('bought');
  }
  function drawPreview(cv, it, idx) {
    var g = cv.getContext('2d');
    var sc = 208 / 720;
    g.save();
    g.scale(sc, sc);
    g.translate((340 / sc - W) / 2, 0);
    var saved = { D: cam.D, rot: cam.rot, bx: cam.bx, by: cam.by, f: cam.f };
    cam.D = 3; cam.bx = 0; cam.by = 0; cam.f = F;
    if (hangarTab === 'ships') {
      cam.rot = 0;
      var Z = ZT[1];
      g.fillStyle = rgb(Z.bg[0], Z.bg[1], Z.bg[2]); g.fillRect(0, 0, W, H);
      drawTunnel(g, 'grid', 0, 0, 1, 1.6);
      g.restore(); g.save();
      g.fillStyle = 'rgba(4,6,18,0.35)'; g.fillRect(0, 0, 340, 208);
      g.translate(170, 108); g.scale(70, 70);
      TB.drawShip(g, it, 0.5, 0.35);
    } else {
      cam.rot = 0.25;
      var zk = [1, 2, 3, 4, 5, 6, 7, 2, 5, 1][idx % 10];
      var Z2 = ZT[zk];
      g.fillStyle = rgb(Z2.bg[0], Z2.bg[1], Z2.bg[2]); g.fillRect(0, 0, W, H);
      drawTunnel(g, it.id, 1.3, 0.5, zk, 2.2);
    }
    g.restore();
    cam.D = saved.D; cam.rot = saved.rot; cam.bx = saved.bx; cam.by = saved.by; cam.f = saved.f;
  }

  /* missions screen */
  function openMissions() {
    G.modal = 'missions';
    $('missions').hidden = false;
    $('mOrbs').textContent = Kit.fmt(save.orbs);
    var doneN = doneCount();
    save.mSeen = doneN; persist(); refreshBadges();
    $('mCount').textContent = doneN + ' / ' + TB.MISSIONS.length + ' مكتملة';
    var list = $('mList'); list.innerHTML = '';
    var act = activeMissions();
    if (!act.length) {
      list.innerHTML = '<div class="mdone">أنجزت كل المهمات! أنت <b>بطل النفق</b> الحقيقي.<br>واصل تحطيم رقمك القياسي!</div>';
      return;
    }
    act.forEach(function (idx) {
      var m = TB.MISSIONS[idx], v = min(mVal(m), m.n);
      var row = document.createElement('div'); row.className = 'mission';
      row.innerHTML = '<div class="mnum">' + (idx + 1) + '</div><div class="mbody"><div class="mtext"></div>' +
        '<div class="mbar"><div class="mfill" style="width:' + (v / m.n * 100).toFixed(1) + '%"></div></div>' +
        '<div class="mprog">' + Kit.fmt(v) + ' من ' + Kit.fmt(m.n) + '</div></div>' +
        '<div class="mrew"><i class="orb"></i><bdi dir="ltr">+' + m.r + '</bdi></div>';
      row.querySelector('.mtext').textContent = TB.missionText(m);
      list.appendChild(row);
    });
  }

  /* ------------------------------------------------------------- input */
  function onBtn(id, fn) {
    $(id).addEventListener('click', function (e) { e.stopPropagation(); A.unlock(); fn(); if (e.detail > 0) blurActive(); });
  }
  onBtn('playBtn', function () { Sfx.click(); startGame(); });
  onBtn('hangarBtn', function () { Sfx.click(); openHangar(); });
  onBtn('missionsBtn', function () { Sfx.click(); openMissions(); });
  onBtn('resumeBtn', resumeGame);
  onBtn('restartBtn', function () { if (G.runActive) finalizeRun(); startGame(); });
  onBtn('menuBtn1', function () { Sfx.click(); toMenu(); });
  onBtn('againBtn', function () { startGame(); });
  onBtn('hangarBtn2', function () { Sfx.click(); $('over').hidden = true; openHangar(); });
  onBtn('menuBtn2', function () { Sfx.click(); toMenu(); });
  onBtn('pauseBtn', pauseGame);
  $('pauseBtn').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  document.querySelectorAll('.back').forEach(function (b) {
    b.addEventListener('click', function (e) { e.stopPropagation(); closeModal(); });
  });
  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function (e) {
      e.stopPropagation(); hangarTab = t.getAttribute('data-tab'); Sfx.click(); renderHangar(); if (e.detail > 0) blurActive();
    });
  });

  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Enter' || c === 'Space') e.preventDefault();
    if (e.repeat) return;
    if (G.modal) {
      if (c === 'Escape' || c === 'Backspace') closeModal();
      return;
    }
    switch (G.state) {
      case 'title':
        if (c === 'Enter' || c === 'Space') startGame();
        break;
      case 'play':
        if (c === 'KeyP' || c === 'Escape') pauseGame();
        break;
      case 'paused':
        if (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space') resumeGame();
        else if (c === 'KeyR') { finalizeRun(); startGame(); }
        break;
      case 'dying':
        if ((c === 'Enter' || c === 'Space' || c === 'KeyR') && G.dyingT > 0.5) startGame();
        break;
      case 'over':
        if ((c === 'Enter' || c === 'Space' || c === 'KeyR') && G.overT > 0.25) startGame();
        else if (c === 'Escape') toMenu();
        break;
    }
  });
  window.addEventListener('pointerdown', function (e) {
    if (G.state !== 'play' || e.button !== 0) return;
    if (e.target !== canvas && e.target !== document.body && e.target !== ui) return;
    mouse.down = true; mouse.x = view.toLogical(e.clientX, e.clientY).x;
  });
  window.addEventListener('pointermove', function (e) { if (mouse.down) mouse.x = view.toLogical(e.clientX, e.clientY).x; });
  window.addEventListener('pointerup', function () { mouse.down = false; });
  canvas.addEventListener('pointerdown', function () { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } });

  var muteBtn = Kit.muteButton();
  muteBtn.setAttribute('aria-label', 'الصوت'); muteBtn.title = 'الصوت (M)';
  A.onMuteChange(function () { if (A.muted) Wind.set(0); });

  /* -------------------------------------------------------------- debug */
  window.__game = {
    info: function () {
      return { state: G.state, modal: G.modal, D: M.round(G.D / WS), v: +(G.v / WS).toFixed(2), zone: G.zone, score: G.score,
        orbsRun: G.orbsRun, closeRun: G.closeRun, streak: G.streak, shield: G.shield, overdrive: +G.ov.toFixed(2),
        overdriveShield: G.ovS, boostT: +G.bsT.toFixed(2), boostsRun: G.bsN, obs: obs.length, pick: pick.length, parts: PS.length,
        rot: +G.rot.toFixed(2), best: save.best, orbs: save.orbs, runs: save.runs, missionsDone: save.mdone.filter(Boolean).length,
        ring: +((G.ringD - G.D - ZS) / WS).toFixed(2) }; // metres from the ship to the gold record ring
    },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    autopilot: function (b, lagMs) { G.autopilot = b === 'sloppy' ? 'sloppy' : b !== false; G.lagN = M.round((lagMs || 250) / 16.7); G.lagBuf = []; return G.autopilot; },
    invincible: function (b) { G.invincible = b !== false; return G.invincible; },
    setBest: function (m) { save.best = m; save.bestD = m * WS; persist(); return m; },
    addOrbs: function (n) { save.orbs += n; persist(); return save.orbs; },
    nearMiss: function () { if (G.state === 'play') nearMiss(); return G.closeRun; }, // as if a row was just dodged closely
    spawnBoost: function () { if (G.state !== 'play') return false; addOrb(G.D + ZS + 1.8, theta(), 'boost'); return true; },
    skipZone: function () {
      if (G.state !== 'play') return false;
      var nz = ZT[G.zone + 1];
      G.D = nz.start - 17; G.v = ZT[G.zone].v;
      obs.length = 0; pick.length = 0; path.length = 0;
      genReset(G.D + 13, theta());
      return G.zone;
    },
    sim: function (sec) { // run game logic quickly (no drawing) for automated checks
      var n = M.round((sec || 1) * 60);
      for (var i = 0; i < n && (G.state === 'play' || G.state === 'title'); i++) update(1 / 60);
      var out = this.info();
      for (i = 0; i < 200 && G.state === 'dying'; i++) update(1 / 60);
      for (i = 0; i < 30 && G.state === 'over'; i++) update(1 / 60);
      return out;
    },
    bench: function (n) { // average ms per render() call, to judge drawing cost
      n = n || 60; var t0 = performance.now();
      for (var i = 0; i < n; i++) render();
      return +((performance.now() - t0) / n).toFixed(2);
    },
    zones: function () { return ZT.slice(1, 12).map(function (z) { return { k: z.k, start: M.round(z.start / WS), v: z.vn }; }); }
  };

  /* --------------------------------------------------------------- boot */
  try {
    if (document.fonts && document.fonts.load) {
      document.fonts.load('700 40px Fredoka', 'ب').catch(function () {});
      document.fonts.load('700 40px Fredoka', 'A0').catch(function () {});
      if (document.fonts.ready) document.fonts.ready.then(function () { frozen = false; });
    }
  } catch (e) { /* ignore */ }
  showTitle();
  Kit.loop(update, render);
  Kit.lifecycle({ pause: pauseGame, reset: function () { mouse.down = false; } });
  Kit.ready();
})();


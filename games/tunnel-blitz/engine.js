/* نفق السرعة — the rules of the tunnel: zones, the rows of blocks and their gaps, light orbs and
 * power-ups, close calls, Overdrive, shields and the crash. Pure: no DOM, no Kit, no sound; the
 * UI (game.js) reads st.ev after every step. Seeded, so a test can replay a run exactly.
 *
 * The tunnel is a polygon tube. Angles are in tunnel space; the ship always sits at the bottom
 * of the screen (screen angle PI/2), so its tunnel angle is PI/2 - rot. Distances are metres. */
(function (root) {
  'use strict';
  var TB = {};
  var PI = Math.PI, TAU = PI * 2, abs = Math.abs, min = Math.min, max = Math.max, flr = Math.floor;

  TB.HIT = 0.075;       // half-width of the ship (radians): forgiving
  TB.CLOSE = 0.2;       // a gap edge this close as a row passes is a close call
  TB.ZONE_S = 15;       // seconds of flight per zone
  TB.FAR = 96;          // rows are made this far ahead
  TB.OVER_S = 4.5;      // Overdrive length
  TB.MAGNET_S = 7;
  TB.BOOST_S = 1.8;

  function mod(a, m) { a %= m; return a < 0 ? a + m : a; }
  function angDiff(a, b) { return mod(a - b + PI, TAU) - PI; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  TB.mod = mod; TB.angDiff = angDiff; TB.clamp = clamp; TB.lerp = lerp;

  // Small seeded generator (mulberry32): the same seed always builds the same tunnel.
  function rng(seed) {
    var s = seed >>> 0 || 1;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  TB.rng = rng;

  /* ------------------------------------------------------------ zones */
  // name, main neon, second neon, background, sides of the tube
  TB.THEMES = [
    ['الاندفاع السماوي', [25, 235, 255], [60, 130, 255], [5, 16, 40], 6],
    ['المتاهة الوردية', [255, 70, 230], [160, 90, 255], [26, 4, 34], 8],
    ['البرق الأخضر', [150, 255, 60], [30, 230, 160], [5, 24, 10], 12],
    ['العاصفة الشمسية', [255, 160, 40], [255, 80, 60], [32, 12, 3], 6],
    ['الدوامة البنفسجية', [175, 125, 255], [255, 100, 215], [14, 7, 38], 10],
    ['اندفاع الياقوت', [255, 70, 120], [255, 180, 50], [34, 5, 16], 7],
    ['آلة النعناع', [60, 255, 195], [70, 175, 255], [3, 26, 22], 16],
    ['قوس قزح الخارق', [255, 255, 255], [255, 225, 60], [10, 6, 24], 8]
  ].map(function (z, i) { return { name: z[0], col: z[1], alt: z[2], bg: z[3], N: z[4], rainbow: i === 7 }; });

  // Zone k (1-based): its speed, start distance and length. Built lazily and cached, so a run
  // never reaches the end of the table however long it lasts.
  var ZT = [null];
  function speedOf(k) { return k <= 8 ? 16 + 3 * (k - 1) : min(46, 37 + 1.5 * (k - 8)); }
  TB.zone = function (k) {
    while (ZT.length <= k) {
      var n = ZT.length, prev = ZT[n - 1], v = speedOf(n), th = TB.THEMES[(n - 1) % 8], lap = flr((n - 1) / 8);
      ZT.push({ k: n, start: prev ? prev.start + prev.len : 0, len: v * TB.ZONE_S, v: v, N: th.N, theme: (n - 1) % 8,
        name: th.name + (lap ? ' ' + (lap + 1) : ''), rainbow: th.rainbow });
    }
    return ZT[k];
  };
  TB.zoneAt = function (d) {
    var k = 1;
    while (TB.zone(k + 1).start <= d) k++;
    return k;
  };
  // How fast the tunnel can spin at a speed (rad/s)
  TB.spinMax = function (v) { return min(6.6, 4.7 + (v - 16) * 0.065); };

  // Difficulty of the rows in zone k for a dial 0 (gentle) .. 1 (sharp), from Kit.dda.
  TB.params = function (k, dial) {
    var i = min(k, 9) - 1, Z = TB.zone(k), late = k > 9 ? max(0.84, 1 - 0.022 * (k - 9)) : 1;
    var gw = lerp(1.28, 0.92, dial), sp = lerp(1.28, 0.94, dial);
    return {
      k: k, v: Z.v, N: Z.N, Z: Z,
      gapW: max(0.66, [2.2, 1.8, 1.5, 1.3, 1.15, 1.02, 0.94, 0.86, 0.8][i] * gw * late),
      rowT: [1.12, 0.98, 0.9, 0.82, 0.76, 0.72, 0.68, 0.64, 0.6][i] * sp * late,
      shift: [1.3, 1.7, 2.1, 2.4, 2.7, 2.9, 3.1, 3.14, 3.14][i],
      react: lerp(0.42, 0.22, dial),
      sm: TB.spinMax(Z.v)
    };
  };

  /* ------------------------------------------------------------ the shop and the missions */
  TB.SHIPS = [
    ['blitz', 'البرق', 0, 'dart', '#ffffff', '#19e6ff', '#0d3b66', '#19e6ff'],
    ['bubble', 'الفقاعة', 80, 'pod', '#ff7ad9', '#ffffff', '#6b1457', '#ff5ad0'],
    ['manta', 'جناح البحر', 180, 'manta', '#3a6bff', '#8ff4ff', '#10205e', '#39b8ff'],
    ['bee', 'النحلة الطنانة', 300, 'bee', '#ffd23f', '#2a2230', '#2a2230', '#ffb81a'],
    ['saucer', 'الصحن الفضائي', 450, 'saucer', '#aab6d6', '#7dff3a', '#39425e', '#7dff3a'],
    ['rocket', 'الصاروخ الأحمر', 650, 'rocket', '#ff4a4a', '#ffffff', '#6b0f16', '#ff7a1f'],
    ['shark', 'قرش السماء', 900, 'shark', '#5aa9d6', '#ffffff', '#1d4a66', '#5ad6ff'],
    ['star', 'النجمة السعيدة', 1200, 'star', '#ffdd33', '#ff8a00', '#8a4a00', '#ffdd33'],
    ['prism', 'قوس قزح', 1700, 'dart', '#ffffff', '#ffffff', '#222244', 'rainbow'],
    ['gold', 'الجناح الذهبي', 2500, 'wing', '#ffcf3f', '#fff6c0', '#7a4a00', '#ffcf3f']
  ].map(function (s) { return { id: s[0], name: s[1], price: s[2], shape: s[3], body: s[4], trim: s[5], dark: s[6], flame: s[7] }; });

  TB.STYLES = [
    ['grid', 'شبكة النيون', 0], ['stripes', 'خطوط السرعة', 120], ['stars', 'غبار النجوم', 280],
    ['checker', 'المربعات', 500], ['rainbow', 'حلقات قوس قزح', 800], ['pulse', 'نبض الضوء', 1200],
    ['lava', 'مصباح الحمم', 1600], ['zebra', 'الحمار الوحشي', 2000], ['candy', 'دوامة الحلوى', 2600],
    ['galaxy', 'المجرة', 3500]
  ].map(function (t) { return { id: t[0], name: t[1], price: t[2] }; });

  // Done in order; the first three unfinished ones are active. [kind, goal, reward]
  TB.MISSIONS = [
    ['dist', 200, 15], ['orbsRun', 8, 15], ['closeRun', 2, 20], ['zone', 2, 25], ['runs', 3, 20],
    ['magnet', 1, 25], ['dist', 500, 30], ['over', 1, 30], ['orbsRun', 20, 30], ['zone', 3, 40],
    ['shield', 1, 30], ['boost', 2, 40], ['dist', 900, 50], ['closeRun', 8, 50], ['orbsTotal', 300, 60],
    ['zone', 4, 70], ['runs', 15, 50], ['orbsRun', 40, 70], ['dist', 1500, 90], ['over', 3, 90],
    ['zone', 5, 110], ['closeTotal', 100, 100], ['dist', 2200, 150], ['zone', 6, 150], ['orbsRun', 70, 150],
    ['closeRun', 20, 150], ['zone', 7, 200], ['orbsTotal', 2000, 200], ['dist', 3200, 250], ['zone', 8, 300],
    ['over', 8, 300], ['zone', 9, 500]
  ].map(function (m) { return { kind: m[0], n: m[1], reward: m[2] }; });

  /* ------------------------------------------------------------ the save */
  TB.newSave = function () {
    return { v: 2, best: 0, bestZone: 1, orbs: 0, ships: ['blitz'], styles: ['grid'], ship: 'blitz', style: 'grid',
      mdone: [], runs: 0, orbsTotal: 0, closeTotal: 0, coach: false };
  };
  function ids(list, all) {
    var out = [];
    if (Array.isArray(list)) list.forEach(function (id) { if (all.some(function (x) { return x.id === id; }) && out.indexOf(id) < 0) out.push(id); });
    return out;
  }
  function num(v, d) { return typeof v === 'number' && isFinite(v) && v >= 0 ? Math.floor(v) : d; }
  // Reads a save of this version or of the old game (which called the styles "tunnels"),
  // so nobody loses their record, orbs, ships or finished missions.
  TB.loadSave = function (raw) {
    var s = TB.newSave();
    if (!raw || typeof raw !== 'object') return s;
    s.best = num(raw.best, 0);
    s.bestZone = clamp(num(raw.bestZone, 1), 1, 999);
    s.orbs = num(raw.orbs, 0);
    s.runs = num(raw.runs, 0);
    s.orbsTotal = num(raw.orbsTotal, 0);
    s.closeTotal = num(raw.closeTotal, 0);
    s.coach = raw.coach === true || s.runs > 0;
    s.ships = ids(raw.ships, TB.SHIPS); if (s.ships.indexOf('blitz') < 0) s.ships.unshift('blitz');
    s.styles = ids(raw.styles || raw.tunnels, TB.STYLES); if (s.styles.indexOf('grid') < 0) s.styles.unshift('grid');
    s.ship = s.ships.indexOf(raw.ship) >= 0 ? raw.ship : 'blitz';
    var st = raw.style || raw.tunnel;
    s.style = s.styles.indexOf(st) >= 0 ? st : 'grid';
    if (Array.isArray(raw.mdone)) for (var i = 0; i < TB.MISSIONS.length; i++) if (raw.mdone[i]) s.mdone[i] = 1;
    return s;
  };
  TB.activeMissions = function (save) {
    var out = [];
    for (var i = 0; i < TB.MISSIONS.length && out.length < 3; i++) if (!save.mdone[i]) out.push(i);
    return out;
  };
  // A mission's progress from the save and (for one-run goals) the run.
  TB.missionValue = function (m, save, run) {
    run = run || {};
    switch (m.kind) {
      case 'dist': return max(run.score || 0, 0);
      case 'orbsRun': return run.orbs || 0;
      case 'closeRun': return run.close || 0;
      case 'zone': return max(save.bestZone, run.zone || 0);
      case 'runs': return save.runs;
      case 'orbsTotal': return save.orbsTotal;
      case 'closeTotal': return save.closeTotal;
      case 'magnet': return run.magnets || 0;
      case 'shield': return run.shields || 0;
      case 'boost': return run.boosts || 0;
      case 'over': return run.overs || 0;
    }
    return 0;
  };

  /* ------------------------------------------------------------ a run */
  // opts: seed, zone (start zone, 1..), dial (0..1)
  TB.create = function (opts) {
    opts = opts || {};
    var k = max(1, opts.zone | 0 || 1), Z = TB.zone(k);
    var st = {
      R: rng(opts.seed || 1), dial: clamp(opts.dial == null ? 0.35 : opts.dial, 0, 1), startZone: k,
      t: 0, D: Z.start, D0: Z.start, v: Z.v * 0.75, rot: 0, rotV: 0, zone: k, alive: true,
      bonus: 0, orbs: 0, close: 0, combo: 0, comboT: 0, magnets: 0, shields: 0, boosts: 0, overs: 0,
      shield: false, magnetT: 0, overT: 0, boostT: 0, safeT: 0, lastClose: -9,
      rows: [], items: [], ev: [], row: 0,
      gen: { d: Z.start + Z.v * 2.6, a: PI / 2, half: PI, len: 0, last: '', shieldD: 0, magnetD: 0, boostD: 0 },
      score: 0
    };
    var g = st.gen;
    g.shieldD = g.d + Z.v * 18; g.magnetD = g.d + Z.v * 10; g.boostD = g.d + Z.v * 6;
    // a gentle row of orbs straight ahead shows the way at the start
    for (var i = 0; i < 5; i++) st.items.push(item(Z.start + Z.v * (1.1 + i * 0.25), PI / 2, 'orb'));
    fill(st);
    return st;
  };
  TB.shipAngle = function (st) { return PI / 2 - st.rot; };

  function item(d, a, kind) { return { d: d, a: a, kind: kind, taken: false }; }
  function snap(c, w, N) {
    // a gap made of whole faces of the tube, as near as possible to centre c and width w
    var f = TAU / N, v0 = PI / 2 + PI / N, n = max(1, Math.round(w / f));
    var s = Math.round((c - v0) / f - n / 2), a0 = v0 + s * f;
    return [a0, a0 + n * f];
  }
  function addBlock(st, d, a0, a1, o) {
    if (st.rows.length > 320) return;
    st.rows.push({ d: d, len: o.len || 0.7, a0: a0, a1: a1, rIn: o.rIn == null ? 0.22 : o.rIn, spin: o.spin || 0,
      swing: o.swing || 0, phase: o.phase || 0, row: st.row, alt: !!o.alt, kind: o.kind || 'block',
      minGap: 9, done: false, smashed: 0 });
  }
  // A ring of blocks with these gaps cut out
  function ring(st, d, gaps, o) {
    var gs = gaps.map(function (g) { var s = mod(g[0], TAU); return [s, s + (g[1] - g[0])]; }).sort(function (a, b) { return a[0] - b[0]; });
    for (var i = 0; i < gs.length; i++) {
      var s = gs[i][1], e = i < gs.length - 1 ? gs[i + 1][0] : gs[0][0] + TAU;
      if (e - s > 0.03) addBlock(st, d, s, e, o);
    }
  }
  // Moves the generator to the next row, far enough that the ship can turn from the last gap
  // to the new one in time. Returns the row's distance, or -1 if the zone is over.
  function advance(st, P, lim, c, half, len, minT, trail, react) {
    var g = st.gen;
    len = len || 0.7;
    var turn = min(PI, max(0, abs(angDiff(c, g.a)) + g.half - half - TB.HIT)) + 0.1;
    var need = turn / (P.sm * 0.72) + (react == null ? P.react : react);
    var d = g.d + g.len + P.v * max(minT == null ? P.rowT : minT, need);
    if (d + len > lim) return -1;
    var prevEnd = g.d + g.len;
    if (trail && st.R() < 0.5) {
      var dd = d - 1.6 - prevEnd, da = angDiff(c, g.a);
      for (var i = 1; i <= 3; i++) st.items.push(item(prevEnd + dd * i / 4, g.a + da * i / 4, 'orb'));
    }
    st.row++;
    g.d = d; g.a = c; g.half = half; g.len = len;
    // power-ups in the open stretches
    if (P.k >= 2 && d > g.shieldD && !st.shield) { st.items.push(item(d - 0.8, c, 'shield')); g.shieldD = d + P.v * (34 + st.R() * 16); }
    else if (P.k >= 2 && d > g.magnetD) { st.items.push(item(d - 0.8, c, 'magnet')); g.magnetD = d + P.v * (26 + st.R() * 14); }
    else if (d - prevEnd > P.v * 0.85 && d > g.boostD) {
      st.items.push(item(prevEnd + (d - prevEnd) * 0.45, c + (st.R() < 0.5 ? -1 : 1) * (0.5 + st.R() * 0.4), 'boost'));
      g.boostD = d + P.v * (9 + st.R() * 7);
    }
    return d;
  }
  function side(st) { return st.R() < 0.5 ? -1 : 1; }
  function rr(st, a, b) { return a + st.R() * (b - a); }
  function gapOrb(st, d, a, chance) { if (st.R() < chance) st.items.push(item(d - 0.8, a, 'orb')); }

  var PAT = {
    gate: function (st, P, lim) {
      var gp = snap(st.gen.a + side(st) * rr(st, min(0.9, P.gapW * 0.45), P.shift), P.gapW, P.N);
      var c = (gp[0] + gp[1]) / 2, d = advance(st, P, lim, c, (gp[1] - gp[0]) / 2, 0.7, null, true);
      if (d < 0) return false;
      ring(st, d, [gp], {});
      gapOrb(st, d, c, 0.45);
      return true;
    },
    half: function (st, P, lim) {
      var n = 1 + (st.R() < 0.5 ? 1 : 0);
      for (var i = 0; i < n; i++) {
        var gp = snap(st.gen.a + side(st) * rr(st, 0.9, 1.8), PI, P.N);
        var c = (gp[0] + gp[1]) / 2, d = advance(st, P, lim, c, (gp[1] - gp[0]) / 2, 0.7, null, true);
        if (d < 0) return false;
        ring(st, d, [gp], { alt: i % 2 === 1 });
        gapOrb(st, d, c, 0.5);
      }
      return true;
    },
    twin: function (st, P, lim) {
      var w = P.gapW * 0.85, g1 = snap(st.gen.a + rr(st, -P.shift * 0.5, P.shift * 0.5), w, P.N), c1 = (g1[0] + g1[1]) / 2;
      var g2 = snap(c1 + PI + rr(st, -0.4, 0.4), w, P.N), c2 = (g2[0] + g2[1]) / 2;
      var d = advance(st, P, lim, c1, (g1[1] - g1[0]) / 2, 0.7, null, false);
      if (d < 0) return false;
      ring(st, d, [g1, g2], {});
      // the far gap is the brave one: a line of orbs waits in it
      for (var i = 0; i < 4; i++) st.items.push(item(d - 3 + i * 0.75, c2, 'orb'));
      return true;
    },
    slalom: function (st, P, lim) {
      var n = P.k <= 2 ? 3 : 3 + flr(st.R() * 3), gw = (P.k <= 2 ? 0.95 : 0.78) * PI, len = min(2.2, max(1.3, P.v * 0.12));
      var c = st.gen.a + rr(st, -0.6, 0.6), s = side(st);
      for (var i = 0; i < n; i++) {
        var gp = snap(c + (i % 2) * s * gw, gw, P.N), cc = (gp[0] + gp[1]) / 2;
        var d = advance(st, P, lim, cc, (gp[1] - gp[0]) / 2, len, null, false);
        if (d < 0) return false;
        ring(st, d, [gp], { rIn: 0.3, len: len, alt: i % 2 === 1 });
        gapOrb(st, d + len + 0.8, cc, 0.55);
      }
      return true;
    },
    spiral: function (st, P, lim) {
      var n = 5 + flr(st.R() * 4) + (P.k >= 5 ? 2 : 0), step = side(st) * rr(st, 0.3, 0.48) * (P.k >= 5 ? 1.15 : 1);
      var w = max(1.05, P.gapW), c = st.gen.a + rr(st, -0.5, 0.5);
      for (var i = 0; i < n; i++) {
        var d = advance(st, P, lim, c, w / 2, 0.5, 0.2, false, i === 0 ? null : 0.06);
        if (d < 0) return false;
        ring(st, d, [[c - w / 2, c + w / 2]], { rIn: 0.4, len: 0.5, alt: true });
        if (i % 2 === 1 && i < n - 1) st.items.push(item(d + P.v * 0.08, c + step * 0.5, 'orb'));
        c += step;
      }
      return true;
    },
    zigzag: function (st, P, lim) {
      var n = 4 + flr(st.R() * 3), dir = side(st), w = max(0.66, P.gapW * 0.85);
      for (var i = 0; i < n; i++) {
        var gp = snap(st.gen.a + dir * rr(st, 0.9, 1.7), w, P.N), c = (gp[0] + gp[1]) / 2;
        dir = -dir;
        var d = advance(st, P, lim, c, (gp[1] - gp[0]) / 2, 0.7, null, false);
        if (d < 0) return false;
        ring(st, d, [gp], { alt: i % 2 === 1 });
        gapOrb(st, d, c, 0.45);
      }
      return true;
    },
    bars: function (st, P, lim) {
      var rows = 1 + flr(st.R() * 3);
      for (var r = 0; r < rows; r++) {
        var B = P.k < 4 ? 2 : [2, 3, 3, 4][flr(st.R() * 4)];
        if (P.k >= 7 && B === 2) B = 3;
        var bw = 0.38, step = TAU / B, c = st.gen.a + rr(st, -P.shift * 0.5, P.shift * 0.5);
        var spin = side(st) * rr(st, 0.035, 0.06) * (P.k >= 5 ? 1.25 : 1);
        var d = advance(st, P, lim, c, (step - bw) / 2, 0.7, null, true);
        if (d < 0) return false;
        for (var i = 0; i < B; i++) { var bc = c + step / 2 + i * step; addBlock(st, d, bc - bw / 2, bc + bw / 2, { rIn: 0, spin: spin, alt: true, kind: 'bar' }); }
      }
      return true;
    },
    spinGate: function (st, P, lim) {
      var rows = 1 + flr(st.R() * 3);
      for (var r = 0; r < rows; r++) {
        var gp = snap(st.gen.a + side(st) * rr(st, 0.5, P.shift), P.gapW * 1.1, P.N), c = (gp[0] + gp[1]) / 2;
        var spin = side(st) * rr(st, 0.03, 0.05) * (1 + 0.05 * P.k);
        var d = advance(st, P, lim, c, (gp[1] - gp[0]) / 2, 0.7, null, true);
        if (d < 0) return false;
        ring(st, d, [gp], { spin: spin, alt: r % 2 === 1 });
      }
      return true;
    },
    // Two jaws that open and close: wait for the gap to swing open (it is always open at the row's
    // middle phase, so a ship flying straight at the centre always fits).
    jaws: function (st, P, lim) {
      var gp = snap(st.gen.a + side(st) * rr(st, 0.4, min(1.6, P.shift)), max(P.gapW, 1.2), P.N), c = (gp[0] + gp[1]) / 2;
      var half = (gp[1] - gp[0]) / 2;
      var d = advance(st, P, lim, c, half * 0.6, 0.7, null, true);
      if (d < 0) return false;
      var ph = rr(st, 0, TAU);
      addBlock(st, d, c + half, c + PI, { swing: half * 0.45, phase: ph, kind: 'jaw' });
      addBlock(st, d, c - PI, c - half, { swing: -half * 0.45, phase: ph, kind: 'jaw', alt: true });
      st.items.push(item(d - 0.8, c, 'orb'));
      return true;
    },
    checker: function (st, P, lim) {
      var f = TAU / P.N, m = max(1, Math.round(0.62 / f)), t = f * m, T = flr(TAU / (2 * t));
      if (T < 2) return PAT.gate(st, P, lim);
      var v0 = PI / 2 + PI / P.N, ph = st.R() < 0.5 ? 0 : 1, rows = 2 + flr(st.R() * 3);
      for (var r = 0; r < rows; r++) {
        var want = r === 0 ? st.gen.a + rr(st, -0.4, 0.4) : st.gen.a + side(st) * t, best = null, bd = 99, i;
        for (i = 0; i < T; i++) {
          var gs = v0 + (2 * i + ph + 1) * t, ge = i < T - 1 ? gs + t : v0 + ph * t + TAU, gc = (gs + ge) / 2, dd = abs(angDiff(gc, want));
          if (dd < bd) { bd = dd; best = [gc, (ge - gs) / 2]; }
        }
        var d = advance(st, P, lim, best[0], best[1], 0.7, 0.5, false);
        if (d < 0) return false;
        for (i = 0; i < T; i++) { var bs = v0 + (2 * i + ph) * t; addBlock(st, d, bs, bs + t, { rIn: 0.42, alt: r % 2 === 1 }); }
        gapOrb(st, d, best[0], 0.45);
        ph ^= 1;
      }
      return true;
    },
    // A ribbon of orbs that curls around the tube: pure reward between hard bits
    ribbon: function (st, P, lim) {
      var n = 10, s = side(st) * rr(st, 0.18, 0.3), a = st.gen.a, d0 = st.gen.d + st.gen.len + P.v * 0.4;
      if (d0 + n * 1.6 > lim) return false;
      for (var i = 0; i < n; i++) { st.items.push(item(d0 + i * 1.6, a, 'orb')); a += s; }
      st.gen.d = d0 + n * 1.6; st.gen.len = 0; st.gen.a = a; st.gen.half = PI;
      return true;
    }
  };
  TB.PATTERNS = Object.keys(PAT);

  // Pattern weights by zone: each zone brings its new trick in strongly.
  var WEIGHTS = [
    null,
    { half: 4, gate: 4, twin: 2, ribbon: 1 },
    { gate: 3, half: 1, slalom: 4, twin: 1, spiral: 2, ribbon: 1 },
    { gate: 3, slalom: 2, bars: 4, spiral: 2, twin: 1, spinGate: 1, ribbon: 1 },
    { gate: 2, slalom: 2, bars: 2, checker: 4, spiral: 2, spinGate: 1, jaws: 2, ribbon: 1 },
    { gate: 2, slalom: 2, bars: 2, checker: 2, spiral: 4, spinGate: 2, zigzag: 1, jaws: 2, ribbon: 1 },
    { gate: 2, slalom: 2, bars: 2, checker: 2, spiral: 2, spinGate: 2, zigzag: 4, jaws: 2, ribbon: 1 },
    { gate: 1, slalom: 2, bars: 2, checker: 2, spiral: 2, spinGate: 4, zigzag: 2, jaws: 3, ribbon: 1 },
    { gate: 1, slalom: 2, bars: 3, checker: 2, spiral: 2, spinGate: 3, zigzag: 3, twin: 1, jaws: 3, ribbon: 1 }
  ];
  function pickPattern(st, k) {
    var w = WEIGHTS[min(k, 8)], tot = 0, n;
    for (n in w) if (n !== st.gen.last) tot += w[n];
    var r = st.R() * tot;
    for (n in w) { if (n === st.gen.last) continue; r -= w[n]; if (r <= 0) return n; }
    return 'gate';
  }
  function genStep(st) {
    var g = st.gen, k = TB.zoneAt(g.d), P = TB.params(k, st.dial), lim = TB.zone(k + 1).start - P.v * 0.9;
    if (g.d + g.len > lim - P.v * 0.5) {
      // clear air through each zone gate
      var nz = TB.zone(k + 1);
      g.d = nz.start + nz.v * 0.9; g.half = PI; g.len = 0; g.last = '';
      return;
    }
    // the first rows of a run (and of a warp start) are always the gentle kinds
    var early = st.row < 3 && k === st.startZone;
    var name = early ? (st.row === 0 ? 'half' : 'gate') : pickPattern(st, k);
    if (!PAT[name](st, P, lim)) { g.d = lim; return; }
    g.last = name;
    g.d += P.v * rr(st, 0.18, 0.42);
  }
  function fill(st) { while (st.gen.d < st.D + TB.FAR) genStep(st); }

  // Where a block's edges are at the ship's depth (spinning rows turn as they come; jaws swing)
  TB.blockAt = function (o, st) {
    var off = o.spin * (o.d - st.D), sw = o.swing ? o.swing * (0.5 + 0.5 * Math.sin(st.t * 2.4 + o.phase)) : 0;
    return [o.a0 + off + (o.swing > 0 ? -sw : 0), o.a1 + off + (o.swing < 0 ? -sw : 0)];
  };
  // gap from the ship to a block span (negative when inside)
  function gapTo(th, a0, a1) {
    var span = a1 - a0, x = mod(th + TB.HIT - a0, TAU);
    if (x < span + 2 * TB.HIT) return -1;
    return min(x - span - 2 * TB.HIT, TAU - x);
  }

  /* ------------------------------------------------------------ one step */
  // steer: -1 (left) .. 1 (right)
  TB.step = function (st, dt, steer) {
    if (!st.alive) return;
    st.t += dt;
    var k = TB.zoneAt(st.D), Z = TB.zone(k);
    if (k !== st.zone) { st.zone = k; st.ev.push({ type: 'zone', zone: k }); }
    var sm = TB.spinMax(st.v), want = clamp(steer || 0, -1, 1) * sm;
    st.rotV += (want - st.rotV) * (1 - Math.exp(-dt * (want === 0 ? 20 : 24)));
    st.rot = mod(st.rot + st.rotV * dt, TAU);

    st.overT = max(0, st.overT - dt); st.magnetT = max(0, st.magnetT - dt); st.safeT = max(0, st.safeT - dt);
    if (st.boostT > 0) st.boostT = max(0, st.boostT - dt);
    if (st.comboT > 0) { st.comboT -= dt; if (st.comboT <= 0) st.combo = 0; }
    var tv = Z.v + clamp((st.D - Z.start) / Z.len, 0, 1) * 1.5 + (st.boostT > 0 ? 14 * st.boostT / TB.BOOST_S : 0);
    st.v += (tv - st.v) * (1 - Math.exp(-dt * (st.boostT > 0 ? 6 : 2.2)));
    var prev = st.D;
    st.D += st.v * dt;
    fill(st);

    var th = TB.shipAngle(st), smash = st.overT > 0 || st.boostT > 0, passedRow = -1;
    for (var i = 0; i < st.rows.length; i++) {
      var o = st.rows[i];
      if (o.done || o.smashed) continue;
      if (o.d + o.len < prev - 0.05) {
        o.done = true;
        if (o.minGap < TB.CLOSE && o.row !== st.lastClose && !smash) { st.lastClose = o.row; closeCall(st); }
        if (o.row !== passedRow) { passedRow = o.row; st.ev.push({ type: 'pass' }); }
        continue;
      }
      if (o.d > st.D + 0.05) continue;
      var e = TB.blockAt(o, st), gap = gapTo(th, e[0], e[1]);
      if (gap < 0) {
        if (smash || st.safeT > 0) { if (smash) smashRow(st, o.row, 'smash'); continue; }
        if (st.shield) { st.shield = false; st.safeT = 1.1; smashRow(st, o.row, 'shieldBreak'); continue; }
        st.alive = false;
        st.ev.push({ type: 'crash', a: (e[0] + e[1]) / 2 });
        finish(st);
        return;
      }
      if (gap < o.minGap) o.minGap = gap;
    }
    // pickups (the magnet and Overdrive pull orbs to the ship)
    var pull = st.magnetT > 0 || st.overT > 0;
    for (i = 0; i < st.items.length; i++) {
      var p = st.items[i];
      if (p.taken) continue;
      if (pull && p.kind === 'orb' && p.d > prev - 0.5 && p.d < st.D + 14) p.a += angDiff(th, p.a) * min(1, dt * 9);
      if (p.d > st.D + 0.45 || p.d < prev - 0.45) continue;
      var reach = p.kind === 'boost' ? 0.36 : p.kind === 'orb' ? (pull ? 0.45 : 0.28) : 0.34;
      if (abs(angDiff(p.a, th)) < reach) take(st, p);
    }
    // forget what is behind
    if (st.rows.length && st.rows[0].d + st.rows[0].len < st.D - 6) st.rows = st.rows.filter(function (o) { return o.d + o.len > st.D - 6; });
    if (st.items.length > 40 && st.items[0].d < st.D - 6) st.items = st.items.filter(function (p) { return p.d > st.D - 6 && !p.taken; });
    st.score = TB.score(st);
  };
  TB.score = function (st) { return flr(st.D - st.D0) + st.bonus; };

  function smashRow(st, row, type) {
    for (var i = 0; i < st.rows.length; i++) if (st.rows[i].row === row) st.rows[i].smashed = 1;
    st.ev.push({ type: type });
  }
  function closeCall(st) {
    st.close++;
    st.combo++; st.comboT = 3.2;
    st.bonus += 5;
    st.ev.push({ type: 'close', combo: st.combo });
    if (st.combo >= 3 && st.overT <= 0) {
      st.overT = TB.OVER_S; st.overs++; st.combo = 0; st.comboT = 0;
      st.ev.push({ type: 'over' });
    }
  }
  function take(st, p) {
    p.taken = true;
    if (p.kind === 'orb') { var n = st.overT > 0 ? 2 : 1; st.orbs += n; st.ev.push({ type: 'orb', n: n, a: p.a }); }
    else if (p.kind === 'shield') { st.shield = true; st.shields++; st.ev.push({ type: 'shield' }); }
    else if (p.kind === 'magnet') { st.magnetT = TB.MAGNET_S; st.magnets++; st.ev.push({ type: 'magnet' }); }
    else if (p.kind === 'boost') { st.boostT = TB.BOOST_S; st.boosts++; st.bonus += 30; st.ev.push({ type: 'boost' }); }
  }
  function finish(st) { st.score = TB.score(st); }

  // A simple pilot for the title screen's attract run and for tests: steer toward the middle of
  // the open space of the next row ahead.
  TB.pilot = function (st, look) {
    var th = TB.shipAngle(st), target = null, best = 1e9;
    for (var i = 0; i < st.rows.length; i++) {
      var o = st.rows[i];
      if (o.done || o.smashed || o.d + o.len < st.D) continue;
      if (o.d < best) best = o.d;
    }
    if (best > st.D + (look || 30)) return 0;
    // sample angles and keep the one furthest from every block of that row
    var bestA = th, bestScore = -1;
    for (var s = 0; s < 48; s++) {
      var a = s * TAU / 48, worst = 9;
      for (i = 0; i < st.rows.length; i++) {
        o = st.rows[i];
        if (o.done || o.smashed || abs(o.d - best) > 0.01) continue;
        var e = TB.blockAt(o, st), g = gapTo(a, e[0], e[1]);
        if (g < worst) worst = g;
      }
      var sc = worst - abs(angDiff(a, th)) * 0.08;
      if (worst > 0 && sc > bestScore) { bestScore = sc; bestA = a; }
    }
    target = bestA;
    var dA = angDiff(th, target);
    // turning the tunnel by +rot moves the ship's tunnel angle by -rot
    return abs(dA) < 0.05 ? 0 : clamp(dA * 3, -1, 1);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = TB;
  else root.TB = TB;
})(this);

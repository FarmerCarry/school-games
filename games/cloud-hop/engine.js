/* Cloud Hop — Sky-Bounce Coin Dash: pure deterministic engine (1P & 2P Side-by-Side Sky Race).
 *
 * Marshy bounces automatically on clouds; steer seamlessly with Mouse X or Left/Right (A/D).
 * Packed with Rainbow Super-Springs, Candy Boost Rings, & Coin Trails every ~15m, snappy
 * L1-L3 climbs (35m / 50m / 70m = 15-25s), generous Kit.dda scaling, and 2P Side-by-Side Race.
 */
(function (root) {
  'use strict';
  var CH = {}, M = Math;
  CH.W = 1280;            // full 1P world width (wraps)
  CH.LANE_W = 640;        // 2P split-screen lane width
  CH.VIEW = 720;          // view height
  CH.PX = 30;             // pixels per metre
  CH.G = 1600;            // gravity, px/s^2
  CH.BOUNCE = 940;        // normal cloud boing (~276 px high)
  CH.TRAMP = 1560;        // Rainbow Super-Spring launch
  CH.JELLY = 1820;        // jelly spring
  CH.BOOST_RING = 1440;   // Candy Boost Ring sky launch
  CH.STOMP = 1260;        // landing on a pigeon's head
  CH.VX = 560;            // top sideways speed
  CH.ACC = 2800;          // sideways acceleration
  CH.DRAG = 1800;         // sideways deceleration
  CH.VFALL = 1100;        // terminal fall speed
  CH.HW = 26;             // Marshy's half width
  CH.BH = 64;             // Marshy's body height
  CH.SQUAT = 0.45;        // short squish before automatic bounce when waitStart is false
  CH.RESCUE = 1.15;       // seconds in rescue bubble
  CH.ARRIVE = 1.65;       // celebration on the castle
  CH.FELL = 0.95;         // falling outro
  CH.REGROW = 4.2;        // seconds before crumbled cookie regrows
  CH.CAM_UP = 400;        // camera ceiling offset
  CH.CAM0 = -110;         // initial camera bottom
  CH.POWERS = { balloon: { t: 2.1, vy: 560 }, hat: { t: 2.8, vy: 860 }, rocket: { t: 2.2, vy: 1380 } };
  CH.STAR_BONUS = 5;
  CH.LEVELS = 12;
  CH.DUO_GOAL = 50;       // snappy 50m 2P side-by-side sky race

  /* --------------------------------------------------------------- data */
  CH.WORLDS = [
    { name: 'سماء الصباح' },
    { name: 'غروب الحلوى' },
    { name: 'ليل الفضاء' },
    { name: 'مجرّة الحلوى' }
  ];
  CH.CHARS = [
    { id: 'marshy', name: 'مارشي', cost: 0 },
    { id: 'jelly', name: 'جيلي', cost: 35 },
    { id: 'donut', name: 'دوني', cost: 85 },
    { id: 'duck', name: 'بطبوط', cost: 150 },
    { id: 'pickle', name: 'خيارو', cost: 240 },
    { id: 'fatira', name: 'فطيرو', cost: 350 },
    { id: 'boba', name: 'بوبو', cost: 500 },
    { id: 'gold', name: 'مارشي الذهبي', cost: 750 }
  ];

  // Snappy L1-L3 goals (35m / 50m / 70m = 15-25s!) with zero early hazards and
  // dense Rainbow Super-Springs + Candy Boost Rings + Coin Trails every ~15m.
  var POW = { b: 'balloon', h: 'hat', r: 'rocket' };
  var T = [
    // goal, bubbles, gap, wid, extra, move, cookie, thunder, pigeon, ufo, powers, powerAt, powerEvery, trampAt, trampEvery, jellyAt, boostAt, boostEvery, candy, ring
    [35, -1, [68, 94], [225, 265], 0.85, 0, 0, 0, 0, 0, 'b', 18, 99, 7, 14, 0, 12, 15, 0.92, 0.14],
    [50, 3, [76, 106], [205, 245], 0.7, 0.18, 0, 0, 0, 0, 'bh', 24, 34, 8, 15, 0, 14, 15, 0.9, 0.14],
    [70, 3, [82, 114], [190, 230], 0.6, 0.22, 0, 0, 0, 0, 'hb', 28, 36, 10, 15, 36, 14, 15, 0.88, 0.14],
    [95, 3, [88, 126], [175, 215], 0.5, 0.24, 0.16, 0, 0, 0, 'hb', 30, 42, 12, 16, 44, 15, 16, 0.84, 0.12],
    [120, 2, [94, 134], [162, 200], 0.48, 0.25, 0.2, 0, 0.12, 0, 'bh', 32, 44, 14, 18, 52, 15, 18, 0.8, 0.12],
    [145, 2, [98, 140], [156, 194], 0.45, 0.26, 0.22, 0, 0.15, 0, 'hb', 34, 46, 15, 18, 58, 16, 18, 0.8, 0.12],
    [170, 2, [104, 148], [148, 186], 0.45, 0.28, 0.24, 0.30, 0.15, 0, 'bh', 36, 48, 16, 20, 64, 16, 18, 0.78, 0.11],
    [200, 2, [108, 154], [144, 180], 0.45, 0.30, 0.26, 0.36, 0.18, 0, 'hb', 38, 50, 18, 20, 72, 16, 20, 0.78, 0.11],
    [230, 2, [112, 160], [138, 174], 0.42, 0.32, 0.28, 0.38, 0.12, 0.10, 'rh', 40, 54, 18, 22, 78, 18, 20, 0.76, 0.11],
    [260, 2, [116, 166], [134, 168], 0.42, 0.34, 0.28, 0.40, 0.14, 0.11, 'hrb', 42, 56, 20, 24, 84, 18, 22, 0.76, 0.11],
    [300, 2, [120, 172], [128, 162], 0.42, 0.36, 0.30, 0.42, 0.15, 0.13, 'rh', 42, 58, 20, 24, 90, 18, 22, 0.75, 0.11],
    [340, 2, [124, 178], [124, 158], 0.42, 0.38, 0.32, 0.44, 0.16, 0.15, 'hrb', 44, 60, 22, 26, 96, 18, 24, 0.75, 0.11]
  ].map(function (r) {
    var o = {};
    ['goal', 'bubbles', 'gap', 'wid', 'extra', 'move', 'cookie', 'thunder', 'pigeon', 'ufo', 'powers',
      'powerAt', 'powerEvery', 'trampAt', 'trampEvery', 'jellyAt', 'boostAt', 'boostEvery', 'candy', 'ring'
    ].forEach(function (k, i) { o[k] = r[i]; });
    o.powers = o.powers.split('').map(function (c) { return POW[c]; });
    return o;
  });

  CH.worldOf = function (n) { return n >= 1 && n <= 12 ? M.floor((n - 1) / 4) : 0; };
  CH.goal = function (n) { return T[n - 1] ? T[n - 1].goal : 0; };
  CH.bubbles = function (n, diff) {
    var b = T[n - 1] ? T[n - 1].bubbles : 1;
    return b > 0 && n > 1 && diff < 0.18 ? b + 1 : b;
  };
  CH.themeAt = function (metres) { return metres < 120 ? 0 : metres < 300 ? 1 : metres < 600 ? 2 : 3; };

  /* ------------------------------------------------------------ helpers */
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function num(v, d) { return typeof v === 'number' && v === v ? v : d; }
  function wrapX(x, W) { W = W || CH.W; x %= W; return x < 0 ? x + W : x; }
  function wrapDx(dx, W) { W = W || CH.W; dx %= W; if (dx > W / 2) dx -= W; else if (dx < -W / 2) dx += W; return dx; }
  CH.wrapX = wrapX; CH.wrapDx = wrapDx; CH.clamp = clamp;

  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = M.imul(t ^ (t >>> 15), t | 1);
      t ^= t + M.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  CH.rng = rng;
  function airTime(dy, v) { v = v || CH.BOUNCE; var d = v * v - 2 * CH.G * dy; return d < 0 ? 0 : (v + M.sqrt(d)) / CH.G; }
  CH.airTime = airTime;

  /* -------------------------------------------------------------- saves */
  CH.newSave = function () {
    var stars = [], chars = [];
    for (var i = 0; i < CH.LEVELS; i++) stars.push(0);
    for (var c = 0; c < CH.CHARS.length; c++) chars.push(c === 0);
    return { v: 1, played: false, coach: false, unlocked: 1, stars: stars, candies: 0, chars: chars, char: 0, best: 0, bestAt: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] };
  };
  function int(v, lo, hi, d) { return typeof v === 'number' && v === v && v >= lo && v <= hi ? M.floor(v) : d; }
  CH.loadSave = function (raw) {
    var s = CH.newSave();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    s.played = raw.played === true;
    s.coach = raw.coach === true;
    s.candies = int(raw.candies, 0, 1e9, 0);
    s.best = int(raw.best, 0, 1e7, 0);
    var top = 0;
    for (var i = 0; i < CH.LEVELS; i++) {
      s.stars[i] = Array.isArray(raw.stars) ? int(raw.stars[i], 0, 3, 0) : 0;
      s.bestAt[i] = Array.isArray(raw.bestAt) ? int(raw.bestAt[i], 0, 1e6, 0) : 0;
      if (s.stars[i] > 0) top = i + 1;
    }
    s.unlocked = M.max(int(raw.unlocked, 1, CH.LEVELS, 1), M.min(CH.LEVELS, top + 1));
    if (Array.isArray(raw.chars)) for (var c = 1; c < s.chars.length; c++) s.chars[c] = raw.chars[c] === true;
    s.char = int(raw.char, 0, CH.CHARS.length - 1, 0);
    if (!s.chars[s.char]) s.char = 0;
    if (s.stars.some(function (n) { return n > 0; }) || s.best > 0) s.played = true;
    return s;
  };
  CH.totalStars = function (s) { var n = 0; for (var i = 0; i < s.stars.length; i++) n += s.stars[i]; return n; };
  CH.nextLevel = function (s) {
    for (var i = 0; i < CH.LEVELS; i++) if (s.stars[i] === 0) return M.min(i + 1, s.unlocked);
    return 0;
  };
  CH.endlessOpen = function (s) { return s.stars[2] > 0 || s.stars[3] > 0 || s.best > 0; };
  CH.buy = function (s, i) {
    var c = CH.CHARS[i];
    if (!c) return false;
    if (!s.chars[i]) {
      if (s.candies < c.cost) return false;
      s.candies -= c.cost;
      s.chars[i] = true;
    }
    s.char = i;
    return true;
  };
  CH.affordable = function (s) {
    for (var i = 0; i < CH.CHARS.length; i++) if (!s.chars[i] && s.candies >= CH.CHARS[i].cost) return true;
    return false;
  };
  CH.starsFor = function (w) {
    if (!w.won) return 0;
    return 1 + (w.falls === 0 ? 1 : 0) + (w.total && w.picked >= M.ceil(w.total * 0.45) ? 1 : 0);
  };

  /* -------------------------------------------------------- level shape */
  function params(w, metres) {
    if (w.level) return T[w.level - 1];
    var f = clamp(2 + metres / 42, 2, 12), i = M.floor(f) - 1, k = f - M.floor(f);
    var a = T[i], b = T[M.min(11, i + 1)], o = {};
    for (var key in a) o[key] = typeof a[key] === 'number' ? lerp(a[key], b[key], k) : a[key];
    o.gap = [lerp(a.gap[0], b.gap[0], k), lerp(a.gap[1], b.gap[1], k)];
    o.wid = [lerp(a.wid[0], b.wid[0], k), lerp(a.wid[1], b.wid[1], k)];
    var over = clamp((metres - 360) / 900, 0, 1);
    o.gap = [o.gap[0] + 10 * over, o.gap[1] + 14 * over];
    o.wid = [o.wid[0] - 10 * over, o.wid[1] - 10 * over];
    o.pigeon += 0.08 * over; o.ufo += 0.08 * over; o.thunder += 0.1 * over;
    o.powers = metres < 260 ? ['balloon', 'hat'] : ['hat', 'rocket', 'balloon'];
    o.ufo = metres < 340 ? 0 : o.ufo;
    o.boostAt = 12; o.boostEvery = 15;
    o.ring = 0.12;
    return o;
  }
  var nextId = 1;
  function plat(w, kind, x, y, wd) {
    var p = { id: nextId++, kind: kind, x: x, x0: x, y: y, w: wd, amp: 0, sp: 0, ph: 0, broken: false, hitT: -9, face: 0, off: 0, rescue: false };
    w.plats.push(p);
    return p;
  }
  function item(w, kind, x, y) { var it = { kind: kind, x: wrapX(x, w.W), y: y, got: false, ph: (x * 0.013 + y * 0.007) % 6.283 }; w.items.push(it); return it; }
  function fit(x, wd, W) { W = W || CH.W; return clamp(wrapX(x, W), wd / 2 + 8, W - wd / 2 - 8); }
  CH.platX = function (p, t) { return p.amp ? p.x0 + p.amp * M.sin(p.ph + p.sp * t) : p.x; };
  CH.THUNDER = 3;
  CH.thunderPhase = function (p, t) { return ((t + p.off) % CH.THUNDER + CH.THUNDER) % CH.THUNDER; };
  CH.charged = function (p, t) { return p.kind === 'thunder' && CH.thunderPhase(p, t) > CH.THUNDER - 1.1; };

  function genRow(w, gapOverride) {
    var r = w.rng, W = w.W, laneScale = W / CH.W;
    var metres = w.genY / CH.PX, P = params(w, metres);
    var gap = gapOverride || lerp(P.gap[0], P.gap[1], r()) * w.gapScale;
    var y = w.genY + gap, m = y / CH.PX;
    var wd = M.round(lerp(P.wid[0], P.wid[1], r()) * w.widScale * (laneScale < 0.8 ? 0.72 : 1));
    var hazard = w.hazard;
    var kind = 'cloud', springs = !w.castleY || m < w.castleY / CH.PX - 12;
    if (P.trampAt && m >= w.trampNext && springs) { kind = 'tramp'; w.trampNext = m + P.trampEvery; }
    else if (P.jellyAt && m >= w.jellyNext && springs) { kind = 'jelly'; w.jellyNext = m + P.trampEvery * 2.2; }
    else if (m > 5 && r() < P.move * hazard) kind = 'move';
    else if (m > 6 && r() < P.cookie * hazard && w.lastKind !== 'cookie') kind = 'cookie';
    if (kind === 'tramp') wd = M.max(laneScale < 0.8 ? 108 : 138, M.round(wd * 0.82));
    if (kind === 'jelly') wd = M.max(laneScale < 0.8 ? 114 : 142, M.round(wd * 0.85));

    var reach = CH.VX * M.max(0.2, airTime(gap) - 0.16) * (w.level === 1 ? 0.45 : 0.65) * (laneScale < 0.8 ? 0.65 : 1);
    var step = lerp(M.min(60, reach * 0.3), reach, r());
    var dir = r() < 0.5 ? -1 : 1;
    var tx;
    if (w.level >= 1 && w.level <= 4 || w.duoLane) {
      var lo = wd / 2 + 8, hi = W - wd / 2 - 8;
      if (w.genX + dir * step < lo || w.genX + dir * step > hi) dir = -dir;
      tx = clamp(w.genX + dir * step, lo, hi);
    } else {
      tx = fit(w.genX + dir * step, wd, W);
    }
    var p = plat(w, kind, tx, y, wd);
    if (kind === 'move') {
      p.amp = M.min(lerp(55, 135, r()) * laneScale * (0.7 + 0.5 * hazard), (W - wd) / 2 - 12);
      p.x0 = clamp(p.x, p.amp + wd / 2 + 6, W - p.amp - wd / 2 - 6);
      p.sp = lerp(0.7, 1.25, r()) * (0.75 + 0.5 * hazard);
      p.ph = r() * 6.283;
      p.x = CH.platX(p, 0);
    }
    p.face = r() < 0.45 ? 1 + M.floor(r() * 3) : 0;
    var px = p.amp ? p.x0 : p.x;

    // Coin/Candy Trails guiding players upward along every arc!
    if (r() < P.candy) {
      var n = 2 + M.floor(r() * 3), ddx = wrapDx(px - w.genX, W);
      for (var c = 0; c < n; c++) {
        var f = n === 1 ? 0.55 : 0.2 + 0.65 * c / (n - 1);
        item(w, 'candy', w.genX + ddx * f, w.genY + gap * f + 68 + 56 * M.sin(f * M.PI));
      }
    }
    // Candy Boost Rings every ~15m!
    if (P.boostAt && m >= w.boostNext && (!w.castleY || m < w.castleY / CH.PX - 10)) {
      item(w, 'boostRing', fit(px, 110, W), y + 108);
      w.boostNext = m + (P.boostEvery || 15);
    }
    // Bonus Candy Rings off to one side
    if (P.ring && r() < P.ring && laneScale >= 0.8) {
      var rx = fit(px + (r() < 0.5 ? -1 : 1) * lerp(150, 240, r()), 130, W), ry = y + gap * 0.5 + 42;
      for (var k = 0; k < 6; k++) item(w, 'candy', rx + 52 * M.cos(k * M.PI / 3), ry + 52 * M.sin(k * M.PI / 3));
    }
    // Power-ups above the climb path
    if (P.powerAt && m >= w.powerNext && kind !== 'tramp' && kind !== 'jelly' && (!w.castleY || m < w.castleY / CH.PX - 12)) {
      item(w, P.powers[w.powerI % P.powers.length], px, y + 95);
      w.powerI++; w.powerNext = m + P.powerEvery;
    }

    extra(w, p, px);
    if (r() < P.extra) w.pending = { y: w.genY + gap, gap: gap, px: px, wd: wd, P: P, m: m };
    else w.pending = null;

    var calm = w.castleY ? w.castleY - y < 10 * CH.PX : false;
    if (!w.duoLane && !calm && m > 15 && r() < P.pigeon * (0.6 + 0.8 * hazard)) {
      w.foes.push({ kind: 'pigeon', x: r() * W, y: y + gap * 0.5 + 34, vx: (r() < 0.5 ? -1 : 1) * lerp(85, 145, r()) * (0.75 + 0.5 * hazard), dead: false, dt: 0, vy: 0, ph: r() * 6, seen: false });
    } else if (!w.duoLane && !calm && m > 20 && P.ufo && r() < P.ufo * (0.6 + 0.8 * hazard)) {
      var ua = lerp(130, 240, r());
      w.foes.push({ kind: 'ufo', x: W / 2, x0: clamp(r() * W, ua + 60, W - ua - 60), amp: ua, sp: lerp(0.5, 0.9, r()), ph: r() * 6.283, y: y + gap * 0.5 + 90, dead: false, dt: 0, vy: 0, seen: false, off: r() * 3 });
    }
    w.genY = y; w.genX = px; w.lastKind = kind;
    return p;
  }

  function extra(w, next, nx) {
    var e = w.pending;
    if (!e) return;
    w.pending = null;
    var r = w.rng, W = w.W, P = e.P, ek = 'cloud', laneScale = W / CH.W;
    var ew = M.round(lerp(P.wid[0], P.wid[1], r()) * w.widScale * (laneScale < 0.8 ? 0.68 : 0.9));
    if (e.m > 8 && r() < P.thunder * w.hazard) ek = 'thunder';
    else if (e.m > 6 && r() < P.cookie * w.hazard) ek = 'cookie';
    var ey = e.y + (r() - 0.6) * 0.4 * e.gap;
    if (next.y - ey > 225) ey = next.y - 225;
    if (w.castleY && ey > w.castleY - 80) return;
    var reach = CH.VX * M.max(0.2, airTime(next.y - ey) - 0.16) * 0.8;
    var noWrap = (w.level >= 1 && w.level <= 4) || w.duoLane;
    for (var tries = 0; tries < 6; tries++) {
      var ex = fit(e.px + W / 2 + (r() - 0.5) * 480 * laneScale, ew, W);
      var dn = noWrap ? M.abs(ex - nx) : M.abs(wrapDx(ex - nx, W));
      if (M.abs(wrapDx(ex - e.px, W)) < (ew + e.wd) / 2 + 24) continue;
      if (next.kind !== 'castle' && dn - next.w / 2 > reach) continue;
      if (dn < (ew + next.w) / 2 + 18 && next.y - ey < 90) continue;
      var q = plat(w, ek, ex, ey, ew);
      q.face = ek === 'thunder' ? 1 : r() < 0.35 ? 1 + M.floor(r() * 3) : 0;
      q.off = r() * CH.THUNDER;
      return;
    }
  }

  /* ------------------------------------------------------------- worlds */
  // opts: { level: 1..12 (0 = endless), diff: 0..1, seed, waitStart, width, duoLane, goalOverride }
  CH.create = function (opts) {
    opts = opts || {};
    var level = int(opts.level, 0, CH.LEVELS, 1), diff = clamp(num(opts.diff, 0.30), 0, 1);
    var W = opts.width || CH.W;
    var d = level === 1 ? 0.30 + (diff - 0.30) * 0.2 : diff;
    var goalM = opts.goalOverride || (level ? T[level - 1].goal : 0);
    var w = {
      W: W, duoLane: !!opts.duoLane, level: level, diff: diff, t: 0,
      phase: opts.waitStart ? 'ready' : 'squat', started: !opts.waitStart, pt: 0, ev: [],
      rng: rng(opts.duoLane ? ((num(opts.seed, 1) >>> 0) + 17) : (level ? level * 7919 + 13 : (num(opts.seed, 1) >>> 0) + 1)),
      gapScale: 1 + 0.22 * (d - 0.35), widScale: 1 - 0.22 * (d - 0.35), hazard: clamp(0.6 + 0.9 * d, 0.3, 1.5),
      plats: [], items: [], foes: [], cam: CH.CAM0, genY: 0, genX: W / 2, lastKind: '', pending: null, seed: num(opts.seed, 1),
      trampNext: 0, jellyNext: 0, powerNext: 0, boostNext: 0, powerI: 0,
      castleY: goalM ? goalM * CH.PX : 0,
      bubbles: opts.duoLane ? -1 : (level ? CH.bubbles(level, diff) : 1),
      m: { x: W / 2, y: 0, vx: 0, vy: 0, power: null, pt: 0, inv: 0, zap: 0, land: -9, on: null },
      maxY: 0, height: 0, mile: 0, streak: 0, lastLand: 0, mult: 1,
      candies: 0, picked: 0, total: 0, stars: 0, falls: 0, bonks: 0, stomps: 0, zaps: 0, powers: 0, boostRings: 0, hops: 0,
      won: false, lost: false, steered: false, steerDist: 0
    };
    var P = params(w, 0);
    w.trampNext = P.trampAt || 1e9; w.jellyNext = P.jellyAt || 1e9;
    w.powerNext = P.powerAt || 1e9; w.boostNext = P.boostAt || 1e9;
    plat(w, 'ground', W / 2, 0, W + 240);
    if (goalM) {
      for (var guard = 0; guard < 400; guard++) {
        var left = w.castleY - w.genY, g = lerp(P.gap[0], P.gap[1], w.rng()) * w.gapScale;
        if (left <= P.gap[1] * w.gapScale * 0.9) break;
        if (left - g < P.gap[0] * 0.6) g = left / 2;
        genRow(w, g);
      }
      var castle = plat(w, 'castle', W / 2, w.castleY, W + 240);
      castle.face = 1;
      extra(w, castle, W / 2);
      var sy = w.castleY * 0.62, sx = W / 2;
      for (var s = 0; s < w.plats.length; s++) if (w.plats[s].y > sy) { sx = w.plats[s].x + W / 2; sy = w.plats[s].y + 110; break; }
      item(w, 'star', fit(sx, 80, W), sy);
      for (var i = 0; i < w.items.length; i++) if (w.items[i].kind === 'candy') w.total++;
    } else ensure(w);
    return w;
  };

  // 2P Side-by-Side Sky Race (A/D vs Arrows): two identical 640px lanes racing to 50m!
  CH.createDuo = function (opts) {
    opts = opts || {};
    var seed = num(opts.seed, 2026) >>> 0;
    var goal = opts.goal || CH.DUO_GOAL;
    var diff = clamp(num(opts.diff, 0.25), 0, 1);
    var l0 = CH.create({ level: 2, diff: diff, seed: seed, waitStart: !!opts.waitStart, width: CH.LANE_W, duoLane: true, goalOverride: goal });
    var l1 = CH.create({ level: 2, diff: diff, seed: seed, waitStart: !!opts.waitStart, width: CH.LANE_W, duoLane: true, goalOverride: goal });
    return {
      duo: true, goal: goal, seed: seed, diff: diff,
      phase: opts.waitStart ? 'ready' : 'play', started: !opts.waitStart,
      t: 0, winner: -1, lanes: [l0, l1], ev: []
    };
  };

  function ensure(w) {
    if (w.castleY) return;
    while (w.genY < w.cam + CH.VIEW + 500) genRow(w);
    var low = w.cam - 400, keep = function (o) { return o.y > low; };
    if (w.plats.length > 60) w.plats = w.plats.filter(keep);
    if (w.items.length > 80) w.items = w.items.filter(function (o) { return o.y > low && !o.got; });
    if (w.foes.length > 16) w.foes = w.foes.filter(function (o) { return o.y > low && !(o.dead && o.dt > 1.5); });
  }
  CH.restart = function (w) { return CH.create({ level: w.level, diff: w.diff, seed: w.seed, width: w.W, duoLane: w.duoLane }); };

  /* --------------------------------------------------------------- step */
  function emit(w, type, a, b, c) { w.ev.push({ type: type, x: w.m.x, y: w.m.y, a: a, b: b, c: c }); }
  function approach(v, to, d) { return v < to ? M.min(to, v + d) : M.max(to, v - d); }
  function overlap(w, m, p, t, pad) {
    var dx = wrapDx(m.x - CH.platX(p, t), w.W);
    return M.abs(dx) < p.w / 2 + CH.HW + pad;
  }

  function hasSteerInput(input) {
    if (!input) return false;
    if (num(input.dir, 0) !== 0) return true;
    if (typeof input.mouseX === 'number' && input.mouseX === input.mouseX) return true;
    return !!input.go;
  }

  CH.step = function (w, dt, input) {
    input = input || {};
    var m = w.m;
    // Zero-title idle wait: stays at t=0, height=0, zero SFX until player steers!
    if (w.phase === 'ready') {
      if (!hasSteerInput(input)) return w;
      w.phase = 'play'; w.started = true; w.pt = 0;
      m.vy = CH.BOUNCE; m.land = w.t;
      emit(w, 'started');
      emit(w, 'bounce', 'ground', 0, 1);
    }

    w.t += dt; w.pt += dt;
    var t = w.t;
    for (var i = 0; i < w.plats.length; i++) {
      var p = w.plats[i];
      if (p.amp) p.x = CH.platX(p, t);
      if (p.broken && t - p.hitT > CH.REGROW) { p.broken = false; p.hitT = t; p.regrown = true; if (M.abs(p.y - m.y) < CH.VIEW) emit(w, 'regrow', p.x, p.y); }
    }
    stepFoes(w, dt);
    if (w.phase === 'over') return w;
    if (w.phase === 'rescue') { rescue(w, dt, input); return w; }
    if (w.phase === 'fell') {
      m.vy = M.max(-CH.VFALL, m.vy - CH.G * dt); m.y += m.vy * dt;
      if (w.pt >= CH.FELL) { w.phase = 'over'; w.lost = true; emit(w, 'lose'); }
      return w;
    }
    steer(w, dt, input);
    if (w.phase === 'squat') {
      if (w.pt >= CH.SQUAT) { w.phase = 'play'; w.pt = 0; m.vy = CH.BOUNCE; m.land = t; emit(w, 'bounce', 'ground', 0, 1); }
      return w;
    }
    if (w.phase === 'arrive') {
      m.vy -= CH.G * dt; m.y += m.vy * dt;
      if (m.y <= w.castleY) { m.y = w.castleY; m.vy = CH.BOUNCE * 0.42; m.land = t; emit(w, 'hop'); }
      if (w.pt >= CH.ARRIVE) { w.phase = 'over'; emit(w, 'done'); }
      return w;
    }
    if (m.inv > 0) m.inv = M.max(0, m.inv - dt);
    if (m.zap > 0) m.zap = M.max(0, m.zap - dt);
    var prevY = m.y;
    if (m.power) {
      m.pt -= dt;
      m.vy = CH.POWERS[m.power].vy;
      if (m.pt <= 0 || (w.castleY && m.y > w.castleY - 140)) {
        emit(w, 'powerEnd', m.power);
        m.power = null;
        if (w.castleY && m.y > w.castleY - 140) m.vy = M.sqrt(2 * CH.G * M.max(0, w.castleY + 60 - m.y));
      }
    } else m.vy = M.max(-CH.VFALL, m.vy - CH.G * dt);
    m.y += m.vy * dt;

    if (m.vy <= 0 && !m.power) {
      var best = null;
      for (var j = 0; j < w.plats.length; j++) {
        var q = w.plats[j];
        if (q.broken || prevY < q.y - 0.01 || m.y > q.y) continue;
        if (!overlap(w, m, q, t, w.level === 1 ? 18 : 8)) continue;
        if (!best || q.y > best.y) best = q;
      }
      if (best) land(w, best);
    }
    pickups(w);
    foes(w, dt);

    var target = m.y + CH.BH / 2 - CH.CAM_UP;
    if (w.castleY) target = M.min(target, w.castleY - 130);
    if (target > w.cam) w.cam += (target - w.cam) * M.min(1, dt * 9);
    if (w.phase !== 'play') return w;

    if (m.y > w.maxY) {
      w.maxY = m.y;
      w.height = M.floor(m.y / CH.PX * 10) / 10;
      var mile = M.floor(w.height / 10);
      if (mile > w.mile) { w.mile = mile; emit(w, 'mile', mile * 10); }
    }
    if (m.y + CH.BH < w.cam - 20) {
      w.streak = 0; w.mult = 1;
      if (w.bubbles !== 0) {
        if (w.bubbles > 0) w.bubbles--;
        w.falls++;
        w.phase = 'rescue'; w.pt = 0; m.power = null; m.vx *= 0.3; m.vy = 0;
        startRescue(w);
        emit(w, 'fall', w.bubbles);
      } else {
        w.falls++;
        w.phase = 'fell'; w.pt = 0;
        emit(w, 'falling');
      }
    }
    ensure(w);
    return w;
  };

  CH.stepDuo = function (duo, dt, inputs) {
    inputs = inputs || [{}, {}];
    if (duo.phase === 'over') return duo;
    if (duo.phase === 'ready') {
      if (!hasSteerInput(inputs[0]) && !hasSteerInput(inputs[1])) return duo;
      duo.phase = 'play'; duo.started = true;
      duo.ev.push({ type: 'started' });
      // Launch both racers simultaneously!
      inputs = [Object.assign({ go: true }, inputs[0]), Object.assign({ go: true }, inputs[1])];
    }
    duo.t += dt;
    for (var i = 0; i < 2; i++) {
      var lane = duo.lanes[i];
      CH.step(lane, dt, inputs[i]);
      if (lane.won && duo.winner < 0) {
        duo.winner = i;
        duo.phase = 'over';
        duo.ev.push({ type: 'duoWin', winner: i, heights: [duo.lanes[0].height, duo.lanes[1].height] });
      }
    }
    return duo;
  };

  function steer(w, dt, input) {
    var m = w.m, W = w.W, tv = 0, on = false;
    if (typeof input.mouseX === 'number' && input.mouseX === input.mouseX) {
      var mx = input.mouseX;
      if (mx < 24) {
        tv = -CH.VX; on = true;
        m.vx = approach(m.vx, tv, CH.ACC * dt * (m.vx > 0 ? 1.4 : 1));
      } else if (mx > W - 24) {
        tv = CH.VX; on = true;
        m.vx = approach(m.vx, tv, CH.ACC * dt * (m.vx < 0 ? 1.4 : 1));
      } else {
        var dx = mx - m.x;
        tv = clamp(dx * 7.5, -CH.VX, CH.VX); on = M.abs(dx) > 1.5;
        m.vx = approach(m.vx, tv, CH.ACC * dt);
        if (!on && M.abs(m.vx) < 30) m.vx = 0;
      }
    } else {
      var dir = clamp(num(input.dir, 0), -1, 1);
      if (dir) { on = true; m.vx = approach(m.vx, dir * CH.VX, CH.ACC * dt * (m.vx * dir < 0 ? 1.4 : 1)); }
      else m.vx = approach(m.vx, 0, CH.DRAG * dt);
    }
    var prevX = m.x;
    if (m.vx) m.x = wrapX(m.x + m.vx * dt, W);
    if (w.phase === 'play' && on) {
      w.steerDist += M.abs(wrapDx(m.x - prevX, W));
      if (!w.steered && w.steerDist > 20) { w.steered = true; emit(w, 'steer'); }
    }
  }

  function land(w, p) {
    var m = w.m, t = w.t;
    m.y = p.y; p.hitT = t; m.land = t; m.on = p;
    if (p.kind === 'castle') {
      m.vy = CH.BOUNCE * 0.5; m.vx = 0;
      w.won = true; w.phase = 'arrive'; w.pt = 0;
      w.stars = CH.starsFor(w);
      emit(w, 'arrive', w.stars);
      return;
    }
    if (p.kind === 'thunder' && CH.charged(p, t) && m.inv <= 0) {
      m.vy = -260; m.y = p.y - 1; m.zap = 0.55; m.inv = 0.8;
      w.streak = 0; w.mult = 1; w.zaps++;
      emit(w, 'zap', p.x, p.y);
      return;
    }
    var power = p.kind === 'tramp' ? CH.TRAMP : p.kind === 'jelly' ? CH.JELLY : CH.BOUNCE;
    m.vy = power;
    var dy = p.y - w.lastLand;
    if (dy > 8) w.streak++; else if (dy < -8) w.streak = 1; else w.streak = M.max(1, w.streak);
    w.lastLand = p.y;
    w.hops++;
    var mult = w.streak >= 10 ? 3 : w.streak >= 5 ? 2 : 1;
    if (mult > w.mult) emit(w, 'mult', mult);
    w.mult = mult;
    if (p.kind === 'cookie') { p.broken = true; emit(w, 'crumble', p.x, p.y, p.w); }
    emit(w, 'bounce', p.kind, w.streak, power / CH.BOUNCE);
  }

  function pickups(w) {
    var m = w.m, cy = m.y + CH.BH / 2;
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.got) continue;
      var dy = it.y - cy;
      if (dy > 90 || dy < -90) continue;
      var dx = wrapDx(it.x - m.x, w.W);
      var r = it.kind === 'boostRing' ? 68 : it.kind === 'candy' ? 50 : 58;
      if (dx * dx + dy * dy > r * r) continue;
      it.got = true;
      if (it.kind === 'candy') {
        w.picked++; w.candies += w.mult; emit(w, 'candy', w.mult, it.x, it.y);
      } else if (it.kind === 'boostRing') {
        w.boostRings++; w.streak++;
        var bonus = 5 * w.mult;
        w.candies += bonus;
        if (!m.power) m.vy = M.max(m.vy, CH.BOOST_RING);
        if (w.castleY && m.y > w.castleY - 260) m.vy = M.min(m.vy, M.sqrt(2 * CH.G * M.max(60, w.castleY + 90 - m.y)));
        emit(w, 'boostRing', bonus, it.x, it.y);
      } else if (it.kind === 'star') {
        w.candies += 10; emit(w, 'star', 10, it.x, it.y);
      } else {
        m.power = it.kind; m.pt = CH.POWERS[it.kind].t; m.vy = CH.POWERS[it.kind].vy; w.powers++;
        emit(w, 'power', it.kind, it.x, it.y);
      }
    }
  }

  function stepFoes(w, dt) {
    var W = w.W;
    for (var i = 0; i < w.foes.length; i++) {
      var f = w.foes[i];
      if (f.dead) { f.dt += dt; f.vy -= CH.G * 0.8 * dt; f.y += f.vy * dt; f.x = wrapX(f.x + f.vx * dt, W); continue; }
      if (f.flee) { f.dt += dt; f.y += (f.kind === 'ufo' ? 380 : 90) * dt; if (f.kind === 'ufo') f.x0 += f.vx * dt; }
      if (f.kind === 'pigeon') f.x = wrapX(f.x + f.vx * dt, W);
      else f.x = f.x0 + f.amp * M.sin(f.ph + f.sp * w.t);
    }
  }
  CH.beamOn = function (f, t) { return ((t + f.off) % 3.4) < 2.2; };
  function foes(w, dt) {
    var m = w.m, t = w.t;
    for (var i = 0; i < w.foes.length; i++) {
      var f = w.foes[i];
      if (f.dead || f.flee) continue;
      var dy = f.y - m.y;
      if (dy < -120 || dy > 320) continue;
      if (!f.seen && f.y < w.cam + CH.VIEW - 40) { f.seen = true; emit(w, 'foe', f.kind); }
      var dx = wrapDx(f.x - m.x, w.W);
      if (f.kind === 'ufo' && CH.beamOn(f, t) && !m.power) {
        var depth = f.y - (m.y + CH.BH / 2);
        if (depth > 20 && depth < 280 && M.abs(dx) < 46 + depth * 0.36) m.vx = clamp(m.vx + (dx > 0 ? 1 : -1) * 700 * dt, -CH.VX, CH.VX);
      }
      var hw = f.kind === 'ufo' ? 58 : 36, top = f.kind === 'ufo' ? 18 : 22, bot = f.kind === 'ufo' ? 20 : 24;
      if (M.abs(dx) > hw + CH.HW - 6 || m.y > f.y + top || m.y + CH.BH < f.y - bot) continue;
      if (m.power) { knock(w, f, dx); w.stomps++; w.candies += 3 * w.mult; emit(w, 'stomp', f.kind, 3 * w.mult, 1); continue; }
      if (m.vy < 0 && m.y > f.y - 12) {
        knock(w, f, dx);
        m.y = f.y + top; m.vy = CH.STOMP; m.land = t;
        w.stomps++; w.streak++; w.candies += 3 * w.mult;
        emit(w, 'stomp', f.kind, 3 * w.mult, 0);
      } else if (m.inv <= 0) {
        m.vy = M.min(m.vy, -340); m.vx = (dx > 0 ? -1 : 1) * 260; m.inv = 1.1;
        w.bonks++; w.streak = 0; w.mult = 1;
        f.flee = true; f.dt = 0; f.vx = (dx > 0 ? 1 : -1) * (f.kind === 'ufo' ? 200 : 420);
        emit(w, 'bonk', f.kind);
      }
    }
  }
  function knock(w, f, dx) { f.dead = true; f.dt = 0; f.vy = 420; f.vx = (dx > 0 ? 1 : -1) * 260; }
  function sure(p) { return !p.broken && p.kind !== 'thunder' && p.kind !== 'cookie' && p.kind !== 'ground'; }
  function startRescue(w) {
    var m = w.m, best = null, bd = 1e9;
    for (var i = 0; i < w.plats.length; i++) {
      var p = w.plats[i];
      if (!sure(p) || p.y < w.cam + 170 || p.y > w.cam + 640) continue;
      var d = M.abs(wrapDx(CH.platX(p, w.t) - m.x, w.W)) - p.w / 2;
      if (d < bd) { bd = d; best = p; }
    }
    w.ry = best ? clamp(best.y - 110, w.cam + 120, w.cam + 470) : w.cam + 250;
    w.ry0 = w.cam - CH.BH - 40;
    m.y = w.ry0;
  }
  function rescue(w, dt, input) {
    var m = w.m, k = M.min(1, w.pt / CH.RESCUE), e = 1 - (1 - k) * (1 - k) * (1 - k);
    steer(w, dt, input);
    m.y = w.ry0 + (w.ry + 90 - w.ry0) * e;
    if (k >= 1) {
      var ok = false;
      for (var i = 0; i < w.plats.length; i++) {
        var p = w.plats[i];
        if (!sure(p) || p.y < m.y - 170 || p.y > m.y - 20) continue;
        if (overlap(w, m, p, w.t, -10)) { ok = true; break; }
      }
      var rw = w.W < 800 ? 220 : 300;
      if (!ok) { var c = plat(w, 'cloud', fit(m.x, rw, w.W), w.ry, rw); c.rescue = true; c.face = 1; c.hitT = w.t; }
      w.phase = 'play'; w.pt = 0; m.vy = 320; m.inv = 1.5;
      w.lastLand = w.ry;
      emit(w, 'rescued');
    }
  }

  root.CH = CH;
})(typeof window !== 'undefined' ? window : this);

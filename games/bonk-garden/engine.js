/* Bonk Garden — Zero-Title Garden Pop Blitz: pure deterministic engine (1P & 2P Split-Garden Duel).
 *
 * Frame 1 renders a lush interactive garden with 3 live peeking moles — bonking Mole #1 immediately
 * starts Stage 1. Harsh bunny penalties are replaced with joyful Golden Crown Fever multipliers (x3)!
 * Snappy 25-30s blitz stages, 1-click 2P Split-Garden Duel (WASD vs Arrows/Mouse), and DDA pacing.
 */
(function (root) {
  'use strict';
  var BG = {}, M = Math;
  BG.W = 1280; BG.H = 720;
  BG.COMBO = 8;      // bonks in a row that ignite Golden Crown Fever
  BG.FRENZY = 6;     // seconds of Golden Crown Fever (x3 points!)
  BG.FEVER_MULT = 3; // Golden Crown Fever multiplier
  BG.RISE = 0.14;
  BG.SINK = 0.2;
  BG.DUCK = 0.12;
  BG.HIT = 0.56;
  BG.OVER = 1.25;
  BG.HEARTS = 3;
  BG.LEVELS_N = 12;
  BG.DUO_DUR = 30;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function num(v, d) { return typeof v === 'number' && v === v && v > -1e9 && v < 1e9 ? v : d; }
  BG.clamp = clamp;

  /* -------------------------------------------------------------- critters */
  // Zero harsh penalties! Golden Crown ('crown') gives +5 pts and ignites x3 Golden Crown Fever!
  BG.KINDS = {
    potato: { pts: 1, hp: 1, stay: 1 },
    crab: { pts: 1, hp: 1, stay: 1 },
    alien: { pts: 1, hp: 1, stay: 1 },
    carrot: { pts: 1, hp: 1, stay: 0.78 },
    helmet: { pts: 2, hp: 2, stay: 1.3 },
    disco: { pts: 4, hp: 1, stay: 0.7 },
    crown: { pts: 5, hp: 1, stay: 0.95, crown: true },
    sock: { pts: 2, hp: 1, stay: 0.72, hops: 2 },
    pie: { pts: 2, hp: 1, stay: 1.2 }
  };
  BG.WORLDS = [
    { id: 'garden', name: 'حقل الخضار', base: 'potato', cols: 3 },
    { id: 'beach', name: 'الشاطئ', base: 'crab', cols: 4 },
    { id: 'moon', name: 'قاعدة القمر', base: 'alien', cols: 4 }
  ];

  // Twelve snackable 25-30s blitz stages with joyful Golden Crown Fever triggers and zero bunny stun.
  var L = [
    { w: 0, dur: 25, kinds: [['base', 3], ['carrot', 1], ['crown', 0.45]], stay: 4.8, gap: 0.92, up: 3, goals: [5, 16, 30] },
    { w: 0, dur: 25, kinds: [['base', 3], ['carrot', 1.4], ['helmet', 1.2], ['crown', 0.5]], stay: 2.25, gap: 0.85, up: 3, goals: [8, 24, 44], intro: 'helmet' },
    { w: 0, dur: 25, kinds: [['base', 3], ['carrot', 1.4], ['helmet', 1], ['disco', 0.6], ['crown', 0.55]], stay: 2.0, gap: 0.8, up: 3, goals: [10, 28, 52], intro: 'disco' },
    { w: 0, dur: 28, kinds: [['base', 3], ['carrot', 1.4], ['helmet', 1], ['disco', 0.5], ['crown', 0.75]], stay: 1.9, gap: 0.76, up: 3, goals: [12, 32, 60], intro: 'crown' },
    { w: 1, dur: 28, kinds: [['base', 3], ['carrot', 1.4], ['helmet', 1], ['crown', 0.6]], stay: 1.82, gap: 0.74, up: 3, goals: [12, 34, 64], intro: 'crab' },
    { w: 1, dur: 28, kinds: [['base', 3], ['carrot', 1.2], ['helmet', 0.8], ['sock', 1.3], ['crown', 0.6]], stay: 1.74, gap: 0.72, up: 3, goals: [14, 36, 68], intro: 'sock' },
    { w: 1, dur: 28, kinds: [['base', 3], ['carrot', 1.2], ['helmet', 1], ['sock', 1], ['disco', 0.5], ['crown', 0.65]], stay: 1.66, gap: 0.68, up: 4, goals: [14, 38, 74] },
    { w: 1, dur: 30, kinds: [['base', 3], ['carrot', 1], ['helmet', 0.9], ['sock', 0.9], ['pie', 1.2], ['crown', 0.65]], stay: 1.58, gap: 0.66, up: 4, goals: [16, 42, 80], intro: 'pie' },
    { w: 2, dur: 30, kinds: [['base', 3], ['carrot', 1.2], ['helmet', 1], ['sock', 1], ['crown', 0.65]], stay: 1.52, gap: 0.64, up: 4, goals: [16, 44, 84], intro: 'alien' },
    { w: 2, dur: 30, kinds: [['base', 3], ['carrot', 1.2], ['helmet', 1], ['sock', 1], ['pie', 1], ['disco', 0.55], ['crown', 0.7]], stay: 1.45, gap: 0.62, up: 4, goals: [18, 46, 88] },
    { w: 2, dur: 30, kinds: [['base', 3], ['carrot', 1.3], ['helmet', 1.1], ['sock', 1.1], ['pie', 1], ['disco', 0.55], ['crown', 0.75]], stay: 1.38, gap: 0.58, up: 5, goals: [18, 48, 94] },
    { w: 2, dur: 30, kinds: [['base', 3], ['carrot', 1.4], ['helmet', 1.2], ['sock', 1.1], ['pie', 1.1], ['disco', 0.6], ['crown', 0.8]], stay: 1.32, gap: 0.56, up: 5, goals: [20, 52, 100] }
  ];
  BG.ENDLESS_GOALS = [20, 60, 140];

  BG.HAMMERS = [
    { id: 'squeak', name: 'مطرقة الصفّارة', stars: 0 },
    { id: 'chicken', name: 'الدجاجة المطاطية', stars: 3 },
    { id: 'bread', name: 'الخبز الطويل', stars: 7 },
    { id: 'spoon', name: 'الملعقة العملاقة', stars: 11 },
    { id: 'pillow', name: 'الوسادة', stars: 15 },
    { id: 'fish', name: 'السمكة', stars: 20 },
    { id: 'balloon', name: 'المطرقة المنفوخة', stars: 25 },
    { id: 'gold', name: 'المطرقة الذهبية', stars: 31 }
  ];
  BG.ENDLESS_AT = 3;

  BG.level = function (n, d) {
    n = clamp(M.floor(num(n, 1)), 1, BG.LEVELS_N);
    d = n === 1 ? 0 : clamp(num(d, 0.30), 0, 1);
    var b = L[n - 1], world = BG.WORLDS[b.w];
    var stayF = 1.22 - 0.42 * d, gapF = 1.08 - 0.16 * d;
    var kinds = b.kinds.map(function (k) {
      return [k[0] === 'base' ? world.base : k[0], k[1]];
    });
    var spec = {
      n: n, endless: false, duo: false, world: b.w, cols: world.cols, dur: b.dur, kinds: kinds,
      stay: b.stay * stayF, gap: b.gap * gapF, up: b.up + (d > 0.68 && n > 1 ? 1 : 0),
      goals: b.goals.slice(), intro: b.intro || '', whiffBreaks: n >= 5, d: d
    };
    if (n === 1) { spec.stay = b.stay; spec.even = true; }
    return spec;
  };

  BG.ENDLESS_STAGE = 12;
  BG.endless = function (stage, d) {
    stage = M.max(0, M.floor(num(stage, 0)));
    d = clamp(num(d, 0.30), 0, 1);
    var world = M.floor(stage / 4) % 3, base = BG.WORLDS[world].base;
    var kinds = [[base, 3], ['carrot', 1], ['crown', 0.55]];
    if (stage >= 1) kinds.push(['helmet', 1]);
    if (stage >= 2) kinds.push(['disco', 0.5], ['sock', 1]);
    if (stage >= 3) kinds.push(['pie', 0.9]);
    return {
      n: 0, endless: true, duo: false, world: world, cols: 4, dur: 0, kinds: kinds, stage: stage,
      stay: M.max(0.85, 2.6 * M.pow(0.9, stage)) * (1.22 - 0.42 * d),
      gap: M.max(0.42, 1.15 * M.pow(0.92, stage)) * (1.08 - 0.16 * d),
      up: M.min(6, 2 + M.ceil(stage / 2)), goals: BG.ENDLESS_GOALS.slice(), intro: '', whiffBreaks: true, d: d
    };
  };
  BG.stars = function (goals, score) { var s = 0; for (var i = 0; i < 3; i++) if (score >= goals[i]) s++; return s; };

  /* ---------------------------------------------------------------- the field */
  var KEYROWS = [['Q', 'W', 'E', 'R'], ['A', 'S', 'D', 'F'], ['Z', 'X', 'C', 'V']];
  BG.layout = function (cols) {
    var four = cols === 4, xs = four ? [298, 528, 752, 982] : [420, 640, 860], ys = [322, 472, 632];
    var rxs = four ? [72, 78, 84] : [80, 88, 96], out = [];
    for (var r = 0; r < 3; r++) for (var c = 0; c < xs.length; c++) {
      var rx = rxs[r];
      out.push({ x: xs[c], y: ys[r], rx: rx, ry: M.round(rx * 0.36), h: M.round(rx * 1.32), row: r, col: c, side: 0, key: KEYROWS[r][c], code: 'Key' + KEYROWS[r][c] });
    }
    return out;
  };

  // 2P Split-Garden Duel layout: 4 holes on Left (WASD) + 4 holes on Right (Arrows / Mouse)!
  BG.layoutDuo = function () {
    var left = [
      { x: 330, y: 344, rx: 76, key: 'W', code: 'KeyW', row: 0, col: 1 },
      { x: 186, y: 476, rx: 80, key: 'A', code: 'KeyA', row: 1, col: 0 },
      { x: 330, y: 608, rx: 84, key: 'S', code: 'KeyS', row: 2, col: 1 },
      { x: 474, y: 476, rx: 80, key: 'D', code: 'KeyD', row: 1, col: 2 }
    ];
    var right = [
      { x: 950, y: 344, rx: 76, key: '↑', code: 'ArrowUp', row: 0, col: 1 },
      { x: 806, y: 476, rx: 80, key: '←', code: 'ArrowLeft', row: 1, col: 0 },
      { x: 950, y: 608, rx: 84, key: '↓', code: 'ArrowDown', row: 2, col: 1 },
      { x: 1094, y: 476, rx: 80, key: '→', code: 'ArrowRight', row: 1, col: 2 }
    ];
    var out = [];
    left.forEach(function (h) { out.push({ x: h.x, y: h.y, rx: h.rx, ry: M.round(h.rx * 0.36), h: M.round(h.rx * 1.3), row: h.row, col: h.col, side: 0, key: h.key, code: h.code }); });
    right.forEach(function (h) { out.push({ x: h.x, y: h.y, rx: h.rx, ry: M.round(h.rx * 0.36), h: M.round(h.rx * 1.3), row: h.row, col: h.col, side: 1, key: h.key, code: h.code }); });
    return out;
  };

  /* -------------------------------------------------------------------- rng */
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
  BG.rng = rng;

  /* ------------------------------------------------------------------ world */
  // opts: { level: 1..12 or 0 (endless), d: 0..1, seed, waitStart, duo }
  BG.create = function (opts) {
    opts = opts || {};
    var isDuo = !!opts.duo;
    var lvl = isDuo ? 1 : M.floor(num(opts.level, 1)), d = clamp(num(opts.d, 0.30), 0, 1);
    var spec;
    if (isDuo) {
      spec = {
        n: 0, endless: false, duo: true, world: 0, cols: 4, dur: BG.DUO_DUR,
        kinds: [['potato', 3], ['carrot', 1.4], ['helmet', 0.8], ['disco', 0.6], ['crown', 0.7]],
        stay: 1.9, gap: 0.72, up: 2, goals: [15, 35, 65], intro: '', whiffBreaks: false, d: d
      };
    } else {
      spec = lvl === 0 ? BG.endless(0, d) : BG.level(lvl, d);
    }
    var holes = isDuo ? BG.layoutDuo() : BG.layout(spec.cols);
    holes.forEach(function (h) { h.c = null; h.cool = 0; });
    var w = {
      spec: spec, d: d, holes: holes, rnd: rng(num(opts.seed, 1)), ev: [],
      phase: 'play', waiting: !!opts.waitStart, started: !opts.waitStart,
      t: 0, pt: 0, score: 0, scores: [0, 0], swings: 0, bonks: 0, whiffs: 0, hits: 0,
      combo: 0, combos: [0, 0], bestCombo: 0, frenzy: 0, frenzies: 0, fevers: [0, 0],
      hearts: (!isDuo && lvl === 0) ? BG.HEARTS : 0,
      escapes: 0, pies: 0, popped: 0, nextId: 1, spawnT: spec.gap - 0.4,
      kindsSeen: {}, stars: 0, up: 0, winner: -1
    };
    if (w.waiting) {
      // Frame 1 interactive garden: 3 live peeking moles ready to bonk immediately!
      var attract = isDuo ? [0, 2, 4, 6] : [3, 4, 5];
      var baseKind = BG.WORLDS[spec.world].base;
      for (var i = 0; i < attract.length; i++) {
        var idx = attract[i];
        w.holes[idx].c = {
          id: w.nextId++, kind: baseKind, st: 'up', t: 0, stay: 99,
          hp: 1, helmet: false, hops: 0, free: false, wind: 0, mood: i % 3, born: 0
        };
      }
      w.up = attract.length;
    }
    return w;
  };

  function emit(w, e) { if (w.ev.length < 200) w.ev.push(e); }
  function bonkable(c) { return !!c && (c.st === 'rise' || c.st === 'up' || (c.st === 'down' && c.t < BG.SINK * 0.6)); }
  BG.bonkable = bonkable;
  function countUp(w, side) {
    var n = 0;
    for (var i = 0; i < w.holes.length; i++) {
      if (side != null && w.holes[i].side !== side) continue;
      var c = w.holes[i].c;
      if (c && c.st !== 'hit' && c.st !== 'gone') n++;
    }
    return n;
  }
  function has(w, kind) {
    for (var i = 0; i < w.holes.length; i++) { var c = w.holes[i].c; if (c && c.kind === kind && c.st !== 'hit') return true; }
    return false;
  }
  function emptyHoles(w, except, side) {
    var out = [];
    for (var i = 0; i < w.holes.length; i++) {
      if (i !== except && (side == null || w.holes[i].side === side) && !w.holes[i].c && w.holes[i].cool <= 0) out.push(i);
    }
    return out;
  }
  function pickKind(w) {
    var ks = w.spec.kinds, total = 0, i, list = [];
    for (i = 0; i < ks.length; i++) {
      var k = ks[i][0], wt = ks[i][1];
      if ((k === 'crown' || k === 'disco' || k === 'pie') && has(w, k)) continue;
      if (k === 'crown' && w.popped < 3) continue;
      list.push([k, wt]); total += wt;
    }
    var r = w.rnd() * total;
    for (i = 0; i < list.length; i++) { r -= list[i][1]; if (r <= 0) return list[i][0]; }
    return list[list.length - 1][0];
  }
  function place(w, i, kind, opts) {
    opts = opts || {};
    var k = BG.KINDS[kind] || BG.KINDS.potato, h = w.holes[i];
    var c = {
      id: opts.id || w.nextId++, kind: kind, st: 'rise', t: 0,
      stay: opts.stay || w.spec.stay * (w.spec.even ? 1 : k.stay) * (0.9 + w.rnd() * 0.2),
      hp: k.hp, helmet: kind === 'helmet', hops: opts.hops != null ? opts.hops : (k.hops || 0), free: !!opts.free,
      wind: 0, mood: M.floor(w.rnd() * 4), born: w.t
    };
    h.c = c;
    if (!opts.hop) { w.popped++; if (!w.kindsSeen[kind]) w.kindsSeen[kind] = 1; }
    emit(w, { type: opts.hop ? 'hop' : 'pop', hole: i, kind: kind, id: c.id, free: c.free, first: w.kindsSeen[kind] === 1 && !opts.hop });
    if (w.kindsSeen[kind] === 1) w.kindsSeen[kind] = 2;
    return c;
  }
  function spawn(w) {
    if (w.spec.duo) {
      // Mirrored fair spawns on both gardens!
      var kind = pickKind(w);
      var slot = M.floor(w.rnd() * 4);
      var ok = false;
      for (var tries = 0; tries < 4; tries++) {
        var idx = (slot + tries) % 4;
        if (!w.holes[idx].c && w.holes[idx].cool <= 0 && !w.holes[idx + 4].c && w.holes[idx + 4].cool <= 0) {
          place(w, idx, kind);
          place(w, idx + 4, kind);
          ok = true; break;
        }
      }
      if (!ok) {
        var f0 = emptyHoles(w, -1, 0), f1 = emptyHoles(w, -1, 1);
        if (f0.length) { place(w, f0[M.floor(w.rnd() * f0.length)], kind); ok = true; }
        if (f1.length) { place(w, f1[M.floor(w.rnd() * f1.length)], kind); ok = true; }
      }
      return ok;
    }
    var free = emptyHoles(w, -1);
    if (!free.length) return false;
    var i = free[M.floor(w.rnd() * free.length)];
    place(w, i, pickKind(w));
    return true;
  }
  function frenzyKind(w) {
    var r = w.rnd(), base = BG.WORLDS[w.spec.world].base;
    return r < 0.08 && !has(w, 'disco') ? 'disco' : r < 0.34 ? 'carrot' : base;
  }
  function startOver(w, why) {
    if (w.frenzy > 0) w.combo = 0;
    w.phase = 'over'; w.pt = 0; w.frenzy = 0; w.fevers[0] = 0; w.fevers[1] = 0;
    for (var i = 0; i < w.holes.length; i++) {
      var c = w.holes[i].c;
      if (c && (c.st === 'rise' || c.st === 'up')) { c.st = 'down'; c.t = 0; c.quiet = true; }
    }
    if (w.spec.duo) {
      w.winner = w.scores[0] > w.scores[1] ? 0 : w.scores[1] > w.scores[0] ? 1 : -1;
      w.score = M.max(w.scores[0], w.scores[1]);
      w.stars = 3;
    } else {
      w.stars = BG.stars(w.spec.goals, w.score);
    }
    emit(w, { type: why, score: w.score, stars: w.stars, winner: w.winner });
  }
  function escaped(w, i, c) {
    if (c.quiet) return;
    w.escapes++;
    var heart = w.spec.endless && !c.free && w.frenzy <= 0 && w.phase === 'play';
    if (heart) w.hearts = M.max(0, w.hearts - 1);
    emit(w, { type: 'escape', hole: i, kind: c.kind, heart: heart, hearts: w.hearts });
    if (heart && w.hearts <= 0) startOver(w, 'out');
  }

  BG.step = function (w, dt) {
    if (w.phase === 'done' || w.waiting) return w;
    var s = w.spec, i, h, c;
    if (w.phase === 'play') {
      w.t += dt;
      if (s.endless) {
        var stage = M.floor(w.t / BG.ENDLESS_STAGE);
        if (stage !== s.stage) {
          var was = s.world;
          w.spec = s = BG.endless(stage, w.d);
          emit(w, { type: 'stage', stage: stage, world: s.world, newWorld: s.world !== was });
        }
      }
    } else w.pt += dt;

    if (s.duo) {
      for (var sd = 0; sd < 2; sd++) {
        if (w.fevers[sd] > 0) {
          w.fevers[sd] = M.max(0, w.fevers[sd] - dt);
          if (w.fevers[sd] === 0) { w.combos[sd] = 0; emit(w, { type: 'calm', side: sd }); }
        }
      }
      w.frenzy = M.max(w.fevers[0], w.fevers[1]);
    } else if (w.frenzy > 0) {
      w.frenzy = M.max(0, w.frenzy - dt);
      if (w.frenzy === 0) { w.combo = 0; emit(w, { type: 'calm', side: 0 }); }
    }

    for (i = 0; i < w.holes.length; i++) {
      h = w.holes[i]; c = h.c;
      if (h.cool > 0) h.cool = M.max(0, h.cool - dt);
      if (!c) continue;
      c.t += dt;
      if (c.st === 'rise' && c.t >= BG.RISE) { c.st = 'up'; c.t = 0; }
      else if (c.st === 'up') {
        if (c.kind === 'pie') c.wind = clamp((c.t - (c.stay - 0.6)) / 0.6, 0, 1);
        if (c.t >= c.stay) {
          c.t = 0;
          if (c.kind === 'sock' && c.hops > 0) c.st = 'duck';
          else {
            c.st = 'down';
            if (c.kind === 'pie' && !c.quiet) { w.pies++; emit(w, { type: 'pie', hole: i, id: c.id }); }
          }
        }
      } else if (c.st === 'duck' && c.t >= BG.DUCK) {
        h.c = null; h.cool = 0.28;
        var to = emptyHoles(w, i, s.duo ? h.side : null);
        if (w.phase === 'play' && to.length) place(w, to[M.floor(w.rnd() * to.length)], 'sock', { id: c.id, hops: c.hops - 1, stay: c.stay * 0.9, free: c.free, hop: true });
        else escaped(w, i, c);
      } else if (c.st === 'down' && c.t >= BG.SINK) {
        h.c = null; h.cool = 0.3;
        escaped(w, i, c);
      } else if (c.st === 'hit' && c.t >= BG.HIT) {
        h.c = null; h.cool = (s.duo ? w.fevers[h.side] : w.frenzy) > 0 ? 0.2 : 0.28;
      }
    }

    if (w.phase === 'play') {
      if (!s.duo && w.frenzy > 0) {
        for (i = 0; i < w.holes.length; i++) {
          h = w.holes[i];
          if (!h.c && h.cool <= 0) place(w, i, frenzyKind(w), { free: true, stay: 1.5, hops: 0 });
        }
      } else if (s.duo) {
        for (var fsd = 0; fsd < 2; fsd++) {
          if (w.fevers[fsd] > 0) {
            for (i = 0; i < w.holes.length; i++) {
              h = w.holes[i];
              if (h.side === fsd && !h.c && h.cool <= 0) place(w, i, frenzyKind(w), { free: true, stay: 1.4, hops: 0 });
            }
          }
        }
        var up0 = countUp(w, 0), up1 = countUp(w, 1);
        var gapD = s.gap * ((up0 === 0 || up1 === 0) ? 0.45 : 1);
        w.spawnT = M.min(w.spawnT + dt, s.gap);
        if (w.spawnT >= gapD && (up0 < s.up || up1 < s.up) && spawn(w)) w.spawnT = 0;
      } else {
        w.up = countUp(w);
        var gap = s.gap * (w.up === 0 ? 0.45 : 1);
        w.spawnT = M.min(w.spawnT + dt, s.gap);
        if (w.spawnT >= gap && w.up < s.up && spawn(w)) w.spawnT = 0;
      }
      if (!s.endless && w.t >= s.dur) { w.t = s.dur; startOver(w, 'time'); }
    } else if (w.phase === 'over' && w.pt >= BG.OVER) {
      w.phase = 'done';
      emit(w, { type: 'end', score: w.score, stars: w.stars, endless: s.endless, duo: s.duo, winner: w.winner, level: s.n });
    }
    w.up = countUp(w);
    return w;
  };

  BG.holeAt = function (w, x, y) {
    var best = -1, bestD = 1e12, flat = -1, flatD = 1e12, any = -1, anyD = 1e12;
    for (var j = 0; j < w.holes.length; j++) {
      var h = w.holes[j], dx = x - h.x, dy = y - h.y;
      if (M.abs(dx) > h.rx * 1.24 || dy < -h.h * 0.95 || dy > h.ry * 2.4) continue;
      var cy = y - (h.y - h.h * 0.5), cd = dx * dx + cy * cy;
      if (bonkable(h.c)) { if (cd < bestD) { bestD = cd; best = j; } }
      else if (h.c && h.c.st === 'hit' && cd < flatD) { flatD = cd; flat = j; }
      var hd = dx * dx + dy * dy * 2;
      if (hd < anyD) { anyD = hd; any = j; }
    }
    return best >= 0 ? best : flat >= 0 ? flat : any;
  };

  BG.neighbours = function (w, i) {
    var h = w.holes[i], out = [];
    for (var j = 0; j < w.holes.length; j++) {
      var o = w.holes[j];
      if (o.side === h.side && M.abs(o.row - h.row) + M.abs(o.col - h.col) === 1) out.push(j);
    }
    return out;
  };

  function igniteFever(w, side, holeIdx) {
    if (w.spec.duo) {
      w.fevers[side] = BG.FRENZY;
      w.frenzy = M.max(w.fevers[0], w.fevers[1]);
    } else {
      w.frenzy = BG.FRENZY;
    }
    w.frenzies++;
    emit(w, { type: 'frenzy', hole: holeIdx, side: side });
  }

  function knock(w, i, extra) {
    var h = w.holes[i], side = h.side || 0, c = h.c, k = BG.KINDS[c.kind] || BG.KINDS.potato;
    var inFever = (w.spec.duo ? w.fevers[side] : w.frenzy) > 0;
    var mult = inFever ? BG.FEVER_MULT : 1;
    var pts;

    if (w.spec.duo) {
      w.combos[side]++;
      w.combo = M.max(w.combos[0], w.combos[1]);
    } else {
      w.combo++;
    }
    var curCombo = w.spec.duo ? w.combos[side] : w.combo;
    w.bestCombo = M.max(w.bestCombo, curCombo);
    w.bonks++;

    if (c.helmet) {
      c.helmet = false; c.hp--;
      c.st = 'up'; c.t = M.min(c.t, M.max(0, c.stay - 0.95));
      pts = 1 * mult;
      if (w.spec.duo) w.scores[side] += pts;
      w.score = w.spec.duo ? M.max(w.scores[0], w.scores[1]) : (w.score + pts);
      emit(w, { type: 'clank', hole: i, side: side, pts: pts, combo: curCombo, extra: !!extra, id: c.id, frenzy: inFever });
    } else {
      pts = k.pts * mult;
      if (w.spec.duo) w.scores[side] += pts;
      w.score = w.spec.duo ? M.max(w.scores[0], w.scores[1]) : (w.score + pts);
      c.st = 'hit'; c.t = 0;
      emit(w, { type: 'bonk', hole: i, side: side, kind: c.kind, pts: pts, combo: curCombo, extra: !!extra, id: c.id, frenzy: inFever });
    }

    // Golden Crown critter OR 8-bonk streak triggers joyful Golden Crown Fever (x3)!
    if ((k.crown && !extra) || (curCombo >= BG.COMBO && !inFever)) {
      igniteFever(w, side, i);
    }
    return true;
  }

  BG.swing = function (w, i) {
    if (w.phase !== 'play') return false;
    var h = i >= 0 ? w.holes[i] : null;
    if (w.waiting) {
      // Starting the round on Mole #1 bonk (or hole key)!
      w.waiting = false; w.started = true;
      // Give remaining waiting attract moles a normal stay so they don't linger forever
      for (var k = 0; k < w.holes.length; k++) {
        if (w.holes[k].c && w.holes[k].c.stay > 10) w.holes[k].c.stay = w.spec.stay;
      }
      emit(w, { type: 'started' });
    }
    w.swings++;
    var side = h ? (h.side || 0) : 0;
    var inFever = (w.spec.duo ? w.fevers[side] : w.frenzy) > 0;
    if (h && bonkable(h.c)) {
      var ok = knock(w, i, false);
      if (ok) w.hits++;
      if (inFever) {
        var nb = BG.neighbours(w, i);
        for (var n = 0; n < nb.length; n++) { var o = w.holes[nb[n]]; if (bonkable(o.c)) knock(w, nb[n], true); }
      }
      return ok;
    }
    if (h && h.c && h.c.st === 'hit') { emit(w, { type: 'again', hole: i, side: side }); return false; }
    w.whiffs++;
    var broke = w.spec.whiffBreaks && !inFever && (w.spec.duo ? w.combos[side] : w.combo) > 0;
    if (broke) { if (w.spec.duo) w.combos[side] = 0; else w.combo = 0; }
    emit(w, { type: 'whiff', hole: i, side: side, broke: broke });
    return false;
  };

  /* ----------------------------------------------------------------- saves */
  BG.newSave = function () {
    var z = [];
    for (var i = 0; i < BG.LEVELS_N; i++) z.push(0);
    return { v: 1, stars: z.slice(), best: z.slice(), endless: 0, hammer: 0, coach: false, keys: false, rounds: 0 };
  };
  function int(v, lo, hi, d) { return typeof v === 'number' && v === v && v >= lo && v <= hi ? M.floor(v) : d; }
  BG.loadSave = function (raw) {
    var s = BG.newSave();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return s;
    for (var i = 0; i < BG.LEVELS_N; i++) {
      if (Array.isArray(raw.stars)) s.stars[i] = int(raw.stars[i], 0, 3, 0);
      if (Array.isArray(raw.best)) s.best[i] = int(raw.best[i], 0, 1e6, 0);
      if (s.stars[i] > 0 && s.best[i] < L[i].goals[s.stars[i] - 1]) s.best[i] = L[i].goals[s.stars[i] - 1];
    }
    s.endless = int(raw.endless, 0, 1e6, 0);
    s.hammer = int(raw.hammer, 0, BG.HAMMERS.length - 1, 0);
    if (!BG.hammerOpen(s, s.hammer)) s.hammer = 0;
    s.coach = raw.coach === true;
    s.keys = raw.keys === true;
    s.rounds = int(raw.rounds, 0, 1e9, 0);
    return s;
  };
  BG.totalStars = function (save) { var n = 0; for (var i = 0; i < save.stars.length; i++) n += save.stars[i]; return n; };
  BG.hammerOpen = function (save, i) { return !!BG.HAMMERS[i] && BG.totalStars(save) >= BG.HAMMERS[i].stars; };
  BG.unlocked = function (save, n) { return n === 1 || (n >= 2 && n <= BG.LEVELS_N && (save.stars[n - 2] > 0 || save.stars[n - 1] > 0)); };
  BG.endlessOpen = function (save) { return save.stars[BG.ENDLESS_AT - 1] > 0; };
  BG.next = function (save) {
    for (var n = 1; n <= BG.LEVELS_N; n++) if (save.stars[n - 1] === 0 && BG.unlocked(save, n)) return n;
    return 0;
  };
  BG.record = function (save, n, score) {
    var i = n - 1, stars = BG.stars(L[i].goals, score), before = BG.totalStars(save), had = save.stars[i];
    var out = { stars: stars, newBest: score > save.best[i] && score > 0, prevBest: save.best[i], gained: M.max(0, stars - had), hammers: [], opened: 0, endless: false };
    var wasEndless = BG.endlessOpen(save), wasNext = n < BG.LEVELS_N && BG.unlocked(save, n + 1);
    save.best[i] = M.max(save.best[i], score);
    save.stars[i] = M.max(had, stars);
    var after = BG.totalStars(save);
    for (var h = 0; h < BG.HAMMERS.length; h++) if (BG.HAMMERS[h].stars > before && BG.HAMMERS[h].stars <= after) out.hammers.push(h);
    if (!wasNext && n < BG.LEVELS_N && BG.unlocked(save, n + 1)) out.opened = n + 1;
    if (!wasEndless && BG.endlessOpen(save)) out.endless = true;
    return out;
  };
  BG.recordEndless = function (save, score) {
    var out = { stars: BG.stars(BG.ENDLESS_GOALS, score), newBest: score > save.endless && score > 0, prevBest: save.endless, gained: 0, hammers: [], opened: 0, endless: false };
    save.endless = M.max(save.endless, score);
    return out;
  };

  root.BG = BG;
})(typeof window !== 'undefined' ? window : this);

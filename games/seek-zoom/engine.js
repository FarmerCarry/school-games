/* ابحث وكبّر — the pure rules (no DOM, no Kit, no Math.random: every round is seeded).
 * Four places, four short rounds each. A round hides 4 or 5 things (pictures in the tray)
 * in a crowd of look-alikes; the child moves a magnifying glass, gets warmer/colder from
 * its rim, and clicks what they find. Exposes window.SZ (and module.exports for Node). */
(function (root) {
  'use strict';
  var SZ = root.SZ = root.SZ || {};
  var W = 1280, H = 720, TOP = 78, TRAY = 112, SIDE = 20;
  SZ.W = W; SZ.H = H; SZ.TOP = TOP; SZ.TRAY = TRAY;
  SZ.Z_MIN = 2; SZ.Z_MAX = 3.2; SZ.LENS_R = 118;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function rng(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  SZ.rng = rng; SZ.clamp = clamp;

  // Things that can be hidden; each place uses its own set plus a few from everywhere.
  SZ.COLORS = ['#ff4d4d', '#ffb02e', '#ffe14d', '#5fd35a', '#3da9ff', '#a66cf0', '#ff7ad9', '#ffffff'];
  SZ.COLOR_NAMES = ['أحمر', 'برتقالي', 'أصفر', 'أخضر', 'أزرق', 'بنفسجي', 'وردي', 'أبيض'];
  SZ.SCENES = [
    { id: 'park', name: 'الحديقة', kinds: ['flower', 'kite', 'ball', 'duck', 'leaf', 'mushroom', 'apple', 'snail', 'balloon', 'cat'] },
    { id: 'beach', name: 'الشاطئ', kinds: ['fish', 'shell', 'crab', 'star', 'boat', 'ball', 'duck', 'balloon', 'heart', 'snail'] },
    { id: 'toys', name: 'غرفة الألعاب', kinds: ['car', 'bear', 'ball', 'robot', 'cupcake', 'sock', 'key', 'bell', 'heart', 'star'] },
    { id: 'space', name: 'الفضاء', kinds: ['rocket', 'planet', 'star', 'ufo', 'robot', 'moon', 'heart', 'key', 'bell', 'balloon'] }
  ];
  SZ.ROUNDS = 4;
  // Every kind once (the sticker album), in the order the places first use them.
  SZ.KINDS = [];
  SZ.SCENES.forEach(function (sc) { sc.kinds.forEach(function (k) { if (SZ.KINDS.indexOf(k) < 0) SZ.KINDS.push(k); }); });
  var MOVERS = { fish: 1, duck: 1, snail: 1, crab: 1, ufo: 1, rocket: 1, car: 1, boat: 1, cat: 1 };

  // The difficulty dial (0 easy .. 1 hard) and the round (0..3) shape a round.
  function spec(scene, round, level) {
    var d = clamp(level == null ? 0.3 : level, 0, 1), k = clamp(round, 0, 3) / 3;
    return {
      scene: clamp(scene | 0, 0, SZ.SCENES.length - 1), round: clamp(round | 0, 0, 3),
      targets: round === 0 ? 4 : 5,
      decoys: Math.round(lerp(24, 92, k * 0.75 + d * 0.25)),
      size: lerp(27, 13, k * 0.7 + d * 0.3),            // radius of the things to find
      twins: round === 0 ? 0 : Math.round(lerp(1, 4, k * 0.6 + d * 0.4)), // same thing, other colour
      movers: round >= 2 ? (round === 3 ? 2 : 1) : 0,
      speed: lerp(0.7, 1.2, d)
    };
  }

  function overlaps(list, x, y, r, slack) {
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (Math.hypot(o.x - x, o.y - y) < (o.r + r) * slack) return true;
    }
    return false;
  }
  function spot(rand, r) {
    return { x: lerp(SIDE + r + 6, W - SIDE - r - 6, rand()), y: lerp(TOP + r + 8, H - TRAY - r - 8, rand()) };
  }

  function create(sceneIdx, round, level, seed) {
    var S = spec(sceneIdx, round, level), scene = SZ.SCENES[S.scene];
    var rand = rng(seed || (S.scene * 97 + S.round * 13 + 5));
    var kinds = scene.kinds.slice(), targets = [], decoys = [], placed = [];
    // shuffle the kinds and pick the things to find: each a kind with its own colour
    for (var i = kinds.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)); var t = kinds[i]; kinds[i] = kinds[j]; kinds[j] = t; }
    // rounds with moving things always get them: bring kinds that can move to the front
    for (var m = 0, put = 0; m < kinds.length && put < S.movers; m++) if (MOVERS[kinds[m]]) { var t0 = kinds[put]; kinds[put] = kinds[m]; kinds[m] = t0; put++; }
    var movers = 0;
    for (var n = 0; n < S.targets; n++) {
      var kind = kinds[n], color = Math.floor(rand() * SZ.COLORS.length), p, tries = 0;
      do { p = spot(rand, S.size); tries++; } while (tries < 200 && (overlaps(placed, p.x, p.y, S.size, 2.2)));
      var tg = { kind: kind, color: color, x: p.x, y: p.y, r: S.size * lerp(0.9, 1.1, rand()), got: false, rot: lerp(-0.4, 0.4, rand()) };
      if (movers < S.movers && MOVERS[kind]) {
        movers++;
        tg.move = { ax: lerp(40, 80, rand()), ay: lerp(14, 34, rand()), w: lerp(0.35, 0.6, rand()) * S.speed, ph: rand() * 6.28 };
        tg.x = clamp(tg.x, SIDE + tg.move.ax + tg.r + 8, W - SIDE - tg.move.ax - tg.r - 8);
        tg.y = clamp(tg.y, TOP + tg.move.ay + tg.r + 8, H - TRAY - tg.move.ay - tg.r - 8);
      }
      targets.push(tg);
      placed.push({ x: tg.x, y: tg.y, r: tg.r + (tg.move ? tg.move.ax : 0) });
    }
    // look-alikes: the same kind in another colour
    var twins = 0;
    for (var tw = 0; tw < S.twins * 3 && twins < S.twins; tw++) {
      var src = targets[tw % targets.length], c2 = (src.color + 1 + Math.floor(rand() * (SZ.COLORS.length - 1))) % SZ.COLORS.length;
      var q = spot(rand, src.r), k2 = 0;
      while (k2++ < 100 && overlaps(placed, q.x, q.y, src.r, 1.3)) q = spot(rand, src.r);
      if (k2 >= 100) continue;
      decoys.push({ kind: src.kind, color: c2, x: q.x, y: q.y, r: src.r * lerp(0.85, 1.15, rand()), rot: lerp(-0.5, 0.5, rand()) });
      placed.push({ x: q.x, y: q.y, r: src.r });
      twins++;
    }
    // the crowd: anything except an exact copy of a thing to find; it may hide behind targets
    var all = scene.kinds;
    for (var dc = 0; dc < S.decoys * 4 && decoys.length < S.decoys + twins; dc++) {
      var kd = all[Math.floor(rand() * all.length)], col = Math.floor(rand() * SZ.COLORS.length);
      if (targets.some(function (t2) { return t2.kind === kd && t2.color === col; })) continue;
      // early rounds keep look-alikes to the few placed on purpose; later the crowd may hold some
      if (S.round < 2 && targets.some(function (t2) { return t2.kind === kd; })) continue;
      if (S.round >= 2 && targets.some(function (t2) { return t2.kind === kd; }) && rand() < 0.55) continue;
      var rr = lerp(S.size * 0.8, S.size * 1.35, rand()), z = spot(rand, rr);
      // never cover a thing to find (targets are drawn on top, but keep their faces clear)
      if (targets.some(function (t2) { return Math.hypot(t2.x - z.x, t2.y - z.y) < (t2.r + rr) * 0.9 + (t2.move ? t2.move.ax : 0); })) continue;
      if (overlaps(decoys, z.x, z.y, rr, 0.55)) continue;
      decoys.push({ kind: kd, color: col, x: z.x, y: z.y, r: rr, rot: lerp(-0.6, 0.6, rand()) });
    }
    return { S: S, scene: S.scene, round: S.round, targets: targets, decoys: decoys, t: 0, wrong: 0, hints: 0, clicks: 0, found: 0, done: false, rand: rng((seed || 1) * 31 + 7), ev: [] };
  }

  function pos(tg, t) {
    if (!tg.move) return { x: tg.x, y: tg.y };
    var m = tg.move, a = t * m.w * Math.PI * 2 / 3 + m.ph;
    return { x: tg.x + Math.cos(a) * m.ax, y: tg.y + Math.sin(a * 2) * m.ay * 0.5 + Math.sin(a) * m.ay * 0.5 };
  }
  function step(w, dt) { if (!w.done) w.t += dt; }

  // A click at scene point (x, y). Returns { type: 'found'|'twin'|'wrong'|'none', target }.
  function click(w, x, y) {
    if (w.done) return { type: 'none' };
    w.clicks++;
    var best = null, bd = 1e9;
    for (var i = 0; i < w.targets.length; i++) {
      var tg = w.targets[i];
      if (tg.got) continue;
      var p = pos(tg, w.t), d = Math.hypot(p.x - x, p.y - y);
      if (d <= tg.r + 7 && d < bd) { best = i; bd = d; }
    }
    if (best !== null) {
      var T = w.targets[best], P = pos(T, w.t);
      T.got = true; T.gx = P.x; T.gy = P.y;
      w.found++;
      var ev = { type: 'found', index: best, x: P.x, y: P.y, found: w.found };
      w.ev.push(ev);
      if (w.found === w.targets.length) { w.done = true; w.ev.push({ type: 'done', stars: stars(w), time: w.t }); }
      return ev;
    }
    w.wrong++;
    for (var j = 0; j < w.decoys.length; j++) {
      var dcy = w.decoys[j];
      if (Math.hypot(dcy.x - x, dcy.y - y) <= dcy.r + 4 && w.targets.some(function (t2) { return !t2.got && t2.kind === dcy.kind; })) {
        var tw = { type: 'twin', x: x, y: y, kind: dcy.kind };
        w.ev.push(tw);
        return tw;
      }
    }
    var wr = { type: 'wrong', x: x, y: y };
    w.ev.push(wr);
    return wr;
  }

  // 0 (cold) .. 1 (right on top of something still to find), for the lens rim.
  function heat(w, x, y) {
    var best = 1e9;
    for (var i = 0; i < w.targets.length; i++) {
      if (w.targets[i].got) continue;
      var p = pos(w.targets[i], w.t);
      best = Math.min(best, Math.hypot(p.x - x, p.y - y));
    }
    return best > 1e8 ? 0 : clamp(1 - (best - 20) / 360, 0, 1);
  }

  // A hint: a circle that surely holds one thing still to find (the one nearest the lens).
  function hint(w, x, y) {
    var pick = null, bd = 1e9;
    for (var i = 0; i < w.targets.length; i++) {
      var tg = w.targets[i];
      if (tg.got) continue;
      var p = pos(tg, w.t), d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; pick = { i: i, p: p, tg: tg }; }
    }
    if (!pick) return null;
    w.hints++;
    var r = 70 + (pick.tg.move ? pick.tg.move.ax : 0), a = w.rand() * Math.PI * 2, off = w.rand() * (r - pick.tg.r - 10) * 0.6;
    return { x: pick.p.x + Math.cos(a) * off, y: pick.p.y + Math.sin(a) * off, r: r, index: pick.i };
  }

  function stars(w) { return w.wrong <= 2 && w.hints <= 1 ? 3 : w.wrong <= 5 && w.hints <= 3 ? 2 : 1; }

  /* ------------------------------------------------------------ saves */
  var COUNT = SZ.SCENES.length * SZ.ROUNDS;
  SZ.COUNT = COUNT;
  function loadSave(raw) {
    var s = { v: 2, stars: [], best: [], coach: false, stickers: [] };
    for (var i = 0; i < COUNT; i++) { s.stars.push(0); s.best.push(0); }
    if (!raw || typeof raw !== 'object') return s;
    for (var j = 0; j < COUNT; j++) {
      var st = raw.stars && raw.stars[j], b = raw.best && raw.best[j];
      if (typeof st === 'number' && st >= 0 && st <= 3) s.stars[j] = Math.floor(st);
      if (typeof b === 'number' && b > 0 && b < 3600) s.best[j] = Math.round(b * 10) / 10;
    }
    if (raw.coach === true) s.coach = true;
    if (Array.isArray(raw.stickers)) raw.stickers.forEach(function (k) { if (SZ.KINDS.indexOf(k) >= 0 && s.stickers.indexOf(k) < 0) s.stickers.push(k); });
    return s;
  }
  function totalStars(s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); }
  function unlocked(s) { var k = 0; for (var i = 0; i < COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(COUNT - 1, k); }
  function record(s, idx, res, kinds) {
    var openBefore = unlocked(s), out = { newStars: 0, newBest: false, opened: -1, stickers: [] };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    if (!s.best[idx] || res.time < s.best[idx]) { out.newBest = !!s.best[idx]; s.best[idx] = Math.round(res.time * 10) / 10; }
    (kinds || []).forEach(function (k) { if (SZ.KINDS.indexOf(k) >= 0 && s.stickers.indexOf(k) < 0) { s.stickers.push(k); out.stickers.push(k); } });
    if (unlocked(s) > openBefore) out.opened = unlocked(s);
    return out;
  }

  SZ.spec = spec; SZ.create = create; SZ.pos = pos; SZ.step = step; SZ.click = click; SZ.heat = heat; SZ.hint = hint;
  SZ.stars = stars; SZ.loadSave = loadSave; SZ.totalStars = totalStars; SZ.unlocked = unlocked; SZ.record = record;
  if (typeof module === 'object' && module.exports) module.exports = SZ;
})(typeof window !== 'undefined' ? window : this);

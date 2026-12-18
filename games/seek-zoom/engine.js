/* ابحث وكبّر — the pure rules (no page, no Kit, no clock, no randomness of its own: every
 * round is seeded). Four places, five rounds each. A round hides a short list of things in a
 * crowd of look-alikes and asks for them one at a time: the wanted thing is shown big, the
 * child moves a magnifying glass over the picture (its rim warms up near the wanted thing)
 * and clicks it. A quick find scores more and quick finds in a row build a run; a run of
 * three lights the super lens. Nobody stays lost: after a few seconds a ring shows where to
 * look, and a few seconds later a smaller one. «صيد سريع» is a race against the clock
 * through every open place. Exposes SZ (a global, and module.exports for Node). */
(function (root) {
  'use strict';
  var SZ = root.SZ = root.SZ || {};
  var W = 1280, H = 720, TOP = 78, TRAY = 112, SIDE = 20;
  SZ.W = W; SZ.H = H; SZ.TOP = TOP; SZ.TRAY = TRAY;
  SZ.Z_MIN = 2; SZ.Z_MAX = 3.2; SZ.LENS_R = 118;
  SZ.FAST = 3;            // a find within this many seconds scores full points
  SZ.RUN = 5;             // finds within this many seconds (and no miss) keep the run going
  SZ.SUPER = 3;           // a run this long lights the super lens…
  SZ.SUPER_T = 6;         // …for this many seconds
  SZ.HELP = [6, 11];      // seconds before the big ring, then the small ring
  SZ.HUNT = { start: 45, perFind: 3, max: 75, per: 3 };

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

  // Things that can be hidden; each place uses its own set.
  SZ.COLORS = ['#ff4d4d', '#ffb02e', '#ffe14d', '#5fd35a', '#3da9ff', '#a66cf0', '#ff7ad9', '#ffffff'];
  SZ.COLOR_NAMES = ['الأحمر', 'البرتقالي', 'الأصفر', 'الأخضر', 'الأزرق', 'البنفسجي', 'الوردي', 'الأبيض'];
  SZ.SCENES = [
    { id: 'park', name: 'الحديقة', kinds: ['flower', 'kite', 'ball', 'duck', 'leaf', 'mushroom', 'apple', 'snail', 'balloon', 'cat'] },
    { id: 'beach', name: 'الشاطئ', kinds: ['fish', 'shell', 'crab', 'star', 'boat', 'ball', 'duck', 'balloon', 'heart', 'snail'] },
    { id: 'toys', name: 'غرفة الألعاب', kinds: ['car', 'bear', 'ball', 'robot', 'cupcake', 'sock', 'key', 'bell', 'heart', 'star'] },
    { id: 'space', name: 'الفضاء', kinds: ['rocket', 'planet', 'star', 'ufo', 'robot', 'moon', 'heart', 'key', 'bell', 'balloon'] }
  ];
  SZ.ROUNDS = 5;
  SZ.COUNT = SZ.SCENES.length * SZ.ROUNDS;
  // Every kind once (the sticker album), in the order the places first use them.
  SZ.KINDS = [];
  SZ.SCENES.forEach(function (sc) { sc.kinds.forEach(function (k) { if (SZ.KINDS.indexOf(k) < 0) SZ.KINDS.push(k); }); });
  var MOVERS = { fish: 1, duck: 1, snail: 1, crab: 1, ufo: 1, rocket: 1, car: 1, boat: 1, cat: 1, balloon: 1, kite: 1, planet: 1 };

  // The difficulty dial (0 easy .. 1 hard) and the round (0..4) shape a round.
  SZ.spec = function (place, round, dial) {
    var d = clamp(dial == null ? 0.3 : dial, 0, 1), r = clamp(round | 0, 0, SZ.ROUNDS - 1), k = r / (SZ.ROUNDS - 1);
    return {
      place: clamp(place | 0, 0, SZ.SCENES.length - 1), round: r,
      finds: r === 0 ? 5 : 6,
      decoys: Math.round(lerp(26, 84, k * 0.75 + d * 0.25)),
      size: lerp(28, 15, k * 0.7 + d * 0.3),                  // radius of the things to find
      twins: r === 0 ? 0 : Math.round(lerp(1, 3, k * 0.6 + d * 0.4)), // per thing: same thing, other colour
      movers: r < 2 ? 0 : r === 4 ? 3 : r - 1,
      speed: lerp(0.7, 1.2, d),
      slow: lerp(11, 8, k * 0.6 + d * 0.4)                    // seconds until a find scores the least
    };
  };

  function overlaps(list, x, y, r, slack) {
    for (var i = 0; i < list.length; i++) { var o = list[i]; if (Math.hypot(o.x - x, o.y - y) < (o.r + r) * slack) return true; }
    return false;
  }
  function spot(rand, r) { return { x: lerp(SIDE + r + 6, W - SIDE - r - 6, rand()), y: lerp(TOP + r + 8, H - TRAY - r - 8, rand()) }; }
  function shuffle(a, rand) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rand() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }

  // A picture full of things: S.finds of them to find (each a kind in its own colour, never
  // repeated in the crowd) and the crowd around them.
  function fill(S, rand) {
    var scene = SZ.SCENES[S.place], kinds = shuffle(scene.kinds.slice(), rand), targets = [], decoys = [], placed = [];
    // moving things first, so rounds with movers always get them
    for (var m = 0, put = 0; m < kinds.length && put < S.movers; m++) if (MOVERS[kinds[m]]) { var t0 = kinds[put]; kinds[put] = kinds[m]; kinds[m] = t0; put++; }
    var movers = 0, used = {};
    for (var n = 0; n < S.finds; n++) {
      var kind = kinds[n % kinds.length], color, p, tries = 0;
      do color = Math.floor(rand() * SZ.COLORS.length); while (used[kind + color] && tries++ < 20);
      used[kind + color] = 1;
      tries = 0;
      do { p = spot(rand, S.size); tries++; } while (tries < 200 && overlaps(placed, p.x, p.y, S.size, 2.2));
      var tg = { kind: kind, color: color, x: p.x, y: p.y, r: S.size * lerp(0.9, 1.1, rand()), got: false, rot: lerp(-0.4, 0.4, rand()),
        ring: { a: rand() * 6.283, k: rand() } };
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
    for (var a = 0; a < targets.length; a++) for (var tw = 0; tw < S.twins; tw++) {
      var src = targets[a], c2 = (src.color + 1 + Math.floor(rand() * (SZ.COLORS.length - 1))) % SZ.COLORS.length;
      if (used[src.kind + c2]) continue;
      var q = spot(rand, src.r), k2 = 0;
      while (k2++ < 100 && overlaps(placed, q.x, q.y, src.r, 1.3)) q = spot(rand, src.r);
      if (k2 >= 100) continue;
      decoys.push({ kind: src.kind, color: c2, x: q.x, y: q.y, r: src.r * lerp(0.85, 1.15, rand()), rot: lerp(-0.5, 0.5, rand()), twin: true });
      placed.push({ x: q.x, y: q.y, r: src.r });
    }
    // the crowd: anything except an exact copy of a thing to find, never over one
    var all = scene.kinds, goal = decoys.length + S.decoys;
    for (var dc = 0; dc < S.decoys * 5 && decoys.length < goal; dc++) {
      var kd = all[Math.floor(rand() * all.length)], col = Math.floor(rand() * SZ.COLORS.length);
      if (used[kd + col]) continue;
      if (S.round < 2 && targets.some(function (t2) { return t2.kind === kd; })) continue;
      var rr = lerp(S.size * 0.8, S.size * 1.35, rand()), z = spot(rand, rr);
      if (targets.some(function (t2) { return Math.hypot(t2.x - z.x, t2.y - z.y) < (t2.r + rr) * 0.95 + (t2.move ? t2.move.ax + t2.move.ay : 0); })) continue;
      if (overlaps(decoys, z.x, z.y, rr, 0.55)) continue;
      decoys.push({ kind: kd, color: col, x: z.x, y: z.y, r: rr, rot: lerp(-0.6, 0.6, rand()) });
    }
    return { targets: targets, decoys: decoys };
  }

  function blank(S, rand, hunt) {
    return { S: S, place: S.place, round: S.round, hunt: hunt, page: 0, targets: [], decoys: [], rand: rand,
      t: 0, wt: 0, cur: 0, help: 0, hinted: false, found: 0, wrong: 0, clicks: 0, hints: 0,
      score: 0, base: 0, combo: 0, bestCombo: 0, superT: 0, lastFind: -99, done: false, ev: [],
      left: hunt ? SZ.HUNT.start : 0 };
  }
  SZ.create = function (place, round, dial, seed) {
    var S = SZ.spec(place, round, dial), rand = rng(seed || (S.place * 97 + S.round * 13 + 5)), w = blank(S, rand, false), f = fill(S, rand);
    w.targets = f.targets; w.decoys = f.decoys;
    return w;
  };
  // The race: pages of three things, place after place (of the `places` open), each page a
  // little more crowded.
  SZ.createHunt = function (places, dial, seed) {
    var rand = rng(seed || 1), w = blank(SZ.spec(0, 0, dial), rand, true);
    w.places = clamp(places | 0, 1, SZ.SCENES.length);
    w.dial = clamp(dial == null ? 0.3 : dial, 0, 1);
    newPage(w);
    return w;
  };
  function newPage(w) {
    var S = SZ.spec(w.page % w.places, Math.min(SZ.ROUNDS - 1, 1 + Math.floor(w.page / 2)), w.dial);
    S.finds = SZ.HUNT.per;
    var f = fill(S, w.rand);
    w.S = S; w.place = S.place; w.round = S.round;
    w.targets = f.targets; w.decoys = f.decoys; w.cur = 0; w.wt = 0; w.help = 0; w.hinted = false;
  }

  SZ.pos = function (tg, t) {
    if (!tg.move) return { x: tg.x, y: tg.y };
    var m = tg.move, a = t * m.w * Math.PI * 2 / 3 + m.ph;
    return { x: tg.x + Math.cos(a) * m.ax, y: tg.y + Math.sin(a * 2) * m.ay * 0.5 + Math.sin(a) * m.ay * 0.5 };
  };
  SZ.wanted = function (w) { return w.done ? null : w.targets[w.cur] || null; };

  SZ.step = function (w, dt) {
    if (w.done) return;
    w.t += dt; w.wt += dt;
    if (w.superT > 0) { w.superT = Math.max(0, w.superT - dt); if (!w.superT) w.ev.push({ type: 'superEnd' }); }
    // the run ends when the next find takes too long
    if (w.combo && w.t - w.lastFind > SZ.RUN) w.combo = 0;
    var h = w.wt >= SZ.HELP[1] ? 2 : w.wt >= SZ.HELP[0] ? 1 : 0;
    if (h > w.help) { w.help = h; w.ev.push({ type: 'help', level: h, index: w.cur }); }
    if (w.hunt) {
      w.left -= dt;
      if (w.left <= 0) { w.left = 0; w.done = true; w.ev.push({ type: 'done', stars: 0, time: w.t, score: w.score, found: w.found, hunt: true }); }
    }
  };

  // Points for a find after wt seconds: full when quick, the least once slow.
  SZ.points = function (wt, slow) { return wt <= SZ.FAST ? 100 : Math.round(lerp(100, 30, clamp((wt - SZ.FAST) / Math.max(1, slow - SZ.FAST), 0, 1))); };

  // A click at scene point (x, y). Any thing still to find counts (the wanted one, or one
  // further down the list); a look-alike or an empty spot is a miss.
  SZ.click = function (w, x, y) {
    if (w.done) return { type: 'none' };
    w.clicks++;
    var best = -1, bd = 1e9, reach = w.superT > 0 ? 14 : 8;
    for (var i = 0; i < w.targets.length; i++) {
      var tg = w.targets[i];
      if (tg.got) continue;
      var p = SZ.pos(tg, w.t), d = Math.hypot(p.x - x, p.y - y);
      if (d > tg.r + reach) continue;
      if (i === w.cur) d -= 20; // the wanted thing wins a close call
      if (d < bd) { best = i; bd = d; }
    }
    if (best >= 0) return found(w, best);
    w.wrong++;
    w.combo = 0;
    w.wt += 1; // a miss costs a little time
    for (var j = 0; j < w.decoys.length; j++) {
      var dcy = w.decoys[j], want = SZ.wanted(w);
      if (want && dcy.kind === want.kind && Math.hypot(dcy.x - x, dcy.y - y) <= dcy.r + 4) {
        var tw = { type: 'twin', x: x, y: y, kind: dcy.kind, color: want.color };
        w.ev.push(tw);
        return tw;
      }
    }
    var wr = { type: 'wrong', x: x, y: y };
    w.ev.push(wr);
    return wr;
  };
  function found(w, i) {
    var T = w.targets[i], P = SZ.pos(T, w.t), wanted = i === w.cur;
    T.got = true; T.gx = P.x; T.gy = P.y;
    w.found++;
    var base = wanted && !w.hinted ? SZ.points(w.wt, w.S.slow) : wanted ? 30 : 60;
    w.combo = w.t - w.lastFind <= SZ.RUN || w.found === 1 && w.wt <= SZ.RUN ? w.combo + 1 : 1;
    w.lastFind = w.t;
    w.bestCombo = Math.max(w.bestCombo, w.combo);
    var mult = Math.min(3, 1 + (w.combo - 1) * 0.5), pts = Math.round(base * mult);
    w.base += base; w.score += pts;
    var ev = { type: 'found', index: i, x: P.x, y: P.y, found: w.found, wanted: wanted, base: base, pts: pts, combo: w.combo, quick: base === 100, page: w.page };
    w.ev.push(ev);
    if (w.combo >= SZ.SUPER && w.combo % SZ.SUPER === 0) { w.superT = SZ.SUPER_T; w.ev.push({ type: 'super' }); }
    if (w.hunt) w.left = Math.min(SZ.HUNT.max, w.left + SZ.HUNT.perFind);
    // the next thing on the list (the first one not found yet)
    var next = -1;
    for (var k = 0; k < w.targets.length; k++) if (!w.targets[k].got) { next = k; break; }
    if (next !== w.cur || wanted) { w.cur = next; w.wt = 0; w.help = 0; w.hinted = false; }
    if (next < 0) {
      if (w.hunt) { w.page++; newPage(w); w.ev.push({ type: 'page', page: w.page, place: w.place }); }
      else { w.done = true; w.ev.push({ type: 'done', stars: SZ.stars(w), time: w.t, score: w.score, found: w.found }); }
    }
    return ev;
  };

  // 0 (cold) .. 1 (right on top of the wanted thing), for the lens rim.
  SZ.heat = function (w, x, y) {
    var T = SZ.wanted(w);
    if (!T) return 0;
    var p = SZ.pos(T, w.t);
    return clamp(1 - (Math.hypot(p.x - x, p.y - y) - 20) / 380, 0, 1);
  };
  // Where the help ring is (it surely holds the wanted thing), or null before any help.
  SZ.ring = function (w) {
    var T = SZ.wanted(w);
    if (!T || !w.help) return null;
    var p = SZ.pos(T, w.t), r = (w.help === 2 ? 70 : 150) + (T.move ? T.move.ax * 0.5 : 0), off = T.ring.k * (r - T.r - 12) * 0.7;
    var x = clamp(p.x + Math.cos(T.ring.a) * off, SIDE + 10, W - SIDE - 10), y = clamp(p.y + Math.sin(T.ring.a) * off, TOP + 10, H - TRAY - 10);
    return { x: x, y: y, r: r, level: w.help };
  };
  // The hint button: the small ring at once (that find scores the least).
  SZ.hint = function (w) {
    if (!SZ.wanted(w) || w.help >= 2) return null;
    w.hints++; w.hinted = true; w.help = 2;
    w.ev.push({ type: 'help', level: 2, index: w.cur, asked: true });
    return SZ.ring(w);
  };

  // Stars from how quickly the things were found (combos do not count).
  SZ.stars = function (w) { var max = 100 * w.targets.length, k = w.base / max; return k >= 0.7 ? 3 : k >= 0.4 ? 2 : 1; };

  /* ------------------------------------------------------------ saves */
  // v2 (the first rebuild) had four rounds per place; they are the first four of five now.
  SZ.fromV2 = function (i) { return Math.floor(i / 4) * SZ.ROUNDS + (i % 4); };
  SZ.loadSave = function (raw) {
    var s = { v: 3, stars: [], best: [], score: [], hunt: 0, coach: false, stickers: [] }, n = SZ.COUNT;
    for (var i = 0; i < n; i++) { s.stars.push(0); s.best.push(0); s.score.push(0); }
    if (!raw || typeof raw !== 'object') return s;
    var old = raw.v !== 3, len = old ? 16 : n;
    for (var j = 0; j < len; j++) {
      var to = old ? SZ.fromV2(j) : j, st = raw.stars && raw.stars[j], b = raw.best && raw.best[j], sc = !old && raw.score && raw.score[j];
      if (typeof st === 'number' && st >= 0 && st <= 3) s.stars[to] = Math.floor(st);
      if (typeof b === 'number' && b > 0 && b < 3600) s.best[to] = Math.round(b * 10) / 10;
      if (typeof sc === 'number' && sc > 0 && sc < 1e6) s.score[to] = Math.floor(sc);
    }
    if (typeof raw.hunt === 'number' && raw.hunt > 0 && raw.hunt < 1e6) s.hunt = Math.floor(raw.hunt);
    if (raw.coach === true) s.coach = true;
    if (Array.isArray(raw.stickers)) raw.stickers.forEach(function (k) { if (SZ.KINDS.indexOf(k) >= 0 && s.stickers.indexOf(k) < 0) s.stickers.push(k); });
    return s;
  };
  SZ.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  // A place opens when the round before it is done; the rounds of a place open one by one.
  SZ.unlocked = function (s) { var k = 0; for (var i = 0; i < SZ.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(SZ.COUNT - 1, k); };
  SZ.placesOpen = function (s) { return Math.floor(SZ.unlocked(s) / SZ.ROUNDS) + 1; };
  SZ.huntOpen = function (s) { return s.stars[0] > 0; };
  function stick(s, kinds, out) { (kinds || []).forEach(function (k) { if (SZ.KINDS.indexOf(k) >= 0 && s.stickers.indexOf(k) < 0) { s.stickers.push(k); out.stickers.push(k); } }); }
  SZ.record = function (s, idx, res, kinds) {
    var openBefore = SZ.unlocked(s), out = { newStars: 0, newBest: false, newScore: false, opened: -1, stickers: [] };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    if (!s.best[idx] || res.time < s.best[idx]) { out.newBest = !!s.best[idx]; s.best[idx] = Math.round(res.time * 10) / 10; }
    if (res.score > s.score[idx]) { out.newScore = s.score[idx] > 0; s.score[idx] = res.score; }
    stick(s, kinds, out);
    if (SZ.unlocked(s) > openBefore) out.opened = SZ.unlocked(s);
    return out;
  };
  SZ.recordHunt = function (s, res, kinds) {
    var out = { newBest: res.score > s.hunt && res.score > 0, best: Math.max(s.hunt, res.score), stickers: [] };
    s.hunt = out.best;
    stick(s, kinds, out);
    return out;
  };

  if (typeof module === 'object' && module.exports) module.exports = SZ;
})(typeof window !== 'undefined' ? window : this);

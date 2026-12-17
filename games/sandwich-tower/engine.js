/* برج السندويش — pure stacking engine (no DOM, no Kit). A crane slides the next ingredient
 * over the tower; a drop falls straight down (wind can push it). Close to the middle snaps
 * PERFECT; off-centre pieces stay crooked, and a tower whose weight leans past its support
 * topples from that point. Mistakes cost hearts, never the whole tower at once. */
(function (root) {
  'use strict';

  var W = 1280, H = 720, PLATE_W = 300, PLATE_H = 26;
  var GRAV = 2900;

  // w: width, h: height, silly: a funny bonus piece.
  var FOOD = {
    bread: { w: 250, h: 40 }, lettuce: { w: 262, h: 22 }, tomato: { w: 222, h: 22 }, cheese: { w: 244, h: 18 },
    ham: { w: 240, h: 20 }, egg: { w: 206, h: 24 }, pickles: { w: 214, h: 18 }, pancake: { w: 232, h: 26 },
    onion: { w: 216, h: 20 }, bun: { w: 254, h: 56 },
    cat: { w: 236, h: 58, silly: 1 }, shoe: { w: 214, h: 48, silly: 1 }, duck: { w: 176, h: 56, silly: 1 },
    pizza: { w: 226, h: 24, silly: 1 }, book: { w: 214, h: 34, silly: 1 }, fish: { w: 228, h: 40, silly: 1 },
    donut: { w: 200, h: 40, silly: 1 }, teddy: { w: 190, h: 60, silly: 1 }
  };
  var FOODS = ['lettuce', 'tomato', 'cheese', 'ham', 'egg', 'pickles', 'pancake', 'onion'];
  var SILLY = ['cat', 'shoe', 'duck', 'pizza', 'book', 'fish', 'donut', 'teddy'];

  // speed: crane px/s; wind: px/s push while falling; silly: share of funny pieces.
  var LEVELS = [
    { world: 0, target: 6, speed: 210, range: 300, wind: 0, silly: 0.12, free: 1, pull: 0.5 },
    { world: 0, target: 7, speed: 230, range: 310, wind: 0, silly: 0.16, free: 1, pull: 0.35 },
    { world: 0, target: 8, speed: 250, range: 320, wind: 0, silly: 0.2, pull: 0.22 },
    { world: 0, target: 9, speed: 265, range: 330, wind: 0, silly: 0.22, pull: 0.12 },
    { world: 1, target: 9, speed: 280, range: 330, wind: 0, silly: 0.24 },
    { world: 1, target: 10, speed: 295, range: 340, wind: 40, silly: 0.25 },
    { world: 1, target: 11, speed: 310, range: 340, wind: 55, silly: 0.26 },
    { world: 1, target: 12, speed: 325, range: 350, wind: 70, silly: 0.28 },
    { world: 2, target: 12, speed: 335, range: 350, wind: 0, silly: 0.3, moon: 1 },
    { world: 2, target: 13, speed: 350, range: 360, wind: 50, silly: 0.3, moon: 1 },
    { world: 2, target: 14, speed: 365, range: 360, wind: 70, silly: 0.32, moon: 1 },
    { world: 2, target: 15, speed: 380, range: 370, wind: 85, silly: 0.34, moon: 1 }
  ];
  var WORLDS = ['مطبخ المدرسة', 'نزهة الحديقة', 'مطعم القمر'];
  var EATERS = [
    { id: 'monster', name: 'الوحش الجائع', need: 0 },
    { id: 'dog', name: 'الكلب بوبي', need: 6 },
    { id: 'dino', name: 'الديناصور', need: 14 },
    { id: 'shark', name: 'القرش', need: 22 },
    { id: 'robot', name: 'الروبوت', need: 30 }
  ];
  var DUO_TARGET = 10;

  function rng(seed) {
    var t = (seed >>> 0) || 7;
    return function () {
      t += 0x6D2B79F5;
      var r = Math.imul(t ^ (t >>> 15), 1 | t);
      r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  function levelInfo(mode, level, ease) {
    if (mode === 'endless') return { world: 0, target: 0, speed: 230, range: 320, wind: 0, silly: 0.3 };
    if (mode === 'duo') return { world: 1, target: DUO_TARGET, speed: 250, range: 300, wind: 0, silly: 0.25 };
    return LEVELS[clamp(level | 0, 1, LEVELS.length) - 1];
  }

  function makeTower(x0, info, opts, rand) {
    var t = {
      x0: x0, pieces: [{ id: 'plate', x: x0, y: 0, w: PLATE_W, h: PLATE_H, off: 0, perfect: true }],
      hearts: 3, maxHearts: 3, drops: 0, landed: 0, perfects: 0, combo: 0, bestCombo: 0, misses: 0,
      score: 0, sway: 0, swayV: 0, debris: [], queue: [], hanging: null, falling: null,
      crane: { x: x0 - info.range * 0.5, dir: 1 }, rest: 0, done: false, lastFood: '',
      bun: false, rebuildT: 0, rand: rand
    };
    fillQueue(t, info, opts);
    t.hanging = t.queue.shift();
    fillQueue(t, info, opts);
    return t;
  }
  function fillQueue(t, info, opts) {
    while (t.queue.length < 2) {
      var count = t.drops + t.queue.length + (t.hanging ? 1 : 0);
      var id;
      if (count === 0) id = 'bread';
      else if (count > 1 && t.rand() < info.silly) id = SILLY[Math.floor(t.rand() * SILLY.length) % SILLY.length];
      else {
        do { id = FOODS[Math.floor(t.rand() * FOODS.length) % FOODS.length]; } while (id === t.lastFood);
      }
      t.lastFood = id;
      t.queue.push(id);
    }
  }

  function create(opts) {
    opts = opts || {};
    var mode = opts.mode === 'endless' || opts.mode === 'duo' ? opts.mode : 'level';
    var level = clamp(opts.level | 0 || 1, 1, LEVELS.length);
    var d = clamp(opts.dda == null ? 0.35 : opts.dda, 0, 1);
    var info = levelInfo(mode, level);
    var rand = rng(opts.seed || 1);
    var w = {
      mode: mode, level: level, info: info, dda: d, t: 0, ev: [], phase: 'play', phaseT: 0,
      speedMul: lerp(0.82, 1.18, d), perfectR: lerp(30, 13, d), windT: 0, wind: 0,
      towers: [], result: null, winner: -1
    };
    if (mode === 'duo') {
      var seed = opts.seed || 1;
      w.towers.push(makeTower(W * 0.27, info, opts, rng(seed)));
      w.towers.push(makeTower(W * 0.73, info, opts, rng(seed)));
      w.perfectR = 22;
      w.speedMul = 1;
    } else {
      w.towers.push(makeTower(W * 0.5, info, opts, rand));
    }
    return w;
  }

  function top(t) { return t.pieces[t.pieces.length - 1]; }
  function height(t) { var p = top(t); return p.y + p.h; }
  function stacked(t) { return t.pieces.length - 1 - (t.bun ? 1 : 0); }
  function craneY(t) { return height(t) + 220; }
  function craneRange(w, t) { return w.mode === 'duo' ? 150 : w.info.range; }

  // Drop the hanging piece of tower i. Returns false if nothing can drop now.
  function drop(w, i) {
    var t = w.towers[i || 0];
    if (!t || w.phase !== 'play' || t.done || t.falling || !t.hanging || t.rest > 0 || t.rebuildT > 0) return false;
    var f = FOOD[t.hanging];
    t.falling = { id: t.hanging, x: t.crane.x, y: craneY(t) - 40 - f.h, vy: -60, w: f.w, h: f.h };
    t.hanging = null;
    t.drops++;
    w.ev.push({ type: 'drop', tower: i || 0 });
    return true;
  }

  // Where the hanging piece would land if dropped now (wind included), for the shadow.
  function landingX(w, i) {
    var t = w.towers[i || 0];
    if (!t || !t.hanging) return t ? t.crane.x : 0;
    var f = FOOD[t.hanging], y = craneY(t) - 40 - f.h, vy = -60, x = t.crane.x, land = height(t), g = GRAV * (w.info.moon ? 0.62 : 1), dt = 1 / 60;
    for (var n = 0; n < 240 && y > land; n++) { vy += g * dt; y -= vy * dt; x += w.wind * dt; }
    return x;
  }

  function landPiece(w, ti, t, f) {
    var sup = top(t);
    var dx = f.x - sup.x;
    var half = (sup.w + f.w) / 2;
    if (Math.abs(dx) > half * 0.66) {
      // Mostly off the edge: it tumbles away.
      t.debris.push({ id: f.id, x: f.x, y: sup.y + sup.h, w: f.w, h: f.h, vx: (dx > 0 ? 1 : -1) * 180, vy: 260, rot: 0, vr: (dx > 0 ? 1 : -1) * 5, life: 2 });
      loseHeart(w, ti, t, 'tumble');
      t.combo = 0;
      return;
    }
    var perfect = Math.abs(dx) <= w.perfectR;
    // The first levels pull a crooked piece part of the way back to the middle.
    var x = perfect ? sup.x : f.x - dx * (w.info.pull || 0);
    var p = { id: f.id, x: x, y: sup.y + sup.h, w: f.w, h: f.h, off: x - sup.x, perfect: perfect };
    t.pieces.push(p);
    t.landed++;
    var silly = !!FOOD[f.id].silly;
    if (perfect) {
      t.perfects++;
      t.combo++;
      t.bestCombo = Math.max(t.bestCombo, t.combo);
      t.score += 20 * Math.min(5, t.combo) + (silly ? 30 : 10);
      w.ev.push({ type: 'perfect', tower: ti, combo: t.combo, x: x, y: p.y + p.h, silly: silly, id: f.id });
      if (t.combo % 3 === 0) straighten(w, ti, t);
      if (t.combo % 5 === 0 && t.hearts < t.maxHearts) { t.hearts++; w.ev.push({ type: 'heart', tower: ti }); }
    } else {
      t.combo = 0;
      t.score += silly ? 40 : 10;
      w.ev.push({ type: 'land', tower: ti, off: p.off / (half || 1), x: x, y: p.y + p.h, silly: silly, id: f.id });
    }
    t.swayV += clamp(p.off, -60, 60) * 0.9 + (perfect ? 0 : (p.off > 0 ? 8 : -8));
    topple(w, ti, t);
    if (w.mode !== 'endless' && !t.done && stacked(t) >= w.info.target && w.towers[ti] === t) finishTower(w, ti, t);
  }

  // Three perfects in a row: the crooked pieces slide halfway back towards the middle.
  function straighten(w, ti, t) {
    var moved = 0;
    for (var i = 1; i < t.pieces.length; i++) {
      var below = t.pieces[i - 1], p = t.pieces[i];
      var off = (p.x - below.x) * 0.5;
      var nx = below.x + off;
      moved += Math.abs(nx - p.x);
      p.x = nx;
      p.off = off;
    }
    w.ev.push({ type: 'straighten', tower: ti, moved: moved });
  }

  // Each piece must hold the weight above it: if the centre of everything from piece k up
  // is past the edge of piece k-1, pieces k.. fall off.
  function topple(w, ti, t) {
    var n = t.pieces.length;
    for (var k = 1; k < n; k++) {
      var sum = 0, mass = 0;
      for (var j = k; j < n; j++) { var m = t.pieces[j].w * t.pieces[j].h; sum += t.pieces[j].x * m; mass += m; }
      var com = sum / mass, sup = t.pieces[k - 1];
      if (Math.abs(com - sup.x) > sup.w * 0.47) {
        var fallen = t.pieces.splice(k);
        var dir = com > sup.x ? 1 : -1;
        for (var q = 0; q < fallen.length; q++) {
          var fp = fallen[q];
          t.debris.push({ id: fp.id, x: fp.x, y: fp.y, w: fp.w, h: fp.h, vx: dir * (140 + q * 40), vy: 200 + q * 30, rot: 0, vr: dir * (2 + q), life: 2.4 });
        }
        t.landed = stacked(t);
        w.ev.push({ type: 'topple', tower: ti, count: fallen.length });
        loseHeart(w, ti, t, 'topple');
        return true;
      }
    }
    return false;
  }

  // Levels 1 and 2 never cost a heart: a beginner always gets to the chomp.
  function loseHeart(w, ti, t, why) {
    t.misses++;
    if (w.info.free) { w.ev.push({ type: 'miss', tower: ti, why: why, hearts: t.hearts, free: true }); return; }
    t.hearts--;
    w.ev.push({ type: 'miss', tower: ti, why: why, hearts: t.hearts });
    if (t.hearts > 0) return;
    if (w.mode === 'endless' && stacked(t) > 0) { finishTower(w, ti, t); return; } // the eater still gets its meal
    if (w.mode === 'duo') {
      // In the duo race a tower that runs out of hearts crumbles and starts again.
      t.rebuildT = 1.2;
      w.ev.push({ type: 'crumble', tower: ti });
      return;
    }
    t.done = true;
    w.phase = 'lost';
    w.phaseT = 0;
    decide(w, false);
    w.ev.push({ type: 'lost', tower: ti });
  }

  function finishTower(w, ti, t) {
    t.done = true;
    // The top bun lands by itself, always neatly.
    var sup = top(t), f = FOOD.bun;
    t.pieces.push({ id: 'bun', x: sup.x, y: sup.y + sup.h, w: f.w, h: f.h, off: 0, perfect: true });
    t.bun = true;
    t.score += 50;
    if (w.mode === 'duo') { w.winner = ti; }
    w.phase = 'bun';
    w.phaseT = 0;
    decide(w, true);
    w.ev.push({ type: 'bun', tower: ti });
  }

  function stars(w) {
    var t = w.towers[0];
    if (w.mode !== 'level' || w.phase === 'lost' || !t.bun) return 0;
    return t.misses === 0 ? 3 : t.misses === 1 ? 2 : 1;
  }

  function step(w, dt) {
    w.t += dt;
    w.phaseT += dt;
    // Wind turns around every few seconds on windy levels.
    if (w.info.wind) {
      w.windT -= dt;
      if (w.windT <= 0) { w.windT = 3.5; w.wind = (w.wind > 0 ? -1 : 1) * w.info.wind; w.ev.push({ type: 'wind', dir: w.wind > 0 ? 1 : -1 }); }
    }
    for (var i = 0; i < w.towers.length; i++) stepTower(w, i, w.towers[i], dt);
    if (w.phase === 'bun' && w.phaseT > 0.6) { w.phase = 'chomp'; w.phaseT = 0; w.ev.push({ type: 'chomp' }); }
    else if ((w.phase === 'chomp' && w.phaseT > 2.1) || (w.phase === 'lost' && w.phaseT > 1.4)) {
      w.phase = 'done';
      w.ev.push({ type: 'done', won: w.result.won });
    }
  }

  // The outcome is fixed the moment the bun lands or the last heart goes, so leaving during
  // the chomp or the lost pause keeps it.
  function decide(w, won) {
    if (w.result) return;
    var t = w.towers[w.winner > 0 ? w.winner : 0];
    w.result = {
      mode: w.mode, level: w.level, won: won, stars: won ? stars(w) : 0,
      score: w.mode === 'duo' ? 0 : t.score, height: stacked(t), perfects: t.perfects, bestCombo: t.bestCombo,
      winner: w.winner, misses: t.misses
    };
    w.ev.push({ type: 'decided', won: won });
  }

  function stepTower(w, ti, t, dt) {
    // The crane slides between its stops at a steady speed (slower near the stops).
    if (!t.done && w.phase === 'play' && t.rebuildT <= 0) {
      var range = craneRange(w, t), lo = t.x0 - range, hi = t.x0 + range;
      var speed = w.info.speed * w.speedMul * (1 + Math.min(0.25, stacked(t) * 0.012));
      var edge = Math.min(t.crane.x - lo, hi - t.crane.x);
      var slow = edge < 50 ? 0.55 + 0.45 * (edge / 50) : 1;
      t.crane.x += t.crane.dir * speed * slow * dt;
      if (t.crane.x > hi) { t.crane.x = hi; t.crane.dir = -1; }
      if (t.crane.x < lo) { t.crane.x = lo; t.crane.dir = 1; }
    }
    if (t.rest > 0) {
      t.rest -= dt;
      if (t.rest <= 0 && !t.hanging && !t.done) { t.hanging = t.queue.shift(); fillQueue(t, w.info); }
    }
    if (t.rebuildT > 0) {
      t.rebuildT -= dt;
      if (t.rebuildT <= 0) {
        for (var r = t.pieces.length - 1; r >= 1; r--) {
          var p = t.pieces[r];
          t.debris.push({ id: p.id, x: p.x, y: p.y, w: p.w, h: p.h, vx: (t.rand() - 0.5) * 300, vy: 300, rot: 0, vr: (t.rand() - 0.5) * 8, life: 2 });
        }
        t.pieces.length = 1;
        t.hearts = t.maxHearts;
        t.landed = 0;
        t.combo = 0;
        t.falling = null;
        if (!t.hanging) { t.hanging = t.queue.shift(); fillQueue(t, w.info); }
      }
    }
    var f = t.falling;
    if (f) {
      f.vy += GRAV * (w.info.moon ? 0.62 : 1) * dt;
      f.y -= f.vy * dt;
      f.x += w.wind * dt;
      var land = height(t);
      if (f.y <= land) {
        f.y = land;
        t.falling = null;
        landPiece(w, ti, t, f);
        t.rest = 0.22;
      }
    }
    // The tower sways like jelly after each landing.
    t.swayV += (-t.sway * 38 - t.swayV * 6) * dt;
    t.sway += t.swayV * dt;
    for (var d = t.debris.length - 1; d >= 0; d--) {
      var b = t.debris[d];
      b.life -= dt;
      b.vy += GRAV * 0.5 * dt;
      b.y -= b.vy * dt * 0.6;
      b.x += b.vx * dt;
      b.rot += b.vr * dt;
      if (b.life <= 0) t.debris.splice(d, 1);
    }
    if (t.debris.length > 24) t.debris.splice(0, t.debris.length - 24);
  }

  /* ------------------------------------------------------------ saves */
  function loadSave(raw) {
    var s = { v: 2, stars: [], best: 0, eater: 'monster', coach: false, seen: 1 };
    for (var i = 0; i < LEVELS.length; i++) s.stars.push(0);
    if (!raw || typeof raw !== 'object') return s;
    if (Array.isArray(raw.stars)) for (var j = 0; j < LEVELS.length; j++) {
      var v = raw.stars[j];
      s.stars[j] = typeof v === 'number' && v >= 0 && v <= 3 ? Math.floor(v) : 0;
    }
    if (typeof raw.best === 'number' && raw.best >= 0 && raw.best < 100000) s.best = Math.floor(raw.best);
    else if (typeof raw.endless === 'number' && raw.endless >= 0 && raw.endless < 100000) s.best = Math.floor(raw.endless);
    if (raw.coach === true) s.coach = true;
    if (typeof raw.seen === 'number' && raw.seen >= 1 && raw.seen <= EATERS.length) s.seen = Math.floor(raw.seen);
    if (typeof raw.eater === 'string' && eaterOpen(s, raw.eater)) s.eater = raw.eater;
    return s;
  }
  function totalStars(s) { var n = 0; for (var i = 0; i < s.stars.length; i++) n += s.stars[i]; return n; }
  function unlocked(s) {
    var n = 1;
    for (var i = 0; i < LEVELS.length - 1; i++) if (s.stars[i] > 0) n = i + 2;
    return Math.min(LEVELS.length, n);
  }
  function eatersOpen(s) {
    var n = 0, t = totalStars(s);
    for (var i = 0; i < EATERS.length; i++) if (t >= EATERS[i].need) n++;
    return n;
  }
  function eaterOpen(s, id) {
    for (var i = 0; i < EATERS.length; i++) if (EATERS[i].id === id) return totalStars(s) >= EATERS[i].need;
    return false;
  }
  function record(s, res) {
    var out = { newStars: 0, newBest: false, opened: 0, eater: null };
    var beforeStars = totalStars(s), beforeOpen = unlocked(s);
    if (res.mode === 'level' && res.won) {
      var old = s.stars[res.level - 1] || 0;
      if (res.stars > old) { s.stars[res.level - 1] = res.stars; out.newStars = res.stars - old; }
    }
    if (res.mode === 'endless' && res.height > s.best) { s.best = res.height; out.newBest = true; }
    out.opened = unlocked(s) > beforeOpen ? unlocked(s) : 0;
    var after = totalStars(s);
    for (var i = 0; i < EATERS.length; i++) if (EATERS[i].need > beforeStars && EATERS[i].need <= after) out.eater = EATERS[i];
    return out;
  }

  var api = {
    W: W, H: H, FOOD: FOOD, FOODS: FOODS, SILLY: SILLY, LEVELS: LEVELS, WORLDS: WORLDS, EATERS: EATERS, DUO_TARGET: DUO_TARGET,
    PLATE_W: PLATE_W, create: create, step: step, drop: drop, top: top, height: height, stacked: stacked, craneY: craneY, landingX: landingX,
    stars: stars, loadSave: loadSave, totalStars: totalStars, unlocked: unlocked, eaterOpen: eaterOpen, eatersOpen: eatersOpen, record: record, rng: rng
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ST = api;
})(this);

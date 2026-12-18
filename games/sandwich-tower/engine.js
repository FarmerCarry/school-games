/* برج السندويش — pure engine (no DOM, no Kit, no clock, no random of its own).
 * A level is a lunch rush: a hungry eater orders three sandwiches in a row. A claw slides the
 * next ingredient over the plate and one key drops it. Close to the middle snaps PERFECT;
 * off-centre pieces stay crooked, and a stack whose weight leans past its support tips the
 * pieces above. Each finished order gets its bun and is eaten at once, then the next plate
 * slides in. Worlds add wind, a moving plate (the food truck) and moon gravity. */
(function (root) {
  'use strict';

  var W = 1280, H = 720, PLATE_W = 300, PLATE_H = 26;
  var GRAV = 3000, MOON = 0.42, CRANE_UP = 210;
  var REST = 0.18, SERVE_CHOMP = 0.4, SERVE_END = 1.45, WON_END = 0.9, LOST_END = 1.0;
  var TUMBLE = 0.65, CLOSE = 0.42, TIP = 0.47;

  // w: width, h: height. silly: a funny surprise piece; sticky/bouncy/slippy: specials.
  var FOOD = {
    bread: { w: 250, h: 40 }, bun: { w: 254, h: 56 },
    lettuce: { w: 262, h: 22 }, tomato: { w: 222, h: 22 }, cheese: { w: 244, h: 18 }, ham: { w: 240, h: 20 },
    egg: { w: 206, h: 24 }, pickles: { w: 214, h: 18 }, pancake: { w: 232, h: 26 }, onion: { w: 216, h: 20 },
    honey: { w: 236, h: 20, sticky: 1 }, jelly: { w: 214, h: 34, bouncy: 1 }, butter: { w: 196, h: 18, slippy: 1 },
    cat: { w: 236, h: 58, silly: 1 }, shoe: { w: 214, h: 48, silly: 1 }, duck: { w: 176, h: 56, silly: 1 },
    pizza: { w: 226, h: 24, silly: 1 }, book: { w: 214, h: 34, silly: 1 }, fish: { w: 228, h: 40, silly: 1 },
    donut: { w: 200, h: 40, silly: 1 }, teddy: { w: 190, h: 60, silly: 1 }
  };
  var FILL = ['lettuce', 'tomato', 'cheese', 'ham', 'egg', 'pickles', 'pancake', 'onion'];
  var SILLY = ['cat', 'shoe', 'duck', 'pizza', 'book', 'fish', 'donut', 'teddy'];

  var WORLDS = [
    { name: 'مطبخ المدرسة', icon: '🍳' },
    { name: 'نزهة الحديقة', icon: '🧺' },
    { name: 'شاحنة الطعام', icon: '🚚' },
    { name: 'مطعم القمر', icon: '🌙' }
  ];
  // orders: pieces to drop in each sandwich (the bun lands by itself). speed: claw px/s.
  // wind: px/s push while falling. move: how far the food-truck plate slides each way.
  // special: the special piece this level mixes in. free: misses cost no heart.
  // pull: crooked pieces slide part of the way back to the middle.
  function L(world, orders, speed, o) {
    o = o || {};
    return { world: world, orders: orders, speed: speed, range: o.range || 260, wind: o.wind || 0, move: o.move || 0,
      moon: world === 3 ? 1 : 0, silly: o.silly == null ? 0.2 : o.silly, special: o.special || '', free: o.free || 0,
      pull: o.pull || 0, honey: o.free ? 0 : 1, big: orders[orders.length - 1] >= 7 ? 1 : 0 };
  }
  var LEVELS = [
    L(0, [3, 3, 4], 250, { free: 1, pull: 0.5, silly: 0.1, range: 230 }),
    L(0, [3, 4, 4], 265, { free: 1, pull: 0.35, silly: 0.15, range: 240 }),
    L(0, [4, 4, 5], 280, { free: 1, pull: 0.2, silly: 0.18, range: 250 }),
    L(0, [4, 4, 5], 285, { pull: 0.15, special: 'jelly' }),
    L(0, [4, 5, 7], 295, { pull: 0.05, special: 'jelly' }),
    L(1, [4, 5, 5], 300, { wind: 35 }),
    L(1, [5, 5, 6], 312, { wind: 45, special: 'jelly' }),
    L(1, [5, 5, 6], 320, { wind: 50 }),
    L(1, [5, 6, 6], 328, { wind: 55, special: 'jelly' }),
    L(1, [5, 6, 8], 335, { wind: 60 }),
    L(2, [4, 5, 5], 295, { move: 60 }),
    L(2, [5, 5, 6], 305, { move: 75, special: 'butter' }),
    L(2, [5, 6, 6], 312, { move: 85 }),
    L(2, [5, 6, 6], 320, { move: 90, wind: 30, special: 'butter' }),
    L(2, [5, 6, 8], 328, { move: 100 }),
    L(3, [5, 5, 6], 330, { special: 'jelly' }),
    L(3, [5, 6, 6], 340, { wind: 40 }),
    L(3, [5, 6, 6], 348, { move: 60, special: 'butter' }),
    L(3, [6, 6, 7], 356, { wind: 45, special: 'jelly' }),
    L(3, [6, 7, 9], 365, { wind: 50, move: 70 })
  ];
  var EATERS = [
    { id: 'monster', name: 'الوحش الجائع', need: 0 },
    { id: 'dog', name: 'الكلب بوبي', need: 8 },
    { id: 'dino', name: 'الديناصور', need: 20 },
    { id: 'shark', name: 'القرش', need: 34 },
    { id: 'robot', name: 'الروبوت', need: 48 }
  ];
  var DUO_TARGET = 10;
  // To the Moon: the twists arrive as the tower grows.
  var ENDLESS = { windAt: 15, moveAt: 30, moonAt: 45 };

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
  function pick(list, r) { return list[Math.floor(r() * list.length) % list.length]; }

  function levelInfo(mode, level) {
    if (mode === 'endless') return L(0, [0], 260, { silly: 0.25 });
    if (mode === 'duo') { var d = L(0, [DUO_TARGET], 260, { silly: 0.2 }); d.range = 150; return d; }
    return LEVELS[clamp(level | 0, 1, LEVELS.length) - 1];
  }

  /* ------------------------------------------------------------ towers */
  function makeTower(x0, w, rand) {
    var t = {
      x0: x0, base: x0, baseA: 0, pieces: [], hearts: 3, maxHearts: 3, drops: 0, perfects: 0, combo: 0, bestCombo: 0,
      misses: 0, score: 0, total: 0, sway: 0, swayV: 0, debris: [], queue: [], hanging: null, gold: false, nextGold: false,
      falling: null, crane: { x: x0 - w.info.range * 0.6, dir: 1 }, rest: 0, done: false, bun: false, served: 0,
      size: 0, peak: 0, rebuildT: 0, rand: rand, lastFill: '', lastSilly: '', specialUsed: false, honeyDue: false
    };
    newOrder(w, t);
    return t;
  }
  function orderSize(w, t) {
    if (w.mode === 'endless') return 0;
    if (w.mode === 'duo') return DUO_TARGET;
    return w.info.orders[Math.min(t.served, w.info.orders.length - 1)];
  }
  function newOrder(w, t) {
    t.pieces = [{ id: 'plate', rel: 0, y: 0, w: PLATE_W, h: PLATE_H, perfect: true, gold: false }];
    t.queue.length = 0;
    t.bun = false;
    t.size = orderSize(w, t);
    t.specialUsed = false;
    t.falling = null;
    t.hanging = null;
    fillQueue(w, t);
    t.hanging = t.queue.shift();
    t.gold = t.nextGold; t.nextGold = false;
    fillQueue(w, t);
    t.rest = 0;
  }
  function stacked(t) { return t.pieces.length - 1 - (t.bun ? 1 : 0); }
  // How many more pieces this order still needs (endless never runs out).
  function needed(w, t) { return w.mode === 'endless' ? 99 : Math.max(0, t.size - stacked(t) - (t.falling ? 1 : 0) - (t.hanging ? 1 : 0)); }
  function fillQueue(w, t) {
    var want = w.mode === 'endless' ? 3 : Math.max(1, needed(w, t)) + 1;
    while (t.queue.length < want) {
      var count = stacked(t) + (t.falling ? 1 : 0) + (t.hanging ? 1 : 0) + t.queue.length, id;
      if (count === 0) id = 'bread';
      else if (w.mode === 'endless' && count % 9 === 0) id = 'bread'; // a club sandwich layer
      else if (t.honeyDue) { id = 'honey'; t.honeyDue = false; }
      else if (w.info.special && !t.specialUsed && count >= 2 && t.rand() < 0.35) { id = w.info.special; t.specialUsed = true; }
      else if (count >= 2 && t.rand() < w.info.silly) { do { id = pick(SILLY, t.rand); } while (id === t.lastSilly); t.lastSilly = id; }
      else { do { id = pick(FILL, t.rand); } while (id === t.lastFill); }
      if (FILL.indexOf(id) >= 0) t.lastFill = id;
      t.queue.push(id);
    }
  }

  function create(opts) {
    opts = opts || {};
    var mode = opts.mode === 'endless' || opts.mode === 'duo' ? opts.mode : 'level';
    var level = clamp(opts.level | 0 || 1, 1, LEVELS.length);
    var d = clamp(opts.dda == null ? 0.35 : opts.dda, 0, 1);
    var seed = opts.seed || 1;
    var w = {
      mode: mode, level: level, info: levelInfo(mode, level), dda: d, t: 0, ev: [], phase: 'play', phaseT: 0,
      speedMul: lerp(0.85, 1.15, d), perfectR: lerp(30, 16, d), windT: 2.2, wind: 0, towers: [], result: null,
      winner: -1, chomped: false, twist: { wind: 0, move: 0, moon: 0 }
    };
    if (mode === 'duo') {
      w.perfectR = 22; w.speedMul = 1;
      w.towers.push(makeTower(W * 0.27, w, rng(seed)));
      w.towers.push(makeTower(W * 0.73, w, rng(seed)));
    } else {
      w.towers.push(makeTower(W * 0.5, w, rng(seed)));
    }
    applyTwists(w);
    return w;
  }

  // The live twists: a level's own, or the ones To the Moon has reached (they stay once reached).
  function applyTwists(w) {
    var tw = w.twist, info = w.info;
    if (w.mode !== 'endless') { tw.wind = info.wind; tw.move = info.move; tw.moon = info.moon; return; }
    var t = w.towers[0], h = t.peak = Math.max(t.peak || 0, stacked(t));
    var wind = h >= ENDLESS.windAt ? Math.min(70, 30 + (h - ENDLESS.windAt) * 2) : 0;
    var move = h >= ENDLESS.moveAt ? Math.min(110, 50 + (h - ENDLESS.moveAt) * 3) : 0;
    var moon = h >= ENDLESS.moonAt ? 1 : 0;
    var news = (wind && !tw.wind) ? 'wind' : (move && !tw.move) ? 'move' : (moon && !tw.moon) ? 'moon' : '';
    tw.wind = wind; tw.move = move; tw.moon = moon;
    if (news) w.ev.push({ type: 'twist', what: news, height: h });
  }

  function top(t) { return t.pieces[t.pieces.length - 1]; }
  function height(t) { var p = top(t); return p.y + p.h; }
  function craneY(t) { return height(t) + CRANE_UP; }
  function px(t, p) { return t.base + p.rel; }
  function gravity(w) { return GRAV * (w.twist.moon ? MOON : 1); }
  function baseAt(w, t, a) { return t.x0 + w.twist.move * Math.sin(a); }
  var MOVE_RATE = 0.9;

  function crankSpeed(w, t) {
    var grow = w.mode === 'endless' ? Math.min(0.7, stacked(t) * 0.018) : Math.min(0.15, stacked(t) * 0.012);
    return w.info.speed * w.speedMul * (1 + grow);
  }

  // Drop the hanging piece of tower i. Returns false if nothing can drop now.
  function drop(w, i) {
    var t = w.towers[i || 0];
    if (!t || w.phase !== 'play' || t.done || t.falling || !t.hanging || t.rest > 0 || t.rebuildT > 0) return false;
    var f = FOOD[t.hanging];
    t.falling = { id: t.hanging, gold: t.gold, x: t.crane.x, y: craneY(t) - 40 - f.h, vy: 80, w: f.w, h: f.h };
    t.hanging = null;
    t.gold = false;
    t.drops++;
    w.ev.push({ type: 'drop', tower: i || 0 });
    return true;
  }

  // Where the hanging piece would land if dropped now, wind and the moving plate included.
  // kind: 'perfect' (snaps), 'ok' (stays crooked), 'off' (tumbles).
  function aim(w, i) {
    var t = w.towers[i || 0];
    if (!t) return null;
    var id = t.hanging || 'bread', f = FOOD[id];
    var y = craneY(t) - 40 - f.h, vy = 80, x = t.crane.x, land = height(t), g = gravity(w), dt = 1 / 60, n = 0;
    for (; n < 400 && y > land; n++) { vy += g * dt; y -= vy * dt; x += w.wind * dt; }
    var a = t.baseA + n * dt * MOVE_RATE;
    var sup = top(t), supX = baseAt(w, t, a) + sup.rel, dx = x - supX, half = (sup.w + f.w) / 2;
    var kind = Math.abs(dx) <= perfectR(w, id) ? 'perfect' : Math.abs(dx) > half * TUMBLE ? 'off' : 'ok';
    return { x: x, supX: supX, dx: dx, kind: kind, time: n * dt };
  }
  function perfectR(w, id) {
    var r = w.perfectR + (w.twist.move ? 4 : 0) + (w.twist.moon ? 3 : 0);
    return FOOD[id] && FOOD[id].sticky ? Math.max(r, 70) : r;
  }

  function landPiece(w, ti, t, f) {
    var sup = top(t), supX = px(t, sup);
    var dx = f.x - supX;
    var half = (sup.w + f.w) / 2;
    var food = FOOD[f.id];
    if (Math.abs(dx) > half * TUMBLE) {
      // Mostly off the edge: it tumbles away.
      t.debris.push({ id: f.id, x: f.x, y: sup.y + sup.h, w: f.w, h: f.h, vx: (dx > 0 ? 1 : -1) * 200, vy: -200, rot: 0, vr: (dx > 0 ? 1 : -1) * 5, life: 1.8 });
      t.combo = 0;
      w.ev.push({ type: 'tumble', tower: ti, id: f.id, x: f.x, dir: dx > 0 ? 1 : -1 });
      miss(w, ti, t, 'tumble', f.id);
      return;
    }
    var perfect = Math.abs(dx) <= perfectR(w, f.id);
    var rel;
    if (perfect) rel = sup.rel;
    else {
      rel = sup.rel + dx * (1 - (w.info.pull || 0));
      if (food.slippy) {
        // Butter keeps sliding the way it leaned, but never off the edge.
        var lim = half * 0.56, off = rel - sup.rel, slid = off + (off > 0 ? 1 : -1) * Math.min(36, Math.abs(off) * 0.6);
        rel = sup.rel + clamp(slid, -lim, lim);
        w.ev.push({ type: 'slip', tower: ti, dir: off > 0 ? 1 : -1 });
      }
    }
    var p = { id: f.id, rel: rel, y: sup.y + sup.h, w: f.w, h: f.h, perfect: perfect, gold: !!f.gold };
    t.pieces.push(p);
    var pts = 10;
    if (perfect) {
      t.perfects++;
      t.combo++;
      t.bestCombo = Math.max(t.bestCombo, t.combo);
      pts += 10 * Math.min(5, t.combo);
    } else t.combo = 0;
    if (food.silly) pts += 20;
    if (food.sticky || food.bouncy || food.slippy) pts += 10;
    if (p.gold) pts *= 3;
    var close = !perfect && Math.abs(dx) > half * CLOSE;
    if (close) pts += 5;
    t.score += pts;
    var sx = px(t, p), topY = p.y + p.h;
    if (perfect) w.ev.push({ type: 'perfect', tower: ti, combo: t.combo, x: sx, y: topY, id: f.id, gold: p.gold, pts: pts, silly: !!food.silly });
    else w.ev.push({ type: 'land', tower: ti, off: (rel - sup.rel) / (half || 1), x: sx, y: topY, id: f.id, gold: p.gold, pts: pts, silly: !!food.silly, close: close });
    if (food.bouncy) w.ev.push({ type: 'boing', tower: ti, x: sx, y: topY });
    t.swayV += clamp(rel - sup.rel, -60, 60) * (food.bouncy ? 1.8 : 0.9) + (perfect ? 0 : (rel > sup.rel ? 8 : -8));
    if (food.sticky) straighten(w, ti, t, 'honey');
    else if (perfect && t.combo % 3 === 0) straighten(w, ti, t, 'combo');
    if (perfect && t.combo % 5 === 0) {
      t.nextGold = true;
      if (t.hearts < t.maxHearts) { t.hearts++; w.ev.push({ type: 'heart', tower: ti, hearts: t.hearts }); }
      w.ev.push({ type: 'golden', tower: ti });
    }
    if (tip(w, ti, t)) return;
    if (w.mode === 'endless') applyTwists(w);
    if (w.mode !== 'endless' && stacked(t) >= t.size) finishOrder(w, ti, t);
  }

  // Honey (or three perfects in a row) slides the crooked pieces back towards the middle.
  function straighten(w, ti, t, why) {
    var moved = 0, keep = why === 'honey' ? 0.25 : 0.5;
    for (var i = 1; i < t.pieces.length; i++) {
      var below = t.pieces[i - 1], p = t.pieces[i];
      var nr = below.rel + (p.rel - below.rel) * keep;
      moved += Math.abs(nr - p.rel);
      p.rel = nr;
    }
    w.ev.push({ type: 'straighten', tower: ti, moved: moved, why: why });
  }

  // Each piece must hold the weight above it: if the centre of everything from piece k up
  // is past the edge of piece k-1, pieces k.. tip off.
  function tip(w, ti, t) {
    var n = t.pieces.length;
    for (var k = 1; k < n; k++) {
      var sum = 0, mass = 0;
      for (var j = k; j < n; j++) { var m = t.pieces[j].w * t.pieces[j].h; sum += t.pieces[j].rel * m; mass += m; }
      var com = sum / mass, sup = t.pieces[k - 1];
      if (Math.abs(com - sup.rel) > sup.w * TIP) {
        var fallen = t.pieces.splice(k);
        var dir = com > sup.rel ? 1 : -1;
        for (var q = 0; q < fallen.length; q++) {
          var fp = fallen[q];
          t.debris.push({ id: fp.id, x: px(t, fp), y: fp.y, w: fp.w, h: fp.h, vx: dir * (150 + q * 40), vy: -150 - q * 30, rot: 0, vr: dir * (2 + q), life: 2.2 });
        }
        t.combo = 0;
        w.ev.push({ type: 'topple', tower: ti, count: fallen.length, dir: dir });
        miss(w, ti, t, 'topple', fallen[0].id);
        return true;
      }
    }
    return false;
  }

  // A miss costs a heart (never on the first levels). A honey piece comes next on worlds
  // that have it, to help straighten things out.
  function miss(w, ti, t, why, id) {
    t.misses++;
    if (w.info.honey || (w.mode === 'endless' && stacked(t) >= 8)) {
      if (t.queue[0] !== 'honey' && t.hanging !== 'honey') t.queue.unshift('honey');
    }
    if (stacked(t) === 0 && t.queue[0] !== 'bread') t.queue.unshift('bread');
    fillQueue(w, t);
    if (w.info.free) { w.ev.push({ type: 'miss', tower: ti, why: why, hearts: t.hearts, free: true, id: id }); return; }
    t.hearts--;
    w.ev.push({ type: 'miss', tower: ti, why: why, hearts: t.hearts, id: id });
    if (t.hearts > 0) return;
    if (w.mode === 'endless') {
      if (stacked(t) > 0) { finishOrder(w, ti, t); return; } // the eater still gets its meal
      t.done = true; w.phase = 'lost'; w.phaseT = 0; decide(w, false); return;
    }
    if (w.mode === 'duo') {
      // In the duo race a tower that runs out of hearts crumbles and starts again.
      t.rebuildT = 1.1;
      w.ev.push({ type: 'crumble', tower: ti });
      return;
    }
    t.done = true;
    w.phase = 'lost';
    w.phaseT = 0;
    decide(w, false);
    w.ev.push({ type: 'lost', tower: ti });
  }

  // The order is complete: the top bun lands by itself, neatly, and the eater takes it.
  function finishOrder(w, ti, t) {
    var sup = top(t), f = FOOD.bun;
    t.pieces.push({ id: 'bun', rel: sup.rel, y: sup.y + sup.h, w: f.w, h: f.h, perfect: true, gold: false });
    t.bun = true;
    t.hanging = null;
    t.falling = null;
    var size = stacked(t);
    t.total += size;
    var bonus = w.mode === 'endless' ? 0 : 40 + 10 * size;
    t.score += bonus;
    w.ev.push({ type: 'bun', tower: ti, size: size, bonus: bonus, x: px(t, sup), y: height(t) });
    var last = w.mode !== 'level' || t.served + 1 >= w.info.orders.length;
    if (w.mode === 'duo') { w.winner = ti; t.done = true; }
    if (w.mode === 'endless') t.done = true;
    w.phase = 'serve';
    w.phaseT = 0;
    w.chomped = false;
    w.serving = ti;
    if (last) decide(w, true);
  }

  function stars(w) {
    var t = w.towers[0];
    if (w.mode !== 'level' || !w.result || !w.result.won) return 0;
    return t.misses <= 1 ? 3 : t.misses <= 3 ? 2 : 1;
  }

  // The outcome is fixed the moment the last bun lands or the last heart goes, so leaving
  // during the chomp or the lost pause keeps it.
  function decide(w, won) {
    if (w.result) return;
    var t = w.towers[w.winner > 0 ? w.winner : 0];
    w.result = {
      mode: w.mode, level: w.level, won: won, stars: 0, score: w.mode === 'duo' ? 0 : t.score,
      height: w.mode === 'endless' ? stacked(t) : t.total, served: t.served + (won && w.mode !== 'duo' ? 1 : 0),
      perfects: t.perfects, bestCombo: t.bestCombo, winner: w.winner, misses: t.misses
    };
    if (w.mode === 'endless') w.result.served = stacked(t) > 0 ? 1 : 0;
    w.result.stars = stars(w);
    w.ev.push({ type: 'decided', won: won });
  }

  function step(w, dt) {
    w.t += dt;
    w.phaseT += dt;
    // Wind turns around every few seconds once it blows.
    if (w.twist.wind) {
      w.windT -= dt;
      if (w.windT <= 0) { w.windT = 3.4; w.wind = (w.wind > 0 ? -1 : 1) * w.twist.wind; w.ev.push({ type: 'wind', dir: w.wind > 0 ? 1 : -1 }); }
      else if (w.wind && Math.abs(w.wind) !== w.twist.wind) w.wind = (w.wind > 0 ? 1 : -1) * w.twist.wind;
    } else w.wind = 0;
    for (var i = 0; i < w.towers.length; i++) stepTower(w, i, w.towers[i], dt);
    if (w.phase === 'serve') {
      if (!w.chomped && w.phaseT > SERVE_CHOMP) { w.chomped = true; w.ev.push({ type: 'chomp', tower: w.serving }); }
      if (w.phaseT > SERVE_END) served(w);
    } else if ((w.phase === 'won' && w.phaseT > WON_END) || (w.phase === 'lost' && w.phaseT > LOST_END)) {
      w.phase = 'done';
      w.ev.push({ type: 'done', won: w.result.won });
    }
  }

  // The eater finished the sandwich: next order, or the rush is over.
  function served(w) {
    var t = w.towers[w.serving || 0];
    t.served++;
    w.ev.push({ type: 'eaten', tower: w.serving || 0, served: t.served });
    if (w.result) {
      w.phase = w.result.won ? 'won' : 'lost';
      w.phaseT = 0;
      return;
    }
    // Every new sandwich starts with full hearts: each order is its own short challenge.
    if (t.hearts < t.maxHearts) { t.hearts = t.maxHearts; w.ev.push({ type: 'heart', tower: w.serving || 0, hearts: t.hearts, refill: true }); }
    newOrder(w, t);
    w.phase = 'play';
    w.phaseT = 0;
    w.ev.push({ type: 'order', tower: w.serving || 0, index: t.served, size: t.size });
  }

  function stepTower(w, ti, t, dt) {
    var active = !t.done && w.phase === 'play' && t.rebuildT <= 0;
    // The food-truck plate slides to and fro (it stops while the eater eats).
    if (w.twist.move && w.phase === 'play') { t.baseA += dt * MOVE_RATE; }
    t.base = baseAt(w, t, t.baseA);
    // The claw slides between its stops at a steady speed (slower near the stops).
    if (active) {
      var range = w.info.range, lo = t.x0 - range, hi = t.x0 + range;
      var speed = crankSpeed(w, t);
      var edge = Math.min(t.crane.x - lo, hi - t.crane.x);
      var slow = edge < 50 ? 0.55 + 0.45 * Math.max(0, edge / 50) : 1;
      t.crane.x += t.crane.dir * speed * slow * dt;
      if (t.crane.x > hi) { t.crane.x = hi; t.crane.dir = -1; }
      if (t.crane.x < lo) { t.crane.x = lo; t.crane.dir = 1; }
    }
    if (t.rest > 0 && w.phase === 'play') {
      t.rest -= dt;
      if (t.rest <= 0 && !t.hanging && !t.done && !t.falling) {
        t.rest = 0;
        fillQueue(w, t);
        t.hanging = t.queue.shift();
        t.gold = t.nextGold; t.nextGold = false;
        fillQueue(w, t);
      }
    }
    if (t.rebuildT > 0) {
      t.rebuildT -= dt;
      if (t.rebuildT <= 0) {
        for (var r = t.pieces.length - 1; r >= 1; r--) {
          var p = t.pieces[r];
          t.debris.push({ id: p.id, x: px(t, p), y: p.y, w: p.w, h: p.h, vx: (t.rand() - 0.5) * 300, vy: -300, rot: 0, vr: (t.rand() - 0.5) * 8, life: 2 });
        }
        t.hearts = t.maxHearts;
        t.combo = 0;
        newOrder(w, t);
      }
    }
    var f = t.falling;
    if (f && w.phase === 'play') {
      f.vy += gravity(w) * dt;
      f.y -= f.vy * dt;
      f.x += w.wind * dt;
      var land = height(t);
      if (f.y <= land) {
        f.y = land;
        t.falling = null;
        t.rest = REST;
        landPiece(w, ti, t, f);
      }
    }
    // The tower sways like jelly after each landing.
    t.swayV += (-t.sway * 38 - t.swayV * 6) * dt;
    t.sway += t.swayV * dt;
    for (var d = t.debris.length - 1; d >= 0; d--) {
      var b = t.debris[d];
      b.life -= dt;
      b.vy += GRAV * 0.6 * dt;
      b.y -= b.vy * dt;
      b.x += b.vx * dt;
      b.rot += b.vr * dt;
      if (b.life <= 0) t.debris.splice(d, 1);
    }
    if (t.debris.length > 24) t.debris.splice(0, t.debris.length - 24);
  }

  /* ------------------------------------------------------------ saves */
  // v2 had 12 levels in 3 worlds of 4 (kitchen, picnic, moon); their stars carry over to the
  // same worlds here (the moon is now world 4).
  function fromV2(i) { var wd = Math.floor(i / 4), j = i % 4; return wd === 2 ? 15 + j : wd * 5 + j; }
  function loadSave(raw) {
    var s = { v: 3, stars: [], best: 0, eater: 'monster', coach: false, seen: 1, fed: 0 };
    for (var i = 0; i < LEVELS.length; i++) s.stars.push(0);
    if (!raw || typeof raw !== 'object') return s;
    var v3 = raw.v === 3;
    if (Array.isArray(raw.stars)) {
      var n = v3 ? LEVELS.length : Math.min(12, raw.stars.length);
      for (var j = 0; j < n; j++) {
        var v = raw.stars[j];
        if (typeof v === 'number' && v > 0 && v <= 3) s.stars[v3 ? j : fromV2(j)] = Math.floor(v);
      }
    }
    if (typeof raw.best === 'number' && raw.best >= 0 && raw.best < 100000) s.best = Math.floor(raw.best);
    else if (typeof raw.endless === 'number' && raw.endless >= 0 && raw.endless < 100000) s.best = Math.floor(raw.endless);
    if (raw.coach === true) s.coach = true;
    if (typeof raw.fed === 'number' && raw.fed >= 0 && raw.fed < 1e7) s.fed = Math.floor(raw.fed);
    if (typeof raw.seen === 'number' && raw.seen >= 1 && raw.seen <= EATERS.length) s.seen = Math.min(Math.floor(raw.seen), eatersOpen(s));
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
    var out = { newStars: 0, newBest: false, opened: 0, eater: null, world: -1 };
    var beforeStars = totalStars(s), beforeOpen = unlocked(s);
    if (res.mode === 'level' && res.won) {
      var old = s.stars[res.level - 1] || 0;
      if (res.stars > old) { s.stars[res.level - 1] = res.stars; out.newStars = res.stars - old; }
    }
    if (res.mode === 'endless' && res.height > s.best) { s.best = res.height; out.newBest = true; }
    s.fed += Math.max(0, res.served | 0);
    var open = unlocked(s);
    out.opened = open > beforeOpen ? open : 0;
    if (out.opened && LEVELS[out.opened - 1].world !== LEVELS[out.opened - 2].world) out.world = LEVELS[out.opened - 1].world;
    var after = totalStars(s);
    for (var i = 0; i < EATERS.length; i++) if (EATERS[i].need > beforeStars && EATERS[i].need <= after) out.eater = EATERS[i];
    return out;
  }

  var api = {
    W: W, H: H, FOOD: FOOD, FILL: FILL, SILLY: SILLY, LEVELS: LEVELS, WORLDS: WORLDS, EATERS: EATERS, DUO_TARGET: DUO_TARGET,
    ENDLESS: ENDLESS, PLATE_W: PLATE_W, CRANE_UP: CRANE_UP, TUMBLE: TUMBLE,
    create: create, step: step, drop: drop, aim: aim, top: top, height: height, stacked: stacked, craneY: craneY, px: px,
    perfectR: perfectR, stars: stars, loadSave: loadSave, totalStars: totalStars, unlocked: unlocked,
    eaterOpen: eaterOpen, eatersOpen: eatersOpen, record: record, rng: rng, fromV2: fromV2
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.ST = api;
})(this);

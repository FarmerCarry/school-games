/* عبور الطريق — the rules, with no drawing and no page: an endless world of rows (grass with
 * trees and coins, roads with cars, rivers with logs, lily pads and diving turtles, rails with
 * trains), the hero's hops, rides and falls, power-ups, the hawk that comes for an idle hero,
 * missions, characters and saves. Moving things are a function of time, so a lane needs no
 * stepping: where a car is at time t is worked out when it is needed. */
(function (root) {
  'use strict';
  var M = Math, RH = {};

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  RH.clamp = clamp;
  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = M.imul(a ^ (a >>> 15), 1 | a);
      t = (t + M.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  RH.rng = rng;

  RH.HALF = 4;           // playable columns are -4..4
  RH.LOOP = 15;          // a lane's traffic repeats every 15 cells
  RH.HOP = 0.13;         // seconds a hop takes
  RH.HAWK_WARN = 5;      // seconds without a new row before the hawk warning
  RH.HAWK = 8;           // ... and before it comes
  RH.ROCKET_ROWS = 8;
  RH.POWER_TIME = { magnet: 9, shield: 0 };
  RH.THEME_ROWS = 50;
  RH.THEMES = ['المروج الخضراء', 'غابة الخريف', 'بلاد الثلج', 'الصحراء الذهبية', 'أرض الحلوى'];

  /* ------------------------------------------------------------ characters */
  // id, name, colour; how it is won: the prize machine, a score of 100, or ten splashes
  RH.CHARS = [
    ['chick', 'الكتكوت', '#ffd84a', 'start'], ['frog', 'الضفدع', '#5bd12e'], ['cat', 'القطة', '#ffa24c'],
    ['penguin', 'البطريق', '#5a6bd6'], ['robot', 'الروبوت', '#9fb2cc'], ['dino', 'الديناصور', '#4fcf6a'],
    ['sheep', 'الخروف', '#e9e9f2'], ['bunny', 'الأرنب', '#ffb3d1'], ['fox', 'الثعلب', '#ff7b24'],
    ['alien', 'الفضائي', '#8cff66'], ['panda', 'الباندا', '#f2f2f2'], ['camel', 'الجمل', '#e7b86b'],
    ['bee', 'النحلة', '#ffd21f'], ['owl', 'البومة', '#b07a45'], ['gold', 'الكتكوت الذهبي', '#ffc928', 'score', 100],
    ['duck', 'بطة المطاط', '#ffdc2e', 'splash', 10]
  ].map(function (r) { return { id: r[0], name: r[1], color: r[2], src: r[3] || 'machine', need: r[4] || 0 }; });
  RH.MACHINE_COST = 100;
  RH.GIFT_MS = 4 * 60 * 1000;

  /* ------------------------------------------------------------ the world */
  // dial 0..1 (from the game's difficulty helper): how busy the roads are and how fast things move
  RH.create = function (seed, dial) {
    var w = {
      seed: seed, r: rng(seed), dial: clamp(dial == null ? 0.4 : dial, 0, 1), t: 0,
      rows: [], path: 0, sinceGrass: 0,
      hero: { x: 0, row: 0, fx: 0, frow: 0, hop: 0, hopT: 0, dir: 'up', ride: null, dead: null, deadT: 0, queue: null, shield: false, magnet: 0, rocket: 0 },
      best: 0, coins: 0, idle: 0, combo: 0, comboT: 9, lastHop: -9, ev: [],
      stats: { hops: 0, roads: 0, rivers: 0, rails: 0, logs: 0, near: 0, powers: 0, coins: 0 }
    };
    for (var i = 0; i < 40; i++) addRow(w);
    return w;
  };
  function addRow(w) {
    var n = w.rows.length, r = w.r, d = M.min(1, n / 260) * 0.75 + w.dial * 0.25;
    var type;
    if (n < 4) type = 'grass';
    else if (w.sinceGrass >= 2 + M.floor(d * 3) + (r() < 0.3 ? 1 : 0)) type = 'grass';
    else {
      var prev = w.rows[n - 1].type, x = r();
      // a stretch keeps its kind for a few rows
      if (prev !== 'grass' && r() < 0.62) type = prev === 'rail' && r() < 0.6 ? 'road' : prev;
      else type = x < 0.5 ? 'road' : x < 0.82 ? 'river' : 'rail';
      if (n < 12 && type === 'rail') type = 'road';
    }
    w.sinceGrass = type === 'grass' ? 0 : w.sinceGrass + 1;
    var row = { n: n, type: type, items: [], coins: [], block: {} };
    // a wandering open path keeps every world crossable
    w.path = clamp(w.path + (r() < 0.33 ? -1 : r() < 0.5 ? 1 : 0), -3, 3);
    if (type === 'grass') grass(w, row, d);
    else if (type === 'road') road(w, row, d);
    else if (type === 'river') river(w, row, d);
    else rail(w, row, d);
    w.rows.push(row);
    return row;
  }
  function grass(w, row, d) {
    var r = w.r, n = row.n, trees = n < 2 ? 0 : M.floor(r() * (2 + d * 3));
    for (var i = 0; i < trees; i++) {
      var x = M.floor(r() * 9) - 4;
      if (M.abs(x - w.path) <= 0 || (n < 4 && x === 0)) continue;
      row.block[x] = r() < 0.7 ? 'tree' : 'rock';
    }
    if (n > 3 && r() < 0.45) { var c = M.floor(r() * 9) - 4; if (!row.block[c]) row.coins.push({ x: c, kind: 'coin' }); }
    if (n > 15 && r() < 0.06) { var p = M.floor(r() * 9) - 4; if (!row.block[p]) row.coins.push({ x: p, kind: ['magnet', 'shield', 'rocket'][M.floor(r() * 3)] }); }
  }
  function road(w, row, d) {
    var r = w.r;
    row.dir = r() < 0.5 ? -1 : 1;
    row.speed = 1.2 + r() * 1.4 + d * 1.8;
    var kinds = ['car', 'car', 'car', 'van', 'truck', 'bus'], at = r() * RH.LOOP, count = 2 + M.floor(r() * (1.5 + d * 2));
    var kind = kinds[M.floor(r() * kinds.length)];
    var len = { car: 1.1, van: 1.5, truck: 2.4, bus: 2.9 }[kind];
    if (len > 2) { count = M.min(count, 2); row.speed *= 0.75; }
    var gap = RH.LOOP / count;
    for (var i = 0; i < count; i++) {
      var g = gap * (0.75 + r() * 0.25);
      row.items.push({ x0: (at + i * gap + (g - gap)) % RH.LOOP, len: len, kind: kind, color: M.floor(r() * 6) });
    }
    if (r() < 0.25) { var c = M.floor(r() * 9) - 4; row.coins.push({ x: c, kind: 'coin' }); }
  }
  function river(w, row, d) {
    var r = w.r, prev = w.rows[row.n - 1];
    if (r() < 0.2 && prev && prev.type !== 'river') {
      // still lily pads, always one on the path
      row.dir = 0; row.speed = 0; row.pads = true;
      var pads = {};
      pads[w.path] = 1;
      for (var k = -4; k <= 4; k++) if (r() < 0.38) pads[k] = 1;
      for (var p in pads) row.items.push({ x0: +p, len: 0.9, kind: 'pad' });
      return;
    }
    row.dir = prev && prev.type === 'river' && prev.dir ? -prev.dir : (r() < 0.5 ? -1 : 1);
    row.speed = 0.9 + r() * 0.9 + d * 0.9;
    var turtles = row.n > 20 && r() < 0.3, count = turtles ? 3 : 2 + (r() < 0.5 - d * 0.3 ? 1 : 0);
    var gap = RH.LOOP / count, at = r() * RH.LOOP;
    for (var i = 0; i < count; i++) {
      var len = turtles ? 2.2 : 2 + M.floor(r() * 2.2 - d * 0.6);
      row.items.push({ x0: (at + i * gap) % RH.LOOP, len: M.max(1.6, len), kind: turtles ? 'turtle' : 'log', phase: r() * 6 });
    }
  }
  function rail(w, row, d) {
    var r = w.r;
    row.dir = r() < 0.5 ? -1 : 1;
    row.period = 5.5 + r() * 3 - d * 1.5;
    row.offset = r() * row.period;
    row.trainLen = 7 + M.floor(r() * 4);
    row.speed = 26;
  }
  function ensure(w, upto) { while (w.rows.length <= upto + 1) addRow(w); }
  RH.ensure = ensure;
  RH.row = function (w, n) { ensure(w, n); return n < 0 ? null : w.rows[n]; };

  // where a lane's things are now: [{x (centre), len, kind}] in column units
  function loopX(item, row, t) {
    var x = item.x0 + row.dir * row.speed * t;
    x = ((x % RH.LOOP) + RH.LOOP) % RH.LOOP;
    return x - RH.LOOP / 2;
  }
  RH.items = function (row, t) {
    var out = [];
    if (row.type === 'road' || row.type === 'river') {
      for (var i = 0; i < row.items.length; i++) {
        var it = row.items[i], x = row.pads ? it.x0 : loopX(it, row, t);
        var o = { x: x, len: it.len, kind: it.kind, color: it.color };
        if (it.kind === 'turtle') o.under = turtleUnder(it, t);
        out.push(o);
      }
    } else if (row.type === 'rail') {
      var tr = RH.train(row, t);
      if (tr.x != null) out.push({ x: tr.x, len: row.trainLen, kind: 'train' });
    }
    return out;
  };
  // turtles dive for 1.2 s of every 6 (0..1, 1 = under)
  function turtleUnder(it, t) {
    var c = (t + it.phase) % 6;
    if (c < 4.2) return 0;
    if (c < 4.6) return (c - 4.2) / 0.4;
    if (c < 5.6) return 1;
    return 1 - (c - 5.6) / 0.4;
  }
  // a train's centre (or null) and whether its warning light is on
  RH.train = function (row, t) {
    var c = (t + row.offset) % row.period, run = (RH.HALF * 2 + row.trainLen + 6) / row.speed;
    var warn = c > row.period - 1.4;
    if (c > run) return { x: null, warn: warn };
    var start = -row.dir * (RH.HALF + row.trainLen / 2 + 3);
    return { x: start + row.dir * row.speed * c, warn: true };
  };

  /* ------------------------------------------------------------ the hero */
  var DIRS = { up: [0, 1], down: [0, -1], left: [-1, 0], right: [1, 0] };
  RH.hop = function (w, dir) {
    var h = w.hero;
    if (h.dead || h.rocket > 0) return false;
    if (h.hop > 0) { h.queue = dir; return false; }
    var d = DIRS[dir]; if (!d) return false;
    var tx = M.round(h.x) + d[0], tr = h.row + d[1];
    h.dir = dir;
    if (tr < 0 || M.abs(tx) > RH.HALF) { w.ev.push({ type: 'bump' }); return false; }
    var to = RH.row(w, tr);
    if (to.type === 'grass' && to.block[tx]) { w.ev.push({ type: 'bump', x: tx, row: tr }); return false; }
    h.fx = h.x; h.frow = h.row; h.x = tx; h.row = tr; h.hop = RH.HOP; h.ride = null;
    // forward hops in quick succession build a combo
    if (d[1] > 0) {
      w.combo = w.t - w.lastHop < 0.55 ? w.combo + 1 : 1;
      w.lastHop = w.t;
    } else w.combo = 0;
    w.stats.hops++;
    w.ev.push({ type: 'hop', dir: dir });
    return true;
  };
  function land(w) {
    var h = w.hero, row = RH.row(w, h.row);
    // a new row
    if (h.row > w.best) {
      var crossed = RH.row(w, h.row - 1);
      w.best = h.row; w.idle = 0;
      if (crossed && crossed.type !== 'grass') {
        w.stats[crossed.type === 'road' ? 'roads' : crossed.type === 'river' ? 'rivers' : 'rails']++;
        w.ev.push({ type: 'cross', lane: crossed.type });
      }
      if (w.best % 25 === 0) w.ev.push({ type: 'gate', row: w.best, theme: RH.theme(w.best) });
      if (w.combo > 0 && w.combo % 10 === 0) { w.coins += 2; w.ev.push({ type: 'combo', n: w.combo }); }
    }
    collect(w, row, M.round(h.x));
    if (row.type === 'river') {
      var on = standOn(row, h.x, w.t);
      if (!on) return die(w, 'water');
      h.ride = on;
      if (on.kind === 'log') { w.stats.logs++; w.ev.push({ type: 'log' }); }
    }
    check(w);
    if (h.queue && !h.dead) { var q = h.queue; h.queue = null; RH.hop(w, q); }
  }
  function standOn(row, x, t) {
    var items = RH.items(row, t);
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.under > 0.6) continue;
      if (M.abs(x - it.x) <= it.len / 2 + 0.05) return it;
    }
    return null;
  }
  function collect(w, row, x) {
    for (var i = row.coins.length - 1; i >= 0; i--) {
      var c = row.coins[i];
      if (c.x !== x) continue;
      row.coins.splice(i, 1);
      take(w, c);
    }
  }
  function take(w, c) {
    if (c.kind === 'coin') { w.coins++; w.stats.coins++; w.ev.push({ type: 'coin' }); return; }
    w.stats.powers++;
    var h = w.hero;
    if (c.kind === 'magnet') h.magnet = RH.POWER_TIME.magnet;
    if (c.kind === 'shield') h.shield = true;
    if (c.kind === 'rocket') {
      // fly to the first grass row at least ROCKET_ROWS ahead
      var to = h.row + RH.ROCKET_ROWS;
      while (RH.row(w, to).type !== 'grass') to++;
      var gx = M.round(h.x); while (RH.row(w, to).block[gx]) gx += gx > 0 ? -1 : 1;
      h.rocket = 1.1; h.rocketFrom = h.row; h.rocketTo = to; h.rocketX = gx;
    }
    w.ev.push({ type: 'power', kind: c.kind });
  }
  // cars and trains hit the hero; a ride carries it and can take it off the edge
  function check(w) {
    var h = w.hero;
    if (h.dead || h.rocket > 0) return;
    var row = RH.row(w, h.row);
    if (row.type === 'road' || row.type === 'rail') {
      var items = RH.items(row, w.t);
      for (var i = 0; i < items.length; i++) {
        var it = items[i], gap = M.abs(h.x - it.x) - it.len / 2;
        if (gap < 0.32) {
          if (h.shield) { h.shield = false; h.safe = 0.9; w.ev.push({ type: 'shield' }); return; }
          if (h.safe > 0) return;
          return die(w, row.type === 'rail' ? 'train' : 'car');
        }
        if (gap < 0.75 && row.type === 'road' && !h.nearRow) { h.nearRow = h.row; }
      }
    }
  }
  function die(w, cause) {
    var h = w.hero;
    if (h.dead) return;
    if (w.god) { w.ev.push({ type: 'spared', cause: cause }); if (cause === 'hawk') w.idle = 0; return; }
    h.dead = cause; h.deadT = 0; h.ride = null;
    w.ev.push({ type: 'die', cause: cause });
  }
  RH.die = die;

  RH.step = function (w, dt) {
    var h = w.hero;
    w.t += dt;
    w.comboT += dt;
    if (h.dead) { h.deadT += dt; return w; }
    if (h.safe > 0) h.safe -= dt;
    if (h.magnet > 0) {
      h.magnet -= dt;
      for (var r = h.row - 2; r <= h.row + 2; r++) {
        if (r < 0) continue;
        var row = RH.row(w, r);
        for (var i = row.coins.length - 1; i >= 0; i--) {
          var c = row.coins[i];
          if (c.kind === 'coin' && M.abs(c.x - h.x) <= 2.5) { row.coins.splice(i, 1); take(w, c); }
        }
      }
    }
    if (h.rocket > 0) {
      h.rocket -= dt;
      if (h.rocket <= 0) {
        h.rocket = 0; h.row = h.rocketTo; h.x = h.rocketX; h.hop = 0;
        if (h.row > w.best) { w.best = h.row; w.idle = 0; }
        collect(w, RH.row(w, h.row), h.x);
        w.ev.push({ type: 'land', rocket: true });
      }
      return w;
    }
    if (h.hop > 0) {
      h.hop -= dt;
      if (h.hop <= 0) { h.hop = 0; land(w); }
    } else if (h.ride) {
      // riding: the log or pad moves the hero
      var lane = RH.row(w, h.row);
      if (lane.speed) h.x += lane.dir * lane.speed * dt;
      var on = standOn(lane, h.x, w.t);
      if (!on) { die(w, 'water'); return w; }
      h.ride = on;
      if (M.abs(h.x) > RH.HALF + 0.45) { die(w, 'edge'); return w; }
    }
    if (h.hop === 0) check(w);
    // a near miss: a car passed close without a hit
    if (h.nearRow != null && h.nearRow !== h.row) h.nearRow = null;
    if (h.nearRow === h.row && !h.dead) {
      var lane2 = RH.row(w, h.row), close = false, its = RH.items(lane2, w.t);
      for (var k = 0; k < its.length; k++) if (M.abs(h.x - its[k].x) - its[k].len / 2 < 0.75) close = true;
      if (!close) { h.nearRow = -1; w.stats.near++; w.ev.push({ type: 'near' }); }
    }
    // the hawk comes for a hero that stops moving on
    w.idle += dt;
    if (w.idle > RH.HAWK && !h.dead) die(w, 'hawk');
    return w;
  };
  RH.hawk = function (w) { return w.hero.dead ? 0 : clamp((w.idle - RH.HAWK_WARN) / (RH.HAWK - RH.HAWK_WARN), 0, 1); };
  RH.theme = function (row) { return M.floor(row / RH.THEME_ROWS) % RH.THEMES.length; };
  // where the hero is drawn mid-hop (x, row, height 0..1)
  RH.heroPos = function (w) {
    var h = w.hero;
    if (h.rocket > 0) {
      var f = 1 - h.rocket / 1.1;
      return { x: h.x + (h.rocketX - h.x) * f, row: h.rocketFrom + (h.rocketTo - h.rocketFrom) * f, z: M.sin(f * M.PI) * 3 };
    }
    if (h.hop > 0) {
      var k = 1 - h.hop / RH.HOP;
      return { x: h.fx + (h.x - h.fx) * k, row: h.frow + (h.row - h.frow) * k, z: M.sin(k * M.PI) * 0.45 };
    }
    return { x: h.x, row: h.row, z: 0 };
  };

  // is standing at (row, x) safe from now+from to now+to seconds? (the pilot's look-ahead)
  RH.safe = function (w, row, x, from, to) {
    var lane = RH.row(w, row);
    if (!lane || row < 0 || M.abs(x) > RH.HALF) return false;
    if (lane.type === 'grass') return !lane.block[x];
    for (var s = from; s <= to; s += 0.05) {
      var t = w.t + s, its = RH.items(lane, t), ok = lane.type !== 'river';
      for (var i = 0; i < its.length; i++) {
        var gap = M.abs(x - its[i].x) - its[i].len / 2;
        if (lane.type === 'river') { if (gap < -0.2 && !(its[i].under > 0.3)) ok = true; }
        else if (gap < 0.55) ok = false;
      }
      if (!ok) return false;
    }
    return true;
  };
  // a careful pilot for tests and the title: hop on when the next row is safe for a while,
  // step aside or back when where it stands is about to be hit or carried off
  RH.pilot = function (w) {
    var h = w.hero;
    if (h.dead || h.hop > 0 || h.rocket > 0) return null;
    var x = M.round(h.x), here = RH.row(w, h.row), W0 = RH.HOP, W1 = RH.HOP + 0.6;
    var can = {
      up: RH.safe(w, h.row + 1, x, W0, W1),
      left: RH.safe(w, h.row, x - 1, W0, W1) && !(here.type === 'grass' && here.block[x - 1]),
      right: RH.safe(w, h.row, x + 1, W0, W1) && !(here.type === 'grass' && here.block[x + 1]),
      down: RH.safe(w, h.row - 1, x, W0, W1)
    };
    var stay = RH.safe(w, h.row, here.type === 'river' ? h.x : x, 0, 0.45);
    if (here.type === 'river' && here.speed) stay = stay && M.abs(h.x + here.dir * here.speed * 0.6) < RH.HALF + 0.3;
    if (can.up) return 'up';
    var side = x > 0 ? ['left', 'right'] : ['right', 'left'];
    if (!stay) {
      if (can[side[0]]) return side[0];
      if (can[side[1]]) return side[1];
      if (can.down) return 'down';
      return null;
    }
    // safe where it stands: on grass or a road, walk toward a column with a way on
    if (here.type !== 'river' && w.idle > 0.8) {
      for (var d = 1; d <= 4; d++) for (var k = 0; k < 2; k++) {
        var sg = side[k] === 'left' ? -1 : 1, nx = x + d * sg;
        if (M.abs(nx) > RH.HALF) continue;
        if (RH.safe(w, h.row + 1, nx, W0 + d * 0.2, W1 + d * 0.2) || RH.row(w, h.row + 1).pads && RH.safe(w, h.row + 1, nx, 0, 0)) {
          if (can[side[k]]) return side[k];
        }
      }
    }
    return null;
  };

  /* ------------------------------------------------------------ missions */
  RH.MISSIONS = {
    score: { text: 'الوصول إلى الصف {n} في جولة واحدة', sizes: [20, 40, 70, 100, 150], max: true },
    roads: { text: 'عبور الطرق: {n}', sizes: [10, 25, 50] },
    rivers: { text: 'عبور الأنهار: {n}', sizes: [5, 12, 25] },
    rails: { text: 'عبور سكك القطار: {n}', sizes: [3, 8, 15] },
    logs: { text: 'ركوب جذوع الأشجار: {n}', sizes: [8, 20, 40] },
    coins: { text: 'جمع العملات: {n}', sizes: [10, 30, 60] },
    near: { text: 'النجاة بأعجوبة من السيارات: {n}', sizes: [3, 8, 15] },
    powers: { text: 'التقاط القوى الخارقة: {n}', sizes: [1, 3, 6] }
  };
  RH.newMission = function (r, have, level) {
    var keys = Object.keys(RH.MISSIONS).filter(function (k) { return !have.some(function (m) { return m.t === k; }); });
    var t = keys[M.floor(r() * keys.length)], def = RH.MISSIONS[t];
    var n = def.sizes[M.min(def.sizes.length - 1, level || 0)];
    return { t: t, n: n, p: 0, rw: 15 + M.round(n / def.sizes[0]) * 10 };
  };
  RH.missionText = function (m) { return RH.MISSIONS[m.t] ? RH.MISSIONS[m.t].text.replace('{n}', m.n) : ''; };

  /* ------------------------------------------------------------ saves */
  RH.newSave = function () {
    return { v: 2, best: 0, coins: 0, owned: ['chick'], sel: 'chick', stats: { games: 0, splash: 0, hops: 0, coinsAll: 0 }, missions: [], level: 0, giftAt: 0, seen: { chick: 1 }, tipRuns: 0 };
  };
  // the old game kept one record (v 1) or, before that, separate keys; get(key) reads those
  RH.loadSave = function (rec, get) {
    var s = RH.newSave();
    var src = rec && typeof rec === 'object' && !Array.isArray(rec) && (rec.v === 1 || rec.v === 2) ? rec : null;
    var rd = function (k) { return src ? src[k] : get ? get(k) : undefined; };
    var num = function (v) { v = +v; return isFinite(v) && v > 0 ? M.floor(v) : 0; };
    s.best = num(rd('best')); s.coins = num(rd('coins')); s.giftAt = num(rd('giftAt')); s.tipRuns = num(rd('tipRuns')); s.level = M.min(4, num(rd('level')));
    var ids = {}; RH.CHARS.forEach(function (c) { ids[c.id] = 1; });
    var owned = rd('owned');
    if (Array.isArray(owned)) owned.forEach(function (id) { if (ids[id] && s.owned.indexOf(id) < 0) s.owned.push(id); });
    var sel = rd('sel');
    if (ids[sel] && s.owned.indexOf(sel) >= 0) s.sel = sel;
    var st = rd('stats');
    if (st && typeof st === 'object') for (var k in s.stats) s.stats[k] = num(st[k]);
    var ms = rd('missions');
    if (Array.isArray(ms)) s.missions = ms.filter(function (m) { return m && RH.MISSIONS[m.t] && !m.done && num(m.n) > 0; }).slice(0, 3)
      .map(function (m) { return { t: m.t, n: num(m.n), p: M.min(num(m.p), num(m.n)), rw: num(m.rw) || 20 }; });
    var seen = rd('seen');
    if (seen && typeof seen === 'object') for (var id in seen) if (ids[id]) s.seen[id] = 1;
    return s;
  };
  // the characters a save has earned by play (the gold chick and the rubber duck)
  RH.earned = function (s) {
    return RH.CHARS.filter(function (c) {
      if (s.owned.indexOf(c.id) >= 0) return false;
      return c.src === 'score' && s.best >= c.need || c.src === 'splash' && s.stats.splash >= c.need;
    });
  };
  RH.machineLeft = function (s) { return RH.CHARS.filter(function (c) { return c.src === 'machine' && s.owned.indexOf(c.id) < 0; }); };
  RH.pull = function (s, r) {
    var left = RH.machineLeft(s);
    if (!left.length || s.coins < RH.MACHINE_COST) return null;
    s.coins -= RH.MACHINE_COST;
    var c = left[M.floor(r() * left.length)];
    s.owned.push(c.id);
    return c;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = RH;
  else root.RH = RH;
})(this);

/* عدّاء السكة — the pure rules (no DOM, no THREE, no Kit; seeded, so a route is the same for the
 * same seed). The runner runs down three lanes of railway: change lane round crates and parked
 * trains, jump the low barriers, slide under the bars, run up a ramp onto a train's roof, and
 * mind the trains that come the other way. Coins in a row build a combo; a close dodge or a
 * jump or slide at the last moment adds to it. Coins also fill the rush meter: when it is
 * full a rocket handcar lifts the runner onto a sky rail for a few seconds. On a route a bump
 * only trips the runner; the endless run ends at the first bump without a shield. Every route
 * is built round a path that can always be run. Exposes RR (a global and module.exports). */
(function (root) {
  'use strict';
  var RR = root.RR = {};
  var LANE = 2.2, G = 30, JUMP = 10.2, SLIDE = 0.6, CAR = 9, TRAIN_H = 2.8, RAMP = 6, SKY = 4.6, STEP = 1 / 120;
  var LOW_H = 0.95, BAR_LO = 1.15, BLOCK_H = 2.2, BODY = 1.7, DUCK = 0.8, SIDE_V = 15, HIT_X = 1.0;
  var RUSH_FULL = 90, RUSH_T = 4, GHOST = 1.5, ONCOMING_V = 6.5, ONCOMING_RUN = 28, ONCOMING_TRIG = 70;
  RR.LANE = LANE; RR.CAR = CAR; RR.TRAIN_H = TRAIN_H; RR.RAMP = RAMP; RR.SKY = SKY; RR.G = G; RR.JUMP = JUMP;
  RR.LOW_H = LOW_H; RR.BAR_LO = BAR_LO; RR.BLOCK_H = BLOCK_H; RR.RUSH_FULL = RUSH_FULL; RR.RUSH_T = RUSH_T;
  RR.DEPTH = { low: 0.5, bar: 0.5, block: 1.2 };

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
  RR.rng = rng;
  // lanes 0, 1, 2 from left to right
  var laneX = RR.laneX = function (l) { return (l - 1) * LANE; };
  var laneOf = RR.laneOf = function (x) { return clamp(Math.round(x / LANE) + 1, 0, 2); };

  /* ------------------------------------------------------------ towns and routes */
  // len: metres to the station; speed: m/s at the start and the end; gap: metres between rows
  // of obstacles at the start and the end; kinds: the pieces a route is made of.
  function R(len, speed, gap, kinds, extra) {
    var o = { len: len, speed: speed, gap: gap, kinds: kinds };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  var ALL = ['dodge', 'hop', 'duck', 'mix', 'zigzag', 'trains', 'roof', 'oncoming'];
  RR.TOWNS = [
    { name: 'الحيّ', sky: 0x8fd3ff, fog: 0xcfeeff, ground: 0x7ccf5a, side: [0xff8a5c, 0x5cc8ff, 0xffd166, 0x9b8cff, 0x6ee7a8], night: false,
      routes: [R(360, [9, 10.5], [17, 14.5], ['dodge', 'hop', 'coins'], { coach: true }), R(470, [9.5, 11], [16, 13], ['dodge', 'hop', 'duck', 'coins']),
        R(540, [10, 11.6], [15, 12.5], ['dodge', 'hop', 'duck', 'trains'])] },
    { name: 'الميناء', sky: 0xffb38a, fog: 0xffe2c8, ground: 0xe8d29a, side: [0x3d8bff, 0xff5d5d, 0xffffff, 0x2ec4b6, 0xffb703], night: false,
      routes: [R(560, [10.4, 12], [15, 12], ['dodge', 'duck', 'trains', 'roof']), R(600, [10.8, 12.4], [14.5, 12], ['hop', 'duck', 'trains', 'roof', 'zigzag']),
        R(640, [11, 12.8], [14, 11.5], ['dodge', 'mix', 'trains', 'roof', 'zigzag'])] },
    { name: 'الجبل', sky: 0x9fe3c9, fog: 0xdff7ee, ground: 0x5fb85a, side: [0x8d6e63, 0xa1887f, 0x6d9e5b, 0xc5a880, 0x7cb342], night: false, hills: true,
      routes: [R(640, [11.2, 13], [14, 11.5], ['dodge', 'hop', 'trains', 'oncoming']), R(680, [11.5, 13.4], [13.5, 11], ['duck', 'mix', 'roof', 'oncoming', 'zigzag']),
        R(720, [11.8, 13.8], [13, 11], ['mix', 'trains', 'roof', 'oncoming', 'zigzag'])] },
    { name: 'المدينة الكبيرة', sky: 0x23204d, fog: 0x3b3570, ground: 0x3c3f58, side: [0xff4d9d, 0x4dd2ff, 0xffe14d, 0x9d7bff, 0x4dffb5], night: true,
      routes: [R(680, [12, 14], [13, 10.5], ['dodge', 'mix', 'trains', 'roof', 'oncoming']), R(720, [12.4, 14.5], [12.5, 10.5], ['mix', 'zigzag', 'roof', 'oncoming', 'trains']),
        R(760, [12.8, 15], [12, 10], ['mix', 'zigzag', 'roof', 'oncoming', 'trains', 'hop', 'duck'])] },
    { name: 'الواحة الذهبية', sky: 0xffc46b, fog: 0xffe3b0, ground: 0xe9c27a, side: [0xd9825b, 0xf2b880, 0x4fb3a9, 0xe76f51, 0xf4d58d], night: false, dunes: true,
      routes: [R(760, [13, 15.4], [12, 10], ALL), R(800, [13.4, 15.8], [11.5, 9.8], ALL), R(860, [13.8, 16.4], [11, 9.5], ALL)] }
  ];
  RR.PER = 3;
  RR.ROUTES = [];
  RR.TOWNS.forEach(function (t, ti) { t.routes.forEach(function (r, j) { r.town = ti; r.idx = ti * RR.PER + j; RR.ROUTES.push(r); }); });
  RR.COUNT = RR.ROUTES.length;
  RR.ENDLESS = { endless: true, len: 0, speed: [10, 19], gap: [16, 9], kinds: [], town: 0 };
  RR.TOWN_M = 600;
  var UNLOCK = [[0, ['dodge', 'hop', 'coins']], [150, ['duck', 'trains']], [350, ['zigzag', 'mix']], [600, ['roof']], [900, ['oncoming']]];
  RR.endlessKinds = function (m) { var out = []; UNLOCK.forEach(function (u) { if (m >= u[0]) out = out.concat(u[1]); }); return out; };
  RR.endlessSpeed = function (m) { return Math.min(19, 10 + m / 120); };
  RR.speedFactor = function (dial) { return lerp(0.9, 1.08, dial); };

  /* ------------------------------------------------------------ building a route */
  // Items, sorted by z0: obstacles {k: low|bar|block, lane, z0, z1}, trains {k: train, lane,
  // z0, z1, cars, ramp, move (an oncoming train's speed), run (how far it rolls)}, pick-ups
  // {k: coin|ticket|shield, lane, z0, z1, y}. The path: rows {z, zEnd, p, act: run|jump|slide|
  // roof} that can always be run in lane p with the action named.
  function Builder(def, dial, seed) {
    var b = { def: def, dial: clamp(dial == null ? 0.3 : dial, 0, 1), rand: rng(seed || 1), items: [], rows: [], trains: [[], [], []], cross: [],
      z: 34, p: 1, last: null, endless: !!def.endless, tickets: [], shieldAt: 0 };
    return b;
  }
  function progress(b) { return b.endless ? clamp(b.z / 2400, 0, 1) : clamp(b.z / b.def.len, 0, 1); }
  function gap(b) {
    var g = b.endless ? Math.max(b.def.gap[1], b.def.gap[0] - b.z / 150) : lerp(b.def.gap[0], b.def.gap[1], progress(b));
    return g * lerp(1.12, 0.9, b.dial);
  }
  function add(b, it) { b.items.push(it); return it; }
  function estSpeed(b) { return (b.endless ? RR.endlessSpeed(b.z) : lerp(b.def.speed[0], b.def.speed[1], progress(b))) * RR.speedFactor(b.dial) * 1.05; }
  function trainBusy(b, l, za, zb) {
    var t = b.trains[l];
    for (var i = t.length - 1; i >= 0 && i >= t.length - 8; i--) if (t[i][0] < zb && t[i][1] > za) return true;
    return false;
  }
  // Is lane l free of trains and of the path's lane changes between za and zb?
  function laneFree(b, l, za, zb) {
    if (trainBusy(b, l, za, zb)) return false;
    for (var i = b.cross.length - 1; i >= 0 && i >= b.cross.length - 10; i--) {
      var c = b.cross[i];
      if (c.z0 < zb && c.z1 > za && l >= c.lo && l <= c.hi) return false;
    }
    return true;
  }
  function lastEnd(b) { return b.rows.length ? b.rows[b.rows.length - 1].zEnd : 0; }
  // Move the path to lane q before the next row, if the lanes on the way are free.
  function shift(b, q) {
    if (q == null || q === b.p) return false;
    var za = lastEnd(b) + 0.5, zb = b.z - 0.5, lo = Math.min(q, b.p), hi = Math.max(q, b.p);
    for (var l = lo; l <= hi; l++) if (trainBusy(b, l, za, zb + 1.5)) return false;
    b.cross.push({ z0: za, z1: zb, lo: lo, hi: hi });
    b.p = q;
    return true;
  }
  function randomShift(b, near) {
    var opts = [0, 1, 2].filter(function (l) { return l !== b.p && (!near || Math.abs(l - b.p) === 1); });
    var q = opts[Math.floor(b.rand() * opts.length)];
    return shift(b, q);
  }
  function coinLine(b, l, za, zb, y) {
    for (var z = za; z <= zb; z += 2.4) add(b, { k: 'coin', lane: l, z0: z, z1: z, y: y == null ? 0.9 : y });
  }
  function coinArc(b, l, z) {
    for (var dz = -3.6; dz <= 3.7; dz += 1.8) add(b, { k: 'coin', lane: l, z0: z + dz, z1: z + dz, y: 0.9 + Math.max(0, 1.45 * (1 - (dz / 4.2) * (dz / 4.2))) });
  }
  function pathRow(b, z, act, zEnd) {
    var r = { z: z, zEnd: zEnd != null ? zEnd : z, p: b.p, act: act };
    b.rows.push(r);
    return r;
  }
  function others(b) { return [0, 1, 2].filter(function (l) { return l !== b.p; }); }
  function pick(b, arr) { return arr[Math.floor(b.rand() * arr.length)]; }
  function dens(b) { return clamp(lerp(0.55, 0.95, progress(b)) * lerp(0.8, 1.1, b.dial), 0.3, 1); }
  // One row of obstacles across the lanes: what[l] is null, low, bar or block.
  function obstacleRow(b, what, act) {
    var z = b.z, deep = 0;
    var from = lastEnd(b);
    for (var l = 0; l < 3; l++) {
      var k = what[l];
      if (!k) continue;
      if (trainBusy(b, l, z - 1, z + 2)) continue;
      add(b, { k: k, lane: l, z0: z, z1: z + RR.DEPTH[k] });
      deep = Math.max(deep, RR.DEPTH[k]);
    }
    // the row ends past its deepest crate (and the runner's own depth)
    var r = pathRow(b, z, act, z + Math.max(deep, 0.5) + 0.45);
    // coins lead the way: a line before the row, an arc over a barrier, a low line under a bar
    var p = b.p, ca = Math.max(from + 3, z - 9);
    if (act === 'jump') { coinLine(b, p, ca, z - 5); coinArc(b, p, z + 0.25); }
    else if (act === 'slide') coinLine(b, p, ca, z + 2, 0.55);
    else coinLine(b, p, ca, z + 3);
    // after a jump, room to land before the next row
    b.z = z + (act === 'jump' ? Math.max(gap(b), estSpeed(b) * 0.85) : gap(b));
    return r;
  }

  var PIECES = {
    coins: function (b) {
      randomShift(b);
      var z = b.z;
      pathRow(b, z, 'run', z + 1);
      coinLine(b, b.p, Math.max(lastEnd(b) - 8, z - 8), z + 6);
      b.z = z + gap(b) * 0.8;
    },
    // a crate or two beside the path; change lane to the free one
    dodge: function (b) {
      randomShift(b);
      var what = [null, null, null], ks = b.def.kinds.indexOf('duck') >= 0 || b.endless ? ['block', 'block', 'low', 'bar'] : ['block', 'block', 'low'];
      others(b).forEach(function (l, i) { if (i === 0 || b.rand() < dens(b)) what[l] = pick(b, ks); });
      if (!what.some(function (k) { return k === 'block'; })) what[others(b)[0]] = 'block';
      obstacleRow(b, what, 'run');
    },
    // barriers right across: jump
    hop: function (b) {
      if (b.rand() < 0.5) randomShift(b, true);
      var what = [null, null, null];
      what[b.p] = 'low';
      others(b).forEach(function (l) { what[l] = b.rand() < 0.35 * dens(b) ? 'block' : 'low'; });
      obstacleRow(b, what, 'jump');
    },
    // bars right across: slide
    duck: function (b) {
      if (b.rand() < 0.5) randomShift(b, true);
      var what = [null, null, null];
      what[b.p] = 'bar';
      others(b).forEach(function (l) { what[l] = b.rand() < 0.35 * dens(b) ? 'block' : 'bar'; });
      obstacleRow(b, what, 'slide');
    },
    // a mixed row: read it and pick the lane and the move
    mix: function (b) {
      randomShift(b);
      var what = [null, null, null], own = b.rand() < 0.5 ? 'low' : 'bar';
      what[b.p] = own;
      others(b).forEach(function (l) { what[l] = pick(b, ['low', 'bar', 'block', 'block']); });
      obstacleRow(b, what, own === 'low' ? 'jump' : 'slide');
    },
    // crates in two lanes, row after row: weave
    zigzag: function (b) {
      var n = 3 + Math.floor(b.rand() * 2), g0 = gap(b);
      for (var i = 0; i < n; i++) {
        if (i > 0) b.z = lastEnd(b) + g0 * 0.78;
        if (!randomShift(b, true)) randomShift(b);
        var what = [null, null, null];
        others(b).forEach(function (l) { what[l] = 'block'; });
        obstacleRow(b, what, 'run');
      }
    },
    // parked trains beside the path
    trains: function (b) {
      randomShift(b);
      var z = b.z, n = b.rand() < dens(b) * 0.6 ? 2 : 1, ls = others(b), end = z + 6, from = lastEnd(b);
      if (n === 1) ls = [pick(b, ls)];
      ls.forEach(function (l, i) {
        var cars = 1 + Math.floor(b.rand() * (b.endless ? 3 : 2.6)), z0 = z + i * (2 + Math.floor(b.rand() * 6));
        if (trainBusy(b, l, z0 - 2, z0 + cars * CAR + 2)) return;
        add(b, { k: 'train', lane: l, z0: z0, z1: z0 + cars * CAR, cars: cars, ramp: false, move: 0, run: 0 });
        b.trains[l].push([z0 - 1, z0 + cars * CAR + 1]);
        end = Math.max(end, z0 + cars * CAR);
      });
      pathRow(b, z, 'run', end);
      coinLine(b, b.p, Math.max(from + 3, z - 6), end - 2);
      b.z = end + gap(b) * 0.7;
    },
    // a ramp up onto a train's roof in the path's lane, more trains beside it
    roof: function (b) {
      randomShift(b);
      var z = b.z, cars = 2 + Math.floor(b.rand() * 2), z0 = z + RAMP, z1 = z0 + cars * CAR;
      if (trainBusy(b, b.p, z - 2, z1 + 2)) { PIECES.dodge(b); return; }
      add(b, { k: 'train', lane: b.p, z0: z0, z1: z1, cars: cars, ramp: true, move: 0, run: 0 });
      b.trains[b.p].push([z - 1, z1 + 1]);
      others(b).forEach(function (l) {
        if (b.rand() < 0.55 && !trainBusy(b, l, z0 - 2, z1 + 2)) {
          var c2 = Math.max(1, cars - Math.floor(b.rand() * 2)), a = z0 + Math.floor(b.rand() * 4);
          add(b, { k: 'train', lane: l, z0: a, z1: a + c2 * CAR, cars: c2, ramp: false, move: 0, run: 0 });
          b.trains[l].push([a - 1, a + c2 * CAR + 1]);
        }
      });
      pathRow(b, z, 'roof', z1);
      coinLine(b, b.p, z - 5, z, 0.9);
      for (var cz = z0 + 1.5; cz < z1 - 1; cz += 2.4) add(b, { k: 'coin', lane: b.p, z0: cz, z1: cz, y: TRAIN_H + 0.9 });
      b.z = z1 + Math.max(10, gap(b) * 0.9);
    },
    // a train rolls towards the runner in another lane
    oncoming: function (b) {
      randomShift(b);
      var z = b.z, ls = others(b).filter(function (l) { return laneFree(b, l, z - ONCOMING_RUN - 4, z + 30); });
      if (!ls.length) { PIECES.trains(b); return; }
      var l = pick(b, ls), cars = 2 + Math.floor(b.rand() * 2), z0 = z + 18, z1 = z0 + cars * CAR, from = lastEnd(b);
      // nothing else stands where it rolls
      b.items = b.items.filter(function (it) { return !(it.lane === l && it.k !== 'train' && it.z1 > z0 - ONCOMING_RUN - 3); });
      add(b, { k: 'train', lane: l, z0: z0, z1: z1, cars: cars, ramp: false, move: ONCOMING_V, run: ONCOMING_RUN, trig: z0 - ONCOMING_TRIG });
      b.trains[l].push([z0 - ONCOMING_RUN - 2, z1 + 1]);
      pathRow(b, z, 'run', z1 - ONCOMING_RUN);
      coinLine(b, b.p, Math.max(from + 3, z - 8), z1 - ONCOMING_RUN);
      b.z = z1 - ONCOMING_RUN + gap(b) * 0.8;
    }
  };
  var HAZARD = { dodge: 1, hop: 1, duck: 1, mix: 1, zigzag: 1, trains: 1, roof: 1, oncoming: 1 };
  function piece(b) {
    var kinds = b.endless ? RR.endlessKinds(b.z) : b.def.kinds, k = null, tries = 0;
    while (tries++ < 8) { k = pick(b, kinds); if (k !== b.last || kinds.length === 1) break; }
    // the very first piece of the first route is a plain dodge, for the coach
    if (b.def.coach && !b.rows.length) k = 'dodge';
    b.last = k;
    PIECES[k](b);
    if (HAZARD[k] && b.rand() < 0.25) PIECES.coins(b);
  }
  // In place (a run keeps the same array); new items only land ahead of the runner.
  function sortItems(b) { b.items.sort(function (a, c) { return a.z0 - c.z0; }); }
  // Three golden tickets: a lane off the path between two rows where that lane is clear, or
  // (where there is no such place) high over the path, for a jump.
  function clearAt(b, l, z) {
    return !trainBusy(b, l, z - 6, z + 6) && !b.items.some(function (it) { return it.lane === l && it.k !== 'coin' && it.z1 > z - 5 && it.z0 < z + 5; });
  }
  function placeTickets(b) {
    var out = [], rows = b.rows;
    function spot(target, reach, high) {
      var best = null;
      for (var i = 1; i < rows.length - 2; i++) {
        var a = rows[i], n = rows[i + 1], mid = (a.zEnd + n.z) / 2;
        if (Math.abs(mid - target) > reach || out.some(function (t) { return Math.abs(t.z0 - mid) < 40; })) continue;
        var lane = -1;
        if (high) { if (n.z - a.zEnd >= 14 && n.act === 'run' && a.act !== 'roof' && clearAt(b, a.p, mid)) lane = a.p; }
        else if (n.z - a.zEnd >= 8) {
          var qs = a.p === 1 ? [0, 2] : [1];
          for (var j = 0; j < qs.length && lane < 0; j++) if (clearAt(b, qs[j], mid) && a.p === n.p || clearAt(b, qs[j], mid) && Math.abs(qs[j] - n.p) <= 1 && clearAt(b, qs[j], mid + 4)) lane = qs[j];
        }
        if (lane >= 0 && (!best || Math.abs(mid - target) < Math.abs(best.z - target))) best = { z: mid, lane: lane };
      }
      return best;
    }
    [0.3, 0.6, 0.86].forEach(function (f) {
      var target = f * b.def.len, s = spot(target, 120, false) || spot(target, b.def.len, false) || spot(target, b.def.len, true);
      if (!s) return;
      var high = s.lane === rows.filter(function (r) { return r.zEnd < s.z; }).pop().p;
      b.items = b.items.filter(function (it) { return !(it.k === 'coin' && it.lane === s.lane && Math.abs(it.z0 - s.z) < 3); });
      var t = { k: 'ticket', lane: s.lane, z0: s.z, z1: s.z, y: high ? 2.4 : 1.1, high: high };
      out.push(t);
      b.items.push(t);
    });
    out.sort(function (a, c) { return a.z0 - c.z0; });
    b.tickets = out;
  }
  RR.build = function (def, dial, seed) {
    var b = Builder(def, dial, seed);
    coinLine(b, 1, 10, 26);
    if (b.endless) { RR.extend(b, 320); return b; }
    while (b.z < def.len - 30) piece(b);
    b.len = Math.max(def.len, lastEnd(b) + 24);
    pathRow(b, b.len, 'run', b.len + 1);
    placeTickets(b);
    sortItems(b);
    return b;
  };
  // The endless run builds ahead as it goes, with a shield on the path every ~450 m.
  RR.extend = function (b, upTo) {
    while (b.z < upTo) {
      piece(b);
      if (b.z > b.shieldAt + 450) {
        b.shieldAt = b.z;
        add(b, { k: 'shield', lane: b.p, z0: b.z - 4, z1: b.z - 4, y: 1.1 });
      }
    }
    sortItems(b);
  };

  /* ------------------------------------------------------------ a run */
  RR.create = function (def, dial, seed) {
    var b = RR.build(def, dial, seed);
    var st = {
      def: def, b: b, items: b.items, rows: b.rows, dial: b.dial, endless: b.endless, t: 0, dist: 0, speed: 0, len: b.endless ? 0 : b.len,
      lane: 1, from: 1, laneT: 9, x: 0, y: 0, vy: 0, air: false, slide: 0, slideT: 9, jumpT: 9, roof: false,
      coins: 0, tickets: 0, hits: 0, combo: 0, bestCombo: 0, pts: 0, close: 0, perfect: 0, meter: 0, rush: 0, rushes: 0, sky: [],
      shield: false, ghost: 0, trip: 0, done: false, over: false, god: false, next: 0, row: 0, town: def.endless ? 0 : def.town, ev: []
    };
    st.speed = targetSpeed(st) * 0.8;
    return st;
  };
  function progressOf(st) { return st.len ? clamp(st.dist / st.len, 0, 1) : 0; }
  RR.progress = progressOf;
  function targetSpeed(st) {
    var base = st.endless ? RR.endlessSpeed(st.dist) : lerp(st.def.speed[0], st.def.speed[1], progressOf(st));
    base *= RR.speedFactor(st.dial);
    if (st.rush > 0) base *= 1.35;
    return base;
  }
  RR.mult = function (combo) { return 1 + Math.min(4, Math.floor(combo / 15)); };
  RR.score = function (st) { return Math.floor(st.dist) + st.pts; };
  RR.stars = function (st) { return st.endless ? 0 : 1 + (st.hits <= 1 ? 1 : 0) + (st.tickets >= 3 ? 1 : 0); };
  // The next row of the path still ahead (or the one the runner is in).
  RR.nextRow = function (st) {
    var rows = st.rows;
    while (st.row < rows.length - 1 && rows[st.row].zEnd < st.dist - 0.3) st.row++;
    if (st.endless && st.row > rows.length - 12) RR.extend(st.b, st.b.z + 200);
    return rows[st.row];
  };
  RR.trainZ = function (it, t) { return it.move && it.started != null ? Math.min(it.run, (t - it.started) * it.move) : 0; };

  /* ------------------------------------------------------------ input */
  RR.move = function (st, dir) {
    if (st.done || st.over || !dir) return;
    var l = clamp(st.lane + (dir > 0 ? 1 : -1), 0, 2);
    if (l === st.lane) { st.ev.push({ type: 'edge' }); return; }
    st.from = st.lane; st.lane = l; st.laneT = 0;
    st.ev.push({ type: 'lane', lane: l });
  };
  RR.jump = function (st) {
    if (st.done || st.over || st.rush > 0) return;
    if (st.air) { st.jumpBuf = 0.14; return; }
    st.slide = 0;
    st.air = true; st.vy = JUMP; st.jumpT = 0; st.jumps = (st.jumps || 0) + 1;
    st.ev.push({ type: 'jump' });
  };
  RR.duck = function (st) {
    if (st.done || st.over || st.rush > 0) return;
    if (st.air) { st.vy = Math.min(st.vy, -16); st.slideBuf = 0.3; return; }
    st.slide = SLIDE; st.slideT = 0;
    st.ev.push({ type: 'slide' });
  };

  /* ------------------------------------------------------------ the world under the runner */
  // Ground height at x and distance d: a train's roof, a ramp, or the track.
  function groundAt(st, x, d) {
    if (st.rush > 0) return SKY;
    var l = laneOf(x), h = 0, items = st.items;
    if (Math.abs(x - laneX(l)) > 0.9) return 0;
    for (var i = st.next; i < items.length; i++) {
      var it = items[i];
      if (it.z0 - RAMP > d + 1) break;
      if (it.k !== 'train' || it.lane !== l || it.gone) continue;
      var off = RR.trainZ(it, st.t), z0 = it.z0 - off, z1 = it.z1 - off;
      if (d >= z0 && d <= z1) h = Math.max(h, TRAIN_H);
      else if (it.ramp && d >= z0 - RAMP && d < z0) h = Math.max(h, TRAIN_H * (d - (z0 - RAMP)) / RAMP);
    }
    return h;
  }
  RR.groundAt = groundAt;

  /* ------------------------------------------------------------ a step */
  RR.step = function (st, dt) {
    if (st.done || st.over) return;
    var n = Math.max(1, Math.round(dt / STEP)), h = dt / n;
    for (var k = 0; k < n && !st.done && !st.over; k++) tick(st, h);
  };
  function tick(st, h) {
    st.t += h; st.laneT += h; st.jumpT += h; st.slideT += h;
    if (st.ghost > 0) st.ghost -= h;
    if (st.trip > 0) st.trip -= h;
    if (st.jumpBuf > 0) st.jumpBuf -= h;
    if (st.slideBuf > 0) st.slideBuf -= h;
    if (st.slide > 0) st.slide -= h;
    if (st.rush > 0) {
      st.rush -= h;
      // a golden ticket lifted to the sky rail is still ahead: the rush lasts till it is passed
      if (st.rush <= 0 && st.rushX < 2.5 && st.items.some(function (it) { return it.lifted && !it.gone && it.z0 > st.dist - 1; })) { st.rush += h; st.rushX += h; }
      if (st.rush <= 0) {
        st.rush = 0; st.air = true; st.vy = 0; st.ghost = Math.max(st.ghost, 1.2); st.ev.push({ type: 'rushEnd' });
        // a ticket still ahead goes back down where it was
        st.items.forEach(function (it) { if (it.lifted && !it.gone) { it.y = it.ground; it.lifted = false; } });
      }
    }
    // forward
    var want = targetSpeed(st) * (st.trip > 0 ? 0.55 : 1);
    st.speed += (want - st.speed) * Math.min(1, h * (st.trip > 0 ? 6 : 1.8));
    var d0 = st.dist;
    st.dist += st.speed * h;
    var d = st.dist;
    if (st.endless) {
      var town = Math.floor(d / RR.TOWN_M) % RR.TOWNS.length;
      if (town !== st.town) { st.town = town; st.ev.push({ type: 'town', town: town }); }
      if (d > st.b.z - 150) RR.extend(st.b, st.b.z + 200);
    }
    // sideways
    var tx = laneX(st.lane), dx = tx - st.x, sv = SIDE_V * h;
    st.x = Math.abs(dx) <= sv ? tx : st.x + (dx > 0 ? sv : -sv);
    // up and down
    var gnd = groundAt(st, st.x, d);
    if (st.rush > 0) {
      st.air = false; st.vy = 0;
      st.y += (SKY - st.y) * Math.min(1, h * 7);
    } else if (!st.air) {
      if (gnd < st.y - 0.25) { st.air = true; st.vy = 0; }
      else st.y = gnd;
      if (!st.air && st.jumpBuf > 0) { st.jumpBuf = 0; RR.jump(st); }
    }
    if (st.air && st.rush <= 0) {
      st.vy -= G * h;
      st.y += st.vy * h;
      if (st.y <= gnd && st.vy <= 0) {
        st.y = gnd; st.vy = 0; st.air = false;
        st.ev.push({ type: 'land', roof: gnd > 1 });
        if (st.slideBuf > 0) { st.slideBuf = 0; st.slide = SLIDE; st.slideT = 0; st.ev.push({ type: 'slide' }); }
        else if (st.jumpBuf > 0) { st.jumpBuf = 0; RR.jump(st); }
      }
    }
    var roof = !st.air && st.y > TRAIN_H - 0.3 && st.rush <= 0;
    if (roof !== st.roof) { st.roof = roof; if (roof) st.ev.push({ type: 'roof' }); }
    // what is near
    var items = st.items;
    while (st.next < items.length && items[st.next].z1 < d - 40) st.next++;
    var top = st.y + (st.slide > 0 ? DUCK : BODY), lane = laneOf(st.x);
    for (var i = st.next; i < items.length; i++) {
      var it = items[i];
      if (it.z0 > d + 60 && !(it.move && it.trig <= d)) { if (it.z0 > d + 200) break; continue; }
      if (it.gone) continue;
      if (it.k === 'train') { if (train(st, it, d0, d, top)) return; continue; }
      if (it.k === 'coin' || it.k === 'ticket' || it.k === 'shield') { pickup(st, it, d); continue; }
      // a barrier, a bar or a crate: crossed this step?
      if (it.z1 < d0 - 0.4 || it.z0 > d + 0.4) continue;
      var near = Math.abs(st.x - laneX(it.lane)) < HIT_X;
      if (near && st.rush <= 0) {
        var hit = it.k === 'low' ? st.y < LOW_H : it.k === 'bar' ? top > BAR_LO && st.y < BAR_LO + 1.2 : st.y < BLOCK_H;
        if (hit) { if (bump(st, it)) return; continue; }
      }
      if (it.z0 > d0 && it.z0 <= d && !it.seen) { it.seen = true; passed(st, it, near); }
    }
    for (var s = 0; s < st.sky.length; s++) { var c = st.sky[s]; if (!c.gone) pickup(st, c, d); }
    // the station
    if (!st.endless && d >= st.len) {
      st.done = true;
      st.ev.push({ type: 'finish', stars: RR.stars(st) });
    }
  }
  // An obstacle passed: a close dodge, or a jump or slide at the last moment.
  function passed(st, it, near) {
    if (st.rush > 0 || st.ghost > 0) return;
    if (!near && it.lane === st.from && st.laneT < 0.5) { st.close++; addCombo(st, 3, 3); st.ev.push({ type: 'close', lane: it.lane, z: it.z0 }); return; }
    if (near && it.k === 'low' && st.air && st.jumpT < 0.32) { st.perfect++; addCombo(st, 2, 2); st.ev.push({ type: 'perfect', what: 'jump', z: it.z0 }); }
    else if (near && it.k === 'bar' && st.slide > 0 && st.slideT < 0.3) { st.perfect++; addCombo(st, 2, 2); st.ev.push({ type: 'perfect', what: 'slide', z: it.z0 }); }
  }
  function addCombo(st, n, meter) {
    st.combo += n; st.bestCombo = Math.max(st.bestCombo, st.combo);
    st.pts += n * RR.mult(st.combo);
    fill(st, meter);
  }
  function fill(st, n) {
    if (st.rush > 0) return;
    st.meter = Math.min(RUSH_FULL, st.meter + n);
    if (st.meter >= RUSH_FULL) startRush(st);
  }
  // The rocket handcar: up onto the sky rail, a trail of coins across the lanes ahead.
  function startRush(st) {
    st.meter = 0; st.rush = RUSH_T; st.rushX = 0; st.rushes++; st.slide = 0; st.air = false; st.vy = 0;
    var z = st.dist + 10, end = st.dist + targetSpeed(st) * 1.35 * RUSH_T - 4, l = st.lane, k = 0;
    st.sky = [];
    // the rail starts right under the handcar; the coins a little ahead
    for (var zr = st.dist - 4; zr < z; zr += 2.2) st.sky.push({ k: 'coin', lane: l, z0: zr, z1: zr, y: SKY + 0.9, sky: true, gone: true });
    // a golden ticket under the sky rail is lifted up to it
    st.items.forEach(function (it) { if (it.k === 'ticket' && !it.gone && it.z0 > st.dist - 0.5 && it.z0 < end + 20) { it.ground = it.y; it.y = SKY + 0.9; it.lifted = true; } });
    while (z < end) {
      st.sky.push({ k: 'coin', lane: l, z0: z, z1: z, y: SKY + 0.9, sky: true });
      z += 2.2;
      if (++k % 6 === 0) l = clamp(l + (l === 0 ? 1 : l === 2 ? -1 : (k % 12 ? 1 : -1)), 0, 2);
    }
    st.ev.push({ type: 'rush' });
  }
  function pickup(st, it, d) {
    if (it.z0 > d + 1.2 || it.z0 < d - 1.2) return;
    if (Math.abs(st.x - laneX(it.lane)) > 1.05) return;
    var mid = st.y + (st.slide > 0 ? 0.45 : 0.9);
    if (Math.abs(mid - it.y) > 1.2) return;
    it.gone = true;
    if (it.k === 'coin') {
      st.coins++; st.combo++; st.bestCombo = Math.max(st.bestCombo, st.combo);
      var m = RR.mult(st.combo);
      st.pts += m;
      fill(st, 1);
      st.ev.push({ type: 'coin', combo: st.combo, mult: m, sky: !!it.sky, lane: it.lane, z: it.z0, y: it.y });
    } else if (it.k === 'ticket') {
      st.tickets++; st.pts += 10 * RR.mult(st.combo); fill(st, 5);
      st.ev.push({ type: 'ticket', n: st.tickets, lane: it.lane, z: it.z0 });
    } else if (it.k === 'shield') {
      if (!st.shield) { st.shield = true; st.ev.push({ type: 'shield' }); }
    }
  }
  // Trains: the front (a bump unless on the roof), the side (moving into its lane), the roof.
  function train(st, it, d0, d, top) {
    if (it.move && it.started == null && d >= it.trig) { it.started = st.t; st.ev.push({ type: 'horn', lane: it.lane }); }
    var off = RR.trainZ(it, st.t), z0 = it.z0 - off, z1 = it.z1 - off, dx = Math.abs(st.x - laneX(it.lane));
    if (!it.seen && z0 <= d + 0.4 && st.rush <= 0) { it.seen = true; if (z0 > d0 - 1) passed(st, it, dx < HIT_X); }
    if (z1 < d - 1 || z0 > d + 1 || st.rush > 0 || it.gone) return false;
    if (dx >= HIT_X + 0.1) return false;
    if (st.y >= TRAIN_H - 0.35) return false;
    // on the ramp's lane, climbing: no bump
    if (it.ramp && dx < 0.5 && d < z0 + 0.6 && st.y >= TRAIN_H - 0.6) return false;
    return bump(st, it);
  }
  // A bump: on a route the runner trips (a crate or a barrier is knocked over, a train's front
  // throws the runner up onto its roof, its side back to the lane it came from); in the endless
  // run a shield saves one, otherwise the run is over.
  function bump(st, it) {
    if (st.god || st.ghost > 0) return false;
    if (it.k !== 'train') it.gone = true;
    st.combo = 0;
    var ev = { type: 'bump', k: it.k, lane: it.lane, x: st.x, y: st.y, z: st.dist };
    if (st.endless && !st.shield) {
      st.hits++;
      st.ev.push(ev);
      st.over = true;
      st.ev.push({ type: 'over', score: RR.score(st), dist: Math.floor(st.dist) });
      return true;
    }
    if (st.endless) { st.shield = false; ev.saved = true; }
    else st.hits++;
    st.ghost = GHOST; st.trip = 0.6; st.speed *= 0.5;
    st.slide = 0;
    if (it.k === 'train') {
      if (st.lane === it.lane && Math.abs(st.x - laneX(it.lane)) > 0.35 && st.from !== st.lane) {
        // into its side: back to the lane the runner came from
        st.lane = st.from; st.laneT = 9; ev.side = true;
      } else {
        // into its front: a tumble up onto the roof
        st.air = true; st.vy = 14; ev.roof = true;
      }
    }
    st.ev.push(ev);
    return false;
  }

  /* ------------------------------------------------------------ saves */
  RR.SKINS = [{ id: 'orange', need: 0, shirt: 0xff7a1a, cap: 0xe53935 }, { id: 'blue', need: 4, shirt: 0x3d8bff, cap: 0xffd23f },
    { id: 'green', need: 10, shirt: 0x2ecc71, cap: 0x1c1a3a }, { id: 'pink', need: 18, shirt: 0xff5d9e, cap: 0xffffff },
    { id: 'purple', need: 26, shirt: 0x9b5de5, cap: 0x00f5d4 }, { id: 'gold', need: 34, shirt: 0xffd23f, cap: 0xff5d5d },
    { id: 'night', need: 42, shirt: 0x1c1a3a, cap: 0x4dd2ff }];
  function blank() { var a = []; for (var i = 0; i < RR.COUNT; i++) a.push(0); return a; }
  // v3 has 15 routes; v2 had 12 in the same order, so its stars and tickets carry over. The
  // first game kept only coins and whether its tutorial was done.
  RR.loadSave = function (raw) {
    var s = { v: 3, stars: blank(), tickets: blank(), best: 0, coins: 0, skin: 'orange', coach: false };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.coins === 'number' && raw.coins >= 0 && raw.coins < 1e9) s.coins = Math.floor(raw.coins);
    if (raw.v !== 2 && raw.v !== 3) { if (raw.tutorialDone || raw.tut) s.coach = true; return s; }
    for (var i = 0; i < RR.COUNT; i++) {
      var v = raw.stars && raw.stars[i], k = raw.tickets && raw.tickets[i];
      if (typeof v === 'number' && v >= 0 && v <= 3) s.stars[i] = Math.floor(v);
      if (typeof k === 'number' && k >= 0 && k <= 3) s.tickets[i] = Math.floor(k);
    }
    if (typeof raw.best === 'number' && raw.best >= 0 && raw.best < 1e7) s.best = Math.floor(raw.best);
    if (raw.coach === true) s.coach = true;
    var tot = RR.totalStars(s);
    if (RR.SKINS.some(function (k) { return k.id === raw.skin && k.need <= tot; })) s.skin = raw.skin;
    return s;
  };
  RR.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  RR.unlocked = function (s) { var k = 0; for (var i = 0; i < RR.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(RR.COUNT - 1, k); };
  RR.endlessOpen = function (s) { return s.stars[RR.PER - 1] > 0 || s.best > 0; };
  RR.record = function (s, idx, res) {
    var before = RR.unlocked(s), tot = RR.totalStars(s), open = RR.endlessOpen(s), out = { newStars: 0, opened: -1, skin: null, endless: false };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    s.tickets[idx] = Math.max(s.tickets[idx], res.tickets || 0);
    s.coins += res.coins || 0;
    var now = RR.totalStars(s);
    RR.SKINS.forEach(function (k) { if (k.need > tot && k.need <= now) out.skin = k.id; });
    if (RR.unlocked(s) > before) out.opened = RR.unlocked(s);
    if (!open && RR.endlessOpen(s)) out.endless = true;
    return out;
  };
  RR.recordEndless = function (s, score, coins) {
    var best = Math.floor(score) > s.best;
    if (best) s.best = Math.floor(score);
    s.coins += coins || 0;
    return { newBest: best };
  };

  if (typeof module === 'object' && module.exports) module.exports = RR;
})(typeof globalThis !== 'undefined' ? globalThis : this);

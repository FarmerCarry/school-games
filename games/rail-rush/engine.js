/* عدّاء السكة — the pure rules (no DOM, no THREE, no Kit; seeded, so a route is the same every
 * time). Three lanes of track; the runner moves at a speed that grows along the route. Jump
 * over barriers, slide under bars, change lane round blocks and trains (or run up a ramp onto
 * a train's roof), mind the trains that come the other way. A hit costs one of three hearts,
 * never the whole run, and the runner steps aside to a free lane. Routes end at a station;
 * the endless run ends when the hearts are gone. Exposes window.RR (and module.exports). */
(function (root) {
  'use strict';
  var RR = root.RR = root.RR || {};
  var LANE = 2.3, G = 27, JUMP = 9.4, SLIDE = 0.62, CAR = 10, TRAIN_H = 2.9, RAMP = 7, BAR_Y = 1.3, HEARTS = 3;
  RR.LANE = LANE; RR.CAR = CAR; RR.TRAIN_H = TRAIN_H; RR.RAMP = RAMP; RR.BAR_Y = BAR_Y; RR.HEARTS = HEARTS; RR.G = G; RR.JUMP = JUMP;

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
  RR.laneX = function (l) { return l * LANE; };

  /* ------------------------------------------------------------ towns and routes */
  // kinds: what can stand on the track. len in metres; speed from start to end in m/s; gap
  // between rows from start to end.
  function R(len, speed, gap, kinds, extra) {
    var o = { len: len, speed: speed, gap: gap, kinds: kinds, power: [] };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  RR.TOWNS = [
    { name: 'الحيّ', sky: 0x8fd3ff, fog: 0xcfeeff, ground: 0x7ccf5a, side: [0xff8a5c, 0x5cc8ff, 0xffd166, 0x9b8cff, 0x6ee7a8], night: false,
      routes: [R(340, [8.2, 9.4], [26, 20], ['barrier', 'block']), R(440, [8.6, 10.2], [24, 18], ['barrier', 'block', 'train']), R(520, [9, 10.8], [23, 17], ['barrier', 'block', 'train', 'bar'])] },
    { name: 'الميناء', sky: 0xffb38a, fog: 0xffe2c8, ground: 0xe8d29a, side: [0x3d8bff, 0xff5d5d, 0xffffff, 0x2ec4b6, 0xffb703], night: false,
      routes: [R(560, [9.2, 11], [23, 17], ['barrier', 'bar', 'train', 'ramp']), R(620, [9.5, 11.4], [22, 16], ['barrier', 'bar', 'block', 'train', 'ramp'], { power: ['magnet'] }),
        R(680, [9.8, 11.8], [21, 15], ['barrier', 'bar', 'train', 'ramp', 'wall'], { power: ['magnet'] })] },
    { name: 'الجبل', sky: 0x9fe3c9, fog: 0xdff7ee, ground: 0x5fb85a, side: [0x8d6e63, 0xa1887f, 0x6d9e5b, 0xc5a880, 0x7cb342], night: false, hills: true,
      routes: [R(640, [9.6, 11.6], [23, 17], ['barrier', 'block', 'train', 'oncoming']), R(700, [10, 12], [22, 16], ['barrier', 'bar', 'train', 'ramp', 'oncoming'], { power: ['shield'] }),
        R(760, [10.2, 12.4], [21, 15], ['barrier', 'bar', 'block', 'train', 'ramp', 'oncoming', 'wall'], { power: ['magnet', 'shield'] })] },
    { name: 'المدينة الكبيرة', sky: 0x23204d, fog: 0x3b3570, ground: 0x3c3f58, side: [0xff4d9d, 0x4dd2ff, 0xffe14d, 0x9d7bff, 0x4dffb5], night: true,
      routes: [R(760, [10.6, 12.8], [21, 15], ['barrier', 'bar', 'block', 'train', 'ramp', 'oncoming'], { power: ['magnet', 'shield'] }),
        R(840, [11, 13.4], [20, 14], ['barrier', 'bar', 'block', 'train', 'ramp', 'oncoming', 'wall'], { power: ['magnet', 'shield'] }),
        R(920, [11.4, 14], [19, 13.5], ['barrier', 'bar', 'block', 'train', 'ramp', 'oncoming', 'wall'], { power: ['magnet', 'shield'] })] }
  ];
  RR.PER = 3;
  RR.ROUTES = [];
  RR.TOWNS.forEach(function (t, ti) { t.routes.forEach(function (r) { r.town = ti; RR.ROUTES.push(r); }); });
  RR.COUNT = RR.ROUTES.length;
  // The endless run: everything, faster and denser as it goes, until the hearts are gone.
  RR.ENDLESS = R(0, [9, 16], [24, 12.5], ['barrier', 'bar', 'block', 'train', 'ramp', 'oncoming', 'wall'], { power: ['magnet', 'shield'], town: 0, ramp: 1500 });

  /* ------------------------------------------------------------ building a route */
  // Items: {k: kind, lane, z0, z1} plus: coins {y}, trains {cars, move}, ramps (z0..z1 rising).
  function Builder(def, dial, seed) {
    this.def = def; this.dial = dial; this.rand = rng(seed); this.items = []; this.z = 46; this.n = 0; this.tickets = 0;
  }
  Builder.prototype.add = function (o) { this.items.push(o); return o; };
  Builder.prototype.coins = function (lane, z0, n, step, ys) {
    for (var i = 0; i < n; i++) this.add({ k: 'coin', lane: lane, z0: z0 + i * step, z1: z0 + i * step, y: ys ? ys(i) : 0.9 });
  };
  Builder.prototype.pick = function (arr) { return arr[Math.floor(this.rand() * arr.length)]; };
  Builder.prototype.lanes = function (n) {
    var all = [-1, 0, 1];
    for (var i = all.length - 1; i > 0; i--) { var j = Math.floor(this.rand() * (i + 1)), t = all[i]; all[i] = all[j]; all[j] = t; }
    return all.slice(0, n);
  };
  // One row of obstacles at z; returns how long it is.
  Builder.prototype.row = function (z, p) {
    var def = this.def, kinds = def.kinds, r = this.rand, self = this;
    var k = this.pick(kinds);
    if (k === 'ramp') k = 'train';
    var ticket = this.tickets < 3 && p > [0.28, 0.58, 0.84][this.tickets];
    var len = 1, free = [-1, 0, 1], used = [];
    function take(l) { used.push(l); free.splice(free.indexOf(l), 1); }
    if (k === 'barrier') {
      var nb = p > 0.5 && r() < 0.35 ? 3 : r() < 0.5 ? 1 : 2;
      this.lanes(nb).forEach(function (l) { self.add({ k: 'barrier', lane: l, z0: z, z1: z + 0.5 }); take(l); });
      // an arc of coins over one barrier
      var arc = used[0];
      this.coins(arc, z - 4, 5, 2, function (i) { return 0.9 + Math.sin(i / 4 * Math.PI) * 1.2; });
      if (ticket) { this.add({ k: 'ticket', lane: arc, z0: z + 0.2, z1: z + 0.2, y: 2.2 }); this.tickets++; }
    } else if (k === 'bar') {
      var nr = r() < 0.4 ? 3 : r() < 0.5 ? 1 : 2;
      this.lanes(nr).forEach(function (l) { self.add({ k: 'bar', lane: l, z0: z, z1: z + 0.5 }); take(l); });
      this.coins(used[0], z - 3, 4, 2, function () { return 0.45; });
      if (ticket) { this.add({ k: 'ticket', lane: used[0], z0: z + 0.2, z1: z + 0.2, y: 0.5 }); this.tickets++; }
    } else if (k === 'block') {
      this.lanes(r() < 0.55 ? 1 : 2).forEach(function (l) { self.add({ k: 'block', lane: l, z0: z, z1: z + 0.8 }); take(l); });
      this.coins(free[0], z - 6, 5, 2.2);
      if (ticket) { this.add({ k: 'ticket', lane: free[free.length - 1], z0: z + 0.4, z1: z + 0.4, y: 1 }); this.tickets++; }
    } else if (k === 'train' || k === 'wall') {
      var wall = k === 'wall' || (kinds.indexOf('wall') >= 0 && r() < 0.25);
      var cars = 1 + (r() < 0.5 ? 1 : 0) + (p > 0.6 && r() < 0.3 ? 1 : 0), tl = this.lanes(wall ? 2 : 1);
      var ramp = kinds.indexOf('ramp') >= 0 && r() < 0.6;
      tl.forEach(function (l, i) {
        var c = i === 0 ? cars : Math.max(1, cars - 1 + (r() < 0.5 ? 1 : 0));
        self.add({ k: 'train', lane: l, z0: z, z1: z + c * CAR, cars: c, move: 0 });
        take(l);
      });
      len = cars * CAR;
      if (ramp) {
        var rl = tl[0];
        this.add({ k: 'ramp', lane: rl, z0: z - RAMP, z1: z });
        this.coins(rl, z + 1, Math.floor(cars * CAR / 2.2), 2.2, function () { return TRAIN_H + 0.9; });
        if (ticket) { this.add({ k: 'ticket', lane: rl, z0: z + cars * CAR - 2, z1: z + cars * CAR - 2, y: TRAIN_H + 1.2 }); this.tickets++; ticket = false; }
      }
      if (free.length) this.coins(free[0], z, Math.floor(len / 2.5), 2.5);
      if (ticket && free.length) { this.add({ k: 'ticket', lane: free[0], z0: z + len / 2, z1: z + len / 2, y: 1 }); this.tickets++; }
    } else if (k === 'oncoming') {
      var ol = this.lanes(1)[0];
      // it waits at z and starts rolling towards the runner when the runner is 70 m away
      this.add({ k: 'train', lane: ol, z0: z + 20, z1: z + 20 + 2 * CAR, cars: 2, move: 6.5 });
      take(ol);
      this.coins(free[0], z - 4, 8, 2.5);
      len = 26;
      if (ticket) { this.add({ k: 'ticket', lane: free[free.length - 1], z0: z + 6, z1: z + 6, y: 1 }); this.tickets++; }
    }
    // power-ups now and then in a free lane
    if (def.power.length && free.length && r() < 0.12) this.add({ k: this.pick(def.power), lane: free[0], z0: z + len + 6, z1: z + len + 6, y: 1 });
    return len;
  };
  RR.build = function (def, dial, seed, upTo) {
    var b = new Builder(def, clamp(dial == null ? 0.3 : dial, 0, 1), seed || 1);
    RR.extend(b, upTo || def.len || 600);
    // every route holds three golden tickets: any the rows missed wait in a free lane near the end
    for (var z = def.len - 26; def.len && b.tickets < 3 && z > def.len * 0.6; z -= 7) {
      var lanes = b.lanes(3);
      for (var j = 0; j < 3; j++) {
        var l = lanes[j], clear = b.items.every(function (it) { return it.lane !== l || it.k === 'coin' || it.z1 < z - 6 || it.z0 > z + 3; });
        if (clear) { b.add({ k: 'ticket', lane: l, z0: z, z1: z, y: 1 }); b.tickets++; break; }
      }
    }
    b.items.sort(function (a, c) { return a.z0 - c.z0; });
    return b;
  };
  // Builds rows on until z = upTo (the endless run keeps extending its builder).
  RR.extend = function (b, upTo) {
    var def = b.def, len = def.len, ramp = def.ramp || len;
    while (b.z < upTo - (len ? 40 : 0)) {
      var p = clamp(b.z / ramp, 0, 1), dense = lerp(1.12, 0.88, b.dial);
      var used = b.row(b.z, len ? p : Math.min(1, p));
      b.n++;
      b.z += used + lerp(def.gap[0], def.gap[1], p) * dense * (0.9 + b.rand() * 0.25);
    }
    b.items.sort(function (a, c) { return a.z0 - c.z0; });
  };

  /* ------------------------------------------------------------ a run */
  RR.create = function (def, dial, seed) {
    var d = clamp(dial == null ? 0.3 : dial, 0, 1);
    var b = RR.build(def, d, seed, def.len ? def.len : 400);
    return {
      def: def, dial: d, b: b, items: b.items, len: def.len, endless: !def.len,
      dist: 0, t: 0, speed: def.speed[0], slow: 0,
      lane: 0, x: 0, y: 0, vy: 0, ground: 0, slide: 0, air: false,
      hearts: HEARTS, hits: 0, inv: 0, coins: 0, tickets: 0, ticketsAll: def.len ? b.tickets : 0, magnet: 0, shield: 0,
      done: false, over: false, god: false, ev: [], next: 0
    };
  };
  RR.speedFactor = function (st) { return lerp(0.9, 1.1, st.dial); };
  function targetSpeed(st) {
    var p = st.len ? clamp(st.dist / st.len, 0, 1) : clamp(st.dist / (st.def.ramp || 1500), 0, 1);
    return lerp(st.def.speed[0], st.def.speed[1], p) * RR.speedFactor(st);
  }
  // What the runner stands on in lane l at distance z: a ramp, a train roof, or the track.
  function groundAt(st, l, z) {
    var g = 0;
    for (var i = st.next; i < st.items.length; i++) {
      var it = st.items[i];
      if (it.z0 > z + 1) break;
      if (it.lane !== l || it.gone) continue;
      if (it.k === 'ramp' && z >= it.z0 && z <= it.z1) g = Math.max(g, (z - it.z0) / RAMP * TRAIN_H);
      else if (it.k === 'train' && !it.move && z >= it.z0 && z <= it.z1) g = Math.max(g, TRAIN_H);
    }
    return g;
  }
  RR.groundAt = groundAt;
  function laneOf(x) { return Math.round(x / LANE); }
  // A lane is blocked sideways where a train or a block stands beside the runner.
  function blockedSide(st, l, z) {
    for (var i = st.next; i < st.items.length; i++) {
      var it = st.items[i];
      if (it.z0 > z + 0.6) break;
      if (it.lane !== l || it.gone) continue;
      if ((it.k === 'train' || it.k === 'block') && z > it.z0 - 0.6 && z < it.z1 + 0.4) {
        if (it.k === 'train' && st.y >= TRAIN_H - 0.25) continue;
        if (it.k === 'block' && st.y >= 2.4) continue;
        return true;
      }
    }
    return false;
  }
  RR.move = function (st, dir) {
    if (st.done || st.over) return false;
    var to = clamp(st.lane + dir, -1, 1);
    if (to === st.lane) { st.ev.push({ type: 'edge', dir: dir }); return false; }
    if (blockedSide(st, to, st.dist)) { st.ev.push({ type: 'bump', dir: dir }); return false; }
    st.lane = to;
    st.ev.push({ type: 'lane', lane: to });
    return true;
  };
  RR.jump = function (st) {
    if (st.done || st.over || st.air) return false;
    st.vy = JUMP; st.air = true; st.slide = 0;
    st.ev.push({ type: 'jump' });
    return true;
  };
  RR.duck = function (st) {
    if (st.done || st.over) return false;
    if (st.air) { st.vy = Math.min(st.vy, -16); st.slideOnLand = true; return true; }
    st.slide = SLIDE;
    st.ev.push({ type: 'slide' });
    return true;
  };

  RR.step = function (st, dt) {
    if (st.done || st.over) return;
    st.t += dt;
    var want = targetSpeed(st);
    if (st.slow > 0) { st.slow -= dt; want *= 0.55; }
    st.speed += (want - st.speed) * Math.min(1, dt * 2.5);
    var z0 = st.dist;
    st.dist += st.speed * dt;
    // the endless track keeps building ahead
    if (st.endless && st.b.z < st.dist + 260) { RR.extend(st.b, st.dist + 400); st.items = st.b.items; }
    while (st.next < st.items.length && st.items[st.next].z1 < st.dist - 30) st.next++;
    // sideways
    var tx = st.lane * LANE;
    st.x += clamp(tx - st.x, -15 * dt, 15 * dt);
    // up and down
    var l = laneOf(st.x), g = groundAt(st, l, st.dist);
    if (st.y > g + 0.001 || st.vy > 0) {
      st.vy -= G * dt; st.y += st.vy * dt; st.air = true;
      if (st.y <= g) { st.y = g; st.vy = 0; st.air = false; st.ev.push({ type: 'land' }); if (st.slideOnLand) { st.slideOnLand = false; st.slide = SLIDE; st.ev.push({ type: 'slide' }); } }
    } else { st.y = g; st.vy = 0; st.air = false; }
    if (st.slide > 0) st.slide -= dt;
    if (st.inv > 0) st.inv -= dt;
    if (st.magnet > 0) st.magnet -= dt;
    // trains that come the other way
    for (var i = st.next; i < st.items.length; i++) {
      var it = st.items[i];
      if (it.z0 > st.dist + 120) break;
      if (it.move && it.z0 - st.dist < 70) { it.rolling = true; }
      if (it.rolling && !it.gone) { it.z0 -= it.move * dt; it.z1 -= it.move * dt; }
    }
    collide(st, z0);
    if (st.len && st.dist >= st.len) finish(st);
  };
  function hit(st, it) {
    if (st.inv > 0 || st.god) return;
    if (st.shield > 0) { st.shield = 0; st.inv = 1; st.ev.push({ type: 'shield', k: it.k }); return; }
    st.hearts--; st.hits++; st.inv = 1.6; st.slow = 0.8;
    // step aside to a free lane after running into something big
    var aside = 0;
    if (it.k === 'train' || it.k === 'block') {
      var order = st.lane === 0 ? [-1, 1] : [0, -st.lane];
      for (var o = 0; o < order.length; o++) if (!blockedSide(st, order[o], st.dist + 1.5)) { aside = order[o] - st.lane; st.lane = order[o]; break; }
    }
    st.ev.push({ type: 'hit', k: it.k, hearts: st.hearts, aside: aside });
    if (st.hearts <= 0) { st.over = true; st.ev.push({ type: 'over', dist: st.dist, coins: st.coins }); }
  }
  function collide(st, zPrev) {
    var z = st.dist, l = laneOf(st.x), top = st.y + (st.slide > 0 ? 0.85 : 1.75);
    for (var i = st.next; i < st.items.length; i++) {
      var it = st.items[i];
      if (it.z0 > z + 4) break;
      if (it.gone) continue;
      var pick = it.k === 'coin' || it.k === 'ticket' || it.k === 'magnet' || it.k === 'shield' || it.k === 'heart';
      if (pick) {
        var near = st.magnet > 0 && it.k === 'coin' ? (Math.abs(it.z0 - z) < 3 && Math.abs(it.lane * LANE - st.x) < LANE * 1.6) :
          Math.abs(it.lane * LANE - st.x) < 0.9 && Math.abs(it.z0 - z) < 0.9 && it.y > st.y - 0.5 && it.y < top + 0.6;
        if (near) take(st, it);
        continue;
      }
      if (it.lane !== l) continue;
      // crossed into this item since the last step (or standing in it)?
      if (!(z >= it.z0 - 0.3 && zPrev <= it.z1 + 0.3)) continue;
      if (it.k === 'barrier') { if (st.y < 1.0) hit(st, it); }
      else if (it.k === 'bar') { if (top > BAR_Y && st.y < BAR_Y + 0.5) hit(st, it); }
      else if (it.k === 'block') { if (st.y < 2.3) hit(st, it); }
      else if (it.k === 'train') {
        // the front of a train (a roof is ground, see groundAt); a rolling train always hits
        if (it.rolling ? st.y < TRAIN_H : (zPrev <= it.z0 + 0.4 && st.y < TRAIN_H - 0.3)) hit(st, it);
      }
    }
  }
  function take(st, it) {
    it.gone = true;
    if (it.k === 'coin') { st.coins++; st.ev.push({ type: 'coin', n: st.coins }); }
    else if (it.k === 'ticket') { st.tickets++; st.ev.push({ type: 'ticket', n: st.tickets }); }
    else if (it.k === 'magnet') { st.magnet = 8; st.ev.push({ type: 'power', k: 'magnet' }); }
    else if (it.k === 'shield') { st.shield = 1; st.ev.push({ type: 'power', k: 'shield' }); }
    else if (it.k === 'heart') { st.hearts = Math.min(HEARTS, st.hearts + 1); st.ev.push({ type: 'heart', hearts: st.hearts }); }
  }
  function finish(st) {
    st.done = true;
    st.ev.push({ type: 'finish', stars: RR.stars(st), coins: st.coins, tickets: st.tickets, hits: st.hits, time: st.t });
  }
  // A star for reaching the station, one for at most one bump, one for all three golden tickets.
  RR.stars = function (st) { return 1 + (st.hits <= 1 ? 1 : 0) + (st.tickets >= 3 ? 1 : 0); };

  /* ------------------------------------------------------------ saves */
  RR.SKINS = [{ id: 'orange', need: 0, shirt: 0xff7a1a, cap: 0xe53935 }, { id: 'blue', need: 4, shirt: 0x3d8bff, cap: 0xffd23f },
    { id: 'green', need: 10, shirt: 0x2ecc71, cap: 0x1c1a3a }, { id: 'pink', need: 18, shirt: 0xff5d9e, cap: 0xffffff },
    { id: 'purple', need: 26, shirt: 0x9b5de5, cap: 0x00f5d4 }, { id: 'gold', need: 34, shirt: 0xffd23f, cap: 0xff5d5d }];
  function blank() { var a = []; for (var i = 0; i < RR.COUNT; i++) a.push(0); return a; }
  RR.loadSave = function (raw) {
    var s = { v: 2, stars: blank(), tickets: blank(), best: 0, coins: 0, skin: 'orange', coach: false };
    if (!raw || typeof raw !== 'object' || raw.v !== 2) {
      // the old game kept coins and a best score; keep them
      if (raw && typeof raw === 'object') {
        if (typeof raw.coins === 'number' && raw.coins >= 0 && raw.coins < 1e9) s.coins = Math.floor(raw.coins);
        if (raw.tutorialDone || raw.tut) s.coach = true;
      }
      return s;
    }
    for (var i = 0; i < RR.COUNT; i++) {
      var v = raw.stars && raw.stars[i], k = raw.tickets && raw.tickets[i];
      if (typeof v === 'number' && v >= 0 && v <= 3) s.stars[i] = Math.floor(v);
      if (typeof k === 'number' && k >= 0 && k <= 3) s.tickets[i] = Math.floor(k);
    }
    if (typeof raw.best === 'number' && raw.best >= 0 && raw.best < 1e7) s.best = Math.floor(raw.best);
    if (typeof raw.coins === 'number' && raw.coins >= 0 && raw.coins < 1e9) s.coins = Math.floor(raw.coins);
    if (raw.coach === true) s.coach = true;
    var tot = RR.totalStars(s);
    if (RR.SKINS.some(function (k) { return k.id === raw.skin && k.need <= tot; })) s.skin = raw.skin;
    return s;
  };
  RR.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  RR.unlocked = function (s) { var k = 0; for (var i = 0; i < RR.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(RR.COUNT - 1, k); };
  RR.endlessOpen = function (s) { return s.stars[RR.PER - 1] > 0 || s.best > 0; };
  RR.record = function (s, idx, res) {
    var before = RR.unlocked(s), tot = RR.totalStars(s), out = { newStars: 0, opened: -1, skin: null };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    s.tickets[idx] = Math.max(s.tickets[idx], res.tickets || 0);
    s.coins += res.coins || 0;
    var now = RR.totalStars(s);
    RR.SKINS.forEach(function (k) { if (k.need > tot && k.need <= now) out.skin = k.id; });
    if (RR.unlocked(s) > before) out.opened = RR.unlocked(s);
    return out;
  };
  RR.recordEndless = function (s, dist, coins) {
    var best = Math.floor(dist) > s.best;
    if (best) s.best = Math.floor(dist);
    s.coins += coins || 0;
    return { newBest: best };
  };

  if (typeof module === 'object' && module.exports) module.exports = RR;
})(typeof window !== 'undefined' ? window : this);

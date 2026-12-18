/* ملك الانزلاق — the rules: a zig-zag road in the sky, a toy car that drifts round the corners
 * on one button (hold = turn up-right, let go = turn up-left), coins and gems, boost arrows,
 * ramps over gaps, perfect corners, turbo and the fall. Pure: no DOM, no Kit, no sound; the UI
 * (game.js) reads w.ev after every step. Seeded, so a test can replay a run exactly.
 *
 * World: a flat plane (x, y) with z up. Direction 0 runs along -x (up-left on screen, button
 * released) and direction 1 along -y (up-right on screen, button held). */
(function (root) {
  'use strict';
  var DK = {};
  var PI = Math.PI, abs = Math.abs, min = Math.min, max = Math.max, flr = Math.floor, sin = Math.sin, cos = Math.cos;

  DK.TURN_R = 0.9;      // the car turns at speed / TURN_R rad/s
  DK.GRIP = 0.8;        // its sliding direction catches up with its nose over this distance
  DK.ZONE_LEN = 240;    // road distance per sky zone
  DK.TURBO_S = 4;
  var ANG = DK.ANG = [PI, -PI / 2];
  var DX = [-1, 0], DY = [0, -1], LX = [0, 1], LY = [-1, 0];
  DK.DX = DX; DK.DY = DY; DK.LX = LX; DK.LY = LY;

  function wrap(a) { while (a > PI) a -= PI * 2; while (a < -PI) a += PI * 2; return a; }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  DK.wrap = wrap; DK.clamp = clamp;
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

  DK.ZONES = [
    { name: 'صباح مشمس', sky: ['#5ec4ff', '#d4f1ff'], top: '#fff6e8', top2: '#fde6cf', side: '#ff8fb8', edge: '#ff4f8f' },
    { name: 'غروب الحلوى', sky: ['#ff9a6b', '#ffd6a0'], top: '#fff0f7', top2: '#ffd9ec', side: '#b46bff', edge: '#ff5fb0' },
    { name: 'ليل النجوم', sky: ['#14164a', '#3b3a8f'], top: '#d8e4ff', top2: '#b9c9ff', side: '#4c5bd6', edge: '#ffe24d' },
    { name: 'جزر النعناع', sky: ['#3fd6c0', '#c8fff1'], top: '#f4fff9', top2: '#d4f7e6', side: '#28b38f', edge: '#ff8a3d' },
    { name: 'الفضاء الملوّن', sky: ['#1a0838', '#5a1f8f'], top: '#ffe9ff', top2: '#f4c8ff', side: '#ff4fd8', edge: '#38f0ff' }
  ];
  DK.zoneOf = function (d) { return flr(d / DK.ZONE_LEN); };
  DK.zoneLook = function (z) { return DK.ZONES[z % DK.ZONES.length]; };

  // How the road feels at road distance d, for a dial 0 (gentle) .. 1 (sharp) from Kit.dda.
  DK.params = function (d, dial) {
    var k = 1 - Math.exp(-d / 1000), kw = 1 - Math.exp(-d / 800);
    return {
      speed: lerp(6.3, 7.1, dial) + 4.6 * k,
      width: lerp(3.95, 3.45, dial) - 1.1 * kw,
      margin: lerp(0.32, 0.18, dial),
      segMin: 5.2 - 1.9 * k,
      segMax: 11.5 - 4.5 * k,
      ramp: d > 70 ? min(0.24, 0.12 + d / 7000) : 0,
      pad: d > 40 ? 0.22 : 0,
      quick: d > 130 ? min(0.33, 0.08 + d / 4000) : 0
    };
  };

  /* ------------------------------------------------------------ the road */
  function Road(seed, dial) {
    this.R = rng(seed || 1); this.dial = dial;
    this.segs = []; this.base = 0; this.lastRamp = -9; this.items = [];
    this.add(); this.add();
  }
  DK.Road = Road;
  Road.prototype.get = function (i) { return this.segs[i - this.base]; };
  Road.prototype.last = function () { return this.segs[this.segs.length - 1]; };
  Road.prototype.point = function (seg, s, l) { return { x: seg.sx + DX[seg.dir] * s + LX[seg.dir] * l, y: seg.sy + DY[seg.dir] * s + LY[seg.dir] * l }; };
  Road.prototype.add = function () {
    var r = this.R, prev = this.last(), i = prev ? prev.i + 1 : 0, d0 = prev ? prev.d0 + prev.len : 0;
    var p = DK.params(d0, this.dial), dir = prev ? 1 - prev.dir : 0, w = p.width, len;
    if (i === 0) len = 15;
    else if (i < 5) len = 9.5 - i * 0.5;            // the first corners are long and calm
    else if (r() < p.quick) len = p.segMin * (0.74 + r() * 0.1);
    else len = p.segMin + (p.segMax - p.segMin) * r();
    if (i < 5) w = max(w, 3.9);
    len = max(len, w * 0.5 + (prev ? prev.w * 0.5 : 0) + 1.6);
    var seg = { i: i, dir: dir, sx: prev ? prev.ex : 0, sy: prev ? prev.ey : 0, len: len, w: w, d0: d0,
      ext0: prev ? prev.w * 0.5 : 2.5, ext1: w * 0.5, gap: null, zone: DK.zoneOf(d0) };
    if (i > 6 && i - this.lastRamp >= 4 && p.ramp && r() < p.ramp) {
      this.lastRamp = i;
      seg.len = len = max(len, 13.5);
      var a = seg.ext0 + 4.6, g = 2.5 + r() * 0.8;
      seg.gap = { a: a, b: a + g, ramp: 1.5, h: 0.42 };
    }
    seg.ex = seg.sx + DX[dir] * len; seg.ey = seg.sy + DY[dir] * len;
    if (prev) prev.ext1 = w * 0.5;
    this.segs.push(seg);
    this.place(seg, p);
    if (seg.zone > 0 && prev && prev.zone !== seg.zone) {
      var s = clamp(seg.zone * DK.ZONE_LEN - d0, seg.ext0 + 0.8, max(seg.ext0 + 0.8, len - seg.w));
      if (seg.gap && s > seg.gap.a - 2) s = seg.ext0 + 0.8;
      var gp = this.point(seg, s, 0);
      this.items.push({ kind: 'gate', seg: i, s: s, x: gp.x, y: gp.y, z: 0, dir: dir, w: w, zone: seg.zone, taken: false });
    }
    return seg;
  };
  Road.prototype.place = function (seg, p) {
    var r = this.R, self = this;
    if (seg.i < 2) return;
    function add(s, l, z, kind) { var pt = self.point(seg, s, l); self.items.push({ kind: kind, seg: seg.i, s: s, l: l, x: pt.x, y: pt.y, z: z, taken: false, t: r() * 6 }); }
    if (seg.gap) {
      // an arc of coins over the gap along the jump
      var g = seg.gap, D = g.b + 1.6 - g.a;
      for (var k = 1; k <= 5; k++) add(g.a + D * k / 6, 0, DK.jumpZ(D * k / 6, D, g.h) + 0.35, k === 3 ? 'gem' : 'coin');
      return;
    }
    var f0 = seg.ext0 + 1.2, f1 = seg.len - seg.ext1 - 0.6, room = f1 - f0;
    if (room < 2) return;
    var roll = r();
    if (roll < p.pad && room > 3) { add(f0 + room * 0.35, 0, 0, 'pad'); return; }
    if (roll < 0.5) {
      var n = min(5, flr(room / 1.1)), lat = r() < 0.35 ? (r() < 0.5 ? -1 : 1) * (seg.w * 0.5 - 0.6) : 0;
      var st = f0 + (room - (n - 1) * 1.1) * 0.5;
      for (var j = 0; j < n; j++) add(st + j * 1.1, lat, 0.45, 'coin');
    } else if (roll < 0.58 && seg.i > 8) {
      add(f0 + room * (0.3 + r() * 0.4), (r() < 0.5 ? -1 : 1) * (seg.w * 0.5 - 0.5), 0.5, 'gem');   // risky gem by the edge
    }
  };
  Road.prototype.ensure = function (cur) {
    while (this.last().i < cur + 30) this.add();
    var keep = cur - 9;
    if (keep > this.base + 8) {
      this.segs.splice(0, keep - this.base);
      this.base = keep;
      var b = this.base;
      this.items = this.items.filter(function (c) { return c.seg >= b; });
    }
  };
  // a point at road distance d (for the record flag and the ghost)
  Road.prototype.pointAt = function (d) {
    for (var k = 0; k < this.segs.length; k++) {
      var sg = this.segs[k];
      if (d >= sg.d0 && d < sg.d0 + sg.len) { var s = d - sg.d0; if (sg.gap && s > sg.gap.a - 0.3 && s < sg.gap.b + 0.3) s = sg.gap.b + 0.3; var pt = this.point(sg, s, 0); pt.dir = sg.dir; pt.w = sg.w; return pt; }
    }
    return null;
  };
  function along(seg, x, y) { return (x - seg.sx) * DX[seg.dir] + (y - seg.sy) * DY[seg.dir]; }
  function lateral(seg, x, y) { return (x - seg.sx) * LX[seg.dir] + (y - seg.sy) * LY[seg.dir]; }
  DK.along = along; DK.lateral = lateral;
  function inSeg(seg, x, y, m) {
    var s = along(seg, x, y), l = lateral(seg, x, y);
    if (abs(l) > seg.w * 0.5 + m) return false;
    if (s < -seg.ext0 - m || s > seg.len + seg.ext1 + m) return false;
    if (seg.gap && s > seg.gap.a + 0.05 && s < seg.gap.b - m) return false;
    return true;
  }
  DK.inSeg = inSeg;
  DK.jumpZ = function (s, D, h0) { var f = s / D; return h0 * (1 - f) + 4 * 1.35 * f * (1 - f); };

  /* ------------------------------------------------------------ a run */
  DK.create = function (seed, dial) {
    dial = clamp(dial == null ? 0.35 : dial, 0, 1);
    var w = {
      t: 0, dial: dial, road: new Road(seed, dial), ev: [],
      car: { x: 0, y: 0, z: 0, head: ANG[0], vel: ANG[0], v: 2.5, slip: 0, turning: 0, seg: 0, state: 'drive', air: null,
        progress: 0, fall: null, corner: null, hold: false },
      run: { score: 0, bonus: 0, coins: 0, gems: 0, combo: 0, maxCombo: 0, perfects: 0, corners: 0, jumps: 0, pads: 0,
        turboT: 0, turbos: 0, zone: 0, padT: 0 }
    };
    return w;
  };

  DK.step = function (w, dt, hold) {
    var car = w.car, road = w.road, run = w.run, ev = w.ev;
    w.t += dt;
    if (car.state === 'fall') {
      var f = car.fall;
      f.vz -= 26 * dt; car.z += f.vz * dt; car.x += f.vx * dt; car.y += f.vy * dt;
      f.pitch += f.vp * dt; f.roll += f.vr * dt; car.head += f.vh * dt;
      return;
    }
    car.hold = !!hold;
    var seg = road.get(car.seg), P = DK.params(seg.d0, w.dial);
    run.turboT = max(0, run.turboT - dt); run.padT = max(0, run.padT - dt);
    var target = P.speed * (run.turboT > 0 ? 1.12 : 1) + (run.padT > 0 ? 3 : 0);
    car.v += (target - car.v) * min(1, dt * (car.v < target - 1 ? 1.6 : 0.8));
    if (!car.air) {
      var tg = hold ? ANG[1] : ANG[0], dh = wrap(tg - car.head), rate = car.v / DK.TURN_R;
      var turn = clamp(dh, -rate * dt, rate * dt);
      car.head = wrap(car.head + turn);
      car.turning = turn / dt / rate;
      car.vel = wrap(car.vel + wrap(car.head - car.vel) * min(1, dt * car.v / DK.GRIP));
      car.slip = wrap(car.head - car.vel);
      // once straight, the car is nudged gently back to the middle (small mistakes forgiven)
      if (abs(car.slip) < 0.05 && abs(wrap(car.head - ANG[seg.dir])) < 0.04 && along(seg, car.x, car.y) > seg.ext0 + 0.3) {
        var lat = lateral(seg, car.x, car.y), mv = clamp(-lat * 1.3, -0.55, 0.55) * dt;
        car.x += LX[seg.dir] * mv; car.y += LY[seg.dir] * mv;
      }
    } else { car.slip *= 0.96; car.turning = 0; }
    var mx = cos(car.vel) * car.v * dt, my = sin(car.vel) * car.v * dt;
    car.x += mx; car.y += my;

    var nxt = road.get(car.seg + 1);
    if (!car.air && nxt && inSeg(nxt, car.x, car.y, 0)) {
      car.seg++; seg = nxt;
      car.corner = { seg: seg.i, done: false, minEdge: 9 };
      road.ensure(car.seg);
    }
    var s = along(seg, car.x, car.y), prog = seg.d0 + clamp(s, 0, seg.len);
    if (prog > car.progress) car.progress = prog;
    var zone = DK.zoneOf(car.progress);
    if (zone !== run.zone) { run.zone = zone; ev.push({ type: 'zone', zone: zone }); }

    // ramps and jumps
    if (car.air) {
      var a = car.air;
      a.s += Math.sqrt(mx * mx + my * my);
      if (a.s >= a.D) {
        car.air = null; car.z = 0;
        if (inSeg(seg, car.x, car.y, P.margin)) ev.push({ type: 'land' });
        else return fall(w, seg, -8);
      } else car.z = DK.jumpZ(a.s, a.D, a.h0);
    } else if (seg.gap) {
      var g = seg.gap;
      if (s > g.a - g.ramp && s < g.a) {
        car.z = g.h * (s - (g.a - g.ramp)) / g.ramp;
        var rl = lateral(seg, car.x, car.y), rm = clamp(-rl * 1.4, -0.8, 0.8) * dt;
        car.x += LX[seg.dir] * rm; car.y += LY[seg.dir] * rm;
      } else if (s >= g.a && s < g.b && abs(lateral(seg, car.x, car.y)) < seg.w * 0.5 + P.margin) {
        car.air = { s: s - g.a, D: g.b + 1.6 - g.a, h0: g.h };
        car.z = g.h; run.jumps++;
        ev.push({ type: 'jump' });
      } else car.z = 0;
    } else car.z = 0;

    pickups(w, seg);
    if (car.air) { score(w); return; }

    var on = false;
    for (var k = car.seg - 1; k <= car.seg + 2; k++) { var sg = road.get(k); if (sg && inSeg(sg, car.x, car.y, P.margin)) { on = true; break; } }
    if (!on) return fall(w, seg, 0);

    // how well each corner was taken
    var latNow = lateral(seg, car.x, car.y), edge = seg.w * 0.5 - abs(latNow), c = car.corner;
    if (c && !c.done && c.seg === seg.i) {
      if (s > seg.ext0 * 0.4) c.minEdge = min(c.minEdge, edge);
      if (s >= seg.ext0 + 1.0) {
        c.done = true;
        var aligned = abs(wrap(car.head - ANG[seg.dir])) < 0.35, off = abs(latNow), q;
        if (aligned && off < seg.w * 0.12 + 0.1) q = 'perfect';
        else if (c.minEdge < 0.15) q = 'close';
        else q = 'ok';
        corner(w, q);
      }
    }
    score(w);
  };
  function score(w) { w.run.score = flr(w.car.progress) + w.run.bonus; }
  function corner(w, q) {
    var run = w.run;
    run.corners++;
    if (q === 'perfect') {
      run.perfects++; run.combo++; run.maxCombo = max(run.maxCombo, run.combo);
      var pts = 2 * min(run.combo, 5) * (run.turboT > 0 ? 2 : 1);
      run.bonus += pts;
      w.ev.push({ type: 'corner', q: q, combo: run.combo, pts: pts });
      if (run.combo % 3 === 0) { run.turboT = DK.TURBO_S; run.turbos++; w.ev.push({ type: 'turbo' }); }
    } else {
      run.combo = 0;
      if (q === 'close') run.bonus += 1;
      w.ev.push({ type: 'corner', q: q, combo: 0, pts: q === 'close' ? 1 : 0 });
    }
  }
  function pickups(w, seg) {
    var car = w.car, run = w.run, items = w.road.items, pull = run.turboT > 0 ? 1.6 : 0.85;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      if (it.taken || it.seg < car.seg - 1 || it.seg > car.seg + 1) continue;
      var dx = it.x - car.x, dy = it.y - car.y;
      if (it.kind === 'gate') {
        if (it.seg === car.seg && along(seg, car.x, car.y) >= it.s) { it.taken = true; w.ev.push({ type: 'gate', zone: it.zone }); }
        continue;
      }
      if (it.kind === 'pad') {
        if (it.seg === car.seg && abs(along(seg, car.x, car.y) - it.s) < 0.7 && abs(lateral(seg, car.x, car.y)) < seg.w * 0.5 && !car.air) {
          it.taken = true; run.padT = 1.4; run.pads++; run.bonus += 5; w.ev.push({ type: 'pad' });
        }
        continue;
      }
      var reach = it.kind === 'gem' ? 0.85 : pull, dz = it.z - car.z - 0.3;
      if (dx * dx + dy * dy < reach * reach && abs(dz) < 0.9) {
        it.taken = true;
        if (it.kind === 'gem') { run.gems++; run.coins += 5; run.bonus += 10; w.ev.push({ type: 'gem', x: it.x, y: it.y, z: it.z }); }
        else { run.coins++; w.ev.push({ type: 'coin', x: it.x, y: it.y, z: it.z }); }
      }
    }
  }
  function fall(w, seg, vz) {
    var car = w.car, s = along(seg, car.x, car.y), l = lateral(seg, car.x, car.y), behind;
    if (s > seg.len + seg.ext1 - 0.01) behind = true;
    else if (s < -seg.ext0) behind = false;
    else behind = seg.dir === 0 ? l > 0 : l < 0;
    var R = w.road.R;
    car.state = 'fall'; car.air = null;
    car.fall = { vx: cos(car.vel) * car.v * 0.8, vy: sin(car.vel) * car.v * 0.8, vz: vz + 2.2, pitch: 0, roll: 0,
      vp: (R() * 2 - 1) * 3 + 4, vr: (l > 0 ? 1 : -1) * (5 + R() * 3), vh: (R() * 2 - 1) * 4, behind: behind };
    w.run.combo = 0;
    score(w);
    w.ev.push({ type: 'fall', behind: behind });
  }

  // The right input for a steady driver: switch lead units before each corner.
  DK.LEAD = 1.75;
  DK.pilot = function (w, lead) {
    var road = w.road, car = w.car, seg = road.get(car.seg), nxt = road.get(car.seg + 1), s = along(seg, car.x, car.y);
    if (nxt && seg.len - s <= (lead == null ? DK.LEAD : lead)) return nxt.dir === 1;
    return seg.dir === 1;
  };

  /* ------------------------------------------------------------ the garage and the missions */
  // id, name, price, body, roof, kind (extras drawn by art.js); ids match the old game so owned cars carry over
  DK.CARS = [
    ['red', 'الحمراء الصغيرة', 0, '#ff4d5e', '#ffffff', 'hatch'],
    ['taxi', 'التاكسي', 60, '#ffc61a', '#ffffff', 'taxi'],
    ['sport', 'البرق الوردي', 150, '#ff5fb0', '#3a1440', 'sport'],
    ['ice', 'عربة البوظة', 250, '#ffd1e6', '#7ad7ff', 'ice'],
    ['patrol', 'الدورية', 400, '#3d7bff', '#ffffff', 'patrol'],
    ['monster', 'الشاحنة الوحش', 550, '#44d468', '#1f6b35', 'monster'],
    ['hotrod', 'الصاروخ الناري', 750, '#8a4dff', '#ff9b2e', 'hotrod'],
    ['duck', 'البطة المسرعة', 1000, '#ffe23d', '#ff8a1a', 'duck'],
    ['bus', 'حافلة المدرسة', 1300, '#ffb21a', '#2b2b2b', 'bus'],
    ['ufo', 'الصحن الطائر', 1700, '#b8c4d9', '#7dff3a', 'ufo'],
    ['rocket', 'الصاروخ الفضائي', 2200, '#f4f6ff', '#ff4d5e', 'rocket'],
    ['king', 'سيارة الملك', 3000, '#ffc93c', '#ff4d5e', 'king']
  ].map(function (c) { return { id: c[0], name: c[1], price: c[2], body: c[3], roof: c[4], kind: c[5] }; });

  // [id, kind, goal, reward]: done in order, three at a time
  DK.MISSIONS = [
    ['s150', 'score', 150, 25], ['c10', 'coins', 10, 25], ['p3', 'combo', 3, 30], ['j1', 'jumps', 1, 25],
    ['s400', 'score', 400, 40], ['b2', 'pads', 2, 30], ['t1', 'turbos', 1, 40], ['c25', 'coins', 25, 40],
    ['p6', 'combo', 6, 60], ['z1', 'zone', 1, 50], ['s800', 'score', 800, 80], ['g2', 'gems', 2, 60],
    ['j5', 'jumps', 5, 70], ['p10', 'combo', 10, 100], ['s1500', 'score', 1500, 150], ['z2', 'zone', 2, 120],
    ['t3', 'turbos', 3, 120], ['c60', 'coins', 60, 120], ['p15', 'combo', 15, 180], ['s2500', 'score', 2500, 250],
    ['z3', 'zone', 3, 250], ['s4000', 'score', 4000, 400], ['z4', 'zone', 4, 400]
  ].map(function (m) { return { id: m[0], kind: m[1], n: m[2], reward: m[3] }; });
  DK.missionValue = function (m, run) {
    if (!run) return 0;
    switch (m.kind) {
      case 'score': return run.score; case 'coins': return run.coins; case 'combo': return run.maxCombo;
      case 'jumps': return run.jumps; case 'pads': return run.pads; case 'turbos': return run.turbos;
      case 'gems': return run.gems; case 'zone': return run.zone;
    }
    return 0;
  };
  DK.activeMissions = function (save) {
    var out = [];
    for (var i = 0; i < DK.MISSIONS.length && out.length < 3; i++) if (save.done.indexOf(DK.MISSIONS[i].id) < 0) out.push(DK.MISSIONS[i]);
    return out;
  };

  /* ------------------------------------------------------------ the save */
  DK.newSave = function () { return { v: 2, best: 0, bestDist: 0, coins: 0, owned: ['red'], car: 'red', runs: 0, done: [], coach: false }; };
  function num(v) { return typeof v === 'number' && isFinite(v) && v >= 0 ? flr(v) : 0; }
  // Reads this save or the old game's (whose gems were spent like coins), so no car or coin is lost.
  DK.loadSave = function (raw) {
    var s = DK.newSave();
    if (!raw || typeof raw !== 'object') return s;
    s.best = num(raw.best); s.bestDist = num(raw.bestDist); s.coins = num(raw.coins) + num(raw.gems) * 5; s.runs = num(raw.runs);
    if (raw.v === 2) s.coins = num(raw.coins);
    else s.bestDist = 0; // the old road was measured differently, so its record flag would stand in the wrong place
    var ids = DK.CARS.map(function (c) { return c.id; });
    if (Array.isArray(raw.owned)) raw.owned.forEach(function (id) { if (ids.indexOf(id) >= 0 && s.owned.indexOf(id) < 0) s.owned.push(id); });
    s.car = s.owned.indexOf(raw.car) >= 0 ? raw.car : 'red';
    var mids = DK.MISSIONS.map(function (m) { return m.id; });
    if (Array.isArray(raw.done)) raw.done.forEach(function (id) { if (mids.indexOf(id) >= 0 && s.done.indexOf(id) < 0) s.done.push(id); });
    s.coach = raw.coach === true || s.runs > 0;
    return s;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = DK;
  else root.DK = DK;
})(this);

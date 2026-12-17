/* منحدر النيون — the pure rules (no DOM, no THREE, no Kit; seeded, so a slope is the same
 * every time). A ball rolls down a course of neon tiles, nine columns wide, two metres a row.
 * Steer round red blocks, take ramps and yellow pads over gaps and walls, roll through the
 * gates. A crash (a red block, or a fall off the edge) costs no run: the ball comes back at
 * the last checkpoint. Slopes end at a finish gate; the endless run has three lives.
 * Exposes window.NS (and module.exports). */
(function (root) {
  'use strict';
  var NS = root.NS = root.NS || {};
  var COLS = 9, TW = 1.6, TL = 2, R = 0.45, G = 30, RAMP_H = 1.1, PAD_V = 12.5, BLOCK_H = 1.2, LIVES = 3;
  NS.COLS = COLS; NS.TW = TW; NS.TL = TL; NS.R = R; NS.G = G; NS.RAMP_H = RAMP_H; NS.BLOCK_H = BLOCK_H; NS.LIVES = LIVES;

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
  NS.rng = rng;
  var colX = NS.colX = function (c) { return (c - 4) * TW; };
  NS.colOf = function (x) { return Math.round(x / TW) + 4; };
  function span(a, b) { var m = 0; for (var c = Math.max(0, a); c <= Math.min(COLS - 1, b); c++) m |= (1 << c); return m; }
  NS.span = span;
  var FULL = span(0, COLS - 1);

  /* ------------------------------------------------------------ zones and slopes */
  // kinds: the stretches a slope is made of. len in metres; speed from start to end in m/s.
  function S(len, speed, kinds, extra) {
    var o = { len: len, speed: speed, kinds: kinds, rails: false, open: 2, shift: 4 };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  NS.ZONES = [
    { name: 'النبض الوردي', c: 0xff2bd6, sky: 0x1c0638, top: 0x02010c, sun: 0xff4fa0,
      slopes: [S(380, [9.5, 11.5], ['blocks', 'narrow'], { rails: true, open: 3, shift: 6 }),
        S(460, [10, 12], ['blocks', 'narrow', 'gates', 'ramp'], { rails: true, open: 3, shift: 5 }),
        S(540, [10.5, 12.5], ['blocks', 'gates', 'ramp', 'lanes'], { rails: true, open: 3, shift: 5 })] },
    { name: 'المدار السماوي', c: 0x19e6ff, sky: 0x062a3e, top: 0x00060f, sun: 0x2fd6ff,
      slopes: [S(540, [10.5, 12.5], ['blocks', 'ramp', 'pads', 'narrow'], { open: 3, shift: 5 }),
        S(600, [11, 13], ['gates', 'ramp', 'pads', 'lanes'], { open: 3, shift: 4 }),
        S(660, [11, 13.5], ['blocks', 'gates', 'ramp', 'pads', 'lanes', 'narrow'], { open: 2, shift: 4 })] },
    { name: 'البرق الأخضر', c: 0x7dff3a, sky: 0x0a2c18, top: 0x010a05, sun: 0x6dff4a,
      slopes: [S(620, [11, 13], ['blocks', 'movers', 'ramp', 'narrow'], { open: 3, shift: 5 }),
        S(680, [11.5, 13.5], ['movers', 'gates', 'pads', 'lanes'], { open: 2, shift: 4 }),
        S(740, [11.5, 14], ['blocks', 'movers', 'gates', 'ramp', 'pads', 'narrow'], { open: 2, shift: 4 })] },
    { name: 'الدوامة البنفسجية', c: 0xa855ff, sky: 0x2a0a52, top: 0x060112, sun: 0xa855ff,
      slopes: [S(720, [11.5, 13.5], ['blocks', 'movers', 'gates', 'ramp', 'lanes'], { open: 2, shift: 4 }),
        S(780, [12, 14], ['movers', 'gates', 'ramp', 'pads', 'narrow', 'lanes'], { open: 2, shift: 4 }),
        S(860, [12, 14.5], ['blocks', 'movers', 'gates', 'ramp', 'pads', 'narrow', 'lanes'], { open: 2, shift: 3 })] }
  ];
  NS.PER = 3;
  NS.SLOPES = [];
  NS.ZONES.forEach(function (z, zi) { z.slopes.forEach(function (s) { s.zone = zi; NS.SLOPES.push(s); }); });
  NS.COUNT = NS.SLOPES.length;
  // The endless run: every stretch, through the zones every 400 m, faster as it goes.
  NS.ENDLESS = S(0, [10.5, 16], ['blocks', 'movers', 'gates', 'ramp', 'pads', 'narrow', 'lanes'], { open: 3, shift: 5, ramp: 2400, zoneLen: 400 });

  /* ------------------------------------------------------------ building a course */
  // A row: {mask: tiles, blocks: [cols], ramp: mask, pad: mask, rails, cp, pc: the safe column}.
  // Movers: {row, a, b (columns), period, phase}. Gems: {row, x, y, big}.
  function Builder(def, dial, seed) {
    this.def = def; this.dial = dial; this.rand = rng(seed);
    this.rows = []; this.movers = []; this.gems = []; this.pc = 4; this.big = 0; this.cps = [];
    this.last = '';
  }
  var B = Builder.prototype;
  B.row = function (mask, extra) {
    var r = { mask: mask, blocks: null, ramp: 0, pad: 0, rails: !!this.def.rails, cp: false, pc: this.pc };
    for (var k in extra) r[k] = extra[k];
    this.rows.push(r);
    return r;
  };
  B.pick = function (arr) { return arr[Math.floor(this.rand() * arr.length)]; };
  B.int = function (a, b) { return a + Math.floor(this.rand() * (b - a + 1)); };
  B.gem = function (i, x, y, big) { this.gems.push({ row: i, x: x, y: y == null ? 0.6 : y, big: !!big }); };
  // the safe column drifts one step at a time, never into the edge columns
  B.drift = function (by) { this.pc = clamp(this.pc + by, 1, COLS - 2); };
  B.flat = function (n, cp) {
    for (var k = 0; k < n; k++) this.row(FULL, k === 0 && cp ? { cp: true } : null);
    if (cp) this.cps.push(this.rows.length - n);
  };
  B.wantBig = function (p) { return this.big < 3 && p > [0.2, 0.5, 0.78][this.big]; };
  B.blocks = function (n, p) {
    var hard = this.dial * 0.5 + p * 0.5;
    for (var k = 0; k < n; k++) {
      var r = this.row(FULL), i = this.rows.length - 1;
      if (k % this.def.shift === this.def.shift - 1) this.drift(this.pick([-1, 1]));
      r.pc = this.pc;
      if (k % 3 === 1) {
        var bl = [], nb = 1 + (this.rand() < 0.35 + hard * 0.4 ? 1 : 0) + (this.rand() < hard * 0.4 ? 1 : 0);
        for (var t = 0; t < 12 && bl.length < nb; t++) {
          var c = this.int(0, COLS - 1);
          if (Math.abs(c - this.pc) <= 1 || bl.indexOf(c) >= 0) continue;
          bl.push(c);
        }
        r.blocks = bl;
        if (bl.length && this.wantBig(p)) { this.gem(i, colX(bl[0] + (bl[0] > this.pc ? -1 : 1) * 0), BLOCK_H + 0.9, true); this.big++; }
      } else if (k % 2 === 0) this.gem(i, colX(this.pc), 0.6);
    }
  };
  B.narrow = function (n, p) {
    var w = 3, every = Math.max(this.def.shift, 4);
    for (var k = 0; k < n; k++) {
      if (k > 1 && k % every === 0) this.drift(this.pick([-1, 1]));
      var lo = this.pc - 1, hi = lo + w - 1;
      // the rows on either side of a step overlap, so the path never breaks
      var prev = this.rows[this.rows.length - 1], m = span(lo, hi);
      if (prev && prev.narrow && (prev.mask & m) === 0) m |= prev.mask;
      this.row(m, { narrow: true, pc: this.pc });
      if (k % 2) this.gem(this.rows.length - 1, colX(this.pc), 0.6);
      if (k === Math.floor(n / 2) && this.wantBig(p)) { this.gem(this.rows.length - 1, colX(this.pc), 0.6, true); this.big++; }
    }
    this.row(FULL); this.row(FULL);
  };
  B.gates = function (n, p) {
    var walls = Math.max(2, Math.floor(n / 6)), open = clamp(this.def.open - (this.dial > 0.7 && p > 0.5 ? 1 : 0), 2, 3);
    var gapRows = open >= 3 ? 6 : 7, far = open >= 3 && this.def.shift <= 4 ? [-2, -1, 1, 2] : [-1, 1];
    for (var g = 0; g < walls; g++) {
      for (var k = 0; k < gapRows; k++) { this.row(FULL); if (k === 2) this.gem(this.rows.length - 1, colX(this.pc), 0.6); }
      // the next opening, one (later two) columns away
      this.drift(this.pick(far));
      var lo = clamp(this.pc - (open === 3 ? 1 : this.rand() < 0.5 ? 1 : 0), 0, COLS - open), bl = [];
      for (var c = 0; c < COLS; c++) if (c < lo || c >= lo + open) bl.push(c);
      this.row(FULL, { blocks: bl, gate: true, pc: lo + (open - 1) / 2 });
      if (this.wantBig(p) && g === walls - 1) { this.gem(this.rows.length - 1, colX(lo + (open - 1) / 2), 0.6, true); this.big++; }
    }
    this.row(FULL); this.row(FULL);
  };
  B.ramp = function (n, p, speed) {
    // a ramp across the path, a gap the jump carries over, a wide landing
    var w = 5, lo = clamp(this.pc - 2, 0, COLS - w), m = span(lo, lo + w - 1);
    this.row(FULL); this.row(FULL);
    var ramp = this.row(FULL | m, { ramp: m });
    var vy = speed * RAMP_H / TL, air = 2 * vy / G, reach = speed * air;
    var gap = clamp(Math.floor(reach * 0.55 / TL), 1, 3);
    for (var k = 0; k < gap; k++) {
      this.row(0, { gap: true });
      var arc = (k + 1) * TL / reach;
      this.gem(this.rows.length - 1, colX(this.pc), RAMP_H + vy * arc * air - 0.5 * G * Math.pow(arc * air, 2) + 0.2, k === gap - 1 && this.wantBig(p));
      if (k === gap - 1 && this.gems[this.gems.length - 1].big) this.big++;
    }
    ramp.pc = this.pc;
    for (var j = 0; j < 4; j++) this.row(FULL);
  };
  B.pads = function (n, p) {
    // a yellow pad, then a red wall right across: the pad throws the ball over it
    var lo = clamp(this.pc - 2, 0, COLS - 5);
    this.row(FULL); this.row(FULL);
    this.row(FULL, { pad: span(lo, lo + 4) });
    this.row(FULL);
    var all = []; for (var c = 0; c < COLS; c++) all.push(c);
    this.row(FULL, { blocks: all, wall: true });
    this.gem(this.rows.length - 2, colX(this.pc), 2.6, this.wantBig(p));
    if (this.gems[this.gems.length - 1].big) this.big++;
    for (var j = 0; j < 4; j++) this.row(FULL);
  };
  B.lanes = function (n, p) {
    // two strips with a gap between, joined by wide bridges; a red wall closes one strip
    // after each bridge, so the ball crosses on the bridge
    var strips = [span(0, 3), span(5, 8)], inner = [2, 6];
    var side = this.pc <= 4 ? 0 : 1;
    for (var s = 0; s < 3; s++) {
      for (var k = 0; k < 9; k++) { this.row(FULL, { pc: inner[side] }); if (k === 4) this.gem(this.rows.length - 1, colX(4), 0.6); }
      side = this.rand() < 0.65 ? 1 - side : side;
      var closed = 1 - side, wall = [];
      for (var c = 0; c < COLS; c++) if ((strips[closed] >> c) & 1) wall.push(c);
      for (var j = 0; j < 7; j++) {
        this.row(strips[0] | strips[1], { pc: inner[side], lanes: true, blocks: j === 4 ? wall : null });
        if (j === 5) this.gem(this.rows.length - 1, colX(inner[side] + (side ? 1 : -1)), 0.6);
      }
      this.pc = inner[side];
    }
    this.row(FULL); this.row(FULL);
    if (this.wantBig(p)) { this.gem(this.rows.length - 1, colX(this.pc), 0.6, true); this.big++; }
  };
  B.moving = function (n, p) {
    var count = Math.max(2, Math.floor(n / 6));
    for (var g = 0; g < count; g++) {
      for (var k = 0; k < 5; k++) { this.row(FULL); if (k === 1) this.gem(this.rows.length - 1, colX(this.pc), 0.6); }
      var i = this.rows.length - 1, a = this.int(0, 3), b = a + this.int(3, 5);
      this.movers.push({ row: i, a: a, b: Math.min(COLS - 1, b), period: lerp(3.2, 2.2, this.dial * 0.5 + p * 0.5), phase: this.rand() });
    }
    this.row(FULL); this.row(FULL);
    if (this.wantBig(p)) { this.gem(this.rows.length - 2, colX(this.pc), 0.6, true); this.big++; }
  };
  NS.build = function (def, dial, seed, upTo) {
    var b = new Builder(def, clamp(dial == null ? 0.3 : dial, 0, 1), seed || 1);
    b.flat(7, true);
    NS.extend(b, upTo || def.len || 600);
    return b;
  };
  // Adds stretches until the course reaches upTo metres; checkpoints split a slope in three.
  NS.extend = function (b, upTo) {
    var def = b.def, len = def.len, endless = !len;
    while (b.rows.length * TL < upTo - (len ? 16 : 0)) {
      var z = b.rows.length * TL, p = endless ? clamp(z / def.ramp, 0, 1) : z / len;
      // checkpoints at a third and two thirds of a slope (a little late if a stretch runs on)
      var lastCp = b.cps.length ? b.cps[b.cps.length - 1] * TL : 0;
      var nextCp = endless ? lastCp + 200 : len * b.cps.length / 3;
      if (z >= nextCp && (endless || b.cps.length < 3)) { b.flat(3, true); continue; }
      var kinds = def.kinds;
      if (endless) { var open = Math.min(kinds.length, 2 + Math.floor(z / 300)); kinds = kinds.slice(0, open); }
      var k = b.pick(kinds);
      if (k === b.last && kinds.length > 1) k = b.pick(kinds);
      b.last = k;
      var speed = lerp(def.speed[0], def.speed[1], p) * NS.speedFactor(b.dial);
      var n = b.int(12, 18);
      b[k === 'movers' ? 'moving' : k](n, p, speed);
    }
    if (len) {
      // three big gems on every slope: any the stretches missed wait near the end
      while (b.big < 3) { b.gem(b.rows.length - 3 - b.big * 2, colX(b.pc), 0.6, true); b.big++; b.flat(2); }
      b.finish = b.rows.length;
      b.flat(10);
    }
  };
  NS.speedFactor = function (dial) { return lerp(0.9, 1.08, dial); };

  /* ------------------------------------------------------------ a run */
  NS.create = function (def, dial, seed) {
    var d = clamp(dial == null ? 0.3 : dial, 0, 1);
    var b = NS.build(def, d, seed, def.len || 500);
    return {
      def: def, dial: d, b: b, endless: !def.len, len: def.len ? b.finish * TL : 0,
      t: 0, d: 1, x: 0, y: 0, vx: 0, vy: 0, vz: def.speed[0] * 0.6, grounded: true, air: 0, steer: 0,
      dead: 0, crashes: 0, lives: LIVES, cp: 0, far: 1, gems: 0, big: 0, done: false, over: false, god: false, ev: [], reason: ''
    };
  };
  function rowAt(st, i) { return i >= 0 && i < st.b.rows.length ? st.b.rows[i] : null; }
  NS.rowAt = rowAt;
  function target(st) {
    var p = st.len ? clamp(st.d / st.len, 0, 1) : clamp(st.d / st.def.ramp, 0, 1);
    return lerp(st.def.speed[0], st.def.speed[1], p) * NS.speedFactor(st.dial);
  }
  // Where a mover stands (in columns) at time t.
  NS.moverCol = function (m, t) { var s = 0.5 - 0.5 * Math.cos(((t / m.period) + m.phase) * Math.PI * 2); return m.a + (m.b - m.a) * s; };
  // The tile under (x, d): present?
  function tileAt(st, x, d) {
    var r = rowAt(st, Math.floor(d / TL));
    if (!r) return false;
    var cf = x / TW + 4, c = Math.round(cf);
    if (c >= 0 && c < COLS && (r.mask >> c) & 1) return true;
    // the ball keeps its footing while its centre is within a little of a tile edge
    var off = cf - c, m = 0.18;
    if (off > 0.5 - m && c + 1 < COLS && (r.mask >> (c + 1)) & 1) return true;
    if (off < -0.5 + m && c - 1 >= 0 && (r.mask >> (c - 1)) & 1) return true;
    return false;
  }
  NS.tileAt = tileAt;
  // The height of the surface under the ball (a ramp rises across its row).
  function surface(st, x, d) {
    var i = Math.floor(d / TL), r = rowAt(st, i);
    if (!r) return NaN;
    if (!tileAt(st, x, d)) return NaN;
    var c = Math.round(x / TW + 4);
    if (r.ramp && (r.ramp >> clamp(c, 0, COLS - 1)) & 1) return (d / TL - i) * RAMP_H;
    return 0;
  }
  NS.surface = surface;
  // The edges a row with rails keeps the ball within.
  function railEdges(r) {
    var lo = 0, hi = COLS - 1;
    while (lo < COLS && !((r.mask >> lo) & 1)) lo++;
    while (hi >= 0 && !((r.mask >> hi) & 1)) hi--;
    return [colX(lo) - TW / 2 + R, colX(hi) + TW / 2 - R];
  }

  NS.steer = function (st, dir) { st.steer = dir > 0 ? 1 : dir < 0 ? -1 : 0; };
  NS.step = function (st, dt) {
    if (st.done || st.over) return;
    st.t += dt;
    if (st.dead > 0) { st.dead -= dt; if (st.dead <= 0) respawn(st); return; }
    var want = target(st);
    st.vz += (want - st.vz) * Math.min(1, dt * 1.6);
    // steering: quick to answer, quick to stop
    var vmax = 7.5 + st.vz * 0.15, acc = st.grounded ? 56 : 34;
    if (st.steer) {
      var a = st.steer * acc;
      if (st.vx * st.steer < 0) a *= 1.8;
      st.vx = clamp(st.vx + a * dt, -vmax, vmax);
    } else st.vx *= Math.exp(-dt * (st.grounded ? 13 : 2));
    var d0 = st.d;
    st.x += st.vx * dt; st.d += st.vz * dt;
    var i = Math.floor(st.d / TL), r = rowAt(st, i);
    if (r && r.rails && r.mask && st.grounded) {
      var e = railEdges(r);
      if (st.x < e[0]) { st.x = e[0]; if (st.vx < -2) st.ev.push({ type: 'rail' }); st.vx = Math.abs(st.vx) * 0.25; }
      if (st.x > e[1]) { st.x = e[1]; if (st.vx > 2) st.ev.push({ type: 'rail' }); st.vx = -Math.abs(st.vx) * 0.25; }
    }
    var s = surface(st, st.x, st.d);
    if (st.grounded) {
      var prev = rowAt(st, Math.floor(d0 / TL));
      if (s === s) {
        st.y = s;
        var c = clamp(Math.round(st.x / TW + 4), 0, COLS - 1);
        if (r.pad && (r.pad >> c) & 1) launch(st, PAD_V, 'pad');
      } else if (prev && prev.ramp && st.y > 0.4) {
        launch(st, st.vz * RAMP_H / TL, 'ramp');
      } else { st.grounded = false; st.vy = 0; st.air = 0; }
    } else {
      st.vy -= G * dt; st.y += st.vy * dt; st.air += dt;
      if (s === s && st.y <= s && st.y > s - 0.6) {
        st.y = s; st.grounded = true;
        st.ev.push({ type: 'land', air: st.air });
        st.vy = 0;
      } else if (st.y < -2.6) { crash(st, 'fall'); return; }
    }
    if (st.y < -0.4 && s === s && st.y < s - 0.6) { /* falling past a tile edge: keep falling */ }
    collide(st, d0);
    if (st.dead > 0) return;
    for (var k = Math.floor(d0 / TL) + 1; k <= i; k++) {
      var rk = rowAt(st, k);
      if (rk && rk.cp && k > st.cp) { st.cp = k; st.ev.push({ type: 'checkpoint', row: k, n: st.b.cps.indexOf(k) }); }
    }
    if (st.d > st.far) st.far = st.d;
    if (st.endless && st.b.rows.length * TL < st.d + 260) NS.extend(st.b, st.d + 420);
    if (st.len && st.d >= st.len) finish(st);
  };
  function launch(st, vy, how) {
    st.grounded = false; st.vy = vy; st.air = 0;
    st.ev.push({ type: 'launch', how: how });
  }
  function collide(st, d0) {
    var i0 = Math.floor(d0 / TL) - 1, i1 = Math.floor(st.d / TL) + 1;
    if (st.y < BLOCK_H) for (var i = i0; i <= i1; i++) {
      var r = rowAt(st, i);
      if (!r || !r.blocks) continue;
      var zc = (i + 0.5) * TL;
      if (Math.abs(st.d - zc) > TW * 0.42 + R * 0.8) continue;
      for (var k = 0; k < r.blocks.length; k++) {
        if (Math.abs(st.x - colX(r.blocks[k])) < TW * 0.42 + R * 0.8) { crash(st, 'block'); return; }
      }
    }
    var ms = st.b.movers;
    if (st.y < BLOCK_H) for (var m = 0; m < ms.length; m++) {
      var mv = ms[m];
      if (mv.row < i0 || mv.row > i1) continue;
      if (Math.abs(st.d - (mv.row + 0.5) * TL) > TW * 0.42 + R * 0.8) continue;
      if (Math.abs(st.x - colX(NS.moverCol(mv, st.t))) < TW * 0.42 + R * 0.8) { crash(st, 'mover'); return; }
    }
    var gs = st.b.gems;
    for (var g = 0; g < gs.length; g++) {
      var gm = gs[g];
      if (gm.gone || gm.row < i0 || gm.row > i1) continue;
      if (Math.abs(st.d - (gm.row + 0.5) * TL) < 1.1 && Math.abs(st.x - gm.x) < (gm.big ? 1.1 : 0.95) && Math.abs(st.y + R - gm.y) < 1.2) {
        gm.gone = true;
        if (gm.big) { st.big++; st.ev.push({ type: 'big', n: st.big }); }
        else { st.gems++; st.ev.push({ type: 'gem', n: st.gems }); }
      }
    }
  }
  function crash(st, why) {
    if (st.god) {
      // tests and checks: skip ahead to the next safe ground instead
      st.vy = 0; st.y = 0; st.grounded = true;
      var r = rowAt(st, Math.floor(st.d / TL) + 2);
      st.d = (Math.floor(st.d / TL) + 2.5) * TL; st.x = colX(r ? r.pc : 4);
      return;
    }
    st.crashes++; st.dead = 1.1; st.reason = why;
    if (st.endless) st.lives--;
    st.ev.push({ type: 'crash', why: why, lives: st.lives });
    if (st.endless && st.lives <= 0) { st.over = true; st.dead = 0; st.ev.push({ type: 'over', d: st.d }); }
  }
  function respawn(st) {
    var r = rowAt(st, st.cp) || rowAt(st, 0);
    st.d = st.cp * TL + 0.5; st.x = colX(r.pc); st.y = 0; st.vx = 0; st.vy = 0; st.grounded = true; st.air = 0;
    st.vz = target(st) * 0.7;
    st.dead = 0;
    st.ev.push({ type: 'respawn', row: st.cp });
  }
  function finish(st) {
    st.done = true;
    st.ev.push({ type: 'finish', stars: NS.stars(st), gems: st.gems, big: st.big, crashes: st.crashes, time: st.t });
  }
  // A star for the finish, one for at most one crash, one for all three big gems.
  NS.stars = function (st) { return 1 + (st.crashes <= 1 ? 1 : 0) + (st.big >= 3 ? 1 : 0); };
  // How far along a slope is, 0..1, and the checkpoints as fractions (for the progress bar).
  NS.progress = function (st) { return st.len ? clamp(st.d / st.len, 0, 1) : 0; };
  NS.cpMarks = function (st) { return st.len ? st.b.cps.slice(1).map(function (i) { return i * TL / st.len; }) : []; };
  NS.zoneAt = function (st) { return st.endless ? Math.floor(st.d / st.def.zoneLen) % NS.ZONES.length : st.def.zone; };

  /* ------------------------------------------------------------ saves */
  NS.BALLS = [{ id: 'neon', need: 0, c: 0x19e6ff }, { id: 'sun', need: 4, c: 0xffd23f }, { id: 'lime', need: 10, c: 0x7dff3a },
    { id: 'rose', need: 17, c: 0xff4fa0 }, { id: 'violet', need: 25, c: 0xb57bff }, { id: 'prism', need: 33, c: 0xffffff }];
  function blank() { var a = []; for (var i = 0; i < NS.COUNT; i++) a.push(0); return a; }
  NS.loadSave = function (raw) {
    var s = { v: 2, stars: blank(), big: blank(), best: 0, gems: 0, ball: 'neon', coach: false };
    if (!raw || typeof raw !== 'object' || raw.v !== 2) {
      // the old game kept gems and a best distance; keep both
      if (raw && typeof raw === 'object') {
        if (typeof raw.gems === 'number' && raw.gems >= 0 && raw.gems < 1e9) s.gems = Math.floor(raw.gems);
        if (typeof raw.best === 'number' && raw.best >= 0 && raw.best < 1e7) s.best = Math.floor(raw.best);
        if (raw.runs > 0) s.coach = true;
      }
      return s;
    }
    for (var i = 0; i < NS.COUNT; i++) {
      var v = raw.stars && raw.stars[i], k = raw.big && raw.big[i];
      if (typeof v === 'number' && v >= 0 && v <= 3) s.stars[i] = Math.floor(v);
      if (typeof k === 'number' && k >= 0 && k <= 3) s.big[i] = Math.floor(k);
    }
    if (typeof raw.best === 'number' && raw.best >= 0 && raw.best < 1e7) s.best = Math.floor(raw.best);
    if (typeof raw.gems === 'number' && raw.gems >= 0 && raw.gems < 1e9) s.gems = Math.floor(raw.gems);
    if (raw.coach === true) s.coach = true;
    var tot = NS.totalStars(s);
    if (NS.BALLS.some(function (b) { return b.id === raw.ball && b.need <= tot; })) s.ball = raw.ball;
    return s;
  };
  NS.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  NS.unlocked = function (s) { var k = 0; for (var i = 0; i < NS.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(NS.COUNT - 1, k); };
  NS.endlessOpen = function (s) { return s.stars[NS.PER - 1] > 0 || s.best > 0; };
  NS.record = function (s, idx, res) {
    var before = NS.unlocked(s), tot = NS.totalStars(s), out = { newStars: 0, opened: -1, ball: null };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    s.big[idx] = Math.max(s.big[idx], res.big || 0);
    s.gems += res.gems || 0;
    var now = NS.totalStars(s);
    NS.BALLS.forEach(function (b) { if (b.need > tot && b.need <= now) out.ball = b.id; });
    if (NS.unlocked(s) > before) out.opened = NS.unlocked(s);
    return out;
  };
  NS.recordEndless = function (s, dist, gems) {
    var best = Math.floor(dist) > s.best;
    if (best) s.best = Math.floor(dist);
    s.gems += gems || 0;
    return { newBest: best };
  };

  if (typeof module === 'object' && module.exports) module.exports = NS;
})(typeof window !== 'undefined' ? window : this);

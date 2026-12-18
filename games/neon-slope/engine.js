/* منحدر النيون — the pure rules (no DOM, no THREE, no Kit; seeded, so a slope is the same for
 * the same seed). A glowing ball rolls down a neon slope of tiles, seven columns wide and two
 * metres a row. Steer round red blocks and holes, jump over hurdles, gaps and blinking lasers,
 * ride ramps and boost arrows, pick up gems in a row for a combo, and the three star crystals
 * of each slope. On a slope a crash costs no run: the ball comes back at the last gate. The
 * endless Neon Run has one ball and shields to pick up. Every slope is built round a path that
 * can always be rolled (with jumps where it says so). Exposes NS (a global and module.exports). */
(function (root) {
  'use strict';
  var NS = root.NS = {};
  var COLS = 7, TW = 1.8, TL = 2, R = 0.45, HALF = COLS * TW / 2;
  var G = 28, JUMP_V = 9.5, RAMP_V = 11.5, SIDE = 9.5, SIDE_ACC = 75, LOW_H = 0.75, TALL_H = 2.4;
  var LASER_TOP = 0.7, HURDLE_D = 0.8, STEP = 1 / 120, COYOTE = 0.09, BUFFER = 0.16;
  NS.COLS = COLS; NS.TW = TW; NS.TL = TL; NS.R = R; NS.HALF = HALF; NS.G = G; NS.JUMP_V = JUMP_V; NS.RAMP_V = RAMP_V;
  NS.LOW_H = LOW_H; NS.TALL_H = TALL_H; NS.HURDLE_D = HURDLE_D; NS.LASER_TOP = LASER_TOP;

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
  var colX = NS.colX = function (c) { return (c - (COLS - 1) / 2) * TW; };
  var colOf = NS.colOf = function (x) { return clamp(Math.round(x / TW + (COLS - 1) / 2), 0, COLS - 1); };
  function bit(c) { return 1 << c; }
  function has(mask, c) { return c >= 0 && c < COLS && ((mask >> c) & 1) === 1; }
  var FULL = (1 << COLS) - 1;

  /* ------------------------------------------------------------ zones and slopes */
  // kinds: the pieces a slope is made of (see the builder). rows: its length (2 m a row).
  // speed: m/s at the start and at the end.
  function S(rows, speed, kinds, extra) {
    var o = { rows: rows, speed: speed, kinds: kinds, dens: 0.5 };
    for (var k in extra) o[k] = extra[k];
    return o;
  }
  NS.ZONES = [
    { name: 'النبض الوردي', c: 0xff2bd6, sky: 0x2a0a4a, top: 0x07021a, sun: 0xff5fa8, grid: 0xff2bd6,
      slopes: [S(150, [11, 12.5], ['run', 'blocks', 'holes'], { dens: 0.35, coach: 'steer' }),
        S(180, [11.5, 13], ['run', 'blocks', 'holes', 'boost'], { dens: 0.45 }),
        S(210, [12, 13.5], ['blocks', 'holes', 'boost', 'ramp'], { dens: 0.5 })] },
    { name: 'المدار الأزرق', c: 0x19e6ff, sky: 0x06304a, top: 0x00070f, sun: 0x45e0ff, grid: 0x19e6ff,
      slopes: [S(200, [12, 13.5], ['run', 'gap', 'blocks', 'hurdles'], { dens: 0.45, coach: 'jump' }),
        S(230, [12.5, 14], ['blocks', 'gap', 'hurdles', 'ramp', 'boost'], { dens: 0.5 }),
        S(260, [13, 14.5], ['blocks', 'holes', 'gap', 'hurdles', 'fork'], { dens: 0.55 })] },
    { name: 'البرق الأخضر', c: 0x6dff3a, sky: 0x0b3a1c, top: 0x010c05, sun: 0x8dff5a, grid: 0x4dff2a,
      slopes: [S(240, [13, 14.5], ['blocks', 'movers', 'holes', 'boost'], { dens: 0.5 }),
        S(270, [13.5, 15], ['movers', 'lasers', 'gap', 'ramp'], { dens: 0.55 }),
        S(300, [13.5, 15.5], ['blocks', 'movers', 'lasers', 'narrow', 'fork'], { dens: 0.6 })] },
    { name: 'الدوامة البنفسجية', c: 0xb05cff, sky: 0x2c0b5c, top: 0x060114, sun: 0xc77dff, grid: 0xa855ff,
      slopes: [S(280, [14, 15.5], ['narrow', 'lasers', 'hurdles', 'boost'], { dens: 0.6 }),
        S(310, [14, 16], ['blocks', 'movers', 'gap', 'ramp', 'fork'], { dens: 0.65 }),
        S(340, [14.5, 16.5], ['blocks', 'narrow', 'movers', 'lasers', 'hurdles'], { dens: 0.7 })] },
    { name: 'الذروة الذهبية', c: 0xffc53a, sky: 0x4a2a06, top: 0x120700, sun: 0xffe14d, grid: 0xffb020,
      slopes: [S(320, [15, 16.5], ['blocks', 'holes', 'gap', 'lasers', 'boost', 'fork'], { dens: 0.7 }),
        S(350, [15, 17], ['narrow', 'movers', 'hurdles', 'ramp', 'lasers'], { dens: 0.75 }),
        S(390, [15.5, 17.5], ['blocks', 'holes', 'narrow', 'gap', 'hurdles', 'movers', 'lasers', 'fork', 'ramp'], { dens: 0.8 })] }
  ];
  NS.PER = 3;
  NS.SLOPES = [];
  NS.ZONES.forEach(function (z, zi) { z.slopes.forEach(function (s, j) { s.zone = zi; s.idx = zi * NS.PER + j; NS.SLOPES.push(s); }); });
  NS.COUNT = NS.SLOPES.length;
  // The endless Neon Run: new pieces come in with distance, the zone changes every 500 m.
  NS.ENDLESS = { endless: true, rows: Infinity, speed: [12, 12], kinds: [], dens: 0.5, zone: 0 };
  NS.ZONE_M = 500;
  var UNLOCK = [[0, ['run', 'blocks', 'holes']], [150, ['boost', 'ramp']], [300, ['gap', 'hurdles']], [500, ['movers']], [700, ['lasers', 'narrow']], [900, ['fork']]];
  NS.endlessKinds = function (m) { var out = []; UNLOCK.forEach(function (u) { if (m >= u[0]) out = out.concat(u[1]); }); return out; };
  NS.speedFactor = function (dial) { return lerp(0.88, 1.1, dial); };
  NS.endlessSpeed = function (m) { return Math.min(24, 12.5 + m / 130); };

  /* ------------------------------------------------------------ the builder */
  // A row: m tiles (bit per column), bl blocks [{c, h, low}], mv a moving block, lz a laser,
  // gem ground gems (bits), air gems [{c, y}], big a star crystal column, boost and ramp
  // tiles (bits), gate 1 (checkpoint) or 2 (finish), shield a column (endless), piece name.
  function blankRow(kind) { return { m: FULL, bl: [], mv: null, lz: null, gem: 0, air: [], big: -1, boost: 0, ramp: 0, gate: 0, shield: -1, kind: kind, hole: false }; }
  function push(b, kind) { var r = blankRow(kind); b.rows.push(r); b.path.push(b.p); return r; }
  function drift(b, hold, toward) {
    b.hold++;
    if (b.hold < hold) return;
    var r = b.rand(), d = 0;
    if (toward != null && toward !== b.p) d = toward > b.p ? 1 : -1;
    else if (r < 0.4) d = b.p <= 0 ? 1 : b.p >= COLS - 1 ? -1 : (b.rand() < 0.5 ? -1 : 1);
    if (d) { b.p = clamp(b.p + d, 0, COLS - 1); b.hold = 0; }
  }
  function gemLine(b, r, every) { if (b.rows.length % (every || 1) === 0) r.gem |= bit(b.p); }
  function dens(b) { return clamp(b.def.dens * lerp(0.75, 1.15, b.dial), 0.2, 1); }

  var PIECES = {
    run: function (b, n) {
      for (var k = 0; k < n; k++) { drift(b, 4); var r = push(b, 'run'); gemLine(b, r, 1); }
    },
    boost: function (b, n) {
      for (var k = 0; k < n; k++) {
        drift(b, 5);
        var r = push(b, 'boost');
        if (k === 2 || k === 3) r.boost = bit(b.p) | (b.p > 0 ? bit(b.p - 1) : 0) | (b.p < COLS - 1 ? bit(b.p + 1) : 0);
        else if (k > 3) gemLine(b, r, 1);
      }
    },
    blocks: function (b, n) {
      var d = dens(b);
      for (var k = 0; k < n; k++) {
        var prev = b.p;
        drift(b, 3);
        var r = push(b, 'blocks');
        if (k % 2 === 1 || k === n - 1) { gemLine(b, r, 1); continue; }
        // up to three blocks, never on the path or where the path is about to go
        var want = 1 + Math.floor(b.rand() * (1 + d * 2.2)), tries = 0;
        while (r.bl.length < want && tries++ < 12) {
          var c = Math.floor(b.rand() * COLS);
          if (Math.abs(c - b.p) < 1 || c === prev || r.bl.some(function (q) { return q.c === c; })) continue;
          r.bl.push({ c: c, h: b.rand() < 0.3 ? LOW_H : TALL_H, low: false });
        }
      }
    },
    holes: function (b, n) {
      // islands: the path column (and the next one while it moves) always has a tile
      var d = dens(b);
      for (var k = 0; k < n; k++) {
        var prev = b.p;
        drift(b, 3);
        var r = push(b, 'holes');
        if (k < 1) continue;
        var m = bit(b.p) | bit(prev);
        if (b.rand() > d * 0.6) m |= bit(clamp(b.p + (b.rand() < 0.5 ? -1 : 1), 0, COLS - 1));
        for (var c = 0; c < COLS; c++) if (b.rand() > 0.35 + d * 0.5) m |= bit(c);
        r.m = m;
        if (k % 2 === 0) r.gem |= bit(b.p);
      }
      fixBridges(b);
    },
    narrow: function (b, n) {
      for (var k = 0; k < n; k++) {
        var prev = b.p;
        drift(b, 3);
        var r = push(b, 'narrow');
        if (k < 1) continue;
        r.m = bit(b.p) | bit(prev);
        if (k % 3 === 0 && b.rand() < 0.5) r.m |= bit(clamp(b.p + (b.rand() < 0.5 ? -1 : 1), 0, COLS - 1));
        r.gem |= bit(b.p);
      }
      fixBridges(b);
    },
    gap: function (b) {
      // a gap across the slope: jump (gems wait in the air over it)
      var len = b.rand() < 0.5 + dens(b) * 0.3 ? 2 : 1;
      for (var k = 0; k < 3; k++) push(b, 'gap');
      for (k = 0; k < len; k++) { var r = push(b, 'gap'); r.m = 0; r.hole = true; r.air.push({ c: b.p, y: 1.5 }); }
      for (k = 0; k < 3; k++) { r = push(b, 'gap'); if (k === 1) r.gem |= bit(b.p); }
    },
    hurdles: function (b, n) {
      // low walls across the slope: jump them (one column may be a tall pillar, never the path)
      var count = Math.max(2, Math.round(n / 7));
      for (var h = 0; h < count; h++) {
        for (var k = 0; k < 3; k++) push(b, 'hurdles');
        var r = push(b, 'hurdles');
        for (var c = 0; c < COLS; c++) r.bl.push({ c: c, h: LOW_H, low: true });
        if (b.rand() < dens(b)) { var t = Math.floor(b.rand() * COLS); if (t !== b.p) r.bl[t].h = TALL_H, r.bl[t].low = false; }
        r.air.push({ c: b.p, y: 1.7 });
        for (k = 0; k < 3; k++) push(b, 'hurdles');
      }
    },
    ramp: function (b) {
      // a ramp in front of a long gap: roll up it and fly
      for (var k = 0; k < 3; k++) { var r = push(b, 'ramp'); gemLine(b, r, 1); }
      r = push(b, 'ramp');
      r.ramp = bit(b.p) | (b.p > 0 ? bit(b.p - 1) : 0) | (b.p < COLS - 1 ? bit(b.p + 1) : 0);
      for (k = 0; k < 3; k++) { r = push(b, 'ramp'); r.m = 0; r.hole = true; r.air.push({ c: b.p, y: k === 1 ? 2.6 : 2.2 }); }
      for (k = 0; k < 3; k++) push(b, 'ramp');
    },
    movers: function (b, n) {
      // blocks that slide side to side, always on the side away from the path
      var d = dens(b);
      for (var k = 0; k < n; k++) {
        var r = push(b, 'movers');
        if (k % 4 !== 2) { if (k % 2) r.gem |= bit(b.p); continue; }
        var left = b.p >= 3, a = left ? 0 : b.p + 2, z = left ? b.p - 2 : COLS - 1;
        if (z - a >= 1) {
          r.mv = { a: a, b: z, per: lerp(2.8, 1.8, d) + b.rand() * 0.6, ph: b.rand(), h: TALL_H };
          r.gem |= bit(Math.round((a + z) / 2));
        }
      }
    },
    lasers: function (b, n) {
      // a beam across the slope that blinks: jump it, or roll through while it is off
      var count = Math.max(2, Math.round(n / 7)), d = dens(b);
      for (var h = 0; h < count; h++) {
        for (var k = 0; k < 3; k++) { var r = push(b, 'lasers'); gemLine(b, r, 2); }
        r = push(b, 'lasers');
        r.lz = { per: lerp(2.4, 1.6, d), ph: b.rand(), on: lerp(0.45, 0.6, d) };
        r.air.push({ c: b.p, y: 1.6 });
        for (k = 0; k < 3; k++) push(b, 'lasers');
      }
    },
    fork: function (b, n) {
      // a tall wall splits the slope: the path keeps one side; the other has more gems and blocks
      var side = b.p >= 3 ? 1 : -1, wall = 3;
      var want = side > 0 ? 5 : 1;
      for (var k = 0; k < 4; k++) { drift(b, 1, want); var r = push(b, 'fork'); gemLine(b, r, 1); }
      for (k = 0; k < n; k++) {
        drift(b, 4);
        if (side > 0 && b.p < 4) b.p = 4;
        if (side < 0 && b.p > 2) b.p = 2;
        b.path[b.path.length - 1] = b.p;
        r = push(b, 'fork');
        r.bl.push({ c: wall, h: TALL_H, low: false, wall: true });
        var other = side > 0 ? 1 : 5;
        r.gem |= bit(other);
        if (k % 3 === 1) r.bl.push({ c: other + (b.rand() < 0.5 ? -1 : 1), h: TALL_H, low: false });
      }
      push(b, 'fork');
    }
  };
  var LEN = { run: [5, 8], boost: [8, 10], blocks: [10, 16], holes: [10, 14], narrow: [10, 14], gap: [0, 0], hurdles: [10, 15], ramp: [0, 0], movers: [12, 16], lasers: [10, 15], fork: [12, 16] };
  var HAZARD = { blocks: 1, holes: 1, narrow: 1, gap: 1, hurdles: 1, movers: 1, lasers: 1, fork: 1 };
  NS.JUMPS = { gap: 1, hurdles: 1, lasers: 1 };

  // Every move of the path from one row to the next needs both columns in both rows.
  function fixBridges(b) {
    for (var i = Math.max(1, b.rows.length - 20); i < b.rows.length; i++) {
      var p0 = b.path[i - 1], p1 = b.path[i], r0 = b.rows[i - 1], r1 = b.rows[i];
      if (r0.hole || r1.hole) continue;
      r0.m |= bit(p0) | bit(p1); r1.m |= bit(p0) | bit(p1);
    }
  }
  // Where the path moves from one column to the next the ball needs room: the columns it
  // crosses have tiles a row either side and no tall blocks two rows either side, and no
  // moving block slides into them.
  function clearCorridor(b, upTo) {
    var P = b.path, n = Math.min(upTo, b.rows.length);
    for (var k = b.cleared || 0; k < n; k++) {
      var lo = P[k], hi = P[k], j;
      for (j = Math.max(0, k - 2); j <= Math.min(P.length - 1, k + 2); j++) { lo = Math.min(lo, P[j]); hi = Math.max(hi, P[j]); }
      var r = b.rows[k];
      r.bl = r.bl.filter(function (q) { return q.low || q.c < lo || q.c > hi; });
      if (r.mv && !(r.mv.b < lo - 1 || r.mv.a > hi + 1)) {
        if (r.mv.a > hi + 1 - 1) r.mv = null;
        else if (r.mv.b >= lo - 1) { r.mv.b = lo - 2; if (r.mv.b - r.mv.a < 1) r.mv = null; }
      }
      if (!r.hole) {
        var flo = P[k], fhi = P[k];
        for (j = Math.max(0, k - 1); j <= Math.min(P.length - 1, k + 1); j++) { flo = Math.min(flo, P[j]); fhi = Math.max(fhi, P[j]); }
        for (var c = flo; c <= fhi; c++) r.m |= bit(c);
      }
    }
    b.cleared = n;
  }
  function runway(b, n, gate) {
    for (var k = 0; k < n; k++) { var r = push(b, 'runway'); if (gate && k === 2) r.gate = gate; if (k > 3 && gate !== 2) gemLine(b, r, 2); }
  }
  function piece(b) {
    var kinds = b.endless ? NS.endlessKinds(b.rows.length * TL) : b.def.kinds;
    var pick = null, tries = 0;
    while (tries++ < 10) {
      pick = kinds[Math.floor(b.rand() * kinds.length)];
      if (pick !== b.last || kinds.length === 1) break;
    }
    b.last = pick;
    var len = LEN[pick], n = len[0] + Math.floor(b.rand() * (len[1] - len[0] + 1));
    PIECES[pick](b, n);
    // a breather after a hazard piece
    if (HAZARD[pick]) PIECES.run(b, 2 + Math.floor(b.rand() * 2));
  }
  // The three star crystals: off the path by one or two columns, with the way there cleared.
  function placeBigs(b) {
    var len = b.rows.length, out = [];
    [0.3, 0.58, 0.84].forEach(function (f) {
      for (var tries = 0; tries < 140; tries++) {
        var i = Math.round(f * len) + (tries % 2 ? 1 : -1) * Math.floor(tries / 2);
        if (i < 8 || i > len - 14 || out.indexOf(i) >= 0) continue;
        var row = b.rows[i];
        if (row.gate || row.hole || row.kind === 'fork' || row.kind === 'ramp' || row.kind === 'gap') continue;
        var p = b.path[i], dir = (b.rand() < 0.5 ? -1 : 1) * (b.rand() < 0.5 ? 1 : 2), c = p + dir;
        if (c < 0 || c >= COLS) c = p - dir;
        if (c < 0 || c >= COLS) continue;
        var bad = false;
        for (var k = i - 7; k <= i + 6 && !bad; k++) { var q = b.rows[k]; if (q.hole || q.gate || q.ramp || q.kind === 'fork') bad = true; }
        if (bad) continue;
        var lo = Math.min(c, p), hi = Math.max(c, p);
        for (k = i - 7; k <= i + 6; k++) {
          var r = b.rows[k], pk = b.path[k], a = Math.min(lo, pk), z = Math.max(hi, pk);
          for (var cc = a; cc <= z; cc++) r.m |= bit(cc);
          r.bl = r.bl.filter(function (q) { return q.c < a - 1 || q.c > z + 1; });
          r.mv = null; r.lz = null;
        }
        row.big = c;
        row.gem &= ~bit(c);
        out.push(i);
        break;
      }
    });
    b.bigs = out;
  }
  NS.build = function (def, dial, seed) {
    var b = { def: def, dial: clamp(dial == null ? 0.3 : dial, 0, 1), rand: rng(seed || 1), rows: [], path: [], p: 3, hold: 0, last: null, endless: !!def.endless, gates: [0], bigs: [], shieldAt: 0 };
    runway(b, 10);
    if (b.endless) { NS.extend(b, 120); return b; }
    var gateEvery = 60, nextGate = gateEvery;
    while (b.rows.length < def.rows - 12) {
      piece(b);
      if (b.rows.length >= nextGate && b.rows.length < def.rows - 30) {
        b.gates.push(b.rows.length + 2);
        runway(b, 6, 1);
        nextGate = b.rows.length + gateEvery;
      }
    }
    b.finish = b.rows.length + 2;
    runway(b, 14, 2);
    clearCorridor(b, b.rows.length);
    placeBigs(b);
    return b;
  };
  // The endless run builds ahead as it goes; a shield bubble on the path every ~350 m.
  NS.extend = function (b, upTo) {
    while (b.rows.length < upTo) {
      piece(b);
      if (b.rows.length * TL > b.shieldAt + 350) {
        b.shieldAt = b.rows.length * TL;
        var r = push(b, 'run'); r.shield = b.p; push(b, 'run');
      }
    }
    clearCorridor(b, b.rows.length - 3);
  };

  /* ------------------------------------------------------------ a run */
  NS.create = function (def, dial, seed) {
    var b = NS.build(def, dial, seed);
    var st = {
      def: def, b: b, dial: b.dial, endless: b.endless, t: 0, d: 1, x: 0, y: 0, vx: 0, vy: 0, vz: 0,
      grounded: true, coyote: COYOTE, jumpBuf: 0, steer: 0, sunk: false, boostT: 0, ghost: 0, dead: 0,
      cp: 0, crashes: 0, gems: 0, big: 0, bigs: [], combo: 0, bestCombo: 0, pts: 0, close: 0, jumps: 0,
      shield: false, done: false, over: false, god: false, took: {}, closeSeen: {}, ev: [], zone: def.endless ? 0 : def.zone,
      len: def.endless ? 0 : b.finish * TL
    };
    st.x = colX(b.path[0]);
    st.vz = startSpeed(st);
    return st;
  };
  function startSpeed(st) { return targetSpeed(st) * 0.85; }
  function targetSpeed(st) {
    var f = NS.speedFactor(st.dial), base;
    if (st.endless) base = NS.endlessSpeed(st.d);
    else base = lerp(st.def.speed[0], st.def.speed[1], NS.progress(st));
    return base * f + (st.boostT > 0 ? 5 : 0);
  }
  NS.zoneAt = function (st) { return st.endless ? st.zone : st.def.zone; };
  NS.progress = function (st) { return st.len ? clamp(st.d / st.len, 0, 1) : 0; };
  NS.gateMarks = function (st) { return st.len ? st.b.gates.slice(1).map(function (i) { return i * TL / st.len; }) : []; };
  NS.rowAt = function (st, i) { if (st.endless && i >= st.b.rows.length - 40) NS.extend(st.b, i + 120); return st.b.rows[i] || null; };
  NS.pathAt = function (st, i) { NS.rowAt(st, i); return st.b.path[Math.max(0, Math.min(i, st.b.path.length - 1))]; };
  NS.moverCol = function (m, t) { var s = 0.5 - 0.5 * Math.cos(((t / m.per) + m.ph) * Math.PI * 2); return m.a + (m.b - m.a) * s; };
  NS.laserOn = function (lz, t) { var f = ((t / lz.per) + lz.ph) % 1; return f < lz.on; };
  // 0..1 before the beam comes on (for the warning flicker), else 0.
  NS.laserWarn = function (lz, t) { var f = ((t / lz.per) + lz.ph) % 1, w = 0.35 / lz.per; return f > 1 - w ? (f - (1 - w)) / w : 0; };
  NS.mult = function (combo) { return 1 + Math.min(4, Math.floor(combo / 8)); };
  NS.score = function (st) { return Math.floor(st.d) + st.pts; };
  // Is there a tile under x at distance d? (a ball a little over an edge is still held)
  NS.tileAt = function (st, x, d) {
    var r = NS.rowAt(st, Math.floor(d / TL));
    if (!r || r.hole) return false;
    if (Math.abs(x) > HALF) return false;
    return has(r.m, colOf(x)) || has(r.m, colOf(x - 0.3)) || has(r.m, colOf(x + 0.3));
  };

  NS.steer = function (st, dir) { st.steer = dir > 0 ? 1 : dir < 0 ? -1 : 0; };
  NS.jump = function (st) { if (!st.done && !st.over) st.jumpBuf = BUFFER; };

  NS.step = function (st, dt) {
    if (st.done || st.over) return;
    var n = Math.max(1, Math.round(dt / STEP)), h = dt / n;
    for (var k = 0; k < n && !st.done && !st.over; k++) tick(st, h);
  };
  function tick(st, h) {
    st.t += h;
    if (st.dead > 0) {
      st.dead -= h;
      if (st.dead <= 0) respawn(st);
      return;
    }
    if (st.ghost > 0) st.ghost -= h;
    if (st.boostT > 0) st.boostT -= h;
    if (st.jumpBuf > 0) st.jumpBuf -= h;
    // sideways: quick to answer, rails at both edges
    var want = st.steer * SIDE;
    st.vx += clamp(want - st.vx, -SIDE_ACC * h, SIDE_ACC * h);
    st.x += st.vx * h;
    var lim = HALF - R;
    if (st.x < -lim) { st.x = -lim; st.vx = 0; }
    if (st.x > lim) { st.x = lim; st.vx = 0; }
    // forward
    st.vz += (targetSpeed(st) - st.vz) * Math.min(1, h * 1.6);
    var d0 = st.d;
    st.d += st.vz * h;
    var i = Math.floor(st.d / TL), row = NS.rowAt(st, i);
    if (st.endless) {
      var z = Math.floor(st.d / NS.ZONE_M) % NS.ZONES.length;
      if (z !== st.zone) { st.zone = z; st.ev.push({ type: 'zone', zone: z }); }
    }
    // up and down
    var under = NS.tileAt(st, st.x, st.d);
    // a ramp is a wedge: a ball rolling or hopping low over it is thrown up too
    if (row && row.ramp && has(row.ramp, colOf(st.x)) && st.y < 0.7 && !st.sunk && st.vy < RAMP_V * 0.8) {
      st.grounded = false; st.vy = RAMP_V; st.y = Math.max(0, st.y); st.jumpBuf = 0; st.ev.push({ type: 'ramp' });
    }
    if (st.grounded) {
      if (!under) { st.coyote -= h; if (st.coyote <= 0) { st.grounded = false; st.vy = 0; } }
      else {
        st.coyote = COYOTE;
        var c = colOf(st.x);
        if (row && row.boost && has(row.boost, c)) { if (st.boostT <= 0) st.ev.push({ type: 'boost' }); st.boostT = 1.4; }
      }
      if (st.grounded && st.jumpBuf > 0) { st.grounded = false; st.vy = JUMP_V; st.jumpBuf = 0; st.jumps++; st.ev.push({ type: 'jump' }); }
    } else {
      st.vy -= G * h;
      st.y += st.vy * h;
      if (st.y <= 0 && st.vy < 0) {
        if (under && !st.sunk) { st.y = 0; st.vy = 0; st.grounded = true; st.coyote = COYOTE; st.ev.push({ type: 'land' }); }
        else if (st.y < -0.35) st.sunk = true;
      }
      if (st.sunk && st.y < -3) return crash(st, 'fall');
    }
    // red blocks (tall ones from end to end of their row, low ones a thin wall), and movers
    for (var j = Math.floor((st.d - R) / TL); j <= Math.floor((st.d + R) / TL); j++) {
      var q = NS.rowAt(st, j);
      if (!q) continue;
      for (var bI = 0; bI < q.bl.length; bI++) {
        var bl = q.bl[bI], zc = j * TL + TL / 2, depth = bl.low ? HURDLE_D : TL;
        if (Math.abs(st.d - zc) > depth / 2 + R * 0.8) continue;
        var dx = Math.abs(st.x - colX(bl.c));
        if (dx < TW / 2 + R * 0.7 && st.y < bl.h) return crash(st, 'block');
        if (!bl.low && dx < TW / 2 + R + 0.5) close(st, j * COLS + bl.c);
      }
      if (q.mv) {
        var mx = colX(NS.moverCol(q.mv, st.t)), mz = j * TL + TL / 2;
        if (Math.abs(st.d - mz) < TL / 2 + R * 0.8) {
          var mdx = Math.abs(st.x - mx);
          if (mdx < TW / 2 + R * 0.7 && st.y < q.mv.h) return crash(st, 'block');
          if (mdx < TW / 2 + R + 0.5) close(st, j * COLS + 99);
        }
      }
      if (q.lz && Math.abs(st.d - (j * TL + TL / 2)) < 0.15 + R * 0.8 && NS.laserOn(q.lz, st.t) && st.y < LASER_TOP) return crash(st, 'laser');
    }
    // pick-ups in the rows the ball is passing
    for (j = Math.floor((st.d - 1.2) / TL); j <= Math.floor((st.d + 1.2) / TL); j++) {
      var pr = NS.rowAt(st, j);
      if (!pr) continue;
      var gz = j * TL + TL / 2;
      if (Math.abs(st.d - gz) > 1.0) continue;
      var key = st.took[j] || 0;
      for (var gc = 0; gc < COLS; gc++) {
        if (!has(pr.gem, gc) || (key >> gc) & 1) continue;
        if (Math.abs(st.x - colX(gc)) < 1.0 && st.y < 1.4) { key |= bit(gc); gem(st, false); }
      }
      for (var a = 0; a < pr.air.length; a++) {
        if ((key >> (8 + a)) & 1) continue;
        var ag = pr.air[a];
        if (Math.abs(st.x - colX(ag.c)) < 1.1 && Math.abs(st.y + R - ag.y) < 1.0) { key |= 1 << (8 + a); gem(st, true); }
      }
      if (pr.big >= 0 && !((key >> 12) & 1) && Math.abs(st.x - colX(pr.big)) < 1.0 && st.y < 1.8) {
        key |= 1 << 12; st.big++; st.bigs.push(j); st.pts += 25 * NS.mult(st.combo);
        st.ev.push({ type: 'big', n: st.big });
      }
      if (pr.shield >= 0 && !((key >> 13) & 1) && Math.abs(st.x - colX(pr.shield)) < 1.1 && st.y < 1.8) {
        key |= 1 << 13;
        if (!st.shield) { st.shield = true; st.ev.push({ type: 'shield' }); }
      }
      st.took[j] = key;
    }
    // gates and the finish
    var r0 = Math.floor(d0 / TL), r1 = Math.floor(st.d / TL);
    for (var gi = r0 + 1; gi <= r1; gi++) {
      var gr = NS.rowAt(st, gi);
      if (gr && gr.gate === 1 && gi > st.cp) { st.cp = gi; st.ev.push({ type: 'gate', row: gi }); }
      if (gr && gr.gate === 2) { st.done = true; st.ev.push({ type: 'finish', stars: NS.stars(st) }); return; }
    }
  }
  function gem(st, air) {
    st.gems++; st.combo++; st.bestCombo = Math.max(st.bestCombo, st.combo);
    var m = NS.mult(st.combo);
    st.pts += (air ? 3 : 1) * m;
    st.ev.push({ type: 'gem', air: air, combo: st.combo, mult: m });
  }
  function close(st, id) {
    if (st.closeSeen[id] || st.ghost > 0) return;
    st.closeSeen[id] = true;
    st.close++; st.combo += 2; st.bestCombo = Math.max(st.bestCombo, st.combo);
    st.pts += 2 * NS.mult(st.combo);
    st.ev.push({ type: 'close', combo: st.combo });
  }
  // Back on the path at the next row that has a tile there (a shield or god mode).
  function rescue(st) {
    var i = Math.floor(st.d / TL) + 1;
    for (var k = 0; k < 40; k++, i++) {
      var r = NS.rowAt(st, i), p = NS.pathAt(st, i);
      if (r && !r.hole && has(r.m, p) && !r.bl.some(function (q) { return q.c === p; })) break;
    }
    st.d = i * TL + TL / 2; st.x = colX(NS.pathAt(st, i)); st.y = 0; st.vy = 0; st.vx = 0;
    st.grounded = true; st.sunk = false; st.coyote = COYOTE;
  }
  function crash(st, why) {
    if (st.god || st.ghost > 0) { if (why === 'fall') rescue(st); return; }
    st.crashes++;
    st.combo = 0;
    st.ev.push({ type: 'crash', why: why, x: st.x, y: st.y, d: st.d });
    if (st.endless) {
      if (st.shield) {
        st.shield = false; st.ghost = 1.6;
        if (why === 'fall') rescue(st);
        st.ev.push({ type: 'saved' });
        return;
      }
      st.over = true;
      st.ev.push({ type: 'over', score: NS.score(st), dist: Math.floor(st.d) });
      return;
    }
    st.dead = 0.9;
  }
  function respawn(st) {
    var i = st.cp, p = st.b.path[i];
    st.dead = 0;
    st.d = i * TL + TL / 2; st.x = colX(p); st.y = 0; st.vx = 0; st.vy = 0;
    st.grounded = true; st.sunk = false; st.coyote = COYOTE; st.jumpBuf = 0; st.boostT = 0;
    st.vz = startSpeed(st); st.ghost = 1.2;
    st.ev.push({ type: 'respawn', row: i });
  }

  // Stars on a slope: the finish, all three star crystals, and at most one crash.
  NS.stars = function (st) { return st.endless ? 0 : 1 + (st.big >= 3 ? 1 : 0) + (st.crashes <= 1 ? 1 : 0); };

  /* ------------------------------------------------------------ saves */
  NS.BALLS = [{ id: 'neon', need: 0, c: 0x19e6ff }, { id: 'sun', need: 4, c: 0xffd23f }, { id: 'lime', need: 9, c: 0x7dff3a },
    { id: 'rose', need: 15, c: 0xff4fa0 }, { id: 'violet', need: 21, c: 0xb57bff }, { id: 'ice', need: 28, c: 0xbdf4ff },
    { id: 'ember', need: 35, c: 0xff6a2a }, { id: 'prism', need: 42, c: 0xffffff }];
  function blank() { var a = []; for (var i = 0; i < NS.COUNT; i++) a.push(0); return a; }
  // v3 has 15 slopes; v2 had 12 in the same order, so its stars and crystals carry over. The
  // first game kept only gems and a best distance.
  NS.loadSave = function (raw) {
    var s = { v: 3, stars: blank(), big: blank(), best: 0, gems: 0, ball: 'neon', coach: false, jumpCoach: false };
    if (!raw || typeof raw !== 'object') return s;
    if (typeof raw.gems === 'number' && raw.gems >= 0 && raw.gems < 1e9) s.gems = Math.floor(raw.gems);
    if (typeof raw.best === 'number' && raw.best >= 0 && raw.best < 1e7) s.best = Math.floor(raw.best);
    if (raw.v !== 2 && raw.v !== 3) { if (raw.runs > 0) s.coach = true; return s; }
    for (var i = 0; i < NS.COUNT; i++) {
      var v = raw.stars && raw.stars[i], k = raw.big && raw.big[i];
      if (typeof v === 'number' && v >= 0 && v <= 3) s.stars[i] = Math.floor(v);
      if (typeof k === 'number' && k >= 0 && k <= 3) s.big[i] = Math.floor(k);
    }
    if (raw.coach === true) s.coach = true;
    if (raw.jumpCoach === true) s.jumpCoach = true;
    var tot = NS.totalStars(s);
    if (NS.BALLS.some(function (b) { return b.id === raw.ball && b.need <= tot; })) s.ball = raw.ball;
    return s;
  };
  NS.totalStars = function (s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); };
  NS.unlocked = function (s) { var k = 0; for (var i = 0; i < NS.COUNT; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(NS.COUNT - 1, k); };
  NS.endlessOpen = function (s) { return s.stars[NS.PER - 1] > 0 || s.best > 0; };
  NS.record = function (s, idx, res) {
    var before = NS.unlocked(s), tot = NS.totalStars(s), open = NS.endlessOpen(s), out = { newStars: 0, opened: -1, ball: null, endless: false };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    s.big[idx] = Math.max(s.big[idx], res.big || 0);
    s.gems += res.gems || 0;
    var now = NS.totalStars(s);
    NS.BALLS.forEach(function (b) { if (b.need > tot && b.need <= now) out.ball = b.id; });
    if (NS.unlocked(s) > before) out.opened = NS.unlocked(s);
    if (!open && NS.endlessOpen(s)) out.endless = true;
    return out;
  };
  NS.recordEndless = function (s, score, gems) {
    var best = Math.floor(score) > s.best;
    if (best) s.best = Math.floor(score);
    s.gems += gems || 0;
    return { newBest: best };
  };

  if (typeof module === 'object' && module.exports) module.exports = NS;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/* سلك الشرارة — the pure rules (no DOM, no Kit). The spark follows the pointer (or the arrow
 * keys) along a neon wire track. Touching a wall, a gate or a shock orb sends it back to the
 * last lantern; the lamp at the end is the goal. A pointer that rushes far ahead simply lets
 * go of the spark, which waits, safe, to be picked up again: a flick can never jump a wall.
 * Exposes window.SH (and module.exports for Node). Levels come from levels.js. */
(function (root) {
  'use strict';
  var SH = root.SH = root.SH || {};
  var W = 1280, H = 720, TOP = 92, STEP = 4, R = 10, ORB_R = 15, GATE_T = 9;
  var PICK = 34, LET_GO = 170, SPEED = 1500, KEY_SPEED = 290;
  SH.W = W; SH.H = H; SH.TOP = TOP; SH.R = R; SH.ORB_R = ORB_R;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }

  /* ------------------------------------------------------------ track geometry */
  // A smooth Catmull-Rom curve through the points.
  function smooth(p) {
    var out = [];
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
      var n = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3));
      for (var k = 0; k < n; k++) {
        var t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([
          0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
        ]);
      }
    }
    out.push(p[p.length - 1].slice(0, 2));
    return out;
  }
  // Straight legs with round corners of radius rad (zigzags that stay fair).
  function fillet(p, rad) {
    var out = [p[0].slice(0, 2)];
    for (var i = 1; i < p.length - 1; i++) {
      var a = p[i - 1], b = p[i], c = p[i + 1];
      var ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1];
      var lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      ux /= lu; uy /= lu; vx /= lv; vy /= lv;
      var ang = Math.acos(clamp(ux * vx + uy * vy, -1, 1));
      var cut = Math.min(rad / Math.tan(ang / 2), lu * 0.48, lv * 0.48);
      var r = cut * Math.tan(ang / 2);
      var sx = b[0] + ux * cut, sy = b[1] + uy * cut, ex = b[0] + vx * cut, ey = b[1] + vy * cut;
      var bx = ux + vx, by = uy + vy, bl = Math.hypot(bx, by) || 1, d = r / Math.sin(ang / 2);
      var cx = b[0] + bx / bl * d, cy = b[1] + by / bl * d;
      var a0 = Math.atan2(sy - cy, sx - cx), a1 = Math.atan2(ey - cy, ex - cx), da = a1 - a0;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      var n = Math.max(3, Math.ceil(Math.abs(da) * r / 3));
      for (var k = 0; k <= n; k++) { var q = a0 + da * k / n; out.push([cx + Math.cos(q) * r, cy + Math.sin(q) * r]); }
    }
    out.push(p[p.length - 1].slice(0, 2));
    return out;
  }
  // Even samples every STEP px with unit normals (left of the way) and arc length.
  function resample(pts) {
    var xs = [], ys = [], acc = 0, want = 0;
    xs.push(pts[0][0]); ys.push(pts[0][1]);
    for (var i = 1; i < pts.length; i++) {
      var ax = pts[i - 1][0], ay = pts[i - 1][1], bx = pts[i][0], by = pts[i][1], seg = Math.hypot(bx - ax, by - ay);
      while (want + STEP <= acc + seg) {
        want += STEP;
        var t = (want - acc) / seg;
        xs.push(ax + (bx - ax) * t); ys.push(ay + (by - ay) * t);
      }
      acc += seg;
    }
    var last = pts[pts.length - 1];
    if (Math.hypot(last[0] - xs[xs.length - 1], last[1] - ys[ys.length - 1]) > 0.5) { xs.push(last[0]); ys.push(last[1]); }
    var n = xs.length, nx = new Array(n), ny = new Array(n), ss = new Array(n);
    ss[0] = 0;
    for (var j = 1; j < n; j++) ss[j] = ss[j - 1] + Math.hypot(xs[j] - xs[j - 1], ys[j] - ys[j - 1]);
    for (var k = 0; k < n; k++) {
      var p = xs[Math.max(0, k - 1)], q = ys[Math.max(0, k - 1)], u = xs[Math.min(n - 1, k + 1)], v = ys[Math.min(n - 1, k + 1)];
      var dx = u - p, dy = v - q, l = Math.hypot(dx, dy) || 1;
      nx[k] = dy / l; ny[k] = -dx / l;
    }
    return { xs: xs, ys: ys, nx: nx, ny: ny, ss: ss, len: ss[n - 1] };
  }

  // The difficulty dial (0 easy .. 1 hard) as track settings.
  function params(level) {
    var d = clamp(level == null ? 0.3 : level, 0, 1);
    return { width: lerp(1.28, 0.9, d), speed: lerp(0.72, 1.15, d), cpGap: Math.round(lerp(250, 420, d)), level: d };
  }

  // Builds a playable track from a level definition (levels.js) and difficulty params.
  function build(def, P) {
    P = P || params(0.3);
    var base = def.line ? fillet(def.p, def.round || Math.max(70, def.w * 1.45)) : smooth(def.p);
    var T = resample(base);
    var L = {
      def: def, P: P, xs: T.xs, ys: T.ys, nx: T.nx, ny: T.ny, ss: T.ss, len: T.len, n: T.xs.length,
      hw: Math.round(def.w * P.width), gates: [], orbs: [], pulses: [], flies: [], cps: []
    };
    var i;
    (def.gates || []).forEach(function (g) {
      L.gates.push({ s: g[0] * L.len, side: g[1] < 0 ? -1 : 1, period: (g[2] || 3) / P.speed, phase: g[3] || 0, open: g[4] || 0.5 });
    });
    (def.orbs || []).forEach(function (o) {
      L.orbs.push({ s: o[0] * L.len, period: (o[1] || 2.6) / P.speed, phase: o[2] || 0 });
    });
    (def.pulse || []).forEach(function (q) {
      L.pulses.push({ s0: q[0] * L.len, s1: q[1] * L.len, squeeze: q[2] || 0.45, period: (q[3] || 2.4) / P.speed, phase: q[4] || 0 });
    });
    (def.flies || []).forEach(function (f) { L.flies.push({ s: f[0] * L.len, off: clamp(f[1] || 0, -0.6, 0.6) }); });
    L.flies.forEach(function (f) { var a = at(L, f.s); f.x = a.x + a.nx * f.off * L.hw; f.y = a.y + a.ny * f.off * L.hw; });
    // Lanterns: one every cpGap px, and one just before every gate and orb.
    var marks = [0];
    for (var s = P.cpGap; s < L.len - 140; s += P.cpGap) marks.push(s);
    L.gates.forEach(function (g) { marks.push(g.s - 70); });
    L.orbs.forEach(function (o) { marks.push(o.s - 80); });
    marks.sort(function (a, b) { return a - b; });
    for (i = 0; i < marks.length; i++) {
      var m = clamp(marks[i], 0, L.len - 140);
      if (L.cps.length && m - L.cps[L.cps.length - 1].s < 90) continue;
      if (hazardNear(L, m, 60)) continue;
      var c = at(L, m);
      L.cps.push({ s: m, x: c.x, y: c.y });
    }
    var e = at(L, L.len);
    L.start = { x: L.xs[0], y: L.ys[0] };
    L.end = { x: e.x, y: e.y };
    return L;
  }
  function hazardNear(L, s, gap) {
    for (var i = 0; i < L.gates.length; i++) if (Math.abs(L.gates[i].s - s) < gap) return true;
    for (var j = 0; j < L.orbs.length; j++) if (Math.abs(L.orbs[j].s - s) < gap) return true;
    return false;
  }

  // A point of the centre line at arc length s, with its normal.
  function at(L, s) {
    s = clamp(s, 0, L.len);
    var i = Math.min(L.n - 2, Math.max(0, Math.floor(s / STEP)));
    while (i < L.n - 2 && L.ss[i + 1] < s) i++;
    while (i > 0 && L.ss[i] > s) i--;
    var seg = L.ss[i + 1] - L.ss[i] || 1, t = clamp((s - L.ss[i]) / seg, 0, 1);
    return { x: lerp(L.xs[i], L.xs[i + 1], t), y: lerp(L.ys[i], L.ys[i + 1], t), nx: lerp(L.nx[i], L.nx[i + 1], t), ny: lerp(L.ny[i], L.ny[i + 1], t), i: i, hw: L.hw };
  }

  // The nearest point of the centre line to (x, y), searching only near sample index i
  // (so a spark can never hop to the next leg of a zigzag).
  function nearest(L, x, y, i, span) {
    var lo = Math.max(0, i - span), hi = Math.min(L.n - 2, i + span), best = 1e9, bi = i, bs = 0, bu = 0;
    for (var k = lo; k <= hi; k++) {
      var ax = L.xs[k], ay = L.ys[k], dx = L.xs[k + 1] - ax, dy = L.ys[k + 1] - ay, ll = dx * dx + dy * dy || 1;
      var t = clamp(((x - ax) * dx + (y - ay) * dy) / ll, 0, 1);
      var px = ax + dx * t, py = ay + dy * t, d = (x - px) * (x - px) + (y - py) * (y - py);
      if (d < best) { best = d; bi = k; bs = L.ss[k] + t * Math.sqrt(ll); bu = (x - px) * L.nx[k] + (y - py) * L.ny[k]; }
    }
    return { i: bi, s: bs, d: Math.sqrt(best), u: bu };
  }

  /* ------------------------------------------------------------ moving parts */
  function wave(t, period, phase) { return 0.5 - 0.5 * Math.cos((t / period + phase) * Math.PI * 2); }
  // Half-width at s and time t (breathing walls squeeze in, never below a safe centre lane).
  function halfWidth(L, s, t) {
    var hw = L.hw;
    for (var i = 0; i < L.pulses.length; i++) {
      var q = L.pulses[i];
      if (s < q.s0 - 40 || s > q.s1 + 40) continue;
      var ramp = s < q.s0 ? 1 - (q.s0 - s) / 40 : s > q.s1 ? 1 - (s - q.s1) / 40 : 1;
      var k = 1 - q.squeeze * wave(t, q.period, q.phase) * ramp;
      hw = Math.min(hw, Math.max(R + 12, L.hw * k));
    }
    return hw;
  }
  // How far a gate's bar reaches across the track (0 open .. 1 shut), at time t.
  function gateShut(g, t) {
    var x = ((t / g.period + g.phase) % 1 + 1) % 1, open = g.open;
    // open for the first `open` share of the cycle, then slides shut, waits, slides open
    if (x < open) return 0;
    var y = (x - open) / (1 - open);
    return y < 0.25 ? y / 0.25 : y < 0.75 ? 1 : 1 - (y - 0.75) / 0.25;
  }
  function orbPos(L, o, t) {
    var a = at(L, o.s), amp = L.hw - ORB_R - 3, u = amp * Math.sin((t / o.period + o.phase) * Math.PI * 2);
    return { x: a.x + a.nx * u, y: a.y + a.ny * u, u: u, amp: amp };
  }
  // Everything that moves, placed at time t, for drawing.
  function parts(w) {
    var L = w.L, t = w.t, out = { gates: [], orbs: [] };
    L.gates.forEach(function (g) {
      var a = at(L, g.s);
      out.gates.push({ x: a.x, y: a.y, nx: a.nx, ny: a.ny, side: g.side, shut: gateShut(g, t), hw: halfWidth(L, g.s, t) });
    });
    L.orbs.forEach(function (o) { out.orbs.push(orbPos(L, o, t)); });
    return out;
  }

  /* ------------------------------------------------------------ a try */
  function create(L) {
    return {
      L: L, x: L.start.x, y: L.start.y, i: 0, s: 0, best: 0, state: 'wait', cp: 0, touches: 0,
      t: 0, clock: 0, started: false, dragged: 0, grabs: 0, flies: L.flies.map(function () { return false; }),
      zap: null, ev: [], done: false
    };
  }
  // Is the spark at (x, y) (centre line index hint i) touching anything right now?
  function hit(w, x, y, i) {
    var L = w.L, near = nearest(L, x, y, i, 8);
    if (near.d > halfWidth(L, near.s, w.t) - R) return { why: 'wall', near: near };
    for (var g = 0; g < L.gates.length; g++) {
      var G = L.gates[g], sh = gateShut(G, w.t);
      if (sh <= 0 || Math.abs(near.s - G.s) > R + GATE_T) continue;
      var hw = halfWidth(L, G.s, w.t), reach = hw * 2 * sh;
      var u = near.u * G.side;              // the spark's distance towards the gate's own wall
      if (u + R > hw - reach) return { why: 'gate', near: near };
    }
    for (var k = 0; k < L.orbs.length; k++) {
      var o = orbPos(L, L.orbs[k], w.t);
      if (Math.hypot(o.x - x, o.y - y) < R + ORB_R) return { why: 'orb', near: near };
    }
    return { why: '', near: near };
  }

  function zap(w, why, x, y) {
    var c = w.L.cps[w.cp];
    w.touches++;
    w.state = 'zap';
    w.zap = { t: 0, x0: x, y0: y, x1: c.x, y1: c.y, why: why };
    w.ev.push({ type: 'zap', why: why, x: x, y: y, touches: w.touches });
  }

  // Moves a held spark towards (tx, ty) in small steps, stopping at the first touch.
  function move(w, tx, ty, maxDist) {
    var L = w.L, dx = tx - w.x, dy = ty - w.y, dist = Math.hypot(dx, dy);
    if (dist < 0.01) return;
    var go = Math.min(dist, maxDist), n = Math.ceil(go / 3);
    for (var k = 1; k <= n; k++) {
      var x = w.x + dx / dist * (go / n), y = w.y + dy / dist * (go / n);
      var h = hit(w, x, y, w.i);
      if (h.why) { zap(w, h.why, x, y); return; }
      w.dragged += Math.hypot(x - w.x, y - w.y);
      w.x = x; w.y = y; w.i = h.near.i; w.s = h.near.s;
      if (w.s > w.best) w.best = w.s;
      progress(w);
      if (w.done) return;
    }
  }
  function progress(w) {
    var L = w.L;
    while (w.cp + 1 < L.cps.length && w.s >= L.cps[w.cp + 1].s) { w.cp++; w.ev.push({ type: 'lantern', cp: w.cp, x: L.cps[w.cp].x, y: L.cps[w.cp].y }); }
    for (var f = 0; f < L.flies.length; f++) {
      if (!w.flies[f] && Math.hypot(L.flies[f].x - w.x, L.flies[f].y - w.y) < R + 16) {
        w.flies[f] = true;
        w.ev.push({ type: 'fly', x: L.flies[f].x, y: L.flies[f].y, got: w.flies.filter(Boolean).length });
      }
    }
    if (w.s >= L.len - 18) {
      w.done = true;
      w.state = 'done';
      w.ev.push({ type: 'win', touches: w.touches, stars: stars(w.touches), clock: w.clock });
    }
  }

  // One step. input: { x, y, inside } pointer in logical px, kx, ky arrow-key direction.
  function step(w, dt, input) {
    if (w.done) return;
    input = input || {};
    w.t += dt;
    if (w.started) w.clock += dt;
    if (w.state === 'zap') {
      w.zap.t += dt;
      var q = Math.min(1, w.zap.t / 0.6), e = q * q * (3 - 2 * q);
      w.x = lerp(w.zap.x0, w.zap.x1, e); w.y = lerp(w.zap.y0, w.zap.y1, e);
      if (q >= 1) {
        var c = w.L.cps[w.cp];
        w.x = c.x; w.y = c.y; w.s = c.s; w.i = at(w.L, c.s).i; w.state = 'wait'; w.zap = null;
        w.ev.push({ type: 'back', cp: w.cp });
      }
      return;
    }
    var keys = input.kx || input.ky;
    if (keys) {
      var kl = Math.hypot(input.kx || 0, input.ky || 0) || 1;
      if (w.state !== 'held') { w.state = 'held'; w.grabs++; w.started = true; w.ev.push({ type: 'grab', keys: true }); }
      w.viaKeys = true;
      move(w, w.x + (input.kx || 0) / kl * 1000, w.y + (input.ky || 0) / kl * 1000, KEY_SPEED * dt);
      if (w.state !== 'held') return;
    } else if (w.state === 'held' && w.viaKeys) {
      // held by the keys: the pointer takes over only by touching the spark
      if (input.inside && Math.hypot(input.x - w.x, input.y - w.y) <= PICK) w.viaKeys = false;
    } else if (input.inside) {
      var d = Math.hypot(input.x - w.x, input.y - w.y);
      if (w.state === 'wait' && d <= PICK) { w.state = 'held'; w.grabs++; w.started = true; w.viaKeys = false; w.ev.push({ type: 'grab' }); }
      if (w.state === 'held' && !w.viaKeys) {
        if (d > LET_GO) { w.state = 'wait'; w.ev.push({ type: 'drop', why: 'far' }); }
        else move(w, input.x, input.y, SPEED * dt);
      }
    } else if (w.state === 'held' && !w.viaKeys) {
      w.state = 'wait';
      w.ev.push({ type: 'drop', why: 'out' });
    }
    // Moving parts can reach a held spark that is standing still too.
    if (w.state === 'held') {
      var h = hit(w, w.x, w.y, w.i);
      if (h.why) zap(w, h.why, w.x, w.y);
    }
  }
  // Lets go of the spark where it is (focus lost, pause, pointer up on touch screens).
  function drop(w, why) {
    if (w && w.state === 'held') { w.state = 'wait'; w.ev.push({ type: 'drop', why: why || 'out' }); }
  }

  function stars(touches) { return touches === 0 ? 3 : touches <= 2 ? 2 : 1; }

  /* ------------------------------------------------------------ saves */
  var SKINS = [
    { id: 'sun', color: '#ffe14d', need: 0 }, { id: 'mint', color: '#5dffb0', need: 9 },
    { id: 'pink', color: '#ff7ad9', need: 24 }, { id: 'sky', color: '#59d8ff', need: 42 },
    { id: 'fire', color: '#ff8a3d', need: 63 }, { id: 'rainbow', color: 'rainbow', need: 84 }
  ];
  SH.SKINS = SKINS;
  function count() { return (SH.LEVELS || []).length; }
  function loadSave(raw) {
    var n = count(), s = { v: 2, stars: [], flies: [], best: [], skin: 'sun', coach: false, last: 0 };
    for (var i = 0; i < n; i++) { s.stars.push(0); s.flies.push(0); s.best.push(0); }
    if (!raw || typeof raw !== 'object') return s;
    for (var j = 0; j < n; j++) {
      var st = raw.stars && raw.stars[j], fl = raw.flies && raw.flies[j], b = raw.best && raw.best[j];
      if (typeof st === 'number' && st >= 0 && st <= 3) s.stars[j] = Math.floor(st);
      if (typeof fl === 'number' && fl >= 0 && fl <= 9) s.flies[j] = Math.floor(fl);
      if (typeof b === 'number' && b > 0 && b < 3600) s.best[j] = Math.round(b * 10) / 10;
    }
    if (raw.coach === true) s.coach = true;
    if (typeof raw.last === 'number' && raw.last >= 0 && raw.last < n) s.last = Math.floor(raw.last);
    if (typeof raw.skin === 'string' && skinOpen(s, raw.skin)) s.skin = raw.skin;
    return s;
  }
  function totalStars(s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); }
  function unlocked(s) { var k = 0; for (var i = 0; i < s.stars.length; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(s.stars.length - 1, k); }
  function skinOpen(s, id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return totalStars(s) >= SKINS[i].need; return false; }
  function record(s, idx, res) {
    var before = totalStars(s), openBefore = unlocked(s), out = { newStars: 0, newBest: false, opened: -1, skin: null };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    if (res.flies > s.flies[idx]) s.flies[idx] = res.flies;
    if (!s.best[idx] || res.time < s.best[idx]) { out.newBest = !!s.best[idx]; s.best[idx] = Math.round(res.time * 10) / 10; }
    if (unlocked(s) > openBefore) out.opened = unlocked(s);
    var after = totalStars(s);
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].need > before && SKINS[i].need <= after) out.skin = SKINS[i];
    return out;
  }

  SH.params = params; SH.build = build; SH.at = at; SH.nearest = nearest; SH.halfWidth = halfWidth; SH.gateShut = gateShut;
  SH.orbPos = orbPos; SH.parts = parts; SH.create = create; SH.step = step; SH.drop = drop; SH.hit = hit; SH.stars = stars;
  SH.loadSave = loadSave; SH.totalStars = totalStars; SH.unlocked = unlocked; SH.skinOpen = skinOpen; SH.record = record;
  SH.smooth = smooth; SH.fillet = fillet;
  if (typeof module === 'object' && module.exports) module.exports = SH;
})(typeof window !== 'undefined' ? window : this);

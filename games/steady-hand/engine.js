/* سلك الشرارة — the pure rules (no page, no timers, no randomness of its own).
 *
 * Wires: a little spark rides a glowing neon tube from the right of the picture to the
 * sleeping lamp on the left. It waits until the pointer touches it (no button), then
 * follows; a pointer that rushes far ahead lets go and the spark waits, safe. Touching a
 * wall, a sliding gate or a shock orb costs one battery cell: bzzt, the spark bounces back
 * to the middle of the tube and waits to be picked up again. Only an empty battery sends it
 * back to the last lantern, and every lantern fills the battery again. Stars count the
 * touches; a quick hand also beats the wire's gold time for a crown.
 *
 * Wire Rush: an endless wire that scrolls by itself, faster and narrower the further it
 * goes. The spark follows the pointer on screen; three touches and the run is over.
 *
 * Exposes SH (and module.exports for Node). Levels come from levels.js. */
(function (root) {
  'use strict';
  var SH = root.SH = root.SH || {};
  var W = 1280, H = 720, TOP = 92, STEP = 4, R = 10, ORB_R = 15, GATE_T = 9;
  var PICK = 40, LET_GO = 170, SPEED = 1500, KEY_SPEED = 300;
  var BOUNCE_T = 0.22, STUN_T = 0.3, HOME_T = 0.55, GRACE = 0.5;
  SH.W = W; SH.H = H; SH.TOP = TOP; SH.R = R; SH.ORB_R = ORB_R; SH.PICK = PICK; SH.STEP = STEP;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function ease(q) { return q * q * (3 - 2 * q); }

  /* ------------------------------------------------------------ track geometry */
  // A smooth Catmull-Rom curve through the points.
  function smooth(p) {
    var out = [];
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[Math.max(0, i - 1)], p1 = p[i], p2 = p[i + 1], p3 = p[Math.min(p.length - 1, i + 2)];
      var n = Math.max(4, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3));
      for (var k = 0; k < n; k++) {
        var t = k / n;
        out.push([cr(p0[0], p1[0], p2[0], p3[0], t), cr(p0[1], p1[1], p2[1], p3[1], t)]);
      }
    }
    out.push(p[p.length - 1].slice(0, 2));
    return out;
  }
  function cr(a, b, c, d, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
  }
  function crSlope(a, b, c, d, t) {
    return 0.5 * ((-a + c) + 2 * (2 * a - 5 * b + 4 * c - d) * t + 3 * (-a + 3 * b - 3 * c + d) * t * t);
  }
  // Straight legs joined by round corners of radius rad (zigzags that stay fair).
  function fillet(p, rad) {
    var out = [p[0].slice(0, 2)];
    for (var i = 1; i < p.length - 1; i++) {
      var a = p[i - 1], b = p[i], c = p[i + 1];
      var ux = a[0] - b[0], uy = a[1] - b[1], vx = c[0] - b[0], vy = c[1] - b[1];
      var lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
      ux /= lu; uy /= lu; vx /= lv; vy /= lv;
      var ang = Math.acos(clamp(ux * vx + uy * vy, -1, 1));
      if (ang > Math.PI - 0.01) { out.push(b.slice(0, 2)); continue; }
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
  // Even samples every STEP px, with unit normals and arc length.
  function resample(pts) {
    var xs = [pts[0][0]], ys = [pts[0][1]], acc = 0, want = 0;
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
    var n = xs.length, nx = [], ny = [], ss = [0];
    for (var j = 1; j < n; j++) ss.push(ss[j - 1] + Math.hypot(xs[j] - xs[j - 1], ys[j] - ys[j - 1]));
    for (var k = 0; k < n; k++) {
      var p = Math.max(0, k - 1), q = Math.min(n - 1, k + 1);
      var dx = xs[q] - xs[p], dy = ys[q] - ys[p], l = Math.hypot(dx, dy) || 1;
      nx.push(dy / l); ny.push(-dx / l);
    }
    return { xs: xs, ys: ys, nx: nx, ny: ny, ss: ss, len: ss[n - 1] };
  }

  // The difficulty dial (0 easy .. 1 hard) as track settings.
  function params(level) {
    var d = clamp(level == null ? 0.3 : level, 0, 1);
    return {
      width: lerp(1.3, 0.88, d), speed: lerp(0.75, 1.15, d), cpGap: Math.round(lerp(260, 420, d)),
      cells: d < 0.2 ? 4 : 3, level: d
    };
  }

  // Builds a playable wire from a level definition (levels.js) and difficulty params.
  function build(def, P) {
    P = P || params(0.3);
    var base = def.line ? fillet(def.p, def.round || Math.max(70, def.w * 1.45)) : smooth(def.p);
    var T = resample(base);
    var L = {
      def: def, P: P, xs: T.xs, ys: T.ys, nx: T.nx, ny: T.ny, ss: T.ss, len: T.len, n: T.xs.length,
      hw: Math.round(def.w * P.width), gates: [], orbs: [], pulses: [], bolts: [], cps: [], cells: P.cells
    };
    (def.gates || []).forEach(function (g) {
      L.gates.push({ s: g[0] * L.len, side: g[1] < 0 ? -1 : 1, period: (g[2] || 3) / P.speed, phase: g[3] || 0, open: g[4] || 0.5 });
    });
    (def.orbs || []).forEach(function (o) { L.orbs.push({ s: o[0] * L.len, period: (o[1] || 2.6) / P.speed, phase: o[2] || 0 }); });
    (def.pulse || []).forEach(function (q) {
      L.pulses.push({ s0: q[0] * L.len, s1: q[1] * L.len, squeeze: q[2] || 0.45, period: (q[3] || 2.4) / P.speed, phase: q[4] || 0 });
    });
    // Three bolts, off the middle line, never on a gate or an orb.
    [0.2, 0.5, 0.8].forEach(function (f, k) {
      var s = f * L.len, tries = 0;
      while (hazardNear(L, s, 80) && tries++ < 12) s += (tries % 2 ? 1 : -1) * tries * 24;
      var off = (k % 2 ? -0.45 : 0.45), a = at(L, s);
      L.bolts.push({ s: s, off: off, x: a.x + a.nx * off * L.hw, y: a.y + a.ny * off * L.hw });
    });
    // Lanterns: one every cpGap px and one just before every gate and orb.
    var marks = [0], i;
    for (var s = P.cpGap; s < L.len - 140; s += P.cpGap) marks.push(s);
    L.gates.forEach(function (g) { marks.push(g.s - 70); });
    L.orbs.forEach(function (o) { marks.push(o.s - 80); });
    marks.sort(function (a, b) { return a - b; });
    for (i = 0; i < marks.length; i++) {
      var m = clamp(marks[i], 0, L.len - 140);
      if (L.cps.length && m - L.cps[L.cps.length - 1].s < 100) continue;
      if (hazardNear(L, m, 60)) continue;
      var c = at(L, m);
      L.cps.push({ s: m, x: c.x, y: c.y });
    }
    var e = at(L, L.len);
    L.start = { x: L.xs[0], y: L.ys[0] };
    L.end = { x: e.x, y: e.y };
    L.par = par(L);
    return L;
  }
  function hazardNear(L, s, gap) {
    for (var i = 0; i < L.gates.length; i++) if (Math.abs(L.gates[i].s - s) < gap) return true;
    for (var j = 0; j < L.orbs.length; j++) if (Math.abs(L.orbs[j].s - s) < gap) return true;
    return false;
  }
  // The gold time: a quick, careful hand on the middle line, with a little wait at each part.
  function par(L) {
    var t = L.len / 200;
    L.gates.forEach(function (g) { t += g.period * 0.75; });
    L.orbs.forEach(function (o) { t += o.period * 0.5; });
    L.pulses.forEach(function (q) { t += q.period * 0.35; });
    return Math.ceil(t * 2) / 2 + 0.5;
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
  // Half-width at s and time t (breathing walls squeeze in, never below a safe middle lane).
  function halfWidth(L, s, t) {
    var hw = L.hw;
    for (var i = 0; i < L.pulses.length; i++) {
      var q = L.pulses[i];
      if (s < q.s0 - 40 || s > q.s1 + 40) continue;
      var ramp = s < q.s0 ? 1 - (q.s0 - s) / 40 : s > q.s1 ? 1 - (s - q.s1) / 40 : 1;
      hw = Math.min(hw, Math.max(R + 12, L.hw * (1 - q.squeeze * wave(t, q.period, q.phase) * ramp)));
    }
    return hw;
  }
  // How far a gate's bar reaches across the tube (0 open .. 1 shut), at time t.
  function gateShut(g, t) {
    var x = ((t / g.period + g.phase) % 1 + 1) % 1;
    if (x < g.open) return 0;
    var y = (x - g.open) / (1 - g.open);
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

  /* ------------------------------------------------------------ a try on a wire */
  function create(L) {
    return {
      L: L, x: L.start.x, y: L.start.y, i: 0, s: 0, best: 0, state: 'wait', cp: 0, touches: 0,
      cells: L.cells, grace: 0, danger: 0, t: 0, clock: 0, started: false, dragged: 0, grabs: 0,
      bolts: L.bolts.map(function () { return false; }), tw: null, viaKeys: false, ev: [], done: false
    };
  }
  // Is the spark at (x, y) (centre line index hint i) touching anything right now?
  function hit(w, x, y, i) {
    var L = w.L, near = nearest(L, x, y, i, 8);
    if (near.d > halfWidth(L, near.s, w.t) - R) return { why: 'wall', near: near };
    for (var g = 0; g < L.gates.length; g++) {
      var G = L.gates[g], sh = gateShut(G, w.t);
      if (sh <= 0 || Math.abs(near.s - G.s) > R + GATE_T) continue;
      var hw = halfWidth(L, G.s, w.t);
      if (near.u * G.side + R > hw - hw * 2 * sh) return { why: 'gate', near: near };
    }
    for (var k = 0; k < L.orbs.length; k++) {
      var o = orbPos(L, L.orbs[k], w.t);
      if (Math.hypot(o.x - x, o.y - y) < R + ORB_R) return { why: 'orb', near: near };
    }
    return { why: '', near: near };
  }

  // A touch: one battery cell. The spark bounces to the middle, or flies home when empty.
  function touch(w, why, x, y, near) {
    w.touches++;
    w.cells--;
    w.danger = 0;
    if (w.cells > 0) {
      var s = clamp(near.s - 6, 0, w.L.len), a = at(w.L, s);
      w.state = 'bounce';
      w.tw = { t: 0, dur: BOUNCE_T + STUN_T, x0: x, y0: y, x1: a.x, y1: a.y, s: s, i: a.i };
      w.ev.push({ type: 'zap', why: why, x: x, y: y, touches: w.touches, cells: w.cells });
    } else {
      var c = w.L.cps[w.cp];
      w.state = 'home';
      w.tw = { t: 0, dur: HOME_T, x0: x, y0: y, x1: c.x, y1: c.y, s: c.s, i: at(w.L, c.s).i };
      w.ev.push({ type: 'zap', why: why, x: x, y: y, touches: w.touches, cells: 0 });
      w.ev.push({ type: 'empty', cp: w.cp });
    }
  }

  // Moves a held spark towards (tx, ty) in small steps, stopping at the first touch.
  function move(w, tx, ty, maxDist) {
    var dx = tx - w.x, dy = ty - w.y, dist = Math.hypot(dx, dy);
    if (dist < 0.01) return;
    var go = Math.min(dist, maxDist), n = Math.ceil(go / 3);
    for (var k = 1; k <= n; k++) {
      var x = w.x + dx / dist * (go / n), y = w.y + dy / dist * (go / n);
      var h = hit(w, x, y, w.i);
      if (h.why && w.grace <= 0) { touch(w, h.why, x, y, h.near); return; }
      if (h.why) return;                     // just picked up again: wait at the wall, no touch
      w.dragged += Math.hypot(x - w.x, y - w.y);
      w.x = x; w.y = y; w.i = h.near.i; w.s = h.near.s;
      if (w.s > w.best) w.best = w.s;
      progress(w);
      if (w.done) return;
    }
  }
  function progress(w) {
    var L = w.L;
    while (w.cp + 1 < L.cps.length && w.s >= L.cps[w.cp + 1].s) {
      w.cp++;
      var full = w.cells < L.cells;
      w.cells = L.cells;
      w.ev.push({ type: 'lantern', cp: w.cp, x: L.cps[w.cp].x, y: L.cps[w.cp].y, recharge: full });
    }
    for (var b = 0; b < L.bolts.length; b++) {
      if (!w.bolts[b] && Math.hypot(L.bolts[b].x - w.x, L.bolts[b].y - w.y) < R + 16) {
        w.bolts[b] = true;
        w.ev.push({ type: 'bolt', x: L.bolts[b].x, y: L.bolts[b].y, got: w.bolts.filter(Boolean).length });
      }
    }
    if (w.s >= L.len - 18) {
      w.done = true;
      w.state = 'done';
      w.ev.push({ type: 'win', touches: w.touches, stars: stars(w.touches), clock: w.clock, crown: w.clock <= L.par });
    }
  }
  // How close the held spark is to a wall: 0 safe .. 1 about to touch.
  function closeness(w) {
    var L = w.L, near = nearest(L, w.x, w.y, w.i, 6), room = halfWidth(L, near.s, w.t) - R;
    return clamp((near.d - room * 0.5) / (room * 0.5), 0, 1);
  }

  // One step. input: { x, y, inside } pointer in picture px, kx, ky arrow-key direction.
  function step(w, dt, input) {
    if (w.done) return;
    input = input || {};
    w.t += dt;
    if (w.started) w.clock += dt;
    if (w.grace > 0) w.grace -= dt;
    if (w.state === 'bounce' || w.state === 'home') {
      var tw = w.tw;
      tw.t += dt;
      var q = ease(Math.min(1, tw.t / (w.state === 'bounce' ? BOUNCE_T : HOME_T)));
      w.x = lerp(tw.x0, tw.x1, q); w.y = lerp(tw.y0, tw.y1, q);
      if (tw.t >= tw.dur) {
        w.x = tw.x1; w.y = tw.y1; w.s = tw.s; w.i = tw.i;
        if (w.state === 'home') { w.cells = w.L.cells; w.ev.push({ type: 'back', cp: w.cp }); }
        w.state = 'wait'; w.tw = null; w.viaKeys = false;
        w.ev.push({ type: 'ready' });
      }
      return;
    }
    var keys = input.kx || input.ky;
    if (keys) {
      var kl = Math.hypot(input.kx || 0, input.ky || 0) || 1;
      if (w.state !== 'held') grab(w, true);
      w.viaKeys = true;
      move(w, w.x + (input.kx || 0) / kl * 1000, w.y + (input.ky || 0) / kl * 1000, KEY_SPEED * dt);
    } else if (w.state === 'held' && w.viaKeys) {
      // held by the keys: the pointer takes over only by touching the spark
      if (input.inside && Math.hypot(input.x - w.x, input.y - w.y) <= PICK) w.viaKeys = false;
    } else if (input.inside) {
      var d = Math.hypot(input.x - w.x, input.y - w.y);
      if (w.state === 'wait' && d <= PICK) grab(w, false);
      if (w.state === 'held') {
        if (d > LET_GO) { w.state = 'wait'; w.ev.push({ type: 'drop', why: 'far' }); }
        else move(w, input.x, input.y, SPEED * dt);
      }
    } else if (w.state === 'held') {
      w.state = 'wait';
      w.ev.push({ type: 'drop', why: 'out' });
    }
    if (w.state === 'held' && !w.done) {
      // Moving parts can reach a held spark that is standing still too.
      var h = hit(w, w.x, w.y, w.i);
      if (h.why && w.grace <= 0) touch(w, h.why, w.x, w.y, h.near);
      else w.danger = closeness(w);
    } else if (w.state !== 'held') w.danger = 0;
  }
  function grab(w, viaKeys) {
    w.state = 'held'; w.grabs++; w.started = true; w.viaKeys = viaKeys;
    if (w.touches) w.grace = GRACE;
    w.ev.push({ type: 'grab', keys: viaKeys });
  }
  // Lets go of the spark where it is (focus lost, pause, pointer up on touch screens).
  function drop(w, why) {
    if (w && w.state === 'held') { w.state = 'wait'; w.danger = 0; w.ev.push({ type: 'drop', why: why || 'out' }); }
  }
  function stars(touches) { return touches === 0 ? 3 : touches <= 2 ? 2 : 1; }

  /* ------------------------------------------------------------ Wire Rush */
  // Rush gates reach at most this share across, so a gap always stays on the other side.
  var SEG = 240, RUSH_X = 760, REACH = 0.6;
  function rng(seed) {
    var a = seed >>> 0 || 1;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function rush(P, seed) {
    P = P || params(0.3);
    var d = P.level, mid = (TOP + H) / 2;
    var r = {
      P: P, rand: rng(seed || 1), mode: 'ready', t: 0, clock: 0, cam: 0, v: lerp(105, 165, d),
      v0: lerp(105, 165, d), acc: lerp(2.6, 4.2, d), vmax: 400, hw0: Math.round(lerp(84, 64, d)), hwMin: Math.round(lerp(40, 31, d)),
      shrink: lerp(0.008, 0.012, d), ys: [mid, mid, mid, mid], items: [], nextItem: 700, cells: 3,
      x: RUSH_X, y: mid, D0: W - RUSH_X, grace: 0, bounce: 0, danger: 0, touches: 0, bolts: 0,
      dragged: 0, best: 0, score: 0, metres: 0, ev: [], over: false
    };
    extend(r);
    return r;
  }
  // Keeps the wire and its parts laid out well ahead of the picture.
  function extend(r) {
    var need = r.cam + W + SEG * 3;
    while ((r.ys.length - 2) * SEG < need) {
      var k = r.ys.length, far = k * SEG, amp = Math.min(230, 70 + far * 0.02);
      var prev = r.ys[k - 1], y = prev + (r.rand() * 2 - 1) * amp;
      r.ys.push(clamp(y, TOP + 80, H - 70));
    }
    while (r.nextItem < need) {
      var D = r.nextItem, roll = r.rand(), item;
      if (D > 1400 && roll < 0.28) item = { kind: 'orb', D: D, period: lerp(2.8, 2.0, Math.min(1, D / 9000)), phase: r.rand() };
      else if (D > 2600 && roll < 0.46) item = { kind: 'gate', D: D, side: r.rand() < 0.5 ? -1 : 1, period: 2.6, phase: r.rand(), open: 0.55 };
      else item = { kind: 'bolt', D: D, off: r.rand() < 0.5 ? -0.45 : 0.45, got: false };
      r.items.push(item);
      r.nextItem += item.kind === 'bolt' ? 260 + r.rand() * 160 : 420 + r.rand() * 260;
    }
    while (r.items.length && r.items[0].D < r.cam - 200) r.items.shift();
  }
  // The wire's centre and half-width at distance D (and its slope).
  function wire(r, D) {
    var u = Math.max(0, D) / SEG, k = Math.floor(u), t = u - k, ys = r.ys;
    var a = ys[Math.max(0, k - 1)], b = ys[k], c = ys[Math.min(ys.length - 1, k + 1)], e = ys[Math.min(ys.length - 1, k + 2)];
    return { y: cr(a, b, c, e, t), slope: crSlope(a, b, c, e, t) / SEG, hw: Math.max(r.hwMin, r.hw0 - Math.max(0, D - 900) * r.shrink) };
  }
  // Screen x of distance D (the wire runs from the right to the left of the picture).
  function rushX(r, D) { return W - (D - r.cam); }
  function rushD(r, x) { return r.cam + W - x; }
  function rushHit(r, x, y) {
    var D = rushD(r, x), wv = wire(r, D), off = (y - wv.y) / Math.sqrt(1 + wv.slope * wv.slope);
    if (Math.abs(off) > wv.hw - R) return { why: 'wall', D: D, w: wv, off: off };
    for (var i = 0; i < r.items.length; i++) {
      var it = r.items[i];
      if (Math.abs(it.D - D) > 40) continue;
      if (it.kind === 'orb') {
        var o = rushOrb(r, it);
        if (Math.hypot(o.x - x, o.y - y) < R + ORB_R) return { why: 'orb', D: D, w: wv, off: off };
      } else if (it.kind === 'gate') {
        var sh = gateShut(it, r.t) * REACH, gw = wire(r, it.D);
        if (sh > 0 && Math.abs(D - it.D) < R + GATE_T && (y - gw.y) * it.side + R > gw.hw - gw.hw * 2 * sh) return { why: 'gate', D: D, w: wv, off: off };
      }
    }
    return { why: '', D: D, w: wv, off: off };
  }
  function rushOrb(r, it) {
    var wv = wire(r, it.D), amp = wv.hw - ORB_R - 3;
    return { x: rushX(r, it.D), y: wv.y + amp * Math.sin((r.t / it.period + it.phase) * Math.PI * 2) };
  }
  function rushStep(r, dt, input) {
    if (r.over) return;
    input = input || {};
    r.t += dt;
    if (r.grace > 0) r.grace -= dt;
    if (r.mode === 'ready') {
      var keys0 = input.kx || input.ky;
      if (keys0 || (input.inside && Math.hypot(input.x - r.x, input.y - r.y) <= PICK)) { r.mode = 'run'; r.ev.push({ type: 'go' }); }
      else return;
    }
    r.clock += dt;
    r.v = Math.min(r.vmax, r.v0 + r.acc * r.clock);
    r.cam += r.v * dt;
    // the spark: towards the pointer, or by the keys
    var tx = r.x, ty = r.y, max = SPEED * dt;
    if (input.kx || input.ky) {
      var kl = Math.hypot(input.kx || 0, input.ky || 0) || 1;
      tx = r.x + (input.kx || 0) / kl * 1000; ty = r.y + (input.ky || 0) / kl * 1000; max = KEY_SPEED * 1.2 * dt;
    } else if (input.inside) { tx = input.x; ty = input.y; }
    var dx = tx - r.x, dy = ty - r.y, dist = Math.hypot(dx, dy), go = Math.min(dist, max);
    if (dist > 0.01) {
      var nx = clamp(r.x + dx / dist * go, 60, W - 40), ny = clamp(r.y + dy / dist * go, TOP + 14, H - 14);
      r.dragged += Math.hypot(nx - r.x, ny - r.y);
      r.x = nx; r.y = ny;
    }
    if (r.x > W - 40) r.x = W - 40;
    var h = rushHit(r, r.x, r.y);
    if (r.grace > 0 && h.why === 'wall') {
      // just bounced: the walls hold the spark in instead of hurting it
      var lim = h.w.hw - R - 1, cy = h.w.y + clamp(h.off, -lim, lim) * Math.sqrt(1 + h.w.slope * h.w.slope);
      r.y = cy;
    } else if (h.why && r.grace <= 0) {
      r.touches++; r.cells--;
      r.ev.push({ type: 'zap', why: h.why, x: r.x, y: r.y, cells: r.cells });
      if (r.cells <= 0) { r.over = true; r.mode = 'over'; r.ev.push({ type: 'over', score: score(r) }); return; }
      r.grace = 1.2;
      r.y = h.w.y;
    }
    // bolts
    var D = rushD(r, r.x);
    for (var i = 0; i < r.items.length; i++) {
      var it = r.items[i];
      if (it.kind !== 'bolt' || it.got || Math.abs(it.D - D) > 30) continue;
      var bw = wire(r, it.D), by = bw.y + it.off * bw.hw;
      if (Math.hypot(rushX(r, it.D) - r.x, by - r.y) < R + 18) { it.got = true; r.bolts++; r.ev.push({ type: 'bolt', x: rushX(r, it.D), y: by, got: r.bolts }); }
    }
    if (D > r.best) r.best = D;
    var m = Math.floor((r.best - r.D0) / 40);
    if (m > r.metres) { if (Math.floor(m / 50) > Math.floor(r.metres / 50)) r.ev.push({ type: 'mark', metres: Math.floor(m / 50) * 50 }); r.metres = m; }
    r.score = score(r);
    var room = h.w.hw - R;
    r.danger = h.why ? 0 : clamp((Math.abs(h.off) - room * 0.5) / (room * 0.5), 0, 1);
    extend(r);
  }
  function score(r) { return Math.max(0, r.metres) + r.bolts * 5; }
  // Everything on screen for drawing: wire samples and parts.
  function rushView(r) {
    var pts = [], items = [];
    for (var x = W + 30; x >= -30; x -= 8) { var D = rushD(r, x), wv = wire(r, D); pts.push({ x: x, y: wv.y, hw: wv.hw }); }
    r.items.forEach(function (it) {
      var x = rushX(r, it.D);
      if (x < -40 || x > W + 40) return;
      var wv = wire(r, it.D);
      if (it.kind === 'orb') { var o = rushOrb(r, it); items.push({ kind: 'orb', x: o.x, y: o.y }); }
      else if (it.kind === 'gate') {
        var nl = Math.sqrt(1 + wv.slope * wv.slope);
        items.push({ kind: 'gate', x: x, y: wv.y, nx: -wv.slope / nl, ny: 1 / nl, side: it.side, shut: gateShut(it, r.t) * REACH, hw: wv.hw });
      } else if (!it.got) items.push({ kind: 'bolt', x: x, y: wv.y + it.off * wv.hw });
    });
    return { pts: pts, items: items };
  }

  /* ------------------------------------------------------------ saves */
  var SKINS = [
    { id: 'sun', color: '#ffe14d', need: 0 }, { id: 'mint', color: '#5dffb0', need: 9 },
    { id: 'pink', color: '#ff7ad9', need: 24 }, { id: 'sky', color: '#59d8ff', need: 42 },
    { id: 'fire', color: '#ff8a3d', need: 63 }, { id: 'rainbow', color: 'rainbow', need: 84 }
  ];
  SH.SKINS = SKINS;
  function count() { return (SH.LEVELS || []).length; }
  function fill(n, v) { var a = []; for (var i = 0; i < n; i++) a.push(v); return a; }
  // v3 keeps stars, bolts, best times and crowns per wire; a v2 save (the old wires) keeps
  // its stars, spark colour and coach, while its times belonged to other wires.
  function loadSave(raw) {
    var n = count(), s = { v: 3, stars: fill(n, 0), bolts: fill(n, 0), best: fill(n, 0), crown: fill(n, false), skin: 'sun', coach: false, last: 0, rush: 0 };
    if (!raw || typeof raw !== 'object') return s;
    var v3 = raw.v === 3;
    for (var j = 0; j < n; j++) {
      var st = raw.stars && raw.stars[j];
      if (typeof st === 'number' && st >= 0 && st <= 3) s.stars[j] = Math.floor(st);
      if (!v3) continue;
      var bo = raw.bolts && raw.bolts[j], b = raw.best && raw.best[j];
      if (typeof bo === 'number' && bo >= 0 && bo <= 3) s.bolts[j] = Math.floor(bo);
      if (typeof b === 'number' && b > 0 && b < 3600) s.best[j] = Math.round(b * 10) / 10;
      if (raw.crown && raw.crown[j] === true && s.stars[j] > 0) s.crown[j] = true;
    }
    if (raw.coach === true) s.coach = true;
    if (typeof raw.last === 'number' && raw.last >= 0 && raw.last < n) s.last = Math.floor(raw.last);
    if (v3 && typeof raw.rush === 'number' && raw.rush > 0 && raw.rush < 1e6) s.rush = Math.floor(raw.rush);
    if (typeof raw.skin === 'string' && skinOpen(s, raw.skin)) s.skin = raw.skin;
    return s;
  }
  function totalStars(s) { return s.stars.reduce(function (a, b) { return a + b; }, 0); }
  function unlocked(s) { var k = 0; for (var i = 0; i < s.stars.length; i++) if (s.stars[i] > 0) k = i + 1; return Math.min(s.stars.length - 1, k); }
  function skinOpen(s, id) { for (var i = 0; i < SKINS.length; i++) if (SKINS[i].id === id) return totalStars(s) >= SKINS[i].need; return false; }
  function rushOpen(s) { return s.stars[2] > 0 || s.rush > 0; }
  function record(s, idx, res) {
    var before = totalStars(s), openBefore = unlocked(s), rushBefore = rushOpen(s);
    var out = { newStars: 0, newBest: false, opened: -1, skin: null, crown: false, rush: false };
    if (res.stars > s.stars[idx]) { out.newStars = res.stars - s.stars[idx]; s.stars[idx] = res.stars; }
    if (res.bolts > s.bolts[idx]) s.bolts[idx] = res.bolts;
    if (!s.best[idx] || res.time < s.best[idx]) { out.newBest = !!s.best[idx]; s.best[idx] = Math.round(res.time * 10) / 10; }
    if (res.crown && !s.crown[idx]) { s.crown[idx] = true; out.crown = true; }
    if (unlocked(s) > openBefore) out.opened = unlocked(s);
    if (!rushBefore && rushOpen(s)) out.rush = true;
    var after = totalStars(s);
    for (var i = 0; i < SKINS.length; i++) if (SKINS[i].need > before && SKINS[i].need <= after) out.skin = SKINS[i];
    s.last = idx;
    return out;
  }
  function recordRush(s, sc) { if (sc > s.rush) { s.rush = sc; return true; } return false; }

  SH.clamp = clamp; SH.lerp = lerp; SH.smooth = smooth; SH.fillet = fillet;
  SH.params = params; SH.build = build; SH.at = at; SH.nearest = nearest; SH.halfWidth = halfWidth;
  SH.gateShut = gateShut; SH.orbPos = orbPos; SH.parts = parts; SH.create = create; SH.hit = hit;
  SH.step = step; SH.drop = drop; SH.stars = stars; SH.par = par;
  SH.rush = rush; SH.rushStep = rushStep; SH.wire = wire; SH.rushX = rushX; SH.rushD = rushD; SH.rushView = rushView; SH.rushScore = score;
  SH.loadSave = loadSave; SH.totalStars = totalStars; SH.unlocked = unlocked; SH.skinOpen = skinOpen; SH.rushOpen = rushOpen;
  SH.record = record; SH.recordRush = recordRush;
  if (typeof module === 'object' && module.exports) module.exports = SH;
})(typeof globalThis !== 'undefined' ? globalThis : this);

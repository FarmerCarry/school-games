/*
 * Munch Rope (Magnetic Candy Swing) - deterministic physics simulation (no DOM).
 * Loaded by the game (window.MunchSim) and by Node tests (module.exports).
 * Features forgiving bottom Gummy Safety Trampoline (2+ bounces before loss),
 * generous Magnetic Mouth Capture Ring (r = 220px, DDA-scaled), and interactive
 * tap-to-bounce pads while preserving 100% deterministic rope-cut physics.
 */
(function (root) {
  'use strict';

  var W = 1280, H = 720, DT = 1 / 60, SUB = 4, ITER = 8, TAU = Math.PI * 2;
  var C = {
    W: W, H: H, DT: DT,
    GRAV: 1150,
    CANDY_R: 22,
    STAR_R: 52,          // forgiving star capture distance
    EAT_R: 96,           // generous mouth eat distance
    MAGNET_R: 220,       // default magnetic mouth capture ring radius
    MAGNET_PULL: 1180,   // default magnetic mouth pull strength
    GUMMY_Y: 696,        // bottom Gummy Safety Trampoline surface y
    BUBBLE_R: 48,
    BUB_RISE: -118,
    PUFF_RANGE: 560,
    PUFF_CONE: 0.72,
    PUFF_POWER: 640,
    BOUNCE_MIN: 850,
    SPIKE_PAD: 8,
    SEG: 16
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function dist(ax, ay, bx, by) { var dx = bx - ax, dy = by - ay; return Math.sqrt(dx * dx + dy * dy); }
  function norm(o) {
    if (Array.isArray(o)) return { x: o[0], y: o[1] };
    var r = {}; for (var k in o) r[k] = o[k]; return r;
  }

  function movePos(o, t) {
    var m = o.move;
    if (!m) return;
    if (m.cx != null) {
      var a = ((m.phase || 0) + (t / m.period) * (m.dir || 1)) * TAU;
      o.x = m.cx + Math.cos(a) * m.r; o.y = m.cy + Math.sin(a) * m.r;
    } else {
      var u = 0.5 - 0.5 * Math.cos(((t / m.period) + (m.phase || 0)) * TAU);
      o.x = o.x0 + (m.x2 - o.x0) * u; o.y = o.y0 + (m.y2 - o.y0) * u;
    }
  }

  function segEnds(o) {
    var a = o.a || 0, hw = o.w / 2, c = Math.cos(a), s = Math.sin(a);
    o.x1 = o.x - c * hw; o.y1 = o.y - s * hw; o.x2 = o.x + c * hw; o.y2 = o.y + s * hw;
    o.nx = s; o.ny = -c;
  }

  function distToSeg(px, py, x1, y1, x2, y2) {
    var dx = x2 - x1, dy = y2 - y1, l2 = dx * dx + dy * dy;
    var t = l2 ? ((px - x1) * dx + (py - y1) * dy) / l2 : 0;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    return dist(px, py, x1 + dx * t, y1 + dy * t);
  }

  function ddaParams(ddaLevel) {
    var d = clamp(ddaLevel == null ? 0.35 : ddaLevel, 0, 1);
    return {
      magnetR: Math.round(244 - d * 58),        // 244px -> 224px (@0.35) -> 186px
      magnetPull: Math.round(1360 - d * 440),   // 1360 -> 1206 -> 920
      gummyMax: d < 0.25 ? 3 : d < 0.8 ? 2 : 1  // 3 easy -> 2 standard -> 1 expert
    };
  }

  function create(level, opts) {
    opts = opts || {};
    var dp = ddaParams(opts.dda);
    var gummyMax = opts.gummyMax != null ? opts.gummyMax : dp.gummyMax;
    var w = {
      level: level, t: 0, frame: 0, visual: opts.visual !== false, events: [],
      state: 'play', reason: '', starsGot: 0, nearest: 1e9, actions: 0,
      magnetR: opts.magnetR != null ? opts.magnetR : dp.magnetR,
      magnetPull: opts.magnetPull != null ? opts.magnetPull : dp.magnetPull,
      magnetActive: false,
      gummyMax: gummyMax,
      gummyLeft: gummyMax,
      gummyAnim: 0,
      gummyX: W / 2
    };
    w.candy = { x: level.candy[0], y: level.candy[1], vx: 0, vy: 0, r: C.CANDY_R, rot: 0, bubble: false, alive: true, bubbleT: 0 };
    w.munch = { x: level.munch[0], y: level.munch[1] };
    w.pins = []; w.ropes = []; w.pieces = [];
    (level.ropes || []).forEach(function (r, i) {
      var p = norm(r); p.x0 = p.x; p.y0 = p.y; p.key = 'p' + i; movePos(p, 0);
      w.pins.push(p);
      addRope(w, p.key, p, r.len || dist(p.x, p.y, w.candy.x, w.candy.y), true);
    });
    w.rings = (level.rings || []).map(function (g, i) {
      var p = norm(g); p.x0 = p.x; p.y0 = p.y; p.key = 'g' + i; p.used = false; movePos(p, 0); return p;
    });
    w.stars = (level.stars || []).map(function (s) { var p = norm(s); p.x0 = p.x; p.y0 = p.y; p.got = false; movePos(p, 0); return p; });
    w.bubbles = (level.bubbles || []).map(function (b) { var p = norm(b); p.x0 = p.x; p.y0 = p.y; p.used = false; movePos(p, 0); return p; });
    w.blowers = (level.blowers || []).map(function (b) {
      var p = norm(b); p.a = (p.a || 0) * Math.PI / 180; p.cool = 0; p.anim = 0; return p;
    });
    w.spikes = (level.spikes || []).map(function (s) {
      var p = norm(s); p.x0 = p.x; p.y0 = p.y; p.a0 = (p.a || 0) * Math.PI / 180; p.a = p.a0; movePos(p, 0); segEnds(p); return p;
    });
    w.tramps = (level.tramps || []).map(function (s) {
      var p = norm(s); p.a = (p.a || 0) * Math.PI / 180; p.anim = 0; segEnds(p); return p;
    });
    return w;
  }

  function addRope(w, key, anchor, len, settle) {
    var c = w.candy;
    var rope = { key: key, anchor: anchor, len: len, alive: true, pts: null, rest: 0 };
    if (w.visual) {
      var n = Math.max(4, Math.min(44, Math.round(len / C.SEG)));
      rope.rest = len / n;
      var pts = [];
      var d = dist(anchor.x, anchor.y, c.x, c.y);
      var slack = Math.max(0, len - d);
      for (var i = 0; i <= n; i++) {
        var u = i / n;
        var x = anchor.x + (c.x - anchor.x) * u;
        var y = anchor.y + (c.y - anchor.y) * u + Math.sin(u * Math.PI) * slack * 0.5;
        pts.push({ x: x, y: y, px: x, py: y });
      }
      rope.pts = pts;
      if (settle) for (var k = 0; k < 40; k++) chainStep(pts, rope.rest, anchor, c, 1);
    }
    w.ropes.push(rope);
    return rope;
  }

  function chainStep(pts, rest, head, tail, grav) {
    var n = pts.length, i, p;
    for (i = 0; i < n; i++) {
      p = pts[i];
      var vx = (p.x - p.px) * 0.975, vy = (p.y - p.py) * 0.975;
      p.px = p.x; p.py = p.y;
      p.x += vx; p.y += vy + 0.4 * grav;
    }
    for (var it = 0; it < 14; it++) {
      if (head) { pts[0].x = head.x; pts[0].y = head.y; }
      if (tail) { pts[n - 1].x = tail.x; pts[n - 1].y = tail.y; }
      for (i = 0; i < n - 1; i++) {
        var a = pts[i], b = pts[i + 1];
        var dx = b.x - a.x, dy = b.y - a.y, d = Math.sqrt(dx * dx + dy * dy) || 0.0001;
        var diff = (d - rest) / d;
        var wa = (i === 0 && head) ? 0 : 1, wb = (i + 1 === n - 1 && tail) ? 0 : 1;
        var s = wa + wb; if (!s) continue;
        dx *= diff; dy *= diff;
        a.x += dx * wa / s; a.y += dy * wa / s;
        b.x -= dx * wb / s; b.y -= dy * wb / s;
      }
    }
    if (head) { pts[0].x = head.x; pts[0].y = head.y; }
    if (tail) { pts[n - 1].x = tail.x; pts[n - 1].y = tail.y; }
  }

  function findRope(w, key) {
    for (var i = 0; i < w.ropes.length; i++) if (w.ropes[i].key === key && w.ropes[i].alive) return w.ropes[i];
    return null;
  }

  function emit(w, type, x, y, extra) {
    var e = { type: type, x: x, y: y };
    if (extra) for (var k in extra) e[k] = extra[k];
    w.events.push(e);
  }

  function dropRopes(w) {
    for (var i = w.ropes.length - 1; i >= 0; i--) cutRope(w, w.ropes[i], -1, true);
  }

  function cutRope(w, rope, seg, silent) {
    if (!rope.alive) return false;
    rope.alive = false;
    w.ropes.splice(w.ropes.indexOf(rope), 1);
    var cx = rope.anchor.x, cy = rope.anchor.y;
    if (w.visual && rope.pts) {
      var n = rope.pts.length;
      if (seg < 0 || seg > n - 2) seg = Math.floor((n - 1) / 2);
      var a = rope.pts.slice(0, seg + 1), b = rope.pts.slice(seg + 1);
      cx = (rope.pts[seg].x + rope.pts[seg + 1].x) / 2; cy = (rope.pts[seg].y + rope.pts[seg + 1].y) / 2;
      if (a.length >= 2) w.pieces.push({ pts: a, rest: rope.rest, head: rope.anchor, tail: null, life: 1.1 });
      if (b.length >= 2) w.pieces.push({ pts: b, rest: rope.rest, head: null, tail: w.candy.alive ? w.candy : null, life: silent ? 0.5 : 1.1 });
      if (w.pieces.length > 24) w.pieces.splice(0, w.pieces.length - 24);
    }
    if (!silent) { w.actions++; emit(w, 'cut', cx, cy, { key: rope.key }); }
    return true;
  }

  /* ------------------------------------------------------------ actions */
  function cut(w, key, seg) {
    if (w.state !== 'play') return false;
    var r = findRope(w, key);
    return r ? cutRope(w, r, seg == null ? -1 : seg, false) : false;
  }

  function pop(w) {
    var c = w.candy;
    if (w.state !== 'play' || !c.bubble) return false;
    c.bubble = false; w.actions++;
    emit(w, 'pop', c.x, c.y);
    return true;
  }

  function puff(w, i) {
    var b = w.blowers[i];
    if (!b || w.state !== 'play' || b.cool > 0) return false;
    b.cool = 0.14; b.anim = 1; w.actions++;
    var c = w.candy, dx = Math.cos(b.a), dy = Math.sin(b.a);
    var nx = b.x + dx * 34, ny = b.y + dy * 34;
    var ox = c.x - nx, oy = c.y - ny, d = Math.sqrt(ox * ox + oy * oy);
    var hit = false;
    if (c.alive && d < C.PUFF_RANGE) {
      var ang = d < 1 ? 0 : Math.acos(Math.max(-1, Math.min(1, (ox * dx + oy * dy) / d)));
      if (ang < C.PUFF_CONE || d < 50) {
        var f = C.PUFF_POWER * (1 - 0.55 * d / C.PUFF_RANGE) * (c.bubble ? 0.55 : 1);
        c.vx += dx * f; c.vy += dy * f; hit = true;
      }
    }
    emit(w, 'puff', nx, ny, { i: i, hit: hit, a: b.a });
    return true;
  }

  // Interactive bounce pads: tap any trampoline OR the bottom Gummy Trampoline to launch candy toward Munch!
  function tapPad(w, x, y) {
    if (w.state !== 'play' || !w.candy.alive) return false;
    var c = w.candy;
    for (var i = 0; i < w.tramps.length; i++) {
      var tp = w.tramps[i];
      if (distToSeg(x, y, tp.x1, tp.y1, tp.x2, tp.y2) < 42) {
        tp.anim = 1;
        w.actions++;
        if (w.ropes.length === 0 && dist(c.x, c.y, tp.x, tp.y) < 190) {
          c.vx = tp.nx * C.BOUNCE_MIN * 0.85 + c.vx * 0.35;
          c.vy = tp.ny * C.BOUNCE_MIN * 0.95 + c.vy * 0.25;
        }
        emit(w, 'bounce', tp.x, tp.y, { i: i, tap: true });
        return true;
      }
    }
    if (w.gummyLeft > 0 && y >= C.GUMMY_Y - 56 && x >= 55 && x <= W - 55) {
      w.gummyAnim = 1;
      w.gummyX = clamp(x, 90, W - 90);
      w.actions++;
      if (w.ropes.length === 0 && !c.bubble && c.y > 440) {
        w.gummyLeft--;
        var dxM = w.munch.x - c.x;
        c.vy = -880;
        c.vx = clamp(c.vx * 0.25 + dxM * 1.15, -520, 520);
        emit(w, 'gummy', c.x, C.GUMMY_Y, { left: w.gummyLeft, tap: true });
      } else {
        emit(w, 'bounce', w.gummyX, C.GUMMY_Y, { tap: true, gummy: true });
      }
      return true;
    }
    return false;
  }

  /* ------------------------------------------------------------ step */
  function step(w) {
    var h = DT / SUB, c = w.candy, i, j;
    w.magnetActive = false;
    for (var s = 0; s < SUB; s++) {
      w.t += h;
      for (i = 0; i < w.pins.length; i++) movePos(w.pins[i], w.t);
      for (i = 0; i < w.rings.length; i++) movePos(w.rings[i], w.t);
      for (i = 0; i < w.stars.length; i++) movePos(w.stars[i], w.t);
      for (i = 0; i < w.bubbles.length; i++) movePos(w.bubbles[i], w.t);
      for (i = 0; i < w.spikes.length; i++) {
        var sp = w.spikes[i];
        movePos(sp, w.t);
        if (sp.spin) sp.a = sp.a0 + sp.spin * Math.PI / 180 * w.t;
        segEnds(sp);
      }
      if (w.state !== 'play' || !c.alive) continue;

      if (c.bubble) {
        c.bubbleT += h;
        c.vx *= (1 - 0.9 * h);
        c.vy += (C.BUB_RISE - c.vy) * Math.min(1, 2.6 * h);
      } else {
        c.vy += C.GRAV * h;
        c.vx *= (1 - 0.04 * h); c.vy *= (1 - 0.04 * h);
      }

      // Generous Magnetic Mouth Capture Ring (r = 220px default) guides released candy right into Munch!
      var dmPre = dist(c.x, c.y, w.munch.x, w.munch.y);
      if (w.ropes.length === 0 && !c.bubble && w.actions > 0 && dmPre < w.magnetR && dmPre > 1) {
        w.magnetActive = true;
        var kMag = 1 - dmPre / w.magnetR;
        var pull = w.magnetPull * (0.45 + 0.85 * kMag);
        var ux = (w.munch.x - c.x) / dmPre, uy = (w.munch.y - c.y) / dmPre;
        c.vx += ux * pull * h;
        c.vy += uy * pull * h;
        if (dmPre < 150) {
          var damp = Math.max(0, 1 - 3.4 * h);
          var vr = c.vx * ux + c.vy * uy;
          var tx = c.vx - ux * vr, ty = c.vy - uy * vr;
          c.vx = ux * Math.max(vr, 240) + tx * damp;
          c.vy = uy * Math.max(vr, 240) + ty * damp;
        }
      }

      var nx = c.x + c.vx * h, ny = c.y + c.vy * h;
      if (w.ropes.length) {
        for (var it = 0; it < ITER; it++) {
          var moved = false;
          for (j = 0; j < w.ropes.length; j++) {
            var r = w.ropes[j], a = r.anchor;
            var dx = nx - a.x, dy = ny - a.y, d = Math.sqrt(dx * dx + dy * dy);
            if (d > r.len) { nx = a.x + dx * r.len / d; ny = a.y + dy * r.len / d; moved = true; }
          }
          if (!moved) break;
        }
      }
      c.vx = (nx - c.x) / h; c.vy = (ny - c.y) / h; c.x = nx; c.y = ny;
      c.rot += c.vx * h / c.r * 0.6;

      // Level trampolines
      for (i = 0; i < w.tramps.length; i++) {
        var tp = w.tramps[i];
        var rx = c.x - tp.x, ry = c.y - tp.y;
        var along = rx * Math.cos(tp.a) + ry * Math.sin(tp.a);
        var sd = rx * tp.nx + ry * tp.ny;
        if (Math.abs(along) < tp.w / 2 + c.r * 0.4 && sd < c.r + 6 && sd > -c.r) {
          var vn = c.vx * tp.nx + c.vy * tp.ny;
          if (vn < 0) {
            var out = Math.max(-vn * 0.95, C.BOUNCE_MIN);
            var tx2 = c.vx - tp.nx * vn, ty2 = c.vy - tp.ny * vn;
            c.vx = tp.nx * out + tx2 * 0.6; c.vy = tp.ny * out + ty2 * 0.6;
            c.x += tp.nx * (c.r + 6 - sd); c.y += tp.ny * (c.r + 6 - sd);
            tp.anim = 1;
            if (c.bubble) { c.bubble = false; emit(w, 'pop', c.x, c.y, { auto: true }); }
            emit(w, 'bounce', c.x, c.y, { i: i });
          }
        }
      }

      // Rings
      for (i = 0; i < w.rings.length; i++) {
        var g = w.rings[i];
        if (!g.used && dist(c.x, c.y, g.x, g.y) <= g.r) {
          g.used = true;
          addRope(w, g.key, g, g.r, false);
          emit(w, 'attach', g.x, g.y, { key: g.key });
        }
      }
      // Stars
      for (i = 0; i < w.stars.length; i++) {
        var st = w.stars[i];
        if (!st.got && dist(c.x, c.y, st.x, st.y) < C.STAR_R) {
          st.got = true; w.starsGot++;
          emit(w, 'star', st.x, st.y, { n: w.starsGot, i: i });
        }
      }
      // Bubbles
      for (i = 0; i < w.bubbles.length; i++) {
        var bb = w.bubbles[i];
        if (!bb.used && dist(c.x, c.y, bb.x, bb.y) < C.BUBBLE_R) {
          bb.used = true;
          if (!c.bubble) { c.bubble = true; c.bubbleT = 0; c.vy *= 0.2; c.vx *= 0.3; }
          emit(w, 'bubble', bb.x, bb.y, { i: i });
        }
      }
      // Spikes (checked before safety gummy bounce so spike traps remain honest)
      for (i = 0; i < w.spikes.length; i++) {
        var k = w.spikes[i];
        if (distToSeg(c.x, c.y, k.x1, k.y1, k.x2, k.y2) < c.r + C.SPIKE_PAD) {
          w.state = 'lost'; w.reason = 'spikes'; c.alive = false; c.bubble = false;
          dropRopes(w);
          emit(w, 'spike', c.x, c.y);
          break;
        }
      }
      if (w.state !== 'play') continue;

      // Munch
      var dm = dist(c.x, c.y, w.munch.x, w.munch.y);
      if (dm < w.nearest) w.nearest = dm;
      if (dm < C.EAT_R) {
        w.state = 'won'; c.alive = false; c.bubble = false;
        dropRopes(w);
        emit(w, 'eat', c.x, c.y);
        continue;
      }

      // Bottom Gummy Safety Trampoline: forgiving recovery bounces curving toward Munch!
      if (!c.bubble && c.vy > 0 && c.y + c.r >= C.GUMMY_Y && c.x >= 40 && c.x <= W - 40 && w.gummyLeft > 0) {
        w.gummyLeft--;
        w.gummyAnim = 1;
        w.gummyX = clamp(c.x, 90, W - 90);
        c.y = C.GUMMY_Y - c.r;
        var dxM2 = w.munch.x - c.x;
        c.vy = -Math.max(820, Math.min(1020, Math.abs(c.vy) * 0.9 + 250));
        c.vx = clamp(c.vx * 0.25 + dxM2 * 1.15, -520, 520);
        emit(w, 'gummy', c.x, C.GUMMY_Y, { left: w.gummyLeft });
        continue;
      }

      // Side-wall gentle rubber cushion when gummy trampoline still has charge (keeps novices in play!)
      if (w.gummyLeft > 0 && !c.bubble && w.ropes.length === 0) {
        if (c.x < c.r + 12 && c.vx < 0) { c.x = c.r + 12; c.vx = Math.abs(c.vx) * 0.72 + 120; }
        else if (c.x > W - c.r - 12 && c.vx > 0) { c.x = W - c.r - 12; c.vx = -(Math.abs(c.vx) * 0.72 + 120); }
      }

      // Out of the box
      if (c.y > H + 70 || c.x < -90 || c.x > W + 90 || c.y < -110) {
        w.state = 'lost'; w.reason = c.y < 0 ? 'float' : 'fell'; c.alive = false;
        dropRopes(w);
        emit(w, 'lost', c.x, c.y);
      }
    }
    for (i = 0; i < w.blowers.length; i++) {
      var bl = w.blowers[i];
      if (bl.cool > 0) bl.cool -= DT;
      if (bl.anim > 0) bl.anim = Math.max(0, bl.anim - DT * 4);
    }
    for (i = 0; i < w.tramps.length; i++) if (w.tramps[i].anim > 0) w.tramps[i].anim = Math.max(0, w.tramps[i].anim - DT * 3);
    if (w.gummyAnim > 0) w.gummyAnim = Math.max(0, w.gummyAnim - DT * 3.4);
    w.frame++;
    if (w.visual) stepVisual(w);
  }

  function stepVisual(w) {
    var c = w.candy, i;
    for (i = 0; i < w.ropes.length; i++) { var r = w.ropes[i]; chainStep(r.pts, r.rest, r.anchor, c, 1); }
    for (i = w.pieces.length - 1; i >= 0; i--) {
      var p = w.pieces[i];
      p.life -= DT;
      if (p.life <= 0) { w.pieces.splice(i, 1); continue; }
      if (p.tail && !p.tail.alive) p.tail = null;
      chainStep(p.pts, p.rest, p.head, p.tail, 1);
    }
  }

  function act(w, a) {
    if (a[0] === 'cut') return cut(w, a[1]);
    if (a[0] === 'pop') return pop(w);
    if (a[0] === 'puff') return puff(w, a[1]);
    return false;
  }

  function play(w, plan, s, end) {
    for (var k = 0; w.frame < end && w.state === 'play';) {
      while (k < plan.length && plan[k][0] + s <= w.frame) act(w, plan[k++].slice(1));
      step(w);
      w.events.length = 0;
    }
    return w;
  }

  function run(level, plan, maxFrames) {
    var w = play(create(level, { visual: false }), plan, 0, maxFrames || 1500);
    return { state: w.state, stars: w.starsGot, frame: w.frame, reason: w.reason, nearest: w.nearest };
  }

  function copy(w) {
    var seen = new Map();
    function cp(o) {
      if (!o || typeof o !== 'object') return o;
      var r = seen.get(o);
      if (!r) {
        seen.set(o, r = Array.isArray(o) ? [] : {});
        for (var k in o) r[k] = k === 'level' || k === 'pts' || k === 'pieces' || k === 'events' ? null : cp(o[k]);
      }
      return r;
    }
    var c = cp(w);
    c.level = w.level; c.visual = false; c.events = []; c.pieces = [];
    return c;
  }

  function tryShift(w, steps, s) {
    w = play(copy(w), steps, s, steps[steps.length - 1][0] + s + 360);
    return w.state === 'won' ? 1 + w.starsGot : 0;
  }

  function pickShift(res, s0) {
    var s = null, k, a, b, sc, x, bx, by;
    for (k in res) if (res[k] && (s === null || Math.abs(k - s0) < Math.abs(s - s0))) s = +k;
    if (s === null) return null;
    for (a = s; res[a - 2];) a -= 2;
    for (b = s; res[b + 2];) b += 2;
    for (sc = 4; sc > 1; sc--) {
      x = bx = by = null;
      for (k = a; k <= b; k += 2) {
        if (res[k] < sc) { x = null; continue; }
        if (x === null) x = k;
        if (bx === null || k - x > by - bx) { bx = x; by = k; }
      }
      if (bx !== null && by - bx >= 4) { a = bx; b = by; break; }
    }
    return a + 2 * Math.round((b - a) / 4);
  }

  function planRest(plan, moves) {
    var used = [], late = 0;
    moves.forEach(function (m) {
      for (var j = 0; j < plan.length; j++) if (!used[j] && plan[j][1] === m[1] && plan[j][2] === m[2]) { used[j] = 1; late = m[0] - plan[j][0]; return; }
    });
    return { used: used, late: late, rest: plan.filter(function (a, j) { return !used[j]; }) };
  }

  function shiftSearch(w, rest, late, from) {
    var base = play(copy(w), [], 0, from);
    var lo = from - rest[0][0], s0 = Math.max(lo, late), c = s0, res = {}, q = [s0, s0 - 4, s0 + 4], wide = false;
    var job = { shift: null, work: function () {
      if (base.state !== 'play') return true;
      var s = q.shift();
      if (s !== undefined) { if (s >= lo && !(s in res)) res[s] = tryShift(base, rest, s); return false; }
      if (!wide) {
        wide = true;
        if (res[s0] && res[s0] === res[s0 + 4] && (res[s0 - 4] === res[s0] || !(s0 - 4 in res))) { job.shift = s0; return true; }
      } else if ((job.shift = pickShift(res, s0)) !== null || c > s0 + 70) return true;
      else c += 26;
      for (var k = 0; k <= 12; k += 2) q.push(c + k, c - k);
      return false;
    } };
    return job;
  }

  var Sim = { C: C, ddaParams: ddaParams, create: create, step: step, cut: cut, cutRope: cutRope, pop: pop, puff: puff, tapPad: tapPad, act: act, run: run, dist: dist, distToSeg: distToSeg, movePos: movePos,
    copy: copy, tryShift: tryShift, pickShift: pickShift, planRest: planRest, shiftSearch: shiftSearch };
  root.MunchSim = Sim;
  if (typeof module !== 'undefined' && module.exports) module.exports = Sim;
})(typeof window !== 'undefined' ? window : globalThis);

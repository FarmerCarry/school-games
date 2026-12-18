/* سلك الشرارة — the drawing: neon tubes on a circuit board, lanterns, bolts, gates, shock
 * orbs, breathing walls, the sleeping lamp and the spark with a face. Everything is drawn
 * in picture px (1280×720); game.js sets the transform. */
(function () {
  'use strict';
  var SH = window.SH, A = SH.art = {};
  var W = SH.W, H = SH.H, R = SH.R, TAU = Math.PI * 2;
  var INNER = '#060a24', INNER2 = '#0d1540';

  function rgba(hex, a) {
    var n = parseInt(hex.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  A.rgba = rgba;
  function seeded(seed) { var a = seed; return function () { a = (a * 16807) % 2147483647; return a / 2147483647; }; }

  /* ------------------------------------------------------------ board and tube */
  function board(c, world, seed, shift) {
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, world.bg0); g.addColorStop(1, world.bg1);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    var rnd = seeded(seed * 7919 + 13), off = shift || 0;
    c.save();
    c.lineWidth = 3; c.lineCap = 'round'; c.lineJoin = 'round';
    c.strokeStyle = rgba(world.color, 0.07); c.fillStyle = rgba(world.color, 0.1);
    for (var i = 0; i < 26; i++) {
      var x = ((rnd() * (W + 400) + off) % (W + 400)) - 200, y = 100 + rnd() * (H - 120), len = 60 + rnd() * 180;
      c.beginPath(); c.moveTo(x, y);
      var x2 = x + (rnd() < 0.5 ? -1 : 1) * len, y2 = y + (rnd() < 0.5 ? -1 : 1) * len * 0.4;
      c.lineTo(x + (x2 - x) * 0.6, y); c.lineTo(x2, y2); c.stroke();
      c.beginPath(); c.arc(x2, y2, 5, 0, TAU); c.fill();
      c.beginPath(); c.arc(x, y, 3, 0, TAU); c.fill();
    }
    c.restore();
  }
  A.board = board;
  function path(c, L, from, to) {
    var a = Math.max(0, from || 0), b = Math.min(L.n - 1, to == null ? L.n - 1 : to);
    c.beginPath(); c.moveTo(L.xs[a], L.ys[a]);
    for (var i = a + 1; i <= b; i++) c.lineTo(L.xs[i], L.ys[i]);
  }
  function tube(c, L, world) {
    c.save();
    c.lineCap = 'round'; c.lineJoin = 'round';
    var hw = L.hw;
    path(c, L);
    c.strokeStyle = rgba(world.color, 0.08); c.lineWidth = hw * 2 + 34; c.stroke();
    c.strokeStyle = rgba(world.color, 0.16); c.lineWidth = hw * 2 + 18; c.stroke();
    c.strokeStyle = world.color; c.lineWidth = hw * 2 + 8; c.stroke();
    c.strokeStyle = INNER; c.lineWidth = hw * 2; c.stroke();
    c.strokeStyle = INNER2; c.lineWidth = hw * 2 - 14; c.stroke();
    c.setLineDash([6, 16]); c.strokeStyle = rgba(world.color, 0.28); c.lineWidth = 2; c.stroke();
    c.restore();
  }
  // The still picture of a wire: board, tube, the plug at the start.
  A.bake = function (c, L, world, seed) {
    board(c, world, seed);
    tube(c, L, world);
    plug(c, L.start.x, L.start.y, L.nx[0], L.ny[0], world);
  };
  function plug(c, x, y, nx, ny, world) {
    var tx = -ny, ty = nx;   // along the wire
    c.save();
    c.translate(x, y); c.rotate(Math.atan2(ty, tx));
    c.fillStyle = '#2a3270'; c.strokeStyle = world.color; c.lineWidth = 3;
    c.beginPath(); c.roundRect(-34, -20, 24, 40, 8); c.fill(); c.stroke();
    c.fillStyle = '#ffe680';
    c.fillRect(-12, -12, 10, 5); c.fillRect(-12, 7, 10, 5);
    c.restore();
  }

  /* ------------------------------------------------------------ parts of a wire */
  // Breathing walls: on each side, the wall grows in from the tube's edge to the current width.
  function pulses(c, w, world) {
    var L = w.L;
    if (!L.pulses.length) return;
    c.save();
    c.lineJoin = 'round';
    L.pulses.forEach(function (q) {
      var i0 = Math.max(0, Math.floor((q.s0 - 40) / SH.STEP)), i1 = Math.min(L.n - 1, Math.ceil((q.s1 + 40) / SH.STEP));
      var hws = [], squeezed = false;
      for (var i = i0; i <= i1; i++) { var hw = SH.halfWidth(L, L.ss[i], w.t); hws.push(hw); if (hw < L.hw - 1) squeezed = true; }
      if (!squeezed) return;
      [1, -1].forEach(function (sg) {
        c.beginPath();
        for (var k = 0; k < hws.length; k++) { var j = i0 + k, r = hws[k] * sg; if (k) c.lineTo(L.xs[j] + L.nx[j] * r, L.ys[j] + L.ny[j] * r); else c.moveTo(L.xs[j] + L.nx[j] * r, L.ys[j] + L.ny[j] * r); }
        for (var m = hws.length - 1; m >= 0; m--) { var jj = i0 + m, rr = (L.hw + 1) * sg; c.lineTo(L.xs[jj] + L.nx[jj] * rr, L.ys[jj] + L.ny[jj] * rr); }
        c.closePath();
        c.fillStyle = world.deep; c.fill();
        c.beginPath();
        for (var n = 0; n < hws.length; n++) { var jn = i0 + n, rn = hws[n] * sg; if (n) c.lineTo(L.xs[jn] + L.nx[jn] * rn, L.ys[jn] + L.ny[jn] * rn); else c.moveTo(L.xs[jn] + L.nx[jn] * rn, L.ys[jn] + L.ny[jn] * rn); }
        c.strokeStyle = world.color; c.lineWidth = 4; c.stroke();
      });
    });
    c.restore();
  }
  function lanterns(c, w, world) {
    var L = w.L;
    for (var k = 1; k < L.cps.length; k++) {
      var cp = L.cps[k], a = SH.at(L, cp.s), lit = k <= w.cp, hw = L.hw + 4;
      var x0 = a.x + a.nx * hw, y0 = a.y + a.ny * hw, x1 = a.x - a.nx * hw, y1 = a.y - a.ny * hw;
      c.save();
      c.lineCap = 'round';
      c.setLineDash(lit ? [] : [5, 9]);
      c.strokeStyle = lit ? 'rgba(255,230,128,0.55)' : rgba(world.color, 0.35); c.lineWidth = lit ? 4 : 2;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.setLineDash([]);
      [[x0, y0], [x1, y1]].forEach(function (p) {
        if (lit) { c.fillStyle = 'rgba(255,230,128,0.25)'; c.beginPath(); c.arc(p[0], p[1], 15, 0, TAU); c.fill(); }
        c.fillStyle = lit ? '#ffe680' : '#3a4280'; c.strokeStyle = lit ? '#fff' : rgba(world.color, 0.7); c.lineWidth = 2;
        c.beginPath(); c.arc(p[0], p[1], 7, 0, TAU); c.fill(); c.stroke();
      });
      c.restore();
    }
  }
  function bolt(c, x, y, s, t) {
    c.save();
    c.translate(x, y + Math.sin(t * 4 + x) * 2.5); c.scale(s, s);
    c.fillStyle = 'rgba(255,225,77,0.3)'; c.beginPath(); c.arc(0, 0, 19, 0, TAU); c.fill();
    c.strokeStyle = 'rgba(255,240,160,0.8)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 14 + Math.sin(t * 6) * 1.5, 0, TAU); c.stroke();
    c.fillStyle = '#ffe14d'; c.strokeStyle = '#7a4a00'; c.lineWidth = 2; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(3, -13); c.lineTo(-7, 2); c.lineTo(-1, 2); c.lineTo(-4, 13); c.lineTo(7, -3); c.lineTo(1, -3); c.closePath();
    c.fill(); c.stroke();
    c.restore();
  }
  A.bolt = bolt;
  function gate(c, g, t) {
    if (g.shut <= 0.01) { housing(c, g); return; }
    var reach = g.hw * 2 * g.shut, sx = g.x + g.nx * g.side * (g.hw + 2), sy = g.y + g.ny * g.side * (g.hw + 2);
    var ex = sx - g.nx * g.side * (reach + 2), ey = sy - g.ny * g.side * (reach + 2);
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = 'rgba(255,90,46,0.3)'; c.lineWidth = 30; c.beginPath(); c.moveTo(sx, sy); c.lineTo(ex, ey); c.stroke();
    c.strokeStyle = '#ff5a2e'; c.lineWidth = 16; c.stroke();
    c.strokeStyle = '#fff3b0'; c.lineWidth = 2.5; c.beginPath();
    var n = Math.max(2, Math.floor(reach / 12)), tx = -g.ny, ty = g.nx;
    for (var k = 0; k <= n; k++) {
      var f = k / n, z = (k % 2 ? 1 : -1) * 4 * Math.sin(t * 30 + k);
      var px = sx + (ex - sx) * f + tx * z, py = sy + (ey - sy) * f + ty * z;
      if (k) c.lineTo(px, py); else c.moveTo(px, py);
    }
    c.stroke();
    c.restore();
    housing(c, g);
  }
  function housing(c, g) {
    var x = g.x + g.nx * g.side * (g.hw + 10), y = g.y + g.ny * g.side * (g.hw + 10);
    c.save(); c.translate(x, y); c.rotate(Math.atan2(g.ny, g.nx));
    c.fillStyle = '#3a1f4a'; c.strokeStyle = '#ff5a2e'; c.lineWidth = 3;
    c.beginPath(); c.roundRect(-9, -14, 18, 28, 5); c.fill(); c.stroke();
    c.fillStyle = g.shut > 0.01 ? '#ff5a2e' : '#5dffb0';
    c.beginPath(); c.arc(0, 0, 4, 0, TAU); c.fill();
    c.restore();
  }
  function orb(c, o, t, color) {
    c.save();
    var g = c.createRadialGradient(o.x - 4, o.y - 4, 2, o.x, o.y, SH.ORB_R + 12);
    g.addColorStop(0, '#fff'); g.addColorStop(0.35, color); g.addColorStop(0.7, rgba(color, 0.35)); g.addColorStop(1, rgba(color, 0));
    c.fillStyle = g; c.beginPath(); c.arc(o.x, o.y, SH.ORB_R + 12, 0, TAU); c.fill();
    c.strokeStyle = '#fff'; c.lineWidth = 2;
    for (var k = 0; k < 5; k++) {
      var a = t * 5 + k * TAU / 5, r0 = SH.ORB_R - 2, r1 = SH.ORB_R + 7;
      c.beginPath(); c.moveTo(o.x + Math.cos(a) * r0, o.y + Math.sin(a) * r0);
      c.lineTo(o.x + Math.cos(a + 0.25) * (r0 + r1) / 2, o.y + Math.sin(a + 0.25) * (r0 + r1) / 2);
      c.lineTo(o.x + Math.cos(a) * r1, o.y + Math.sin(a) * r1); c.stroke();
    }
    c.fillStyle = '#141a44';
    c.beginPath(); c.arc(o.x - 5, o.y - 1, 2.6, 0, TAU); c.arc(o.x + 5, o.y - 1, 2.6, 0, TAU); c.fill();
    c.restore();
  }
  A.orb = orb;
  function orbRails(c, w) {
    var L = w.L;
    c.save(); c.setLineDash([3, 7]); c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 2;
    L.orbs.forEach(function (o) {
      var a = SH.at(L, o.s), amp = L.hw - SH.ORB_R - 3;
      c.beginPath(); c.moveTo(a.x + a.nx * amp, a.y + a.ny * amp); c.lineTo(a.x - a.nx * amp, a.y - a.ny * amp); c.stroke();
    });
    c.restore();
  }
  // The lamp at the end of the wire: asleep, glowing as the spark comes near, awake at the end.
  function lamp(c, x, y, glow, awake, t) {
    c.save();
    c.translate(x, y);
    if (awake) {
      c.save(); c.rotate(t * 0.6);
      c.fillStyle = 'rgba(255,240,140,0.16)';
      for (var k = 0; k < 10; k++) { c.rotate(TAU / 10); c.beginPath(); c.moveTo(0, 0); c.lineTo(-24, -260); c.lineTo(24, -260); c.closePath(); c.fill(); }
      c.restore();
    }
    var g = c.createRadialGradient(0, -8, 4, 0, -8, 90);
    g.addColorStop(0, 'rgba(255,240,140,' + (0.15 + glow * 0.6) + ')'); g.addColorStop(1, 'rgba(255,240,140,0)');
    c.fillStyle = g; c.beginPath(); c.arc(0, -8, 90, 0, TAU); c.fill();
    c.fillStyle = '#8a93c8'; c.strokeStyle = '#141a44'; c.lineWidth = 3;
    c.beginPath(); c.roundRect(-14, 16, 28, 20, 5); c.fill(); c.stroke();
    c.fillStyle = awake ? '#fff27a' : 'rgb(' + Math.round(110 + glow * 120) + ',' + Math.round(120 + glow * 110) + ',' + Math.round(170 - glow * 40) + ')';
    c.beginPath(); c.arc(0, -8, 28, Math.PI * 0.8, Math.PI * 2.2); c.lineTo(12, 16); c.lineTo(-12, 16); c.closePath(); c.fill(); c.stroke();
    c.strokeStyle = '#141a44'; c.lineWidth = 3; c.lineCap = 'round';
    if (awake) {
      c.beginPath(); c.arc(-9, -12, 5, Math.PI, 0); c.stroke(); c.beginPath(); c.arc(9, -12, 5, Math.PI, 0); c.stroke();
      c.beginPath(); c.arc(0, -2, 8, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    } else {
      c.beginPath(); c.moveTo(-14, -10); c.lineTo(-5, -10); c.moveTo(5, -10); c.lineTo(14, -10); c.stroke();
      c.fillStyle = '#fff'; c.font = 'bold 20px sans-serif'; c.textAlign = 'center';
      c.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2);
      c.fillText('z', 30, -36 - (t * 10 % 12)); c.fillText('z', 42, -52 - (t * 10 % 12));
    }
    c.restore();
  }
  A.lamp = lamp;
  // A red glow on the wall the spark is about to touch.
  function danger(c, x, y, wx, wy, d, t) {
    if (d <= 0.02) return;
    c.save();
    var g = c.createRadialGradient(wx, wy, 2, wx, wy, 18 + 26 * d);
    g.addColorStop(0, 'rgba(255,80,80,' + (0.5 * d + 0.2) + ')'); g.addColorStop(1, 'rgba(255,80,80,0)');
    c.fillStyle = g; c.beginPath(); c.arc(wx, wy, 18 + 26 * d, 0, TAU); c.fill();
    if (d > 0.5) {
      c.strokeStyle = 'rgba(255,255,255,' + d + ')'; c.lineWidth = 1.5; c.beginPath();
      for (var k = 0; k < 4; k++) { var f = k / 3, j = Math.sin(t * 50 + k * 3) * 5; c.lineTo(wx + (x - wx) * f * 0.6 + j, wy + (y - wy) * f * 0.6 - j); }
      c.stroke();
    }
    c.restore();
  }
  A.danger = danger;

  /* ------------------------------------------------------------ the spark */
  function skinFill(c, color, x, y, t) {
    if (color !== 'rainbow') return color;
    var g = c.createLinearGradient(x - 12, y - 12, x + 12, y + 12), h = (t * 120) % 360;
    g.addColorStop(0, 'hsl(' + h + ',100%,65%)'); g.addColorStop(0.5, 'hsl(' + (h + 120) % 360 + ',100%,65%)'); g.addColorStop(1, 'hsl(' + (h + 240) % 360 + ',100%,65%)');
    return g;
  }
  // o: { color, mood ('wait'|'held'|'scared'|'stun'|'home'|'happy'), look: [dx, dy], ghost, ring }
  A.spark = function (c, x, y, t, o) {
    var color = o.color || '#ffe14d', glowCol = color === 'rainbow' ? '#ffffff' : color;
    c.save();
    if (o.ghost) {
      c.globalAlpha = 0.35;
      c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, R + 2, 0, TAU); c.fill();
      c.restore(); return;
    }
    if (o.ring) {
      c.strokeStyle = 'rgba(255,255,255,' + (0.35 + 0.25 * Math.sin(t * 5)) + ')'; c.lineWidth = 3; c.setLineDash([6, 8]);
      c.beginPath(); c.arc(x, y, SH.PICK - 4 + Math.sin(t * 5) * 3, 0, TAU); c.stroke(); c.setLineDash([]);
    }
    var g = c.createRadialGradient(x, y, 2, x, y, 34);
    g.addColorStop(0, rgba(glowCol, 0.6)); g.addColorStop(1, rgba(glowCol, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, 34, 0, TAU); c.fill();
    c.strokeStyle = o.mood === 'stun' ? '#ff6b6b' : '#fff'; c.lineWidth = 2.5; c.lineCap = 'round';
    for (var k = 0; k < 6; k++) {
      var a = t * 3 + k * TAU / 6, r0 = R + 3, r1 = R + 8 + Math.sin(t * 20 + k) * 3;
      c.beginPath(); c.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); c.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); c.stroke();
    }
    c.fillStyle = skinFill(c, color, x, y, t); c.strokeStyle = '#141a44'; c.lineWidth = 2.5;
    c.beginPath(); c.arc(x, y, R + 3, 0, TAU); c.fill(); c.stroke();
    // face
    var lx = (o.look ? o.look[0] : 0) * 2.5, ly = (o.look ? o.look[1] : 0) * 2.5;
    c.fillStyle = '#141a44'; c.strokeStyle = '#141a44'; c.lineWidth = 2;
    if (o.mood === 'stun') {
      [-4.5, 4.5].forEach(function (ex) { c.beginPath(); c.moveTo(x + ex - 2.5, y - 4.5); c.lineTo(x + ex + 2.5, y + 0.5); c.moveTo(x + ex + 2.5, y - 4.5); c.lineTo(x + ex - 2.5, y + 0.5); c.stroke(); });
      c.beginPath(); c.arc(x, y + 6, 2.5, 0, TAU); c.stroke();
    } else if (o.mood === 'scared') {
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(x - 4.5, y - 2, 3.6, 0, TAU); c.arc(x + 4.5, y - 2, 3.6, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#141a44'; c.beginPath(); c.arc(x - 4.5 + lx * 0.5, y - 2 + ly * 0.5, 1.6, 0, TAU); c.arc(x + 4.5 + lx * 0.5, y - 2 + ly * 0.5, 1.6, 0, TAU); c.fill();
      c.beginPath(); c.ellipse(x, y + 6, 2.2, 3, 0, 0, TAU); c.fill();
    } else if (o.mood === 'happy') {
      c.beginPath(); c.arc(x - 4.5, y - 1, 2.6, Math.PI, 0); c.stroke(); c.beginPath(); c.arc(x + 4.5, y - 1, 2.6, Math.PI, 0); c.stroke();
      c.beginPath(); c.arc(x, y + 3, 4, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke();
    } else {
      var blink = o.mood === 'wait' && (t % 3) < 0.12;
      if (blink) { c.beginPath(); c.moveTo(x - 7, y - 2); c.lineTo(x - 2, y - 2); c.moveTo(x + 2, y - 2); c.lineTo(x + 7, y - 2); c.stroke(); }
      else { c.beginPath(); c.arc(x - 4.5 + lx, y - 2 + ly, 2.2, 0, TAU); c.arc(x + 4.5 + lx, y - 2 + ly, 2.2, 0, TAU); c.fill(); }
      c.beginPath(); c.arc(x + lx * 0.5, y + 3.5, 3.5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    }
    c.restore();
  };

  /* ------------------------------------------------------------ a whole wire */
  // o: { world, color, ghost: {x,y}|null, look, ring, showLamp }
  A.wire = function (c, w, o) {
    var L = w.L, world = o.world, t = w.t;
    pulses(c, w, world);
    orbRails(c, w);
    lanterns(c, w, world);
    L.bolts.forEach(function (b, k) { if (!w.bolts[k]) bolt(c, b.x, b.y, 1, t); });
    var P = SH.parts(w);
    P.gates.forEach(function (g) { gate(c, g, t); });
    lamp(c, L.end.x, L.end.y, Math.min(1, w.best / L.len), w.done, t);
    P.orbs.forEach(function (q) { orb(c, q, t, world.color === '#ff6b9d' ? '#ff4fa0' : '#ff6b9d'); });
    if (w.danger > 0.02 && w.state === 'held') {
      var near = SH.nearest(L, w.x, w.y, w.i, 6), a = SH.at(L, near.s), sgn = near.u >= 0 ? 1 : -1, hw = SH.halfWidth(L, near.s, t);
      danger(c, w.x, w.y, a.x + a.nx * sgn * hw, a.y + a.ny * sgn * hw, w.danger, t);
    }
    if (o.ghost) A.spark(c, o.ghost.x, o.ghost.y, t, { ghost: true });
  };

  /* ------------------------------------------------------------ Wire Rush */
  var RUSH = { name: 'سباق السلك', color: '#59d8ff', deep: '#2a4dff', bg0: '#120a3a', bg1: '#06183a' };
  A.RUSH = RUSH;
  A.rush = function (c, r, view) {
    board(c, RUSH, 3, -r.cam * 0.35);
    var pts = view.pts;
    c.save(); c.lineCap = 'round'; c.lineJoin = 'round';
    var layers = [[34, rgba(RUSH.color, 0.08)], [18, rgba(RUSH.color, 0.16)], [8, RUSH.color], [0, INNER], [-14, INNER2]];
    layers.forEach(function (ly) {
      for (var a = 0; a < pts.length - 1; a += 12) {
        var b = Math.min(pts.length - 1, a + 12), hw = pts[Math.min(pts.length - 1, a + 6)].hw;
        c.beginPath(); c.moveTo(pts[a].x, pts[a].y);
        for (var i = a + 1; i <= b; i++) c.lineTo(pts[i].x, pts[i].y);
        c.strokeStyle = ly[1]; c.lineWidth = hw * 2 + ly[0]; c.stroke();
      }
    });
    c.restore();
    // a mark every 50 m
    var D0 = r.D0, first = Math.ceil((SH.rushD(r, W) - D0) / 2000) * 2000;
    c.save(); c.font = 'bold 20px sans-serif'; c.textAlign = 'center';
    for (var m = first; D0 + m < SH.rushD(r, 0); m += 2000) {
      if (m <= 0) continue;
      var x = SH.rushX(r, D0 + m), wv = SH.wire(r, D0 + m);
      c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 3; c.setLineDash([4, 6]);
      c.beginPath(); c.moveTo(x, wv.y - wv.hw - 6); c.lineTo(x, wv.y + wv.hw + 6); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#fff'; c.fillText(m / 40 + ' م', x, wv.y - wv.hw - 14);
    }
    c.restore();
    view.items.forEach(function (it) {
      if (it.kind === 'bolt') bolt(c, it.x, it.y, 1, r.t);
      else if (it.kind === 'orb') orb(c, it, r.t, '#ff6b9d');
      else gate(c, it, r.t);
    });
    if (r.danger > 0.02 && r.mode === 'run') {
      var wv2 = SH.wire(r, SH.rushD(r, r.x)), sg = r.y >= wv2.y ? 1 : -1;
      danger(c, r.x, r.y, r.x, wv2.y + sg * wv2.hw, r.danger, r.t);
    }
  };
})();

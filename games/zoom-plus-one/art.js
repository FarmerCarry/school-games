/* زوووم +1 — drawing: a road of giant keycaps in perspective over a jelly sea, gates, ducks,
 * jelly cubes, golden keys, the space-bar ramp with its green tip, rings and the next island,
 * and the nine runners. Everything is drawn in code on a 1280×720 canvas. */
(function () {
  'use strict';
  var ZP = window.ZP, A = ZP.art = {}, M = Math;
  var W = A.W = 1280, H = A.H = 720, HZ = 250, P = 620, CAMH = 2.2;
  // sky top, sky low, sea far, sea near, wave, keys (4), key side, pad, accent
  var THEMES = [
    { sky: ['#ffb3d9', '#ffe1f0'], sea: ['#ff8cc6', '#ff4fa3'], wave: '#ffd1e8', keys: ['#ff9fd0', '#c58cff', '#ffd1ea', '#ff6fb5'], side: '#b84a8a', pad: '#fff1f8', sun: '#fff3a8', name: 'جيلي الفراولة' },
    { sky: ['#8ff0d8', '#dcfff6'], sea: ['#53d6b4', '#1fb592'], wave: '#bff7e8', keys: ['#7eeacb', '#5fc2ff', '#c8fff0', '#3fd6a6'], side: '#1d8a73', pad: '#effffa', sun: '#ffffff', name: 'بحيرة النعناع' },
    { sky: ['#ff9a5a', '#ffd39a'], sea: ['#ff7a3d', '#e8531e'], wave: '#ffc59e', keys: ['#ffb36b', '#ff6f6f', '#ffe0a8', '#ffd04a'], side: '#a8431c', pad: '#fff4e6', sun: '#ffef7a', name: 'غروب البرتقال' },
    { sky: ['#1c1446', '#4a2b86'], sea: ['#5a2ea6', '#341a72'], wave: '#9b7dff', keys: ['#7b5cff', '#ff5fd2', '#3ee0ff', '#b48cff'], side: '#22104f', pad: '#ece6ff', sun: '#fff7d6', name: 'جيلي الفضاء' },
    { sky: ['#5ec8ff', '#c9efff'], sea: ['#2fa8ff', '#1474d6'], wave: '#a6e2ff', keys: ['#6fd0ff', '#ffe066', '#b6ecff', '#4fb2ff'], side: '#145a9e', pad: '#f0faff', sun: '#fffbd1', name: 'محيط التوت الأزرق' },
    { sky: ['#fff27a', '#fffbd6'], sea: ['#ffe14d', '#ffc61a'], wave: '#fff4a8', keys: ['#ffe66b', '#8be04f', '#fff6b8', '#ffb84d'], side: '#b88a00', pad: '#fffdf0', sun: '#ffffff', name: 'بحر الليمون' }
  ];
  A.THEMES = THEMES;
  var LETTERS = 'أبتثجحخدذرزسشصضطظعغفقكلمنهوي0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  var cam = A.cam = { z: -7, x: 2, y: 0 };

  function d(z) { return M.max(0.35, z - cam.z); }
  function px(x, z) { return W / 2 + (x - cam.x) * P / d(z); }
  function py(y, z) { return HZ + (CAMH + cam.y - y) * P / d(z); }
  A.px = px; A.py = py;
  A.scale = function (z) { return P / d(z); };
  function poly(g, pts, fill) { if (!pts) return; g.beginPath(); g.moveTo(pts[0], pts[1]); for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]); g.closePath(); g.fillStyle = fill; g.fill(); }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, gg = n >> 8 & 255, b = n & 255;
    function f(c) { return M.max(0, M.min(255, M.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); }
    return '#' + ((1 << 24) + (f(r) << 16) + (f(gg) << 8) + f(b)).toString(16).slice(1);
  }
  A.shade = shade;

  /* ------------------------------------------------------------ backdrop */
  A.back = function (g, th, t) {
    var T = THEMES[th];
    var sky = g.createLinearGradient(0, 0, 0, HZ);
    sky.addColorStop(0, T.sky[0]); sky.addColorStop(1, T.sky[1]);
    g.fillStyle = sky; g.fillRect(0, 0, W, HZ + 2);
    // sun or moon, clouds or stars
    g.fillStyle = T.sun; g.globalAlpha = 0.9;
    g.beginPath(); g.arc(980 - cam.x * 8, 120, 52, 0, M.PI * 2); g.fill();
    g.globalAlpha = 1;
    if (th === 3) {
      g.fillStyle = '#ffffff';
      for (var i = 0; i < 40; i++) { var sx = (i * 197 + 40) % W, sy = (i * 83) % (HZ - 20); g.globalAlpha = 0.4 + 0.4 * M.sin(t * 2 + i); g.fillRect(sx, sy, 3, 3); }
      g.globalAlpha = 1;
    } else {
      g.fillStyle = 'rgba(255,255,255,.85)';
      for (var c = 0; c < 4; c++) {
        var cx = ((c * 360 + t * 12 - cam.x * 14) % (W + 300) + W + 300) % (W + 300) - 150, cy = 60 + (c % 2) * 70;
        g.beginPath(); g.ellipse(cx, cy, 70, 22, 0, 0, M.PI * 2); g.ellipse(cx + 40, cy - 14, 44, 22, 0, 0, M.PI * 2); g.ellipse(cx - 40, cy - 6, 36, 18, 0, 0, M.PI * 2); g.fill();
      }
    }
    // far hills
    g.fillStyle = shade(T.sea[0], -0.12);
    g.beginPath(); g.moveTo(0, HZ);
    for (var x = 0; x <= W; x += 40) g.lineTo(x, HZ - 18 - 14 * M.sin(x * 0.011 + 1) - 8 * M.sin(x * 0.031));
    g.lineTo(W, HZ); g.closePath(); g.fill();
    // the sea
    var sea = g.createLinearGradient(0, HZ, 0, H);
    sea.addColorStop(0, T.sea[0]); sea.addColorStop(1, T.sea[1]);
    g.fillStyle = sea; g.fillRect(0, HZ, W, H - HZ);
    g.strokeStyle = T.wave; g.lineWidth = 2; g.globalAlpha = 0.55;
    var z0 = M.floor(cam.z / 3) * 3;
    for (var k = 1; k < 30; k++) {
      var z = z0 + k * 3, yy = py(0, z);
      if (yy < HZ + 1 || yy > H) continue;
      g.beginPath();
      for (var xx = -20; xx <= W + 20; xx += 30) {
        var wy = yy + M.sin(xx * 0.02 + t * 2 + z) * 3 * P / d(z) / 30;
        if (xx === -20) g.moveTo(xx, wy); else g.lineTo(xx, wy);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
  };

  /* ------------------------------------------------------------ the road */
  var NEAR = 0.7;
  function quad(x0, x1, z0, z1, y0, y1) {
    var zn = cam.z + NEAR;
    if (z0 < zn) { if (z1 <= zn) return null; y0 = y0 + (y1 - y0) * (zn - z0) / (z1 - z0); z0 = zn; }
    return [px(x0, z0), py(y0, z0), px(x1, z0), py(y0, z0), px(x1, z1), py(y1, z1), px(x0, z1), py(y1, z1)];
  }
  // a vertical face across x at depth z (skipped when z is behind the near plane)
  function face(x0, x1, z, yTop, yBot) { return z < cam.z + NEAR ? null : [px(x0, z), py(yTop, z), px(x1, z), py(yTop, z), px(x1, z), py(yBot, z), px(x0, z), py(yBot, z)]; }
  // a side wall along z at x from (z0, top0) to (z1, top1), down to yBot
  function wall(x, z0, z1, t0, t1, yBot) {
    var zn = cam.z + NEAR;
    if (z0 < zn) { if (z1 <= zn) return null; t0 = t0 + (t1 - t0) * (zn - z0) / (z1 - z0); z0 = zn; }
    return [px(x, z0), py(t0, z0), px(x, z1), py(t1, z1), px(x, z1), py(yBot, z1), px(x, z0), py(yBot, z0)];
  }
  // a keycap's top face and front side; lane 0..4, row r
  function keycap(g, lane, r, top, side, lift, letter, glow) {
    var x0 = lane - 2.5 + 0.06, x1 = lane - 1.5 - 0.06, z0 = r + 0.06, z1 = r + 0.94, hy = 0.22 + lift;
    if (d(z0) < 0.6) return;
    // front side
    poly(g, face(x0, x1, z0, hy, -0.4), side);
    poly(g, quad(x0, x1, z0, z1, hy, hy), top);
    if (glow) { g.globalAlpha = glow; poly(g, quad(x0 + 0.1, x1 - 0.1, z0 + 0.1, z1 - 0.1, hy, hy), '#ffffff'); g.globalAlpha = 1; }
    if (letter && d(z0) < 16) {
      var s = P / d(r + 0.5);
      g.fillStyle = 'rgba(255,255,255,.75)';
      g.font = '800 ' + M.round(s * 0.42) + 'px Baloo, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(letter, px(lane - 2, r + 0.5), py(hy, r + 0.5));
    }
  }
  A.road = function (g, w, t, save) {
    var sp = w.spec, T = THEMES[sp.theme], far = M.min(sp.rows - 1, M.floor(cam.z + 70)), near = M.max(-ZP.PAD, M.floor(cam.z + 0.6));
    var objs = [];
    // the next island and the sea markers first (they are farthest)
    var rampEnd = ZP.rampEnd(sp), isl = ZP.island(sp);
    if (isl - cam.z < 90) {
      island(g, isl, T, sp.n + 1);
      // rings at a quarter, half and three quarters of the gap, and the best jump so far
      for (var i = ZP.RINGS.length - 1; i >= 0; i--) objs.push({ z: rampEnd + sp.gap * ZP.RINGS[i], f: ring, a: [ZP.RINGS[i], ZP.jumpPay(sp.n, ZP.RINGS[i]) * ZP.winMult(save)] });
      if (save.far > 0) objs.push({ z: rampEnd + sp.gap * save.far, f: bestFlag, a: [] });
    }
    // the ramp
    if (sp.rows - cam.z < 90) ramp(g, sp, T, w);
    for (var r = far; r >= near; r--) {
      if (r < 0) continue;
      for (var l = 0; l < ZP.LANES; l++) {
        var k = (r * 7 + l * 3) % 4, stepped = r <= w.maxRow;
        var top = stepped ? shade(T.keys[k], 0.25) : T.keys[k];
        keycap(g, l, r, top, T.side, stepped ? -0.08 : 0, LETTERS[(r * 5 + l * 11 + sp.n * 3) % LETTERS.length], stepped && r > w.maxRow - 3 ? 0.35 : 0);
      }
    }
    // the start pad
    if (near < 0) {
      var x0 = -2.5, x1 = 2.5;
      poly(g, quad(x0, x1, -ZP.PAD, 0, 0.22, 0.22), T.pad);
      g.fillStyle = shade(T.side, 0.2); g.font = '800 ' + M.round(P / d(-1.5) * 0.5) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      if (d(-1.5) > 1.2) g.fillText(String(sp.n), px(0, -1.5), py(0.22, -1.5));
    }
    // things on the road
    sp.gates.forEach(function (G, gi) { objs.push({ z: G.row + 0.5, f: gate, a: [G, w.gated[gi], save] }); });
    sp.obs.forEach(function (o, j) { objs.push({ z: o.row + 0.5, f: o.kind === 'duck' ? duck : cube, a: [o, w.hit[j], w.at, t] }); });
    sp.picks.forEach(function (p, i) { if (!w.got[i]) objs.push({ z: p.row + 0.5, f: p.kind === 'gold' ? goldKey : chest, a: [p, t] }); });
    return objs;
  };
  function island(g, z, T, n) {
    var x0 = -3, x1 = 3, z1 = z + 14;
    poly(g, face(x0, x1, z, 0.3, -0.6), T.side);
    poly(g, quad(x0, x1, z, z1, 0.3, 0.3), T.pad);
    if (z + 2 < cam.z + 1.5) return;
    // a flag with the next stage number
    var fx = px(1.8, z + 2), fy = py(0.3, z + 2), s = P / d(z + 2);
    g.strokeStyle = '#3b2a4a'; g.lineWidth = M.max(2, s * 0.05);
    g.beginPath(); g.moveTo(fx, fy); g.lineTo(fx, fy - s * 2.2); g.stroke();
    g.fillStyle = '#ff4f8b'; poly(g, [fx, fy - s * 2.2, fx + s * 1.1, fy - s * 1.9, fx, fy - s * 1.6], '#ff4f8b');
    g.fillStyle = '#fff'; g.font = '900 ' + M.round(s * 0.34) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(n), fx + s * 0.4, fy - s * 1.9);
  }
  function ramp(g, sp, T, w) {
    var z0 = sp.rows, z1 = sp.rows + ZP.RAMP, x0 = -2.4, x1 = 2.4, tip = z0 + ZP.RAMP * ZP.TIP;
    var yAt = function (z) { return 0.22 + 1.3 * (z - z0) / ZP.RAMP; };
    // the side (a wedge) then the top: a long space bar, its green tip
    if (z1 < cam.z + NEAR) return;
    if (cam.x > x1) poly(g, wall(x1, z0, z1, 0.22, yAt(z1), -0.4), shade(T.side, -0.15));
    if (cam.x < x0) poly(g, wall(x0, z0, z1, 0.22, yAt(z1), -0.4), shade(T.side, -0.15));
    poly(g, quad(x0, x1, z0, tip, yAt(z0), yAt(tip)), '#ffffff');
    var hot = w.phase === 'run' && ZP.onTip(w);
    poly(g, quad(x0, x1, tip, z1, yAt(tip), yAt(z1)), hot ? '#7dff6a' : '#3fd35a');
    var s = P / d(z0 + 1);
    if (d(z0) > 1) {
      g.fillStyle = shade(T.side, 0.1); g.font = '900 ' + M.round(s * 0.36) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('SPACE', px(0, z0 + 1), py(yAt(z0 + 1), z0 + 1));
    }
  }
  function ring(g, z, frac, pay) {
    var s = P / d(z), x = px(-0.8 + frac * 1.6, z), y = py(0, z);
    if (y < HZ) return;
    g.lineWidth = M.max(2, s * 0.12); g.strokeStyle = '#ffffff';
    g.beginPath(); g.ellipse(x, y, s * 0.7, s * 0.22, 0, 0, M.PI * 2); g.stroke();
    g.strokeStyle = '#ff5f9e'; g.lineWidth = M.max(1, s * 0.05);
    g.beginPath(); g.ellipse(x, y, s * 0.7, s * 0.22, 0, 0, M.PI * 2); g.stroke();
    if (s > 14) {
      g.font = '800 ' + M.round(M.min(40, s * 0.38)) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'bottom';
      g.fillStyle = 'rgba(40,20,60,.55)'; g.fillText('🏆' + pay, x + 2, y - s * 0.32 + 2);
      g.fillStyle = '#fff'; g.fillText('🏆' + pay, x, y - s * 0.32);
    }
  }
  function bestFlag(g, z) {
    var s = P / d(z), x = px(-1.8, z), y = py(0, z);
    if (y < HZ) return;
    g.strokeStyle = '#fff'; g.lineWidth = M.max(1.5, s * 0.04);
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - s * 1.2); g.stroke();
    poly(g, [x, y - s * 1.2, x - s * 0.7, y - s * 1.05, x, y - s * 0.9], '#ffd23f');
    if (s > 16) { g.font = '800 ' + M.round(M.min(28, s * 0.26)) + 'px Baloo, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillText('أفضل قفزة', x, y - s * 1.25); }
  }
  var GATE_COL = { add: '#3fd3ff', turbo: '#b46bff', cup: '#ffc93c' };
  function gate(g, z, G, used, save) {
    var s = P / d(z);
    if (s < 6 || z - cam.z < 3.6) return;
    for (var l = 0; l < ZP.LANES; l++) {
      var o = G.lanes[l], x0 = px(l - 2.45, z), x1 = px(l - 1.55, z), yb = py(0.22, z), yt = py(1.9, z);
      g.globalAlpha = used ? 0.25 : 0.85;
      g.fillStyle = GATE_COL[o.k];
      g.fillRect(x0, yt, s * 0.08, yb - yt); g.fillRect(x1 - s * 0.08, yt, s * 0.08, yb - yt);
      g.globalAlpha = used ? 0.12 : 0.35;
      g.fillRect(x0, yt, x1 - x0, yb - yt);
      g.globalAlpha = used ? 0.3 : 1;
      g.fillStyle = GATE_COL[o.k];
      var bh = s * 0.5;
      g.beginPath(); g.roundRect ? g.roundRect(x0, yt - bh * 0.4, x1 - x0, bh, bh * 0.3) : g.rect(x0, yt - bh * 0.4, x1 - x0, bh); g.fill();
      g.fillStyle = '#ffffff'; g.font = '900 ' + M.round(M.min(44, s * 0.3)) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      var label = o.k === 'add' ? '+' + ZP.nice(o.v * ZP.stepGain(save)) + '⚡' : o.k === 'turbo' ? '🌈×2' : '🏆+' + o.v * ZP.winMult(save);
      if (s > 20) g.fillText(label, (x0 + x1) / 2, yt + bh * 0.1);
    }
    g.globalAlpha = 1;
  }
  function duck(g, z, o, hit, at, t) {
    var s = P / d(z), x = px(o.lane - 2, z), y = py(0.22, z) + (hit ? -s * 1.5 : 0);
    if (s < 5) return;
    if (hit) { g.globalAlpha = 0.5; }
    var bob = M.sin(t * 4 + o.row) * s * 0.03;
    g.fillStyle = '#ffd23f';
    g.beginPath(); g.ellipse(x, y - s * 0.28 + bob, s * 0.36, s * 0.26, 0, 0, M.PI * 2); g.fill();
    g.beginPath(); g.arc(x + s * 0.12, y - s * 0.6 + bob, s * 0.18, 0, M.PI * 2); g.fill();
    g.fillStyle = '#ff8a1f'; poly(g, [x + s * 0.26, y - s * 0.62 + bob, x + s * 0.44, y - s * 0.56 + bob, x + s * 0.26, y - s * 0.52 + bob], '#ff8a1f');
    g.fillStyle = '#2a1a2e'; g.beginPath(); g.arc(x + s * 0.16, y - s * 0.66 + bob, s * 0.035, 0, M.PI * 2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(x - s * 0.12, y - s * 0.36 + bob, s * 0.1, s * 0.05, -0.4, 0, M.PI * 2); g.fill();
    g.globalAlpha = 1;
  }
  function cube(g, z, o, hit, at, t) {
    var s = P / d(z), x = px(ZP.cubeX(o, at) - 2, z), y = py(0.22, z) + (hit ? -s * 1.5 : 0);
    if (s < 5) return;
    var wob = 1 + M.sin(t * 9 + o.row) * 0.05, w2 = s * 0.42 * wob, h2 = s * 0.72 / wob;
    g.globalAlpha = hit ? 0.4 : 0.88;
    g.fillStyle = '#ff3d6e';
    g.beginPath(); g.roundRect ? g.roundRect(x - w2, y - h2, w2 * 2, h2, s * 0.12) : g.rect(x - w2, y - h2, w2 * 2, h2); g.fill();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x - w2 * 0.6, y - h2 * 0.85, w2 * 0.35, h2 * 0.2);
    g.fillStyle = '#2a1a2e'; g.beginPath(); g.arc(x - s * 0.1, y - h2 * 0.5, s * 0.04, 0, M.PI * 2); g.arc(x + s * 0.1, y - h2 * 0.5, s * 0.04, 0, M.PI * 2); g.fill();
    g.globalAlpha = 1;
  }
  function goldKey(g, z, p, t) {
    var s = P / d(z), x0 = p.lane - 2.42, x1 = p.lane - 1.58, z0 = p.row + 0.1, z1 = p.row + 0.9, lift = 0.5 + 0.12 * M.sin(t * 5 + p.row);
    if (s < 5) return;
    poly(g, [px(x0, z0), py(lift, z0), px(x1, z0), py(lift, z0), px(x1, z0), py(lift - 0.3, z0), px(x0, z0), py(lift - 0.3, z0)], '#c98a00');
    poly(g, quad(x0, x1, z0, z1, lift, lift), '#ffd84a');
    g.fillStyle = '#fff6b8'; g.font = '900 ' + M.round(s * 0.42) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('+', px(p.lane - 2, p.row + 0.5), py(lift, p.row + 0.5));
    // sparkle
    var sx = px(p.lane - 2 + 0.3, z0), sy = py(lift + 0.4, z0), k = s * 0.12 * (0.6 + 0.4 * M.sin(t * 8 + p.row));
    poly(g, [sx, sy - k * 2, sx + k * 0.5, sy, sx, sy + k * 2, sx - k * 0.5, sy], '#ffffff');
    poly(g, [sx - k * 2, sy, sx, sy + k * 0.5, sx + k * 2, sy, sx, sy - k * 0.5], '#ffffff');
  }
  function chest(g, z, p, t) {
    var s = P / d(z), x = px(p.lane - 2, z), y = py(0.22, z);
    if (s < 5) return;
    g.fillStyle = '#a0522d'; g.fillRect(x - s * 0.4, y - s * 0.5, s * 0.8, s * 0.5);
    g.fillStyle = '#c8743f'; g.beginPath(); g.ellipse(x, y - s * 0.5, s * 0.4, s * 0.18, 0, M.PI, 0); g.fill();
    g.fillStyle = '#ffd23f'; g.fillRect(x - s * 0.07, y - s * 0.56, s * 0.14, s * 0.2);
    g.fillRect(x - s * 0.4, y - s * 0.3, s * 0.8, s * 0.06);
  }
  A.drawObjects = function (g, objs, runner) {
    if (runner) objs.push(runner);
    objs.sort(function (a, b) { return b.z - a.z; });
    for (var i = 0; i < objs.length; i++) if (objs[i].z > cam.z + 1.2) objs[i].f.apply(null, [g, objs[i].z].concat(objs[i].a));
  };

  /* ------------------------------------------------------------ the runners */
  var SK = {
    toast: { body: '#f2c27b', edge: '#b9773a', shape: 'toast' },
    potato: { body: '#c8955a', edge: '#8a5a2e', shape: 'blob', spots: '#a47240' },
    duck: { body: '#ffd84a', edge: '#e0a800', shape: 'duck' },
    pickle: { body: '#79c25a', edge: '#3f7f2a', shape: 'pickle', spots: '#5aa23f' },
    orange: { body: '#ff9a2e', edge: '#d46a00', shape: 'round', leaf: '#4fbf4a' },
    cupcake: { body: '#ff8fc8', edge: '#d65a9a', shape: 'cupcake' },
    banana: { body: '#ffe45c', edge: '#d1a400', shape: 'banana' },
    jelly: { body: '#ff4f7a', edge: '#c0244c', shape: 'jelly' },
    toaster: { body: '#ffd23f', edge: '#b88a00', shape: 'toaster' }
  };
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  // draws a runner standing on (x, y), `size` tall; opt.run 0..1 animates the legs
  A.runner = function (g, id, x, y, size, opt) {
    opt = opt || {};
    var k = SK[id] || SK.toast, s = size, t = opt.t || 0, run = opt.run || 0;
    var swing = M.sin(t * 16) * run, bob = M.abs(M.sin(t * 16)) * run * s * 0.05;
    g.save();
    g.translate(x, y - bob);
    if (opt.lean) g.rotate(opt.lean);
    // shadow
    if (!opt.air) { g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(0, bob, s * 0.32, s * 0.07, 0, 0, M.PI * 2); g.fill(); }
    // legs and shoes
    g.strokeStyle = '#2a1a2e'; g.lineWidth = s * 0.05; g.lineCap = 'round';
    var shoe = opt.shoe || '#ff4f8b';
    for (var side = -1; side <= 1; side += 2) {
      var lx = side * s * 0.13, fy = -s * 0.03 - M.max(0, side * swing) * s * 0.12, fx = lx + side * swing * s * 0.12;
      g.beginPath(); g.moveTo(lx, -s * 0.3); g.lineTo(fx, fy); g.stroke();
      g.fillStyle = shoe; g.beginPath(); g.ellipse(fx + s * 0.03, fy, s * 0.09, s * 0.05, 0, 0, M.PI * 2); g.fill();
    }
    // arms
    for (side = -1; side <= 1; side += 2) {
      var ay = -s * 0.55, hx = side * s * 0.42, hy = ay - s * 0.08 - side * swing * s * 0.12;
      if (opt.cheer) hy = ay - s * 0.35;
      g.beginPath(); g.moveTo(side * s * 0.25, ay); g.lineTo(hx, hy); g.stroke();
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(hx, hy, s * 0.04, 0, M.PI * 2); g.fill(); g.stroke();
    }
    g.lineWidth = s * 0.04;
    var bw = s * 0.56, bh = s * 0.62, by = -s * 0.92;
    g.fillStyle = k.body; g.strokeStyle = '#2a1a2e';
    switch (k.shape) {
      case 'toast':
        rr(g, -bw / 2, by, bw, bh, s * 0.1); g.fillStyle = k.edge; g.fill(); g.stroke();
        rr(g, -bw / 2 + s * 0.05, by + s * 0.05, bw - s * 0.1, bh - s * 0.1, s * 0.08); g.fillStyle = k.body; g.fill();
        g.beginPath(); g.ellipse(-bw * 0.25, by, bw * 0.3, s * 0.1, 0, M.PI, 0); g.ellipse(bw * 0.25, by, bw * 0.3, s * 0.1, 0, M.PI, 0); g.fillStyle = k.edge; g.fill();
        break;
      case 'blob':
        g.beginPath(); g.ellipse(0, by + bh / 2, bw * 0.55, bh * 0.52, 0.1, 0, M.PI * 2); g.fill(); g.stroke();
        g.fillStyle = k.spots; [[-0.12, 0.7], [0.15, 0.35], [0.05, 0.85]].forEach(function (p) { g.beginPath(); g.arc(p[0] * s, by + p[1] * bh, s * 0.03, 0, M.PI * 2); g.fill(); });
        break;
      case 'duck':
        g.beginPath(); g.ellipse(0, by + bh * 0.55, bw * 0.55, bh * 0.48, 0, 0, M.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#ff8a1f'; g.beginPath(); g.ellipse(0, by + bh * 0.48, s * 0.12, s * 0.05, 0, 0, M.PI * 2); g.fill(); g.stroke();
        g.fillStyle = k.body; g.beginPath(); g.ellipse(0, by + s * 0.02, s * 0.05, s * 0.09, 0, 0, M.PI * 2); g.fill();
        break;
      case 'pickle':
        rr(g, -bw * 0.38, by - s * 0.1, bw * 0.76, bh + s * 0.1, bw * 0.38); g.fill(); g.stroke();
        g.fillStyle = k.spots; [[-0.1, 0.1], [0.1, 0.5], [-0.08, 0.8], [0.12, 0.2]].forEach(function (p) { g.beginPath(); g.arc(p[0] * s, by + p[1] * bh, s * 0.025, 0, M.PI * 2); g.fill(); });
        break;
      case 'round':
        g.beginPath(); g.arc(0, by + bh / 2, bw * 0.52, 0, M.PI * 2); g.fill(); g.stroke();
        g.fillStyle = k.leaf; g.beginPath(); g.ellipse(s * 0.06, by - s * 0.02, s * 0.1, s * 0.04, -0.5, 0, M.PI * 2); g.fill();
        break;
      case 'cupcake':
        g.fillStyle = '#7fd3ff'; g.beginPath(); g.moveTo(-bw * 0.4, by + bh * 0.45); g.lineTo(bw * 0.4, by + bh * 0.45); g.lineTo(bw * 0.3, by + bh); g.lineTo(-bw * 0.3, by + bh); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = k.body; g.beginPath(); g.ellipse(0, by + bh * 0.42, bw * 0.5, bh * 0.32, 0, M.PI, 0); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#ff2b55'; g.beginPath(); g.arc(0, by + s * 0.05, s * 0.06, 0, M.PI * 2); g.fill();
        break;
      case 'banana':
        g.beginPath(); g.moveTo(-bw * 0.2, by - s * 0.05); g.quadraticCurveTo(bw * 0.7, by + bh * 0.4, -bw * 0.1, by + bh); g.quadraticCurveTo(bw * 0.2, by + bh * 0.4, -bw * 0.4, by + s * 0.05); g.closePath(); g.fill(); g.stroke();
        break;
      case 'jelly':
        g.globalAlpha = 0.9; rr(g, -bw / 2, by, bw, bh, s * 0.14); g.fill(); g.stroke(); g.globalAlpha = 1;
        g.fillStyle = 'rgba(255,255,255,.5)'; g.fillRect(-bw * 0.32, by + s * 0.06, bw * 0.16, bh * 0.3);
        break;
      case 'toaster':
        rr(g, -bw / 2, by, bw, bh, s * 0.08); g.fill(); g.stroke();
        g.fillStyle = k.edge; g.fillRect(-bw * 0.3, by - s * 0.02, bw * 0.2, s * 0.05); g.fillRect(bw * 0.1, by - s * 0.02, bw * 0.2, s * 0.05);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(-bw * 0.4, by + s * 0.06, bw * 0.1, bh * 0.6);
        break;
    }
    // face
    var ey = by + bh * (k.shape === 'cupcake' ? 0.62 : 0.4), ex = s * 0.1;
    g.fillStyle = '#ffffff'; g.lineWidth = s * 0.025;
    g.beginPath(); g.arc(-ex, ey, s * 0.075, 0, M.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(ex, ey, s * 0.075, 0, M.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#2a1a2e';
    var look = opt.look || 0;
    g.beginPath(); g.arc(-ex + look * s * 0.03, ey + s * 0.01, s * 0.035, 0, M.PI * 2); g.arc(ex + look * s * 0.03, ey + s * 0.01, s * 0.035, 0, M.PI * 2); g.fill();
    g.beginPath();
    if (opt.sad) g.arc(0, ey + s * 0.2, s * 0.07, M.PI * 1.15, M.PI * 1.85);
    else g.arc(0, ey + s * 0.1, s * 0.08, 0.15 * M.PI, 0.85 * M.PI);
    g.lineWidth = s * 0.03; g.stroke();
    g.restore();
  };

  /* ------------------------------------------------------------ floats */
  A.float = function (g, f) {
    var a = M.max(0, 1 - f.t / f.life);
    g.globalAlpha = a;
    g.font = '900 ' + M.round(f.size) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = M.max(3, f.size * 0.16); g.strokeStyle = 'rgba(42,26,46,.85)'; g.lineJoin = 'round';
    var y = f.y - f.t * f.rise;
    g.strokeText(f.text, f.x, y); g.fillStyle = f.color; g.fillText(f.text, f.x, y);
    g.globalAlpha = 1;
  };
})();

/* قفزة الإيقاع — drawing: the pulsing equalizer city, the ground and blocks, thorns, pads, rings,
 * portals, the hidden notes, Bloop with a hat (and a balloon when floating), trails and markers.
 * Reads the level and the attempt, never changes them. The beat pulse comes from the runner's
 * position (one beat = 4 cells), so it always lines up with the obstacles. */
(function () {
  'use strict';
  var BD = window.BD, PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos, max = Math.max, min = Math.min, flr = Math.floor;
  var A = BD.art = {};
  var W = A.W = 1280, H = A.H = 720, C = A.CELL = 56, GY = A.GY = 600, PX = A.PX = 300;
  var cam = A.cam = { x: 0 };
  function sx(x) { return PX + (x - cam.x) * C; }
  function sy(y) { return GY - y * C; }
  A.sx = sx; A.sy = sy;

  A.SKINS = [
    { id: 'bloop', name: 'بلوب', body: '#38f0ff', dark: '#0f8fb0', need: 0 },
    { id: 'berry', name: 'توتة', body: '#ff4fd8', dark: '#a8208a', need: 0 },
    { id: 'lime', name: 'ليمونة', body: '#b6ff3a', dark: '#5f9a10', need: 2 },
    { id: 'sun', name: 'شمسة', body: '#ffd23f', dark: '#c98a00', need: 4 },
    { id: 'peach', name: 'خوخة', body: '#ff9a6b', dark: '#c4552a', need: 6 },
    { id: 'grape', name: 'عنبة', body: '#a77bff', dark: '#5b2fc0', need: 8 },
    { id: 'ghost', name: 'شبح', body: '#f4f6ff', dark: '#9aa4c8', need: 11 },
    { id: 'gold', name: 'ذهبي', body: '#ffcc00', dark: '#a86f00', need: 15, shine: 1 }
  ];
  A.HATS = [
    { id: 'none', name: 'بلا قبعة', need: 0 },
    { id: 'phones', name: 'سماعات', need: 1 },
    { id: 'cap', name: 'قبعة', need: 3 },
    { id: 'bow', name: 'فيونكة', need: 5 },
    { id: 'horns', name: 'قرون', need: 7 },
    { id: 'crown', name: 'تاج', need: 10 },
    { id: 'halo', name: 'هالة', need: 13 },
    { id: 'party', name: 'قبعة حفلة', need: 18 }
  ];
  function find(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; }
  A.skin = function (id) { return find(A.SKINS, id); };
  A.hat = function (id) { return find(A.HATS, id); };

  /* ------------------------------------------------------------ background */
  var STARS = [];
  for (var i = 0; i < 70; i++) STARS.push([Math.random() * W, Math.random() * GY * 0.8, 0.5 + Math.random() * 1.8, Math.random()]);
  var BARS = [];
  for (i = 0; i < 40; i++) BARS.push([0.3 + Math.random() * 0.7, Math.random() * TAU]);
  // pulse 1 on the beat, easing to 0 before the next
  A.pulse = function (x) { var f = x / 4 - flr(x / 4); return Math.pow(1 - f, 3); };
  A.back = function (g, colors, x, t, calm) {
    var p = calm ? 0 : A.pulse(x);
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, colors[0]); grd.addColorStop(1, '#05030f');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    for (var i = 0; i < STARS.length; i++) {
      var st = STARS[i], X = ((st[0] - x * 6 * st[2]) % W + W) % W;
      g.globalAlpha = 0.35 + 0.4 * sin(t * 2 + st[3] * 9) * 0.5 + 0.2 * p;
      g.fillStyle = '#ffffff'; g.fillRect(X, st[1], st[2], st[2]);
    }
    g.globalAlpha = 1;
    // a big speaker moon that thumps on the beat
    var mx = W * 0.72, my = GY * 0.42, mr = 120 + 14 * p;
    var halo = g.createRadialGradient(mx, my, mr * 0.4, mx, my, mr * 2.2);
    halo.addColorStop(0, colors[1] + '55'); halo.addColorStop(1, colors[1] + '00');
    g.fillStyle = halo; g.fillRect(mx - mr * 2.2, my - mr * 2.2, mr * 4.4, mr * 4.4);
    g.strokeStyle = colors[1]; g.globalAlpha = 0.35 + 0.35 * p; g.lineWidth = 6;
    for (var ring = 0; ring < 3; ring++) { g.beginPath(); g.arc(mx, my, mr * (0.45 + ring * 0.28) + p * 10 * ring, 0, TAU); g.stroke(); }
    g.globalAlpha = 1;
    // the equalizer city far behind (slow parallax), bouncing on the beat
    var bw = 40, off = (x * 10) % bw;
    for (i = -1; i < W / bw + 1; i++) {
      var k = (i + flr(x * 10 / bw)) % BARS.length, b = BARS[(k + BARS.length) % BARS.length];
      var hgt = 50 + 150 * b[0] * (0.55 + 0.45 * (calm ? 0.5 + 0.5 * sin(t * 1.5 + b[1]) : p * (0.5 + 0.5 * sin(b[1] + flr(x / 4)))));
      var X0 = i * bw - off, gr = g.createLinearGradient(0, GY - hgt, 0, GY);
      gr.addColorStop(0, colors[2]); gr.addColorStop(1, colors[1] + '00');
      g.fillStyle = gr; g.globalAlpha = 0.22 + 0.18 * p;
      g.fillRect(X0 + 5, GY - hgt, bw - 10, hgt);
      g.globalAlpha = 0.6 + 0.4 * p; g.fillStyle = colors[2];
      g.fillRect(X0 + 5, GY - hgt - 8, bw - 10, 4);
    }
    g.globalAlpha = 1;
    // beat lines
    var first = flr((cam.x - PX / C) / 4) * 4;
    for (var bx = first; bx < cam.x + W / C; bx += 4) {
      var X1 = sx(bx);
      g.fillStyle = colors[2]; g.globalAlpha = 0.06 + 0.12 * p;
      g.fillRect(X1 - 1, 0, 2, GY);
    }
    g.globalAlpha = 1;
  };

  /* ------------------------------------------------------------ the level */
  function rr(g, x, y, w, h, r) { g.beginPath(); g.roundRect ? g.roundRect(x, y, w, h, r) : g.rect(x, y, w, h); }
  A.level = function (g, L, s, colors, t, saved, glide) {
    var c0 = flr(cam.x - PX / C) - 1, c1 = flr(cam.x + (W - PX) / C) + 1, p = A.pulse(s.x), c, r;
    // ground: tiles that light up on the beat they belong to
    var beatNow = flr(s.x / 4);
    for (c = c0; c <= c1; c++) {
      if (c >= 0 && L.ground[c] === 0) continue;
      var X0 = sx(c), lit = flr(c / 4) === beatNow ? p : 0;
      g.fillStyle = flr(c / 4) % 2 ? '#150e3c' : '#1b1249'; g.fillRect(X0, GY, C + 1, H - GY);
      g.fillStyle = colors[1]; g.fillRect(X0, GY, C + 1, 5);
      g.globalAlpha = 0.1 + 0.5 * lit; g.fillStyle = colors[2]; g.fillRect(X0 + 4, GY + 12, C - 8, 10); g.globalAlpha = 1;
      g.fillStyle = '#ffffff10'; g.fillRect(X0, GY + 40, C + 1, 2); g.fillRect(X0, GY + 80, C + 1, 2);
      if (c >= 0 && L.ground[c - 1] === 0) { g.fillStyle = colors[1]; g.fillRect(X0, GY, 4, H - GY); }
      if (c >= 0 && L.ground[c + 1] === 0) { g.fillStyle = colors[1]; g.fillRect(X0 + C - 4, GY, 4, H - GY); }
    }
    // the glide ceiling
    if (glide) { g.fillStyle = '#120c33'; g.fillRect(0, 0, W, sy(BD.PHYS.CEIL)); g.fillStyle = colors[1]; g.fillRect(0, sy(BD.PHYS.CEIL) - 4, W, 4); }
    // blocks
    for (c = c0; c <= c1; c++) {
      var m = L.grid[c];
      if (!m) continue;
      for (r = 0; r < 16; r++) {
        if (!(m & (1 << r))) continue;
        var X = sx(c), Y = sy(r + 1);
        g.fillStyle = '#1d1450'; rr(g, X + 1, Y + 1, C - 2, C - 2, 8); g.fill();
        g.strokeStyle = colors[2]; g.globalAlpha = 0.7 + 0.3 * p; g.lineWidth = 3; rr(g, X + 4, Y + 4, C - 8, C - 8, 7); g.stroke();
        g.globalAlpha = 0.18; g.fillStyle = colors[2]; g.fillRect(X + 12, Y + 12, C - 24, C - 24); g.globalAlpha = 1;
        if (!(m & (1 << (r + 1)))) { g.fillStyle = colors[1]; g.fillRect(X + 2, Y, C - 4, 4); }
      }
    }
    // things
    for (c = c0; c <= c1; c++) {
      var list = L.cols[c];
      if (!list) continue;
      for (var k = 0; k < list.length; k++) thing(g, list[k], s, colors, t, p, saved);
    }
    if (L.end) {
      var fx = sx(L.end);
      if (fx < W + 40) {
        for (r = 0; r < 12; r++) for (var q = 0; q < 2; q++) { g.fillStyle = (r + q) % 2 ? '#ffffff' : '#20173f'; g.fillRect(fx + q * 14, sy(r * 0.75 + 0.75), 14, 0.75 * C); }
      }
    }
  };
  function thing(g, o, s, colors, t, p, saved) {
    var X = sx(o.c), Y = sy(o.r + 1), cx = X + C / 2, cy = Y + C / 2, used = s.used[o.id];
    if (o.t === 'thorn') {
      var hh = o.h * C * 1.15, w2 = o.small ? C * 0.26 : C * 0.4;
      g.shadowColor = '#ff3d7f'; g.shadowBlur = 12;
      g.fillStyle = '#ff3d7f'; g.strokeStyle = '#ffd1e3'; g.lineWidth = 3;
      g.beginPath();
      if (o.dir > 0) { g.moveTo(cx - w2, Y + C); g.lineTo(cx, Y + C - hh - 2 * p); g.lineTo(cx + w2, Y + C); }
      else { g.moveTo(cx - w2, Y); g.lineTo(cx, Y + hh + 2 * p); g.lineTo(cx + w2, Y); }
      g.closePath(); g.fill(); g.shadowBlur = 0; g.stroke();
    } else if (o.t === 'pad') {
      g.fillStyle = used ? '#a88a20' : '#ffd23f';
      g.beginPath(); g.ellipse(cx, Y + C - 4, C * 0.42, C * 0.2 + (used ? 0 : 3 * p), 0, PI, 0); g.fill();
      g.fillStyle = '#5a3a00'; g.beginPath(); g.moveTo(cx - 8, Y + C - 10); g.lineTo(cx, Y + C - 22); g.lineTo(cx + 8, Y + C - 10); g.fill();
    } else if (o.t === 'ring') {
      var rad = C * (0.42 + 0.06 * p);
      g.strokeStyle = used ? '#7a6a30' : '#ffd23f'; g.lineWidth = 6;
      g.beginPath(); g.arc(cx, cy, rad, 0, TAU); g.stroke();
      if (!used) { g.globalAlpha = 0.25 + 0.3 * p; g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(cx, cy, rad * 0.7, 0, TAU); g.fill(); g.globalAlpha = 1; }
    } else if (o.t === 'portal') {
      var col = o.kind === 'G' ? '#4be08a' : '#ff4fd8';
      g.strokeStyle = col; g.lineWidth = 7; g.globalAlpha = 0.9;
      g.beginPath(); g.ellipse(cx, GY - 2.2 * C, C * 0.38, C * 2.1, 0, 0, TAU); g.stroke();
      g.globalAlpha = 0.18 + 0.1 * p; g.fillStyle = col; g.fill(); g.globalAlpha = 1;
      g.font = '700 34px Fredoka, sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff';
      g.fillText(o.kind === 'G' ? '🎈' : '👟', cx, GY - 2 * C);
    } else if (o.t === 'speed') {
      g.fillStyle = ['#38f0ff', '#4be08a', '#ffd23f', '#ff4f8f'][o.tier]; g.globalAlpha = 0.85;
      for (var j = 0; j < o.tier + 1; j++) {
        var bx = cx - 18 + j * 14;
        g.beginPath(); g.moveTo(bx, GY - 3 * C); g.lineTo(bx + 14, GY - 2.5 * C); g.lineTo(bx, GY - 2 * C); g.lineTo(bx + 6, GY - 2.5 * C); g.closePath(); g.fill();
      }
      g.globalAlpha = 1;
    } else if (o.t === 'coin') {
      if (used) return;
      var had = saved && saved.indexOf(o.idx) >= 0, bob = sin(t * 3 + o.c) * 4;
      g.globalAlpha = had ? 0.35 : 1;
      g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(cx, cy + bob, C * 0.36, 0, TAU); g.fill();
      g.fillStyle = '#7a4a00'; g.font = '700 32px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('♪', cx, cy + bob + 2); g.textBaseline = 'alphabetic';
      g.globalAlpha = 1;
    }
  }
  // a dashed line where the best attempt ended, and practice checkpoints
  A.marker = function (g, x, label, color) {
    var X = sx(x);
    if (X < -40 || X > W + 40) return;
    g.strokeStyle = color; g.lineWidth = 3; g.setLineDash([10, 8]);
    g.beginPath(); g.moveTo(X, 150); g.lineTo(X, GY); g.stroke(); g.setLineDash([]);
    g.fillStyle = color; g.font = '700 20px Fredoka, sans-serif'; g.textAlign = 'center';
    var parts = String(label).split('\n');
    g.direction = 'rtl'; g.fillText(parts[0], X, 118);
    if (parts[1]) { g.direction = 'ltr'; g.fillText(parts[1], X, 142); }
    g.direction = 'inherit';
  };
  A.flag = function (g, x, y) {
    var X = sx(x), Y = sy(y);
    g.fillStyle = '#4be08a'; g.beginPath(); g.moveTo(X, Y - 46); g.lineTo(X + 12, Y - 34); g.lineTo(X, Y - 22); g.lineTo(X - 12, Y - 34); g.closePath(); g.fill();
  };

  /* ------------------------------------------------------------ Bloop */
  A.bloop = function (g, X, Y, size, skinId, hatId, o) {
    // X, Y: the bottom middle on screen; o: { vy, ground, glide, t, blink, dead }
    o = o || {};
    var sk = A.skin(skinId), R = size / 2;
    var st = o.ground ? 1 + 0.12 * (o.land || 0) : 1 - max(-0.15, min(0.15, (o.vy || 0) / 120));
    var sw = 2 - st;
    if (o.glide) {
      // the balloon on a string
      var bx = X - R * 0.2, by = Y - size * 2.3 + sin((o.t || 0) * 4) * 3;
      g.strokeStyle = '#ffffff'; g.lineWidth = 2; g.beginPath(); g.moveTo(X, Y - size * 0.9); g.quadraticCurveTo(bx + 6, by + size * 0.8, bx, by + size * 0.55); g.stroke();
      g.fillStyle = '#ff4f8f'; g.beginPath(); g.ellipse(bx, by, size * 0.48, size * 0.58, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffffff66'; g.beginPath(); g.ellipse(bx - size * 0.16, by - size * 0.2, size * 0.1, size * 0.16, 0.4, 0, TAU); g.fill();
    }
    g.save();
    g.translate(X, Y);
    g.scale(sw, st);
    // body
    g.fillStyle = sk.dark; g.beginPath(); g.ellipse(0, -R, R + 3, R + 3, 0, 0, TAU); g.fill();
    var grd = g.createRadialGradient(-R * 0.3, -R * 1.35, R * 0.2, 0, -R, R * 1.1);
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.25, sk.body); grd.addColorStop(1, sk.dark);
    g.fillStyle = grd; g.beginPath(); g.ellipse(0, -R, R, R, 0, 0, TAU); g.fill();
    // face
    var blink = o.blink ? 0.15 : 1, ex = R * 0.32, ey = -R * 1.12;
    if (o.dead) {
      g.strokeStyle = '#1a1033'; g.lineWidth = 3;
      [-1, 1].forEach(function (d) { g.beginPath(); g.moveTo(d * ex + ex * 0.2 - 5, ey - 5); g.lineTo(d * ex + ex * 0.2 + 5, ey + 5); g.moveTo(d * ex + ex * 0.2 + 5, ey - 5); g.lineTo(d * ex + ex * 0.2 - 5, ey + 5); g.stroke(); });
    } else {
      g.fillStyle = '#ffffff';
      g.beginPath(); g.ellipse(ex * 0.2 - ex, ey, R * 0.2, R * 0.26 * blink, 0, 0, TAU); g.ellipse(ex * 0.2 + ex, ey, R * 0.2, R * 0.26 * blink, 0, 0, TAU); g.fill();
      g.fillStyle = '#1a1033';
      g.beginPath(); g.arc(ex * 0.2 - ex + R * 0.07, ey + 1, R * 0.11 * blink, 0, TAU); g.arc(ex * 0.2 + ex + R * 0.07, ey + 1, R * 0.11 * blink, 0, TAU); g.fill();
      g.strokeStyle = '#1a1033'; g.lineWidth = 3; g.beginPath();
      if ((o.vy || 0) > 4) g.arc(R * 0.12, -R * 0.62, R * 0.16, 0, TAU); else g.arc(R * 0.12, -R * 0.72, R * 0.22, 0.15 * PI, 0.85 * PI);
      g.stroke();
      g.fillStyle = '#ff7ab8'; g.globalAlpha = 0.5; g.beginPath(); g.arc(-R * 0.48, -R * 0.75, R * 0.12, 0, TAU); g.arc(R * 0.7, -R * 0.75, R * 0.12, 0, TAU); g.fill(); g.globalAlpha = 1;
    }
    if (sk.shine) { g.fillStyle = '#ffffffaa'; g.beginPath(); g.arc(-R * 0.5, -R * 1.5, R * 0.12, 0, TAU); g.fill(); }
    hat(g, hatId, R);
    g.restore();
  };
  function hat(g, id, R) {
    var top = -R * 2;
    switch (id) {
      case 'phones':
        g.strokeStyle = '#2a2a3a'; g.lineWidth = 5; g.beginPath(); g.arc(0, -R, R * 1.05, PI * 1.08, PI * 1.92); g.stroke();
        g.fillStyle = '#ff4f8f'; rr(g, -R * 1.2, -R * 1.25, R * 0.36, R * 0.6, 5); g.fill(); rr(g, R * 0.84, -R * 1.25, R * 0.36, R * 0.6, 5); g.fill();
        break;
      case 'cap':
        g.fillStyle = '#ff4d5e'; g.beginPath(); g.arc(0, top + R * 0.55, R * 0.78, PI, 0); g.fill();
        g.fillRect(0, top + R * 0.42, R * 1.2, R * 0.16);
        break;
      case 'bow':
        g.fillStyle = '#ff7ab8'; g.beginPath(); g.moveTo(0, top + 6); g.lineTo(-R * 0.6, top - 8); g.lineTo(-R * 0.6, top + 18); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(0, top + 6); g.lineTo(R * 0.6, top - 8); g.lineTo(R * 0.6, top + 18); g.closePath(); g.fill();
        g.fillStyle = '#ff4fd8'; g.beginPath(); g.arc(0, top + 6, 6, 0, TAU); g.fill();
        break;
      case 'horns':
        g.fillStyle = '#ffd1e3';
        [-1, 1].forEach(function (d) { g.beginPath(); g.moveTo(d * R * 0.35, top + 10); g.quadraticCurveTo(d * R * 0.9, top - 4, d * R * 0.7, top - 16); g.lineTo(d * R * 0.6, top + 12); g.closePath(); g.fill(); });
        break;
      case 'crown':
        g.fillStyle = '#ffd23f'; g.beginPath();
        g.moveTo(-R * 0.6, top + 8); g.lineTo(-R * 0.6, top - 10); g.lineTo(-R * 0.3, top); g.lineTo(0, top - 14); g.lineTo(R * 0.3, top); g.lineTo(R * 0.6, top - 10); g.lineTo(R * 0.6, top + 8); g.closePath(); g.fill();
        g.fillStyle = '#ff4d5e'; g.beginPath(); g.arc(0, top + 1, 4, 0, TAU); g.fill();
        break;
      case 'halo':
        g.strokeStyle = '#fff3a0'; g.lineWidth = 4; g.beginPath(); g.ellipse(0, top - 10, R * 0.6, R * 0.18, 0, 0, TAU); g.stroke();
        break;
      case 'party':
        g.fillStyle = '#4be08a'; g.beginPath(); g.moveTo(-R * 0.45, top + 10); g.lineTo(R * 0.1, top - R * 1.1); g.lineTo(R * 0.55, top + 10); g.closePath(); g.fill();
        g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(R * 0.1, top - R * 1.1, 6, 0, TAU); g.fill();
        break;
    }
  }
  A.rr = rr;
})();

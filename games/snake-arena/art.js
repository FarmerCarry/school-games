/* ساحة الثعابين — drawing: the honeycomb arena and its glowing wall, food and power orbs, the
 * snakes as smooth striped tubes with faces, shield bubbles, names, a crown for the leader, the
 * golden-rush arrow and the mini map. Reads the world, never changes it. */
(function () {
  'use strict';
  var SA = window.SA, PI = Math.PI, TAU = PI * 2, cos = Math.cos, sin = Math.sin, min = Math.min, max = Math.max;
  var A = SA.art = {};
  var W = A.W = 1280, H = A.H = 720;
  var cam = A.cam = { x: 0, y: 0, zoom: 1 };
  function sx(x) { return W / 2 + (x - cam.x) * cam.zoom; }
  function sy(y) { return H / 2 + (y - cam.y) * cam.zoom; }
  A.sx = sx; A.sy = sy;
  var skinCache = {};
  A.skin = function (id) { return skinCache[id] || (skinCache[id] = SA.SKINS.filter(function (s) { return s.id === id; })[0] || SA.SKINS[0]); };

  // the honeycomb floor tile
  var tile = null;
  function makeTile() {
    var c = document.createElement('canvas'), s = 60, h = s * Math.sqrt(3);
    c.width = s * 3; c.height = Math.round(h);
    var g = c.getContext('2d');
    g.fillStyle = '#1c2b4a'; g.fillRect(0, 0, c.width, c.height);
    g.strokeStyle = '#26395f'; g.lineWidth = 4;
    function hex(x, y) { g.beginPath(); for (var i = 0; i < 6; i++) { var a = PI / 3 * i; g.lineTo(x + cos(a) * s * 0.95, y + sin(a) * s * 0.95); } g.closePath(); g.stroke(); g.fillStyle = '#20304f'; g.fill(); }
    hex(0, 0); hex(s * 3, 0); hex(0, h); hex(s * 3, h); hex(s * 1.5, h / 2);
    return c;
  }
  // a glowing dot per colour, drawn once
  var dots = {};
  function dot(color) {
    var d = dots[color];
    if (d) return d;
    d = document.createElement('canvas'); d.width = d.height = 48;
    var g = d.getContext('2d'), grd = g.createRadialGradient(24, 24, 2, 24, 24, 24);
    var col = color === 'gold' ? '#ffd700' : color;
    grd.addColorStop(0, '#ffffff'); grd.addColorStop(0.25, col); grd.addColorStop(0.55, col + '66'); grd.addColorStop(1, col + '00');
    g.fillStyle = grd; g.fillRect(0, 0, 48, 48);
    return (dots[color] = d);
  }

  A.floor = function (g, Wd, t) {
    if (!tile) tile = makeTile();
    var pat = g.createPattern(tile, 'repeat');
    g.save();
    g.fillStyle = '#0b1020'; g.fillRect(0, 0, W, H);
    g.translate(sx(0), sy(0)); g.scale(cam.zoom, cam.zoom);
    g.beginPath(); g.arc(0, 0, Wd.R, 0, TAU); g.fillStyle = pat; g.fill();
    g.lineWidth = 26; g.strokeStyle = '#ff3b6b44'; g.stroke();
    g.lineWidth = 8; g.strokeStyle = '#ff6b8a'; g.stroke();
    g.restore();
  };
  A.food = function (g, Wd, t) {
    var x0 = cam.x - W / 2 / cam.zoom - 30, x1 = cam.x + W / 2 / cam.zoom + 30, y0 = cam.y - H / 2 / cam.zoom - 30, y1 = cam.y + H / 2 / cam.zoom + 30;
    for (var i = 0; i < Wd.food.length; i++) {
      var f = Wd.food[i];
      if (f.gone || f.x < x0 || f.x > x1 || f.y < y0 || f.y > y1) continue;
      var r = (6 + Math.sqrt(f.v) * 5) * cam.zoom * (1 + 0.12 * sin(t * 4 + f.t));
      g.drawImage(dot(f.gold ? 'gold' : f.c), sx(f.x) - r, sy(f.y) - r, r * 2, r * 2);
    }
    for (i = 0; i < Wd.orbs.length; i++) {
      var o = Wd.orbs[i], P = SA.POWERS[o.type], X = sx(o.x), Y = sy(o.y), R = 22 * cam.zoom * (1 + 0.1 * sin(t * 5 + i));
      if (X < -40 || X > W + 40 || Y < -40 || Y > H + 40) continue;
      g.drawImage(dot(P.color), X - R * 2, Y - R * 2, R * 4, R * 4);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X, Y, R * 0.8, 0, TAU); g.fill();
      g.font = Math.round(R * 1.1) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(['🧲', '✨', '⚡', '🛡️'][o.type], X, Y + 1);
      g.textBaseline = 'alphabetic';
    }
  };

  function path(g, s, n) {
    var xs = s.xs, ys = s.ys, from = max(0, xs.length - n);
    g.beginPath();
    g.moveTo(sx(xs[from]), sy(ys[from]));
    for (var i = from + 1; i < xs.length; i++) g.lineTo(sx(xs[i]), sy(ys[i]));
    g.lineTo(sx(s.x), sy(s.y));
  }
  A.snake = function (g, s, t, opt) {
    if (!s.alive) return;
    var n = SA.points(s.mass), r = s.r * cam.zoom, sk = A.skin(s.skin), cols = sk.colors;
    // skip snakes far off screen (head and tail both outside)
    var tx = s.xs[max(0, s.xs.length - n)], ty = s.ys[max(0, s.ys.length - n)];
    var margin = 60 + r, hx = sx(s.x), hy = sy(s.y), tX = sx(tx), tY = sy(ty);
    if ((hx < -margin && tX < -margin) || (hx > W + margin && tX > W + margin) || (hy < -margin && tY < -margin) || (hy > H + margin && tY > H + margin)) {
      if (Math.abs(s.x - cam.x) * cam.zoom > W * 2 || Math.abs(s.y - cam.y) * cam.zoom > H * 2) return;
    }
    g.lineCap = 'round'; g.lineJoin = 'round';
    path(g, s, n);
    if (s.boosting) { g.strokeStyle = cols[0] + '55'; g.lineWidth = r * 2 + 16 * cam.zoom; g.stroke(); }
    g.strokeStyle = 'rgba(10,10,30,0.55)'; g.lineWidth = r * 2 + 5 * cam.zoom; g.stroke();
    g.strokeStyle = cols[0]; g.lineWidth = r * 2; g.stroke();
    // stripes, one dash pattern per extra colour
    // the stripes are tied to the head, so they travel with the snake
    var band = max(10, r * 1.4), k = cols.length, from = max(0, s.xs.length - n);
    var Lpx = ((s.xs.length - from - 1) * SA.C.SP + s.travel) * cam.zoom;
    for (var c = 1; c < k; c++) {
      g.setLineDash([band, band * (k - 1)]);
      g.lineDashOffset = -Lpx - band * c;
      g.strokeStyle = cols[c]; g.lineWidth = r * 1.7; g.stroke();
    }
    g.setLineDash([]); g.lineDashOffset = 0;
    // a soft shine along the back
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = r * 0.5; g.stroke();
    head(g, s, hx, hy, r, sk, t, opt);
    if (s.protect > 0 || s.pw.shield > 0) {
      g.strokeStyle = s.pw.shield > 0 ? '#c79bff' : 'rgba(255,255,255,0.7)'; g.lineWidth = 3;
      g.globalAlpha = 0.5 + 0.3 * sin(t * 8); g.beginPath(); g.arc(hx, hy, r * 1.9, 0, TAU); g.stroke(); g.globalAlpha = 1;
    }
    if (opt && opt.name) {
      g.font = '700 ' + Math.round(min(22, max(14, 13 + r * 0.3))) + 'px Fredoka, sans-serif'; g.textAlign = 'center'; g.direction = 'rtl';
      g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,0.6)'; g.strokeText(s.name, hx, hy - r - 22); g.fillStyle = '#fff'; g.fillText(s.name, hx, hy - r - 22);
    }
    if (opt && opt.crown) { g.font = Math.round(r * 1.6 + 10) + 'px sans-serif'; g.textAlign = 'center'; g.fillText('👑', hx, hy - r - (opt.name ? 46 : 14)); }
  };
  function head(g, s, X, Y, r, sk, t, opt) {
    g.fillStyle = sk.colors[0]; g.beginPath(); g.arc(X, Y, r * 1.08, 0, TAU); g.fill();
    var a = s.ang, fx = cos(a), fy = sin(a), px = -fy, py = fx, look = s.want - s.ang;
    var lx = cos(s.want) * r * 0.16, ly = sin(s.want) * r * 0.16;
    var e = s.eyes || 'round', er = r * 0.42;
    var ex1 = X + fx * r * 0.35 + px * r * 0.48, ey1 = Y + fy * r * 0.35 + py * r * 0.48;
    var ex2 = X + fx * r * 0.35 - px * r * 0.48, ey2 = Y + fy * r * 0.35 - py * r * 0.48;
    if (e === 'cyclops') { ex1 = ex2 = X + fx * r * 0.4; ey1 = ey2 = Y + fy * r * 0.4; er = r * 0.6; }
    if (e === 'cool') {
      g.fillStyle = '#111'; g.beginPath(); g.arc(ex1, ey1, er * 1.05, 0, TAU); g.arc(ex2, ey2, er * 1.05, 0, TAU); g.fill();
      g.strokeStyle = '#111'; g.lineWidth = r * 0.18; g.beginPath(); g.moveTo(ex1, ey1); g.lineTo(ex2, ey2); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(ex1 - er * 0.3, ey1 - er * 0.3, er * 0.25, 0, TAU); g.fill();
      return;
    }
    var big = e === 'googly' ? 1.25 : 1;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(ex1, ey1, er * big, 0, TAU); if (e !== 'cyclops') g.arc(ex2, ey2, er * big, 0, TAU); g.fill();
    var wob = e === 'googly' ? sin(t * 9) * er * 0.25 : 0;
    g.fillStyle = '#16131f';
    if (e === 'star') {
      [[ex1, ey1], [ex2, ey2]].forEach(function (p) { g.font = Math.round(er * 1.6) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffb703'; g.fillText('★', p[0] + lx, p[1] + ly); g.textBaseline = 'alphabetic'; });
    } else {
      g.beginPath(); g.arc(ex1 + lx + wob, ey1 + ly, er * 0.5, 0, TAU); if (e !== 'cyclops') g.arc(ex2 + lx - wob, ey2 + ly, er * 0.5, 0, TAU); g.fill();
    }
    if (e === 'happy') { g.strokeStyle = '#16131f'; g.lineWidth = r * 0.12; g.beginPath(); g.arc(X + fx * r * 0.2, Y + fy * r * 0.2, r * 0.5, a - 0.6, a + 0.6); g.stroke(); }
    if (e === 'angry') {
      g.strokeStyle = '#16131f'; g.lineWidth = r * 0.16;
      g.beginPath(); g.moveTo(ex1 - fx * er + px * er, ey1 - fy * er + py * er); g.lineTo(ex1 + fx * er * 0.3 - px * er * 0.4, ey1 + fy * er * 0.3 - py * er * 0.4); g.stroke();
      g.beginPath(); g.moveTo(ex2 - fx * er - px * er, ey2 - fy * er - py * er); g.lineTo(ex2 + fx * er * 0.3 + px * er * 0.4, ey2 + fy * er * 0.3 + py * er * 0.4); g.stroke();
    }
  }
  // an arrow at the screen edge pointing at the golden rush
  A.arrow = function (g, x, y, color, label) {
    var X = sx(x), Y = sy(y);
    if (X > 40 && X < W - 40 && Y > 80 && Y < H - 40) return;
    var a = Math.atan2(Y - H / 2, X - W / 2), d = min(W / 2 - 50, H / 2 - 60) / max(Math.abs(cos(a)) * (H / W), Math.abs(sin(a)));
    var ax = W / 2 + cos(a) * min(W / 2 - 50, d), ay = H / 2 + sin(a) * min(H / 2 - 50, d);
    ax = max(50, min(W - 50, ax)); ay = max(90, min(H - 50, ay));
    g.save(); g.translate(ax, ay); g.rotate(a);
    g.fillStyle = color; g.beginPath(); g.moveTo(24, 0); g.lineTo(-12, -16); g.lineTo(-6, 0); g.lineTo(-12, 16); g.closePath(); g.fill();
    g.restore();
    if (label) { g.font = '700 18px Fredoka, sans-serif'; g.textAlign = 'center'; g.fillStyle = color; g.fillText(label, ax, ay + 34); }
  };
  A.minimap = function (g, Wd, X, Y, R) {
    g.save();
    g.globalAlpha = 0.85;
    g.fillStyle = 'rgba(10,14,30,0.75)'; g.beginPath(); g.arc(X, Y, R, 0, TAU); g.fill();
    g.strokeStyle = '#ff6b8a'; g.lineWidth = 2; g.stroke();
    var k = R / Wd.R;
    for (var i = 0; i < Wd.snakes.length; i++) {
      var s = Wd.snakes[i];
      if (!s.alive || s === Wd.player) continue;
      var rr = max(1.5, min(5, Math.sqrt(s.mass) * 0.18));
      g.fillStyle = A.skin(s.skin).colors[0]; g.beginPath(); g.arc(X + s.x * k, Y + s.y * k, rr, 0, TAU); g.fill();
    }
    if (Wd.rush) { g.fillStyle = '#ffd700'; g.beginPath(); g.arc(X + Wd.rush.x * k, Y + Wd.rush.y * k, 5, 0, TAU); g.fill(); }
    var p = Wd.player;
    if (p && p.alive) { g.fillStyle = '#ffffff'; g.beginPath(); g.arc(X + p.x * k, Y + p.y * k, 5, 0, TAU); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); }
    g.restore();
  };
  // a snake for the skins screen
  A.preview = function (g, skin, eyes, w, h, t) {
    var fake = { alive: true, mass: 160, r: 15, skin: skin, eyes: eyes, ang: 0, want: 0.3 * sin(t * 2), xs: [], ys: [], protect: 0, pw: {}, boosting: false };
    var keep = { x: cam.x, y: cam.y, zoom: cam.zoom };
    cam.x = 0; cam.y = 0; cam.zoom = 1;
    var n = SA.points(160);
    for (var i = n; i >= 0; i--) { fake.xs.push(-i * 4.2 + w * 0.18 - W / 2 + w / 2); fake.ys.push(sin(i * 0.18 + t * 3) * 18 - H / 2 + h / 2); }
    fake.x = fake.xs[fake.xs.length - 1] + 4; fake.y = fake.ys[fake.ys.length - 1];
    A.snake(g, fake, t, null);
    cam.x = keep.x; cam.y = keep.y; cam.zoom = keep.zoom;
  };
})();

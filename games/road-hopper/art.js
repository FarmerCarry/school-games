/* عبور الطريق — drawing: a tilted diorama of rows (grass, roads, rivers, rails) in five
 * themes, cars, logs, lily pads, turtles and trains as blocks with tops and fronts, the 16
 * characters, coins, power-ups and the hawk, all in code on a 1280×720 canvas. */
(function () {
  'use strict';
  var RH = window.RH, A = RH.art = {}, M = Math, TAU = M.PI * 2;
  var W = A.W = 1280, H = A.H = 720, CW = A.CW = 96, CH = A.CH = 72;
  var INK = '#2a2140';
  A.cam = { row: 0, x: 0 };
  A.HERO_Y = 500;
  // world (column, row) to the screen
  A.sx = function (x) { return W / 2 + (x - A.cam.x) * CW; };
  A.sy = function (row) { return A.HERO_Y - (row - A.cam.row) * CH; };

  var THEMES = [
    { sky: '#9fe3ff', g1: '#9ae65f', g2: '#8ad652', side: '#5fb341', leaf: ['#3fbf4f', '#57d65e'], trunk: '#8b5a2b', rock: '#a4adb8', road: '#5a5e70', water: '#44c6ff', log: '#a0612f', logEnd: '#e0aa6e', gravel: '#a8998a' },
    { sky: '#ffd9a3', g1: '#e6c85c', g2: '#dcbd52', side: '#b8963a', leaf: ['#ff8c2e', '#e84a3c'], trunk: '#7a4a22', rock: '#ff8f1f', road: '#5c5566', water: '#3aa6e0', log: '#8c5226', logEnd: '#d99a5c', gravel: '#a08a78' },
    { sky: '#cfe8ff', g1: '#f4f8ff', g2: '#e6eefb', side: '#c9d6ea', leaf: ['#2f8f5a', '#3aa36a'], trunk: '#6d4a2c', rock: '#dff4ff', road: '#60667c', water: '#6fcfff', log: '#b9784a', logEnd: '#e9c79a', gravel: '#a7a9b6' },
    { sky: '#ffe7a8', g1: '#f5d57f', g2: '#ecca70', side: '#d3ad55', leaf: ['#3fae55', '#46c25e'], trunk: '#9c6a3a', rock: '#d9894a', road: '#6b5f58', water: '#2fd3c7', log: '#9c6a3a', logEnd: '#e8b77a', gravel: '#c2a57e' },
    { sky: '#ffd6f0', g1: '#ffc4e1', g2: '#ffb6d9', side: '#f394c4', leaf: ['#ff5fa8', '#9b6bff'], trunk: '#ffffff', rock: '#5fd3ff', road: '#6e4a3a', water: '#7ee8fa', log: '#6b3a1f', logEnd: '#8a5230', gravel: '#c99bb5' }
  ];
  A.THEMES = THEMES;
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    var f = function (c) { return M.max(0, M.min(255, M.round(k < 0 ? c * (1 + k) : c + (255 - c) * k))); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  A.shade = shade;
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function circle(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }
  // a box standing on the ground at (x, y) (bottom-centre of its front face): w wide, d deep, h tall
  function box(g, x, y, w, d, h, top, front, round) {
    g.fillStyle = front; rr(g, x - w / 2, y - h, w, h, round || 4); g.fill();
    g.fillStyle = top; rr(g, x - w / 2, y - h - d, w, d + 2, round || 4); g.fill();
  }
  A.box = box;
  function themeOf(row) { return THEMES[RH.theme(M.max(0, row))]; }

  /* ------------------------------------------------------------ the ground of a row */
  A.ground = function (g, row, t) {
    var y = A.sy(row.n), th = themeOf(row.n), top = y - CH / 2, x0 = A.sx(-RH.HALF - 0.5), x1 = A.sx(RH.HALF + 0.5);
    if (row.type === 'grass') {
      g.fillStyle = row.n < 0 ? th.side : row.n % 2 ? th.g1 : th.g2; g.fillRect(0, top, W, CH + 1);
    } else if (row.type === 'road') {
      g.fillStyle = th.road; g.fillRect(0, top, W, CH + 1);
      // the kerb or dashed line toward the next row
      g.fillStyle = 'rgba(255,255,255,.55)';
      for (var i = -8; i <= 8; i++) g.fillRect(A.sx(i) - 18, top - 2, 36, 4);
    } else if (row.type === 'river') {
      g.fillStyle = th.water; g.fillRect(0, top, W, CH + 1);
      g.strokeStyle = 'rgba(255,255,255,.35)'; g.lineWidth = 3;
      var drift = (row.dir || 0) * row.speed * t * CW * 0.3;
      for (var k = -1; k < 9; k++) {
        var wx = ((k * 170 + drift + row.n * 57) % 1360 + 1360) % 1360 - 40;
        g.beginPath(); g.moveTo(wx, y + 8); g.quadraticCurveTo(wx + 18, y + 2, wx + 36, y + 8); g.stroke();
      }
    } else {
      g.fillStyle = th.gravel; g.fillRect(0, top, W, CH + 1);
      g.fillStyle = '#6b4a2c';
      for (var s = -10; s <= 10; s++) g.fillRect(A.sx(s * 0.5) - 5, top + 10, 10, CH - 20);
      g.fillStyle = '#c9ced8'; g.fillRect(0, y - 14, W, 5); g.fillRect(0, y + 10, W, 5);
    }
    // outside the playfield
    g.fillStyle = 'rgba(20,10,40,.22)'; g.fillRect(0, top, x0, CH + 1); g.fillRect(x1, top, W - x1, CH + 1);
  };

  /* ------------------------------------------------------------ things on a row */
  var CAR_COLORS = ['#ff4d6d', '#3ec1ff', '#ffd23f', '#8b5cf6', '#ff8c2e', '#2ed573'];
  A.things = function (g, w, row, t) {
    var y = A.sy(row.n), th = themeOf(row.n);
    if (row.type === 'grass') {
      for (var x = -6; x <= 6; x++) {
        var b = row.block[x] || (M.abs(x) > RH.HALF && (x * 7 + row.n * 3) % 4 === 0 ? 'tree' : null);
        if (b === 'tree') tree(g, A.sx(x), y + 18, th, ((x + row.n) % 3 + 3) % 3, t);
        else if (b === 'rock') box(g, A.sx(x), y + 16, 70, 22, 30, shade(th.rock, 0.25), shade(th.rock, -0.15), 10);
      }
    } else if (row.type === 'rail') {
      var tr = RH.train(row, t);
      signal(g, A.sx(row.dir > 0 ? -RH.HALF - 0.9 : RH.HALF + 0.9), y + 4, tr.warn && M.floor(t * 6) % 2 === 0);
    }
    var items = RH.items(row, t);
    for (var i = 0; i < items.length; i++) {
      var it = items[i], cx = A.sx(it.x), len = it.len * CW;
      if (cx + len * 0.5 < -64 || cx - len * 0.5 > W + 64) continue;
      if (it.kind === 'log') log(g, cx, y, len, th);
      else if (it.kind === 'pad') pad(g, cx, y, t + row.n);
      else if (it.kind === 'turtle') turtles(g, cx, y, len, it.under, t);
      else if (it.kind === 'train') train(g, cx, y, len, row.dir);
      else vehicle(g, cx, y, len, it.kind, CAR_COLORS[it.color || 0], row.dir, t);
    }
    for (var c = 0; c < row.coins.length; c++) pickup(g, A.sx(row.coins[c].x), y, row.coins[c].kind, t);
  };
  function tree(g, x, y, th, v, t) {
    g.fillStyle = 'rgba(0,0,0,.15)'; g.beginPath(); g.ellipse(x, y - 4, 34, 10, 0, 0, TAU); g.fill();
    box(g, x, y - 2, 20, 8, 26, shade(th.trunk, 0.2), th.trunk, 4);
    var sway = M.sin(t * 1.5 + x * 0.02) * 2, hgt = 52 + v * 14;
    box(g, x + sway, y - 22, 64, 18, hgt, shade(th.leaf[v % 2], 0.25), th.leaf[v % 2], 12);
    box(g, x + sway * 1.4, y - 22 - hgt + 6, 40, 12, 24, shade(th.leaf[(v + 1) % 2], 0.3), th.leaf[(v + 1) % 2], 10);
  }
  function signal(g, x, y, on) {
    g.fillStyle = '#3d3d4d'; g.fillRect(x - 3, y - 62, 6, 60);
    rr(g, x - 13, y - 80, 26, 24, 6); g.fillStyle = INK; g.fill();
    circle(g, x, y - 68, 7, on ? '#ff3b3b' : '#5a2a2a');
    if (on) { g.globalAlpha = 0.35; circle(g, x, y - 68, 18, '#ff3b3b'); g.globalAlpha = 1; }
  }
  function vehicle(g, x, y, len, kind, color, dir, t) {
    var w = len - 10, h = kind === 'car' ? 30 : kind === 'van' ? 40 : 46, d = 26;
    g.fillStyle = 'rgba(0,0,0,.2)'; rr(g, x - w / 2 + 4, y + 6, w, 12, 6); g.fill();
    // wheels
    for (var k = -1; k <= 1; k += 2) { var wx = x + k * (w / 2 - 16); circle(g, wx, y + 12, 10, INK); circle(g, wx, y + 12, 4, '#9aa3b5'); }
    if (kind === 'truck') {
      var cab = 34, cx = x + dir * (w / 2 - cab / 2);
      box(g, x - dir * cab / 2, y + 6, w - cab - 4, d, h + 8, shade('#ffffff', 0), '#e5e9f2', 5);
      box(g, cx, y + 6, cab, d, h - 4, shade(color, 0.25), color, 6);
      g.fillStyle = '#bfe9ff'; rr(g, cx + dir * 4 - 9, y + 6 - h + 6, 18, 14, 3); g.fill();
      return;
    }
    box(g, x, y + 6, w, d, h, shade(color, 0.3), color, 8);
    // windows along the side, a lighter roof
    g.fillStyle = '#bfe9ff';
    var n = kind === 'bus' ? 5 : kind === 'van' ? 2 : 1, ww = kind === 'car' ? w * 0.45 : 18;
    for (var i = 0; i < n; i++) {
      var px = kind === 'car' ? x + dir * 6 - ww / 2 : x - w / 2 + 16 + i * ((w - 32) / M.max(1, n - 1)) - 9 + (n === 1 ? (w - 32) / 2 : 0);
      rr(g, px, y + 6 - h + 7, ww, 12, 3); g.fill();
    }
    if (kind === 'car') box(g, x - dir * 4, y + 6 - h + 2, w * 0.5, 14, 10, shade(color, 0.45), shade(color, 0.1), 6);
    // headlights
    circle(g, x + dir * (w / 2 - 3), y - 6, 4, '#fff7b0');
  }
  function log(g, x, y, len, th) {
    var w = len - 8;
    g.fillStyle = 'rgba(0,30,60,.25)'; rr(g, x - w / 2, y + 6, w, 12, 6); g.fill();
    box(g, x, y + 10, w, 20, 22, shade(th.log, 0.2), th.log, 11);
    g.strokeStyle = shade(th.log, -0.25); g.lineWidth = 2;
    for (var i = 1; i < 4; i++) { g.beginPath(); g.moveTo(x - w / 2 + i * w / 4, y - 10); g.lineTo(x - w / 2 + i * w / 4 + 8, y + 8); g.stroke(); }
    g.fillStyle = th.logEnd; g.beginPath(); g.ellipse(x + w / 2 - 6, y - 2, 7, 16, 0, 0, TAU); g.fill();
    g.strokeStyle = shade(th.log, -0.1); g.beginPath(); g.ellipse(x + w / 2 - 6, y - 2, 3, 8, 0, 0, TAU); g.stroke();
  }
  function pad(g, x, y, t) {
    var bob = M.sin(t * 2) * 1.5;
    g.fillStyle = '#2fa34a'; g.beginPath(); g.ellipse(x, y + 4 + bob, 38, 22, 0, 0.25, TAU - 0.25); g.lineTo(x, y + 4 + bob); g.fill();
    g.fillStyle = '#48c862'; g.beginPath(); g.ellipse(x, y + bob, 36, 20, 0, 0.25, TAU - 0.25); g.lineTo(x, y + bob); g.fill();
    circle(g, x - 14, y - 6 + bob, 6, '#ff8fc4');
  }
  function turtles(g, x, y, len, under, t) {
    var n = M.max(1, M.round(len / CW / 0.9)), step = len / n;
    g.globalAlpha = 1 - under * 0.75;
    for (var i = 0; i < n; i++) {
      var tx = x - len / 2 + step * (i + 0.5), dy = under * 10;
      circle(g, tx + 26, y + 2 + dy, 9, '#7bd389');
      g.fillStyle = '#2e8b57'; g.beginPath(); g.ellipse(tx, y + 4 + dy, 30, 20, 0, 0, TAU); g.fill();
      g.fillStyle = '#3fbf6f'; g.beginPath(); g.ellipse(tx, y - 2 + dy, 26, 16, 0, M.PI, TAU); g.fill();
      g.strokeStyle = '#1f6b42'; g.lineWidth = 2; g.beginPath(); g.moveTo(tx - 10, y - 12 + dy); g.lineTo(tx, y - 4 + dy); g.lineTo(tx + 10, y - 12 + dy); g.stroke();
    }
    g.globalAlpha = 1;
    if (under > 0.2) for (var b = 0; b < 4; b++) circle(g, x - len / 2 + (b + 0.5) * len / 4 + M.sin(t * 9 + b) * 4, y - 6 - ((t * 40 + b * 9) % 20), 3, 'rgba(255,255,255,.7)');
  }
  function train(g, x, y, len, dir) {
    var w = len - 6, car = 3 * CW;
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(x - w / 2, y + 8, w, 12);
    box(g, x, y + 10, w, 26, 58, '#d6dbe6', '#ff4d6d', 8);
    g.fillStyle = '#ffd23f'; g.fillRect(x - w / 2, y - 14, w, 7);
    g.fillStyle = '#bfe9ff';
    for (var wx = x - w / 2 + 26; wx < x + w / 2 - 30; wx += 46) { rr(g, wx, y - 40, 26, 18, 4); g.fill(); }
    // the front
    var fx = x + dir * w / 2;
    g.fillStyle = '#ffd23f'; rr(g, fx - (dir > 0 ? 26 : 0), y - 48, 26, 58, 10); g.fill();
    circle(g, fx - dir * 10, y - 4, 7, '#fff7b0');
    void car;
  }
  function pickup(g, x, y, kind, t) {
    var bob = M.sin(t * 4 + x) * 4, z = y - 24 + bob;
    g.fillStyle = 'rgba(0,0,0,.18)'; g.beginPath(); g.ellipse(x, y + 8, 16, 6, 0, 0, TAU); g.fill();
    if (kind === 'coin') {
      var s = M.abs(M.cos(t * 3 + x * 0.01));
      g.fillStyle = '#c98a00'; g.beginPath(); g.ellipse(x, z + 2, 16 * s + 2, 17, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(x, z, 16 * s + 1, 16, 0, 0, TAU); g.fill();
      if (s > 0.4) { g.fillStyle = '#fff1a1'; g.fillRect(x - 3 * s, z - 8, 6 * s, 16); }
      return;
    }
    g.globalAlpha = 0.35; circle(g, x, z, 26 + M.sin(t * 6) * 3, kind === 'magnet' ? '#ff4d6d' : kind === 'shield' ? '#3ec1ff' : '#ff8c2e'); g.globalAlpha = 1;
    A.powerIcon(g, x, z, 18, kind);
  }
  A.powerIcon = function (g, x, y, s, kind) {
    g.save(); g.translate(x, y);
    if (kind === 'magnet') {
      g.lineWidth = s * 0.5; g.lineCap = 'butt';
      g.strokeStyle = '#ff4d6d'; g.beginPath(); g.arc(0, -s * 0.1, s * 0.6, M.PI, 0, true); g.stroke();
      g.strokeStyle = '#e5e9f2'; g.beginPath(); g.moveTo(-s * 0.6, -s * 0.1); g.lineTo(-s * 0.6, s * 0.35); g.moveTo(s * 0.6, -s * 0.1); g.lineTo(s * 0.6, s * 0.35); g.stroke();
      g.rotate(M.PI); g.strokeStyle = '#ff4d6d'; g.beginPath(); g.arc(0, s * 0.1, s * 0.6, 0, M.PI); g.stroke();
    } else if (kind === 'shield') {
      g.fillStyle = '#3ec1ff'; g.beginPath(); g.moveTo(0, -s); g.lineTo(s * 0.85, -s * 0.6); g.lineTo(s * 0.7, s * 0.3); g.lineTo(0, s); g.lineTo(-s * 0.7, s * 0.3); g.lineTo(-s * 0.85, -s * 0.6); g.closePath(); g.fill();
      g.fillStyle = '#bfefff'; g.beginPath(); g.moveTo(0, -s * 0.6); g.lineTo(s * 0.45, -s * 0.35); g.lineTo(0, s * 0.55); g.closePath(); g.fill();
    } else {
      g.rotate(-0.6);
      g.fillStyle = '#ff8c2e'; g.beginPath(); g.moveTo(-s * 0.3, s * 0.5); g.lineTo(-s * 0.7, s * 0.9); g.lineTo(-s * 0.3, s * 0.1); g.fill();
      g.beginPath(); g.moveTo(s * 0.3, s * 0.5); g.lineTo(s * 0.7, s * 0.9); g.lineTo(s * 0.3, s * 0.1); g.fill();
      g.fillStyle = '#ffffff'; rr(g, -s * 0.35, -s * 0.7, s * 0.7, s * 1.3, s * 0.35); g.fill();
      circle(g, 0, -s * 0.15, s * 0.18, '#3ec1ff');
      g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(-s * 0.25, s * 0.6); g.lineTo(0, s * 1.1); g.lineTo(s * 0.25, s * 0.6); g.fill();
    }
    g.restore();
  };

  /* ------------------------------------------------------------ characters */
  // x, y = feet on the ground; s = size; look: 'up' | 'down' | 'left' | 'right'; squash 0..1
  A.hero = function (g, id, x, y, s, look, squash, t, mood) {
    var c = RH.CHARS.filter(function (k) { return k.id === id; })[0] || RH.CHARS[0];
    var sq = squash || 0, wv = s * (1 + sq * 0.25), hv = s * (1 - sq * 0.3);
    var face = look === 'left' ? -1 : look === 'right' ? 1 : 0, back = look === 'up';
    g.save(); g.translate(x, y);
    var col = c.color, dark = shade(col, -0.25), light = shade(col, 0.35);
    if (id === 'gold') { col = '#ffc928'; dark = '#d99a00'; light = '#fff1a1'; }
    // ears and horns behind the body
    if (id === 'bunny') { for (var e = -1; e <= 1; e += 2) { g.fillStyle = col; rr(g, e * wv * 0.22 - wv * 0.09, -hv * 1.35, wv * 0.18, hv * 0.55, wv * 0.09); g.fill(); g.fillStyle = '#ff8fc4'; rr(g, e * wv * 0.22 - wv * 0.05, -hv * 1.28, wv * 0.1, hv * 0.4, wv * 0.05); g.fill(); } }
    if (id === 'cat' || id === 'fox') for (var e2 = -1; e2 <= 1; e2 += 2) { g.fillStyle = id === 'fox' ? col : dark; g.beginPath(); g.moveTo(e2 * wv * 0.38, -hv * 0.78); g.lineTo(e2 * wv * 0.28, -hv * 1.12); g.lineTo(e2 * wv * 0.1, -hv * 0.86); g.fill(); }
    if (id === 'panda') for (var e3 = -1; e3 <= 1; e3 += 2) circle(g, e3 * wv * 0.33, -hv * 0.88, wv * 0.13, INK);
    if (id === 'alien') { g.strokeStyle = dark; g.lineWidth = 3; g.beginPath(); g.moveTo(-wv * 0.15, -hv * 0.85); g.lineTo(-wv * 0.25, -hv * 1.2); g.moveTo(wv * 0.15, -hv * 0.85); g.lineTo(wv * 0.25, -hv * 1.2); g.stroke(); circle(g, -wv * 0.25, -hv * 1.22, 5, '#ff5fa8'); circle(g, wv * 0.25, -hv * 1.22, 5, '#ff5fa8'); }
    if (id === 'robot') { g.strokeStyle = '#6b7a90'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -hv * 0.9); g.lineTo(0, -hv * 1.15); g.stroke(); circle(g, 0, -hv * 1.18, 5, M.sin(t * 6) > 0 ? '#ff3b3b' : '#ffd23f'); }
    if (id === 'camel') { g.fillStyle = dark; g.beginPath(); g.ellipse(-face * wv * 0.12, -hv * 0.86, wv * 0.24, hv * 0.16, 0, M.PI, TAU); g.fill(); }
    if (id === 'bee') { g.globalAlpha = 0.7; for (var e4 = -1; e4 <= 1; e4 += 2) { g.fillStyle = '#e8f7ff'; g.beginPath(); g.ellipse(e4 * wv * 0.42, -hv * 0.75 + M.sin(t * 40) * 2, wv * 0.2, hv * 0.12, e4 * 0.5, 0, TAU); g.fill(); } g.globalAlpha = 1; }
    // body
    var bodyW = wv * (id === 'robot' ? 0.86 : 0.8), bodyH = hv * 0.82;
    g.fillStyle = dark;
    if (id === 'robot') { rr(g, -bodyW / 2, -bodyH, bodyW, bodyH, 8); g.fill(); g.fillStyle = col; rr(g, -bodyW / 2, -bodyH, bodyW, bodyH - 6, 8); g.fill(); }
    else { g.beginPath(); g.ellipse(0, -bodyH / 2, bodyW / 2, bodyH / 2, 0, 0, TAU); g.fill(); g.fillStyle = col; g.beginPath(); g.ellipse(0, -bodyH / 2 - 3, bodyW / 2 - 1, bodyH / 2 - 3, 0, 0, TAU); g.fill(); }
    // markings
    if (id === 'bee') { g.fillStyle = INK; for (var st = 0; st < 2; st++) g.fillRect(-bodyW / 2 + 4, -bodyH * (0.35 + st * 0.3), bodyW - 8, 5); }
    if (id === 'sheep') { g.fillStyle = '#ffffff'; for (var f = 0; f < 6; f++) circle(g, M.cos(f) * bodyW * 0.38, -bodyH * 0.6 + M.sin(f * 2) * bodyH * 0.3, wv * 0.16, '#ffffff'); }
    if (id === 'penguin' || id === 'panda' || id === 'owl') { g.fillStyle = id === 'owl' ? '#f3d9b1' : '#ffffff'; g.beginPath(); g.ellipse(face * 3, -bodyH * 0.42, bodyW * 0.3, bodyH * 0.33, 0, 0, TAU); g.fill(); }
    if (id === 'dino') { g.fillStyle = '#2f9e4c'; for (var sp = 0; sp < 3; sp++) { g.beginPath(); var sx0 = -bodyW * 0.25 + sp * bodyW * 0.25; g.moveTo(sx0 - 6, -bodyH + 4); g.lineTo(sx0, -bodyH - 10); g.lineTo(sx0 + 6, -bodyH + 4); g.fill(); } }
    // face
    var fy = -bodyH * (back ? 0.7 : 0.62), fx = face * bodyW * 0.14, eye = wv * 0.075;
    if (id === 'robot') { g.fillStyle = INK; rr(g, -bodyW * 0.34 + fx, fy - eye * 1.6, bodyW * 0.68, eye * 3.2, 6); g.fill(); circle(g, -bodyW * 0.15 + fx, fy, eye, '#38f0ff'); circle(g, bodyW * 0.15 + fx, fy, eye, '#38f0ff'); }
    else if (id === 'alien') { circle(g, fx, fy, eye * 2.2, '#ffffff'); circle(g, fx + face * 2, fy, eye * 1.3, INK); }
    else {
      var ex = bodyW * 0.17;
      if (id === 'panda') { circle(g, -ex + fx, fy, eye * 1.8, INK); circle(g, ex + fx, fy, eye * 1.8, INK); }
      if (id === 'owl') { circle(g, -ex + fx, fy, eye * 2, '#ffffff'); circle(g, ex + fx, fy, eye * 2, '#ffffff'); }
      var closed = mood === 'hit';
      if (closed) { g.strokeStyle = INK; g.lineWidth = 3; for (var q = -1; q <= 1; q += 2) { g.beginPath(); g.moveTo(q * ex + fx - 5, fy - 4); g.lineTo(q * ex + fx + 5, fy + 4); g.moveTo(q * ex + fx + 5, fy - 4); g.lineTo(q * ex + fx - 5, fy + 4); g.stroke(); } }
      else { circle(g, -ex + fx, fy, eye, id === 'panda' ? '#ffffff' : INK); circle(g, ex + fx, fy, eye, id === 'panda' ? '#ffffff' : INK); circle(g, -ex + fx + 1.5, fy - 1.5, eye * 0.35, '#ffffff'); circle(g, ex + fx + 1.5, fy - 1.5, eye * 0.35, '#ffffff'); }
      circle(g, -ex * 1.6 + fx, fy + eye * 2.2, eye * 0.9, 'rgba(255,120,150,.45)'); circle(g, ex * 1.6 + fx, fy + eye * 2.2, eye * 0.9, 'rgba(255,120,150,.45)');
    }
    // beaks, snouts and mouths
    var my = fy + eye * 2.4;
    if (id === 'chick' || id === 'gold' || id === 'penguin' || id === 'owl' || id === 'duck') {
      g.fillStyle = '#ff9f1a'; g.beginPath(); g.moveTo(fx - 7, my - 3); g.lineTo(fx + 7 + face * 4, my - 3); g.lineTo(fx + face * 3, my + 7); g.closePath(); g.fill();
    } else if (id === 'fox' || id === 'dino' || id === 'camel') {
      g.fillStyle = id === 'fox' ? '#ffffff' : light; g.beginPath(); g.ellipse(fx + face * 5, my + 2, 11, 8, 0, 0, TAU); g.fill(); circle(g, fx + face * 9, my, 3, INK);
    } else if (id !== 'robot' && id !== 'alien') {
      g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.arc(fx, my - 2, 5, 0.2, M.PI - 0.2); g.stroke();
    }
    if (id === 'chick' || id === 'gold') { g.fillStyle = id === 'gold' ? '#ff9f1a' : '#ff6b6b'; g.beginPath(); g.arc(0, -bodyH - 2, 6, 0, TAU); g.arc(8, -bodyH + 1, 5, 0, TAU); g.fill(); }
    if (id === 'gold') { g.fillStyle = '#fff1a1'; g.beginPath(); g.moveTo(-10, -bodyH - 6); g.lineTo(-6, -bodyH - 18); g.lineTo(0, -bodyH - 8); g.lineTo(6, -bodyH - 18); g.lineTo(10, -bodyH - 6); g.fill(); }
    if (id === 'duck') { g.fillStyle = '#ff9f1a'; g.beginPath(); g.ellipse(fx + face * 6, my + 1, 12, 6, 0, 0, TAU); g.fill(); }
    if (id === 'frog') { for (var fe = -1; fe <= 1; fe += 2) { circle(g, fe * bodyW * 0.22 + fx, -bodyH * 0.92, wv * 0.13, col); circle(g, fe * bodyW * 0.22 + fx, -bodyH * 0.92, wv * 0.07, INK); } }
    g.restore();
  };
  A.shadow = function (g, x, y, r) { g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(x, y, r, r * 0.35, 0, 0, TAU); g.fill(); };

  /* ------------------------------------------------------------ the hawk */
  A.hawk = function (g, x, y, s, t, flap) {
    g.save(); g.translate(x, y);
    var f = M.sin(t * (flap || 10)) * 0.5;
    g.fillStyle = '#5b3a8c';
    for (var k = -1; k <= 1; k += 2) { g.save(); g.scale(k, 1); g.rotate(f * 0.6); g.beginPath(); g.moveTo(s * 0.1, 0); g.quadraticCurveTo(s * 0.8, -s * 0.5, s * 1.3, -s * 0.05); g.lineTo(s * 1.0, s * 0.12); g.lineTo(s * 0.8, s * 0.05); g.lineTo(s * 0.6, s * 0.2); g.closePath(); g.fill(); g.restore(); }
    g.fillStyle = '#7a52b3'; g.beginPath(); g.ellipse(0, 0, s * 0.28, s * 0.42, 0, 0, TAU); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.ellipse(0, s * 0.08, s * 0.15, s * 0.25, 0, 0, TAU); g.fill();
    circle(g, 0, -s * 0.4, s * 0.2, '#7a52b3');
    circle(g, -s * 0.07, -s * 0.43, s * 0.05, '#ffd23f'); circle(g, s * 0.07, -s * 0.43, s * 0.05, '#ffd23f');
    g.fillStyle = '#ffb000'; g.beginPath(); g.moveTo(-s * 0.05, -s * 0.33); g.lineTo(s * 0.05, -s * 0.33); g.lineTo(0, -s * 0.22); g.fill();
    g.restore();
  };
})();

/* عاصفة الكرات — drawing on the 1280 x 720 canvas: the three worlds' backdrops, jelly bricks with
 * faces, steel, TNT and gems, the paddle, balls, rings, capsules, the bubble floor and the top bar.
 * Everything that does not move is drawn once into small canvases and copied each frame. */
(function () {
  'use strict';
  var BS = window.BS, F = BS.F, M = Math, A = BS.art = {};
  var W = 1280, H = 720, CW = F.CW, CH = F.CH;
  function cv(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return M.round(k < 0 ? v * (1 + k) : v + (255 - v) * k); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  A.shade = shade;

  /* ------------------------------------------------------------ backdrops */
  var backs = {};
  A.back = function (world) {
    if (backs[world]) return backs[world];
    var c = cv(W, H), g = c.getContext('2d'), wd = BS.WORLDS[world], rnd = BS.rng(17 + world * 31);
    var grad = g.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, wd.sky[0]); grad.addColorStop(1, wd.sky[1]);
    g.fillStyle = grad; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.22;
    if (wd.deco === 'candy') {
      for (var i = 0; i < 7; i++) {
        var x = 110 + i * 180 + rnd() * 40, y = 200 + rnd() * 380, r = 40 + rnd() * 40;
        g.fillStyle = '#fff'; g.fillRect(x - 4, y, 8, H - y);
        for (var k = 6; k > 0; k--) { g.fillStyle = k % 2 ? '#ff8fd0' : '#ffe0f2'; g.beginPath(); g.arc(x, y, r * k / 6, 0, 7); g.fill(); }
      }
    } else if (wd.deco === 'space') {
      g.globalAlpha = 1;
      for (var s = 0; s < 140; s++) { g.fillStyle = 'rgba(255,255,255,' + (0.2 + rnd() * 0.7).toFixed(2) + ')'; var sz = rnd() < 0.1 ? 3 : 1.6; g.fillRect(rnd() * W, rnd() * H, sz, sz); }
      g.globalAlpha = 0.35;
      g.fillStyle = '#ff9a6b'; g.beginPath(); g.arc(1080, 560, 90, 0, 7); g.fill();
      g.strokeStyle = '#ffd0b0'; g.lineWidth = 10; g.beginPath(); g.ellipse(1080, 560, 150, 32, -0.3, 0, 7); g.stroke();
      g.fillStyle = '#8fb8ff'; g.beginPath(); g.arc(190, 420, 50, 0, 7); g.fill();
    } else {
      for (var b = 0; b < 40; b++) { g.strokeStyle = '#bff4ff'; g.lineWidth = 2; g.beginPath(); g.arc(rnd() * W, rnd() * H, 4 + rnd() * 16, 0, 7); g.stroke(); }
      g.fillStyle = '#2fd08a';
      for (var sw = 0; sw < 9; sw++) { var sx = 60 + sw * 150 + rnd() * 50, sh = 90 + rnd() * 140; g.beginPath(); g.moveTo(sx, H); g.quadraticCurveTo(sx + 40, H - sh / 2, sx, H - sh); g.quadraticCurveTo(sx + 20, H - sh / 2, sx + 14, H); g.fill(); }
      g.fillStyle = '#e8c98a'; g.fillRect(0, H - 22, W, 22);
    }
    g.globalAlpha = 1;
    // side walls and the top bar
    var stripe = world === 0 ? ['#ff7fc8', '#fff0fa'] : world === 1 ? ['#5c6bff', '#c9d0ff'] : ['#2fb8d0', '#d8fbff'];
    g.save(); g.beginPath(); g.rect(0, 0, F.L, H); g.rect(F.R, 0, W - F.R, H); g.clip();
    g.fillStyle = stripe[1]; g.fillRect(0, 0, W, H);
    g.strokeStyle = stripe[0]; g.lineWidth = 14;
    for (var d = -H; d < W + H; d += 34) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d + H, H); g.stroke(); }
    g.restore();
    g.fillStyle = '#1a0f33e6'; g.fillRect(0, 0, W, F.TOP - 6);
    g.fillStyle = stripe[0]; g.fillRect(0, F.TOP - 6, W, 6);
    backs[world] = c;
    return c;
  };

  /* ------------------------------------------------------------ bricks */
  var sprites = {};
  function face(g, x, y, sad) {
    g.fillStyle = '#2a1d4e';
    g.beginPath(); g.arc(x - 9, y - 3, 4.2, 0, 7); g.arc(x + 9, y - 3, 4.2, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(x - 8, y - 4.5, 1.6, 0, 7); g.arc(x + 10, y - 4.5, 1.6, 0, 7); g.fill();
    g.strokeStyle = '#2a1d4e'; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); if (sad) g.arc(x, y + 9, 5, 1.15 * M.PI, 1.85 * M.PI); else g.arc(x, y + 3, 5, 0.15 * M.PI, 0.85 * M.PI); g.stroke();
  }
  // key: kind | colour | hp | gem
  A.brick = function (kind, col, hp, gem) {
    var key = kind + '|' + col + '|' + hp + '|' + gem;
    if (sprites[key]) return sprites[key];
    var c = cv(CW, CH), g = c.getContext('2d'), base = BS.COLORS[col];
    var x = 2, y = 2, w = CW - 4, h = CH - 4;
    if (kind === BS.T.STEEL) {
      var sg = g.createLinearGradient(0, 0, 0, CH); sg.addColorStop(0, '#dfe4f0'); sg.addColorStop(1, '#8b93ab');
      rr(g, x, y, w, h, 6); g.fillStyle = sg; g.fill(); g.strokeStyle = '#4b5270'; g.lineWidth = 2.5; g.stroke();
      g.fillStyle = '#5d6585'; [[9, 9], [w - 5, 9], [9, h - 5], [w - 5, h - 5]].forEach(function (p) { g.beginPath(); g.arc(p[0], p[1], 2.6, 0, 7); g.fill(); });
    } else {
      var col1 = kind === BS.T.TNT ? '#ff4d4d' : kind === BS.T.GEM ? '#7ff0ff' : base;
      var jg = g.createLinearGradient(0, y, 0, y + h);
      jg.addColorStop(0, shade(col1, 0.35)); jg.addColorStop(0.55, col1); jg.addColorStop(1, shade(col1, -0.28));
      rr(g, x, y, w, h, 11); g.fillStyle = jg; g.fill();
      g.lineWidth = hp > 1 ? 4 : 2.5; g.strokeStyle = hp > 1 ? '#2a1d4e' : shade(col1, -0.45); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.45)'; rr(g, x + 7, y + 4, w - 22, 6, 3); g.fill();
      if (kind === BS.T.TNT) {
        g.fillStyle = '#fff'; g.font = '900 15px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('TNT', CW / 2, CH / 2 + 2);
      } else if (kind === BS.T.GEM) {
        g.fillStyle = '#ffffff'; g.beginPath(); g.moveTo(CW / 2, 8); g.lineTo(CW / 2 + 9, 16); g.lineTo(CW / 2, 30); g.lineTo(CW / 2 - 9, 16); g.closePath(); g.fill();
        g.strokeStyle = '#2a8fb0'; g.lineWidth = 1.5; g.stroke();
        var lbl = gem === 1 ? '×3' : gem === 2 ? '+8' : '?';
        g.fillStyle = '#ff3d8b'; rr(g, CW / 2 - 13, CH - 15, 26, 12, 6); g.fill();
        g.fillStyle = '#fff'; g.font = '900 10px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('\u2066' + lbl + '\u2069', CW / 2, CH - 9);
      } else face(g, CW / 2, CH / 2 + 2, col === 9);
      if (hp > 1) { g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 2; rr(g, x + 5, y + 5, w - 10, h - 10, 7); g.stroke(); }
    }
    sprites[key] = c;
    return c;
  };
  A.bricks = function (g, w) {
    var hpTough = function (i) { return w.hp[i]; };
    for (var i = 0; i < w.kind.length; i++) {
      var k = w.kind[i];
      if (!k) continue;
      var xy = BS.cellRect(i);
      g.drawImage(A.brick(k, w.col[i], k === BS.T.JELLY ? hpTough(i) : 1, w.gem[i]), xy[0], xy[1]);
    }
  };

  /* ------------------------------------------------------------ balls, paddle, rings, capsules */
  var ballSpr = {};
  function ballSprite(c) {
    if (ballSpr[c]) return ballSpr[c];
    var s = cv(24, 24), g = s.getContext('2d'), rg = g.createRadialGradient(9, 8, 1, 12, 12, 11);
    rg.addColorStop(0, '#fff'); rg.addColorStop(0.35, c); rg.addColorStop(1, shade(c, -0.35));
    g.fillStyle = rg; g.beginPath(); g.arc(12, 12, F.RAD + 1, 0, 7); g.fill();
    g.strokeStyle = 'rgba(42,29,78,0.6)'; g.lineWidth = 1.5; g.stroke();
    ballSpr[c] = s;
    return s;
  }
  var RAINBOW = ['#ff5a6e', '#ff9a2e', '#ffd84a', '#4fdc7a', '#4fd8ff', '#b36bff'];
  A.balls = function (g, w, color, fire, t) {
    for (var i = 0; i < w.n; i++) {
      var c = fire ? (i % 2 ? '#ff7a2e' : '#ffd84a') : color === 'rainbow' ? RAINBOW[i % 6] : color;
      // an endless-mode ball about to fade blinks
      var life = w.life[i], a = life > 0 && life < 1.5 ? 0.35 + 0.65 * (M.sin(t * 24) > 0 ? 1 : 0.4) * (life / 1.5) : 1;
      if (w.n < 24) { g.globalAlpha = 0.25 * a; g.drawImage(ballSprite(c), w.x[i] - w.dx[i] * 14 - 12, w.y[i] - w.dy[i] * 14 - 12); }
      g.globalAlpha = a;
      g.drawImage(ballSprite(c), w.x[i] - 12, w.y[i] - 12);
      g.globalAlpha = 1;
    }
  };
  A.paddle = function (g, x, pw, color, t, glow, squash) {
    var y = F.PY, h = F.PH, s = 1 + (squash || 0) * 0.12;
    g.save(); g.translate(x, y + h / 2); g.scale(1 + (s - 1) * 0.3, 1 / s);
    if (glow) { g.shadowColor = '#fff'; g.shadowBlur = 18; }
    var pg = g.createLinearGradient(0, -h / 2, 0, h / 2);
    pg.addColorStop(0, shade(color, 0.4)); pg.addColorStop(1, shade(color, -0.25));
    rr(g, -pw / 2, -h / 2, pw, h, h / 2); g.fillStyle = pg; g.fill();
    g.shadowBlur = 0;
    g.lineWidth = 3; g.strokeStyle = '#2a1d4e'; g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)'; rr(g, -pw / 2 + 12, -h / 2 + 4, pw - 40, 5, 2.5); g.fill();
    // eyes that follow the ball
    var look = M.sin(t * 2) * 2;
    g.fillStyle = '#fff'; g.beginPath(); g.arc(-12, -1, 6, 0, 7); g.arc(12, -1, 6, 0, 7); g.fill();
    g.fillStyle = '#2a1d4e'; g.beginPath(); g.arc(-12 + look, 0, 3, 0, 7); g.arc(12 + look, 0, 3, 0, 7); g.fill();
    g.restore();
  };
  A.gates = function (g, w, t) {
    for (var i = 0; i < w.gates.length; i++) {
      var G = w.gates[i], r = F.GATE_R, f = G.flash > 0 ? G.flash / 0.25 : 0;
      g.save();
      g.globalAlpha = 0.9;
      g.lineWidth = 7 + f * 5;
      g.strokeStyle = G.k === 3 ? '#ffd84a' : '#4fd8ff';
      g.shadowColor = g.strokeStyle; g.shadowBlur = 14 + f * 18;
      g.setLineDash([12, 8]); g.lineDashOffset = -t * 40;
      g.beginPath(); g.arc(G.x, G.y, r, 0, 7); g.stroke();
      g.setLineDash([]); g.shadowBlur = 0;
      g.fillStyle = 'rgba(255,255,255,' + (0.12 + f * 0.3).toFixed(2) + ')'; g.beginPath(); g.arc(G.x, G.y, r - 4, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.font = '900 24px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('\u2066×' + G.k + '\u2069', G.x, G.y + 1);
      g.restore();
    }
  };
  var CAP_LOOK = { x3: ['#ff3d8b', '×3'], plus: ['#ffb020', '+8'], wide: ['#3ddc84', '↔'], fire: ['#ff6a2e', '🔥'], slow: ['#4f8bff', '⏳'], bubble: ['#7fe3ff', '○'] };
  A.capsules = function (g, w, t) {
    for (var i = 0; i < w.caps.length; i++) {
      var cp = w.caps[i], lk = CAP_LOOK[cp.kind], wob = M.sin(t * 8 + i) * 0.12;
      g.save(); g.translate(cp.x, cp.y); g.rotate(wob);
      rr(g, -26, -14, 52, 28, 14); g.fillStyle = lk[0]; g.fill(); g.lineWidth = 3; g.strokeStyle = '#2a1d4e'; g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.5)'; rr(g, -18, -10, 30, 5, 2.5); g.fill();
      g.fillStyle = '#fff'; g.font = '900 17px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('\u2066' + lk[1] + '\u2069', 0, 2);
      g.restore();
    }
  };
  A.capLook = CAP_LOOK;
  A.floor = function (g, n, t, pop) {
    if (n <= 0 && !(pop > 0)) return;
    g.save();
    g.globalAlpha = n > 0 ? 0.55 : pop / 0.4 * 0.55;
    var y = F.FLOOR + 8;
    g.strokeStyle = '#bff4ff'; g.lineWidth = 3;
    g.beginPath();
    for (var x = F.L; x <= F.R; x += 16) g.lineTo(x, y + M.sin(x * 0.05 + t * 3) * 3);
    g.stroke();
    g.globalAlpha = 0.35;
    for (var b = 0; b < 26; b++) { var bx = F.L + 20 + b * 46, by = y + 4 + M.sin(b + t * 2) * 3; g.beginPath(); g.arc(bx, by, 6 + (b % 3) * 2, 0, 7); g.stroke(); }
    g.restore();
  };

  /* ------------------------------------------------------------ the top bar */
  A.bar = function (g, o) {
    g.save();
    g.textBaseline = 'middle'; g.fillStyle = '#fff';
    // right: the level (RTL)
    g.textAlign = 'right'; g.font = '800 26px system-ui, sans-serif';
    g.fillText(o.title, 1150, 32);
    g.font = '700 18px system-ui, sans-serif'; g.fillStyle = '#ffd84a';
    g.fillText(o.sub, 1150, 64);
    // middle: the storm meter
    var mx = 440, mw = 400, my = 22, mh = 26, k = M.min(1, o.storm / o.need);
    rr(g, mx, my, mw, mh, 13); g.fillStyle = '#0008'; g.fill();
    if (k > 0) { rr(g, mx + 3, my + 3, (mw - 6) * k, mh - 6, 10); var sg = g.createLinearGradient(mx, 0, mx + mw, 0); sg.addColorStop(0, '#4fd8ff'); sg.addColorStop(1, '#ff3d8b'); g.fillStyle = sg; g.fill(); }
    if (k >= 1) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.globalAlpha = 0.6 + 0.4 * M.sin(o.t * 10); rr(g, mx, my, mw, mh, 13); g.stroke(); g.globalAlpha = 1; }
    g.textAlign = 'center'; g.font = '800 17px system-ui, sans-serif'; g.fillStyle = '#fff';
    g.fillText(k >= 1 ? o.ready : o.meter, mx + mw / 2, my + mh / 2 + 1);
    g.font = '700 17px system-ui, sans-serif'; g.fillStyle = '#d8ccff';
    g.fillText(o.mid, mx + mw / 2, 68);
    // left: balls and bubbles
    g.textAlign = 'left'; g.font = '800 24px system-ui, sans-serif'; g.fillStyle = '#fff';
    g.drawImage(ballSprite(o.ballColor === 'rainbow' ? '#ff7fc8' : o.ballColor), 96, 20);
    g.fillText('\u2066' + o.balls + '\u2069', 126, 33);
    g.strokeStyle = '#bff4ff'; g.lineWidth = 2.5;
    for (var b = 0; b < o.bubbles; b++) { g.beginPath(); g.arc(106 + b * 26, 67, 9, 0, 7); g.stroke(); }
    g.font = '700 18px system-ui, sans-serif'; g.fillStyle = '#ffd84a';
    g.fillText(o.score, 230, 33);
    g.restore();
  };
  A.text = function (g, s, x, y, size, color, alpha) {
    g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
    g.font = '900 ' + size + 'px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = size / 6; g.strokeStyle = '#2a1d4e'; g.strokeText(s, x, y);
    g.fillStyle = color || '#fff'; g.fillText(s, x, y);
    g.restore();
  };
})();

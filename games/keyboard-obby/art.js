/* مغامرة الكيبورد — the drawing: five obby worlds over lava (and Lava Rush), the blocks and the
 * obstacles (gaps, bounce pads, walls, spinning bars, ziplines, the finish gate), the key caps
 * that float over them, زرّور the jelly cube, the lava wave of the races, and the small keyboard
 * that shows where the wanted key is and which finger presses it. Extends KO with KO.art. */
(function () {
  'use strict';
  var KO = window.KO, W = KO.W, H = KO.H, M = Math, TAU = M.PI * 2, INK = '#1c1a3a', FONT = 'Fredoka, sans-serif';
  var A = KO.art = {};
  A.GY = 500; A.HX = 380;   // the ground of height 0, and where the hero stands on screen
  A.gy = function (h) { return A.GY - h * KO.STEP; };
  A.THEMES = [
    { sky: ['#ff9a62', '#ffd6a0'], far: '#f08a5d', block: '#ffd23f', side: '#e09a1e', lava: '#ff4d2e' },
    { sky: ['#3aa0ff', '#bfe6ff'], far: '#7fc1f5', block: '#74c0fc', side: '#3f8fd0', lava: '#ff5a36' },
    { sky: ['#2f9e6e', '#c6f5c8'], far: '#5fbf7f', block: '#8ce99a', side: '#45a85a', lava: '#ff6a2a' },
    { sky: ['#ff8a3d', '#ffe0b0'], far: '#e49b5a', block: '#ffa94d', side: '#d0702a', lava: '#ff3d2e' },
    { sky: ['#1d1450', '#6a3fb5'], far: '#3a2a7a', block: '#d0bfff', side: '#8f74d9', lava: '#ff4d6d' },
    { sky: ['#3a0d0d', '#9c2a12'], far: '#5a1a12', block: '#ffb35c', side: '#c46a24', lava: '#ff7a1a' }   // Lava Rush
  ];
  A.FINGER_COLORS = ['#ff6b6b', '#ffa94d', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa', '#f783ac', '#20c997', '#adb5bd'];

  function rr(c, x, y, w, h, r) {
    r = M.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  A.rr = rr;

  /* ------------------------------------------------------------ the world */
  A.background = function (c, th, camX, t) {
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // far floating islands (slow parallax)
    var off = -(camX * 0.25) % 640;
    c.fillStyle = th.far;
    for (var x = off - 640; x < W + 640; x += 640) {
      c.globalAlpha = 0.55;
      rr(c, x + 60, 200, 170, 34, 10); c.fill();
      rr(c, x + 330, 290, 120, 26, 8); c.fill();
      c.globalAlpha = 0.3;
      rr(c, x + 470, 150, 90, 20, 6); c.fill();
    }
    c.globalAlpha = 1;
    // nearer clouds
    off = -(camX * 0.5) % 900;
    c.fillStyle = '#ffffff55';
    for (x = off - 900; x < W + 900; x += 900) { cloud(c, x + 120, 110, 1); cloud(c, x + 620, 70, 0.7); }
    A.lavaSea(c, th, camX, t);
  };
  function cloud(c, x, y, s) {
    c.beginPath(); c.arc(x, y, 30 * s, 0, TAU); c.arc(x + 36 * s, y - 12 * s, 38 * s, 0, TAU); c.arc(x + 76 * s, y, 28 * s, 0, TAU); c.fill();
  }
  A.lavaSea = function (c, th, camX, t) {
    var y0 = 640;
    var g = c.createLinearGradient(0, y0 - 20, 0, H);
    g.addColorStop(0, th.lava); g.addColorStop(1, '#8a1a0a');
    c.fillStyle = g;
    c.beginPath(); c.moveTo(0, H);
    for (var x = 0; x <= W; x += 20) c.lineTo(x, y0 + 7 * M.sin((x + camX) / 60 + t * 2.4));
    c.lineTo(W, H); c.closePath(); c.fill();
    c.fillStyle = '#ffd04a99';
    for (var i = 0; i < 9; i++) {
      var bx = ((i * 173 - camX * 1) % (W + 80) + W + 80) % (W + 80) - 40, ph = (t * 0.8 + i * 0.37) % 1;
      c.globalAlpha = 1 - ph; c.beginPath(); c.arc(bx, y0 + 18 - ph * 22, 4 + 5 * ph, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
  };
  // a floating obby block from x0 to x1 with its top at y
  function block(c, th, x0, x1, y) {
    var w = x1 - x0;
    if (w <= 0) return;
    c.fillStyle = th.side; rr(c, x0, y + 14, w, 66, 10); c.fill();
    c.fillStyle = th.block; rr(c, x0, y, w, 26, 8); c.fill();
    // a checker stripe on the top
    c.save(); rr(c, x0, y, w, 26, 8); c.clip();
    c.fillStyle = '#ffffff55';
    for (var x = x0 - (x0 % 40 + 40) % 40; x < x1; x += 40) c.fillRect(x, y, 20, 8);
    c.restore();
    c.strokeStyle = INK; c.lineWidth = 4; rr(c, x0, y, w, 80, 10); c.stroke();
    // drips under the block
    c.fillStyle = th.side;
    for (x = x0 + 18; x < x1 - 10; x += 46) { c.beginPath(); c.moveTo(x, y + 78); c.lineTo(x + 10, y + 96 + (x % 3) * 6); c.lineTo(x + 20, y + 78); c.fill(); }
  }
  function spikes(c, x0, x1, y) {
    c.fillStyle = '#e8ecf5'; c.strokeStyle = INK; c.lineWidth = 2.5;
    for (var x = x0; x + 24 <= x1; x += 26) { c.beginPath(); c.moveTo(x, y); c.lineTo(x + 12, y - 26); c.lineTo(x + 24, y); c.closePath(); c.fill(); c.stroke(); }
  }
  // The course in view: runways, obstacles and their key caps. o: { t, legend, target }
  A.course = function (c, r, th, camX, o) {
    var prev = r.x0 - 400, h = 0, i, ob;
    for (i = 0; i < r.obs.length; i++) {
      ob = r.obs[i];
      var y0 = A.gy(ob.h0), y1 = A.gy(ob.h1);
      if (ob.edge - camX > -200 && prev - camX < W + 200) block(c, th, prev - camX, ob.edge - camX, y0);
      if (ob.edge - camX > W + 400) { prev = ob.land; h = ob.h1; break; }
      if (ob.land - camX > -300) drawObstacle(c, r, ob, th, camX, o.t);
      prev = ob.land; h = ob.h1;
    }
    if (i >= r.obs.length && !r.S.endless) {
      // the finish island
      block(c, th, prev - camX, prev - camX + 900, A.gy(h));
    }
    // key caps last (over everything)
    for (i = M.max(0, r.next - 2); i < r.obs.length; i++) {
      ob = r.obs[i];
      var kx = (ob.edge + ob.land) / 2 - camX;
      if (kx < -80) continue;
      if (kx > W + 80) break;
      var st = ob.done ? 'done' : ob.q ? 'ok' : o.target === ob ? 'want' : ob.armed ? 'next' : 'far';
      A.keycap(c, kx, A.gy(ob.h0) - 196 + (st === 'want' ? M.sin(o.t * 6) * 5 : 0), ob.key, st, o.legend, o.t);
    }
  };
  function drawObstacle(c, r, ob, th, camX, t) {
    var x0 = ob.edge - camX, x1 = ob.land - camX, y0 = A.gy(ob.h0), y1 = A.gy(ob.h1);
    if (ob.kind === 'pad') {
      // a bounce pad at the edge, spikes over the lava below
      c.fillStyle = '#5a6078'; c.fillRect(x0 - 44, y0 - 6, 40, 8);
      c.fillStyle = '#ff5d73'; rr(c, x0 - 48, y0 - 16, 48, 12, 6); c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
      spikes(c, x0 + 20, x1 - 20, A.GY + 120);
    } else if (ob.kind === 'wall') {
      // climbing holds on the face of the higher block
      c.fillStyle = '#ffffffaa';
      for (var k = 0; k < 3; k++) { c.beginPath(); c.arc(x1 + 14, y1 + 14 + k * 22, 5, 0, TAU); c.fill(); }
    } else if (ob.kind === 'bar') {
      block(c, th, x0, x1, y0);
      var cx = (x0 + x1) / 2, cy = y0 - 64, a = t * 3.2;
      c.fillStyle = '#5a6078'; c.fillRect(cx - 5, cy, 10, 64);
      c.save(); c.translate(cx, cy); c.rotate(a);
      c.fillStyle = '#ff4d6d'; rr(c, -95, -9, 190, 18, 9); c.fill(); c.strokeStyle = INK; c.lineWidth = 3; c.stroke();
      c.fillStyle = '#ffffff88'; for (var s = -80; s < 80; s += 32) c.fillRect(s, -9, 12, 18);
      c.restore();
      c.fillStyle = INK; c.beginPath(); c.arc(cx, cy, 8, 0, TAU); c.fill();
    } else if (ob.kind === 'zip') {
      var py0 = y0 - 150, py1 = y1 - 120;
      c.fillStyle = '#8a5a3a'; c.fillRect(x0 - 16, py0, 10, y0 - py0); c.fillRect(x1 + 6, py1, 10, y1 - py1);
      c.strokeStyle = '#3a2a20'; c.lineWidth = 4; c.beginPath(); c.moveTo(x0 - 11, py0 + 4); c.lineTo(x1 + 11, py1 + 4); c.stroke();
    } else if (ob.kind === 'gate') {
      block(c, th, x0, x1 + 400, y0);
      c.fillStyle = '#ffffff'; c.fillRect(x0 + 30, y0 - 220, 12, 220); c.fillRect(x1 - 42, y0 - 220, 12, 220);
      var bw = x1 - x0 - 60;
      for (var gx = 0; gx < bw; gx += 18) for (var gy = 0; gy < 36; gy += 18) {
        c.fillStyle = ((gx + gy) / 18) % 2 ? '#1c1a3a' : '#ffffff'; c.fillRect(x0 + 30 + gx, y0 - 236 + gy, M.min(18, bw - gx), 18);
      }
    }
  }
  // Cache the two soft halos at display resolution. Only their intensity
  // changes as the key pulses. Rebuild on resize and for wider keys.
  var halos = [];
  function keyGlow(c, x, y, w, h, r, border, t) {
    var scale = c.getTransform().a, slot = border ? 1 : 0, halo = halos[slot];
    var blur = border ? 15 : 28, pad = blur * 2;
    if (!halo || halo.w !== w || halo.h !== h || halo.scale !== scale) {
      var image = document.createElement('canvas');
      image.width = M.ceil(w * scale) + pad * 2;
      image.height = M.ceil(h * scale) + pad * 2;
      var layer = Kit.canvas2D(image);
      layer.translate(pad, pad);
      layer.scale(scale, scale);
      layer.shadowColor = layer.strokeStyle = layer.fillStyle = '#fff36b';
      layer.shadowBlur = blur;
      layer.lineWidth = 4;
      rr(layer, 0, 0, w, h, r);
      if (border) layer.stroke(); else layer.fill();
      halo = halos[slot] = { w: w, h: h, scale: scale, image: image };
    }
    c.save();
    c.globalAlpha *= 0.8 + 0.2 * M.sin(t * 6);
    c.drawImage(halo.image, x - pad / scale, y - pad / scale, halo.image.width / scale, halo.image.height / scale);
    c.restore();
  }
  // a key cap; st: want | next | ok | done | far
  A.keycap = function (c, x, y, code, st, legend, t, s) {
    var k = KO.KEY[code];
    s = s || 1;
    var wide = code === 'Space' || code === 'Enter', w = (wide ? 150 : 74) * s, h = 66 * s, d = 10 * s;
    c.save();
    if (st === 'done') c.globalAlpha = 0.35;
    if (st === 'far') c.globalAlpha = 0.6;
    if (st === 'want') keyGlow(c, x - w / 2, y - h / 2 + d, w, h, 12 * s, false, t);
    var face = st === 'want' ? '#fff36b' : st === 'ok' ? '#7ee05a' : '#ffffff';
    c.fillStyle = '#8f87c9'; rr(c, x - w / 2, y - h / 2 + d, w, h, 12 * s); c.fill();
    c.fillStyle = face; rr(c, x - w / 2, y - h / 2, w, h, 12 * s); c.fill();
    c.strokeStyle = INK; c.lineWidth = 4 * s; rr(c, x - w / 2, y - h / 2, w, h + d, 12 * s); c.stroke();
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    var L = A.labels(k, legend);
    if (wide) { c.font = '700 ' + M.round(24 * s) + 'px ' + FONT; c.fillText(L.big, x, y + 2 * s); }
    else {
      c.font = '700 ' + M.round(36 * s) + 'px ' + FONT; c.fillText(L.big, x, y + 4 * s);
      if (L.small) { c.font = '700 ' + M.round(15 * s) + 'px ' + FONT; c.textAlign = 'left'; c.fillText(L.small, x - w / 2 + 7 * s, y - h / 2 + 13 * s); }
    }
    if (k && k.bump) { c.fillStyle = '#1c1a3a88'; rr(c, x - 9 * s, y + h / 2 - 12 * s, 18 * s, 4 * s, 2); c.fill(); }
    if (st === 'ok') { c.fillStyle = '#1c7a2a'; c.font = '700 ' + M.round(22 * s) + 'px ' + FONT; c.textAlign = 'center'; c.fillText('✓', x + w / 2 - 12 * s, y - h / 2 + 14 * s); }
    c.restore();
    // a string down to the obstacle
    if (st === 'want' || st === 'next') { c.strokeStyle = '#ffffff99'; c.lineWidth = 2; c.setLineDash([5, 6]); c.beginPath(); c.moveTo(x, y + h / 2 + d); c.lineTo(x, y + h / 2 + d + 70); c.stroke(); c.setLineDash([]); }
  };
  A.labels = function (k, legend) {
    if (!k) return { big: '?', small: '' };
    if (k.code === 'Space') return { big: legend === 'en' ? 'Space' : 'مسافة', small: '' };
    if (k.code === 'Enter') return { big: 'Enter ⏎', small: '' };
    var ar = k.ar, lat = k.lat;
    if (legend === 'en' || !ar) return { big: lat, small: ar && ar !== lat ? ar : '' };
    return { big: ar, small: lat !== ar ? lat : '' };
  };

  /* ------------------------------------------------------------ زرّور */
  // h: { x, y (feet), skin, mode, t, kind (during a move), p (move progress), face }
  A.hero = function (c, h) {
    var sk = KO.SKINS.filter(function (k) { return k.id === h.skin; })[0] || KO.SKINS[0];
    var s = 46, sx = 1, sy = 1, rot = 0, t = h.t;
    if (h.mode === 'run') { sy = 1 + 0.06 * M.sin(t * 22); sx = 2 - sy; }
    if (h.mode === 'move') {
      if (h.kind === 'bar') { sy = 0.55; sx = 1.35; }
      else if (h.kind === 'zip') { sy = 1.1; sx = 0.92; }
      else rot = h.kind === 'pad' ? h.p * TAU : M.sin(h.p * M.PI) * 0.35;
    }
    if (h.mode === 'stun') rot = M.sin(t * 40) * 0.25;
    if (h.mode === 'done') { sy = 1 + 0.12 * M.abs(M.sin(t * 8)); }
    c.save();
    c.translate(h.x, h.y);
    // shadow
    if (h.mode !== 'move' || h.kind === 'bar') { c.fillStyle = '#00000033'; c.beginPath(); c.ellipse(0, 2, 24, 5, 0, 0, TAU); c.fill(); }
    c.translate(0, -s * sy / 2);
    c.rotate(rot);
    c.scale(sx, sy);
    var fill = sk.color;
    if (fill === 'rainbow') {
      var g = c.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
      ['#ff6b6b', '#ffd43b', '#69db7c', '#4dabf7', '#9775fa'].forEach(function (col, i) { g.addColorStop(i / 4, col); });
      fill = g;
    }
    c.fillStyle = fill; rr(c, -s / 2, -s / 2, s, s, 14); c.fill();
    c.strokeStyle = INK; c.lineWidth = 4; c.stroke();
    c.fillStyle = '#ffffff55'; rr(c, -s / 2 + 6, -s / 2 + 5, 14, 9, 4); c.fill();
    // face
    var look = h.mode === 'wait' ? -0.6 : 1;
    if (h.mode === 'stun' || h.mode === 'caught') {
      c.strokeStyle = INK; c.lineWidth = 3;
      [-9, 9].forEach(function (e) { c.beginPath(); c.moveTo(e - 4, -8); c.lineTo(e + 4, 0); c.moveTo(e + 4, -8); c.lineTo(e - 4, 0); c.stroke(); });
    } else {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-8 + look * 3, -5, 7, 0, TAU); c.arc(10 + look * 3, -5, 7, 0, TAU); c.fill();
      c.fillStyle = INK; c.beginPath(); c.arc(-7 + look * 5, -5 - (h.mode === 'wait' ? 3 : 0), 3.4, 0, TAU); c.arc(11 + look * 5, -5 - (h.mode === 'wait' ? 3 : 0), 3.4, 0, TAU); c.fill();
    }
    c.strokeStyle = INK; c.lineWidth = 3; c.beginPath();
    if (h.mode === 'done' || (h.mode === 'move' && h.kind === 'pad')) c.arc(2, 6, 8, 0.1, M.PI - 0.1);
    else if (h.mode === 'wait' || h.mode === 'stun') c.arc(2, 13, 5, M.PI + 0.3, -0.3);
    else c.arc(2, 6, 6, 0.3, M.PI - 0.3);
    c.stroke();
    if (h.mode === 'move' && h.kind === 'zip') { c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(-12, -s / 2); c.lineTo(-6, -s / 2 - 22); c.moveTo(12, -s / 2); c.lineTo(6, -s / 2 - 22); c.stroke(); }
    c.restore();
    if (h.mode === 'stun') {
      c.fillStyle = '#ffd43b'; c.font = '700 18px ' + FONT; c.textAlign = 'center';
      for (var k = 0; k < 3; k++) { var a = t * 6 + k * 2.1; c.fillText('★', h.x + M.cos(a) * 26, h.y - s - 10 + M.sin(a) * 8); }
    }
    if (h.mode === 'wait') {
      c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 3;
      rr(c, h.x + 16, h.y - s - 46, 34, 34, 12); c.fill(); c.stroke();
      c.fillStyle = INK; c.font = '700 24px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', h.x + 33, h.y - s - 28);
    }
  };
  // the pace of your best time: a see-through زرّور
  A.ghost = function (c, x, y, t) {
    c.save(); c.globalAlpha = 0.32;
    A.hero(c, { x: x, y: y, skin: 'pink', mode: 'run', t: t });
    c.restore();
  };
  // the lava wave of a race, its front at screen x
  A.wave = function (c, th, sx, t) {
    if (sx < -60) return;
    var g = c.createLinearGradient(sx - 300, 0, sx, 0);
    g.addColorStop(0, '#8a1a0a'); g.addColorStop(1, th.lava);
    c.fillStyle = g;
    c.beginPath(); c.moveTo(-10, H); c.lineTo(-10, 330);
    for (var y = 330; y <= H; y += 24) c.lineTo(sx + 14 * M.sin(y / 30 + t * 5), y);
    c.lineTo(sx, H); c.closePath(); c.fill();
    c.fillStyle = '#ffd04a';
    for (var k = 0; k < 6; k++) { var yy = 360 + k * 55, ph = (t * 1.3 + k * 0.3) % 1; c.globalAlpha = 1 - ph; c.beginPath(); c.arc(sx - 20 + ph * 30, yy - ph * 40, 6, 0, TAU); c.fill(); }
    c.globalAlpha = 1;
  };

  /* ------------------------------------------------------------ the small keyboard */
  // Draws the keyboard at (x, y) u px per key; o: { want, pool, help, legend, t, flash: {code, color, a} }
  // The letters, home-row marks and finger colours stay still until the
  // target changes. Cache a single keyboard at the current display scale.
  var keyboard, keyboardKey;
  function boardKey(c, x, y, u, o, k, wantK, flash) {
    var kx = x + k.x * u + 2, ky = y + k.row * u + 2, kw = k.w * u - 4, kh = u - 4;
    var inPool = o.pool && o.pool.indexOf(k.code) >= 0;
    c.fillStyle = k === wantK ? '#fff36b' : o.help >= 1 && wantK && k.finger === wantK.finger && k.finger >= 0 ? A.FINGER_COLORS[k.finger] + '88' : inPool ? '#ffffff' : '#5b5490';
    rr(c, kx, ky, kw, kh, 5); c.fill();
    if (flash) { c.globalAlpha = flash.a; c.fillStyle = flash.color; c.fill(); c.globalAlpha = 1; }
    if (u >= 26 && k.w <= 1.1) {
      c.fillStyle = inPool || k === wantK ? INK : '#a9a2dd'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.font = '700 ' + M.round(u * 0.42) + 'px ' + FONT;
      c.fillText(A.labels(k, o.legend).big, kx + kw / 2, ky + kh / 2 + 1);
    }
    if (k.bump) { c.fillStyle = '#1c1a3a99'; c.fillRect(kx + kw / 2 - 5, ky + kh - 6, 10, 3); }
  }
  A.board = function (c, x, y, u, o) {
    var wantK = KO.KEY[o.want], flashK = o.flash && KO.KEY[o.flash.code];
    var w = 15 * u + 20, h = 5 * u + 20, scale = c.getTransform().a;
    var key = [u, scale, o.want, o.help, o.legend, (o.pool || []).join(','), flashK && flashK.code].join('|');
    if (key !== keyboardKey) {
      if (!keyboard) keyboard = document.createElement('canvas');
      keyboard.width = M.ceil(w * scale);
      keyboard.height = M.ceil(h * scale);
      var layer = Kit.canvas2D(keyboard);
      layer.scale(keyboard.width / w, keyboard.height / h);
      layer.fillStyle = '#1c1a3acc'; rr(layer, 0, 0, w, h, 14); layer.fill();
      KO.KEYS.forEach(function (k) { if (k !== flashK) boardKey(layer, 10, 10, u, o, k, wantK); });
      keyboardKey = document.fonts && document.fonts.status === 'loading' ? null : key;
    }
    c.drawImage(keyboard, x - 10, y - 10, w, h);
    if (flashK) boardKey(c, x, y, u, o, flashK, wantK, o.flash);
    if (wantK) {
      var wx = x + wantK.x * u + 2, wy = y + wantK.row * u + 2, ww = wantK.w * u - 4;
      keyGlow(c, wx - 2, wy - 2, ww + 4, u, 7, true, o.t);
      c.save(); c.strokeStyle = '#fff36b'; c.lineWidth = 4;
      rr(c, wx - 2, wy - 2, ww + 4, u, 7); c.stroke(); c.restore();
      if (o.help >= 2) {
        // an arrow bouncing over the key
        var ax = wx + ww / 2, ay = wy - 12 - 6 * M.abs(M.sin(o.t * 5));
        c.fillStyle = '#fff36b'; c.strokeStyle = INK; c.lineWidth = 3;
        c.beginPath(); c.moveTo(ax, ay); c.lineTo(ax - 12, ay - 16); c.lineTo(ax - 5, ay - 16); c.lineTo(ax - 5, ay - 32); c.lineTo(ax + 5, ay - 32); c.lineTo(ax + 5, ay - 16); c.lineTo(ax + 12, ay - 16); c.closePath(); c.fill(); c.stroke();
      }
    }
  };
  A.coin = function (c, x, y, r, t) {
    var sx = M.abs(M.cos((t || 0) * 3));
    c.save(); c.translate(x, y); c.scale(M.max(0.25, sx), 1);
    c.fillStyle = '#ffd43b'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.strokeStyle = '#b07a00'; c.lineWidth = 3; c.stroke();
    c.fillStyle = '#fff3b0'; c.fillRect(-2, -r * 0.55, 4, r * 1.1);
    c.restore();
  };
})();

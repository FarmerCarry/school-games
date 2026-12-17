/* سلك الشرارة — drawing: the neon track (drawn once per level into a cached picture), the
 * lanterns, fireflies, gates, shock orbs, breathing walls, the sleepy lamp friend at the end,
 * and the spark with its face. Exposes SH.art. */
(function () {
  'use strict';
  var SH = window.SH, W = SH.W, H = SH.H, TAU = Math.PI * 2;
  var A = SH.art = {};
  var glowCache = {};

  function glow(color) {
    var g = glowCache[color];
    if (g) return g;
    g = document.createElement('canvas');
    g.width = g.height = 96;
    var c = g.getContext('2d'), r = c.createRadialGradient(48, 48, 4, 48, 48, 48);
    r.addColorStop(0, color); r.addColorStop(0.35, color + '99'); r.addColorStop(1, color + '00');
    c.fillStyle = r; c.fillRect(0, 0, 96, 96);
    glowCache[color] = g;
    return g;
  }
  A.reset = function () { glowCache = {}; };

  function path(c, L, s0, s1, u) {
    var i0 = Math.max(0, Math.floor(s0 / 4)), i1 = Math.min(L.n - 1, Math.ceil(s1 / 4));
    c.beginPath();
    for (var i = i0; i <= i1; i++) {
      var x = L.xs[i] + L.nx[i] * (u || 0), y = L.ys[i] + L.ny[i] * (u || 0);
      if (i === i0) c.moveTo(x, y); else c.lineTo(x, y);
    }
  }

  // The background and the track, at k device pixels per logical pixel.
  A.trackPicture = function (L, world, k) {
    var cv = document.createElement('canvas');
    cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    var c = cv.getContext('2d');
    c.scale(k, k);
    A.background(c, world, 0);
    c.lineCap = 'round'; c.lineJoin = 'round';
    path(c, L, 0, L.len);
    c.strokeStyle = world.deep; c.globalAlpha = 0.35; c.lineWidth = L.hw * 2 + 30; c.stroke();
    c.globalAlpha = 1;
    c.strokeStyle = world.color; c.lineWidth = L.hw * 2 + 10; c.stroke();
    c.strokeStyle = '#0a0e2c'; c.lineWidth = L.hw * 2 - 2; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.13)'; c.lineWidth = 4; c.setLineDash([3, 14]); c.stroke(); c.setLineDash([]);
    // the start pad
    c.fillStyle = world.color; c.globalAlpha = 0.25;
    c.beginPath(); c.arc(L.start.x, L.start.y, 28, 0, TAU); c.fill();
    c.globalAlpha = 1;
    return cv;
  };

  A.background = function (c, world, t) {
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, world.bg0); g.addColorStop(1, world.bg1);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = 'rgba(255,255,255,0.05)';
    for (var x = 40; x < W; x += 80) for (var y = 40; y < H; y += 80) c.fillRect(x - 1.5, y - 1.5, 3, 3);
    c.fillStyle = 'rgba(255,255,255,0.5)';
    for (var i = 0; i < 40; i++) {
      var sx = (i * 263) % W, sy = (i * 151) % H, tw = 0.5 + 0.5 * Math.sin(t * 1.3 + i);
      c.globalAlpha = 0.15 + tw * 0.35;
      c.fillRect(sx, sy, 2, 2);
    }
    c.globalAlpha = 1;
  };

  // Breathing walls: the squeezed-in part glows like a warning.
  A.pulses = function (c, w, world) {
    var L = w.L;
    for (var p = 0; p < L.pulses.length; p++) {
      var q = L.pulses[p], s0 = Math.max(0, q.s0 - 40), s1 = Math.min(L.len, q.s1 + 40);
      var i0 = Math.floor(s0 / 4), i1 = Math.min(L.n - 1, Math.ceil(s1 / 4));
      for (var side = -1; side <= 1; side += 2) {
        c.beginPath();
        for (var i = i0; i <= i1; i++) { var u = side * L.hw; c[i === i0 ? 'moveTo' : 'lineTo'](L.xs[i] + L.nx[i] * u, L.ys[i] + L.ny[i] * u); }
        for (var j = i1; j >= i0; j--) {
          var hw = SH.halfWidth(L, L.ss[j], w.t), v = side * hw;
          c.lineTo(L.xs[j] + L.nx[j] * v, L.ys[j] + L.ny[j] * v);
        }
        c.closePath();
        c.fillStyle = world.color; c.globalAlpha = 0.55; c.fill();
        c.globalAlpha = 1;
        c.beginPath();
        for (var k = i0; k <= i1; k++) {
          var h2 = SH.halfWidth(L, L.ss[k], w.t) * side;
          c[k === i0 ? 'moveTo' : 'lineTo'](L.xs[k] + L.nx[k] * h2, L.ys[k] + L.ny[k] * h2);
        }
        c.strokeStyle = '#fff'; c.lineWidth = 3; c.stroke();
      }
    }
  };

  A.lanterns = function (c, L, lit, t) {
    for (var i = 1; i < L.cps.length; i++) {
      var p = L.cps[i], on = i <= lit;
      if (on) c.drawImage(glow('#ffd23f'), p.x - 26, p.y - 26, 52, 52);
      c.fillStyle = on ? '#ffe680' : '#55597a';
      c.strokeStyle = on ? '#fff' : '#8a8fb5'; c.lineWidth = 2.5;
      c.beginPath(); c.arc(p.x, p.y, on ? 8 + Math.sin(t * 4 + i) : 7, 0, TAU); c.fill(); c.stroke();
    }
  };

  A.flies = function (c, L, got, t) {
    for (var i = 0; i < L.flies.length; i++) {
      if (got[i]) continue;
      var f = L.flies[i], bob = Math.sin(t * 3 + i * 2) * 4, x = f.x, y = f.y + bob;
      c.drawImage(glow('#b8ff5a'), x - 22, y - 22, 44, 44);
      c.fillStyle = '#2a2f55';
      c.beginPath(); c.ellipse(x, y, 7, 5, 0, 0, TAU); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.7)';
      var flap = Math.abs(Math.sin(t * 18 + i)) * 4;
      c.beginPath(); c.ellipse(x - 3, y - 5, 4, 2 + flap, -0.5, 0, TAU); c.ellipse(x + 3, y - 5, 4, 2 + flap, 0.5, 0, TAU); c.fill();
      c.fillStyle = '#d7ff6a';
      c.beginPath(); c.arc(x + 6, y + 1, 4, 0, TAU); c.fill();
    }
  };

  A.parts = function (c, w, t) {
    var P = SH.parts(w);
    P.gates.forEach(function (g) {
      // the dashed line where the bar slides
      var hx = g.nx * g.hw * g.side, hy = g.ny * g.hw * g.side;
      c.strokeStyle = 'rgba(255,176,46,0.35)'; c.lineWidth = 3; c.setLineDash([6, 8]);
      c.beginPath(); c.moveTo(g.x + hx, g.y + hy); c.lineTo(g.x - hx, g.y - hy); c.stroke(); c.setLineDash([]);
      if (g.shut <= 0) return;
      var reach = g.hw * 2 * g.shut, ex = g.x + hx - g.nx * g.side * reach, ey = g.y + hy - g.ny * g.side * reach;
      c.lineCap = 'round';
      c.strokeStyle = '#3a1500'; c.lineWidth = 22;
      c.beginPath(); c.moveTo(g.x + hx * 1.15, g.y + hy * 1.15); c.lineTo(ex, ey); c.stroke();
      c.strokeStyle = '#ffb02e'; c.lineWidth = 16; c.stroke();
      c.strokeStyle = '#fff3'; c.lineWidth = 5; c.setLineDash([8, 8]); c.stroke(); c.setLineDash([]);
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(ex, ey, 5, 0, TAU); c.fill();
    });
    P.orbs.forEach(function (o, i) {
      c.drawImage(glow('#ff4d9a'), o.x - 36, o.y - 36, 72, 72);
      c.fillStyle = '#ff4d9a'; c.strokeStyle = '#fff'; c.lineWidth = 3;
      c.beginPath(); c.arc(o.x, o.y, SH.ORB_R, 0, TAU); c.fill(); c.stroke();
      c.strokeStyle = '#ffe6f3'; c.lineWidth = 2.5;
      for (var k = 0; k < 4; k++) {
        var a = t * 5 + k * TAU / 4 + i, r0 = SH.ORB_R + 2, r1 = SH.ORB_R + 9;
        c.beginPath(); c.moveTo(o.x + Math.cos(a) * r0, o.y + Math.sin(a) * r0);
        c.lineTo(o.x + Math.cos(a + 0.25) * (r0 + 4), o.y + Math.sin(a + 0.25) * (r0 + 4));
        c.lineTo(o.x + Math.cos(a) * r1, o.y + Math.sin(a) * r1); c.stroke();
      }
      // a cheeky face
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(o.x - 5, o.y - 3, 4, 0, TAU); c.arc(o.x + 5, o.y - 3, 4, 0, TAU); c.fill();
      c.fillStyle = '#2a0018';
      c.beginPath(); c.arc(o.x - 4, o.y - 2, 2, 0, TAU); c.arc(o.x + 6, o.y - 2, 2, 0, TAU); c.fill();
      c.strokeStyle = '#2a0018'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(o.x - 5, o.y + 6); c.lineTo(o.x - 2, o.y + 4); c.lineTo(o.x + 1, o.y + 6); c.lineTo(o.x + 4, o.y + 4); c.stroke();
    });
  };

  // The sleepy lamp friend at the end of the wire; awake when the spark arrives.
  A.lamp = function (c, x, y, t, awake) {
    var bob = Math.sin(t * 2) * 2;
    if (awake) c.drawImage(glow('#fff2a0'), x - 70, y - 78 + bob, 140, 140);
    c.save();
    c.translate(x, y + bob);
    c.scale(1.35, 1.35);
    c.fillStyle = '#8a8fb5'; c.strokeStyle = '#141a44'; c.lineWidth = 3;
    c.fillRect(-11, 4, 22, 16); c.strokeRect(-11, 4, 22, 16);
    c.fillStyle = awake ? '#fff27a' : '#c9cce0';
    c.beginPath(); c.arc(0, -16, 22, 0, TAU); c.fill(); c.stroke();
    c.strokeStyle = '#141a44'; c.lineWidth = 2.5;
    if (awake) {
      c.fillStyle = '#141a44';
      c.beginPath(); c.arc(-7, -19, 3, 0, TAU); c.arc(7, -19, 3, 0, TAU); c.fill();
      c.beginPath(); c.arc(0, -12, 7, 0.1, Math.PI - 0.1); c.stroke();
    } else {
      c.beginPath(); c.moveTo(-11, -18); c.quadraticCurveTo(-7, -15, -3, -18); c.moveTo(3, -18); c.quadraticCurveTo(7, -15, 11, -18); c.stroke();
      c.fillStyle = '#fff'; c.font = '700 14px Fredoka, sans-serif'; c.textAlign = 'center';
      c.fillText('z', 22 + Math.sin(t * 2) * 2, -38 - (t * 8 % 10));
    }
    c.restore();
  };

  // The spark: a glowing ball with a face. mood: 'wait' | 'held' | 'zap' | 'done'.
  A.spark = function (c, x, y, t, mood, color) {
    var col = color === 'rainbow' ? 'hsl(' + Math.round(t * 120 % 360) + ',100%,62%)' : color;
    var jx = mood === 'zap' ? (Math.random() - 0.5) * 6 : 0, jy = mood === 'zap' ? (Math.random() - 0.5) * 6 : 0;
    x += jx; y += jy;
    c.drawImage(glow(color === 'rainbow' ? '#ffffff' : color), x - 34, y - 34, 68, 68);
    if (mood === 'wait') {
      var ring = 18 + (t * 30 % 18);
      c.strokeStyle = 'rgba(255,255,255,' + (1 - (ring - 18) / 18) + ')'; c.lineWidth = 3;
      c.beginPath(); c.arc(x, y, ring, 0, TAU); c.stroke();
    }
    // crackles
    c.strokeStyle = col; c.lineWidth = 2;
    for (var k = 0; k < 3; k++) {
      var a = t * 7 + k * 2.1;
      c.beginPath(); c.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); c.lineTo(x + Math.cos(a + 0.3) * 18, y + Math.sin(a + 0.3) * 18); c.stroke();
    }
    c.fillStyle = col; c.strokeStyle = '#fff'; c.lineWidth = 2.5;
    c.beginPath(); c.arc(x, y, SH.R + 2, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#141a44';
    if (mood === 'zap') {
      c.strokeStyle = '#141a44'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(-6 + x, -4 + y); c.lineTo(-2 + x, -1 + y); c.lineTo(-6 + x, 2 + y); c.moveTo(6 + x, -4 + y); c.lineTo(2 + x, -1 + y); c.lineTo(6 + x, 2 + y); c.stroke();
      c.beginPath(); c.arc(x, y + 6, 3, 0, TAU); c.fill();
    } else if (mood === 'wait') {
      var blink = Math.sin(t * 2.2) > 0.96;
      if (blink) { c.fillRect(x - 6, y - 2, 4, 1.5); c.fillRect(x + 2, y - 2, 4, 1.5); }
      else { c.beginPath(); c.arc(x - 4, y - 2, 2.2, 0, TAU); c.arc(x + 4, y - 2, 2.2, 0, TAU); c.fill(); }
      c.fillRect(x - 2, y + 4, 4, 1.6);
    } else {
      c.beginPath(); c.arc(x - 4, y - 2, 2.4, 0, TAU); c.arc(x + 4, y - 2, 2.4, 0, TAU); c.fill();
      c.strokeStyle = '#141a44'; c.lineWidth = 1.8;
      c.beginPath(); c.arc(x, y + 2, 4, 0.2, Math.PI - 0.2); c.stroke();
    }
  };
})();

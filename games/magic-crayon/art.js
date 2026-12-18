/* القلم السحري — the drawing: a page of a notebook (or a night sky on the moon), grass and
 * dirt in crayon, spikes, fans, the moving bars, crayon lines, stars, the flag and the monster
 * truck. All in world units (1 unit = 40 px on a 1280 x 720 page). */
(function () {
  'use strict';
  var MC = window.MagicCrayon, M = Math, A = MC.art = {};
  var U = 40, PW = 1280, PH = 720;
  A.W = PW; A.H = PH; A.U = U;

  // a steady wobble per point, so a crayon edge looks hand drawn but does not shimmer
  function wob(i, j) { var v = M.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - M.floor(v) - 0.5; }
  function star(g, x, y, r, n) {
    g.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -M.PI / 2 + i * M.PI / 5, rr = i % 2 ? r * (n || 0.45) : r;
      g[i ? 'lineTo' : 'moveTo'](x + M.cos(a) * rr, y + M.sin(a) * rr);
    }
    g.closePath();
  }
  A.starPath = star;
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }
  A.rr = rr;

  /* ------------------------------------------------------------ the page (drawn once a level) */
  A.page = function (lv) {
    var c = document.createElement('canvas'); c.width = PW; c.height = PH;
    var g = c.getContext('2d'), wd = MC.WORLDS[lv.world], moon = lv.world === 2;
    g.fillStyle = moon ? '#201d45' : wd.paper; g.fillRect(0, 0, PW, PH);
    if (moon) {
      for (var s = 0; s < 70; s++) {
        var sx = (wob(s, 1) + 0.5) * PW, sy = (wob(s, 2) + 0.5) * PH * 0.8, sr = 1 + (wob(s, 3) + 0.5) * 2;
        g.fillStyle = s % 7 ? '#cfc8ff' : '#ffe58a'; g.globalAlpha = 0.5 + (wob(s, 4) + 0.5) * 0.5;
        g.beginPath(); g.arc(sx, sy, sr, 0, 7); g.fill();
      }
      g.globalAlpha = 1;
      g.fillStyle = '#3d3a6e'; g.beginPath(); g.arc(PW - 150, 120, 70, 0, 7); g.fill();
      g.fillStyle = '#4b4885'; g.beginPath(); g.arc(PW - 170, 105, 16, 0, 7); g.arc(PW - 125, 140, 11, 0, 7); g.fill();
    } else {
      g.strokeStyle = wd.line; g.lineWidth = 2;
      for (var y = U; y < PH; y += U) { g.beginPath(); g.moveTo(0, y); g.lineTo(PW, y); g.stroke(); }
      g.strokeStyle = '#ff9ca8'; g.lineWidth = 3; g.beginPath(); g.moveTo(1.6 * U, 0); g.lineTo(1.6 * U, PH); g.stroke();
      // a crayon sun and clouds in the corner
      g.fillStyle = '#ffd84d'; g.beginPath(); g.arc(PW - 110, 90, 46, 0, 7); g.fill();
      g.strokeStyle = '#ffb703'; g.lineWidth = 5; g.lineCap = 'round';
      for (var k = 0; k < 10; k++) { var a = k * M.PI / 5; g.beginPath(); g.moveTo(PW - 110 + M.cos(a) * 58, 90 + M.sin(a) * 58); g.lineTo(PW - 110 + M.cos(a) * 76, 90 + M.sin(a) * 76); g.stroke(); }
    }
    // no-crayon zones: grey stripes
    lv.no.forEach(function (r) {
      g.save(); g.beginPath(); g.rect(r[0] * U, r[1] * U, r[2] * U, r[3] * U); g.clip();
      g.fillStyle = moon ? '#ffffff14' : '#8a849e22'; g.fillRect(r[0] * U, r[1] * U, r[2] * U, r[3] * U);
      g.strokeStyle = moon ? '#ffffff30' : '#8a849e55'; g.lineWidth = 6;
      for (var d = -PH; d < PW; d += 26) { g.beginPath(); g.moveTo(d, 0); g.lineTo(d + PH, PH); g.stroke(); }
      g.restore();
      g.strokeStyle = moon ? '#ffffff55' : '#8a849e'; g.setLineDash([10, 8]); g.lineWidth = 3;
      g.strokeRect(r[0] * U, r[1] * U, r[2] * U, r[3] * U); g.setLineDash([]);
      g.font = '800 30px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('🚫✏️', (r[0] + r[2] / 2) * U, (r[1] + M.min(r[3], 4) / 2 + 0.6) * U);
    });
    // fans sit at the bottom of their wind
    lv.fans.forEach(function (f) {
      var cx = (f[0] + f[2] / 2) * U, by = (f[1] + f[3]) * U;
      g.fillStyle = '#6b6385'; rr(g, cx - 50, by - 22, 100, 26, 8); g.fill();
      g.fillStyle = '#c9c3e3'; rr(g, cx - 40, by - 18, 80, 10, 5); g.fill();
    });
    // the ground: dirt with crayon hatching, grass on top
    lv.g.forEach(function (p, gi) {
      var closed = p[0] === 'c', q = closed ? p.slice(1) : p, i;
      g.beginPath();
      if (closed) { g.moveTo(q[0] * U, q[1] * U); for (i = 2; i < q.length; i += 2) g.lineTo(q[i] * U, q[i + 1] * U); g.closePath(); }
      else { g.moveTo(q[0] * U, PH + 10); for (i = 0; i < q.length; i += 2) g.lineTo(q[i] * U, q[i + 1] * U); g.lineTo(q[q.length - 2] * U, PH + 10); g.closePath(); }
      g.fillStyle = wd.dirt; g.fill();
      g.save(); g.clip();
      g.strokeStyle = '#0000001c'; g.lineWidth = 3;
      for (var d = -PH; d < PW; d += 14) { g.beginPath(); g.moveTo(d + wob(d, gi) * 6, PH); g.lineTo(d + PH * 0.5, 0); g.stroke(); }
      g.fillStyle = '#ffffff22';
      for (var b = 0; b < 30; b++) { g.beginPath(); g.arc((wob(b, gi + 7) + 0.5) * PW, (wob(b, gi + 9) + 0.5) * PH, 4 + (wob(b, gi) + 0.5) * 5, 0, 7); g.fill(); }
      g.restore();
      // grass: every edge that faces up
      g.lineCap = 'round'; g.lineJoin = 'round';
      var n = closed ? q.length : q.length - 2;
      for (i = 0; i < n; i += 2) {
        var x1 = q[i], y1 = q[i + 1], x2 = q[(i + 2) % q.length], y2 = q[(i + 3) % q.length];
        var up = closed ? x2 > x1 : true;
        if (M.abs(x2 - x1) < 0.01 || !up) continue;
        g.strokeStyle = wd.ground; g.lineWidth = 16;
        g.beginPath(); g.moveTo(x1 * U, y1 * U); g.lineTo(x2 * U, y2 * U); g.stroke();
        g.strokeStyle = '#ffffff55'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(x1 * U, y1 * U - 4); g.lineTo(x2 * U, y2 * U - 4); g.stroke();
        // tufts
        var len = M.hypot(x2 - x1, y2 - y1), steps = M.floor(len * 1.5);
        g.strokeStyle = wd.ground; g.lineWidth = 4;
        for (var t = 0; t < steps; t++) {
          var f = (t + 0.5) / steps, tx = (x1 + (x2 - x1) * f) * U, ty = (y1 + (y2 - y1) * f) * U - 6;
          g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + wob(t, i) * 8, ty - 7 - (wob(i, t) + 0.5) * 6); g.stroke();
        }
      }
      g.strokeStyle = '#00000038'; g.lineWidth = 3;
      g.beginPath();
      if (closed) { g.moveTo(q[0] * U, q[1] * U); for (i = 2; i < q.length; i += 2) g.lineTo(q[i] * U, q[i + 1] * U); g.closePath(); }
      else { g.moveTo(q[0] * U, PH); for (i = 0; i < q.length; i += 2) g.lineTo(q[i] * U, q[i + 1] * U); g.lineTo(q[q.length - 2] * U, PH); }
      g.stroke();
    });
    // spikes: red crayon teeth along their line, pointing away from the ground below
    lv.s.forEach(function (p) {
      for (var i = 2; i < p.length; i += 2) spikes(g, p[i - 2], p[i - 1], p[i], p[i + 1]);
    });
    // pre-drawn crayon pads
    lv.pads.forEach(function (pd) { A.stroke(g, pd.k, pd.p, 1, true); });
    return c;
  };
  function spikes(g, x1, y1, x2, y2) {
    var len = M.hypot(x2 - x1, y2 - y1), n = M.max(1, M.round(len / 0.55)), nx = (y2 - y1) / len, ny = -(x2 - x1) / len;
    if (ny > 0) { nx = -nx; ny = -ny; }
    // a spike strip on the ceiling points down
    if (y1 < 9 && y2 < 9 && M.abs(y2 - y1) < 0.01) { ny = M.abs(ny); }
    g.fillStyle = '#ff3b5c'; g.strokeStyle = '#a3002a'; g.lineWidth = 2; g.lineJoin = 'round';
    for (var i = 0; i < n; i++) {
      var a = i / n, b = (i + 1) / n, ax = x1 + (x2 - x1) * a, ay = y1 + (y2 - y1) * a, bx = x1 + (x2 - x1) * b, by = y1 + (y2 - y1) * b;
      var mx = (ax + bx) / 2 + nx * 0.55, my = (ay + by) / 2 + ny * 0.55;
      g.beginPath(); g.moveTo(ax * U, ay * U); g.lineTo(mx * U, my * U); g.lineTo(bx * U, by * U); g.closePath(); g.fill(); g.stroke();
    }
  }

  /* ------------------------------------------------------------ crayon lines */
  // A crayon line: a thick waxy core, a light shine and, for turbo and bounce, their marks.
  A.stroke = function (g, k, p, alpha, pad) {
    var c = MC.CRAYONS[k], i;
    if (p.length < 4) return;
    g.save(); g.globalAlpha = alpha == null ? 1 : alpha;
    g.lineCap = 'round'; g.lineJoin = 'round';
    function path(off) {
      g.beginPath(); g.moveTo(p[0] * U, p[1] * U + off);
      for (i = 2; i < p.length; i += 2) g.lineTo(p[i] * U, p[i + 1] * U + off);
    }
    g.strokeStyle = '#00000030'; g.lineWidth = MC.SR * 2 * U + 4; path(3); g.stroke();
    g.strokeStyle = c.color; g.lineWidth = MC.SR * 2 * U + (pad ? 4 : 0); path(0); g.stroke();
    g.strokeStyle = c.light; g.lineWidth = 2.5; path(-3); g.stroke();
    if (k === 1 || k === 2) {
      // little marks along the line: arrows for turbo, springs for bounce
      var acc = 0, step = 0.7;
      for (i = 2; i < p.length; i += 2) {
        var x1 = p[i - 2], y1 = p[i - 1], x2 = p[i], y2 = p[i + 1], L = M.hypot(x2 - x1, y2 - y1);
        if (!L) continue;
        var ux = (x2 - x1) / L, uy = (y2 - y1) / L, d = step - acc;
        if (ux < 0) { ux = -ux; uy = -uy; }
        while (d < L) {
          var mx = (x1 + (x2 - x1) * d / L) * U, my = (y1 + (y2 - y1) * d / L) * U;
          g.strokeStyle = '#fff'; g.lineWidth = 2.5;
          g.beginPath();
          if (k === 1) { g.moveTo(mx - ux * 5 - uy * 5, my - uy * 5 + ux * 5); g.lineTo(mx + ux * 4, my + uy * 4); g.lineTo(mx - ux * 5 + uy * 5, my - uy * 5 - ux * 5); }
          else { g.moveTo(mx - uy * 6, my + ux * 6); g.lineTo(mx + uy * 6, my - ux * 6); }
          g.stroke();
          d += step;
        }
        acc = (acc + L) % step;
      }
    }
    g.restore();
  };
  // The hint: the solving lines, dotted and faint.
  A.ghost = function (g, sol, t) {
    g.save();
    g.setLineDash([10, 12]); g.lineDashOffset = -t * 30; g.lineCap = 'round';
    sol.forEach(function (st) {
      g.strokeStyle = MC.CRAYONS[st.k].color; g.globalAlpha = 0.55; g.lineWidth = 8;
      g.beginPath(); g.moveTo(st.p[0] * U, st.p[1] * U);
      for (var i = 2; i < st.p.length; i += 2) g.lineTo(st.p[i] * U, st.p[i + 1] * U);
      g.stroke();
    });
    g.restore();
  };

  /* ------------------------------------------------------------ live things */
  A.fans = function (g, lv, t) {
    g.save(); g.strokeStyle = lv.world === 2 ? '#bde7ff88' : '#6fb7ff88'; g.lineWidth = 3; g.lineCap = 'round';
    lv.fans.forEach(function (f) {
      for (var i = 0; i < 7; i++) {
        var x = (f[0] + f[2] * (i + 0.5) / 7) * U, ph = ((t * 1.3 + i * 0.37) % 1), y = (f[1] + f[3] * (1 - ph)) * U;
        g.globalAlpha = M.sin(ph * M.PI) * 0.9;
        g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + 8 * M.sin(t * 6 + i), y - 20, x, y - 40); g.stroke();
      }
    });
    g.restore();
  };
  A.movers = function (g, w) {
    w.movers.forEach(function (o) {
      var x = o.x1 * U, y = o.y1 * U, len = (o.x2 - o.x1) * U;
      g.fillStyle = '#00000025'; rr(g, x - 6, y - 4, len + 12, 22, 9); g.fill();
      g.fillStyle = '#c98b4b'; rr(g, x - 6, y - 9, len + 12, 20, 9); g.fill();
      g.strokeStyle = '#8a5a2b'; g.lineWidth = 3; g.stroke();
      g.fillStyle = '#8a5a2b';
      for (var k = 1; k < 4; k++) { g.beginPath(); g.arc(x + len * k / 4, y + 1, 3, 0, 7); g.fill(); }
    });
  };
  A.stars = function (g, w, t) {
    w.stars.forEach(function (s, i) {
      if (s.got) return;
      var x = s.x * U, y = (s.y + M.sin(t * 3 + i) * 0.12) * U, sc = 1 + M.sin(t * 5 + i * 2) * 0.06;
      g.save(); g.translate(x, y); g.rotate(M.sin(t * 2 + i) * 0.2); g.scale(sc, sc);
      g.fillStyle = '#ffe36e44'; g.beginPath(); g.arc(0, 0, 26, 0, 7); g.fill();
      star(g, 0, 0, 20); g.fillStyle = '#ffd23f'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#d18b00'; g.stroke();
      g.fillStyle = '#fff8'; g.beginPath(); g.arc(-5, -6, 4, 0, 7); g.fill();
      g.restore();
    });
  };
  A.flag = function (g, lv, t, won) {
    var x = lv.flag[0] * U, y = lv.flag[1] * U, h = 3.2 * U;
    g.strokeStyle = '#5b4a3a'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - h); g.stroke();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(x, y - h - 4, 7, 0, 7); g.fill();
    var fw = 70, fh = 46, wave = won ? 10 : 5;
    g.save(); g.beginPath(); g.moveTo(x + 2, y - h + 4);
    for (var i = 0; i <= 10; i++) g.lineTo(x + 2 + fw * i / 10, y - h + 4 + M.sin(t * 6 - i * 0.7) * wave * i / 10);
    for (var j = 10; j >= 0; j--) g.lineTo(x + 2 + fw * j / 10, y - h + 4 + fh + M.sin(t * 6 - j * 0.7) * wave * j / 10);
    g.closePath(); g.clip();
    for (var cx = 0; cx < 6; cx++) for (var cy = 0; cy < 4; cy++) {
      g.fillStyle = (cx + cy) % 2 ? '#222' : '#fff';
      g.fillRect(x + 2 + cx * fw / 6, y - h + cy * fh / 4 - 6, fw / 6 + 1, fh / 4 + 14);
    }
    g.restore();
  };

  /* ------------------------------------------------------------ the monster truck */
  // tr: {x, y, a}, spin: wheel turn (radians), squash: 0..1 bounce of the springs.
  A.truck = function (g, tr, model, spin, squash, scale) {
    var s = (scale || 1) * U;
    g.save(); g.translate(tr.x * U, tr.y * U); g.rotate(tr.a); g.scale(s / U, s / U);
    var lift = -(squash || 0) * 6;
    // shadowy springs
    g.strokeStyle = '#555'; g.lineWidth = 6; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-0.78 * U, 0.42 * U); g.lineTo(-0.55 * U, 0.05 * U + lift); g.moveTo(0.78 * U, 0.42 * U); g.lineTo(0.55 * U, 0.05 * U + lift); g.stroke();
    // body
    g.translate(0, lift);
    g.fillStyle = '#00000030'; rr(g, -1.1 * U, -0.32 * U + 4, 2.2 * U, 0.6 * U, 12); g.fill();
    g.fillStyle = model.body; rr(g, -1.1 * U, -0.36 * U, 2.2 * U, 0.6 * U, 12); g.fill();
    g.strokeStyle = '#2a2140'; g.lineWidth = 3; g.stroke();
    // cab with a window
    g.fillStyle = model.body; rr(g, -0.42 * U, -0.86 * U, 0.98 * U, 0.56 * U, 10); g.fill(); g.stroke();
    g.fillStyle = model.cab; rr(g, -0.3 * U, -0.76 * U, 0.4 * U, 0.34 * U, 6); g.fill();
    rr(g, 0.16 * U, -0.76 * U, 0.3 * U, 0.34 * U, 6); g.fill();
    // a driver: a round face in the window
    g.fillStyle = '#ffd6a8'; g.beginPath(); g.arc(0.31 * U, -0.6 * U, 6, 0, 7); g.fill();
    g.fillStyle = '#2a2140'; g.beginPath(); g.arc(0.34 * U, -0.62 * U, 1.6, 0, 7); g.fill();
    // stripe, lights and exhaust
    g.fillStyle = model.trim; rr(g, -0.95 * U, -0.14 * U, 1.9 * U, 0.12 * U, 4); g.fill();
    g.fillStyle = '#fff6a8'; g.beginPath(); g.arc(1.06 * U, -0.2 * U, 5, 0, 7); g.fill();
    g.fillStyle = '#666'; rr(g, -1.02 * U, -0.62 * U, 0.12 * U, 0.3 * U, 3); g.fill();
    g.restore();
    // wheels (not lifted)
    g.save(); g.translate(tr.x * U, tr.y * U); g.rotate(tr.a); g.scale(s / U, s / U);
    [-0.78, 0.78].forEach(function (wx) {
      g.save(); g.translate(wx * U, 0.42 * U); g.rotate(spin);
      var R = 0.44 * U;
      g.fillStyle = '#2b2b33'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill();
      g.strokeStyle = '#111'; g.lineWidth = 3;
      for (var k = 0; k < 10; k++) { var a = k * M.PI / 5; g.beginPath(); g.moveTo(M.cos(a) * (R - 3), M.sin(a) * (R - 3)); g.lineTo(M.cos(a) * (R + 2), M.sin(a) * (R + 2)); g.stroke(); }
      g.fillStyle = model.trim; g.beginPath(); g.arc(0, 0, R * 0.45, 0, 7); g.fill();
      g.fillStyle = '#2b2b33'; g.beginPath(); g.arc(0, 0, R * 0.16, 0, 7); g.fill();
      g.fillStyle = '#ffffff88'; g.fillRect(-2, -R * 0.42, 4, R * 0.26);
      g.restore();
    });
    g.restore();
  };
  // A small truck picture for the garage and the title.
  A.preview = function (g, model, w, h) {
    g.clearRect(0, 0, w, h);
    var sc = w / 120;
    g.save(); g.scale(sc, sc);
    A.truck(g, { x: 60 / U, y: 40 / U, a: 0 }, model, 0, 0, 1);
    g.restore();
  };
})();

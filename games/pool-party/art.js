/*
 * Pool Party — all art drawn in code (original).
 * Balls are shaded per pixel from a real 3D orientation so numbers and stripes roll.
 */
(function (root) {
  'use strict';
  var P = root.PoolPhysics;
  var Art = {};

  var BALL_HEX = { 0: '#fbf8ee', 1: '#ffd21f', 2: '#1e6bff', 3: '#ff2d3a', 4: '#8a3cff', 5: '#ff8a00', 6: '#12b84f', 7: '#b3123d', 8: '#1b1b22' };
  for (var i = 9; i <= 15; i++) BALL_HEX[i] = BALL_HEX[i - 8];
  Art.BALL_HEX = BALL_HEX;
  function hexRGB(h) { return [parseInt(h.substr(1, 2), 16), parseInt(h.substr(3, 2), 16), parseInt(h.substr(5, 2), 16)]; }
  Art.hexRGB = hexRGB;

  var TAU = 6.2832;
  function mkGrd(g, rad, a, stops) {
    var gr = rad ? g.createRadialGradient(a[0], a[1], a[2], a[3], a[4], a[5]) : g.createLinearGradient(a[0], a[1], a[2], a[3]);
    for (var i = 0; i < stops.length; i += 2) gr.addColorStop(stops[i], stops[i + 1]);
    return gr;
  }
  function circ(g, x, y, r, st) { g.beginPath(); g.arc(x, y, r, 0, TAU); if (st) g.stroke(); else g.fill(); }
  function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); g.fill(); }
  function poly(g, pts) {
    g.beginPath(); g.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.closePath(); g.fill();
  }
  function byId(list, id) { for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i]; return list[0]; }

  Art.FELTS = [
    ['green', 'أخضر كلاسيكي', 0, '#18a060', '#0f7a47', '#138a50'],
    ['blue', 'أزرق المحيط', 80, '#1f84e6', '#1561b0', '#1a70c8'],
    ['purple', 'عنب بنفسجي', 120, '#8a4dff', '#6232c9', '#743fe0'],
    ['red', 'صلصة حارّة', 160, '#e0384f', '#a8233a', '#c42c44'],
    ['pink', 'علكة وردية', 200, '#ff5fa8', '#d63f86', '#ec4f98'],
    ['orange', 'غروب الشمس', 260, '#ff8a2a', '#d1631a', '#e87522'],
    ['galaxy', 'المجرّة', 0, '#2a2266', '#150f3d', '#221b55', 'stars', 1]
  ].map(function (r) {
    var o = { id: r[0], name: r[1], price: r[2], bed: r[3], dark: r[4], cushion: r[5] };
    if (r[6]) o.trophy = r[6];
    if (r[7]) o.stars = true;
    return o;
  });
  Art.CUES = [
    ['classic', 'خشب البلّوط', 0, '#f2dcae', '#7a4320', '#2b1a10', '#e9c46a'],
    ['candy', 'عصا الحلوى', 60, '#fff4f4', '#ff3b5c', '#ffffff', '#ff3b5c', 'stripes', '#ff3b5c'],
    ['ocean', 'موجة المحيط', 120, '#e6f6ff', '#1e7bff', '#0b3d91', '#5ee7ff'],
    ['lava', 'عصا الحمم', 180, '#ffe7c7', '#2b1010', '#ff4d00', '#ffb300', 'flames', true],
    ['rainbow', 'قوس قزح', 260, '#fffdf5', '#ff4d6d', '#222', '#fff', 'rainbow', true],
    ['neon', 'ليزر النيون', 340, '#eaffea', '#101820', '#39ff88', '#39ff88', 'glow', '#39ff88'],
    ['gold', 'القرش الذهبي', 0, '#fff3c4', '#d4a017', '#7a5a00', '#fff1a8', 'gold', true, 'hard']
  ].map(function (r) {
    var o = { id: r[0], name: r[1], price: r[2], shaft: r[3], butt: r[4], wrap: r[5], band: r[6] };
    if (r[7]) o[r[7]] = r[8];
    if (r[9]) o.trophy = r[9];
    return o;
  });
  Art.felt = function (id) { return byId(Art.FELTS, id); };
  Art.cue = function (id) { return byId(Art.CUES, id); };

  /* ------------------------------------------------------------- number decals */
  var NUM_SZ = 48, numSprs = {}, miniCache = {};
  Art.buildNumberTextures = function (font) {
    miniCache = {};
    for (var n = 1; n <= 15; n++) {
      var c = document.createElement('canvas'); c.width = NUM_SZ; c.height = NUM_SZ;
      var g = c.getContext('2d');
      g.fillStyle = '#fcfae8';
      g.beginPath(); g.arc(NUM_SZ / 2, NUM_SZ / 2, NUM_SZ * 0.48, 0, 6.2832); g.fill();
      g.fillStyle = '#14141e';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.font = '700 ' + (n > 9 ? 25 : 30) + 'px ' + font;
      g.fillText(String(n), NUM_SZ / 2, NUM_SZ / 2 + 2);
      numSprs[n] = c;
    }
  };

  /* ------------------------------------------------------------- 3D orientation */
  Art.newOrientation = function () {
    // body z (number spot) roughly facing the viewer, random twist in the table plane
    var a = Math.random() * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    var m = [c, -s, 0, -s, -c, 0, 0, 0, -1];
    // small random tilt so balls don't all look identical
    rotate(m, Math.random() - 0.5, Math.random() - 0.5, 0, 0.25 + Math.random() * 0.35);
    return m;
  };
  // rotate orientation matrix m (row-major, world = m * body) by angle around world axis (ax, ay, az)
  function rotate(m, ax, ay, az, ang) {
    var l = Math.sqrt(ax * ax + ay * ay + az * az);
    if (l < 1e-9 || ang === 0) return;
    ax /= l; ay /= l; az /= l;
    var c = Math.cos(ang), s = Math.sin(ang), t = 1 - c;
    var r0 = t * ax * ax + c, r1 = t * ax * ay - s * az, r2 = t * ax * az + s * ay;
    var r3 = t * ax * ay + s * az, r4 = t * ay * ay + c, r5 = t * ay * az - s * ax;
    var r6 = t * ax * az - s * ay, r7 = t * ay * az + s * ax, r8 = t * az * az + c;
    var m0 = m[0], m1 = m[1], m2 = m[2], m3 = m[3], m4 = m[4], m5 = m[5], m6 = m[6], m7 = m[7], m8 = m[8];
    m[0] = r0 * m0 + r1 * m3 + r2 * m6; m[1] = r0 * m1 + r1 * m4 + r2 * m7; m[2] = r0 * m2 + r1 * m5 + r2 * m8;
    m[3] = r3 * m0 + r4 * m3 + r5 * m6; m[4] = r3 * m1 + r4 * m4 + r5 * m7; m[5] = r3 * m2 + r4 * m5 + r5 * m8;
    m[6] = r6 * m0 + r7 * m3 + r8 * m6; m[7] = r6 * m1 + r7 * m4 + r8 * m7; m[8] = r6 * m2 + r7 * m5 + r8 * m8;
  }
  Art.rotate = rotate;
  Art.orthonormalize = function (m) {
    // columns are body axes in world space
    var x0 = m[0], x1 = m[3], x2 = m[6];
    var l = Math.sqrt(x0 * x0 + x1 * x1 + x2 * x2); x0 /= l; x1 /= l; x2 /= l;
    var y0 = m[1], y1 = m[4], y2 = m[7];
    var d = x0 * y0 + x1 * y1 + x2 * y2; y0 -= d * x0; y1 -= d * x1; y2 -= d * x2;
    l = Math.sqrt(y0 * y0 + y1 * y1 + y2 * y2); y0 /= l; y1 /= l; y2 /= l;
    m[0] = x0; m[3] = x1; m[6] = x2; m[1] = y0; m[4] = y1; m[7] = y2;
    m[2] = x1 * y2 - x2 * y1; m[5] = x2 * y0 - x0 * y2; m[8] = x0 * y1 - x1 * y0;
  };

  /* ------------------------------------------------------------- ball sprites */
  // Pre-baked spherical diffuse + glossy specular + felt bounce lighting overlay (computed once).
  var lightCache = null;
  function lightOverlay() {
    if (lightCache) return lightCache;
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var g = c.getContext('2d');
    g.beginPath(); g.arc(32, 32, 30, 0, TAU); g.clip();
    g.fillStyle = mkGrd(g, 1, [22, 19, 3, 32, 32, 31], [0, 'rgba(255,255,255,0.2)', 0.45, 'rgba(0,0,0,0)', 0.84, 'rgba(0,0,0,0.44)', 1, 'rgba(0,0,0,0.64)']);
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = mkGrd(g, 1, [23, 19, 0, 23, 19, 10.5], [0, 'rgba(255,255,255,0.96)', 0.36, 'rgba(255,255,255,0.42)', 1, 'rgba(255,255,255,0)']);
    g.fillRect(10, 6, 26, 26);
    g.fillStyle = mkGrd(g, 1, [42, 45, 0, 42, 45, 16], [0, 'rgba(255,255,255,0.16)', 1, 'rgba(255,255,255,0)']);
    g.fillRect(24, 28, 36, 36);
    return (lightCache = c);
  }

  // Exact orthographic 3D-oriented 2D Canvas ball draw (zero per-pixel JS loop per frame).
  var CAP_R = Math.sqrt(1 - 0.56 * 0.56), PI = Math.PI;
  function drawBallFace(g, n, m, r) {
    g.fillStyle = BALL_HEX[n]; g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.fill();
    if (!n) {
      g.fillStyle = '#e6283c';
      for (var ax = 0; ax < 3; ax++) {
        var bx = m[ax], by = m[ax + 3], bz = m[ax + 6], sg = bz <= 0 ? 1 : -1, pz0 = -sg * bz;
        if (pz0 < 0.12) continue;
        var ux = sg * bx, uy = sg * by;
        g.save(); g.translate(ux * r * 0.96, uy * r * 0.96); g.rotate(Math.atan2(uy, ux));
        g.beginPath(); g.ellipse(0, 0, r * 0.22 * pz0, r * 0.22, 0, 0, 6.2832); g.fill(); g.restore();
      }
    } else {
      var stripe = n > 8, s = m[8] <= 0 ? 1 : -1, pz = -s * m[8], clip = stripe || pz < 0.78;
      if (clip) { g.save(); g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.clip(); }
      if (stripe) {
        var u = Math.hypot(m[1], m[4]), w = -m[7];
        g.save(); if (u > 1e-4) g.rotate(Math.atan2(m[4], m[1])); g.fillStyle = '#fcfae8';
        for (var cap = -1; cap <= 1; cap += 2) {
          var cu = cap * u, cw = cap * w;
          if (cw <= -0.56) continue;
          var cx = 0.56 * cu * r, rx = CAP_R * Math.abs(cw) * r, ry = CAP_R * r;
          g.beginPath();
          if (cw >= 0.56) { g.ellipse(cx, 0, rx, ry, 0, 0, 6.2832); }
          else {
            var side = cu >= 0 ? 1 : -1, tl = Math.acos(Math.max(-1, Math.min(1, 0.56 * cw / (CAP_R * Math.abs(cu)))));
            var a = cw >= 0 ? tl : PI - tl;
            if (side > 0) g.ellipse(cx, 0, rx, ry, 0, a, cw >= 0 ? 6.2832 - a : -a, cw < 0);
            else g.ellipse(cx, 0, rx, ry, 0, PI - a, PI + a, cw >= 0);
            g.lineTo(side * r * 1.15, -r * 1.15); g.lineTo(side * r * 1.15, r * 1.15); g.closePath();
          }
          g.fill();
        }
        g.restore();
      }
      var ns = numSprs[n];
      if (ns && pz > 0.04) {
        g.save();
        g.transform(s * m[0] * 0.6 * r, s * m[3] * 0.6 * r, m[1] * 0.6 * r, m[4] * 0.6 * r, s * m[2] * 0.8 * r, s * m[5] * 0.8 * r);
        g.drawImage(ns, -1, -1, 2, 2); g.restore();
      }
      if (clip) g.restore();
    }
    var sr = r * (64 / 60);
    g.drawImage(lightOverlay(), -sr, -sr, sr * 2, sr * 2);
  }
  Art.drawBall = function (g, sp, x, y, r, alpha) {
    g.save(); if (alpha != null && alpha < 1) g.globalAlpha *= alpha;
    g.translate(x, y); drawBallFace(g, sp.n, sp.m, r); g.restore();
  };
  Art.makeSprite = function (n) { return { n: n, m: Art.newOrientation(), dirty: true }; };

  var shadowCache = null;
  Art.shadow = function () {
    if (shadowCache) return shadowCache;
    var s = 64, c = document.createElement('canvas'); c.width = c.height = s;
    var g = c.getContext('2d');
    g.fillStyle = mkGrd(g, 1, [32, 32, 0, 32, 32, 32], [0, 'rgba(0,0,0,0.5)', 0.55, 'rgba(0,0,0,0.3)', 1, 'rgba(0,0,0,0)']);
    g.fillRect(0, 0, s, s);
    return (shadowCache = c);
  };

  /* ------------------------------------------------------------- helpers */
  function rr(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y); g.lineTo(x + w - r, y); g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r); g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h); g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r); g.quadraticCurveTo(x, y, x + r, y); g.closePath();
  }
  Art.rr = rr;
  function seeded(seed) { var s = seed >>> 0; return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

  /* ------------------------------------------------------------- table layer */
  Art.renderTable = function (canvas, k, feltId) {
    var W = 1280, H = 720;
    canvas.width = Math.round(W * k); canvas.height = Math.round(H * k);
    var g = canvas.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    var F = Art.felt(feltId);
    var rnd = seeded(7);
    // party room background
    var bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#2a1b5e'); bg.addColorStop(1, '#130c33');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    var spot = g.createRadialGradient(640, 400, 100, 640, 400, 760);
    spot.addColorStop(0, 'rgba(255,220,160,0.18)'); spot.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = spot; g.fillRect(0, 0, W, H);
    var bokeh = ['#ff5fa8', '#ffd21f', '#3ee0ff', '#8a4dff', '#3ddc84', '#ff8a00'];
    for (var i = 0; i < 38; i++) {
      var bx = rnd() * W, by = rnd() * H, br = 10 + rnd() * 40;
      var gr = g.createRadialGradient(bx, by, 0, bx, by, br);
      var col = bokeh[i % bokeh.length];
      gr.addColorStop(0, col + '55'); gr.addColorStop(1, col + '00');
      g.fillStyle = gr; g.beginPath(); g.arc(bx, by, br, 0, 6.283); g.fill();
    }
    // string lights across the top
    g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(0, 6);
    for (var x = 0; x <= W; x += 160) g.quadraticCurveTo(x + 80, 40, x + 160, 6);
    g.stroke();
    for (x = 20; x < W; x += 40) {
      var t = ((x % 160) / 160), ly = 6 + 34 * 4 * t * (1 - t) * 0.5 + 2;
      var lc = bokeh[(x / 40 | 0) % bokeh.length];
      var lg = g.createRadialGradient(x, ly + 6, 0, x, ly + 6, 14);
      lg.addColorStop(0, lc + 'cc'); lg.addColorStop(1, lc + '00');
      g.fillStyle = lg; g.beginPath(); g.arc(x, ly + 6, 14, 0, 6.283); g.fill();
      g.fillStyle = lc; g.beginPath(); g.ellipse(x, ly + 6, 4, 5.5, 0, 0, 6.283); g.fill();
    }

    var TX0 = P.TX0, TY0 = P.TY0, TX1 = P.TX1, TY1 = P.TY1;
    var OX0 = TX0 - 46, OY0 = TY0 - 46, OW = P.TW + 92, OH = P.TH + 92;
    // table drop shadow
    g.fillStyle = 'rgba(0,0,0,0.45)';
    rr(g, OX0 + 6, OY0 + 14, OW, OH, 30); g.fill();
    // wood rail
    var wood = g.createLinearGradient(0, OY0, 0, OY0 + OH);
    wood.addColorStop(0, '#b0612a'); wood.addColorStop(0.5, '#8a4519'); wood.addColorStop(1, '#6a3310');
    g.fillStyle = wood; rr(g, OX0, OY0, OW, OH, 30); g.fill();
    // grain
    g.save(); rr(g, OX0, OY0, OW, OH, 30); g.clip();
    g.strokeStyle = 'rgba(60,25,5,0.25)'; g.lineWidth = 1.2;
    for (i = 0; i < 26; i++) {
      var gy = OY0 + rnd() * OH, amp = 2 + rnd() * 4;
      g.beginPath(); g.moveTo(OX0, gy);
      for (x = OX0; x <= OX0 + OW; x += 40) g.quadraticCurveTo(x + 20, gy + (rnd() - 0.5) * amp * 2, x + 40, gy);
      g.stroke();
    }
    g.restore();
    // rail top highlight + bevel
    g.strokeStyle = 'rgba(255,220,170,0.45)'; g.lineWidth = 3;
    rr(g, OX0 + 3, OY0 + 3, OW - 6, OH - 6, 27); g.stroke();
    g.strokeStyle = 'rgba(40,15,0,0.6)'; g.lineWidth = 2;
    rr(g, OX0 + 1, OY0 + 1, OW - 2, OH - 2, 29); g.stroke();

    // leather pocket rims
    P.pockets.forEach(function (pk) {
      g.fillStyle = '#1e140e';
      g.beginPath(); g.arc(pk.x, pk.y, pk.hole + 8, 0, 6.283); g.fill();
      g.strokeStyle = '#e8b04a'; g.lineWidth = 2.5;
      g.beginPath(); g.arc(pk.x, pk.y, pk.hole + 8, 0, 6.283); g.stroke();
    });
    // cloth band behind the cushions (pocket throats)
    g.fillStyle = F.dark;
    g.fillRect(TX0 - 22, TY0 - 22, P.TW + 44, P.TH + 44);
    // bed
    var bed = g.createRadialGradient(P.CX, P.CY, 40, P.CX, P.CY, 560);
    bed.addColorStop(0, shade(F.bed, 1.12)); bed.addColorStop(0.65, F.bed); bed.addColorStop(1, shade(F.bed, 0.8));
    g.fillStyle = bed; g.fillRect(TX0, TY0, P.TW, P.TH);
    // felt fuzz
    for (i = 0; i < 2600; i++) {
      g.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.045)';
      g.fillRect(TX0 + rnd() * P.TW, TY0 + rnd() * P.TH, 1.5, 1.5);
    }
    if (F.stars) {
      for (i = 0; i < 120; i++) {
        g.fillStyle = 'rgba(255,255,255,' + (0.2 + rnd() * 0.6).toFixed(2) + ')';
        var sr = rnd() * 1.6 + 0.4;
        g.beginPath(); g.arc(TX0 + rnd() * P.TW, TY0 + rnd() * P.TH, sr, 0, 6.283); g.fill();
      }
    }
    // center logo on the felt
    g.save();
    g.globalAlpha = 0.12; g.fillStyle = '#fff';
    g.font = '700 64px ' + Art.font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillText('حفلة البلياردو', P.CX, P.CY);
    g.restore();
    // head string + foot spot
    g.strokeStyle = 'rgba(255,255,255,0.10)'; g.lineWidth = 2; g.setLineDash([6, 8]);
    g.beginPath(); g.moveTo(P.HEAD_X, TY0 + 4); g.lineTo(P.HEAD_X, TY1 - 4); g.stroke(); g.setLineDash([]);
    g.fillStyle = 'rgba(255,255,255,0.25)';
    g.beginPath(); g.arc(P.FOOT_X, P.CY, 3, 0, 6.283); g.fill();
    g.beginPath(); g.arc(P.HEAD_X, P.CY, 3, 0, 6.283); g.fill();
    // bed inner shadow along cushions
    g.save(); g.beginPath(); g.rect(TX0, TY0, P.TW, P.TH); g.clip();
    g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = 10;
    g.strokeRect(TX0 - 3, TY0 - 3, P.TW + 6, P.TH + 6);
    g.restore();
    // cushions
    P.cushionPolys.forEach(function (poly) {
      g.fillStyle = F.cushion;
      g.beginPath(); g.moveTo(poly[0][0], poly[0][1]);
      for (var j = 1; j < poly.length; j++) g.lineTo(poly[j][0], poly[j][1]);
      // close back to the wood
      var last = poly[poly.length - 1], first = poly[0];
      if (poly[1][0] === poly[2][0]) { // vertical cushion
        var dx = first[0] < P.CX ? -8 : 8;
        g.lineTo(last[0] + dx, last[1]); g.lineTo(first[0] + dx, first[1]);
      } else {
        var dy = first[1] < P.CY ? -8 : 8;
        g.lineTo(last[0], last[1] + dy); g.lineTo(first[0], first[1] + dy);
      }
      g.closePath(); g.fill();
      // nose highlight
      g.strokeStyle = 'rgba(255,255,255,0.28)'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(poly[1][0], poly[1][1]); g.lineTo(poly[2][0], poly[2][1]); g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.22)'; g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(poly[0][0], poly[0][1]); g.lineTo(poly[1][0], poly[1][1]);
      g.moveTo(poly[2][0], poly[2][1]); g.lineTo(poly[3][0], poly[3][1]); g.stroke();
    });
    // re-cut the wood edge over the cushion backs
    g.strokeStyle = '#5a2c0e'; g.lineWidth = 3;
    g.strokeRect(TX0 - 23.5, TY0 - 23.5, P.TW + 47, P.TH + 47);
    // pocket holes
    P.pockets.forEach(function (pk) {
      var hg = g.createRadialGradient(pk.x - pk.dirx * 6, pk.y - pk.diry * 6, 2, pk.x, pk.y, pk.hole);
      hg.addColorStop(0, '#000'); hg.addColorStop(0.75, '#07060a'); hg.addColorStop(1, '#2a2230');
      g.fillStyle = hg; g.beginPath(); g.arc(pk.x, pk.y, pk.hole, 0, 6.283); g.fill();
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 2; g.beginPath(); g.arc(pk.x, pk.y, pk.hole, 0, 6.283); g.stroke();
    });
    // diamonds
    g.fillStyle = '#fff2d6';
    var dxs = [1, 2, 3, 5, 6, 7], dys = [1, 2, 3];
    dxs.forEach(function (q) {
      var xx = TX0 + P.TW * q / 8;
      diamond(g, xx, TY0 - 35); diamond(g, xx, TY1 + 35);
    });
    dys.forEach(function (q) {
      var yy = TY0 + P.TH * q / 4;
      diamond(g, TX0 - 35, yy); diamond(g, TX1 + 35, yy);
    });
  };
  var trayGrd = null, trayCtx = null, cueGrds = {}, cueCtx = null;
  Art.drawTrayBox = function (g) {
    g.fillStyle = 'rgba(0,0,0,0.38)'; rr(g, 424, 668, 432, 40, 20); g.fill();
    if (!trayGrd || trayCtx !== g) {
      trayCtx = g;
      trayGrd = g.createLinearGradient(0, 666, 0, 704);
      trayGrd.addColorStop(0, '#5a361b'); trayGrd.addColorStop(1, '#3a200e');
    }
    g.fillStyle = trayGrd; rr(g, 426, 666, 428, 38, 19); g.fill();
    g.fillStyle = '#140c07'; rr(g, 434, 672, 412, 26, 13); g.fill();
    g.strokeStyle = 'rgba(255,220,170,0.4)'; g.lineWidth = 1.5; rr(g, 426, 666, 428, 38, 19); g.stroke();
  };
  function diamond(g, x, y) {
    g.beginPath(); g.moveTo(x, y - 5); g.lineTo(x + 3.5, y); g.lineTo(x, y + 5); g.lineTo(x - 3.5, y); g.closePath(); g.fill();
  }
  function shade(hex, f) {
    var c = hexRGB(hex);
    return 'rgb(' + Math.min(255, c[0] * f | 0) + ',' + Math.min(255, c[1] * f | 0) + ',' + Math.min(255, c[2] * f | 0) + ')';
  }
  Art.shade = shade;

  /* ------------------------------------------------------------- cue stick */
  // Draws the cue with its tip at distance `gap` from (x, y), pointing along ang.
  Art.drawCue = function (g, x, y, ang, gap, skinId, alpha) {
    var S = Art.cue(skinId);
    var len = 440;
    if (cueCtx !== g) { cueCtx = g; cueGrds = {}; }
    var cg = cueGrds[S.id];
    if (!cg) {
      var sg0 = g.createLinearGradient(0, -6, 0, 6);
      sg0.addColorStop(0, S.shaft); sg0.addColorStop(0.5, '#ffffff'); sg0.addColorStop(1, shade(S.shaft, 0.8));
      var bg0 = g.createLinearGradient(0, -8, 0, 8);
      if (S.gold) { bg0.addColorStop(0, '#fff1a8'); bg0.addColorStop(0.45, '#d4a017'); bg0.addColorStop(1, '#8a6400'); }
      else { bg0.addColorStop(0, shade(S.butt, 1.35)); bg0.addColorStop(0.5, S.butt); bg0.addColorStop(1, shade(S.butt, 0.6)); }
      cg = cueGrds[S.id] = [sg0, bg0];
    }
    g.save();
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.translate(x, y); g.rotate(ang + Math.PI);
    // shadow
    g.save(); g.translate(6, 9); g.globalAlpha *= 0.3; g.fillStyle = '#000';
    g.beginPath(); g.moveTo(gap, -3); g.lineTo(gap + len, -7); g.lineTo(gap + len, 7); g.lineTo(gap, 3); g.closePath(); g.fill();
    g.restore();
    // shaft (layered halo instead of expensive shadowBlur for neon glow cue)
    g.beginPath(); g.moveTo(gap + 10, -3.2); g.lineTo(gap + len * 0.55, -4.8); g.lineTo(gap + len * 0.55, 4.8); g.lineTo(gap + 10, 3.2); g.closePath();
    if (S.glow) {
      g.save(); g.globalAlpha *= 0.28; g.strokeStyle = S.glow; g.lineWidth = 10; g.lineJoin = 'round'; g.stroke(); g.restore();
    }
    g.fillStyle = cg[0]; g.fill();
    if (S.stripes) {
      g.save(); g.beginPath(); g.moveTo(gap + 10, -3.2); g.lineTo(gap + len * 0.55, -4.8); g.lineTo(gap + len * 0.55, 4.8); g.lineTo(gap + 10, 3.2); g.closePath(); g.clip();
      g.fillStyle = S.stripes;
      for (var s = gap + 20; s < gap + len * 0.55; s += 18) { g.beginPath(); g.moveTo(s, -6); g.lineTo(s + 8, -6); g.lineTo(s + 2, 6); g.lineTo(s - 6, 6); g.closePath(); g.fill(); }
      g.restore();
    }
    // butt
    var bx0 = gap + len * 0.55, bx1 = gap + len;
    g.fillStyle = cg[1];
    g.beginPath(); g.moveTo(bx0, -4.8); g.lineTo(bx1, -7.5); g.quadraticCurveTo(bx1 + 4, 0, bx1, 7.5); g.lineTo(bx0, 4.8); g.closePath(); g.fill();
    if (S.rainbow) {
      var cols = ['#ff4d6d', '#ff9f1c', '#ffe14d', '#3ddc84', '#3ec5ff', '#8a4dff'];
      for (var q = 0; q < cols.length; q++) {
        g.fillStyle = cols[q];
        var x0 = bx0 + (bx1 - bx0) * q / cols.length, x1 = bx0 + (bx1 - bx0) * (q + 1) / cols.length;
        var h0 = 4.8 + 2.7 * q / cols.length, h1 = 4.8 + 2.7 * (q + 1) / cols.length;
        g.beginPath(); g.moveTo(x0, -h0); g.lineTo(x1, -h1); g.lineTo(x1, h1); g.lineTo(x0, h0); g.closePath(); g.fill();
      }
    }
    if (S.flames) {
      g.fillStyle = '#ff7a00';
      for (var f = 0; f < 5; f++) {
        var fx = bx0 + 10 + f * 30;
        g.beginPath(); g.moveTo(fx, 5); g.quadraticCurveTo(fx + 10, -2, fx + 6, -7); g.quadraticCurveTo(fx + 18, 0, fx + 22, 6); g.closePath(); g.fill();
      }
    }
    // wrap
    g.fillStyle = S.wrap;
    g.fillRect(bx0 + 40, -5.8, 70, 11.6);
    g.fillStyle = 'rgba(255,255,255,0.18)';
    for (var w = bx0 + 42; w < bx0 + 110; w += 6) g.fillRect(w, -5.8, 2, 11.6);
    // bands
    g.fillStyle = S.band;
    g.fillRect(bx0 - 2, -5, 5, 10); g.fillRect(bx0 + 36, -5.6, 3, 11.2); g.fillRect(bx0 + 112, -6, 3, 12);
    // ferrule + tip
    g.fillStyle = '#fbfbf5'; g.fillRect(gap + 3, -3.1, 8, 6.2);
    g.fillStyle = '#2f7de0'; g.beginPath(); g.moveTo(gap, -2.9); g.lineTo(gap + 3.5, -3.1); g.lineTo(gap + 3.5, 3.1); g.lineTo(gap, 2.9); g.closePath(); g.fill();
    // shine
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(gap + 12, -1.8); g.lineTo(bx1 - 10, -4); g.stroke();
    g.restore();
  };

  /* ------------------------------------------------------------- avatars */
  // id: you | p2 | rex | coco | finn
  Art.drawAvatar = function (g, x, y, r, id, mood) {
    g.save();
    g.translate(x, y);
    var s = r / 40;
    g.scale(s, s);
    g.fillStyle = { you: '#3ec5ff', p2: '#ff5fa8', rex: '#ffd21f', coco: '#b98cff', finn: '#3ddc84' }[id] || '#ccc';
    circ(g, 0, 0, 40);
    g.save(); g.beginPath(); g.arc(0, 0, 38, 0, TAU); g.clip();
    if (id === 'rex') {
      g.fillStyle = '#c98a4b'; ell(g, 0, 10, 26, 28);
      g.fillStyle = '#7a4a22'; ell(g, -24, 2, 9, 20, 0.35); ell(g, 24, 2, 9, 20, -0.35);
      g.fillStyle = '#f3dcc0'; ell(g, 0, 22, 14, 11);
      eyes(g, -9, 5, 9, 5); g.fillStyle = '#222'; ell(g, 0, 16, 5, 4);
      mouth(g, 0, 24, mood);
      g.fillStyle = '#ff3b5c'; g.fillRect(-16, 32, 32, 6);
    } else if (id === 'coco') {
      g.fillStyle = '#6b6f7e';
      poly(g, [-26, -6, -20, -30, -6, -16]); poly(g, [26, -6, 20, -30, 6, -16]); ell(g, 0, 8, 27, 26);
      g.fillStyle = '#ffb3c7'; poly(g, [-3, 12, 3, 12, 0, 16]);
      g.fillStyle = '#111'; ell(g, -10, 3, 9, 6.5); ell(g, 10, 3, 9, 6.5); g.fillRect(-3, 1, 6, 2.5);
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.fillRect(-14, 0, 4, 2); g.fillRect(6, 0, 4, 2);
      g.strokeStyle = '#ddd'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(-14, 16); g.lineTo(-30, 13); g.moveTo(-14, 19); g.lineTo(-30, 21); g.moveTo(14, 16); g.lineTo(30, 13); g.moveTo(14, 19); g.lineTo(30, 21); g.stroke();
      mouth(g, 0, 20, mood);
    } else if (id === 'finn') {
      g.fillStyle = '#5b8fb9'; poly(g, [-4, -22, 8, -40, 14, -18]); ell(g, 0, 10, 30, 27);
      g.fillStyle = '#e8f4ff'; ell(g, 0, 20, 22, 14);
      eyes(g, -11, 2, 11, 2);
      g.fillStyle = '#fff'; g.strokeStyle = '#2b3a4a'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(-13, 18); g.quadraticCurveTo(0, 30, 13, 18); g.closePath(); g.fill(); g.stroke();
      g.beginPath();
      for (var t = -9; t <= 9; t += 6) { g.moveTo(t - 2, 19.5); g.lineTo(t, 23); g.lineTo(t + 2, 19.5); }
      g.stroke();
      g.fillStyle = '#3b6f99'; poly(g, [-30, 12, -38, 4, -36, 18]);
    } else {
      g.fillStyle = id === 'p2' ? '#8d5524' : '#f1c27d'; ell(g, 0, 8, 24, 26);
      g.fillStyle = id === 'p2' ? '#2b1608' : '#5a3212';
      g.beginPath(); g.ellipse(0, -10, 26, 16, 0, PI, 0); g.fill();
      if (id === 'you') {
        g.fillStyle = '#1e6bff'; g.beginPath(); g.ellipse(0, -12, 27, 15, 0, PI, 0); g.fill();
        g.fillRect(-4, -14, 36, 6);
        g.fillStyle = '#fff'; circ(g, 0, -18, 4);
      } else {
        g.fillStyle = '#2b1608'; circ(g, -22, 8, 8); circ(g, 22, 8, 8);
        g.fillStyle = '#ff3b8d';
        poly(g, [14, -20, 30, -28, 30, -12]); poly(g, [14, -20, -2, -28, -2, -12]); circ(g, 14, -20, 4);
      }
      eyes(g, -9, 6, 9, 6);
      g.fillStyle = 'rgba(255,120,120,0.45)'; circ(g, -15, 16, 4); circ(g, 15, 16, 4);
      mouth(g, 0, 20, mood);
    }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3;
    circ(g, 0, 0, 39, 1);
    g.restore();
  };
  function eyes(g, x1, y1, x2, y2) {
    g.fillStyle = '#fff'; ell(g, x1, y1, 6, 7); ell(g, x2, y2, 6, 7);
    g.fillStyle = '#1b1b22'; circ(g, x1 + 1, y1 + 1, 3.5); circ(g, x2 + 1, y2 + 1, 3.5);
    g.fillStyle = '#fff'; circ(g, x1 + 2, y1 - 1, 1.3); circ(g, x2 + 2, y2 - 1, 1.3);
  }
  function mouth(g, x, y, mood) {
    g.strokeStyle = '#3a1a10'; g.lineWidth = 2.5; g.lineCap = 'round';
    g.beginPath();
    if (mood === 'sad') g.arc(x, y + 6, 6, 1.15 * PI, 1.85 * PI);
    else if (mood === 'wow') {
      g.fillStyle = '#3a1a10'; g.moveTo(x - 9, y - 2); g.quadraticCurveTo(x, y + 16, x + 9, y - 2); g.closePath(); g.fill();
      g.fillStyle = '#ff6b8a'; ell(g, x, y + 5, 4.5, 2.5);
      return;
    } else g.arc(x, y - 2, 7, 0.15 * PI, 0.85 * PI);
    g.stroke();
  }

  // Small flat ball icon (HUD, tray previews) — cached per ball number.
  Art.drawMiniBall = function (g, x, y, r, n, alpha) {
    var c = miniCache[n];
    if (!c) {
      var s = 48, hc = 24, rr = 22;
      c = document.createElement('canvas'); c.width = s; c.height = s;
      var mg = c.getContext('2d'), col = BALL_HEX[n];
      mg.fillStyle = n > 8 ? '#fbf8ee' : col;
      mg.beginPath(); mg.arc(hc, hc, rr, 0, 6.2832); mg.fill();
      if (n > 8) {
        mg.save(); mg.beginPath(); mg.arc(hc, hc, rr, 0, 6.2832); mg.clip();
        mg.fillStyle = col; mg.fillRect(hc - rr, hc - rr * 0.56, rr * 2, rr * 1.12); mg.restore();
      }
      if (n > 0) {
        mg.fillStyle = '#fbf8ee'; mg.beginPath(); mg.arc(hc, hc, rr * 0.52, 0, 6.2832); mg.fill();
        mg.fillStyle = '#111'; mg.font = '700 ' + Math.round(rr * (n > 9 ? 0.72 : 0.85)) + 'px ' + Art.font;
        mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.fillText(String(n), hc, hc + rr * 0.06);
      }
      var hl = mg.createRadialGradient(hc - rr * 0.4, hc - rr * 0.45, 0, hc, hc, rr);
      hl.addColorStop(0, 'rgba(255,255,255,0.55)'); hl.addColorStop(0.35, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,0,0,0.35)');
      mg.fillStyle = hl; mg.beginPath(); mg.arc(hc, hc, rr, 0, 6.2832); mg.fill();
      miniCache[n] = c;
    }
    var a0 = g.globalAlpha;
    if (alpha != null && alpha < 1) g.globalAlpha = a0 * alpha;
    var sr = r * (24 / 22);
    g.drawImage(c, x - sr, y - sr, sr * 2, sr * 2);
    if (alpha != null && alpha < 1) g.globalAlpha = a0;
  };

  Art.font = "'Fredoka', 'Segoe UI Rounded', 'Segoe UI', 'Trebuchet MS', sans-serif";
  root.PoolArt = Art;
})(window);

/* ركلة البطولة — the drawing: a light 2D stadium seen from behind the ball (a simple
 * perspective projection on a plain canvas, no WebGL), the goal and its net, the wall, the
 * keeper, the golden rings, the ball and the aim. Exposes FK.art. */
(function (root) {
  'use strict';
  var FK = root.FK, A = FK.art = {};
  var W = A.W = 1280, H = A.H = 720, TAU = Math.PI * 2;
  var GW = FK.GW, GH = FK.GH, R = FK.R;

  /* ------------------------------------------------------------ the camera */
  // A camera that looks straight down the pitch towards the goal (no turn), lifted 1.3 m.
  A.camFor = function (spot) { return { x: spot.x * 0.85, y: 1.3, z: spot.z - 5.5, f: 1500, hx: W / 2, hy: 292 }; };
  A.P = function (cam, x, y, z) {
    var d = z - cam.z;
    if (d < 0.25) return null;
    var s = cam.f / d;
    return { x: cam.hx + (x - cam.x) * s, y: cam.hy - (y - cam.y) * s, s: s };
  };
  // The point on the goal's plane under a screen point (for the mouse aim).
  A.onGoal = function (cam, sx, sy) {
    var d = -cam.z;
    return { x: cam.x + (sx - cam.hx) * d / cam.f, y: cam.y - (sy - cam.hy) * d / cam.f };
  };
  function line(c, cam, a, b, w) {
    var p = A.P(cam, a[0], a[1], a[2]), q = A.P(cam, b[0], b[1], b[2]);
    if (!p || !q) return;
    if (w) c.lineWidth = Math.max(1, w * (p.s + q.s) / 2);
    c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
  }
  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

  /* ------------------------------------------------------------ the stands (drawn once) */
  var standCache = {};
  function standPic(si) {
    if (standCache[si]) return standCache[si];
    var S = FK.STADIUMS[si], cv = document.createElement('canvas'), w = 1400, h = 260, c = cv.getContext('2d'), rand = FK.rng(si * 97 + 5);
    cv.width = w; cv.height = h;
    c.fillStyle = S.night ? '#1b1d3a' : '#3d4a6b'; c.fillRect(0, 0, w, h);
    for (var row = 0; row < 9; row++) {
      var y = 14 + row * 27;
      c.fillStyle = row % 2 ? (S.night ? '#22264a' : '#46557a') : (S.night ? '#262a52' : '#4d5d84');
      c.fillRect(0, y - 6, w, 27);
      for (var x = 8 + (row % 2) * 9; x < w; x += 18) {
        if (rand() < 0.1) continue;
        var col = S.crowd[Math.floor(rand() * S.crowd.length)];
        c.fillStyle = ['#f3c99b', '#d9a06b', '#a86b3c', '#6b4226'][Math.floor(rand() * 4)];
        c.beginPath(); c.arc(x, y + 1, 5.5, 0, TAU); c.fill();
        c.fillStyle = col; rr(c, x - 7, y + 6, 14, 12, 5); c.fill();
      }
    }
    standCache[si] = cv;
    return cv;
  }
  var boardCache = null;
  function boardPic() {
    if (boardCache) return boardCache;
    var cv = document.createElement('canvas'), c = cv.getContext('2d'), w = 1600, h = 60;
    cv.width = w; cv.height = h;
    var cols = ['#ff5d5d', '#3da9ff', '#ffd23f', '#5fd35a', '#a66cf0', '#ff8fd0'], words = ['ركلة البطولة', 'العب بنظافة', 'أهداف!', 'فريقنا ⚽', 'مدرستي', 'هيّا!'];
    for (var i = 0; i < 8; i++) {
      c.fillStyle = cols[i % cols.length]; c.fillRect(i * 200, 0, 200, h);
      c.fillStyle = '#fff'; c.font = '700 30px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(words[i % words.length], i * 200 + 100, h / 2 + 2);
    }
    boardCache = cv;
    return cv;
  }

  /* ------------------------------------------------------------ the scene */
  // t: seconds; cheer 0..1 makes the crowd jump; wind sets the flags.
  A.scene = function (c, cam, si, t, cheer, wind) {
    var S = FK.STADIUMS[si];
    var sky = c.createLinearGradient(0, 0, 0, cam.hy);
    sky.addColorStop(0, S.sky[0]); sky.addColorStop(1, S.sky[1]);
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    if (S.night) {
      c.fillStyle = '#ffffffaa';
      for (var i = 0; i < 40; i++) { var sx = (i * 197) % W, sy = (i * 71) % 150; c.fillRect(sx, sy, 2, 2); }
    }
    // the stand behind the goal: a sloped wall from z 14 to z 30, up to 10 m
    var a = A.P(cam, -46, 0.9, 14), b = A.P(cam, 46, 13, 32);
    if (a && b) {
      var jump = cheer > 0 ? Math.abs(Math.sin(t * 16)) * 6 * cheer : 0;
      c.drawImage(standPic(si), a.x, b.y - jump, b.x - a.x, a.y - b.y + jump);
      // the roof and the floodlights
      c.fillStyle = S.night ? '#0f1130' : '#2b3550'; c.fillRect(a.x, b.y - 18, b.x - a.x, 20);
      for (var k = -1; k <= 1; k += 2) {
        var m = A.P(cam, k * 30, 17, 32);
        if (!m) continue;
        c.fillStyle = '#5a6380'; c.fillRect(m.x - 3, m.y, 6, b.y - m.y);
        c.fillStyle = S.night ? '#fffbe0' : '#e8ecf5'; rr(c, m.x - 26, m.y - 18, 52, 22, 5); c.fill();
        if (S.night) { var g = c.createRadialGradient(m.x, m.y - 7, 4, m.x, m.y - 7, 90); g.addColorStop(0, '#fffbe0aa'); g.addColorStop(1, '#fffbe000'); c.fillStyle = g; c.fillRect(m.x - 90, m.y - 97, 180, 180); }
      }
      // flags on the roof show the wind
      for (var f = -3; f <= 3; f++) {
        var fp = A.P(cam, f * 12, 13.6, 31);
        if (!fp) continue;
        var flap = Math.sin(t * 8 + f) * 3, len = 16 + Math.min(18, Math.abs(wind) * 5), dir = wind < 0 ? -1 : 1;
        c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.beginPath(); c.moveTo(fp.x, b.y - 18); c.lineTo(fp.x, fp.y - 22); c.stroke();
        c.fillStyle = S.crowd[(f + 3) % S.crowd.length];
        c.beginPath(); c.moveTo(fp.x, fp.y - 22); c.lineTo(fp.x + dir * len, fp.y - 16 + flap); c.lineTo(fp.x, fp.y - 10); c.closePath(); c.fill();
      }
    }
    // the grass, in mowing stripes
    var horizon = A.P(cam, 0, 0, 14);
    var top = horizon ? horizon.y : cam.hy;
    c.fillStyle = S.grass[0]; c.fillRect(0, top, W, H - top);
    c.fillStyle = S.grass[1];
    for (var z = 14; z > cam.z + 0.3; z -= 3) {
      if (Math.round(z / 3) % 2) continue;
      var p1 = A.P(cam, 0, 0, z), p2 = A.P(cam, 0, 0, Math.max(cam.z + 0.3, z - 3));
      if (p1 && p2) c.fillRect(0, p1.y, W, Math.min(H, p2.y) - p1.y);
    }
    // the boards behind the goal
    var q1 = A.P(cam, -24, 0.9, 6), q2 = A.P(cam, 24, 0, 6);
    if (q1 && q2) c.drawImage(boardPic(), q1.x, q1.y, q2.x - q1.x, q2.y - q1.y);
    // the lines: goal line, goal area, the box and its arc, the spot
    c.strokeStyle = '#ffffffd8';
    line(c, cam, [-30, 0, 0], [30, 0, 0], 0.1);
    line(c, cam, [-9.16, 0, 0], [-9.16, 0, -5.5], 0.1); line(c, cam, [9.16, 0, 0], [9.16, 0, -5.5], 0.1); line(c, cam, [-9.16, 0, -5.5], [9.16, 0, -5.5], 0.1);
    line(c, cam, [-20.16, 0, 0], [-20.16, 0, -16.5], 0.1); line(c, cam, [20.16, 0, 0], [20.16, 0, -16.5], 0.1); line(c, cam, [-20.16, 0, -16.5], [20.16, 0, -16.5], 0.1);
    c.beginPath();
    var started = false;
    for (var ang = -0.93; ang <= 0.931; ang += 0.0775) {
      var ap = A.P(cam, Math.sin(ang) * 9.15, 0, -11 - Math.cos(ang) * 9.15);
      if (!ap) { started = false; continue; }
      if (!started) { c.moveTo(ap.x, ap.y); started = true; } else c.lineTo(ap.x, ap.y);
      c.lineWidth = Math.max(1, 0.1 * ap.s);
    }
    c.stroke();
    var spot = A.P(cam, 0, 0, -11);
    if (spot) { c.fillStyle = '#ffffffd8'; c.beginPath(); c.ellipse(spot.x, spot.y, 0.12 * spot.s, 0.05 * spot.s, 0, 0, TAU); c.fill(); }
  };

  /* ------------------------------------------------------------ the goal */
  var DEPTH = 1.8, BACK_H = 1.9;
  // bulge: {x, y, k} where the ball hit the net, k 0..1
  A.netBack = function (c, cam, bulge) {
    c.save();
    c.strokeStyle = '#ffffffa0'; c.lineWidth = 1;
    var bz = function (x, y) { if (!bulge || bulge.k <= 0) return DEPTH; var d = Math.hypot(x - bulge.x, (y - bulge.y) * 1.3); return DEPTH + Math.max(0, 1 - d / 1.8) * 0.9 * bulge.k; };
    var p, q, i, x, y;
    // back net: verticals and horizontals
    for (i = 0; i <= 24; i++) {
      x = -GW + (2 * GW) * i / 24;
      c.beginPath();
      for (var j = 0; j <= 8; j++) { y = BACK_H * j / 8; p = A.P(cam, x, y, bz(x, y)); if (!p) continue; if (j === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }
      c.stroke();
    }
    for (j = 0; j <= 8; j++) {
      y = BACK_H * j / 8;
      c.beginPath();
      for (i = 0; i <= 24; i++) { x = -GW + (2 * GW) * i / 24; p = A.P(cam, x, y, bz(x, y)); if (!p) continue; if (i === 0) c.moveTo(p.x, p.y); else c.lineTo(p.x, p.y); }
      c.stroke();
    }
    // the roof and the sides
    for (i = 0; i <= 24; i += 2) { x = -GW + (2 * GW) * i / 24; line(c, cam, [x, GH, 0], [x, BACK_H, DEPTH]); }
    for (var s = -1; s <= 1; s += 2) {
      for (j = 0; j <= 6; j++) { var f = j / 6; line(c, cam, [s * GW, GH + (BACK_H - GH) * f, DEPTH * f], [s * GW, 0, DEPTH * f]); }
      for (j = 0; j <= 6; j++) { y = GH * j / 6; line(c, cam, [s * GW, y, 0], [s * GW, Math.min(y, BACK_H), DEPTH]); }
    }
    c.strokeStyle = '#d8dde8'; c.lineWidth = 3;
    line(c, cam, [-GW, BACK_H, DEPTH], [GW, BACK_H, DEPTH], 0.06);
    line(c, cam, [-GW, 0, DEPTH], [-GW, BACK_H, DEPTH], 0.06); line(c, cam, [GW, 0, DEPTH], [GW, BACK_H, DEPTH], 0.06);
    c.restore();
  };
  A.frame = function (c, cam, shake) {
    c.save();
    c.lineCap = 'round';
    var dx = shake || 0;
    c.strokeStyle = '#00000040';
    line(c, cam, [-GW, 0, 0.05], [GW, 0, 0.05], 0.12);
    c.strokeStyle = '#ffffff';
    var l = A.P(cam, -GW + dx, 0, 0), lt = A.P(cam, -GW + dx, GH, 0), rt = A.P(cam, GW + dx, GH, 0), r = A.P(cam, GW + dx, 0, 0);
    if (l && lt && rt && r) {
      c.lineWidth = Math.max(3, 0.12 * l.s);
      c.beginPath(); c.moveTo(l.x, l.y); c.lineTo(lt.x, lt.y); c.lineTo(rt.x, rt.y); c.lineTo(r.x, r.y); c.stroke();
      c.strokeStyle = '#c9d0de'; c.lineWidth = Math.max(1, 0.03 * l.s);
      c.beginPath(); c.moveTo(l.x + 0.04 * l.s, l.y); c.lineTo(lt.x + 0.04 * l.s, lt.y + 0.04 * l.s); c.lineTo(rt.x - 0.04 * l.s, rt.y + 0.04 * l.s); c.lineTo(r.x - 0.04 * l.s, r.y); c.stroke();
    }
    c.restore();
  };

  /* ------------------------------------------------------------ rings, aim and guide */
  A.ring = function (c, cam, tg, t, glow) {
    var p = A.P(cam, tg.x, tg.y, -0.06);
    if (!p) return;
    var r = 0.42 * p.s, pulse = 1 + Math.sin(t * 5 + tg.x) * 0.06;
    c.save();
    c.translate(p.x, p.y); c.scale(pulse, pulse);
    c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(3, 0.13 * p.s); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.strokeStyle = glow ? '#fff27a' : '#ffd23f'; c.lineWidth = Math.max(2, 0.09 * p.s); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.fillStyle = '#ffd23f30'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.fillStyle = '#fff'; c.font = '700 ' + Math.round(Math.max(12, 0.3 * p.s)) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.lineWidth = 3; c.strokeStyle = '#1c1a3a'; c.strokeText('\u2066+1\u2069', 0, 1); c.fillText('\u2066+1\u2069', 0, 1);
    c.restore();
  };
  A.reticle = function (c, cam, x, y, t, color) {
    var p = A.P(cam, x, y, 0);
    if (!p) return;
    var r = Math.max(12, 0.32 * p.s), spin = t * 1.6;
    c.save();
    c.translate(p.x, p.y);
    c.strokeStyle = '#1c1a3a'; c.lineWidth = 6; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.strokeStyle = color || '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.rotate(spin);
    for (var i = 0; i < 4; i++) {
      c.rotate(TAU / 4);
      c.strokeStyle = '#1c1a3a'; c.lineWidth = 6; c.beginPath(); c.moveTo(r + 3, 0); c.lineTo(r + 12, 0); c.stroke();
      c.strokeStyle = color || '#fff'; c.lineWidth = 3; c.beginPath(); c.moveTo(r + 3, 0); c.lineTo(r + 12, 0); c.stroke();
    }
    c.fillStyle = color || '#fff'; c.beginPath(); c.arc(0, 0, 3, 0, TAU); c.fill();
    c.restore();
  };
  A.guide = function (c, cam, pts, color) {
    c.save();
    for (var i = 1; i < pts.length; i++) {
      var p = A.P(cam, pts[i].x, pts[i].y, pts[i].z);
      if (!p) continue;
      var r = Math.max(2.5, 0.07 * p.s);
      c.globalAlpha = 1 - i / (pts.length + 2);
      c.fillStyle = '#1c1a3a'; c.beginPath(); c.arc(p.x, p.y, r + 2, 0, TAU); c.fill();
      c.fillStyle = color || '#fff'; c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.fill();
    }
    c.restore();
  };

  /* ------------------------------------------------------------ people */
  var SKIN = ['#f3c99b', '#d9a06b', '#a86b3c', '#8a5a33', '#f0b98a'];
  // one defender in the wall, facing us; crouch 0..1 before the kick, lift in metres
  A.defender = function (c, cam, x, z, lift, crouch, shirt, i, t, hit) {
    var feet = A.P(cam, x, lift, z);
    if (!feet) return;
    var s = feet.s, h = (1.75 - crouch * 0.12) * s, w = 0.5 * s, wob = hit ? Math.sin(t * 30) * 0.06 * s : 0;
    c.save();
    c.translate(feet.x + wob, feet.y);
    // shadow on the grass
    var g = A.P(cam, x, 0, z);
    if (g) { c.fillStyle = '#0000002a'; c.beginPath(); c.ellipse(0, g.y - feet.y, w * 0.6, w * 0.16, 0, 0, TAU); c.fill(); }
    // legs and socks
    c.fillStyle = SKIN[i % SKIN.length];
    c.fillRect(-w * 0.32, -h * 0.42, w * 0.22, h * 0.42); c.fillRect(w * 0.1, -h * 0.42, w * 0.22, h * 0.42);
    c.fillStyle = '#ffffff'; c.fillRect(-w * 0.33, -h * 0.2, w * 0.24, h * 0.2); c.fillRect(w * 0.09, -h * 0.2, w * 0.24, h * 0.2);
    c.fillStyle = '#1c1a3a'; c.fillRect(-w * 0.36, -h * 0.04, w * 0.3, h * 0.04); c.fillRect(w * 0.06, -h * 0.04, w * 0.3, h * 0.04);
    // shorts and shirt
    c.fillStyle = '#1c1a3a'; rr(c, -w * 0.42, -h * 0.55, w * 0.84, h * 0.17, w * 0.08); c.fill();
    c.fillStyle = shirt; rr(c, -w * 0.5, -h * 0.86, w, h * 0.34, w * 0.16); c.fill();
    c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1, s * 0.025); c.stroke();
    // arms crossed in front
    c.fillStyle = SKIN[(i + 2) % SKIN.length];
    rr(c, -w * 0.46, -h * 0.62, w * 0.92, h * 0.07, h * 0.035); c.fill();
    // head
    c.fillStyle = SKIN[i % SKIN.length];
    c.beginPath(); c.arc(0, -h * 0.93, w * 0.3, 0, TAU); c.fill();
    c.fillStyle = ['#2b1d12', '#5a3a1e', '#1c1a3a', '#8a4b1c'][i % 4];
    c.beginPath(); c.arc(0, -h * 0.96, w * 0.3, Math.PI * 1.05, Math.PI * 1.95); c.fill();
    c.fillStyle = '#1c1a3a';
    var eye = Math.max(1, w * 0.045);
    c.beginPath(); c.arc(-w * 0.1, -h * 0.93, eye, 0, TAU); c.arc(w * 0.1, -h * 0.93, eye, 0, TAU); c.fill();
    if (hit) { c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1, w * 0.04); c.beginPath(); c.arc(0, -h * 0.88, w * 0.08, 0, TAU); c.stroke(); }
    c.restore();
  };
  // the keeper faces us; lean -1..1 is his dive
  A.keeper = function (c, cam, x, lean, t, ready, glove) {
    var feet = A.P(cam, x, 0, FK.KEEPER_Z);
    if (!feet) return;
    var s = feet.s, h = 1.85 * s, w = 0.6 * s, bob = ready ? Math.sin(t * 7) * 0.02 * s : 0;
    c.save();
    c.fillStyle = '#0000002a'; c.beginPath(); c.ellipse(feet.x, feet.y, w * 0.7, w * 0.18, 0, 0, TAU); c.fill();
    c.translate(feet.x, feet.y + bob);
    c.rotate(lean * 0.9);
    c.translate(0, -Math.abs(lean) * 0.25 * s);
    // legs
    c.fillStyle = '#1c1a3a';
    c.fillRect(-w * 0.32, -h * 0.45, w * 0.24, h * 0.45); c.fillRect(w * 0.08, -h * 0.45, w * 0.24, h * 0.45);
    c.fillStyle = '#ff9f1c'; c.fillRect(-w * 0.33, -h * 0.2, w * 0.26, h * 0.17); c.fillRect(w * 0.07, -h * 0.2, w * 0.26, h * 0.17);
    // body
    c.fillStyle = '#c6f432'; rr(c, -w * 0.5, -h * 0.84, w, h * 0.42, w * 0.18); c.fill();
    c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1, s * 0.03); c.stroke();
    c.fillStyle = '#1c1a3a'; c.font = '700 ' + Math.round(w * 0.42) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('1', 0, -h * 0.63);
    // arms up and out, with big gloves
    var reach = 0.55 + Math.abs(lean) * 0.25;
    for (var k = -1; k <= 1; k += 2) {
      var ax = k * w * 0.48, ay = -h * 0.78, ex = k * w * (0.55 + reach * 0.8), ey = -h * (0.95 + reach * 0.12);
      c.strokeStyle = '#c6f432'; c.lineWidth = w * 0.2; c.lineCap = 'round';
      c.beginPath(); c.moveTo(ax, ay); c.lineTo(ex, ey); c.stroke();
      c.fillStyle = glove || '#ffffff'; c.beginPath(); c.arc(ex, ey, w * 0.17, 0, TAU); c.fill();
      c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1, s * 0.025); c.stroke();
    }
    // head
    c.fillStyle = '#d9a06b'; c.beginPath(); c.arc(0, -h * 0.93, w * 0.25, 0, TAU); c.fill();
    c.fillStyle = '#1c1a3a'; c.beginPath(); c.arc(0, -h * 0.97, w * 0.25, Math.PI, TAU); c.fill();
    var e = Math.max(1, w * 0.04);
    c.beginPath(); c.arc(-w * 0.09, -h * 0.92, e, 0, TAU); c.arc(w * 0.09, -h * 0.92, e, 0, TAU); c.fill();
    c.restore();
  };
  // the kicker from behind, to the left of the ball; wind 0..1 leans back, swing 0..1 kicks
  A.kicker = function (c, cam, bx, bz, shirt, wind, swing, num) {
    var x = bx - 0.85 - (1 - swing) * 0.25 + swing * 0.35, z = bz - 0.75 + swing * 0.5;
    var d = z - cam.z, feet = A.P(cam, x, 0, z);
    if (!feet || d < 2.4) return;
    var s = feet.s, h = 1.4 * s, w = 0.5 * s;
    c.save();
    c.globalAlpha = Math.min(1, (d - 2.4) / 1.2);
    c.translate(feet.x, feet.y);
    c.rotate(-wind * 0.12 + swing * 0.18);
    c.fillStyle = '#f0b98a';
    c.fillRect(-w * 0.3, -h * 0.42, w * 0.2, h * 0.42);
    c.save(); c.translate(w * 0.2, -h * 0.42); c.rotate(-0.4 + swing * 1.2 - wind * 0.5);
    c.fillRect(-w * 0.1, 0, w * 0.2, h * 0.42); c.fillStyle = '#1c1a3a'; c.fillRect(-w * 0.13, h * 0.38, w * 0.3, h * 0.06);
    c.restore();
    c.fillStyle = '#1c1a3a'; c.fillRect(-w * 0.32, -h * 0.03, w * 0.26, h * 0.06);
    c.fillStyle = '#ffffff'; rr(c, -w * 0.42, -h * 0.55, w * 0.84, h * 0.17, w * 0.08); c.fill();
    c.fillStyle = shirt; rr(c, -w * 0.5, -h * 0.88, w, h * 0.36, w * 0.18); c.fill();
    c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1, s * 0.03); c.stroke();
    c.fillStyle = '#ffffff'; c.font = '700 ' + Math.round(w * 0.46) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(num || '10', 0, -h * 0.7);
    c.fillStyle = '#f0b98a';
    c.fillRect(-w * 0.62, -h * 0.85, w * 0.14, h * 0.3); c.fillRect(w * 0.48, -h * 0.85, w * 0.14, h * 0.3);
    c.fillStyle = '#3a2614'; c.beginPath(); c.arc(0, -h * 0.97, w * 0.27, 0, TAU); c.fill();
    c.restore();
  };

  /* ------------------------------------------------------------ the ball */
  A.ballLook = function (id) {
    return { classic: ['#ffffff', '#1c1a3a'], sun: ['#ffd23f', '#ff7a1a'], galaxy: ['#5b4bb7', '#fff27a'], fire: ['#ff5d2e', '#ffd23f'], rainbow: ['#ff5d9e', '#3da9ff'] }[id] || ['#ffffff', '#1c1a3a'];
  };
  A.ball = function (c, x, y, r, rot, id, t) {
    var look = A.ballLook(id);
    c.save();
    c.translate(x, y);
    c.beginPath(); c.arc(0, 0, r, 0, TAU);
    if (id === 'rainbow') {
      var g = c.createConicGradient ? c.createConicGradient(rot, 0, 0) : null;
      if (g) { ['#ff5d5d', '#ffd23f', '#5fd35a', '#3da9ff', '#a66cf0', '#ff5d5d'].forEach(function (col, i) { g.addColorStop(i / 5, col); }); c.fillStyle = g; }
      else c.fillStyle = look[0];
    } else c.fillStyle = look[0];
    c.fill();
    c.clip();
    c.rotate(rot);
    c.fillStyle = look[1];
    var pr = r * 0.34;
    for (var i = 0; i < 6; i++) {
      var a = i === 0 ? 0 : (i - 1) * TAU / 5, d = i === 0 ? 0 : r * 0.78;
      c.beginPath();
      for (var k = 0; k < 5; k++) { var b = a + k * TAU / 5 + 0.3; c.lineTo(Math.cos(a) * d + Math.cos(b) * pr, Math.sin(a) * d + Math.sin(b) * pr); }
      c.closePath(); c.fill();
    }
    if (id === 'galaxy') { c.fillStyle = '#fff'; for (var s = 0; s < 5; s++) c.fillRect(Math.cos(s * 2.1 + t) * r * 0.5, Math.sin(s * 1.7) * r * 0.5, 2, 2); }
    c.restore();
    c.save();
    c.translate(x, y);
    var sh = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
    sh.addColorStop(0, '#ffffff66'); sh.addColorStop(0.6, '#ffffff00'); sh.addColorStop(1, '#00000044');
    c.fillStyle = sh; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1.5, r * 0.1); c.stroke();
    c.restore();
  };
  A.trailColor = function (id) { return { fire: '#ff7a1a', sun: '#ffd23f', galaxy: '#b9a8ff', rainbow: '#ff8fd0' }[id] || '#ffffff'; };
})(typeof window !== 'undefined' ? window : this);

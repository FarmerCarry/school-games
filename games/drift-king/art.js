/* ملك الانزلاق — drawing: the sky with clouds and floating islands, the road in isometric view,
 * coins, gems, boost arrows and ramps, the zone gates, the toy cars (each made of boxes, so it
 * turns and tumbles in 3D), the ghost of the best run and the sparks. Reads the run, never changes it. */
(function () {
  'use strict';
  var DK = window.DK, PI = Math.PI, TAU = PI * 2, cos = Math.cos, sin = Math.sin, abs = Math.abs, max = Math.max, min = Math.min;
  var A = DK.art = {};
  var W = A.W = 1280, H = A.H = 720, S = 40, CI = 0.866, SI = 0.5;
  A.S = S;
  // camera: world point drawn at (cx, cy) on screen
  var cam = { x: 0, y: 0, z: 0, sx: W / 2, sy: H * 0.62 };
  A.cam = cam;
  function P(x, y, z) { return [cam.sx + ((x - cam.x) - (y - cam.y)) * CI * S, cam.sy + ((x - cam.x) + (y - cam.y)) * SI * S - ((z || 0) - cam.z) * S * 1.15]; }
  A.P = P;
  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16 & 255, g = n >> 8 & 255, b = n & 255;
    if (k < 0) { r *= 1 + k; g *= 1 + k; b *= 1 + k; } else { r += (255 - r) * k; g += (255 - g) * k; b += (255 - b) * k; }
    return 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';
  }
  A.shade = shade;
  function quad(g, a, b, c, d, fill, stroke) {
    g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.lineTo(c[0], c[1]); g.lineTo(d[0], d[1]); g.closePath();
    g.fillStyle = fill; g.fill();
    if (stroke) { g.strokeStyle = stroke; g.stroke(); }
  }

  /* ------------------------------------------------------------ sky */
  var CLOUDS = [], ISLES = [];
  for (var i = 0; i < 9; i++) CLOUDS.push({ x: Math.random() * 1600, y: Math.random() * 720, s: 0.6 + Math.random() * 0.9, k: 0.15 + Math.random() * 0.25 });
  for (i = 0; i < 4; i++) ISLES.push({ x: Math.random() * 1600, y: 200 + Math.random() * 500, s: 0.6 + Math.random() * 0.6, k: 0.35 + Math.random() * 0.2 });
  A.sky = function (g, zone, blend, nextZone, t) {
    var a = DK.zoneLook(zone), b = DK.zoneLook(nextZone == null ? zone : nextZone);
    var grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, a.sky[0]); grd.addColorStop(1, a.sky[1]);
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    if (blend > 0) {
      g.globalAlpha = blend;
      var g2 = g.createLinearGradient(0, 0, 0, H); g2.addColorStop(0, b.sky[0]); g2.addColorStop(1, b.sky[1]);
      g.fillStyle = g2; g.fillRect(0, 0, W, H); g.globalAlpha = 1;
    }
    var night = zone % DK.ZONES.length === 2 || zone % DK.ZONES.length === 4;
    if (night) {
      g.fillStyle = '#ffffff';
      for (var s = 0; s < 60; s++) { var sx = (s * 197 + 31) % W, sy = (s * 113 + 17) % H, tw = 0.5 + 0.5 * sin(t * 2 + s); g.globalAlpha = 0.3 + 0.6 * tw; g.fillRect(sx, sy, 2, 2); }
      g.globalAlpha = 1;
    } else {
      // the sun
      g.fillStyle = 'rgba(255,240,160,0.35)'; g.beginPath(); g.arc(1080, 120, 90, 0, TAU); g.fill();
      g.fillStyle = '#fff4b0'; g.beginPath(); g.arc(1080, 120, 58, 0, TAU); g.fill();
    }
    // parallax clouds and floating islands drift with the camera
    var ox = (cam.x - cam.y) * CI * S, oy = (cam.x + cam.y) * SI * S;
    for (i = 0; i < ISLES.length; i++) {
      var it = ISLES[i], x = ((it.x - ox * it.k) % 1600 + 1600) % 1600 - 160, y = ((it.y - oy * it.k) % 900 + 900) % 900 - 90;
      isle(g, x, y, it.s, night);
    }
    for (i = 0; i < CLOUDS.length; i++) {
      var c = CLOUDS[i]; x = ((c.x - ox * c.k) % 1600 + 1600) % 1600 - 160; y = ((c.y - oy * c.k) % 900 + 900) % 900 - 90;
      cloud(g, x, y, c.s, night);
    }
  };
  function cloud(g, x, y, s, night) {
    g.fillStyle = night ? 'rgba(160,170,255,0.25)' : 'rgba(255,255,255,0.85)';
    g.beginPath();
    g.arc(x, y, 34 * s, 0, TAU); g.arc(x + 40 * s, y - 14 * s, 42 * s, 0, TAU); g.arc(x + 86 * s, y, 32 * s, 0, TAU); g.arc(x + 44 * s, y + 12 * s, 36 * s, 0, TAU);
    g.fill();
  }
  function isle(g, x, y, s, night) {
    g.fillStyle = night ? '#5a4fb0' : '#ff8fb8';
    g.beginPath(); g.moveTo(x - 46 * s, y); g.lineTo(x + 46 * s, y); g.lineTo(x, y + 60 * s); g.closePath(); g.fill();
    g.fillStyle = night ? '#8f86ff' : '#ffe9f2';
    g.beginPath(); g.ellipse(x, y, 48 * s, 13 * s, 0, 0, TAU); g.fill();
    g.fillStyle = '#7a4a2a'; g.fillRect(x - 3 * s, y - 26 * s, 6 * s, 22 * s);
    g.fillStyle = night ? '#6bd6ff' : '#5fd35a'; g.beginPath(); g.arc(x, y - 30 * s, 14 * s, 0, TAU); g.fill();
  }

  /* ------------------------------------------------------------ road */
  var TH = 0.9; // slab thickness
  function rect(seg, s0, s1) {
    // the four corners of a piece of a segment between along-distances s0..s1
    var hw = seg.w / 2, dx = DK.DX[seg.dir], dy = DK.DY[seg.dir], lx = DK.LX[seg.dir], ly = DK.LY[seg.dir];
    function pt(s, l) { return [seg.sx + dx * s + lx * l, seg.sy + dy * s + ly * l]; }
    return [pt(s0, hw), pt(s1, hw), pt(s1, -hw), pt(s0, -hw)];
  }
  function slab(g, c, look, stripe, t) {
    // c: 4 world corners. Sides facing the viewer (+x or +y outward) are drawn, then the top.
    var top = c.map(function (p) { return P(p[0], p[1], 0); }), bot = c.map(function (p) { return P(p[0], p[1], -TH); });
    for (var i = 0; i < 4; i++) {
      var a = c[i], b = c[(i + 1) % 4], nx = b[1] - a[1], ny = -(b[0] - a[0]);
      // outward normal: the polygon winds one way, so test against the centre
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2, cx = (c[0][0] + c[2][0]) / 2, cy = (c[0][1] + c[2][1]) / 2;
      if ((mx - cx) * nx + (my - cy) * ny < 0) { nx = -nx; ny = -ny; }
      if (nx + ny <= 0.01) continue;
      quad(g, top[i], top[(i + 1) % 4], bot[(i + 1) % 4], bot[i], nx > ny ? look.side : shade(look.side, -0.18));
      // the scalloped icing along the top edge
      g.strokeStyle = look.edge; g.lineWidth = 4; g.setLineDash([10, 9]);
      g.beginPath(); g.moveTo(top[i][0], top[i][1] + 2); g.lineTo(top[(i + 1) % 4][0], top[(i + 1) % 4][1] + 2); g.stroke(); g.setLineDash([]);
    }
    quad(g, top[0], top[1], top[2], top[3], stripe ? look.top2 : look.top);
  }
  A.road = function (g, road, carSeg, t) {
    // far to near: higher segment indices are further up the screen
    var segs = road.segs;
    for (var k = segs.length - 1; k >= 0; k--) {
      var seg = segs[k];
      if (seg.i > carSeg + 22 || seg.i < carSeg - 6) continue;
      var s0 = -seg.ext0, s1 = seg.len + seg.ext1;
      // Both road directions advance up-screen by SI * S per unit. Keep a
      // margin for the ramp, slab thickness and the largest camera shake.
      var sy = cam.sy + (seg.sx + seg.sy - cam.x - cam.y) * SI * S + cam.z * S * 1.15;
      if (sy - (s0 - seg.w / 2) * SI * S < -80 || sy - (s1 + seg.w / 2) * SI * S > H + 80) continue;
      var look = DK.zoneLook(seg.zone);
      if (seg.gap) {
        slab(g, rect(seg, seg.gap.b, s1), look, seg.i % 2, t);
        ramp(g, seg, look);
        slab(g, rect(seg, s0, seg.gap.a), look, seg.i % 2, t);
      } else slab(g, rect(seg, s0, s1), look, seg.i % 2, t);
    }
  };
  function ramp(g, seg, look) {
    var gp = seg.gap, c0 = rect(seg, gp.a - gp.ramp, gp.a);
    var p0 = P(c0[0][0], c0[0][1], 0), p1 = P(c0[1][0], c0[1][1], gp.h), p2 = P(c0[2][0], c0[2][1], gp.h), p3 = P(c0[3][0], c0[3][1], 0);
    quad(g, p0, p1, p2, p3, '#ffd23f', '#c98a00');
    g.strokeStyle = '#ff4f8f'; g.lineWidth = 3;
    for (var i = 1; i < 4; i++) { var f = i / 4; g.beginPath(); g.moveTo(p0[0] + (p1[0] - p0[0]) * f, p0[1] + (p1[1] - p0[1]) * f); g.lineTo(p3[0] + (p2[0] - p3[0]) * f, p3[1] + (p2[1] - p3[1]) * f); g.stroke(); }
  }

  /* ------------------------------------------------------------ items */
  A.item = function (g, it, road, t) {
    if (it.taken) return;
    var p = P(it.x, it.y, it.z || 0);
    if (p[0] < -160 || p[0] > W + 160 || p[1] < -160 || p[1] > H + 240) return;
    if (it.kind === 'coin') {
      var sq = abs(cos(t * 4 + it.t));
      var floor = P(it.x, it.y, 0);
      g.fillStyle = 'rgba(0,0,0,0.15)'; g.beginPath(); g.ellipse(floor[0], floor[1], 9, 4, 0, 0, TAU); g.fill();
      g.fillStyle = '#e8a400'; g.beginPath(); g.ellipse(p[0], p[1] - 8, 11 * sq + 2, 12, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffd640'; g.beginPath(); g.ellipse(p[0], p[1] - 8, 9 * sq + 1, 10, 0, 0, TAU); g.fill();
      g.fillStyle = '#fff7c8'; g.fillRect(p[0] - 1.5 * sq, p[1] - 14, 3 * sq, 8);
    } else if (it.kind === 'gem') {
      var b = sin(t * 3 + it.t) * 3;
      g.fillStyle = '#38f0ff'; g.strokeStyle = '#ffffff'; g.lineWidth = 2;
      g.beginPath(); g.moveTo(p[0], p[1] - 26 + b); g.lineTo(p[0] + 11, p[1] - 14 + b); g.lineTo(p[0], p[1] + b); g.lineTo(p[0] - 11, p[1] - 14 + b); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#c8fbff'; g.beginPath(); g.moveTo(p[0], p[1] - 26 + b); g.lineTo(p[0] + 5, p[1] - 14 + b); g.lineTo(p[0], p[1] - 10 + b); g.lineTo(p[0] - 5, p[1] - 14 + b); g.closePath(); g.fill();
    } else if (it.kind === 'pad') {
      var seg = road.get(it.seg);
      if (!seg) return;
      var hw = seg.w * 0.35;
      var dx = DK.DX[seg.dir], dy = DK.DY[seg.dir], lx = DK.LX[seg.dir], ly = DK.LY[seg.dir];
      var glow = 0.6 + 0.4 * sin(t * 10);
      for (var j = 0; j < 2; j++) {
        var s = it.s - 0.5 + j * 0.6;
        var tip = P(seg.sx + dx * (s + 0.5), seg.sy + dy * (s + 0.5), 0.01);
        var l1 = P(seg.sx + dx * s + lx * hw, seg.sy + dy * s + ly * hw, 0.01), r1 = P(seg.sx + dx * s - lx * hw, seg.sy + dy * s - ly * hw, 0.01);
        g.fillStyle = 'rgba(255,' + (120 + 100 * glow | 0) + ',40,0.95)';
        g.beginPath(); g.moveTo(l1[0], l1[1]); g.lineTo(tip[0], tip[1]); g.lineTo(r1[0], r1[1]); g.closePath(); g.fill();
      }
    } else if (it.kind === 'gate') {
      var sg = road.get(it.seg);
      if (!sg) return;
      var hw2 = sg.w / 2 + 0.2, lx2 = DK.LX[sg.dir], ly2 = DK.LY[sg.dir];
      var a = [it.x + lx2 * hw2, it.y + ly2 * hw2], bb = [it.x - lx2 * hw2, it.y - ly2 * hw2];
      var look = DK.zoneLook(it.zone);
      var pa = P(a[0], a[1], 0), pb = P(bb[0], bb[1], 0), pa2 = P(a[0], a[1], 2.4), pb2 = P(bb[0], bb[1], 2.4);
      g.strokeStyle = look.edge; g.lineWidth = 8; g.lineCap = 'round';
      g.beginPath(); g.moveTo(pa[0], pa[1]); g.lineTo(pa2[0], pa2[1]); g.lineTo(pb2[0], pb2[1]); g.lineTo(pb[0], pb[1]); g.stroke();
      g.fillStyle = '#ffffff'; g.font = '700 20px Fredoka, sans-serif'; g.textAlign = 'center'; g.direction = 'rtl';
      g.fillText(look.name, (pa2[0] + pb2[0]) / 2, (pa2[1] + pb2[1]) / 2 - 10);
    }
  };
  // a flag where the best run ended
  A.flag = function (g, pt, label) {
    if (!pt) return;
    var p = P(pt.x, pt.y, 0);
    g.strokeStyle = '#5a3a1a'; g.lineWidth = 4; g.beginPath(); g.moveTo(p[0], p[1]); g.lineTo(p[0], p[1] - 70); g.stroke();
    g.fillStyle = '#ffd640'; g.beginPath(); g.moveTo(p[0], p[1] - 70); g.lineTo(p[0] + 40, p[1] - 58); g.lineTo(p[0], p[1] - 46); g.closePath(); g.fill();
    g.fillStyle = '#3a2400'; g.font = '700 16px Fredoka, sans-serif'; g.textAlign = 'center'; g.direction = 'rtl';
    g.fillText(label, p[0] + 10, p[1] - 78);
  };

  /* ------------------------------------------------------------ cars */
  // each car is a list of boxes [x, y, z, length, width, height, colour] in car space (x forward)
  function model(car) {
    var B = car.body, R = car.roof, k = car.kind, m;
    var wheel = '#26283a';
    m = [[0, 0, 0.12, 1.3, 0.78, 0.36, B], [-0.08, 0, 0.48, 0.66, 0.66, 0.3, R]];
    switch (k) {
      case 'taxi': m.push([-0.08, 0, 0.8, 0.26, 0.4, 0.12, '#ff4d5e']); break;
      case 'sport': m = [[0, 0, 0.1, 1.45, 0.82, 0.28, B], [-0.2, 0, 0.38, 0.55, 0.62, 0.22, R], [-0.68, 0, 0.42, 0.12, 0.86, 0.08, '#3a1440']]; break;
      case 'ice': m.push([-0.1, 0, 0.8, 0.3, 0.3, 0.3, '#fff7c8'], [-0.1, 0, 1.1, 0.24, 0.24, 0.2, '#ff7ab8']); break;
      case 'patrol': m.push([-0.08, 0.14, 0.8, 0.18, 0.18, 0.1, '#ff4d5e'], [-0.08, -0.14, 0.8, 0.18, 0.18, 0.1, '#3d7bff']); break;
      case 'monster': m = [[0, 0, 0.42, 1.3, 0.8, 0.36, B], [-0.12, 0, 0.78, 0.6, 0.66, 0.3, R]]; wheel = '#1a1a1a'; break;
      case 'hotrod': m = [[0, 0, 0.12, 1.4, 0.72, 0.3, B], [-0.3, 0, 0.42, 0.5, 0.6, 0.26, '#3a1a6b'], [0.45, 0, 0.42, 0.3, 0.4, 0.14, R]]; break;
      case 'duck': m = [[0, 0, 0.12, 1.2, 0.8, 0.38, B], [0.35, 0, 0.5, 0.42, 0.42, 0.42, B], [0.62, 0, 0.62, 0.2, 0.22, 0.1, R]]; break;
      case 'bus': m = [[0, 0, 0.12, 1.9, 0.8, 0.62, B], [0.15, 0, 0.6, 1.5, 0.82, 0.12, '#bfe8ff']]; break;
      case 'ufo': m = [[0, 0, 0.35, 1.2, 1.2, 0.16, B], [0, 0, 0.51, 0.5, 0.5, 0.26, R]]; break;
      case 'rocket': m = [[0, 0, 0.18, 1.5, 0.6, 0.48, B], [0.75, 0, 0.26, 0.3, 0.4, 0.3, R], [-0.6, 0, 0.66, 0.3, 0.1, 0.36, R]]; break;
      case 'king': m.push([-0.08, 0, 0.78, 0.4, 0.4, 0.14, '#ffd23f'], [-0.08, 0, 0.92, 0.1, 0.1, 0.12, '#ff4d5e']); break;
      case 'hatch': default: break;
    }
    if (k !== 'ufo') {
      var wz = k === 'monster' ? 0.24 : 0.16, ws = k === 'monster' ? 0.42 : 0.28, len = k === 'bus' ? 0.7 : 0.42;
      m.push([len, 0.4, wz, ws, 0.12, ws, wheel], [len, -0.4, wz, ws, 0.12, ws, wheel], [-len, 0.4, wz, ws, 0.12, ws, wheel], [-len, -0.4, wz, ws, 0.12, ws, wheel]);
    }
    return m;
  }
  var models = {};
  // draw a car at world (x, y, z) with heading yaw (and pitch/roll when tumbling)
  A.car = function (g, car, x, y, z, yaw, pitch, roll, alpha, s) {
    var m = models[car.id] || (models[car.id] = model(car)), faces = [];
    s = s || 1;
    var cy = cos(yaw), sy = sin(yaw), cp = cos(pitch || 0), sp = sin(pitch || 0), cr = cos(roll || 0), sr = sin(roll || 0);
    function T(px, py, pz) {
      px *= s; py *= s; pz *= s;
      // roll about x, pitch about y, then yaw about z
      var y1 = py * cr - pz * sr, z1 = py * sr + pz * cr;
      var x2 = px * cp + z1 * sp, z2 = -px * sp + z1 * cp;
      return [x + x2 * cy - y1 * sy, y + x2 * sy + y1 * cy, z + z2];
    }
    for (var b = 0; b < m.length; b++) {
      var bx = m[b], hx = bx[3] / 2, hy = bx[4] / 2, hz = bx[5] / 2, c = bx[6];
      var V = [];
      for (var i = 0; i < 8; i++) V.push(T(bx[0] + (i & 1 ? hx : -hx), bx[1] + (i & 2 ? hy : -hy), bx[2] + hz + (i & 4 ? hz : -hz)));
      var F = [[0, 1, 3, 2, -0.35], [4, 5, 7, 6, 0.25], [0, 1, 5, 4, -0.1], [2, 3, 7, 6, -0.1], [0, 2, 6, 4, -0.2], [1, 3, 7, 5, -0.2]];
      var C = T(bx[0], bx[1], bx[2] + hz);
      for (var f = 0; f < F.length; f++) {
        var q = F[f], a = V[q[0]], bb = V[q[1]], cc = V[q[2]], d = V[q[3]];
        // a box face's outward normal points from the box centre to the face centre
        var mx = (a[0] + bb[0] + cc[0] + d[0]) / 4, my = (a[1] + bb[1] + cc[1] + d[1]) / 4, mz = (a[2] + bb[2] + cc[2] + d[2]) / 4;
        var nx = mx - C[0], ny = my - C[1], nz = mz - C[2];
        var view = nx * 0.55 + ny * 0.55 + nz * 0.63;
        if (view <= 1e-4) continue;
        var len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        var light = (nz / len) * 0.25 + (nx / len) * 0.08 - (ny / len) * 0.12;
        faces.push({ p: [P(a[0], a[1], a[2]), P(bb[0], bb[1], bb[2]), P(cc[0], cc[1], cc[2]), P(d[0], d[1], d[2])], depth: mx + my + mz * 0.8, col: shade(c, light) });
      }
    }
    faces.sort(function (a, b) { return a.depth - b.depth; });
    g.globalAlpha = alpha == null ? 1 : alpha;
    g.lineJoin = 'round'; g.lineWidth = 1.5;
    for (f = 0; f < faces.length; f++) { var fc = faces[f]; quad(g, fc.p[0], fc.p[1], fc.p[2], fc.p[3], fc.col, 'rgba(40,20,60,0.45)'); }
    g.globalAlpha = 1;
  };
  A.shadow = function (g, x, y, z, s) {
    var p = P(x, y, 0), k = max(0.3, 1 - z * 0.25);
    g.fillStyle = 'rgba(40,20,80,' + (0.22 * k).toFixed(3) + ')';
    g.beginPath(); g.ellipse(p[0], p[1], 34 * k * (s || 1), 17 * k * (s || 1), 0, 0, TAU); g.fill();
  };
  // a car in a small preview canvas (the garage)
  A.preview = function (g, car, w, h, t) {
    var keep = { x: cam.x, y: cam.y, z: cam.z, sx: cam.sx, sy: cam.sy };
    cam.x = 0; cam.y = 0; cam.z = 0; cam.sx = 0; cam.sy = 0;
    g.save(); g.translate(w / 2, h * 0.68); g.scale(1.3, 1.3);
    A.shadow(g, 0, 0, 0);
    A.car(g, car, 0, 0, car.kind === 'ufo' ? 0.2 + 0.08 * sin(t * 3) : 0, -PI * 0.75 + t, 0, 0, 1);
    g.restore();
    cam.x = keep.x; cam.y = keep.y; cam.z = keep.z; cam.sx = keep.sx; cam.sy = keep.sy;
  };
})();

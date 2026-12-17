/* نفق السرعة — drawing: the neon tube in pseudo-3D on a 2D canvas, the blocks, the orbs and
 * power-ups, the record ring, the zone gates, the ship skins and the sparks. Reads the run
 * (engine.js) and never changes it. */
(function () {
  'use strict';
  var TB = window.TB, PI = Math.PI, TAU = PI * 2, min = Math.min, max = Math.max, abs = Math.abs, sin = Math.sin, cos = Math.cos;
  var A = TB.art = {};
  var W = A.W = 1280, H = A.H = 720, VX = 640, VY = 300, K = 1150, CAM = 3, NEAR = 0.55, RS = 2.5;
  A.SHIP_X = VX; A.SHIP_Y = VY + 0.78 * K / CAM;

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a.toFixed(3) + ')'; }
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function hsl(h, s, l, out) {
    h = ((h % 360) + 360) % 360 / 360;
    var q = l < 0.5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    function f(t) { t = t < 0 ? t + 1 : t > 1 ? t - 1 : t; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 0.5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    out = out || [0, 0, 0]; out[0] = f(h + 1 / 3) * 255; out[1] = f(h) * 255; out[2] = f(h - 1 / 3) * 255; return out;
  }
  A.hsl = hsl; A.rgba = rgba;
  var WHITE = [255, 255, 255], BLACK = [0, 0, 0], TMP = [0, 0, 0];
  // hazard colours of each theme: [main, alternate]
  var HAZ = [
    [[255, 58, 96], [255, 152, 28]], [[235, 255, 48], [25, 238, 255]], [[255, 48, 125], [255, 130, 26]],
    [[24, 235, 255], [185, 95, 255]], [[255, 198, 28], [255, 64, 96]], [[30, 238, 255], [60, 255, 175]],
    [[255, 52, 92], [255, 168, 32]], [[255, 255, 255], [255, 255, 255]]
  ];
  function fog(z) { var f = clamp(1.08 - z / TB.FAR, 0, 1); return f * Math.sqrt(f); }
  // screen point of tunnel angle a (already rotated), radius r, depth z
  function px(a, r, z) { return VX + cos(a) * r * K / z; }
  function py(a, r, z) { return VY + sin(a) * r * K / z; }

  /* ------------------------------------------------------------ the tube */
  // look: { theme, style, rot, camD, t, over (0..1), boost (0..1) }
  A.tube = function (g, L) {
    var th = TB.THEMES[L.theme], N = L.N, f = TAU / N, v0 = PI / 2 + PI / N + L.rot;
    var col = th.col, alt = th.alt, bg = th.bg, style = L.style, t = L.t;
    if (th.rainbow || L.over > 0) { col = hsl(t * 90, 1, 0.62, [0, 0, 0]); alt = hsl(t * 90 + 140, 1, 0.62, [0, 0, 0]); }
    g.fillStyle = rgba(bg, 1);
    g.fillRect(0, 0, W, H);
    // the far glow at the end of the tunnel
    var glow = g.createRadialGradient(VX, VY, 0, VX, VY, 160);
    glow.addColorStop(0, rgba(mix(col, WHITE, 0.5), 0.55)); glow.addColorStop(1, rgba(col, 0));
    g.fillStyle = glow; g.fillRect(VX - 170, VY - 170, 340, 340);
    var first = Math.ceil((L.camD + NEAR) / RS) * RS, zs = [];
    for (var d = first + Math.floor(TB.FAR / RS) * RS; d >= first - RS; d -= RS) zs.push(d);
    var cosA = [], sinA = [];
    for (var j = 0; j <= N; j++) { cosA.push(cos(v0 + j * f)); sinA.push(sin(v0 + j * f)); }
    g.lineJoin = 'round';
    for (var i = 0; i < zs.length - 1; i++) {
      var dFar = zs[i], dNear = zs[i + 1], zf = dFar - L.camD, zn = max(NEAR, dNear - L.camD);
      if (zf <= NEAR) continue;
      var fo = fog(zn), ringIx = Math.round(dNear / RS), kf = K / zf, kn = K / zn;
      for (j = 0; j < N; j++) {
        var c = faceColor(style, j, ringIx, N, col, alt, bg, t, fo);
        if (!c) continue;
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(VX + cosA[j] * kn, VY + sinA[j] * kn);
        g.lineTo(VX + cosA[j + 1] * kn, VY + sinA[j + 1] * kn);
        g.lineTo(VX + cosA[j + 1] * kf, VY + sinA[j + 1] * kf);
        g.lineTo(VX + cosA[j] * kf, VY + sinA[j] * kf);
        g.closePath(); g.fill();
      }
      // the ring line
      g.strokeStyle = rgba(style === 'zebra' ? WHITE : col, 0.55 * fo + 0.05);
      g.lineWidth = max(1, 3.2 * fo);
      g.beginPath();
      for (j = 0; j <= N; j++) { var x = VX + cosA[j] * kn, y = VY + sinA[j] * kn; if (j) g.lineTo(x, y); else g.moveTo(x, y); }
      g.stroke();
    }
    // the long edges of the tube
    var zFar = TB.FAR, zN = NEAR;
    g.strokeStyle = rgba(col, 0.35); g.lineWidth = 2;
    g.beginPath();
    for (j = 0; j < N; j++) { g.moveTo(VX + cosA[j] * K / zN, VY + sinA[j] * K / zN); g.lineTo(VX + cosA[j] * K / zFar, VY + sinA[j] * K / zFar); }
    g.stroke();
    if (style === 'stars' || style === 'galaxy') stars(g, L, style === 'galaxy');
  };
  function faceColor(style, j, ring, N, col, alt, bg, t, fo) {
    var base, a;
    switch (style) {
      case 'stripes': base = j % 2 ? col : bg; a = j % 2 ? 0.22 : 0.0; break;
      case 'checker': base = (j + ring) % 2 ? col : alt; a = 0.16; break;
      case 'rainbow': base = hsl(ring * 24 + t * 40, 0.9, 0.55, TMP); a = 0.24; break;
      case 'pulse': a = 0.08 + 0.22 * Math.pow(0.5 + 0.5 * sin(ring * 0.9 - t * 9), 3); base = col; break;
      case 'lava': base = mix([255, 70, 20], [255, 200, 40], 0.5 + 0.5 * sin(ring * 0.7 + t * 1.6 + j)); a = 0.2; break;
      case 'zebra': base = ring % 2 ? WHITE : BLACK; a = ring % 2 ? 0.2 : 0.3; break;
      case 'candy': base = ((j + ring) % 4 < 2) ? [255, 90, 160] : WHITE; a = 0.18; break;
      case 'galaxy': base = mix([60, 20, 120], [20, 40, 120], (j % 3) / 2); a = 0.3; break;
      case 'stars': base = bg; a = 0; break;
      default: base = col; a = (j + ring) % 2 ? 0.08 : 0.04;
    }
    if (a <= 0) return null;
    return rgba(base, a * (0.35 + 0.65 * fo) + 0.02);
  }
  var STARS = [];
  for (var s = 0; s < 70; s++) STARS.push([Math.random() * TAU, 0.35 + Math.random() * 0.6, Math.random() * TB.FAR]);
  function stars(g, L, galaxy) {
    for (var i = 0; i < STARS.length; i++) {
      var st = STARS[i], z = ((st[2] - L.camD * 0.9) % TB.FAR + TB.FAR) % TB.FAR + NEAR, a = st[0] + L.rot;
      var x = px(a, st[1], z), y = py(a, st[1], z), r = clamp(5 / z, 0.6, 3.5);
      g.fillStyle = galaxy ? (i % 3 ? 'rgba(200,170,255,' : 'rgba(255,240,200,') + fog(z).toFixed(2) + ')' : 'rgba(255,255,255,' + fog(z).toFixed(2) + ')';
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  /* ------------------------------------------------------------ blocks */
  function arc(points, a0, a1, r, z, N, rot) {
    // the tube's faces between a0 and a1 (so a block hugs the walls), at radius r and depth z
    var f = TAU / N, v0 = PI / 2 + PI / N, k = r * K / z;
    points.push(VX + cos(a0 + rot) * k, VY + sin(a0 + rot) * k);
    var j = Math.ceil((a0 - v0) / f + 1e-6);
    for (var a = v0 + j * f; a < a1 - 1e-6; a += f) points.push(VX + cos(a + rot) * k, VY + sin(a + rot) * k);
    points.push(VX + cos(a1 + rot) * k, VY + sin(a1 + rot) * k);
  }
  function poly(g, p) { g.beginPath(); g.moveTo(p[0], p[1]); for (var i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); }
  var P1 = [], P2 = [];
  A.block = function (g, o, st, L) {
    var e = TB.blockAt(o, st), a0 = e[0], a1 = e[1], z0 = o.d - L.camD, z1 = o.d + o.len - L.camD;
    if (z1 < NEAR || z0 > TB.FAR) return;
    z0 = max(NEAR, z0);
    var haz = HAZ[L.theme][o.alt ? 1 : 0];
    if (L.theme === 7) haz = hsl(o.row * 47 + 180, 0.95, 0.6, [0, 0, 0]);
    var fo = fog(z0), N = L.N, rot = L.rot, rIn = o.rIn;
    var near = z0 < 6 ? 1 - (z0 - NEAR) / 6 : 0;
    // the inner surface (seen from the middle of the tube)
    P1.length = 0; P2.length = 0;
    arc(P1, a0, a1, rIn, z1, N, rot); arc(P2, a0, a1, rIn, z0, N, rot);
    if (rIn > 0.01) {
      g.fillStyle = rgba(mix(haz, BLACK, 0.45), 0.92 * fo + 0.08);
      g.beginPath(); g.moveTo(P1[0], P1[1]);
      for (var i = 2; i < P1.length; i += 2) g.lineTo(P1[i], P1[i + 1]);
      for (i = P2.length - 2; i >= 0; i -= 2) g.lineTo(P2[i], P2[i + 1]);
      g.closePath(); g.fill();
    }
    // the two cut ends
    sideFace(g, a0 + rot, rIn, z0, z1, mix(haz, BLACK, 0.3), fo);
    sideFace(g, a1 + rot, rIn, z0, z1, mix(haz, BLACK, 0.3), fo);
    // the front face
    P1.length = 0; arc(P1, a0, a1, 1, z0, N, rot);
    P2.length = 0; arc(P2, a0, a1, rIn, z0, N, rot);
    g.beginPath(); g.moveTo(P1[0], P1[1]);
    for (i = 2; i < P1.length; i += 2) g.lineTo(P1[i], P1[i + 1]);
    for (i = P2.length - 2; i >= 0; i -= 2) g.lineTo(P2[i], P2[i + 1]);
    g.closePath();
    g.fillStyle = rgba(mix(haz, WHITE, 0.12 + near * 0.2), 0.88 * fo + 0.12);
    g.fill();
    g.strokeStyle = rgba(mix(haz, WHITE, 0.6), 0.9 * fo + 0.1);
    g.lineWidth = max(1.5, 5 * fo * (1 + near));
    g.stroke();
    if (o.kind === 'jaw') {
      // teeth stripes on the swinging jaws
      g.strokeStyle = rgba(WHITE, 0.5 * fo);
      g.lineWidth = max(1, 3 * fo);
      g.beginPath();
      var m = o.swing > 0 ? a0 : a1, k0 = K / z0;
      g.moveTo(VX + cos(m + rot) * k0, VY + sin(m + rot) * k0);
      g.lineTo(VX + cos(m + rot) * k0 * rIn, VY + sin(m + rot) * k0 * rIn);
      g.stroke();
    }
  };
  function sideFace(g, a, rIn, z0, z1, c, fo) {
    var ca = cos(a), sa = sin(a);
    g.fillStyle = rgba(c, 0.9 * fo + 0.1);
    g.beginPath();
    g.moveTo(VX + ca * K / z0, VY + sa * K / z0);
    g.lineTo(VX + ca * rIn * K / z0, VY + sa * rIn * K / z0);
    g.lineTo(VX + ca * rIn * K / z1, VY + sa * rIn * K / z1);
    g.lineTo(VX + ca * K / z1, VY + sa * K / z1);
    g.closePath(); g.fill();
  }

  /* ------------------------------------------------------------ pickups */
  A.item = function (g, p, L) {
    var z = p.d - L.camD;
    if (z < NEAR || z > TB.FAR) return;
    var a = p.a + L.rot, r = p.kind === 'orb' ? 0.74 : 0.7, x = px(a, r, z), y = py(a, r, z), s = clamp(K / z / 60, 0.25, 14), fo = fog(z);
    g.globalAlpha = clamp(fo * 1.3, 0, 1);
    if (p.kind === 'orb') {
      var b = 0.85 + 0.15 * sin(L.t * 8 + p.d);
      g.fillStyle = 'rgba(255,214,64,0.28)'; disc(g, x, y, 9 * s * b);
      g.fillStyle = '#ffd640'; disc(g, x, y, 5.2 * s);
      g.fillStyle = '#fff7c8'; disc(g, x - 1.5 * s, y - 1.5 * s, 2.2 * s);
    } else if (p.kind === 'shield') {
      g.fillStyle = 'rgba(60,220,255,0.25)'; disc(g, x, y, 12 * s);
      g.strokeStyle = '#8ff4ff'; g.lineWidth = 2.5 * s; g.beginPath(); g.arc(x, y, 8.5 * s, 0, TAU); g.stroke();
      g.fillStyle = '#e8fdff'; shieldIcon(g, x, y, 5.5 * s);
    } else if (p.kind === 'magnet') {
      g.fillStyle = 'rgba(255,70,90,0.25)'; disc(g, x, y, 12 * s);
      magnetIcon(g, x, y, 6.5 * s, L.t);
    } else if (p.kind === 'boost') {
      g.fillStyle = 'rgba(255,200,40,0.3)'; disc(g, x, y, 13 * s);
      g.fillStyle = '#ffd23f'; g.strokeStyle = '#fff6c0'; g.lineWidth = 1.6 * s;
      for (var i = 0; i < 2; i++) {
        var oy = y + (i * 6 - 5) * s;
        g.beginPath(); g.moveTo(x - 7 * s, oy + 4 * s); g.lineTo(x, oy - 3 * s); g.lineTo(x + 7 * s, oy + 4 * s); g.lineTo(x + 4 * s, oy + 6 * s); g.lineTo(x, oy + 2 * s); g.lineTo(x - 4 * s, oy + 6 * s); g.closePath(); g.fill(); g.stroke();
      }
    }
    g.globalAlpha = 1;
  };
  function disc(g, x, y, r) { g.beginPath(); g.arc(x, y, max(0.5, r), 0, TAU); g.fill(); }
  function shieldIcon(g, x, y, s) {
    g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * 0.85, y - s * 0.55); g.lineTo(x + s * 0.7, y + s * 0.4); g.lineTo(x, y + s); g.lineTo(x - s * 0.7, y + s * 0.4); g.lineTo(x - s * 0.85, y - s * 0.55); g.closePath(); g.fill();
  }
  function magnetIcon(g, x, y, s, t) {
    g.lineWidth = s * 0.55; g.lineCap = 'butt';
    g.strokeStyle = '#ff4a5a'; g.beginPath(); g.arc(x, y, s * 0.7, PI, 0); g.stroke();
    g.beginPath(); g.moveTo(x - s * 0.7, y); g.lineTo(x - s * 0.7, y + s * 0.6); g.moveTo(x + s * 0.7, y); g.lineTo(x + s * 0.7, y + s * 0.6); g.stroke();
    g.strokeStyle = '#ffffff'; g.beginPath(); g.moveTo(x - s * 0.7, y + s * 0.4); g.lineTo(x - s * 0.7, y + s * 0.75); g.moveTo(x + s * 0.7, y + s * 0.4); g.lineTo(x + s * 0.7, y + s * 0.75); g.stroke();
  }
  A.icon = function (g, kind, x, y, s, t) {
    if (kind === 'shield') { g.fillStyle = '#8ff4ff'; shieldIcon(g, x, y, s); }
    else if (kind === 'magnet') magnetIcon(g, x, y, s, t || 0);
  };

  /* ------------------------------------------------------------ rings across the tube */
  // the golden record ring and the zone gates
  A.markRing = function (g, d, L, color, label, sub) {
    var z = d - L.camD;
    if (z < NEAR + 0.2 || z > TB.FAR) return;
    var N = L.N, f = TAU / N, v0 = PI / 2 + PI / N + L.rot, k = K / z * 0.995, fo = fog(z);
    g.strokeStyle = color; g.globalAlpha = clamp(fo * 1.4, 0, 1);
    g.lineWidth = max(2, 14 * fo);
    g.beginPath();
    for (var j = 0; j <= N; j++) { var x = VX + cos(v0 + j * f) * k, y = VY + sin(v0 + j * f) * k; if (j) g.lineTo(x, y); else g.moveTo(x, y); }
    g.stroke();
    if (label && z > 2) {
      var s = clamp(K / z / 26, 0.4, 3);
      g.font = '700 ' + Math.round(22 * s) + 'px Fredoka, sans-serif'; g.textAlign = 'center'; g.direction = 'rtl';
      g.fillStyle = color; g.fillText(label, VX, VY - k * 0.78);
      if (sub) { g.font = '700 ' + Math.round(15 * s) + 'px Fredoka, sans-serif'; g.fillStyle = '#fff'; g.fillText(sub, VX, VY - k * 0.78 + 20 * s); }
    }
    g.globalAlpha = 1;
  };

  /* ------------------------------------------------------------ the ship */
  // ship: a TB.SHIPS entry; x,y: centre; bank: -1..1; t: time; s: scale
  A.ship = function (g, ship, x, y, bank, t, s, flame) {
    s = s || 1;
    g.save();
    g.translate(x, y);
    g.rotate(bank * 0.32);
    g.scale(s * (1 - abs(bank) * 0.12), s);
    // engine flame
    if (flame !== false) {
      var fl = 0.7 + 0.3 * sin(t * 40), fc = ship.flame === 'rainbow' ? 'hsl(' + ((t * 300) % 360) + ',100%,62%)' : ship.flame;
      g.fillStyle = fc; g.globalAlpha = 0.85;
      g.beginPath(); g.moveTo(-9, 16); g.quadraticCurveTo(0, 16 + 30 * fl, 9, 16); g.closePath(); g.fill();
      g.fillStyle = '#fff'; g.globalAlpha = 0.9;
      g.beginPath(); g.moveTo(-4, 16); g.quadraticCurveTo(0, 16 + 15 * fl, 4, 16); g.closePath(); g.fill();
      g.globalAlpha = 1;
    }
    // shadow glow under the ship
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.beginPath(); g.ellipse(0, 26, 44, 8, 0, 0, TAU); g.fill();
    g.lineJoin = 'round';
    var B = ship.body, T = ship.trim, D = ship.dark;
    if (ship.flame === 'rainbow') { B = 'hsl(' + ((t * 120) % 360) + ',90%,70%)'; T = 'hsl(' + ((t * 120 + 120) % 360) + ',90%,70%)'; }
    g.strokeStyle = D; g.lineWidth = 3;
    switch (ship.shape) {
      case 'pod':
        g.fillStyle = T; ell(g, -30, 6, 12, 7); ell(g, 30, 6, 12, 7);
        g.fillStyle = B; ell(g, 0, 0, 26, 22); eye(g, 0, -4, 11);
        break;
      case 'manta':
        g.fillStyle = B; path(g, [0, -24, 44, 6, 26, 12, 12, 8, 0, 18, -12, 8, -26, 12, -44, 6]);
        g.fillStyle = T; ell(g, -9, -6, 4, 4); ell(g, 9, -6, 4, 4);
        break;
      case 'bee':
        g.fillStyle = 'rgba(255,255,255,0.7)'; ell(g, -24, -10, 16, 10); ell(g, 24, -10, 16, 10);
        g.fillStyle = B; ell(g, 0, 2, 22, 20);
        g.fillStyle = T; g.fillRect(-20, -3, 40, 6); g.fillRect(-17, 8, 34, 5);
        eye(g, -7, -9, 5); eye(g, 7, -9, 5);
        break;
      case 'saucer':
        g.fillStyle = T; ell(g, 0, -8, 16, 14);
        g.fillStyle = B; ell(g, 0, 6, 44, 12);
        g.fillStyle = T; for (var i = -2; i <= 2; i++) ell(g, i * 15, 8, 3.5, 3.5);
        break;
      case 'rocket':
        g.fillStyle = T; path(g, [-14, 10, -26, 22, -12, 18]); path(g, [14, 10, 26, 22, 12, 18]);
        g.fillStyle = B; path(g, [0, -30, 14, -6, 12, 18, -12, 18, -14, -6]);
        g.fillStyle = T; ell(g, 0, -4, 6, 6);
        break;
      case 'shark':
        g.fillStyle = B; path(g, [0, -26, 18, 2, 40, 14, 14, 12, 0, 20, -14, 12, -40, 14, -18, 2]);
        g.fillStyle = T; path(g, [-10, 8, 10, 8, 0, 16]);
        eye(g, -7, -4, 4); eye(g, 7, -4, 4);
        break;
      case 'star':
        g.fillStyle = B; star(g, 0, 0, 30, 14);
        eye(g, -6, -2, 4); eye(g, 6, -2, 4);
        break;
      case 'wing':
        g.fillStyle = T; path(g, [0, -10, 50, -4, 30, 12, 0, 6, -30, 12, -50, -4]);
        g.fillStyle = B; path(g, [0, -28, 12, 0, 8, 18, -8, 18, -12, 0]);
        g.fillStyle = D; ell(g, 0, -6, 4, 6);
        break;
      default: // dart
        g.fillStyle = T; path(g, [0, -6, 40, 16, 12, 12, 0, 18, -12, 12, -40, 16]);
        g.fillStyle = B; path(g, [0, -30, 14, 10, 0, 16, -14, 10]);
        g.fillStyle = D; ell(g, 0, -6, 5, 8);
    }
    g.restore();
  };
  function ell(g, x, y, rx, ry) { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, TAU); g.fill(); g.stroke(); }
  function path(g, p) { poly(g, p); g.fill(); g.stroke(); }
  function eye(g, x, y, r) { var f = g.fillStyle; g.fillStyle = '#fff'; ell(g, x, y, r, r); g.fillStyle = '#222'; g.beginPath(); g.arc(x, y + r * 0.2, r * 0.5, 0, TAU); g.fill(); g.fillStyle = f; }
  function star(g, x, y, R, r) {
    g.beginPath();
    for (var i = 0; i < 10; i++) { var a = -PI / 2 + i * PI / 5, q = i % 2 ? r : R; if (i) g.lineTo(x + cos(a) * q, y + sin(a) * q); else g.moveTo(x + cos(a) * q, y + sin(a) * q); }
    g.closePath(); g.fill(); g.stroke();
  }

  // A shop preview of a tunnel style on a small canvas
  A.stylePreview = function (g, w, h, style, theme, t) {
    g.save();
    g.scale(w / W, h / H);
    A.tube(g, { theme: theme, N: TB.THEMES[theme].N, style: style, rot: 0.3, camD: t * 10, t: t, over: 0 });
    g.restore();
  };
})();

/* كأس الترجيح — drawing: the stadium and its crowd, the goal and its net, the keepers and
 * kickers of the five teams, the ball, the aim and the power ring, all in code on 1280×720. */
(function () {
  'use strict';
  var PC = window.PC, A = PC.art = {}, M = Math, TAU = M.PI * 2;
  var W = A.W = 1280, H = A.H = 720;
  var GX = 640, GW = 290, GY = 420, GH = 270, SPOT = { x: 640, y: 640 };
  A.SPOT = SPOT;
  // goal coordinates (x -1..1, y 0..1) to the screen
  A.gx = function (x) { return GX + x * GW; };
  A.gy = function (y) { return GY - y * GH; };
  A.toGoal = function (sx, sy) { return { x: (sx - GX) / GW, y: (GY - sy) / GH }; };
  function rr(g, x, y, w, h, r) { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); }
  function circle(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.fillStyle = fill; g.fill(); }
  var INK = '#1b1640';

  /* ------------------------------------------------------------ the stadium (baked once per theme) */
  var bg = {};
  A.stadium = function (g, team, t, cheer) {
    var key = team.id;
    if (!bg[key]) bg[key] = bake(team);
    g.drawImage(bg[key], 0, 0, W, H);
    // the crowd bobs, and jumps on a goal
    var cols = [team.colors[0], team.colors[1], '#ffffff', '#ffd23f', '#3ec1ff', '#ff5f9e'];
    for (var row = 0; row < 5; row++) {
      var y = 196 + row * 30;
      for (var i = 0; i < 34; i++) {
        var x = 18 + i * 38 + (row % 2) * 19;
        if (x > 300 && x < 980 && row > 2) continue;
        var j = M.sin(t * (cheer ? 14 : 3) + i * 1.7 + row) * (cheer ? 7 : 1.5);
        circle(g, x, y + j - 9, 8, '#f5c99b');
        rr(g, x - 10, y + j - 2, 20, 16, 7); g.fillStyle = cols[(i * 7 + row * 3) % cols.length]; g.fill();
        if (cheer && (i + row) % 3 === 0) { g.strokeStyle = '#f5c99b'; g.lineWidth = 4; g.beginPath(); g.moveTo(x - 9, y + j); g.lineTo(x - 14, y + j - 18); g.moveTo(x + 9, y + j); g.lineTo(x + 14, y + j - 18); g.stroke(); }
      }
    }
  };
  function bake(team) {
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var g = c.getContext('2d');
    var night = team.id === 'c4' || team.id === 'c5';
    var sky = g.createLinearGradient(0, 0, 0, 200);
    sky.addColorStop(0, night ? '#1a1440' : '#5ec8ff'); sky.addColorStop(1, night ? '#4a2b86' : '#c9f0ff');
    g.fillStyle = sky; g.fillRect(0, 0, W, 200);
    if (!night) { g.fillStyle = 'rgba(255,255,255,.9)'; [[200, 60], [980, 80], [560, 40]].forEach(function (p) { g.beginPath(); g.ellipse(p[0], p[1], 70, 22, 0, 0, TAU); g.ellipse(p[0] + 45, p[1] - 12, 40, 20, 0, 0, TAU); g.fill(); }); }
    else { g.fillStyle = '#fff'; for (var s = 0; s < 50; s++) g.fillRect((s * 233) % W, (s * 71) % 150, 2, 2); }
    // stands
    g.fillStyle = night ? '#2b2160' : '#33407a'; g.fillRect(0, 160, W, 200);
    g.fillStyle = night ? '#3a2d7a' : '#46559a';
    for (var r = 0; r < 6; r++) g.fillRect(0, 176 + r * 30, W, 3);
    // floodlights
    [[100, 120], [1180, 120]].forEach(function (p) {
      g.fillStyle = '#ccd'; g.fillRect(p[0] - 4, p[1], 8, 60);
      rr(g, p[0] - 40, p[1] - 34, 80, 40, 8); g.fillStyle = INK; g.fill();
      for (var i = 0; i < 6; i++) circle(g, p[0] - 26 + (i % 3) * 26, p[1] - 22 + M.floor(i / 3) * 18, 7, '#fff7c2');
    });
    // ad boards
    var boards = [team.colors[0], '#ffffff', team.colors[1], '#ffd23f'];
    for (var b = 0; b < 8; b++) { g.fillStyle = boards[b % 4]; g.fillRect(b * 160, 352, 160, 30); }
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, 378, W, 4);
    g.font = '900 18px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (b = 0; b < 8; b++) { g.fillStyle = b % 4 === 1 ? INK : '#ffffff'; g.fillText(b % 2 ? 'كأس الترجيح' : team.name, b * 160 + 80, 367); }
    // the pitch, in stripes, with the box lines
    var pitch = g.createLinearGradient(0, 380, 0, H);
    pitch.addColorStop(0, '#3fbf5a'); pitch.addColorStop(1, '#2ea34a');
    g.fillStyle = pitch; g.fillRect(0, 380, W, H - 380);
    g.fillStyle = 'rgba(255,255,255,.06)';
    for (var k = 0; k < 7; k++) { var y0 = 380 + k * k * 8, y1 = 380 + (k + 1) * (k + 1) * 8; if (k % 2) g.fillRect(0, y0, W, y1 - y0); }
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(0, GY); g.lineTo(W, GY); g.stroke();
    g.beginPath(); g.moveTo(160, GY); g.lineTo(60, 600); g.lineTo(1220, 600); g.lineTo(1120, GY); g.stroke();
    g.beginPath(); g.moveTo(330, GY); g.lineTo(300, 480); g.lineTo(980, 480); g.lineTo(950, GY); g.stroke();
    g.beginPath(); g.ellipse(SPOT.x, SPOT.y + 8, 10, 4, 0, 0, TAU); g.fillStyle = '#fff'; g.fill();
    return c;
  }

  /* ------------------------------------------------------------ the goal */
  A.goalBack = function (g) {
    g.fillStyle = 'rgba(20,30,40,.18)';
    g.fillRect(A.gx(-1) + 30, A.gy(1) + 30, 2 * GW - 60, GH - 30);
  };
  A.net = function (g, bulge) {
    var x0 = A.gx(-1), x1 = A.gx(1), y0 = A.gy(1), y1 = GY;
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.5;
    g.beginPath();
    for (var x = x0; x <= x1; x += 22) {
      var bx = bulge ? (x - bulge.x) : 0, push = bulge ? bulge.k * M.exp(-(bx * bx) / 9000) : 0;
      g.moveTo(x, y0); g.quadraticCurveTo(x + (bulge ? (x - bulge.x) * 0.05 : 0), (y0 + y1) / 2 - push * 0.3, x, y1);
    }
    for (var y = y0; y <= y1; y += 22) {
      var by = bulge ? (y - bulge.y) : 0, p2 = bulge ? bulge.k * M.exp(-(by * by) / 6000) : 0;
      g.moveTo(x0, y); g.quadraticCurveTo((x0 + x1) / 2, y - p2 * 0.25, x1, y);
    }
    g.stroke();
  };
  A.frame = function (g) {
    var x0 = A.gx(-1), x1 = A.gx(1), y0 = A.gy(1);
    g.fillStyle = '#ffffff'; g.strokeStyle = INK; g.lineWidth = 4;
    rr(g, x0 - 14, y0 - 14, 14, GH + 14, 5); g.fill(); g.stroke();
    rr(g, x1, y0 - 14, 14, GH + 14, 5); g.fill(); g.stroke();
    rr(g, x0 - 14, y0 - 14, x1 - x0 + 28, 14, 5); g.fill(); g.stroke();
  };

  /* ------------------------------------------------------------ characters */
  var SKIN = '#f5c99b';
  function face(g, s, mascot, t, mood) {
    // head
    var hr = s * 0.17;
    circle(g, 0, -s * 0.78, hr, mascot === 'mech' ? '#b8c4d6' : mascot === 'tiger' ? '#ffb347' : SKIN);
    g.strokeStyle = INK; g.lineWidth = s * 0.018; g.beginPath(); g.arc(0, -s * 0.78, hr, 0, TAU); g.stroke();
    if (mascot === 'tiger') {
      circle(g, -hr * 0.8, -s * 0.78 - hr * 0.85, hr * 0.32, '#ffb347'); circle(g, hr * 0.8, -s * 0.78 - hr * 0.85, hr * 0.32, '#ffb347');
      g.strokeStyle = INK; g.lineWidth = s * 0.012;
      [-0.5, 0, 0.5].forEach(function (k) { g.beginPath(); g.moveTo(k * hr, -s * 0.78 - hr); g.lineTo(k * hr * 0.8, -s * 0.78 - hr * 0.6); g.stroke(); });
    } else if (mascot === 'pirate') {
      g.fillStyle = '#1e1b2e'; g.beginPath(); g.moveTo(-hr * 1.3, -s * 0.78 - hr * 0.5); g.quadraticCurveTo(0, -s * 0.78 - hr * 2.1, hr * 1.3, -s * 0.78 - hr * 0.5); g.closePath(); g.fill();
      circle(g, 0, -s * 0.78 - hr * 1.05, hr * 0.18, '#fff');
    } else if (mascot === 'ninja') {
      g.fillStyle = '#2d1b5a'; g.beginPath(); g.arc(0, -s * 0.78, hr, 0, TAU); g.fill();
      g.fillStyle = SKIN; rr(g, -hr * 0.85, -s * 0.78 - hr * 0.35, hr * 1.7, hr * 0.6, hr * 0.3); g.fill();
      g.fillStyle = '#00f5d4'; g.fillRect(-hr, -s * 0.78 - hr * 0.55, hr * 2, hr * 0.18);
    } else if (mascot === 'mech') {
      g.fillStyle = '#00bbf9'; rr(g, -hr * 0.8, -s * 0.78 - hr * 0.35, hr * 1.6, hr * 0.5, hr * 0.2); g.fill();
      g.strokeStyle = INK; g.beginPath(); g.moveTo(0, -s * 0.78 - hr); g.lineTo(0, -s * 0.78 - hr * 1.5); g.stroke(); circle(g, 0, -s * 0.78 - hr * 1.55, hr * 0.15, '#f72585');
    } else if (mascot === 'king') {
      g.fillStyle = '#ffd32a'; g.beginPath(); g.moveTo(-hr * 0.8, -s * 0.78 - hr * 0.7); g.lineTo(-hr * 0.8, -s * 0.78 - hr * 1.5); g.lineTo(-hr * 0.3, -s * 0.78 - hr * 1.05); g.lineTo(0, -s * 0.78 - hr * 1.6); g.lineTo(hr * 0.3, -s * 0.78 - hr * 1.05); g.lineTo(hr * 0.8, -s * 0.78 - hr * 1.5); g.lineTo(hr * 0.8, -s * 0.78 - hr * 0.7); g.closePath(); g.fill(); g.stroke();
    } else if (mascot === 'hero') {
      g.fillStyle = '#3b2a1a'; g.beginPath(); g.arc(0, -s * 0.8, hr * 1.02, M.PI * 1.05, M.PI * 1.95); g.fill();
      g.fillStyle = '#ffd23f'; g.fillRect(-hr, -s * 0.78 - hr * 0.62, hr * 2, hr * 0.2);
    }
    if (mascot === 'pirate') { g.fillStyle = INK; g.beginPath(); g.ellipse(hr * 0.38, -s * 0.8, hr * 0.26, hr * 0.2, 0, 0, TAU); g.fill(); g.fillRect(-hr, -s * 0.86, hr * 2, hr * 0.07); }
    // eyes and mouth
    var ey = -s * 0.8, ex = hr * 0.38;
    if (mascot !== 'mech') {
      circle(g, -ex, ey, hr * 0.2, '#fff'); if (mascot !== 'pirate') circle(g, ex, ey, hr * 0.2, '#fff');
      var look = mood && mood.look || 0;
      circle(g, -ex + look * hr * 0.1, ey, hr * 0.1, INK); if (mascot !== 'pirate') circle(g, ex + look * hr * 0.1, ey, hr * 0.1, INK);
    } else { circle(g, -ex, ey, hr * 0.12, '#fff'); circle(g, ex, ey, hr * 0.12, '#fff'); }
    g.strokeStyle = INK; g.lineWidth = s * 0.014; g.beginPath();
    if (mood && mood.sad) g.arc(0, -s * 0.66, hr * 0.3, M.PI * 1.2, M.PI * 1.8);
    else g.arc(0, -s * 0.74, hr * 0.3, M.PI * 0.2, M.PI * 0.8);
    g.stroke();
  }
  // a keeper in goal: x, y = feet on the screen; s = height; pose.dive -1..1 (left/right), pose.k 0..1
  // how far into the dive, pose.reach a point (screen) the gloves stretch to
  A.keeper = function (g, x, y, s, team, gloves, pose, t, mascot) {
    pose = pose || {};
    var k = pose.k || 0, d = pose.dive || 0, hx = pose.hx, hy = pose.hy;
    g.save();
    g.translate(x, y);
    // shadow
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 0, s * 0.3, s * 0.06, 0, 0, TAU); g.fill();
    var lift = k * s * 0.25 * (pose.high ? 1.6 : 1), rot = d * k * 1.25;
    g.translate(d * k * s * 0.35, -lift);
    g.rotate(rot);
    var sway = M.sin(t * 5) * s * 0.02 * (1 - k);
    g.lineCap = 'round'; g.lineJoin = 'round';
    // legs
    g.strokeStyle = team.colors[1]; g.lineWidth = s * 0.1;
    g.beginPath(); g.moveTo(-s * 0.08, -s * 0.36); g.lineTo(-s * 0.14 - k * s * 0.08, -s * 0.04); g.moveTo(s * 0.08, -s * 0.36); g.lineTo(s * 0.14 + k * s * 0.08, -s * 0.04); g.stroke();
    g.fillStyle = INK; circle(g, -s * 0.15 - k * s * 0.08, -s * 0.03, s * 0.05, INK); circle(g, s * 0.15 + k * s * 0.08, -s * 0.03, s * 0.05, INK);
    // body
    rr(g, -s * 0.17, -s * 0.62 + sway, s * 0.34, s * 0.3, s * 0.08); g.fillStyle = team.colors[0]; g.fill();
    g.strokeStyle = INK; g.lineWidth = s * 0.015; g.stroke();
    g.fillStyle = team.colors[1]; g.fillRect(-s * 0.17, -s * 0.5 + sway, s * 0.34, s * 0.05);
    // arms up and out, toward the gloves
    var la = pose.arm != null ? pose.arm : 0.7;
    var gl = [[-s * 0.34 - k * s * 0.15, -s * 0.62 - la * s * 0.18], [s * 0.34 + k * s * 0.15, -s * 0.62 - la * s * 0.18]];
    if (hx != null) {
      // stretch both gloves toward the reach point (given in screen space)
      g.restore(); g.save();
      var bx = x + d * k * s * 0.35, by = y - lift - s * 0.55;
      arms(g, bx, by, hx, hy, s, team, gloves);
      g.translate(x + d * k * s * 0.35, y - lift); g.rotate(rot);
      body(g, s, team, sway);
      face(g, s, mascot, t, pose.mood);
      g.restore();
      return;
    }
    g.strokeStyle = SKIN; g.lineWidth = s * 0.07;
    g.beginPath(); g.moveTo(-s * 0.15, -s * 0.58); g.lineTo(gl[0][0], gl[0][1]); g.moveTo(s * 0.15, -s * 0.58); g.lineTo(gl[1][0], gl[1][1]); g.stroke();
    glove(g, gl[0][0], gl[0][1], s * 0.085, gloves); glove(g, gl[1][0], gl[1][1], s * 0.085, gloves);
    face(g, s, mascot, t, pose.mood);
    g.restore();
  };
  function body(g, s, team, sway) {
    rr(g, -s * 0.17, -s * 0.62 + sway, s * 0.34, s * 0.3, s * 0.08); g.fillStyle = team.colors[0]; g.fill();
    g.strokeStyle = INK; g.lineWidth = s * 0.015; g.stroke();
    g.fillStyle = team.colors[1]; g.fillRect(-s * 0.17, -s * 0.5 + sway, s * 0.34, s * 0.05);
  }
  function arms(g, bx, by, hx, hy, s, team, gloves) {
    var dx = hx - bx, dy = hy - by, L = M.sqrt(dx * dx + dy * dy) || 1, max = s * 0.62;
    if (L > max) { hx = bx + dx / L * max; hy = by + dy / L * max; }
    var nx = -dy / L * s * 0.08, ny = dx / L * s * 0.08;
    g.strokeStyle = SKIN; g.lineWidth = s * 0.07; g.lineCap = 'round';
    g.beginPath(); g.moveTo(bx - nx, by - ny); g.lineTo(hx - nx, hy - ny); g.moveTo(bx + nx, by + ny); g.lineTo(hx + nx, hy + ny); g.stroke();
    glove(g, hx - nx, hy - ny, s * 0.085, gloves); glove(g, hx + nx, hy + ny, s * 0.085, gloves);
  }
  function glove(g, x, y, r, colors) {
    circle(g, x, y, r, colors[0]);
    g.strokeStyle = INK; g.lineWidth = r * 0.25; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    g.fillStyle = colors[1]; g.fillRect(x - r * 0.7, y + r * 0.15, r * 1.4, r * 0.35);
  }
  A.glove = glove;
  // the striker seen from behind at the spot; k 0..1 run-up and kick
  A.kicker = function (g, x, y, s, team, mascot, k, t) {
    g.save();
    g.translate(x - (1 - k) * s * 0.5, y - (1 - k) * s * 0.05);
    g.fillStyle = 'rgba(0,0,0,.2)'; g.beginPath(); g.ellipse(0, 0, s * 0.22, s * 0.05, 0, 0, TAU); g.fill();
    var run = M.sin(t * 18) * (k > 0 && k < 1 ? 1 : 0), kickLeg = k >= 0.85 ? (k - 0.85) / 0.15 : 0;
    g.lineCap = 'round';
    g.strokeStyle = team.colors[1]; g.lineWidth = s * 0.09;
    g.beginPath(); g.moveTo(-s * 0.07, -s * 0.36); g.lineTo(-s * 0.1 + run * s * 0.06, -s * 0.03);
    g.moveTo(s * 0.07, -s * 0.36); g.lineTo(s * 0.12 + kickLeg * s * 0.18, -s * 0.03 - kickLeg * s * 0.14); g.stroke();
    circle(g, -s * 0.1 + run * s * 0.06, -s * 0.02, s * 0.05, INK); circle(g, s * 0.12 + kickLeg * s * 0.18, -s * 0.02 - kickLeg * s * 0.14, s * 0.05, '#ff4f8b');
    body(g, s, team, 0);
    g.fillStyle = '#ffffff'; g.font = '900 ' + M.round(s * 0.16) + 'px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('10', 0, -s * 0.47);
    g.strokeStyle = SKIN; g.lineWidth = s * 0.06;
    g.beginPath(); g.moveTo(-s * 0.16, -s * 0.58); g.lineTo(-s * 0.26, -s * 0.4 - run * s * 0.05); g.moveTo(s * 0.16, -s * 0.58); g.lineTo(s * 0.26, -s * 0.4 + run * s * 0.05); g.stroke();
    // the back of the head
    var hr = s * 0.17;
    circle(g, 0, -s * 0.78, hr, mascot === 'mech' ? '#b8c4d6' : mascot === 'tiger' ? '#ffb347' : SKIN);
    g.strokeStyle = INK; g.lineWidth = s * 0.015; g.beginPath(); g.arc(0, -s * 0.78, hr, 0, TAU); g.stroke();
    var hair = { tiger: '#ffb347', pirate: '#1e1b2e', ninja: '#2d1b5a', mech: '#00bbf9', king: '#ffd32a', hero: '#3b2a1a' }[mascot] || '#3b2a1a';
    g.fillStyle = hair; g.beginPath(); g.arc(0, -s * 0.8, hr, M.PI * 1.0, M.PI * 2.0); g.fill();
    g.restore();
  };

  /* ------------------------------------------------------------ the ball, aim and ring */
  A.ball = function (g, x, y, r, spin, fire) {
    if (fire) {
      for (var i = 0; i < 6; i++) { g.globalAlpha = 0.25; circle(g, x + (i - 3) * r * 0.1, y + i * r * 0.25, r * (1.6 - i * 0.15), i % 2 ? '#ffd23f' : '#ff5f1f'); }
      g.globalAlpha = 1;
    }
    circle(g, x, y, r, '#ffffff');
    g.save(); g.beginPath(); g.arc(x, y, r, 0, TAU); g.clip();
    g.fillStyle = INK;
    for (var k = 0; k < 5; k++) { var a = spin + k * TAU / 5; circle(g, x + M.cos(a) * r * 0.62, y + M.sin(a) * r * 0.62, r * 0.28, INK); }
    circle(g, x, y, r * 0.26, INK);
    g.restore();
    g.strokeStyle = INK; g.lineWidth = M.max(2, r * 0.12); g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
  };
  A.shadow = function (g, x, y, r) { g.fillStyle = 'rgba(0,0,0,.22)'; g.beginPath(); g.ellipse(x, y, r, r * 0.35, 0, 0, TAU); g.fill(); };
  A.reticle = function (g, x, y, t, color) {
    var r = 26 + M.sin(t * 6) * 3;
    g.strokeStyle = INK; g.lineWidth = 8; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    g.strokeStyle = color || '#ffd23f'; g.lineWidth = 5; g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    for (var i = 0; i < 4; i++) { var a = i * M.PI / 2; g.beginPath(); g.moveTo(x + M.cos(a) * (r - 10), y + M.sin(a) * (r - 10)); g.lineTo(x + M.cos(a) * (r + 12), y + M.sin(a) * (r + 12)); g.stroke(); }
    circle(g, x, y, 5, color || '#ffd23f');
  };
  // the power ring around the ball: size 1..0, green when it hugs the ball
  A.ring = function (g, x, y, r, size) {
    var R = r * (1.15 + size * 2.4), good = M.abs(size - 0.18) < 0.07;
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 6; g.beginPath(); g.arc(x, y, r * (1.15 + 0.18 * 2.4), 0, TAU); g.stroke();
    g.strokeStyle = good ? '#3ddc84' : size < 0.11 ? '#ff4d6d' : '#ffd23f'; g.lineWidth = good ? 10 : 7;
    g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke();
  };
  // the trail of dots from the ball to the aim
  A.path = function (g, x0, y0, x1, y1) {
    g.fillStyle = 'rgba(255,255,255,.75)';
    for (var i = 1; i < 12; i++) { var f = i / 12, x = x0 + (x1 - x0) * f, y = y0 + (y1 - y0) * f - M.sin(f * M.PI) * 60; circle(g, x, y, 4 - f * 2, 'rgba(255,255,255,.75)'); }
  };
  // a glance marker: a soft spotlight where the kicker looks
  A.glance = function (g, x, y, a) {
    g.globalAlpha = a;
    var gr = g.createRadialGradient(x, y, 4, x, y, 70);
    gr.addColorStop(0, 'rgba(255,240,120,.9)'); gr.addColorStop(1, 'rgba(255,240,120,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, 70, 0, TAU); g.fill();
    g.globalAlpha = 1;
  };
})();

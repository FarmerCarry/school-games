/* ركلة البطولة — the drawing: a camera behind the ball looking at the goal, the stadium and
 * its crowd, striped grass, the goal and its net, golden rings, the keeper (who leans and
 * dives), the defenders' wall (who jump), the kicker, the ball and its dotted guide. All in
 * picture px (1280×720); game.js sets the transform. */
(function () {
  'use strict';
  var FK = window.FK, A = FK.art = {};
  var W = 1280, H = 720, TAU = Math.PI * 2, GW = FK.GW, GH = FK.GH, R = FK.R;

  /* ------------------------------------------------------------ the camera */
  // On the line from the middle of the goal through the ball, a few metres behind it, so the
  // ball sits low in the middle of the picture and farther kicks show a smaller goal.
  A.camera = function (spot) {
    var len = Math.hypot(spot.x, spot.z) || 1, D = 7, cx = spot.x + spot.x / len * D, cz = spot.z + spot.z / len * D;
    var cy = 2.1, ty = 1.0, hd = Math.hypot(cx, cz);
    var yaw = Math.atan2(-cx, -cz), pitch = Math.atan2(cy - ty, hd);
    var f = 330 / ((cy - R) / D - (cy - ty) / hd);
    return { x: cx, y: cy, z: cz, cy: Math.cos(yaw), sy: Math.sin(yaw), cp: Math.cos(pitch), sp: Math.sin(pitch), f: f, oy: 330 };
  };
  A.P = function (cam, x, y, z) {
    var dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    var rx = dx * cam.cy - dz * cam.sy, rz = dx * cam.sy + dz * cam.cy;
    var ry = dy * cam.cp + rz * cam.sp, rz2 = -dy * cam.sp + rz * cam.cp;
    if (rz2 < 0.3) return null;
    return { x: W / 2 + cam.f * rx / rz2, y: cam.oy - cam.f * ry / rz2, s: cam.f / rz2 };
  };
  // The point of the goal plane (z = 0) under a picture point.
  A.unproject = function (cam, sx, sy) {
    var rx = (sx - W / 2) / cam.f, ry = (cam.oy - sy) / cam.f, rz = 1;
    var dy = ry * cam.cp - rz * cam.sp, rz1 = ry * cam.sp + rz * cam.cp;
    var dx = rx * cam.cy + rz1 * cam.sy, dz = -rx * cam.sy + rz1 * cam.cy;
    if (dz <= 0.001) return null;
    var t = -cam.z / dz;
    return { x: cam.x + dx * t, y: cam.y + dy * t };
  };

  function quad(c, cam, pts, fill) {
    var q = pts.map(function (p) { return A.P(cam, p[0], p[1], p[2]); });
    if (q.some(function (p) { return !p; })) return;
    c.beginPath(); c.moveTo(q[0].x, q[0].y);
    for (var i = 1; i < q.length; i++) c.lineTo(q[i].x, q[i].y);
    c.closePath(); c.fillStyle = fill; c.fill();
  }
  function line(c, cam, a, b, color, width) {
    var p = A.P(cam, a[0], a[1], a[2]), q = A.P(cam, b[0], b[1], b[2]);
    if (!p || !q) return;
    c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
  }

  /* ------------------------------------------------------------ the stadium */
  // The still part: sky, stands and crowd, grass, lines and the goal (drawn once per kick).
  A.bake = function (c, cam, stadium, seed) {
    var sky = c.createLinearGradient(0, 0, 0, H * 0.5);
    sky.addColorStop(0, stadium.sky[0]); sky.addColorStop(1, stadium.sky[1]);
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    if (stadium.night) {
      c.fillStyle = '#ffffff';
      for (var s = 0; s < 40; s++) { var sx = (s * 337 + seed * 91) % W, sy2 = (s * 151) % 160; c.globalAlpha = 0.4 + (s % 3) * 0.2; c.fillRect(sx, sy2, 2, 2); }
      c.globalAlpha = 1;
    }
    // stands behind the goal: from the far edge of the pitch up
    var far = A.P(cam, 0, 0, 9) || { y: H * 0.45 }, top = Math.max(40, far.y - 210);
    c.fillStyle = '#2b2d55'; c.fillRect(0, top, W, far.y - top + 2);
    var rows = 7, rnd = seed * 9301 + 49297;
    for (var r = 0; r < rows; r++) {
      var y = top + 14 + r * ((far.y - top - 40) / rows);
      c.fillStyle = r % 2 ? '#34376a' : '#2f3160'; c.fillRect(0, y - 10, W, (far.y - top - 40) / rows);
      for (var x = 8 + (r % 2) * 9; x < W; x += 18) {
        rnd = (rnd * 16807) % 2147483647;
        c.fillStyle = stadium.crowd[rnd % stadium.crowd.length];
        c.beginPath(); c.arc(x, y, 6, 0, TAU); c.fill();
      }
    }
    // boards
    c.fillStyle = '#ffffff'; c.fillRect(0, far.y - 30, W, 26);
    c.fillStyle = stadium.shirt; c.font = '700 18px Fredoka, sans-serif'; c.textAlign = 'center'; c.direction = 'rtl';
    for (var bx = 120; bx < W; bx += 300) c.fillText('⚽ ركلة البطولة', bx, far.y - 11);
    if (stadium.night) {
      [[90, 40], [W - 90, 40]].forEach(function (p) {
        var g = c.createRadialGradient(p[0], p[1], 4, p[0], p[1], 160);
        g.addColorStop(0, 'rgba(255,255,220,0.9)'); g.addColorStop(1, 'rgba(255,255,220,0)');
        c.fillStyle = g; c.beginPath(); c.arc(p[0], p[1], 160, 0, TAU); c.fill();
      });
    }
    // grass stripes, far to near
    c.fillStyle = stadium.grass[1]; c.fillRect(0, far.y, W, H - far.y);
    for (var z = 9, k = 0; z > cam.z + 0.6; z -= 2.5, k++) {
      var z1 = Math.max(cam.z + 0.6, z - 2.5);
      quad(c, cam, [[-40, 0, z], [40, 0, z], [40, 0, z1], [-40, 0, z1]], stadium.grass[k % 2]);
    }
    // lines: goal line, 6-yard box, the big box, the spot
    c.lineCap = 'round';
    var white = 'rgba(255,255,255,0.85)';
    line(c, cam, [-30, 0, 0], [30, 0, 0], white, 3);
    [[9.16, 5.5], [20.16, 16.5]].forEach(function (b) {
      line(c, cam, [-b[0], 0, 0], [-b[0], 0, -b[1]], white, 3);
      line(c, cam, [b[0], 0, 0], [b[0], 0, -b[1]], white, 3);
      line(c, cam, [-b[0], 0, -b[1]], [b[0], 0, -b[1]], white, 3);
    });
    var spot = A.P(cam, 0, 0, -11);
    if (spot) { c.fillStyle = white; c.beginPath(); c.ellipse(spot.x, spot.y, spot.s * 0.12, spot.s * 0.05, 0, 0, TAU); c.fill(); }
    goal(c, cam);
  };
  function goal(c, cam) {
    // the net: back, top and sides
    c.save();
    var netCol = 'rgba(255,255,255,0.45)', D0 = 1.6, D1 = 0.9;
    quad(c, cam, [[-GW, 0, D0], [GW, 0, D0], [GW, GH, D1], [-GW, GH, D1]], 'rgba(30,40,70,0.25)');
    for (var x = -GW; x <= GW + 0.01; x += 0.4) line(c, cam, [x, 0, D0], [x, GH, D1], netCol, 1.2);
    for (var y = 0; y <= GH + 0.01; y += 0.35) { var d = D0 + (D1 - D0) * (y / GH); line(c, cam, [-GW, y, d], [GW, y, d], netCol, 1.2); }
    for (var z = 0; z <= D1 + 0.01; z += 0.3) line(c, cam, [-GW, GH, z], [GW, GH, z], netCol, 1.2);
    [-GW, GW].forEach(function (sx) {
      for (var zz = 0; zz <= D0 + 0.01; zz += 0.3) line(c, cam, [sx, 0, zz], [sx, GH, Math.min(zz, D1)], netCol, 1.2);
    });
    // posts and bar
    c.lineCap = 'round';
    var a = A.P(cam, -GW, 0, 0), b = A.P(cam, -GW, GH, 0), d2 = A.P(cam, GW, GH, 0), e = A.P(cam, GW, 0, 0);
    if (a && b && d2 && e) {
      c.strokeStyle = '#c9cfe0'; c.lineWidth = Math.max(5, a.s * 0.14);
      c.beginPath(); c.moveTo(a.x + 2, a.y); c.lineTo(b.x + 2, b.y + 2); c.lineTo(d2.x + 2, d2.y + 2); c.lineTo(e.x + 2, e.y); c.stroke();
      c.strokeStyle = '#ffffff'; c.lineWidth = Math.max(4, a.s * 0.12);
      c.beginPath(); c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); c.lineTo(d2.x, d2.y); c.lineTo(e.x, e.y); c.stroke();
    }
    c.restore();
  }

  /* ------------------------------------------------------------ people */
  function person(c, p, h, shirt, o) {
    // p: projected feet point; h: height in metres; o: { face, arms ('up'|'cover'|'side'), number, back, tilt, lift }
    var s = p.s, u = h * s;
    c.save();
    c.translate(p.x, p.y);
    if (o.tilt) c.rotate(o.tilt);
    c.translate(0, -(o.lift || 0) * s);
    var w = 0.5 * s;
    // legs
    c.fillStyle = o.shorts || '#1c1a3a';
    c.fillRect(-w * 0.42, -u * 0.48, w * 0.36, u * 0.48);
    c.fillRect(w * 0.06, -u * 0.48, w * 0.36, u * 0.48);
    c.fillStyle = '#fff'; c.fillRect(-w * 0.44, -u * 0.08, w * 0.4, u * 0.08); c.fillRect(w * 0.04, -u * 0.08, w * 0.4, u * 0.08);
    // body
    c.fillStyle = shirt; c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = Math.max(1, s * 0.03);
    c.beginPath(); c.roundRect(-w / 2, -u * 0.86, w, u * 0.42, w * 0.2); c.fill(); c.stroke();
    if (o.number && o.back) { c.fillStyle = '#fff'; c.font = '700 ' + Math.round(u * 0.2) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText(o.number, 0, -u * 0.58); }
    // arms
    c.strokeStyle = o.skin || '#f2c49b'; c.lineWidth = Math.max(2, w * 0.22); c.lineCap = 'round';
    c.beginPath();
    if (o.arms === 'up') { c.moveTo(-w * 0.45, -u * 0.8); c.lineTo(-w * 0.95, -u * 1.05); c.moveTo(w * 0.45, -u * 0.8); c.lineTo(w * 0.95, -u * 1.05); }
    else if (o.arms === 'cover') { c.moveTo(-w * 0.45, -u * 0.8); c.lineTo(-w * 0.12, -u * 0.62); c.moveTo(w * 0.45, -u * 0.8); c.lineTo(w * 0.12, -u * 0.62); }
    else { c.moveTo(-w * 0.45, -u * 0.8); c.lineTo(-w * 0.7, -u * 0.5); c.moveTo(w * 0.45, -u * 0.8); c.lineTo(w * 0.7, -u * 0.5); }
    c.stroke();
    if (o.gloves) {
      c.fillStyle = o.gloves;
      var gy = o.arms === 'up' ? -u * 1.05 : -u * 0.5, gx = o.arms === 'up' ? w * 0.95 : w * 0.7;
      c.beginPath(); c.arc(-gx, gy, w * 0.2, 0, TAU); c.arc(gx, gy, w * 0.2, 0, TAU); c.fill();
    }
    // head
    var hr = w * 0.36, hy = -u * 0.86 - hr * 0.9;
    c.fillStyle = o.skin || '#f2c49b'; c.beginPath(); c.arc(0, hy, hr, 0, TAU); c.fill();
    c.fillStyle = o.hair || '#3b2a20'; c.beginPath(); c.arc(0, hy - hr * 0.2, hr, Math.PI, TAU); c.fill();
    if (!o.back && s > 6) {
      c.fillStyle = '#1c1a3a'; c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1, s * 0.025);
      if (o.face === 'scared') { c.beginPath(); c.moveTo(-hr * 0.55, hy); c.lineTo(-hr * 0.15, hy); c.moveTo(hr * 0.15, hy); c.lineTo(hr * 0.55, hy); c.stroke(); }
      else { c.beginPath(); c.arc(-hr * 0.35, hy + hr * 0.05, hr * 0.13, 0, TAU); c.arc(hr * 0.35, hy + hr * 0.05, hr * 0.13, 0, TAU); c.fill(); }
      c.beginPath();
      if (o.face === 'sad') c.arc(0, hy + hr * 0.62, hr * 0.28, 1.15 * Math.PI, 1.85 * Math.PI);
      else if (o.face === 'happy') c.arc(0, hy + hr * 0.3, hr * 0.32, 0.15 * Math.PI, 0.85 * Math.PI);
      else c.arc(0, hy + hr * 0.45, hr * 0.12, 0, TAU);
      c.stroke();
    }
    c.restore();
  }
  A.keeper = function (c, cam, st, mood) {
    var K = st.keeper, p = A.P(cam, K.x, 0, FK.KEEPER_Z);
    if (!p) return;
    var dive = K.dive, bounce = st.phase === 'aim' || st.phase === 'charge' ? Math.abs(Math.sin(st.t * 5)) * 0.06 : 0;
    person(c, p, 1.9, st.stadium.kit, {
      tilt: dive * 1.15, lift: Math.abs(dive) * 0.45 + bounce, arms: 'up', gloves: '#ffffff', face: mood, shorts: '#1c1a3a', hair: '#1c1a3a'
    });
  };
  A.wall = function (c, cam, st, mood) {
    var men = FK.wallMen(st), w = st.wall;
    for (var i = 0; i < men.length; i++) {
      var p = A.P(cam, men[i], 0, w.z);
      if (!p) continue;
      person(c, p, 1.8, st.stadium.shirt, { lift: st.wallJump, arms: 'cover', face: mood === 'hit' ? 'sad' : 'scared', hair: i % 2 ? '#3b2a20' : '#1c1a3a' });
    }
  };
  A.kicker = function (c, cam, st, kickT) {
    var p = A.P(cam, st.spot.x - 0.95 + Math.min(1, kickT * 4) * 0.4, 0, st.spot.z - 1.1 + Math.min(1, kickT * 4) * 0.7);
    if (!p) return;
    person(c, p, 1.45, st.mode2 ? '#3da9ff' : '#ff5d5d', { back: true, number: st.number || '10', arms: 'side', hair: '#3b2a20' });
  };

  /* ------------------------------------------------------------ the ball and the aim */
  A.ballSkin = function (id) {
    return { classic: ['#ffffff', '#1c1a3a'], sun: ['#ffe14d', '#ff8a3d'], galaxy: ['#5b4bb7', '#ffffff'], fire: ['#ff5d2e', '#ffe14d'], rainbow: ['rainbow', '#ffffff'] }[id] || ['#ffffff', '#1c1a3a'];
  };
  A.ball = function (c, cam, b, skin, t) {
    var sh = A.P(cam, b.x, 0, b.z), p = A.P(cam, b.x, b.y, b.z);
    if (!p) return;
    if (sh) { c.fillStyle = 'rgba(0,0,0,0.28)'; c.beginPath(); c.ellipse(sh.x, sh.y, Math.max(3, R * sh.s * 1.1), Math.max(1.5, R * sh.s * 0.4), 0, 0, TAU); c.fill(); }
    var r = Math.max(3, R * p.s), col = A.ballSkin(skin);
    c.save();
    c.translate(p.x, p.y);
    if (col[0] === 'rainbow') {
      var g = c.createLinearGradient(-r, -r, r, r), h = (t * 120) % 360;
      g.addColorStop(0, 'hsl(' + h + ',90%,60%)'); g.addColorStop(1, 'hsl(' + (h + 180) % 360 + ',90%,60%)');
      c.fillStyle = g;
    } else c.fillStyle = col[0];
    c.strokeStyle = '#1c1a3a'; c.lineWidth = Math.max(1, r * 0.12);
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = col[1];
    c.rotate(b.rot || 0);
    for (var k = 0; k < 5; k++) {
      var a = k * TAU / 5;
      c.beginPath(); c.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, r * 0.22, 0, TAU); c.fill();
    }
    c.beginPath(); c.arc(0, 0, r * 0.26, 0, TAU); c.fill();
    c.restore();
  };
  A.trail = function (c, cam, pts) {
    for (var i = 0; i < pts.length; i++) {
      var p = A.P(cam, pts[i].x, pts[i].y, pts[i].z);
      if (!p) continue;
      c.fillStyle = 'rgba(255,255,255,' + (i / pts.length) * 0.5 + ')';
      c.beginPath(); c.arc(p.x, p.y, Math.max(1.5, R * p.s * 0.7), 0, TAU); c.fill();
    }
  };
  A.guide = function (c, cam, pts) {
    for (var i = 1; i < pts.length; i++) {
      var p = A.P(cam, pts[i].x, pts[i].y, pts[i].z);
      if (!p) continue;
      c.fillStyle = 'rgba(255,255,255,' + (0.85 - i / pts.length * 0.6) + ')';
      c.beginPath(); c.arc(p.x, p.y, Math.max(2, R * p.s * 0.45), 0, TAU); c.fill();
    }
  };
  A.reticle = function (c, cam, aim, t, inGoal) {
    var p = A.P(cam, aim.x, aim.y, 0);
    if (!p) return;
    var r = Math.max(12, 0.32 * p.s), col = inGoal ? '#5dffb0' : '#ff6b6b';
    c.save();
    c.translate(p.x, p.y);
    c.strokeStyle = '#1c1a3a'; c.lineWidth = 6;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.strokeStyle = col; c.lineWidth = 3;
    c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
    c.rotate(t * 1.5);
    for (var k = 0; k < 4; k++) { c.rotate(TAU / 4); c.beginPath(); c.moveTo(r * 0.45, 0); c.lineTo(r * 1.35, 0); c.stroke(); }
    c.restore();
  };
  A.rings = function (c, cam, st) {
    st.tx.forEach(function (tg) {
      if (tg.hit) return;
      var p = A.P(cam, tg.x, tg.y, 0);
      if (!p) return;
      var r = FK.RING_R * p.s;
      c.save();
      c.strokeStyle = 'rgba(255,210,63,0.35)'; c.lineWidth = r * 0.5; c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.stroke();
      c.strokeStyle = '#ffd23f'; c.lineWidth = Math.max(3, r * 0.2); c.beginPath(); c.arc(p.x, p.y, r, 0, TAU); c.stroke();
      c.strokeStyle = '#fff6c0'; c.lineWidth = 2; c.beginPath(); c.arc(p.x, p.y, r, st.t * 3, st.t * 3 + 1); c.stroke();
      c.restore();
    });
  };
  // The top corners glow: a goal there is a bonus point.
  A.corners = function (c, cam, t) {
    [-1, 1].forEach(function (sx) {
      var p = A.P(cam, sx * (GW - FK.CORNER / 2), GH - FK.CORNER / 2, 0);
      if (!p) return;
      var r = FK.CORNER * 0.5 * p.s;
      c.save();
      c.globalAlpha = 0.25 + 0.15 * Math.sin(t * 4);
      c.fillStyle = '#ffe14d'; c.beginPath(); c.roundRect(p.x - r, p.y - r, r * 2, r * 2, 6); c.fill();
      c.globalAlpha = 0.9; c.fillStyle = '#fff'; c.font = '700 ' + Math.round(r * 0.9) + 'px sans-serif'; c.textAlign = 'center'; c.fillText('★', p.x, p.y + r * 0.32);
      c.restore();
    });
  };
  A.windFlag = function (c, cam, wind, t) {
    if (!wind) return;
    var p = A.P(cam, -GW - 0.6, 0, 0.2), q = A.P(cam, -GW - 0.6, 3.6, 0.2);
    if (!p || !q) return;
    c.save();
    c.strokeStyle = '#eee'; c.lineWidth = 3; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(q.x, q.y); c.stroke();
    var len = 26 + Math.abs(wind) * 12, dir = wind > 0 ? 1 : -1;
    c.fillStyle = '#ff5d5d'; c.beginPath(); c.moveTo(q.x, q.y);
    for (var k = 0; k <= 6; k++) c.lineTo(q.x + dir * len * k / 6, q.y + Math.sin(t * 9 + k) * 3 + k * 0.5);
    for (var m = 6; m >= 0; m--) c.lineTo(q.x + dir * len * m / 6, q.y + 16 + Math.sin(t * 9 + m) * 3 - m * 0.5);
    c.closePath(); c.fill();
    c.restore();
  };
  // A net that bulges where the ball went in.
  A.netHit = function (c, cam, x, y, k) {
    if (k <= 0) return;
    var p = A.P(cam, x, y, 1.2);
    if (!p) return;
    c.save(); c.strokeStyle = 'rgba(255,255,255,' + 0.8 * k + ')'; c.lineWidth = 2;
    for (var i = 1; i <= 3; i++) { c.beginPath(); c.ellipse(p.x, p.y, p.s * 0.25 * i * (1.4 - k * 0.4), p.s * 0.2 * i * (1.4 - k * 0.4), 0, 0, TAU); c.stroke(); }
    c.restore();
  };
})();

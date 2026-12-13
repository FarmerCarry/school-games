/* Paint Tanks — ArtKit 2D cartoon drawing library (tanks, hats, splats, toy-block arenas,
 * destructible paint crates, pickups, barrels, boost pads, trophy). Exposes window.TS_ART. */
(function () {
  'use strict';

  var INK = '#1b1640', PI = Math.PI, TAU = PI * 2;
  var PAL = [
    ['green', '#3fd15d', '#1f8f3a', '#a4f5b0', '#35c957', 'الأخضر'],
    ['red', '#ff4f63', '#c02438', '#ffb0b8', '#ff3d55', 'الأحمر'],
    ['blue', '#3b8cff', '#1d55c4', '#aecdff', '#2f7dff', 'الأزرق'],
    ['yellow', '#ffc61f', '#c98600', '#ffe79a', '#ffb800', 'الأصفر']
  ].map(function (r) { return { id: r[0], main: r[1], dark: r[2], light: r[3], paint: r[4], name: r[5] }; });

  var THEMES = [
    ['ساحة الألعاب', '#ddf7ae', '#c8ee8e', '#b2df70', '#7c62ff', '#d4c6ff', '#4531b5', '#503fd1', '#6f5ee8', 'grass'],
    ['أرض الحلوى', '#fff1f7', '#ffe2ee', '#ffcce1', '#ff5fa8', '#ffa2cd', '#cc2f7a', '#db3e88', '#ee5da0', 'candy'],
    ['شاطئ الرمال', '#fff8dd', '#fbefc1', '#efdca0', '#14b8b1', '#74e3dc', '#0b8681', '#149fc4', '#29b6d9', 'beach'],
    ['مصنع الشوكولاتة', '#fff4e8', '#fae6d0', '#eed0b1', '#9c5a34', '#cd8d63', '#6b381b', '#7b4628', '#8d5636', 'choco'],
    ['مختبر الألوان', '#f2f6fd', '#e4ecf9', '#d2ddf2', '#4c5e94', '#8696c9', '#303e6b', '#313d68', '#414f80', 'lab'],
    ['نهائي الغروب', '#fff9ee', '#ffeed4', '#ffdcad', '#ff8626', '#ffba75', '#cf5c0b', '#e6671c', '#f58134', 'sun']
  ].map(function (r) { return { name: r[0], f1: r[1], f2: r[2], dot: r[3], wall: r[4], wtop: r[5], wside: r[6], bg: r[7], bg2: r[8], deco: r[9] }; });

  var HATS = [
    ['بدون', 0], ['قبعة الحفلة', 30], ['آذان القطة', 40], ['فيونكة', 40], ['زهرة', 50], ['مروحة', 70],
    ['هوائي', 80], ['قبعة الطاهي', 100], ['خوذة القرون', 120], ['قبعة الساحر', 150], ['التاج الذهبي', 0, 15]
  ].map(function (r) { return { name: r[0], price: r[1], stars: r[2] || 0 }; });

  var SPLATS = [['بقعة عادية', 0], ['نجمة', 60], ['قلب', 60], ['زهرة', 90], ['قوس قزح', 140]].map(function (r) { return { name: r[0], price: r[1] }; });

  var POWERS = {
    triple: { id: 'triple', name: 'طلقة ثلاثية!', color: '#ff9d00' },
    giant: { id: 'giant', name: 'كرة عملاقة!', color: '#a64dff' },
    speed: { id: 'speed', name: 'سرعة خارقة!', color: '#ffcc00' },
    shield: { id: 'shield', name: 'درع الفقاعة!', color: '#27c4ff' }
  };

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath(); c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r > 0 ? r : 0, 0, TAU); }
  function C(c, x, y, r, fl, st) { circle(c, x, y, r); if (fl) { c.fillStyle = fl; c.fill(); } if (st) c.stroke(); }
  function R(c, x, y, w, h, r, fl, st) { rr(c, x, y, w, h, r); if (fl) { c.fillStyle = fl; c.fill(); } if (st) c.stroke(); }
  function P(c, pts, fl, st, open) {
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    if (!open) c.closePath();
    if (fl) { c.fillStyle = fl; c.fill(); }
    if (st) c.stroke();
  }
  function artKit() { return window.Kit && Kit.art && Kit.art.sprite ? Kit.art : null; }
  function seedRand(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function star(c, x, y, R0, r) {
    c.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -PI / 2 + i * PI / 5, rad = i % 2 ? r : R0;
      if (i) c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else c.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    c.closePath();
  }
  function heart(c, x, y, s) {
    c.beginPath(); c.moveTo(x, y + s * 0.9);
    c.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.7, y - s * 1.2, x, y - s * 0.45);
    c.bezierCurveTo(x + s * 0.7, y - s * 1.2, x + s * 1.4, y - s * 0.1, x, y + s * 0.9); c.closePath();
  }

  /* ------------------------------------------------------------ hats */
  function drawHat(c, id, x, y, s, t) {
    if (!id) return;
    t = Kit.motion.reduced() ? 0 : (t || 0);
    c.save(); c.translate(x, y); c.scale(s, s);
    c.lineWidth = 2.5; c.strokeStyle = INK; c.lineJoin = 'round';
    var sd, i;
    switch (id) {
      case 1:
        P(c, [-10, 2, 0, -24, 10, 2], '#ff5fa8', 0);
        c.save(); c.clip(); c.fillStyle = '#ffe14d';
        for (i = -1; i < 3; i++) c.fillRect(-12, -20 + i * 8, 24, 3.5);
        c.restore(); c.stroke(); C(c, 0, -25, 4, '#5fe0ff', 1);
        break;
      case 2:
        for (sd = -1; sd <= 1; sd += 2) {
          P(c, [sd * 3, -2, sd * 12, -18, sd * 15, 0], '#6b5a7e', 1);
          P(c, [sd * 6, -3, sd * 11.5, -12, sd * 13, -3], '#ff9cc6', 0);
        }
        break;
      case 3:
        c.fillStyle = '#ff4f9a';
        for (sd = -1; sd <= 1; sd += 2) {
          c.beginPath(); c.moveTo(0, -6); c.quadraticCurveTo(sd * 10, -20, sd * 15, -12);
          c.quadraticCurveTo(sd * 16, -1, 0, -6); c.closePath(); c.fill(); c.stroke();
        }
        C(c, 0, -6, 4.5, '#ffd0e4', 1);
        break;
      case 4:
        c.save(); c.translate(6, -8); c.rotate(t * 0.8);
        for (i = 0; i < 6; i++) {
          c.save(); c.rotate(i * PI / 3); c.beginPath(); c.ellipse(0, -7, 4.5, 6.5, 0, 0, TAU);
          c.fillStyle = i % 2 ? '#fff' : '#fff0f7'; c.fill(); c.stroke(); c.restore();
        }
        C(c, 0, 0, 4.5, '#ffcf2e', 1); c.restore();
        break;
      case 5:
        c.beginPath(); c.arc(0, 0, 11, PI, 0); c.closePath(); c.fillStyle = '#3b8cff'; c.fill(); c.stroke();
        P(c, [0, -11, 0, -16], 0, 1, 1);
        c.beginPath(); c.ellipse(0, -17, Math.abs(Math.cos(t * 18) * 13) + 1, 2.6, 0, 0, TAU);
        c.fillStyle = '#ff4f63'; c.fill(); c.stroke();
        break;
      case 6:
        var wob = Math.sin(t * 5) * 3;
        c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(wob * 0.5, -10, wob, -20); c.stroke();
        C(c, wob, -22, 5, '#ff4f63', 1); C(c, wob - 1.5, -23.5, 1.6, '#fff', 0);
        break;
      case 7:
        R(c, -8, -8, 16, 9, 2, '#fff', 1);
        c.fillStyle = '#fff';
        c.beginPath(); c.arc(-6, -13, 6, 0, TAU); c.arc(6, -13, 6, 0, TAU); c.arc(0, -18, 7, 0, TAU); c.fill();
        c.stroke();
        break;
      case 8:
        for (sd = -1; sd <= 1; sd += 2) {
          c.beginPath(); c.moveTo(sd * 8, -5); c.quadraticCurveTo(sd * 20, -6, sd * 17, -20);
          c.quadraticCurveTo(sd * 14, -10, sd * 5, -10); c.closePath(); c.fillStyle = '#fff8e0'; c.fill(); c.stroke();
        }
        c.beginPath(); c.arc(0, 0, 11, PI, 0); c.closePath(); c.fillStyle = '#c3c9dc'; c.fill(); c.stroke();
        break;
      case 9:
        c.beginPath(); c.moveTo(-13, 0); c.quadraticCurveTo(0, 4, 13, 0); c.lineTo(3, -6);
        c.quadraticCurveTo(4, -22, 12, -28); c.quadraticCurveTo(-4, -26, -4, -6); c.closePath();
        c.fillStyle = '#6a3cff'; c.fill(); c.stroke();
        c.fillStyle = '#ffe14d'; star(c, 1, -12, 3.6, 1.6); c.fill();
        break;
      case 10:
        P(c, [-12, 0, -13, -14, -6, -7, 0, -18, 6, -7, 13, -14, 12, 0], '#ffcc1f', 1);
        C(c, 0, -3, 2.6, '#ff3d6e', 0); C(c, 0, -19, 2.4, '#5fe0ff', 0);
        break;
    }
    c.restore();
  }

  /* ------------------------------------------------------------ tanks */
  function paintHull(c, pal) {
    c.lineWidth = 3; c.strokeStyle = INK; c.lineJoin = 'round';
    for (var sd = -1; sd <= 1; sd += 2) {
      R(c, -21, sd * 15 - 6, 42, 12, 6, '#3a3354', 1);
      R(c, -18, sd * 15 - 3.5, 36, 7, 3.5, '#625a82', 0);
    }
    R(c, -18, -13, 36, 26, 9, pal.main, 1);
    c.globalAlpha = 0.8; R(c, -12, -9.5, 18, 6, 3, pal.light, 0);
    c.globalAlpha = 0.42; R(c, -12, 5, 24, 4.5, 2, pal.dark, 0); c.globalAlpha = 1;
  }
  function paintTurret(c, pal) {
    c.lineWidth = 3; c.strokeStyle = INK; c.lineJoin = 'round';
    C(c, -1, 0, 13.5, pal.main, 1);
    c.globalAlpha = 0.85; C(c, -5.5, -4.5, 4.5, pal.light, 0); c.globalAlpha = 1;
    for (var e = -1; e <= 1; e += 2) {
      c.save(); c.translate(4, e * 5.5);
      c.beginPath(); c.ellipse(0, 0, 4.8, 5.2, 0, 0, TAU);
      c.fillStyle = '#fff'; c.fill(); c.lineWidth = 2; c.stroke();
      C(c, 1.8, 0.2, 2.4, INK, 0); C(c, 2.5, -1, 0.9, '#fff', 0);
      c.restore();
    }
  }
  function paintBarrel(c, pal) {
    c.lineWidth = 3; c.strokeStyle = INK; c.lineJoin = 'round';
    R(c, -12, -5, 22, 10, 4, '#f7f4ff', 1);
    R(c, 3, -7, 10, 14, 4.5, pal.paint, 1);
    c.fillStyle = pal.light; c.fillRect(-7, -2.5, 10, 2.4);
  }
  function spr(k, w, h, fn) { var a = artKit(); return a ? a.sprite(k, w, h, fn) : null; }
  function partSpr(tag, w, h, fn, pal) {
    return spr('ts2-' + tag + ':' + pal.id, w, h, function (c, ww, hh) {
      c.save(); c.translate(ww / 2, hh / 2); fn(c, pal); c.restore();
    });
  }
  function splatSprite(color, style, variant) {
    variant = ((variant % 3) + 3) % 3; style = style || 0;
    return spr('ts2-splat:' + color + ':' + style + ':' + variant, 100, 100, function (c) {
      drawSplat(c, 50, 50, 36, color, style, seedRand(variant * 97 + style * 13 + (color.charCodeAt(1) || 1)));
    });
  }

  function drawTank(c, o) {
    var pal = o.pal, sc = o.scale == null ? 1 : o.scale;
    if (sc <= 0.01 || !pal) return;
    var a = artKit(), dead = o.dead || 0;
    if (a) a.shadow(c, o.x - 26 * sc, o.y - 4 * sc, 52 * sc, 30 * sc, dead > 0 ? 0.22 : 0.45);
    if (dead > 0.02) {
      var pop = dead < 0.35 ? 1 + dead * 1.1 : Math.max(0, 1.38 * (1 - (dead - 0.35) / 0.65));
      if (pop > 0.04) {
        var sp = splatSprite(o.paint || pal.paint, 0, 1);
        if (sp && sp.canvas && a) a.blit(c, sp, o.x, o.y, { sx: sc * pop * 0.9, sy: sc * pop * 0.8 });
      }
      return;
    }

    var hull = partSpr('hull', 64, 56, paintHull, pal);
    var turret = partSpr('turret', 40, 40, paintTurret, pal);
    var barrel = partSpr('barrel', 36, 24, paintBarrel, pal);
    var sq = o.sq || 0, recoil = Math.min(1, o.recoil || 0), sx = 1 - sq * 0.14, sy = 1 + sq * 0.12;
    var aimA = o.a || 0, bodyA = o.bodyA != null ? o.bodyA : aimA;
    var blinkInv = o.invuln > 0 && Math.floor((o.t || 0) * 16) % 2 === 0;

    c.save(); if (blinkInv) c.globalAlpha = 0.6;
    c.translate(o.x, o.y); c.rotate(bodyA); c.scale(sc * sx, sc * sy);
    if (hull && hull.canvas && a) a.blit(c, hull, 0, 0); else paintHull(c, pal);
    c.restore();

    c.save(); if (blinkInv) c.globalAlpha = 0.6;
    c.translate(o.x, o.y); c.rotate(aimA); c.scale(sc * sx, sc * sy);
    if (barrel && barrel.canvas && a) a.blit(c, barrel, 17 - recoil * 7, 0);
    else { c.save(); c.translate(17 - recoil * 7, 0); paintBarrel(c, pal); c.restore(); }
    if (turret && turret.canvas && a) a.blit(c, turret, 0, 0); else paintTurret(c, pal);
    if (o.blink) for (var e2 = -1; e2 <= 1; e2 += 2) R(c, 0, e2 * 5.5 - 4, 9.5, 8, 3, pal.main, 0);
    if (o.flash > 0) { c.globalAlpha = Math.min(0.85, o.flash); R(c, -22, -20, 46, 40, 12, '#fff', 0); }
    c.restore();

    if (o.muzzle > 0 && a) {
      var reach = (30 - recoil * 6) * sc;
      a.blit(c, a.glow(pal.paint, 22), o.x + Math.cos(aimA) * reach, o.y + Math.sin(aimA) * reach, { alpha: Math.min(0.85, o.muzzle), sx: 0.6, sy: 0.6 });
    }
    if (o.hat) {
      drawHat(c, o.hat, o.x - 1.5 * Math.cos(aimA) * sc, o.y - 1.5 * Math.sin(aimA) * sc - 9 * sc, 0.92 * sc, o.t);
    }
    // 2-HP Golden Bumper Shield ring!
    if (o.hp > 1) {
      c.save();
      var p2 = Kit.motion.reduced() ? 1 : 1 + Math.sin((o.t || 0) * 5) * 0.03;
      var spin = Kit.motion.reduced() ? 0 : (o.t || 0) * 1.4;
      c.lineWidth = 3.5; c.lineCap = 'round'; c.strokeStyle = 'rgba(255,224,90,0.95)';
      for (var sa = 0; sa < 3; sa++) {
        var a0 = spin + (sa * TAU) / 3;
        c.beginPath(); c.arc(o.x, o.y, 27 * p2 * sc, a0, a0 + 1.15); c.stroke();
      }
      c.restore();
    }
    if (o.shieldT > 0) {
      var pulse = Kit.motion.reduced() ? 1 : 1 + Math.sin((o.t || 0) * 8) * 0.04;
      c.save();
      c.lineWidth = 3.2; c.strokeStyle = '#fff';
      C(c, o.x, o.y, 31 * pulse * sc, 'rgba(110,220,255,0.24)', 1);
      c.restore();
    }
  }

  /* ------------------------------------------------------------ splats & balls */
  function splatDrops(c, x, y, s, color, rnd) {
    c.fillStyle = color;
    for (var i = 0; i < 7; i++) {
      var a = rnd() * TAU, d = s * (1 + rnd() * 0.6);
      C(c, x + Math.cos(a) * d, y + Math.sin(a) * d, s * (0.07 + rnd() * 0.08), color, 0);
    }
  }
  function drawSplat(c, x, y, s, color, style, rnd) {
    rnd = rnd || Math.random; c.save(); c.globalAlpha = 0.88; c.fillStyle = color;
    if (style === 1) { c.save(); c.translate(x, y); c.rotate(rnd() * TAU); star(c, 0, 0, s * 1.05, s * 0.5); c.fill(); c.restore(); splatDrops(c, x, y, s, color, rnd); }
    else if (style === 2) { heart(c, x, y, s * 0.85); c.fill(); splatDrops(c, x, y, s, color, rnd); }
    else if (style === 3) {
      var r0 = rnd() * 6;
      for (var i = 0; i < 6; i++) { var a = r0 + i * PI / 3; c.beginPath(); c.ellipse(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.42, s * 0.27, a, 0, TAU); c.fill(); }
      C(c, x, y, s * 0.35, '#fff3a8', 0); splatDrops(c, x, y, s, color, rnd);
    } else if (style === 4) {
      ['#ff4f63', '#ff9d00', '#ffd21f', '#3fd15d', '#3b8cff', '#a64dff'].forEach(function (col, j) { C(c, x, y, s * (0.95 - j * 0.14), col, 0); });
      splatDrops(c, x, y, s, color, rnd);
    } else {
      C(c, x, y, s * 0.64, color, 0);
      for (var k = 0; k < 9; k++) {
        var aa = (k / 9) * TAU + rnd() * 0.5, d = s * (0.45 + rnd() * 0.3);
        C(c, x + Math.cos(aa) * d, y + Math.sin(aa) * d, s * (0.2 + rnd() * 0.18), color, 0);
      }
    }
    c.restore();
  }

  function drawBall(c, x, y, r, color, sq, ang) {
    c.save(); c.translate(x, y); c.rotate(ang || 0); c.scale(1 + (sq || 0) * 0.32, 1 - (sq || 0) * 0.28);
    c.lineWidth = Math.max(2.4, r * 0.28); c.strokeStyle = INK; C(c, 0, 0, r, color, 1); c.restore();
    C(c, x - r * 0.34, y - r * 0.36, r * 0.32, 'rgba(255,255,255,0.88)', 0);
  }

  /* ------------------------------------------------------------ power icons, destructible crates, pickups */
  function drawPowerIcon(c, id, x, y, s) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.lineWidth = 2.2; c.strokeStyle = INK; c.lineJoin = 'round'; c.lineCap = 'round';
    if (id === 'triple') {
      [-0.55, 0, 0.55].forEach(function (a) { C(c, Math.sin(a) * 8, -Math.cos(a) * 8 + 4, 4.2, '#ff9d00', 1); });
      C(c, 0, 9, 3, INK, 0);
    } else if (id === 'giant') {
      C(c, 0, 0, 10, '#a64dff', 1); C(c, -3.5, -3.5, 3, 'rgba(255,255,255,0.88)', 0);
    } else if (id === 'speed') {
      P(c, [2, -11, -7, 2, -1, 2, -3, 11, 7, -3, 1, -3], '#ffcc00', 1);
    } else {
      c.strokeStyle = '#1b9fd6'; c.lineWidth = 2.6; C(c, 0, 0, 10, 'rgba(120,220,255,0.65)', 1);
    }
    c.restore();
  }

  function drawDestructibleCrate(c, cr, t) {
    var s = cr.half, pw = POWERS[cr.power] || POWERS.triple;
    c.save(); c.translate(cr.x, cr.y);
    // Soft ground shadow
    c.fillStyle = 'rgba(27,22,64,0.22)';
    R(c, -s + 3, -s + 6, s * 2, s * 2, 10, 'rgba(27,22,64,0.22)', 0);
    // Wooden toy paint crate body
    c.lineWidth = 3.5; c.strokeStyle = INK;
    R(c, -s, -s, s * 2, s * 2, 10, '#f6c373', 1);
    R(c, -s + 5, -s + 5, s * 2 - 10, s * 2 - 10, 6, '#ffe0a8', 0);
    // Colorful paint band around crate
    c.fillStyle = pw.color;
    c.fillRect(-s + 4, -6, s * 2 - 8, 12);
    // Center medallion with power icon
    c.lineWidth = 2.5; c.strokeStyle = INK;
    C(c, 0, 0, 14, '#ffffff', 1);
    drawPowerIcon(c, pw.id, 0, 0, 0.82);
    c.restore();
  }

  function drawPickup(c, pu, t) {
    var pw = POWERS[pu.power] || POWERS.triple;
    var bob = Kit.motion.reduced() ? 0 : Math.sin(t * 5 + pu.id) * 3.5;
    c.save(); c.translate(pu.x, pu.y + bob);
    c.fillStyle = 'rgba(27,22,64,0.2)'; c.beginPath(); c.ellipse(0, 18 - bob * 0.5, 16, 6, 0, 0, TAU); c.fill();
    c.lineWidth = 3.5; c.strokeStyle = INK;
    C(c, 0, 0, 19, '#ffffff', 1);
    c.lineWidth = 3; c.strokeStyle = pw.color;
    C(c, 0, 0, 14.5, 0, 1);
    drawPowerIcon(c, pw.id, 0, 0, 1.0);
    c.restore();
  }

  /* ------------------------------------------------------------ toy arena floor & blocks */
  function drawToyFloor(c, arena, th, rnd) {
    var a = artKit();
    var sky = a && a.sky('ts2-bg:' + th.deco, 32, 180, [a.shade(th.bg, 0.16), th.bg, a.shade(th.bg2, -0.1)]);
    if (sky && sky.canvas) c.drawImage(sky.canvas, 0, 0, 1280, 720); else { c.fillStyle = th.bg; c.fillRect(0, 0, 1280, 720); }
    // Subtle diagonal candy stripes on outer frame
    c.save(); c.globalAlpha = 0.24;
    for (var i = -720; i < 1280; i += 72) P(c, [i, 0, i + 26, 0, i + 746, 720, i + 720, 720], th.bg2, 0);
    c.restore();

    var x = arena.x, y = arena.y, w = arena.w, h = arena.h;
    if (a) a.shadow(c, x - 18, y - 8, w + 36, h + 36, 0.48);
    // Chunky bumper arena border
    R(c, x - 18, y - 16, w + 36, h + 38, 28, INK, 0);
    R(c, x - 12, y - 6, w + 24, h + 28, 22, th.wside, 0);
    R(c, x - 12, y - 12, w + 24, h + 24, 22, th.wall, 0);
    R(c, x - 4, y - 4, w + 8, h + 8, 16, INK, 0);
    R(c, x, y, w, h, 12, th.f1, 0);

    // Bright checkerboard floor tiles (70px wide!)
    c.save(); rr(c, x, y, w, h, 12); c.clip();
    var tile = 70;
    c.fillStyle = th.f2;
    for (var ty = 0; ty < Math.ceil(h / tile); ty++) {
      for (var tx = 0; tx < Math.ceil(w / tile); tx++) {
        if ((tx + ty) % 2) c.fillRect(x + tx * tile, y + ty * tile, tile, tile);
      }
    }
    // Gentle center playmat ring & spawn pads
    c.strokeStyle = 'rgba(27,22,64,0.08)'; c.lineWidth = 4;
    circle(c, x + w / 2, y + h / 2, 110); c.stroke();
    c.beginPath(); c.moveTo(x + w / 2, y); c.lineTo(x + w / 2, y + h); c.stroke();
    // Cute floor dots
    rnd = rnd || seedRand(77);
    c.fillStyle = th.dot; c.globalAlpha = 0.35;
    for (var d = 0; d < 28; d++) {
      C(c, x + 30 + rnd() * (w - 60), y + 30 + rnd() * (h - 60), 4 + rnd() * 4, th.dot, 0);
    }
    c.restore();
  }

  function drawToyBlocks(c, blocks, th) {
    var a = artKit();
    for (var i = 0; i < blocks.length; i++) {
      var b = blocks[i], lip = 8;
      if (a) a.shadow(c, b.x - 2, b.y + 4, b.w + 4, b.h + lip, 0.35);
      R(c, b.x - 3, b.y - 3, b.w + 6, b.h + lip + 4, 15, INK, 0);
      R(c, b.x, b.y + 5, b.w, b.h + lip - 4, 12, th.wside, 0);
      R(c, b.x, b.y, b.w, b.h, 12, th.wall, 0);
      R(c, b.x + 5, b.y + 4, b.w - 10, Math.min(18, b.h * 0.34), 7, th.wtop, 0);
      // Toy brick studs on top!
      var cols = Math.max(1, Math.floor(b.w / 44)), rows = Math.max(1, Math.floor(b.h / 44));
      var sx = b.w / (cols + 1), sy = b.h / (rows + 1);
      c.fillStyle = 'rgba(255,255,255,0.28)';
      for (var ry = 1; ry <= rows; ry++) for (var rx = 1; rx <= cols; rx++) {
        C(c, b.x + rx * sx, b.y + ry * sy, 7, 'rgba(255,255,255,0.26)', 0);
      }
    }
  }

  function drawBarrel(c, b, t) {
    var pulse = Kit.motion.reduced() ? 1 : 1 + Math.sin(t * 6 + b.x) * 0.04, r = b.r || 18;
    c.save(); c.fillStyle = 'rgba(27,22,64,0.24)';
    c.beginPath(); c.ellipse(b.x + 2, b.y + r * 0.72, r * 0.95, r * 0.46, 0, 0, TAU); c.fill();
    c.translate(b.x, b.y); c.scale(pulse, pulse);
    c.lineWidth = 3.2; c.strokeStyle = INK; C(c, 0, 0, r, '#ff6b00', 1);
    c.lineWidth = 2; C(c, 0, 0, r * 0.66, '#ffe14d', 1);
    c.fillStyle = '#ff2a55'; star(c, 0, 0, r * 0.48, r * 0.22); c.fill();
    C(c, -r * 0.34, -r * 0.36, r * 0.22, 'rgba(255,255,255,0.75)', 0); c.restore();
  }

  function drawPad(c, pad, t) {
    var ready = pad.cd <= 0, ph = Kit.motion.reduced() ? 0 : (t * 4) % 1;
    c.save(); c.translate(pad.x, pad.y); c.lineWidth = 3; c.strokeStyle = ready ? '#ff9d00' : '#7b7899';
    R(c, -23, -23, 46, 46, 12, ready ? 'rgba(255,212,31,0.36)' : 'rgba(130,130,160,0.22)', 1);
    c.strokeStyle = ready ? '#ff8c00' : '#a7a4bf'; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
    for (var i = 0; i < 2; i++) {
      var off = ready ? (((i * 0.5 + ph) % 1) - 0.5) * 14 : (i - 0.5) * 9;
      P(c, [-9, off + 4, 0, off - 4, 9, off + 4], 0, 1, 1);
    }
    c.restore();
  }

  function drawAimGuide(c, pts, color, t) {
    if (!pts || pts.length < 4) return;
    c.save();
    c.lineWidth = 4.5; c.lineCap = 'round'; c.strokeStyle = 'rgba(27,22,64,0.35)';
    c.setLineDash([10, 12]); c.lineDashOffset = Kit.motion.reduced() ? 0 : -t * 55;
    c.beginPath(); c.moveTo(pts[0], pts[1]);
    for (var i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
    c.stroke();
    c.lineWidth = 2.6; c.strokeStyle = color || '#fff'; c.stroke();
    c.setLineDash([]);
    // Bounce dot when ricochet segment exists
    if (pts.length >= 6) {
      C(c, pts[2], pts[3], 6, '#ffffff', 0);
      c.lineWidth = 2.5; c.strokeStyle = INK; C(c, pts[2], pts[3], 6, color || '#fff', 1);
    }
    c.restore();
  }

  function drawTrophy(c, x, y, s, t) {
    c.save(); c.translate(x, y); c.scale(s, s); c.lineWidth = 6; c.strokeStyle = INK; c.lineJoin = 'round';
    c.save(); c.rotate(t * 0.3);
    for (var i = 0; i < 12; i++) { c.rotate(PI / 6); P(c, [0, -40, -22, -240, 22, -240], 'rgba(255,240,150,0.32)', 0); }
    c.restore();
    [[14, INK], [7, '#ffcc1f']].forEach(function (w) {
      c.lineWidth = w[0]; c.strokeStyle = w[1];
      c.beginPath(); c.arc(-62, -40, 32, PI * 0.5, PI * 1.5); c.stroke();
      c.beginPath(); c.arc(62, -40, 32, -PI * 0.5, PI * 0.5); c.stroke();
    });
    c.lineWidth = 6; c.strokeStyle = INK;
    c.beginPath(); c.moveTo(-72, -86); c.lineTo(72, -86); c.quadraticCurveTo(70, 10, 0, 22); c.quadraticCurveTo(-70, 10, -72, -86); c.closePath();
    c.fillStyle = '#ffcc1f'; c.fill(); c.stroke();
    R(c, -14, 18, 28, 36, 6, '#f0b000', 1); R(c, -52, 52, 104, 28, 10, '#ffcc1f', 1); R(c, -64, 76, 128, 22, 10, '#8a5aff', 1);
    c.fillStyle = '#fff'; star(c, 0, -38, 26, 11); c.fill(); c.stroke(); c.restore();
  }

  window.TS_ART = {
    INK: INK, PAL: PAL, THEMES: THEMES, HATS: HATS, SPLATS: SPLATS, POWERS: POWERS,
    rr: rr, circle: circle, star: star, heart: heart, seedRand: seedRand,
    drawTank: drawTank, drawHat: drawHat, drawSplat: drawSplat, splatSprite: splatSprite,
    drawBall: drawBall, drawDestructibleCrate: drawDestructibleCrate, drawPickup: drawPickup,
    drawPowerIcon: drawPowerIcon, drawToyFloor: drawToyFloor, drawToyBlocks: drawToyBlocks,
    drawBarrel: drawBarrel, drawPad: drawPad, drawAimGuide: drawAimGuide, drawTrophy: drawTrophy
  };
})();

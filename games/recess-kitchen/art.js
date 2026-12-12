/* Recess Kitchen — Snack Pong Slam! Cartoon 2.5D canteen table renderer. */
(function () {
  'use strict';
  var RK = window.RK;
  var INK = '#3b2416';
  var bgCache = null, bgKey = '';

  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  function buildStaticBg(spicy) {
    var c = document.createElement('canvas');
    c.width = RK.W;
    c.height = RK.H;
    var g = c.getContext('2d');

    // Warm sunlit checkered canteen floor
    var tile = 64;
    for (var y = 0; y < RK.H; y += tile) {
      for (var x = 0; x < RK.W; x += tile) {
        var even = (((x / tile) | 0) + ((y / tile) | 0)) % 2 === 0;
        g.fillStyle = spicy
          ? (even ? '#ffe0b2' : '#ffbe7b')
          : (even ? '#fff6dd' : '#ffe5b4');
        g.fillRect(x, y, tile, tile);
      }
    }

    // Subtle sunlit diagonal rays
    g.save();
    g.fillStyle = 'rgba(255,255,235,0.28)';
    g.beginPath(); g.moveTo(0, 0); g.lineTo(220, 0); g.lineTo(130, RK.H); g.lineTo(0, RK.H); g.closePath(); g.fill();
    g.beginPath(); g.moveTo(1060, 0); g.lineTo(1280, 0); g.lineTo(1280, RK.H); g.lineTo(1160, RK.H); g.closePath(); g.fill();
    g.restore();

    // Cute side-margin cafeteria props (outside table rails — zero gameplay clutter)
    g.strokeStyle = INK;
    g.lineWidth = 3.5;
    // Left side: stacked pastel lunch trays & ketchup/mustard squeeze bottles
    var trayCols = ['#45b7ff', '#ffd23f', '#ff5964', '#3ddc84'];
    for (var ti = 0; ti < trayCols.length; ti++) {
      g.fillStyle = trayCols[ti];
      rr(g, 34, 150 + ti * 26, 98, 22, 8); g.fill(); g.stroke();
    }
    // Ketchup & mustard bottles (bottom-left)
    g.fillStyle = '#ff4d5a';
    rr(g, 42, 460, 38, 86, 14); g.fill(); g.stroke();
    g.fillStyle = '#fff5e0';
    rr(g, 49, 488, 24, 30, 5); g.fill();
    g.beginPath(); g.moveTo(54, 460); g.lineTo(61, 438); g.lineTo(68, 460); g.closePath(); g.fillStyle = '#ff4d5a'; g.fill(); g.stroke();

    g.fillStyle = '#ffd23f';
    rr(g, 92, 474, 38, 72, 14); g.fill(); g.stroke();
    g.fillStyle = '#fff9eb';
    rr(g, 99, 496, 24, 24, 5); g.fill();
    g.beginPath(); g.moveTo(104, 474); g.lineTo(111, 454); g.lineTo(118, 474); g.closePath(); g.fillStyle = '#ffd23f'; g.fill(); g.stroke();

    // Right side: serving plate with fork/spoon & warm coffee/juice pitchers
    g.fillStyle = '#fff';
    g.beginPath(); g.arc(1192, 232, 48, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = '#d8e2ef'; g.lineWidth = 3;
    g.beginPath(); g.arc(1192, 232, 32, 0, Math.PI * 2); g.stroke();
    // Cute potted kitchen herb (bottom-right)
    g.strokeStyle = INK; g.lineWidth = 3.5;
    g.fillStyle = '#3ddc84';
    g.beginPath();
    g.ellipse(1176, 488, 16, 24, -0.45, 0, Math.PI * 2);
    g.ellipse(1208, 488, 16, 24, 0.45, 0, Math.PI * 2);
    g.ellipse(1192, 476, 15, 26, 0, 0, Math.PI * 2);
    g.fill(); g.stroke();
    g.fillStyle = '#d96b38';
    rr(g, 1166, 504, 52, 44, 10); g.fill(); g.stroke();
    g.fillStyle = '#eb844c';
    rr(g, 1160, 498, 64, 14, 6); g.fill(); g.stroke();

    // Table drop shadow
    g.fillStyle = 'rgba(59, 36, 22, 0.24)';
    rr(g, RK.TABLE_L - 18, RK.TABLE_T - 6, RK.TABLE_W + 36, RK.TABLE_H + 34, 30);
    g.fill();

    // Honey-oak outer serving counter frame
    var frameGrad = g.createLinearGradient(0, RK.TABLE_T, 0, RK.TABLE_B);
    frameGrad.addColorStop(0, '#e59a4a');
    frameGrad.addColorStop(1, '#b86220');
    g.fillStyle = frameGrad;
    g.strokeStyle = INK;
    g.lineWidth = 5;
    rr(g, RK.TABLE_L - 20, RK.TABLE_T - 18, RK.TABLE_W + 40, RK.TABLE_H + 36, 28);
    g.fill(); g.stroke();

    // Inner canteen serving surface (warm smooth maple / subtle spicy glow)
    var surf = g.createLinearGradient(0, RK.TABLE_T, 0, RK.TABLE_B);
    if (spicy) {
      surf.addColorStop(0, '#ffd4b8');
      surf.addColorStop(0.5, '#ffe8d4');
      surf.addColorStop(1, '#ffd4b8');
    } else {
      surf.addColorStop(0, '#fff3db');
      surf.addColorStop(0.5, '#fffaf0');
      surf.addColorStop(1, '#e8f6ff');
    }
    g.fillStyle = surf;
    rr(g, RK.TABLE_L, RK.TABLE_T, RK.TABLE_W, RK.TABLE_H, 16);
    g.fill();

    // Subtle wood plank seams & half-court tints
    g.save();
    rr(g, RK.TABLE_L, RK.TABLE_T, RK.TABLE_W, RK.TABLE_H, 16);
    g.clip();

    // Top rival half warm coral tint, bottom player half crisp sky tint
    g.fillStyle = spicy ? 'rgba(255, 82, 82, 0.14)' : 'rgba(255, 96, 108, 0.08)';
    g.fillRect(RK.TABLE_L, RK.TABLE_T, RK.TABLE_W, RK.TABLE_H * 0.5);
    g.fillStyle = 'rgba(41, 168, 255, 0.08)';
    g.fillRect(RK.TABLE_L, RK.MID_Y, RK.TABLE_W, RK.TABLE_H * 0.5);

    // Subtle vertical serving counter slats
    g.strokeStyle = 'rgba(180, 128, 70, 0.10)';
    g.lineWidth = 2;
    for (var sx = RK.TABLE_L + 58; sx < RK.TABLE_R; sx += 58) {
      g.beginPath(); g.moveTo(sx, RK.TABLE_T); g.lineTo(sx, RK.TABLE_B); g.stroke();
    }

    // Midfield serving line & center placemat circle
    g.strokeStyle = 'rgba(195, 138, 72, 0.38)';
    g.lineWidth = 4;
    g.setLineDash([16, 12]);
    g.beginPath(); g.moveTo(RK.TABLE_L + 16, RK.MID_Y); g.lineTo(RK.TABLE_R - 16, RK.MID_Y); g.stroke();
    g.setLineDash([]);

    g.fillStyle = 'rgba(255, 255, 255, 0.65)';
    g.beginPath(); g.arc(RK.MID_X, RK.MID_Y, 72, 0, Math.PI * 2); g.fill();
    g.strokeStyle = spicy ? 'rgba(255, 71, 87, 0.45)' : 'rgba(255, 168, 52, 0.45)';
    g.lineWidth = 5;
    g.beginPath(); g.arc(RK.MID_X, RK.MID_Y, 72, 0, Math.PI * 2); g.stroke();

    // Subtle paddle track grooves for P1 & P2
    g.strokeStyle = 'rgba(41, 168, 255, 0.22)';
    g.lineWidth = 10;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(RK.TABLE_L + 42, RK.P1_Y); g.lineTo(RK.TABLE_R - 42, RK.P1_Y); g.stroke();
    g.strokeStyle = 'rgba(255, 87, 101, 0.22)';
    g.beginPath(); g.moveTo(RK.TABLE_L + 42, RK.P2_Y); g.lineTo(RK.TABLE_R - 42, RK.P2_Y); g.stroke();

    g.restore();

    // Brushed steel side rails & top/bottom corner bumpers (leaving goals open!)
    g.fillStyle = '#dde7f2';
    g.strokeStyle = INK;
    g.lineWidth = 4;
    // Left & right full rails
    rr(g, RK.TABLE_L - 12, RK.TABLE_T - 4, 14, RK.TABLE_H + 8, 7); g.fill(); g.stroke();
    rr(g, RK.TABLE_R - 2, RK.TABLE_T - 4, 14, RK.TABLE_H + 8, 7); g.fill(); g.stroke();
    // Top corner bumpers left & right of rival goal
    rr(g, RK.TABLE_L - 8, RK.TABLE_T - 12, RK.GOAL_L - RK.TABLE_L + 10, 14, 7); g.fill(); g.stroke();
    rr(g, RK.GOAL_R - 2, RK.TABLE_T - 12, RK.TABLE_R - RK.GOAL_R + 10, 14, 7); g.fill(); g.stroke();
    // Bottom corner bumpers left & right of player goal
    rr(g, RK.TABLE_L - 8, RK.TABLE_B - 2, RK.GOAL_L - RK.TABLE_L + 10, 14, 7); g.fill(); g.stroke();
    rr(g, RK.GOAL_R - 2, RK.TABLE_B - 2, RK.TABLE_R - RK.GOAL_R + 10, 14, 7); g.fill(); g.stroke();

    return c;
  }

  function drawGoal(ctx, side, w) {
    // side === 1 is TOP (Rival/P2 goal where P1 scores); side === 0 is BOTTOM (P1 goal)
    var isTop = side === 1;
    var chomp = w.goalChomp[side];
    var yEdge = isTop ? RK.TABLE_T : RK.TABLE_B;
    var main = isTop ? '#ff525e' : '#2596ff';
    var light = isTop ? '#ffa0a7' : '#85ceff';

    ctx.save();
    // Glowing goal zone mat inside table edge
    var glow = ctx.createLinearGradient(0, isTop ? yEdge : yEdge - 36, 0, isTop ? yEdge + 36 : yEdge);
    if (isTop) {
      glow.addColorStop(0, 'rgba(255, 82, 94, 0.34)');
      glow.addColorStop(1, 'rgba(255, 82, 94, 0)');
    } else {
      glow.addColorStop(0, 'rgba(37, 150, 255, 0)');
      glow.addColorStop(1, 'rgba(37, 150, 255, 0.30)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(RK.GOAL_L + 4, isTop ? yEdge : yEdge - 36, RK.GOAL_W - 8, 36);

    // Hungry serving pocket cavity
    var pocketH = 26;
    var py = isTop ? yEdge - pocketH : yEdge;
    ctx.fillStyle = '#381020';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    rr(ctx, RK.GOAL_L, py, RK.GOAL_W, pocketH, 10);
    ctx.fill(); ctx.stroke();

    // Animated chomping lunchbox teeth along rim!
    var toothY = isTop ? (yEdge - 4 + chomp * 8) : (yEdge + 4 - chomp * 8);
    ctx.fillStyle = '#fff';
    ctx.lineWidth = 2.8;
    for (var tx = RK.GOAL_L + 26; tx < RK.GOAL_R - 26; tx += 44) {
      ctx.beginPath();
      ctx.moveTo(tx, toothY);
      ctx.lineTo(tx + 12, toothY + (isTop ? 12 : -12));
      ctx.lineTo(tx + 24, toothY);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Colorful goalposts
    ctx.fillStyle = main;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(RK.GOAL_L, yEdge, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(RK.GOAL_R, yEdge, 13, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = light;
    ctx.beginPath(); ctx.arc(RK.GOAL_L - 3, yEdge - 3, 4.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(RK.GOAL_R - 3, yEdge - 3, 4.5, 0, Math.PI * 2); ctx.fill();

    // Subtle pulsing upward target chevrons into Rival's TOP goal so kids aim UP immediately!
    if (isTop && !w.duo) {
      var pulse = 0.45 + Math.sin(w.time * 5 + w.idleTime * 5) * 0.28;
      ctx.strokeStyle = 'rgba(255, 82, 94, ' + pulse.toFixed(2) + ')';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (var ci = -1; ci <= 1; ci++) {
        var cx = RK.MID_X + ci * 92;
        var cy = RK.TABLE_T + 26;
        ctx.beginPath();
        ctx.moveTo(cx - 12, cy + 7);
        ctx.lineTo(cx, cy - 5);
        ctx.lineTo(cx + 12, cy + 7);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawHat(ctx, hatId, r) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    if (hatId === 0) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(-r * 0.4, -r * 0.95, r * 0.34, 0, Math.PI * 2);
      ctx.arc(r * 0.4, -r * 0.95, r * 0.34, 0, Math.PI * 2);
      ctx.arc(0, -r * 1.12, r * 0.38, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8ef';
      rr(ctx, -r * 0.5, -r * 0.9, r, r * 0.36, 5); ctx.fill(); ctx.stroke();
    } else if (hatId === 1) {
      ctx.fillStyle = '#f2a444';
      ctx.beginPath(); ctx.arc(0, -r * 0.78, r * 0.54, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6ad44a';
      ctx.fillRect(-r * 0.56, -r * 0.78, r * 1.12, r * 0.14); ctx.strokeRect(-r * 0.56, -r * 0.78, r * 1.12, r * 0.14);
    } else if (hatId === 2) {
      ctx.fillStyle = '#ffbe3b';
      ctx.beginPath(); ctx.moveTo(-r * 0.62, -r * 0.64); ctx.lineTo(r * 0.62, -r * 0.64); ctx.lineTo(0, -r * 1.32); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#e03e2d';
      ctx.beginPath(); ctx.arc(0, -r * 0.88, r * 0.13, 0, Math.PI * 2); ctx.fill();
    } else if (hatId === 3) {
      ctx.fillStyle = '#ff6db8';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.92, r * 0.6, r * 0.26, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffe599';
      ctx.beginPath(); ctx.ellipse(0, -r * 0.92, r * 0.2, r * 0.08, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (hatId === 4) {
      ctx.fillStyle = '#d97a38';
      rr(ctx, -r * 0.54, -r * 1.18, r * 1.08, r * 0.56, 8); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#5c3b28';
      rr(ctx, r * 0.5, -r * 0.96, r * 0.54, r * 0.16, 5); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-r * 0.54, -r * 0.64); ctx.lineTo(-r * 0.62, -r * 1.24);
      ctx.lineTo(-r * 0.2, -r * 0.92); ctx.lineTo(0, -r * 1.36);
      ctx.lineTo(r * 0.2, -r * 0.92); ctx.lineTo(r * 0.62, -r * 1.24);
      ctx.lineTo(r * 0.54, -r * 0.64); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawChefPaddle(ctx, pad, w) {
    var isP1 = pad.side === 0;
    var dirY = isP1 ? -1 : 1; // Facing direction toward center table
    var main = isP1 ? '#29a8ff' : '#ff5765';
    var light = isP1 ? '#91d8ff' : '#ffa1aa';
    var lungeOff = pad.lunge * 24 * dirY;
    var py = pad.y + lungeOff;

    ctx.save();

    // Golden/Cyan Flip-Shot shockwave arc when slamming!
    if (pad.flipT > 0.02) {
      var frac = pad.flipT / 0.24;
      ctx.save();
      ctx.strokeStyle = isP1 ? ('rgba(255, 210, 63, ' + (frac * 0.9).toFixed(2) + ')') : ('rgba(255, 110, 120, ' + (frac * 0.9).toFixed(2) + ')');
      ctx.lineWidth = 10 * frac + 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      var arcY = py + dirY * (24 + (1 - frac) * 34);
      ctx.moveTo(pad.x - pad.hw * 0.92, arcY - dirY * 8);
      ctx.quadraticCurveTo(pad.x, arcY + dirY * 26, pad.x + pad.hw * 0.92, arcY - dirY * 8);
      ctx.stroke();
      ctx.restore();
    }

    // Spatula drop shadow
    ctx.fillStyle = 'rgba(59, 36, 22, 0.22)';
    rr(ctx, pad.x - pad.hw + 4, py - pad.hh + 6, pad.hw * 2, pad.hh * 2, 14);
    ctx.fill();

    // Giant gleaming metal Spatula Paddle blade!
    ctx.save();
    ctx.translate(pad.x, py);
    ctx.scale(pad.squashX, pad.squashY);

    var bladeGrad = ctx.createLinearGradient(0, -pad.hh, 0, pad.hh);
    bladeGrad.addColorStop(0, '#f4f8fc');
    bladeGrad.addColorStop(0.55, '#d5e2f0');
    bladeGrad.addColorStop(1, '#a9bdd4');
    ctx.fillStyle = bladeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    rr(ctx, -pad.hw, -pad.hh, pad.hw * 2, pad.hh * 2, 14);
    ctx.fill(); ctx.stroke();

    // Team-colored bumper grip edge on striking face!
    ctx.fillStyle = main;
    rr(ctx, -pad.hw + 8, isP1 ? -pad.hh + 3 : pad.hh - 10, pad.hw * 2 - 16, 7, 3.5);
    ctx.fill();

    // Crisp metallic spatula ventilation slots
    ctx.fillStyle = '#6f829c';
    for (var sIdx = -2; sIdx <= 2; sIdx++) {
      rr(ctx, sIdx * 26 - 9, -4, 18, 8, 4);
      ctx.fill();
    }
    ctx.restore();

    // Chunky cartoon Chef behind the spatula handle!
    var chefY = py - dirY * 32;
    var r = 24;
    ctx.save();
    ctx.translate(pad.x, chefY);
    var tilt = Math.max(-0.22, Math.min(0.22, pad.vx / 2600));
    ctx.rotate(tilt);

    // Wooden spatula handle connecting chef to blade
    ctx.fillStyle = '#c97834';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    rr(ctx, -8, isP1 ? -26 : 4, 16, 22, 5); ctx.fill(); ctx.stroke();

    // Apron shoulders
    ctx.fillStyle = main;
    ctx.beginPath(); ctx.ellipse(0, 8, r * 1.05, r * 0.65, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = light;
    ctx.beginPath(); ctx.arc(-r * 0.5, 4, 5, 0, Math.PI * 2); ctx.fill();

    // Round cheerful face
    ctx.fillStyle = '#ffd9b3';
    ctx.beginPath(); ctx.arc(0, -4, r * 0.78, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 110, 128, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-10, -1, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(10, -1, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Googly eyes tracking snack
    var sn = w.snacks[0];
    var ang = sn ? Math.atan2(sn.y - chefY, sn.x - pad.x) : (isP1 ? -Math.PI * 0.5 : Math.PI * 0.5);
    for (var ei = -1; ei <= 1; ei += 2) {
      var ex = ei * 7, ey = -7;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(ex, ey, 5.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(ex + Math.cos(ang) * 1.8, ey + Math.sin(ang) * 1.8, 2.4, 0, Math.PI * 2); ctx.fill();
    }

    // Smile / cheer expression
    ctx.strokeStyle = INK; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    if (pad.expr === 'wow' || pad.expr === 'cheer') {
      ctx.fillStyle = '#ff5964';
      ctx.beginPath(); ctx.arc(0, 2, 4.8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0, 0, 5.2, 0.15, Math.PI - 0.15); ctx.stroke();
    }

    // Chef Hat!
    drawHat(ctx, pad.hat, r);
    ctx.restore();
    ctx.restore();
  }

  function drawTrays(ctx, w) {
    for (var i = 0; i < w.trays.length; i++) {
      var tr = w.trays[i];
      var sc = 1 + tr.pop * 0.22 + Math.sin(w.time * 5 + i) * 0.03;
      ctx.save();
      ctx.translate(tr.x, tr.y);
      ctx.scale(sc, sc);
      ctx.fillStyle = 'rgba(59,36,22,0.22)';
      ctx.beginPath(); ctx.arc(3, 6, tr.r, 0, Math.PI * 2); ctx.fill();

      ctx.fillStyle = '#ff8a24';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, tr.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(0, 0, tr.r * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = '#fff5d6';
      ctx.beginPath(); ctx.arc(0, 0, tr.r * 0.36, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawSnack(ctx, s, w) {
    // Fiery / golden motion trail
    if (s.trail.length > 1) {
      ctx.save();
      for (var ti = 0; ti < s.trail.length; ti++) {
        var pt = s.trail[ti];
        var alpha = ((ti + 1) / s.trail.length) * 0.42;
        ctx.fillStyle = s.golden
          ? ('rgba(255, 215, 40, ' + alpha.toFixed(2) + ')')
          : (s.slam || w.params.spicy
            ? ('rgba(255, 96, 48, ' + alpha.toFixed(2) + ')')
            : ('rgba(255, 255, 255, ' + alpha.toFixed(2) + ')'));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, s.r * (0.35 + 0.55 * (ti / s.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Crisp ground shadow at table surface (s.x, s.y)
    var shScale = Math.max(0.48, 1 - s.z / 210);
    ctx.fillStyle = 'rgba(59, 36, 22, 0.24)';
    ctx.beginPath();
    ctx.ellipse(s.x, s.y + 8, s.r * 0.92 * shScale, s.r * 0.52 * shScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // Draw flying snack elevated by aerial flip-hop height z!
    var airScale = 1 + Math.min(0.32, s.z * 0.0032);
    ctx.save();
    ctx.translate(s.x, s.y - s.z * 0.58);
    ctx.scale(airScale, airScale);

    if (s.golden || s.slam) {
      var pulse = 1 + Math.sin((w.time + w.idleTime) * 12) * 0.1;
      ctx.fillStyle = s.golden ? 'rgba(255, 224, 66, 0.36)' : 'rgba(255, 120, 48, 0.30)';
      ctx.beginPath(); ctx.arc(0, 0, s.r * 1.38 * pulse, 0, Math.PI * 2); ctx.fill();
    }

    ctx.rotate(s.rot);
    ctx.scale(s.squashX, s.squashY);
    var r = s.r;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';

    if (s.kind === 'donut') {
      ctx.fillStyle = s.golden ? '#ffd23f' : '#f2a854';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = s.golden ? '#fff282' : '#ff6eb8';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.84, 0, Math.PI * 2); ctx.fill();
      var spCols = ['#ffe14f', '#45d4ff', '#7ed957', '#fff', '#ff4d6d'];
      for (var k = 0; k < 8; k++) {
        ctx.save();
        ctx.rotate((k / 8) * Math.PI * 2);
        ctx.fillStyle = spCols[k % spCols.length];
        rr(ctx, r * 0.46, -2.5, r * 0.24, 5, 2.5); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = '#fff5e0';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (s.kind === 'pizza') {
      ctx.fillStyle = '#e59a45';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = s.golden ? '#ffe852' : '#ffd23f';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.80, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e63946';
      var peps = [[-0.36, -0.22], [0.34, -0.24], [0, 0.34], [-0.28, 0.26], [0.30, 0.22]];
      for (var pi = 0; pi < peps.length; pi++) {
        ctx.beginPath(); ctx.arc(peps[pi][0] * r, peps[pi][1] * r, r * 0.16, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#3ddc84';
      ctx.beginPath(); ctx.ellipse(0, -0.34 * r, r * 0.15, r * 0.08, 0.4, 0, Math.PI * 2); ctx.fill();
    } else {
      // Chunky smiling cartoon burger
      ctx.fillStyle = s.golden ? '#ffd23f' : '#eda045';
      rr(ctx, -r * 0.90, r * 0.24, r * 1.80, r * 0.52, r * 0.24); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#783c1c';
      rr(ctx, -r * 0.96, -r * 0.02, r * 1.92, r * 0.34, r * 0.16); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd93b';
      ctx.beginPath(); ctx.moveTo(-r * 0.88, 0); ctx.lineTo(r * 0.88, 0); ctx.lineTo(r * 0.36, r * 0.30); ctx.lineTo(0, r * 0.12); ctx.lineTo(-r * 0.40, r * 0.32); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6ad94e';
      rr(ctx, -r * 0.96, -r * 0.20, r * 1.92, r * 0.24, r * 0.12); ctx.fill(); ctx.stroke();
      ctx.fillStyle = s.golden ? '#ffe14f' : '#f4ad4c';
      ctx.beginPath(); ctx.arc(0, -r * 0.12, r * 0.90, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8dc';
      ctx.beginPath();
      ctx.ellipse(-r * 0.36, -r * 0.56, r * 0.11, r * 0.06, -0.4, 0, Math.PI * 2);
      ctx.ellipse(0, -r * 0.66, r * 0.11, r * 0.06, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.36, -r * 0.54, r * 0.11, r * 0.06, 0.4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (s.kind !== 'donut') {
      ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.14, r * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.14, r * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-r * 0.22, -r * 0.14, r * 0.07, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.22, -r * 0.14, r * 0.07, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  function drawReadyCue(ctx, w) {
    if (w.phase !== 'ready') return;
    var pulse = 1 + Math.sin(w.idleTime * 6) * 0.05;
    ctx.save();
    // Dotted aim arrows showing slide + upward flip toward rival goal
    ctx.strokeStyle = 'rgba(41, 168, 255, 0.72)';
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.moveTo(RK.MID_X, RK.P1_Y - 36);
    ctx.lineTo(RK.MID_X, RK.MID_Y + 46);
    ctx.stroke();
    ctx.setLineDash([]);

    // Friendly non-blocking floating pill right below center
    ctx.translate(RK.MID_X, RK.MID_Y + 112);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(20, 16, 42, 0.90)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    var label = w.duo
      ? 'اللاعب 1: A D + W · اللاعب 2: ← → + ↑'
      : 'حرّك الفأرة أو ← → · انقر أو مسافة للضربة القوية! 🍔';
    var pw = w.duo ? 500 : 590;
    rr(ctx, -pw * 0.5, -28, pw, 56, 28);
    ctx.fill(); ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = '700 22px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff9d6';
    ctx.fillText(label, 0, 2);
    ctx.restore();
  }

  function drawRouletteBanner(ctx, w) {
    if (w.phase !== 'goal') return;
    var mod = RK.ROULETTE_MODS[w.rouletteIdx] || RK.ROULETTE_MODS[0];
    var locked = w.goalTimer <= 0.30;
    ctx.save();
    ctx.translate(RK.MID_X, RK.MID_Y);
    if (locked) ctx.scale(1.07, 1.07);

    ctx.direction = 'rtl';
    ctx.font = '700 44px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var gText = w.lastGoalPts > 1 ? 'هدف ذهبي ×2! ⭐' : (w.lastScorer === 0 ? 'هدف رائع! 🎉' : (w.duo ? 'هدف للاعب 2! 🔥' : 'هدف للخصم! 🍔'));
    ctx.lineWidth = 9;
    ctx.strokeStyle = INK;
    ctx.strokeText(gText, 0, -68);
    ctx.fillStyle = w.lastScorer === 0 ? '#5ad0ff' : '#ff7b85';
    ctx.fillText(gText, 0, -68);

    ctx.fillStyle = locked ? mod.color : '#1b2244';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 5;
    rr(ctx, -230, -32, 460, 68, 34);
    ctx.fill(); ctx.stroke();

    ctx.font = '700 28px Fredoka, sans-serif';
    ctx.fillStyle = locked ? '#22140c' : '#ffe14f';
    ctx.fillText(mod.name, 0, 4);
    ctx.restore();
  }

  function drawPopups(ctx, popups) {
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.direction = 'rtl';
      ctx.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  function draw(ctx, w, fx, screen) {
    var key = w.params.spicy ? 'S' : 'N';
    if (!bgCache || bgKey !== key) {
      bgCache = buildStaticBg(w.params.spicy);
      bgKey = key;
    }

    ctx.save();
    if (fx && fx.shake) ctx.translate(fx.shake.x, fx.shake.y);

    ctx.drawImage(bgCache, 0, 0);
    drawGoal(ctx, 1, w);
    drawGoal(ctx, 0, w);
    drawTrays(ctx, w);
    drawChefPaddle(ctx, w.paddles[1], w);
    drawChefPaddle(ctx, w.paddles[0], w);

    for (var i = 0; i < w.snacks.length; i++) {
      drawSnack(ctx, w.snacks[i], w);
    }

    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);

    if (screen === 'play') {
      drawReadyCue(ctx, w);
      drawRouletteBanner(ctx, w);
    }

    ctx.restore();
  }

  RK.art = { draw: draw };
})();

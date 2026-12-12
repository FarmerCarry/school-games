/* Crab Volley (طائرة السلطعون) — 60fps cartoon beach renderer.
 * Cached opaque backdrop ({ alpha: false }), zero per-frame gradients/allocations,
 * thick #1c2250 dark-ink outlines, squash-and-stretch, 5 sea-creature rivals & 6 styles. */
(function () {
  'use strict';
  var CV = window.CV;
  var INK = '#1c2250';
  var bgCache = null;

  function roundRect(ctx, x, y, w, h, r) {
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

  function buildStaticBg() {
    var c = document.createElement('canvas');
    c.width = CV.W;
    c.height = CV.H;
    var g = c.getContext('2d', { alpha: false });

    // Bright sunny tropical sky
    var sky = g.createLinearGradient(0, 0, 0, 420);
    sky.addColorStop(0, '#38bdf8');
    sky.addColorStop(0.55, '#7ee8fa');
    sky.addColorStop(1, '#fff3c4');
    g.fillStyle = sky;
    g.fillRect(0, 0, CV.W, CV.H);

    // Warm tropical sun with soft cartoon rays
    var sunX = 215, sunY = 128;
    g.fillStyle = 'rgba(255, 245, 165, 0.28)';
    g.beginPath(); g.arc(sunX, sunY, 108, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(255, 235, 120, 0.42)';
    g.beginPath(); g.arc(sunX, sunY, 76, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffe14d';
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath(); g.arc(sunX, sunY, 50, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff9c4';
    g.beginPath(); g.arc(sunX - 13, sunY - 13, 14, 0, Math.PI * 2); g.fill();

    // Fluffy cartoon clouds
    var clouds = [
      [420, 118, 1.0],
      [840, 96, 1.15],
      [1085, 152, 0.85]
    ];
    for (var ci = 0; ci < clouds.length; ci++) {
      var cx = clouds[ci][0], cy = clouds[ci][1], cs = clouds[ci][2];
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(cx - 34 * cs, cy + 6 * cs, 24 * cs, 0, Math.PI * 2);
      g.arc(cx, cy - 8 * cs, 34 * cs, 0, Math.PI * 2);
      g.arc(cx + 38 * cs, cy + 4 * cs, 26 * cs, 0, Math.PI * 2);
      g.arc(cx + 8 * cs, cy + 12 * cs, 26 * cs, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(186, 235, 255, 0.55)';
      g.beginPath();
      g.ellipse(cx + 2 * cs, cy + 20 * cs, 54 * cs, 10 * cs, 0, 0, Math.PI * 2);
      g.fill();
    }

    // Distant tropical islands on the horizon
    g.fillStyle = '#3cc78a';
    g.beginPath();
    g.moveTo(90, 405);
    g.quadraticCurveTo(210, 325, 340, 405);
    g.closePath();
    g.fill();
    g.fillStyle = '#29ad77';
    g.beginPath();
    g.moveTo(930, 405);
    g.quadraticCurveTo(1065, 312, 1200, 405);
    g.closePath();
    g.fill();

    // Sparkling turquoise tropical ocean band
    var sea = g.createLinearGradient(0, 396, 0, 520);
    sea.addColorStop(0, '#00a8e8');
    sea.addColorStop(0.55, '#00d2d3');
    sea.addColorStop(1, '#5ce1e6');
    g.fillStyle = sea;
    g.fillRect(0, 396, CV.W, 130);

    // Subtle ocean horizon sparkle line
    g.fillStyle = 'rgba(255, 255, 255, 0.45)';
    g.fillRect(0, 396, CV.W, 4);

    // Cute distant sailboat
    g.save();
    g.translate(640, 394);
    g.fillStyle = '#ff5964';
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.beginPath();
    g.moveTo(-22, 0); g.lineTo(22, 0); g.lineTo(14, 10); g.lineTo(-14, 10);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff9e6';
    g.beginPath(); g.moveTo(0, -34); g.lineTo(17, -4); g.lineTo(0, -4); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#ffd23f';
    g.beginPath(); g.moveTo(-2, -28); g.lineTo(-14, -4); g.lineTo(-2, -4); g.closePath(); g.fill(); g.stroke();
    g.restore();

    // Warm golden tropical beach sand
    var sand = g.createLinearGradient(0, 502, 0, CV.H);
    sand.addColorStop(0, '#ffe49e');
    sand.addColorStop(0.45, '#ffd166');
    sand.addColorStop(1, '#f4a940');
    g.fillStyle = sand;
    g.beginPath();
    g.moveTo(0, 514);
    g.quadraticCurveTo(320, 496, 640, 510);
    g.quadraticCurveTo(960, 524, CV.W, 506);
    g.lineTo(CV.W, CV.H);
    g.lineTo(0, CV.H);
    g.closePath();
    g.fill();

    // Wet sand shoreline rim
    g.fillStyle = '#f2b85c';
    g.beginPath();
    g.moveTo(0, 514);
    g.quadraticCurveTo(320, 496, 640, 510);
    g.quadraticCurveTo(960, 524, CV.W, 506);
    g.lineTo(CV.W, 524);
    g.quadraticCurveTo(960, 540, 640, 526);
    g.quadraticCurveTo(320, 512, 0, 530);
    g.closePath();
    g.fill();

    // Colorful beach umbrellas tucked at outer edges (behind court)
    drawUmbrella(g, 146, 516, -0.14, '#ff5964', '#fff9eb');
    drawUmbrella(g, 1134, 518, 0.14, '#2ec4b6', '#fff9eb');

    // Sunlit beach volleyball court floor band
    g.fillStyle = '#ffdf85';
    g.fillRect(CV.LEFT_WALL, CV.FLOOR_Y - 10, CV.RIGHT_WALL - CV.LEFT_WALL, 28);
    g.strokeStyle = '#fff9eb';
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo(CV.LEFT_WALL, CV.FLOOR_Y + 2);
    g.lineTo(CV.RIGHT_WALL, CV.FLOOR_Y + 2);
    g.stroke();

    // Crisp court sideline markers & center tape
    g.fillStyle = '#ff5964';
    g.strokeStyle = INK;
    g.lineWidth = 3;
    roundRect(g, CV.LEFT_WALL - 6, CV.FLOOR_Y - 12, 16, 26, 6); g.fill(); g.stroke();
    roundRect(g, CV.RIGHT_WALL - 10, CV.FLOOR_Y - 12, 16, 26, 6); g.fill(); g.stroke();

    // Foreground sand dunes & decorative shells along bottom edge
    g.fillStyle = '#f09d35';
    g.beginPath();
    g.moveTo(0, 668);
    g.quadraticCurveTo(220, 648, 450, 668);
    g.quadraticCurveTo(780, 690, 1020, 658);
    g.quadraticCurveTo(1160, 644, CV.W, 666);
    g.lineTo(CV.W, CV.H);
    g.lineTo(0, CV.H);
    g.closePath();
    g.fill();

    // Cute seashells scattered in foreground sand
    var shells = [[165, 678, '#ff99ac'], [415, 686, '#fff3d6'], [865, 684, '#90e0ef'], [1095, 674, '#ffd23f']];
    for (var si = 0; si < shells.length; si++) {
      g.save();
      g.translate(shells[si][0], shells[si][1]);
      g.fillStyle = shells[si][2];
      g.strokeStyle = INK;
      g.lineWidth = 2.5;
      g.beginPath();
      g.arc(0, 0, 13, Math.PI, 0);
      g.lineTo(6, 7); g.lineTo(-6, 7);
      g.closePath(); g.fill(); g.stroke();
      g.restore();
    }

    return c;
  }

  function drawUmbrella(g, x, y, tilt, c1, c2) {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.strokeStyle = INK;
    g.lineWidth = 3.5;
    // Wooden pole
    g.fillStyle = '#c97b36';
    g.fillRect(-4, -95, 8, 95);
    g.strokeRect(-4, -95, 8, 95);
    // Striped dome canopy
    g.fillStyle = c1;
    g.beginPath();
    g.arc(0, -90, 56, Math.PI, 0);
    g.closePath(); g.fill(); g.stroke();
    g.fillStyle = c2;
    g.beginPath();
    g.moveTo(0, -146);
    g.quadraticCurveTo(-20, -118, -22, -90);
    g.lineTo(22, -90);
    g.quadraticCurveTo(20, -118, 0, -146);
    g.closePath(); g.fill(); g.stroke();
    // Little top knob
    g.fillStyle = '#ffd23f';
    g.beginPath(); g.arc(0, -148, 6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.restore();
  }

  function drawWaves(ctx, t) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    for (var row = 0; row < 2; row++) {
      var wy = 434 + row * 40;
      var shift = Math.sin(t * 1.8 + row * 2.1) * 18;
      ctx.beginPath();
      for (var wx = 20; wx < CV.W - 20; wx += 140) {
        ctx.moveTo(wx + shift, wy);
        ctx.quadraticCurveTo(wx + 32 + shift, wy - 8, wx + 64 + shift, wy);
      }
      ctx.stroke();
    }
    // Gentle shoreline foam pulse
    var foamShift = Math.sin(t * 2.4) * 5;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, 514 + foamShift);
    ctx.quadraticCurveTo(320, 496 + foamShift, 640, 510 + foamShift);
    ctx.quadraticCurveTo(960, 524 + foamShift, CV.W, 506 + foamShift);
    ctx.stroke();
    ctx.restore();
  }

  function drawPalmTree(ctx, side, t) {
    var isLeft = side === 0;
    var baseX = isLeft ? 28 : CV.W - 28;
    var baseY = 556;
    var sway = Math.sin(t * 1.7 + side * 1.4) * 9;
    var dir = isLeft ? 1 : -1;
    var topX = baseX + dir * 48 + sway;
    var topY = 232;

    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Curved cartoon palm trunk
    ctx.lineWidth = 28;
    ctx.strokeStyle = INK;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(baseX + dir * 10, 390, topX, topY);
    ctx.stroke();

    ctx.lineWidth = 20;
    ctx.strokeStyle = '#c87d3b';
    ctx.beginPath();
    ctx.moveTo(baseX, baseY);
    ctx.quadraticCurveTo(baseX + dir * 10, 390, topX, topY);
    ctx.stroke();

    // Lush swaying palm fronds
    var angles = isLeft ? [-2.5, -1.7, -0.85, -0.15, 0.45] : [-0.65, -1.45, -2.3, -3.0, 2.7];
    for (var i = 0; i < angles.length; i++) {
      var ang = angles[i] + sway * 0.012;
      var len = i % 2 === 0 ? 112 : 94;
      ctx.save();
      ctx.translate(topX, topY);
      ctx.rotate(ang);
      ctx.fillStyle = i % 2 === 0 ? '#2dc653' : '#40d96b';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(len * 0.48, -26, len, 6);
      ctx.quadraticCurveTo(len * 0.52, 8, 0, 10);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // Two glossy coconuts
    ctx.fillStyle = '#7c431f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(topX - 8, topY + 12, 11, 0, Math.PI * 2);
    ctx.arc(topX + 9, topY + 14, 11, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawBambooNet(ctx, w) {
    var nx = CV.NET_X;
    var topY = CV.NET_TOP;
    var botY = CV.FLOOR_Y + 4;
    var wob = w.netWobble * 10;

    ctx.save();
    // Ground shadow under net post
    ctx.fillStyle = 'rgba(28, 34, 80, 0.22)';
    ctx.beginPath();
    ctx.ellipse(nx, CV.FLOOR_Y + 6, 30, 9, 0, 0, Math.PI * 2);
    ctx.fill();

    // Net mesh backing (subtle crisp rope grid)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 3;
    for (var my = topY + 26; my < botY - 10; my += 22) {
      var frac = 1 - (my - topY) / CV.NET_H;
      var off = wob * frac;
      ctx.beginPath();
      ctx.moveTo(nx - 14 + off, my);
      ctx.lineTo(nx + 14 + off, my);
      ctx.stroke();
    }

    // Main bamboo pole (curves subtly with wobble!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = CV.NET_W + 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(nx, botY);
    ctx.quadraticCurveTo(nx + wob * 0.5, (botY + topY) * 0.5, nx + wob, topY + 8);
    ctx.stroke();

    ctx.strokeStyle = '#d9a441';
    ctx.lineWidth = CV.NET_W - 2;
    ctx.beginPath();
    ctx.moveTo(nx, botY);
    ctx.quadraticCurveTo(nx + wob * 0.5, (botY + topY) * 0.5, nx + wob, topY + 8);
    ctx.stroke();

    // Bamboo highlight + segment rings
    ctx.strokeStyle = '#ffe184';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(nx - 3, botY - 4);
    ctx.quadraticCurveTo(nx - 3 + wob * 0.5, (botY + topY) * 0.5, nx - 3 + wob, topY + 10);
    ctx.stroke();

    ctx.strokeStyle = '#7a4d12';
    ctx.lineWidth = 3;
    for (var by = topY + 42; by < botY - 12; by += 42) {
      var bf = 1 - (by - topY) / CV.NET_H;
      ctx.beginPath();
      ctx.moveTo(nx - 9 + wob * bf, by);
      ctx.lineTo(nx + 9 + wob * bf, by);
      ctx.stroke();
    }

    // Crisp white volleyball top cap tape
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    roundRect(ctx, nx - 14 + wob, topY - 12, 28, 28, 10);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff5964';
    ctx.fillRect(nx - 10 + wob, topY - 2, 20, 7);
    ctx.restore();
  }

  function drawLandingMarker(ctx, w) {
    var b = w.ball;
    if (!b || w.phase !== 'play') return;
    var lx = b.landX;
    var hFrac = Math.max(0.25, 1 - (CV.FLOOR_Y - b.r - b.y) / 480);
    var pulse = 1 + Math.sin(w.animTime * 9) * 0.1;

    ctx.save();
    // Exact landing ring on the sand so 5-year-olds easily track where to move!
    ctx.strokeStyle = b.golden ? '#ffd23f' : (lx < CV.NET_X ? '#ff5964' : '#00b4d8');
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.ellipse(lx, CV.FLOOR_Y + 2, (b.r * 0.95) * pulse, 11 * pulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = b.golden ? 'rgba(255, 210, 63, 0.32)' : 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.ellipse(lx, CV.FLOOR_Y + 2, b.r * 0.72 * pulse, 8 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // Direct vertical drop shadow directly beneath current ball position
    ctx.fillStyle = 'rgba(28, 34, 80, 0.24)';
    ctx.beginPath();
    ctx.ellipse(b.x, CV.FLOOR_Y + 2, b.r * 0.85 * hFrac, 8 * hFrac, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawP1Style(ctx, style, r, t) {
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.lineJoin = 'round';
    if (style === 1) {
      // Cool tropical sunglasses over the eyestalks!
      ctx.fillStyle = '#241b4b';
      roundRect(ctx, -r * 0.68, -r * 1.18, r * 0.58, r * 0.36, 7); ctx.fill(); ctx.stroke();
      roundRect(ctx, r * 0.10, -r * 1.18, r * 0.58, r * 0.36, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff5964';
      ctx.fillRect(-r * 0.12, -r * 1.06, r * 0.24, r * 0.10);
      // White lens shine
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(-r * 0.58, -r * 1.12, r * 0.16, r * 0.08);
      ctx.fillRect(r * 0.20, -r * 1.12, r * 0.16, r * 0.08);
    } else if (style === 2) {
      // Pirate Tricorn Hat!
      ctx.fillStyle = '#252a48';
      ctx.beginPath();
      ctx.moveTo(-r * 0.86, -r * 0.62);
      ctx.quadraticCurveTo(-r * 0.52, -r * 1.38, 0, -r * 1.18);
      ctx.quadraticCurveTo(r * 0.52, -r * 1.38, r * 0.86, -r * 0.62);
      ctx.quadraticCurveTo(0, -r * 0.44, -r * 0.86, -r * 0.62);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(-r * 0.72, -r * 0.64); ctx.quadraticCurveTo(0, -r * 0.52, r * 0.72, -r * 0.64); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(0, -r * 0.88, r * 0.13, 0, Math.PI * 2); ctx.fill();
    } else if (style === 3) {
      // Coral Reef Crown!
      ctx.fillStyle = '#ff6b9d';
      ctx.beginPath();
      ctx.moveTo(-r * 0.56, -r * 0.62);
      ctx.lineTo(-r * 0.72, -r * 1.24);
      ctx.lineTo(-r * 0.34, -r * 0.94);
      ctx.lineTo(-r * 0.14, -r * 1.36);
      ctx.lineTo(0, -r * 0.96);
      ctx.lineTo(r * 0.16, -r * 1.36);
      ctx.lineTo(r * 0.34, -r * 0.94);
      ctx.lineTo(r * 0.72, -r * 1.24);
      ctx.lineTo(r * 0.56, -r * 0.62);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5cc';
      ctx.beginPath(); ctx.arc(0, -r * 0.78, r * 0.12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (style === 4) {
      // Glossy Space Helmet!
      ctx.fillStyle = 'rgba(130, 232, 255, 0.30)';
      ctx.strokeStyle = '#e0f7ff';
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, -r * 0.25, r * 1.18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -r * 0.25, r * 1.20, 0, Math.PI * 2); ctx.stroke();
      // Helmet highlight arc + antenna
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.arc(0, -r * 0.25, r * 0.98, Math.PI * 1.12, Math.PI * 1.48); ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(0, -r * 1.45); ctx.lineTo(0, -r * 1.72); ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(0, -r * 1.75, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (style === 5) {
      // Golden Crab Royal Crown + Sparkle!
      ctx.fillStyle = '#ffe14d';
      ctx.beginPath();
      ctx.moveTo(-r * 0.54, -r * 0.64);
      ctx.lineTo(-r * 0.64, -r * 1.24);
      ctx.lineTo(-r * 0.22, -r * 0.96);
      ctx.lineTo(0, -r * 1.38);
      ctx.lineTo(r * 0.22, -r * 0.96);
      ctx.lineTo(r * 0.64, -r * 1.24);
      ctx.lineTo(r * 0.54, -r * 0.64);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff4757';
      ctx.beginPath(); ctx.arc(0, -r * 0.86, r * 0.12, 0, Math.PI * 2); ctx.fill();
      var sp = 0.6 + Math.sin(t * 9) * 0.4;
      ctx.fillStyle = 'rgba(255,255,255,' + sp.toFixed(2) + ')';
      ctx.beginPath(); ctx.arc(r * 0.68, -r * 1.15, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawClaw(ctx, cx, cy, scale, openAng, color, light, flip) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(flip * scale, scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    // Upper pincer
    ctx.save();
    ctx.rotate(-openAng);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(14, -4, 18, Math.PI * 0.85, Math.PI * 2.08);
    ctx.quadraticCurveTo(8, -2, 0, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = light;
    ctx.beginPath(); ctx.arc(12, -11, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    // Lower pincer
    ctx.save();
    ctx.rotate(openAng);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(12, 5, 13, 0, Math.PI * 1.15);
    ctx.quadraticCurveTo(6, 2, 0, 0);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  function drawEyes(ctx, eyY, spread, eyeR, b, c) {
    var ang = b ? Math.atan2(b.y - c.y, b.x - c.x) : (c.side === 0 ? 0 : Math.PI);
    for (var s = -1; s <= 1; s += 2) {
      var ex = s * spread;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(ex, eyY, eyeR, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (c.expr === 'dizzy') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(ex - 5, eyY - 5); ctx.lineTo(ex + 5, eyY + 5);
        ctx.moveTo(ex + 5, eyY - 5); ctx.lineTo(ex - 5, eyY + 5);
        ctx.stroke();
      } else {
        var px = ex + Math.cos(ang) * (eyeR * 0.34);
        var py = eyY + Math.sin(ang) * (eyeR * 0.34);
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(px, py, eyeR * 0.44, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath(); ctx.arc(px - 2.5, py - 2.5, eyeR * 0.18, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function drawMouth(ctx, my, r, expr) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    if (expr === 'wow' || expr === 'cheer') {
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(0, my, r * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (expr === 'dizzy') {
      ctx.beginPath(); ctx.arc(0, my + 8, r * 0.16, Math.PI * 1.15, Math.PI * 1.85); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0, my - 2, r * 0.19, 0.15, Math.PI - 0.15); ctx.stroke();
    }
  }

  function drawCrabCharacter(ctx, c, w) {
    var isP1 = c.side === 0;
    var r = c.r;
    var t = w.animTime;
    var isGolden = isP1 && c.style === 5;
    var rivalId = isP1 ? 'p1' : c.rivalId;
    var isCrabBody = isP1 || rivalId === 'crab_p2' || rivalId === 'mini_crab' || rivalId === 'coral_king';

    // Palette
    var main = isP1 ? (isGolden ? '#ffcb2b' : '#ff4757') : w.rival.color;
    var light = isP1 ? (isGolden ? '#fff3a1' : '#ff94a0') : w.rival.light;
    var belly = isP1 ? (isGolden ? '#fff7c2' : '#ffd2a6') : '#fff3db';

    // Ground contact shadow
    var sh = Math.max(0.32, 1 - (CV.FLOOR_Y - r - c.y) / 340);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.22)';
    ctx.beginPath();
    ctx.ellipse(c.x, CV.FLOOR_Y + 3, r * 1.05 * sh, 10 * sh, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(c.x, c.y);
    var tilt = Math.max(-0.22, Math.min(0.22, c.vx * 0.00032));
    ctx.rotate(tilt);
    ctx.scale(c.squashX, c.squashY);

    // Claw Spike electric swoosh arc!
    if (c.spikeT > 0.03) {
      var sDir = isP1 ? 1 : -1;
      ctx.save();
      ctx.strokeStyle = isGolden ? 'rgba(255, 224, 66, 0.85)' : (isP1 ? 'rgba(69, 212, 255, 0.85)' : 'rgba(255, 112, 166, 0.85)');
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(sDir * 14, -8, r * 1.48, isP1 ? -1.45 : Math.PI - 0.15, isP1 ? 0.15 : Math.PI + 1.45);
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (isCrabBody) {
      // 6 skittering little cartoon crab legs
      for (var li = -1; li <= 1; li += 2) {
        for (var k = 0; k < 3; k++) {
          var kick = Math.sin(c.walkPhase + k * 1.4 + (li > 0 ? 0 : Math.PI)) * (c.grounded ? 6 : 9);
          var lx0 = li * (r * 0.56 + k * 5);
          var ly0 = r * 0.34 + k * 6;
          var lx1 = li * (r * 0.98 + k * 5);
          var ly1 = r * 0.82 + kick * 0.6;
          ctx.beginPath();
          ctx.moveTo(lx0, ly0);
          ctx.quadraticCurveTo(lx1, ly0 + 2, lx1 - li * 4, ly1);
          ctx.stroke();
        }
      }

      // Snappy articulated crab claws!
      var snap = c.spikeT > 0 ? (1 - c.spikeT / 0.24) : 0;
      var clawBoost = c.spikeT > 0 ? (1.28 + Math.sin(snap * Math.PI) * 0.34) : 1.0;
      var openAng = c.spikeT > 0 ? (0.48 - Math.sin(snap * Math.PI) * 0.38) : (0.18 + Math.sin(t * 4 + c.side) * 0.08);
      var lift = c.spikeT > 0 ? -r * 0.55 : -r * 0.18;
      // Left & Right claw arms
      ctx.strokeStyle = INK;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, 2); ctx.lineTo(-r * 1.06, lift);
      ctx.moveTo(r * 0.72, 2); ctx.lineTo(r * 1.06, lift);
      ctx.stroke();
      ctx.strokeStyle = main;
      ctx.lineWidth = 5;
      ctx.stroke();
      drawClaw(ctx, -r * 1.06, lift - 4, isP1 ? 0.92 : clawBoost, openAng, main, light, -1);
      drawClaw(ctx, r * 1.06, lift - 4, isP1 ? clawBoost : 0.92, openAng, main, light, 1);

      // Wide cartoon oval carapace
      ctx.fillStyle = main;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.06, r * 1.02, r * 0.74, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();

      // Warm cream belly patch & glossy shell shine
      ctx.fillStyle = belly;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.30, r * 0.64, r * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = light;
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.28, r * 0.26, r * 0.12, -0.35, 0, Math.PI * 2);
      ctx.fill();

      // Tall bouncy crab eyestalks!
      ctx.strokeStyle = INK;
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(-r * 0.32, -r * 0.50); ctx.lineTo(-r * 0.36, -r * 0.94);
      ctx.moveTo(r * 0.32, -r * 0.50); ctx.lineTo(r * 0.36, -r * 0.94);
      ctx.stroke();
      ctx.strokeStyle = main;
      ctx.lineWidth = 4.5;
      ctx.stroke();

      drawEyes(ctx, -r * 1.0, r * 0.36, r * 0.26, w.ball, c);

      // Rosy cheeks + smile
      ctx.fillStyle = 'rgba(255, 120, 145, 0.5)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.44, r * 0.04, 8, 5, 0, 0, Math.PI * 2);
      ctx.ellipse(r * 0.44, r * 0.04, 8, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      drawMouth(ctx, r * 0.05, r, c.expr);

      // Coral King Rival crown!
      if (rivalId === 'coral_king') {
        drawP1Style(ctx, 3, r, t);
      }
      // P1 Shop Style!
      if (isP1 && c.style > 0) {
        drawP1Style(ctx, c.style, r, t);
      }
    } else if (rivalId === 'octopus') {
      // Bouncy Purple Octopus with curling tentacles!
      for (var ti = -2; ti <= 2; ti++) {
        var tw = Math.sin(t * 7 + ti * 1.1) * 8;
        ctx.fillStyle = main;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(ti * r * 0.34, r * 0.72 + tw * 0.35, r * 0.22, r * 0.34, ti * 0.22, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      // Round bulbous octopus dome head
      ctx.fillStyle = main;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.06, r * 0.94, r * 0.86, 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.ellipse(-r * 0.30, -r * 0.44, r * 0.22, r * 0.14, -0.35, 0, Math.PI * 2); ctx.fill();
      drawEyes(ctx, -r * 0.08, r * 0.34, r * 0.24, w.ball, c);
      drawMouth(ctx, r * 0.28, r, c.expr);
    } else if (rivalId === 'turtle') {
      // Sporty Emerald Sea Turtle with patterned shell & headband!
      // Flippers
      var fl = Math.sin(c.walkPhase + t * 5) * 0.25;
      ctx.fillStyle = '#38d39f';
      ctx.beginPath(); ctx.ellipse(-r * 0.88, r * 0.25, r * 0.32, r * 0.18, -0.4 + fl, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(r * 0.88, r * 0.25, r * 0.32, r * 0.18, 0.4 - fl, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Domed turtle shell
      ctx.fillStyle = '#1b8a7a';
      ctx.beginPath(); ctx.arc(0, r * 0.14, r * 0.90, Math.PI, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.fillRect(-r * 0.90, r * 0.14, r * 1.80, r * 0.22);
      ctx.strokeRect(-r * 0.90, r * 0.14, r * 1.80, r * 0.22);
      // Cute head peeking out with headband
      ctx.fillStyle = '#38d39f';
      ctx.beginPath(); ctx.arc(-r * 0.12, -r * 0.44, r * 0.56, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff5964';
      roundRect(ctx, -r * 0.66, -r * 0.78, r * 1.08, r * 0.20, 6); ctx.fill(); ctx.stroke();
      drawEyes(ctx, -r * 0.44, r * 0.24, r * 0.20, w.ball, c);
      drawMouth(ctx, -r * 0.16, r, c.expr);
    } else {
      // Goofy Grinning Cartoon Shark!
      // Tall dorsal fin
      ctx.fillStyle = main;
      ctx.beginPath();
      ctx.moveTo(-r * 0.15, -r * 0.68);
      ctx.quadraticCurveTo(r * 0.22, -r * 1.44, r * 0.48, -r * 0.60);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Chubby round shark body
      ctx.fillStyle = main;
      ctx.beginPath(); ctx.ellipse(0, 0, r * 0.98, r * 0.82, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // White belly & big cheeky toothy grin
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(-r * 0.1, r * 0.34, r * 0.70, r * 0.38, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = light;
      ctx.beginPath(); ctx.ellipse(r * 0.28, -r * 0.36, r * 0.22, r * 0.10, 0.3, 0, Math.PI * 2); ctx.fill();
      drawEyes(ctx, -r * 0.20, r * 0.30, r * 0.22, w.ball, c);
      // Grinning teeth
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, r * 0.16);
      ctx.lineTo(r * 0.30, r * 0.16);
      ctx.lineTo(r * 0.18, r * 0.34);
      ctx.lineTo(0, r * 0.20);
      ctx.lineTo(-r * 0.18, r * 0.34);
      ctx.lineTo(-r * 0.34, r * 0.20);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    ctx.restore();

    // Crisp player triangle badge above P1 (and P2 in duo)
    if (!w.demo && (isP1 || w.duo)) {
      ctx.save();
      var bob = Math.sin(t * 6.5 + c.side) * 4;
      var iy = c.y - r * 1.78 + bob;
      ctx.fillStyle = isP1 ? '#ff4757' : '#00b4d8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(c.x, iy + 13);
      ctx.lineTo(c.x - 11, iy);
      ctx.lineTo(c.x + 11, iy);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  function drawBall(ctx, w) {
    var b = w.ball;
    if (!b) return;
    var r = b.r;
    var t = w.animTime;

    // Motion trail when spiked or fast
    if (b.trail.length > 1) {
      ctx.save();
      for (var ti = 0; ti < b.trail.length; ti++) {
        var pt = b.trail[ti];
        var alpha = ((ti + 1) / b.trail.length) * (b.spiked ? 0.48 : 0.28);
        ctx.fillStyle = b.golden
          ? ('rgba(255, 215, 50, ' + alpha.toFixed(2) + ')')
          : (b.spiked ? ('rgba(69, 212, 255, ' + alpha.toFixed(2) + ')') : ('rgba(255, 255, 255, ' + alpha.toFixed(2) + ')'));
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, r * (0.36 + 0.56 * (ti / b.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y);

    // Golden pearl aura
    if (b.golden) {
      var pulse = 1 + Math.sin(t * 10) * 0.1;
      ctx.fillStyle = 'rgba(255, 224, 66, 0.34)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.44 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.18 * pulse, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.rotate(b.rot);
    ctx.scale(b.squashX, b.squashY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';

    if (b.kind === 'bubble') {
      // Iridescent floating water bubble!
      ctx.fillStyle = 'rgba(126, 232, 250, 0.52)';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#00a8e8';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(0, 0, r + 2, 0, Math.PI * 2); ctx.stroke();
      // Soap bubble sheen crescents
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath(); ctx.ellipse(-r * 0.34, -r * 0.34, r * 0.26, r * 0.13, -0.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255, 160, 220, 0.55)';
      ctx.beginPath(); ctx.ellipse(r * 0.32, r * 0.34, r * 0.22, r * 0.10, -0.6, 0, Math.PI * 2); ctx.fill();
    } else if (b.kind === 'pearl') {
      // Golden Ocean Pearl x2!
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff3a1';
      ctx.beginPath(); ctx.arc(-r * 0.16, -r * 0.16, r * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.22, r * 0.13, -0.5, 0, Math.PI * 2); ctx.fill();
      // Star emblem in center
      ctx.fillStyle = '#ff8a00';
      drawStarPath(ctx, 0, 0, 5, r * 0.42, r * 0.20);
      ctx.fill(); ctx.stroke();
    } else if (b.kind === 'starfish') {
      // Bouncy Smiling Starfish!
      ctx.fillStyle = '#ff7b29';
      drawStarPath(ctx, 0, 0, 5, r * 1.16, r * 0.56);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2); ctx.fill();
      // Cute starfish eyes
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.arc(-r * 0.18, -r * 0.08, 4.2, 0, Math.PI * 2);
      ctx.arc(r * 0.18, -r * 0.08, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath(); ctx.arc(0, r * 0.06, r * 0.14, 0.15, Math.PI - 0.15); ctx.stroke();
    } else {
      // Classic (or Giant!) 6-panel Tropical Beach Ball!
      var cols = b.kind === 'giant'
        ? ['#ff4757', '#ffffff', '#ffd23f', '#ffffff', '#00b4d8', '#3ddc84']
        : ['#ff5964', '#ffffff', '#ffd23f', '#ffffff', '#00b4d8', '#ffffff'];
      for (var p = 0; p < 6; p++) {
        var a0 = (p / 6) * Math.PI * 2;
        var a1 = ((p + 1) / 6) * Math.PI * 2;
        ctx.fillStyle = cols[p];
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, r, a0, a1);
        ctx.closePath();
        ctx.fill();
      }
      // Crisp panel divider lines & center beach-ball cap
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      for (var d = 0; d < 6; d++) {
        var da = (d / 6) * Math.PI * 2;
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(da) * r, Math.sin(da) * r); ctx.stroke();
      }
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff9e6';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // Gloss shine
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath(); ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.24, r * 0.12, -0.6, 0, Math.PI * 2); ctx.fill();
    }

    ctx.restore();
  }

  function drawStarPath(ctx, cx, cy, spikes, outerR, innerR) {
    var rot = -Math.PI * 0.5;
    var step = Math.PI / spikes;
    ctx.beginPath();
    for (var i = 0; i < spikes * 2; i++) {
      var rad = i % 2 === 0 ? outerR : innerR;
      var sx = cx + Math.cos(rot + i * step) * rad;
      var sy = cy + Math.sin(rot + i * step) * rad;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
  }

  function drawBanners(ctx, w) {
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (w.phase === 'point') {
      var pop = Math.min(1.06, 0.85 + (1.15 - w.pointTimer) * 0.9);
      ctx.translate(CV.W * 0.5, 224);
      ctx.scale(pop, pop);

      var headline = w.lastPointVal > 1
        ? 'لؤلؤة ذهبية ×2! ⭐'
        : (w.lastScorer === 0 ? 'نقطة رائعة! 🦀' : (w.duo ? 'نقطة للاعب 2! 🦀' : 'نقطة للمنافس!'));
      ctx.font = '700 46px Fredoka, sans-serif';
      ctx.lineWidth = 9;
      ctx.strokeStyle = INK;
      ctx.strokeText(headline, 0, -44);
      ctx.fillStyle = w.lastScorer === 0 ? '#ffe14d' : '#ff9ca6';
      ctx.fillText(headline, 0, -44);

      if (w.nextTwist !== 'normal' && w.nextTwist !== w.twist) {
        var tw = CV.twistById(w.nextTwist);
        ctx.fillStyle = tw.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 5;
        roundRect(ctx, -230, 2, 460, 64, 32);
        ctx.fill(); ctx.stroke();
        ctx.font = '700 28px Fredoka, sans-serif';
        ctx.fillStyle = INK;
        ctx.fillText('جولة خاصة: ' + tw.name, 0, 35);
      }
    } else if (w.twistBannerT > 0 && (w.twist !== 'normal' || w.suddenDeath)) {
      var a = Math.min(1, w.twistBannerT * 1.4);
      ctx.globalAlpha = a;
      var m = CV.twistById(w.twist);
      var lbl = w.suddenDeath ? 'النقطة الذهبية! ⚡' : m.name;
      ctx.translate(CV.W * 0.5, 190);
      ctx.fillStyle = '#1c2250';
      ctx.strokeStyle = m.color;
      ctx.lineWidth = 5;
      roundRect(ctx, -210, -30, 420, 60, 30);
      ctx.fill(); ctx.stroke();
      ctx.font = '700 28px Fredoka, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(lbl, 0, 2);
    }

    ctx.restore();
  }

  function drawPopups(ctx, popups) {
    if (!popups || !popups.length) return;
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.restore();
  }

  function drawCoach(ctx, w, idleSec, screen) {
    if (screen !== 'play' || (w.phase !== 'ready' && (w.phase !== 'play' || idleSec < 2.2 || w.actions > 0))) return;
    ctx.save();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    var pulse = 1 + Math.sin(w.animTime * 6) * 0.05;
    ctx.translate(CV.W * 0.5, 168);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.92)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    var msg = w.duo
      ? 'اللاعب 1: A/D + W  ·  اللاعب 2: ←/→ + ↑ 🏐'
      : 'حرّك بالفأرة أو الأسهم · انقر أو مسافة للقفز والسحق! 🏐';
    roundRect(ctx, -290, -28, 580, 56, 28);
    ctx.fill(); ctx.stroke();
    ctx.font = '700 22px Fredoka, sans-serif';
    ctx.fillStyle = '#ffe14d';
    ctx.fillText(msg, 0, 1);
    ctx.restore();
  }

  function draw(ctx, w, fx, screen) {
    if (!bgCache) bgCache = buildStaticBg();

    ctx.save();
    if (fx && fx.shake) {
      ctx.translate(fx.shake.x, fx.shake.y);
    }

    ctx.drawImage(bgCache, 0, 0);
    drawWaves(ctx, w.animTime);
    drawPalmTree(ctx, 0, w.animTime);
    drawPalmTree(ctx, 1, w.animTime);
    drawLandingMarker(ctx, w);
    drawBambooNet(ctx, w);

    drawCrabCharacter(ctx, w.crabs[0], w);
    drawCrabCharacter(ctx, w.crabs[1], w);
    drawBall(ctx, w);

    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);

    if (screen === 'play') {
      drawBanners(ctx, w);
      drawCoach(ctx, w, fx ? fx.idleSec : 0, screen);
    }

    ctx.restore();
  }

  CV.art = { draw: draw };
})();

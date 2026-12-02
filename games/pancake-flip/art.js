/* Pancake Flip (فطائر السماء) — 60fps Canvas 2D Cartoon Renderer.
 * Single cached offscreen sky+diner backdrop ({ alpha: false }, reused forever across restarts),
 * zero per-frame gradients, thick #1c2250 dark-ink cartoon outlines, and squash-and-stretch. */
(function () {
  'use strict';
  var PF = window.PF;
  var INK = '#1c2250';
  var BG_H = 2160;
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

  function drawStarShape(ctx, cx, cy, rOuter, rInner) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var a = (i * Math.PI) / 4;
      var r = i % 2 === 0 ? rOuter : rInner;
      var x = cx + Math.cos(a) * r;
      var y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  // Built ONCE and reused forever across all rounds & restarts (zero extra canvases!)
  function buildBackdrop() {
    var c = document.createElement('canvas');
    c.width = PF.W;
    c.height = BG_H;
    var g = c.getContext('2d', { alpha: false });

    // Seamless tall sky gradient: Starry Cosmos (top) -> Bright Clouds (mid) -> Cozy Morning Diner (bottom)
    var sky = g.createLinearGradient(0, 0, 0, BG_H);
    sky.addColorStop(0.00, '#1e1b5e');
    sky.addColorStop(0.18, '#3b2e8a');
    sky.addColorStop(0.32, '#7b4fb8');
    sky.addColorStop(0.45, '#ff8e9e');
    sky.addColorStop(0.56, '#ffd27d');
    sky.addColorStop(0.68, '#7ad7ff');
    sky.addColorStop(0.80, '#c8f1ff');
    sky.addColorStop(0.88, '#fff2cf');
    sky.addColorStop(1.00, '#ffd89b');
    g.fillStyle = sky;
    g.fillRect(0, 0, PF.W, BG_H);

    // Top cosmos section: crescent moon, pastel planets, static starfield
    g.fillStyle = '#fff5b8';
    g.beginPath(); g.arc(1050, 175, 58, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#28226e';
    g.beginPath(); g.arc(1074, 162, 48, 0, Math.PI * 2); g.fill();

    // Cute ringed planet on left
    g.save();
    g.translate(210, 240);
    g.rotate(-0.25);
    g.strokeStyle = '#ffd27d';
    g.lineWidth = 8;
    g.beginPath(); g.ellipse(0, 0, 62, 16, 0, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#ff7aa2';
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath(); g.arc(0, 0, 32, 0, Math.PI * 2); g.fill(); g.stroke();
    g.restore();

    // Static starry dots
    g.fillStyle = 'rgba(255,250,210,0.85)';
    var stars = [
      [110,80,5],[340,115,4],[510,75,6],[740,120,4],[890,90,5],[1180,105,4],
      [140,340,4],[410,270,5],[630,210,4],[820,280,6],[970,350,4],[1160,310,5],
      [280,450,4],[540,410,5],[760,465,4],[1040,490,5],[180,560,3],[910,580,4]
    ];
    for (var si = 0; si < stars.length; si++) {
      drawStarShape(g, stars[si][0], stars[si][1], stars[si][2] * 2.2, stars[si][2] * 0.7);
      g.fill();
    }

    // Mid-sky rainbow arch & distant hot air balloons
    g.save();
    var rbCols = ['#ff5964', '#ff9f1c', '#ffd23f', '#3ddc84', '#38b6ff'];
    for (var ri = 0; ri < rbCols.length; ri++) {
      g.strokeStyle = rbCols[ri];
      g.globalAlpha = 0.34;
      g.lineWidth = 18;
      g.beginPath();
      g.arc(PF.W * 0.5, 1340, 560 - ri * 18, Math.PI * 1.08, Math.PI * 1.92);
      g.stroke();
    }
    g.restore();

    // Distant hot-air balloons
    var balloons = [[175, 970, '#ff5964', '#ffd23f'], [1105, 860, '#38b6ff', '#fff']];
    for (var bi = 0; bi < balloons.length; bi++) {
      var bx = balloons[bi][0], by = balloons[bi][1];
      g.save();
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.fillStyle = balloons[bi][2];
      g.beginPath(); g.arc(bx, by, 44, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = balloons[bi][3];
      g.beginPath(); g.ellipse(bx, by, 18, 43, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.fillStyle = '#c47a38';
      roundRect(g, bx - 14, by + 54, 28, 20, 5); g.fill(); g.stroke();
      g.beginPath();
      g.moveTo(bx - 12, by + 40); g.lineTo(bx - 10, by + 54);
      g.moveTo(bx + 12, by + 40); g.lineTo(bx + 10, by + 54);
      g.stroke();
      g.restore();
    }

    // Soft layered background cloud banks
    var clouds = [
      [190, 1210, 1.1], [1060, 1170, 1.2], [620, 1020, 0.95],
      [250, 790, 0.9], [960, 710, 1.05]
    ];
    for (var ci = 0; ci < clouds.length; ci++) {
      var cx = clouds[ci][0], cy = clouds[ci][1], cs = clouds[ci][2];
      g.fillStyle = 'rgba(255,255,255,0.68)';
      g.beginPath();
      g.arc(cx - 46 * cs, cy + 8 * cs, 34 * cs, 0, Math.PI * 2);
      g.arc(cx, cy - 8 * cs, 48 * cs, 0, Math.PI * 2);
      g.arc(cx + 52 * cs, cy + 6 * cs, 36 * cs, 0, Math.PI * 2);
      g.fill();
    }

    // Bottom Cozy Breakfast Diner interior wall (y = 1520..2160)
    var wallTop = BG_H - 590;
    g.fillStyle = '#fff5dc';
    g.fillRect(0, wallTop + 90, PF.W, 500);

    // Warm sunlit pastel wallpaper stripes
    g.fillStyle = 'rgba(255, 208, 130, 0.28)';
    for (var sx = 0; sx < PF.W; sx += 72) {
      g.fillRect(sx, wallTop + 90, 36, 460);
    }

    // Sunlit diner windows with morning sky view
    var winXs = [90, 990];
    for (var wi = 0; wi < winXs.length; wi++) {
      var wx = winXs[wi], wy = wallTop + 148, ww = 200, wh = 165;
      g.save();
      roundRect(g, wx, wy, ww, wh, 20);
      g.fillStyle = '#8ee0ff';
      g.fill();
      g.strokeStyle = '#d4863c';
      g.lineWidth = 8;
      g.stroke();
      // Clouds inside window
      g.fillStyle = '#fff';
      g.beginPath();
      g.arc(wx + 66, wy + 72, 22, 0, Math.PI * 2);
      g.arc(wx + 98, wy + 64, 28, 0, Math.PI * 2);
      g.arc(wx + 132, wy + 74, 20, 0, Math.PI * 2);
      g.fill();
      // Window cross mullions
      g.strokeStyle = '#d4863c';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(wx + ww * 0.5, wy); g.lineTo(wx + ww * 0.5, wy + wh);
      g.moveTo(wx, wy + wh * 0.5); g.lineTo(wx + ww, wy + wh * 0.5);
      g.stroke();
      // Crisp outer dark-ink frame
      g.strokeStyle = INK;
      g.lineWidth = 4;
      roundRect(g, wx - 4, wy - 4, ww + 8, wh + 8, 22);
      g.stroke();
      g.restore();
    }

    // Cozy diner breakfast awning separating diner interior from open sky above!
    var awnY = wallTop + 28;
    var sw = 80;
    for (var ax = 0; ax < PF.W; ax += sw) {
      g.fillStyle = ((ax / sw) | 0) % 2 === 0 ? '#ff5768' : '#fff8eb';
      g.beginPath();
      g.moveTo(ax, awnY);
      g.lineTo(ax + sw, awnY);
      g.lineTo(ax + sw, awnY + 56);
      g.quadraticCurveTo(ax + sw * 0.5, awnY + 80, ax, awnY + 56);
      g.closePath();
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.stroke();
    }

    // Diner wooden shelves with syrup jug & honey jar (left & right of center play lane)
    var shelfXs = [330, 810];
    for (var shi = 0; shi < shelfXs.length; shi++) {
      var shx = shelfXs[shi], shy = wallTop + 266;
      g.fillStyle = '#cf7d36';
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      roundRect(g, shx, shy, 140, 16, 6); g.fill(); g.stroke();
      // Maple syrup bottle
      g.fillStyle = '#d96b1f';
      roundRect(g, shx + 22, shy - 46, 34, 46, 10); g.fill(); g.stroke();
      g.fillStyle = '#fff5d6';
      roundRect(g, shx + 27, shy - 32, 24, 16, 4); g.fill();
      g.fillStyle = '#ffd23f';
      roundRect(g, shx + 28, shy - 56, 22, 12, 4); g.fill(); g.stroke();
      // Honey jar
      g.fillStyle = '#ffbe26';
      roundRect(g, shx + 76, shy - 38, 40, 38, 12); g.fill(); g.stroke();
      g.fillStyle = '#ff5964';
      roundRect(g, shx + 74, shy - 46, 44, 11, 5); g.fill(); g.stroke();
    }

    // Pastel ceramic backsplash tiles near counter
    var tileY = BG_H - 134;
    var tileCols = ['#fff8eb', '#ffe5b8', '#d8f5e8', '#ffdce2'];
    for (var tx = 0; tx < PF.W; tx += 40) {
      g.fillStyle = tileCols[((tx / 40) | 0) % tileCols.length];
      g.fillRect(tx, tileY, 40, 32);
      g.strokeStyle = 'rgba(28,34,80,0.18)';
      g.lineWidth = 2;
      g.strokeRect(tx, tileY, 40, 32);
    }

    // Warm honey-oak breakfast counter at bottom
    var ctrY = BG_H - 102;
    g.fillStyle = '#d88236';
    g.fillRect(0, ctrY, PF.W, 102);
    g.fillStyle = '#edf3fa';
    g.fillRect(0, ctrY - 4, PF.W, 18);
    g.fillStyle = '#fff';
    g.fillRect(0, ctrY - 2, PF.W, 5);
    g.strokeStyle = INK;
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(0, ctrY - 4); g.lineTo(PF.W, ctrY - 4);
    g.moveTo(0, ctrY + 14); g.lineTo(PF.W, ctrY + 14);
    g.stroke();

    // Cute cabinet panels on counter
    for (var cx2 = 64; cx2 < PF.W - 140; cx2 += 236) {
      g.fillStyle = '#b96420';
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      roundRect(g, cx2, ctrY + 24, 196, 66, 10); g.fill(); g.stroke();
      g.fillStyle = '#e59546';
      roundRect(g, cx2 + 10, ctrY + 32, 176, 50, 6); g.fill();
      g.fillStyle = '#ffd23f';
      g.beginPath(); g.arc(cx2 + 168, ctrY + 57, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    return c;
  }

  function toScreenY(alt, camAlt) {
    return PF.PAN_BASE_Y - (alt - camAlt);
  }

  function drawParallaxAtmosphere(ctx, w) {
    // Soft drifting cartoon clouds in mid/upper sky
    var t = w.animTime;
    ctx.save();
    for (var i = 0; i < 6; i++) {
      var cloudAlt = 260 + i * 195;
      var sy = toScreenY(cloudAlt, w.camAlt);
      if (sy < -90 || sy > PF.H + 90) continue;
      var speed = (i % 2 === 0 ? 18 : -14);
      var sx = ((i * 250 + t * speed) % (PF.W + 240) + (PF.W + 240)) % (PF.W + 240) - 120;
      ctx.fillStyle = 'rgba(255,255,255,0.78)';
      ctx.beginPath();
      ctx.arc(sx - 34, sy + 6, 26, 0, Math.PI * 2);
      ctx.arc(sx, sy - 6, 36, 0, Math.PI * 2);
      ctx.arc(sx + 38, sy + 6, 28, 0, Math.PI * 2);
      ctx.fill();
    }
    // Twinkling stars high up
    if (w.camAlt > 380) {
      var starAlpha = Math.min(0.9, (w.camAlt - 380) / 300);
      ctx.fillStyle = 'rgba(255,248,180,' + starAlpha.toFixed(2) + ')';
      for (var s = 0; s < 8; s++) {
        var stx = 120 + s * 150;
        var sty = 70 + ((s * 67) % 180);
        var pulse = 4 + Math.sin(t * 4.5 + s * 1.7) * 2.5;
        drawStarShape(ctx, stx, sty, pulse * 2.2, pulse * 0.65);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawSkyItems(ctx, w) {
    var t = w.animTime;
    for (var i = 0; i < w.items.length; i++) {
      var it = w.items[i];
      if (it.cd > 0) continue;
      var sy = toScreenY(it.alt, w.camAlt);
      if (sy < -90 || sy > PF.H + 90) continue;
      var bob = Math.sin(t * 3.5 + it.phase) * 5;

      ctx.save();
      ctx.translate(it.x, sy + bob);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.lineJoin = 'round';

      if (it.kind === 'honey') {
        // Floating Golden Honey Ring!
        var hPulse = 1 + Math.sin(t * 5 + it.phase) * 0.05;
        ctx.scale(hPulse, hPulse);
        ctx.strokeStyle = '#ff9f1c';
        ctx.lineWidth = 16;
        ctx.beginPath(); ctx.ellipse(0, 0, 42, 26, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffe052';
        ctx.lineWidth = 8;
        ctx.beginPath(); ctx.ellipse(0, -1, 42, 26, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.ellipse(0, 0, 50, 34, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 0, 34, 18, 0, 0, Math.PI * 2); ctx.stroke();
        // Dripping honey drop
        ctx.fillStyle = '#ffbe26';
        ctx.beginPath();
        ctx.moveTo(14, 30);
        ctx.quadraticCurveTo(22, 46, 14, 52);
        ctx.quadraticCurveTo(6, 46, 14, 30);
        ctx.fill(); ctx.stroke();
      } else if (it.kind === 'berry') {
        // Winged Strawberry Sky-Booster!
        var wingFlap = Math.sin(t * 14 + it.phase) * 0.35;
        // Left & right boost wings
        for (var side = -1; side <= 1; side += 2) {
          ctx.save();
          ctx.translate(side * 24, -4);
          ctx.rotate(side * (-0.25 + wingFlap));
          ctx.fillStyle = '#fff9f0';
          ctx.beginPath();
          ctx.ellipse(side * 16, 0, 19, 11, 0, 0, Math.PI * 2);
          ctx.fill(); ctx.stroke();
          ctx.restore();
        }
        // Juicy red berry body
        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath();
        ctx.moveTo(0, 30);
        ctx.bezierCurveTo(30, 14, 28, -22, 0, -24);
        ctx.bezierCurveTo(-28, -22, -30, 14, 0, 30);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
        // Seeds
        ctx.fillStyle = '#ffe680';
        var seeds = [[-9,-4],[9,-4],[0,8],[-7,12],[7,12]];
        for (var s = 0; s < seeds.length; s++) {
          ctx.beginPath(); ctx.ellipse(seeds[s][0], seeds[s][1], 2.5, 4, 0, 0, Math.PI * 2); ctx.fill();
        }
        // Green leafy crown
        ctx.fillStyle = '#3ddc84';
        ctx.beginPath();
        ctx.moveTo(-18, -20); ctx.lineTo(-6, -32); ctx.lineTo(0, -22);
        ctx.lineTo(6, -32); ctx.lineTo(18, -20); ctx.lineTo(0, -14);
        ctx.closePath(); ctx.fill(); ctx.stroke();
        // Up-boost chevron glint
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(-9, -12, 4, 0, Math.PI * 2); ctx.fill();
      } else if (it.kind === 'butter') {
        // Melting Golden Butter Pad!
        ctx.rotate(Math.sin(t * 3 + it.phase) * 0.14);
        ctx.fillStyle = '#fff275';
        roundRect(ctx, -26, -20, 52, 40, 11); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd23f';
        roundRect(ctx, -20, -4, 40, 18, 6); ctx.fill();
        ctx.fillStyle = '#fffce0';
        roundRect(ctx, -18, -14, 22, 8, 4); ctx.fill();
        // Spin sparkle arrows
        ctx.strokeStyle = '#ff9f1c';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, 0, 34, -0.5, 0.7); ctx.stroke();
      } else if (it.kind === 'cream') {
        // Fluffy Whipped-Cream Trampoline!
        var sq = it.bounceT > 0 ? Math.sin((it.bounceT / 0.35) * Math.PI) * 0.25 : 0;
        ctx.scale(1 + sq, 1 - sq * 0.8);
        // Springy waffle base
        ctx.fillStyle = '#f2a449';
        roundRect(ctx, -56, 4, 112, 18, 9); ctx.fill(); ctx.stroke();
        // Seamless puffy cream dollops (ink silhouette then clean white puffs)
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(-34, 0, 26, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -8, 32, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(34, 0, 26, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fffdf8';
        ctx.beginPath(); ctx.arc(-34, 0, 21.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(0, -8, 27.5, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.arc(34, 0, 21.5, 0, Math.PI * 2); ctx.fill();
        // Glossy red cherry on top!
        ctx.fillStyle = '#ff3b5c';
        ctx.beginPath(); ctx.arc(0, -34, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(-3, -37, 3.2, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawMiniPancake(ctx, x, y, r, golden) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.fillStyle = golden ? '#ffe052' : '#f4a942';
    ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.34, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#c95c1a';
    ctx.beginPath(); ctx.ellipse(0, -3, r * 0.72, r * 0.18, 0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawBearChef(ctx, w) {
    var sy = toScreenY(w.goalAlt, w.camAlt);
    var bx = w.bear.x;
    var cheerBounce = w.bear.cheerT > 0 ? Math.abs(Math.sin(w.animTime * 16)) * 16 : Math.sin(w.animTime * 2.6) * 5;
    var readyToServe = w.pancake.state === 'air' && w.pancake.airFlips >= w.reqSpins;

    // If Bear is above the top of the screen, draw a helpful directional beacon at top!
    if (sy < -60) {
      ctx.save();
      var indX = Math.max(120, Math.min(PF.W - 120, bx));
      ctx.translate(indX, 116);
      ctx.fillStyle = readyToServe ? '#3ddc84' : '#ffd23f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      roundRect(ctx, -96, -24, 192, 46, 23); ctx.fill(); ctx.stroke();
      // Up arrow triangle
      ctx.beginPath();
      ctx.moveTo(0, -38); ctx.lineTo(-14, -22); ctx.lineTo(14, -22);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.direction = 'rtl';
      ctx.font = '700 20px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = INK;
      var remAlt = Math.max(0, Math.round((w.goalAlt - w.pancake.alt) / 10));
      ctx.fillText('🐻 الطبق: ' + remAlt + ' م', 0, 0);
      ctx.restore();
      return;
    }

    ctx.save();
    ctx.translate(bx, sy - cheerBounce);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';

    // Seamless Fluffy Royal Cloud Balcony under Bear Chef (2-pass silhouette + soft interior)
    var puffs = [[-122, 34, 38], [-58, 42, 46], [0, 44, 48], [58, 42, 46], [122, 34, 38]];
    ctx.fillStyle = INK;
    for (var pi = 0; pi < puffs.length; pi++) {
      ctx.beginPath(); ctx.arc(puffs[pi][0], puffs[pi][1], puffs[pi][2] + 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#fffdf8';
    for (var pj = 0; pj < puffs.length; pj++) {
      ctx.beginPath(); ctx.arc(puffs[pj][0], puffs[pj][1], puffs[pj][2], 0, Math.PI * 2); ctx.fill();
    }
    // Soft curved lower cloud shadow (no sharp rectangle!)
    ctx.fillStyle = '#eaf6ff';
    ctx.beginPath();
    ctx.ellipse(0, 56, 126, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    // Keep top fluff crisp white over the soft shadow
    ctx.fillStyle = '#fffdf8';
    ctx.beginPath();
    ctx.ellipse(0, 38, 128, 24, 0, 0, Math.PI * 2);
    ctx.fill();

    // Bear Chef torso behind the plate
    ctx.save();
    ctx.translate(0, -48);
    // Bear round ears
    ctx.fillStyle = '#9c5a2c';
    ctx.beginPath(); ctx.arc(-56, -78, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(56, -78, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2b880';
    ctx.beginPath(); ctx.arc(-56, -78, 12, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(56, -78, 12, 0, Math.PI * 2); ctx.fill();

    // Bear plush white chef coat body
    ctx.fillStyle = '#fff9f0';
    ctx.beginPath(); ctx.ellipse(0, 26, 78, 56, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Red chef kerchief
    ctx.fillStyle = '#ff4d64';
    ctx.beginPath(); ctx.moveTo(-36, -6); ctx.lineTo(36, -6); ctx.lineTo(0, 24); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Bear cheerful head
    ctx.fillStyle = '#a86333';
    ctx.beginPath(); ctx.arc(0, -42, 62, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Cream muzzle
    ctx.fillStyle = '#ffe5c2';
    ctx.beginPath(); ctx.ellipse(0, -24, 32, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // Cute dark nose
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(0, -32, 11, 7.5, 0, 0, Math.PI * 2); ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255,112,136,0.55)';
    ctx.beginPath();
    ctx.ellipse(-38, -28, 12, 7.5, 0, 0, Math.PI * 2);
    ctx.ellipse(38, -28, 12, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes (cheerful arcs when cheering or blinking, shiny eyes normally)
    if (w.bear.cheerT > 0) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(-22, -50, 10, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(22, -50, 10, Math.PI * 1.1, Math.PI * 1.9);
      ctx.stroke();
    } else if (w.bear.blinkT < 0) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-30, -50); ctx.lineTo(-14, -50);
      ctx.moveTo(14, -50); ctx.lineTo(30, -50);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.arc(-22, -50, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(22, -50, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-21, -49, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(23, -49, 5.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-23, -52, 2.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(21, -52, 2.2, 0, Math.PI * 2); ctx.fill();
    }

    // Bear warm smile
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.lineCap = 'round';
    if (w.bear.cheerT > 0) {
      ctx.fillStyle = '#ff5964';
      ctx.beginPath(); ctx.arc(0, -18, 12, 0, Math.PI); ctx.closePath(); ctx.fill(); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0, -21, 12, 0.15, Math.PI - 0.15); ctx.stroke();
    }

    // Giant puffy Chef Toque Hat (seamless 2-pass silhouette + crisp white puffs)!
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-28, -116, 30.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(28, -116, 30.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -128, 36.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-28, -116, 26, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(28, -116, 26, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -128, 32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.fillStyle = '#fff8ee';
    roundRect(ctx, -38, -110, 76, 26, 8); ctx.fill(); ctx.stroke();
    // Gold ribbon on chef hat
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-36, -93, 72, 7);
    ctx.restore();

    // Royal Golden Serving Plate held in front!
    var pw = w.bear.plateHalfW;
    if (readyToServe) {
      var glowP = 1 + Math.sin(w.animTime * 10) * 0.06;
      ctx.fillStyle = 'rgba(61, 220, 132, 0.28)';
      ctx.beginPath(); ctx.ellipse(0, 4, pw * 1.14 * glowP, 34 * glowP, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.ellipse(0, 8, pw, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff8dc';
    ctx.beginPath(); ctx.ellipse(0, 4, pw * 0.82, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Bear paws gripping sides of plate
    ctx.fillStyle = '#a86333';
    ctx.beginPath(); ctx.ellipse(-pw + 6, 8, 20, 14, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(pw - 6, 8, 20, 14, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Already stacked pancakes sitting proudly on the Royal Plate!
    var showStack = Math.min(w.stacked, 8);
    for (var st = 0; st < showStack; st++) {
      drawMiniPancake(ctx, 0, -2 - st * 11, 52, st % 2 === 1 || w.feverT > 0);
    }
    if (showStack > 0) {
      // Butter pat crowning the stack
      ctx.fillStyle = '#fff275';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      roundRect(ctx, -12, -16 - showStack * 11, 24, 12, 4); ctx.fill(); ctx.stroke();
    }

    // Target Spin / Ready badge right beside Bear Chef!
    ctx.save();
    ctx.translate(pw + 62, -26);
    ctx.fillStyle = readyToServe ? '#3ddc84' : '#1c2250';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3.5;
    roundRect(ctx, -56, -22, 112, 44, 22); ctx.fill(); ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = '700 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = readyToServe ? '#09301b' : '#fff';
    var badgeTxt = readyToServe ? '✓ جاهز!' : ('🔄 ' + w.pancake.airFlips + '/' + w.reqSpins);
    ctx.fillText(badgeTxt, 0, 1);
    ctx.restore();

    ctx.restore();
  }

  function drawToaster(ctx, w) {
    if (w.toaster.popT <= 0) return;
    var sy = toScreenY(-28, w.camAlt);
    if (sy > PF.H + 100) return;
    var popLift = Math.sin(Math.min(1, w.toaster.popT / 0.85) * Math.PI) * 28;

    ctx.save();
    ctx.translate(w.toaster.x, sy - popLift);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    // Bouncy toast peeking out!
    ctx.fillStyle = '#f2b154';
    roundRect(ctx, -34, -44, 68, 36, 12); ctx.fill(); ctx.stroke();
    // Chrome toaster body
    ctx.fillStyle = '#dde7f5';
    roundRect(ctx, -48, -22, 96, 54, 16); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    roundRect(ctx, -36, -14, 18, 34, 8); ctx.fill();
    // Cute smiling face on safety toaster
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-10, 4, 4, 0, Math.PI * 2); ctx.arc(14, 4, 4, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(2, 10, 7, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.restore();
  }

  function drawSpringPan(ctx, w) {
    var sy = toScreenY(0, w.camAlt);
    if (sy > PF.H + 140) return;
    var panSkin = PF.PANS[w.panIdx] || PF.PANS[0];
    var bend = w.pan.bend;
    var py = sy + bend;

    ctx.save();
    ctx.translate(w.pan.x, 0);

    // Coiled metallic spring pedestal below skillet
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    var topS = py + 24;
    var botS = sy + 94;
    var coils = 4;
    ctx.beginPath();
    ctx.moveTo(0, topS);
    for (var ci = 0; ci < coils; ci++) {
      var cy1 = topS + ((ci + 0.5) / coils) * (botS - topS);
      var cy2 = topS + ((ci + 1) / coils) * (botS - topS);
      ctx.lineTo(ci % 2 === 0 ? -24 : 24, cy1);
      ctx.lineTo(ci % 2 === 0 ? 24 : -24, cy2);
    }
    ctx.lineTo(0, botS);
    ctx.stroke();
    ctx.strokeStyle = '#d5e0f0';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // Pedestal base
    ctx.fillStyle = '#ff5964';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    roundRect(ctx, -56, botS - 4, 112, 22, 10); ctx.fill(); ctx.stroke();

    // Skillet + handle
    ctx.save();
    ctx.translate(0, py);
    ctx.rotate(w.pan.tilt);

    // Magnetic catch glow arc when cushioning or in Chef Fever!
    if (w.pan.cushion || w.feverT > 0) {
      var halfCatch = w.catchHalfW * (w.feverT > 0 ? 1.25 : 1.0);
      ctx.strokeStyle = w.feverT > 0 ? 'rgba(255, 224, 66, 0.72)' : 'rgba(72, 212, 255, 0.72)';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.arc(0, 6, halfCatch, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    }

    // Long skillet handle on right
    ctx.fillStyle = panSkin.handle;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    roundRect(ctx, 84, -4, 96, 22, 11); ctx.fill(); ctx.stroke();
    // Handle hang hole
    ctx.fillStyle = '#fff5dc';
    ctx.beginPath(); ctx.arc(162, 7, 5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Skillet main body
    ctx.fillStyle = panSkin.body;
    ctx.beginPath();
    ctx.moveTo(-102, 0);
    ctx.lineTo(102, 0);
    ctx.quadraticCurveTo(92, 34, 64, 34);
    ctx.lineTo(-64, 34);
    ctx.quadraticCurveTo(-92, 34, -102, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Skillet shiny inner rim
    ctx.fillStyle = panSkin.rim;
    ctx.beginPath(); ctx.ellipse(0, 0, 104, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = panSkin.body;
    ctx.beginPath(); ctx.ellipse(0, 1, 88, 9, 0, 0, Math.PI * 2); ctx.fill();

    // Skin decorative accents on front of skillet
    if (panSkin.id === 'stars') {
      ctx.fillStyle = '#ffd23f';
      drawStarShape(ctx, -36, 19, 9, 3.5); ctx.fill();
      drawStarShape(ctx, 0, 21, 11, 4); ctx.fill();
      drawStarShape(ctx, 36, 19, 9, 3.5); ctx.fill();
    } else if (panSkin.id === 'strawberry') {
      ctx.fillStyle = '#ffe680';
      for (var si = -2; si <= 2; si++) {
        ctx.beginPath(); ctx.ellipse(si * 22, 19, 3, 4.5, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else if (panSkin.id === 'dragon') {
      ctx.fillStyle = '#ff7038';
      for (var di = -2; di <= 2; di++) {
        ctx.beginPath();
        ctx.moveTo(di * 24 - 8, 28); ctx.lineTo(di * 24, 12); ctx.lineTo(di * 24 + 8, 28);
        ctx.closePath(); ctx.fill();
      }
    } else if (panSkin.id === 'rainbow') {
      var rbs = ['#ff5964', '#ffd23f', '#3ddc84', '#38b6ff'];
      for (var ri = 0; ri < rbs.length; ri++) {
        ctx.fillStyle = rbs[ri];
        ctx.fillRect(-64 + ri * 32, 15, 32, 10);
      }
    } else if (panSkin.id === 'golden') {
      ctx.fillStyle = '#fff9c4';
      drawStarShape(ctx, 0, 20, 12, 4.5); ctx.fill();
    }

    ctx.restore();
    ctx.restore();

    // Sizzling Power Charge Meter right beside the skillet when charging!
    if (w.pancake.state === 'charging') {
      drawChargeMeter(ctx, w, w.pan.x - 168, py - 95);
    }
  }

  function drawChargeMeter(ctx, w, mx, my) {
    var mh = 148, mw = 28;
    var p = w.pancake;
    var inSweet = p.charge >= w.sweetLo && p.charge <= w.sweetHi;

    ctx.save();
    ctx.translate(mx, my);
    // Outer dark pill housing
    ctx.fillStyle = '#1c2250';
    ctx.strokeStyle = inSweet ? '#3ddc84' : '#fff';
    ctx.lineWidth = 4;
    roundRect(ctx, 0, 0, mw, mh, 14); ctx.fill(); ctx.stroke();

    // Inner track
    var pad = 5;
    var ih = mh - pad * 2;
    ctx.fillStyle = '#2d356e';
    roundRect(ctx, pad, pad, mw - pad * 2, ih, 9); ctx.fill();

    // Green/gold Sweet Spot Zone!
    var swTop = pad + ih * (1 - w.sweetHi);
    var swH = ih * (w.sweetHi - w.sweetLo);
    ctx.fillStyle = inSweet ? '#3ddc84' : '#ffd23f';
    roundRect(ctx, pad, swTop, mw - pad * 2, swH, 6); ctx.fill();

    // Current fill bar
    var fillH = ih * p.charge;
    ctx.fillStyle = inSweet ? '#5effa8' : '#ff8a24';
    roundRect(ctx, pad + 3, pad + ih - fillH, mw - pad * 2 - 6, fillH, 5); ctx.fill();

    // Chunky indicator arrow at current charge
    var ny = pad + ih * (1 - p.charge);
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(mw + 2, ny);
    ctx.lineTo(mw + 16, ny - 9);
    ctx.lineTo(mw + 16, ny + 9);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Sweet star icon beside sweet zone
    ctx.fillStyle = '#ffd23f';
    drawStarShape(ctx, -16, swTop + swH * 0.5, 11, 4.5);
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawPancake(ctx, w) {
    var p = w.pancake;
    var sy = toScreenY(p.alt, w.camAlt) + (p.state === 'ready' || p.state === 'charging' ? w.pan.bend - 14 : 0);
    var feverOn = w.feverT > 0;

    // Motion trail when soaring
    if (p.state === 'air' && p.trail.length > 1) {
      ctx.save();
      for (var ti = 0; ti < p.trail.length; ti++) {
        var pt = p.trail[ti];
        var tsy = toScreenY(pt.alt, w.camAlt);
        var a = ((ti + 1) / p.trail.length) * 0.38;
        ctx.fillStyle = feverOn ? ('rgba(255,224,66,' + a.toFixed(2) + ')') : ('rgba(255,245,210,' + a.toFixed(2) + ')');
        ctx.beginPath();
        ctx.ellipse(pt.x, tsy, p.r * (0.45 + 0.5 * (ti / p.trail.length)), 16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(p.x, sy);

    // Chef Fever golden radiant aura!
    if (feverOn) {
      var fp = 1 + Math.sin(w.animTime * 12) * 0.1;
      ctx.fillStyle = 'rgba(255, 224, 66, 0.35)';
      ctx.beginPath(); ctx.arc(0, 0, p.r * 1.45 * fp, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, p.r * 1.2 * fp, 0, Math.PI * 2); ctx.stroke();
    }

    ctx.rotate(p.rot);
    ctx.scale(p.squashX, p.squashY);

    var rx = p.r * 1.12;
    var ry = 24;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';

    // Fluffy golden pancake body
    ctx.fillStyle = feverOn ? '#ffe14f' : '#f4a942';
    roundRect(ctx, -rx, -ry, rx * 2, ry * 2, 22); ctx.fill(); ctx.stroke();

    // Lighter crispy top highlight
    ctx.fillStyle = feverOn ? '#fff7a8' : '#ffd275';
    roundRect(ctx, -rx + 6, -ry + 4, (rx - 6) * 2, ry * 0.85, 14); ctx.fill();

    // Glossy maple syrup drip cap
    ctx.fillStyle = '#c85a17';
    ctx.beginPath();
    ctx.moveTo(-rx * 0.72, -ry + 2);
    ctx.lineTo(rx * 0.72, -ry + 2);
    ctx.quadraticCurveTo(rx * 0.75, -2, rx * 0.45, -4);
    ctx.quadraticCurveTo(rx * 0.3, 10, rx * 0.15, -4);
    ctx.quadraticCurveTo(-rx * 0.1, 6, -rx * 0.32, -6);
    ctx.quadraticCurveTo(-rx * 0.6, 8, -rx * 0.72, -ry + 2);
    ctx.closePath();
    ctx.fill();

    // Cute pat of butter on top (bigger & shinier when butter-boosted!)
    var bScale = p.buttered ? 1.32 : 1.0;
    ctx.fillStyle = '#fff275';
    roundRect(ctx, -13 * bScale, -ry - 9 * bScale, 26 * bScale, 13 * bScale, 4);
    ctx.fill(); ctx.stroke();

    // Expressive cute cartoon face on the pancake!
    ctx.fillStyle = 'rgba(255, 105, 128, 0.55)';
    ctx.beginPath();
    ctx.ellipse(-22, 6, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.ellipse(22, 6, 7, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-13, 0, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(13, 0, 7.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-12, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(14, 0, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-13.5, -2, 1.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(12.5, -2, 1.5, 0, Math.PI * 2); ctx.fill();

    // Mouth (happy smile on pan, thrilled "O" grin in air!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    if (p.state === 'air' || p.state === 'served') {
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(0, 9, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (p.state === 'charging') {
      ctx.beginPath(); ctx.moveTo(-7, 9); ctx.lineTo(7, 9); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0, 6, 7, 0.15, Math.PI - 0.15); ctx.stroke();
    }

    ctx.restore();

    // Live spin counter pill floating neatly beside airborne pancake
    if (p.state === 'air' && p.airFlips > 0) {
      ctx.save();
      ctx.translate(p.x + 68, sy - 26);
      ctx.fillStyle = p.airFlips >= w.reqSpins ? '#3ddc84' : '#ffd23f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      roundRect(ctx, -38, -17, 76, 34, 17); ctx.fill(); ctx.stroke();
      ctx.direction = 'rtl';
      ctx.font = '700 20px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = INK;
      ctx.fillText('\u200E×' + p.airFlips + ' 🔄', 0, 1);
      ctx.restore();
    }
  }

  function drawAltitudeGauge(ctx, w, screen) {
    if (screen !== 'play' && screen !== 'pause') return;
    var gx = PF.W - 36, topY = 136, botY = 560, gh = botY - topY;
    var frac = Math.max(0, Math.min(1, w.pancake.alt / Math.max(1, w.goalAlt)));

    ctx.save();
    ctx.fillStyle = 'rgba(28, 34, 80, 0.72)';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3;
    roundRect(ctx, gx - 10, topY, 20, gh, 10); ctx.fill(); ctx.stroke();

    // Filled altitude bar
    var fh = gh * frac;
    ctx.fillStyle = w.feverT > 0 ? '#ffe052' : '#48e5ff';
    roundRect(ctx, gx - 6, botY - fh + 3, 12, Math.max(0, fh - 6), 6); ctx.fill();

    // Bear icon dot at top
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(gx, topY, 15, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.font = '700 16px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🐻', gx, topY + 1);

    // Pancake marker moving along track
    var py = botY - fh;
    ctx.fillStyle = '#f4a942';
    ctx.beginPath(); ctx.arc(gx, py, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  function drawPopups(ctx, popups) {
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      var a = Math.max(0, p.life / p.max);
      ctx.save();
      ctx.globalAlpha = a;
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

  function drawCoach(ctx, w, idleSec, screen) {
    if (screen !== 'play' || w.actions > 0 || idleSec < 1.6) return;
    var sy = toScreenY(0, w.camAlt) - 120;
    var pulse = 1 + Math.sin(w.animTime * 6.5) * 0.06;
    ctx.save();
    ctx.translate(w.pan.x, sy);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.92)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    roundRect(ctx, -168, -28, 336, 56, 28); ctx.fill(); ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = '700 22px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('اضغط مطولًا ثم اترك للقلب! 🥞', 0, 1);
    ctx.restore();
  }

  function draw(ctx, w, fx, screen) {
    if (!bgCache) bgCache = buildBackdrop();

    ctx.save();
    if (fx && fx.shake) {
      ctx.translate(fx.shake.x, fx.shake.y);
    }

    // Blit vertical slice of single pre-rendered sky+diner backdrop
    var maxSrcY = BG_H - PF.H;
    var srcY = Math.max(0, Math.min(maxSrcY, maxSrcY - w.camAlt * 1.12));
    ctx.drawImage(bgCache, 0, srcY, PF.W, PF.H, 0, 0, PF.W, PF.H);

    // Subtle warm golden tint overlay during Chef Fever
    if (w.feverT > 0) {
      ctx.fillStyle = 'rgba(255, 210, 63, 0.14)';
      ctx.fillRect(0, 0, PF.W, PF.H);
    }

    drawParallaxAtmosphere(ctx, w);
    drawSkyItems(ctx, w);
    drawBearChef(ctx, w);
    drawToaster(ctx, w);
    drawSpringPan(ctx, w);
    drawPancake(ctx, w);

    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);

    drawAltitudeGauge(ctx, w, screen);
    drawCoach(ctx, w, fx ? fx.idleSec : 0, screen);

    ctx.restore();
  }

  PF.art = { draw: draw, toScreenY: toScreenY };
})();

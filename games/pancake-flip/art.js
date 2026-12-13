/* Pancake Flip (فطائر السماء) — 60fps Canvas 2D Auto-Catch Sky Stacker Renderer.
 * Cached offscreen sunlit kitchen+sky backdrop ({ alpha: false }), thick #1c2250 cartoon outlines,
 * zero per-frame gradients or allocations. */
(function () {
  'use strict';
  var PF = window.PF;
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

  function starPath(ctx, cx, cy, rOut, rIn, pts) {
    ctx.beginPath();
    for (var i = 0; i < pts * 2; i++) {
      var a = (i * Math.PI) / pts - Math.PI * 0.5;
      var r = i % 2 === 0 ? rOut : rIn;
      var x = cx + Math.cos(a) * r;
      var y = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function buildBackdrop() {
    var c = document.createElement('canvas');
    c.width = PF.W;
    c.height = PF.H;
    var g = c.getContext('2d', { alpha: false });

    // Joyful sunlit morning sky opening above the cozy diner!
    var sky = g.createLinearGradient(0, 0, 0, PF.H);
    sky.addColorStop(0.0, '#6cd4ff');
    sky.addColorStop(0.42, '#c8f1ff');
    sky.addColorStop(0.66, '#fff5dc');
    sky.addColorStop(1.0, '#ffe2ad');
    g.fillStyle = sky;
    g.fillRect(0, 0, PF.W, PF.H);

    // Soft rainbow arc in upper sky
    var rb = ['#ff5964', '#ff9f1c', '#ffd23f', '#3ddc84', '#38b6ff'];
    g.save();
    for (var ri = 0; ri < rb.length; ri++) {
      g.strokeStyle = rb[ri];
      g.globalAlpha = 0.25;
      g.lineWidth = 14;
      g.beginPath();
      g.arc(PF.W * 0.5, 500, 480 - ri * 14, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
    }
    g.restore();

    // Soft background clouds
    var clouds = [[180, 128, 1.0], [1085, 118, 1.15], [640, 102, 0.9]];
    g.fillStyle = 'rgba(255,255,255,0.78)';
    for (var ci = 0; ci < clouds.length; ci++) {
      var cx = clouds[ci][0], cy = clouds[ci][1], cs = clouds[ci][2];
      g.beginPath();
      g.arc(cx - 42 * cs, cy + 6 * cs, 30 * cs, 0, Math.PI * 2);
      g.arc(cx, cy - 8 * cs, 44 * cs, 0, Math.PI * 2);
      g.arc(cx + 46 * cs, cy + 6 * cs, 32 * cs, 0, Math.PI * 2);
      g.fill();
    }

    // Diner warm pastel wall behind lower half
    var wallY = 390;
    g.fillStyle = '#fff6de';
    g.fillRect(0, wallY, PF.W, PF.H - wallY);
    g.fillStyle = 'rgba(255, 206, 124, 0.24)';
    for (var sx = 0; sx < PF.W; sx += 72) {
      g.fillRect(sx, wallY, 36, PF.H - wallY);
    }

    // Red & cream breakfast awning scalloped rim separating open sky from kitchen!
    var sw = 80;
    for (var ax = 0; ax < PF.W; ax += sw) {
      g.fillStyle = ((ax / sw) | 0) % 2 === 0 ? '#ff5768' : '#fff9ee';
      g.beginPath();
      g.moveTo(ax, wallY - 12);
      g.lineTo(ax + sw, wallY - 12);
      g.lineTo(ax + sw, wallY + 26);
      g.quadraticCurveTo(ax + sw * 0.5, wallY + 46, ax, wallY + 26);
      g.closePath();
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      g.stroke();
    }

    // Wooden shelves with syrup jugs on far left & right
    var shelfXs = [36, 1110];
    for (var shi = 0; shi < shelfXs.length; shi++) {
      var shx = shelfXs[shi], shy = 505;
      g.fillStyle = '#cf7d36';
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      roundRect(g, shx, shy, 134, 15, 6); g.fill(); g.stroke();
      g.fillStyle = '#d96b1f';
      roundRect(g, shx + 20, shy - 44, 34, 44, 10); g.fill(); g.stroke();
      g.fillStyle = '#ffd23f';
      roundRect(g, shx + 26, shy - 54, 22, 12, 4); g.fill(); g.stroke();
      g.fillStyle = '#ffbe26';
      roundRect(g, shx + 74, shy - 36, 38, 36, 11); g.fill(); g.stroke();
      g.fillStyle = '#ff5964';
      roundRect(g, shx + 72, shy - 44, 42, 10, 5); g.fill(); g.stroke();
    }

    // Warm honey-oak breakfast counter at bottom
    var ctrY = PF.COUNTER_Y;
    g.fillStyle = '#d88236';
    g.fillRect(0, ctrY, PF.W, PF.H - ctrY);
    g.fillStyle = '#f2f7fc';
    g.fillRect(0, ctrY - 4, PF.W, 18);
    g.fillStyle = '#fff';
    g.fillRect(0, ctrY - 2, PF.W, 5);
    g.strokeStyle = INK;
    g.lineWidth = 4.5;
    g.beginPath();
    g.moveTo(0, ctrY - 4); g.lineTo(PF.W, ctrY - 4);
    g.moveTo(0, ctrY + 14); g.lineTo(PF.W, ctrY + 14);
    g.stroke();

    for (var cx2 = 60; cx2 < PF.W - 140; cx2 += 238) {
      g.fillStyle = '#b96420';
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      roundRect(g, cx2, ctrY + 22, 196, 72, 10); g.fill(); g.stroke();
      g.fillStyle = '#e59546';
      roundRect(g, cx2 + 10, ctrY + 30, 176, 56, 6); g.fill();
      g.fillStyle = '#ffd23f';
      g.beginPath(); g.arc(cx2 + 168, ctrY + 58, 7.5, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    return c;
  }

  function drawSkyRings(ctx, w) {
    var t = w.animTime;
    for (var i = 0; i < w.skyRings.length; i++) {
      var rg = w.skyRings[i];
      var bob = Math.sin(t * 3.4 + rg.phase) * 5;
      var sc = 1 + rg.flash * 0.3;
      ctx.save();
      ctx.translate(rg.x, rg.y + bob);
      ctx.scale(sc, sc);
      ctx.globalAlpha = rg.cd > 0 ? 0.35 : 1;

      if (rg.kind === 'syrup') {
        // Golden Maple Syrup Ring!
        ctx.strokeStyle = '#d96b1f';
        ctx.lineWidth = 14;
        ctx.beginPath(); ctx.ellipse(0, 0, 42, 24, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = '#ffe052';
        ctx.lineWidth = 7;
        ctx.beginPath(); ctx.ellipse(0, -1, 42, 24, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.ellipse(0, 0, 49, 31, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 0, 35, 17, 0, 0, Math.PI * 2); ctx.stroke();
        // Maple syrup badge
        ctx.fillStyle = '#1c2250';
        ctx.strokeStyle = '#ffd23f';
        ctx.lineWidth = 2.8;
        roundRect(ctx, -26, -13, 52, 26, 13); ctx.fill(); ctx.stroke();
        ctx.direction = 'ltr';
        ctx.font = '700 16px Fredoka, sans-serif';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffd23f';
        ctx.fillText('🍁+1', 0, 1);
      } else {
        // Golden Butter Star Ring!
        ctx.fillStyle = 'rgba(255, 242, 117, 0.32)';
        ctx.beginPath(); ctx.arc(0, 0, rg.r * 1.15, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff275';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4;
        starPath(ctx, 0, 0, 32, 15, 5); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffd23f';
        roundRect(ctx, -14, -9, 28, 18, 5); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawPancakeBody(ctx, x, y, r, kind, golden, rot, sqX, sqY, faceMode, fever) {
    ctx.save();
    ctx.translate(x, y);
    if (golden || fever) {
      ctx.fillStyle = 'rgba(255, 224, 72, 0.32)';
      ctx.beginPath(); ctx.ellipse(0, 0, r * 1.28, 30, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.rotate(rot || 0);
    ctx.scale(sqX || 1, sqY || 1);

    var rx = r * 1.12;
    var ry = 21;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.lineJoin = 'round';

    // Fluffy golden pancake body
    ctx.fillStyle = golden || fever ? '#ffe14f' : (kind === 'berry' ? '#ffb5c8' : '#f4a942');
    roundRect(ctx, -rx, -ry, rx * 2, ry * 2, 19); ctx.fill(); ctx.stroke();

    // Top warm highlight
    ctx.fillStyle = golden || fever ? '#fff7b0' : (kind === 'berry' ? '#ffdbe5' : '#ffd275');
    roundRect(ctx, -rx + 6, -ry + 4, (rx - 6) * 2, ry * 0.78, 12); ctx.fill();

    // Maple syrup / strawberry glaze drip
    ctx.fillStyle = kind === 'berry' ? '#ff3b5c' : '#c85a17';
    ctx.beginPath();
    ctx.moveTo(-rx * 0.72, -ry + 2);
    ctx.lineTo(rx * 0.72, -ry + 2);
    ctx.quadraticCurveTo(rx * 0.74, -2, rx * 0.44, -4);
    ctx.quadraticCurveTo(rx * 0.28, 9, rx * 0.12, -4);
    ctx.quadraticCurveTo(-rx * 0.12, 6, -rx * 0.34, -5);
    ctx.quadraticCurveTo(-rx * 0.6, 7, -rx * 0.72, -ry + 2);
    ctx.closePath();
    ctx.fill();

    // Pat of golden butter or strawberry on top!
    if (kind === 'berry') {
      ctx.fillStyle = '#ff3b5c';
      ctx.beginPath(); ctx.arc(0, -ry - 4, 9, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3ddc84';
      ctx.beginPath(); ctx.ellipse(0, -ry - 12, 7, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = '#fff275';
      roundRect(ctx, -12, -ry - 8, 24, 11, 4); ctx.fill(); ctx.stroke();
    }

    // Cute cartoon face on top / falling pancakes!
    if (faceMode) {
      ctx.fillStyle = 'rgba(255, 105, 128, 0.52)';
      ctx.beginPath(); ctx.ellipse(-20, 5, 6, 4, 0, 0, Math.PI * 2); ctx.ellipse(20, 5, 6, 4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(-12, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(12, 0, 6.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-11, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(13, 0, 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      if (faceMode === 'air') {
        ctx.fillStyle = '#ff4d6d';
        ctx.beginPath(); ctx.arc(0, 8, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(0, 5, 6, 0.15, Math.PI - 0.15); ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawBearAndStack(ctx, w) {
    var bx = w.bear.x;
    var flipLift = Math.sin(w.bear.flipAnim * Math.PI) * 28;
    var cheerHop = w.bear.cheerT > 0 ? Math.abs(Math.sin(w.animTime * 16)) * 10 : 0;
    var py = PF.PLATE_Y + w.camY - flipLift - cheerHop;
    var panSkin = PF.PANS[w.panIdx] || PF.PANS[0];
    var pw = w.plateHalfW;

    ctx.save();
    ctx.translate(bx, py);

    // Friendly Bear Chef standing proudly behind his gleaming plate!
    ctx.save();
    ctx.translate(0, -14);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';

    // Ears
    ctx.fillStyle = '#9c5a2c';
    ctx.beginPath(); ctx.arc(-42, -62, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(42, -62, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f2b880';
    ctx.beginPath(); ctx.arc(-42, -62, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(42, -62, 9, 0, Math.PI * 2); ctx.fill();

    // Chef coat torso reaching down to counter
    ctx.fillStyle = '#fff9f0';
    ctx.beginPath(); ctx.ellipse(0, 34, 62, 50, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ff4d64';
    ctx.beginPath(); ctx.moveTo(-26, -2); ctx.lineTo(26, -2); ctx.lineTo(0, 20); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Head
    ctx.fillStyle = '#a86333';
    ctx.beginPath(); ctx.arc(0, -34, 46, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe5c2';
    ctx.beginPath(); ctx.ellipse(0, -20, 24, 16, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.ellipse(0, -26, 8.5, 5.5, 0, 0, Math.PI * 2); ctx.fill();

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255,112,136,0.55)';
    ctx.beginPath(); ctx.ellipse(-28, -23, 9, 5.5, 0, 0, Math.PI * 2); ctx.ellipse(28, -23, 9, 5.5, 0, 0, Math.PI * 2); ctx.fill();

    // Eyes
    if (w.bear.cheerT > 0) {
      ctx.strokeStyle = INK; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(-16, -40, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
      ctx.beginPath(); ctx.arc(16, -40, 8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else if (w.bear.blinkT < 0) {
      ctx.strokeStyle = INK; ctx.lineWidth = 3.8;
      ctx.beginPath(); ctx.moveTo(-23, -40); ctx.lineTo(-9, -40); ctx.moveTo(9, -40); ctx.lineTo(23, -40); ctx.stroke();
    } else {
      ctx.fillStyle = '#fff'; ctx.lineWidth = 3.2;
      ctx.beginPath(); ctx.arc(-16, -40, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(16, -40, 8.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-15, -39, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(17, -39, 4.2, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-17, -42, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(15, -42, 1.8, 0, Math.PI * 2); ctx.fill();
    }

    // Smile
    ctx.strokeStyle = INK; ctx.lineWidth = 3.4; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(0, -17, 8.5, 0.15, Math.PI - 0.15); ctx.stroke();

    // Chef Toque Hat
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-19, -86, 21, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(19, -86, 21, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -96, 25, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-19, -86, 17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(19, -86, 17, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(0, -96, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff8ee'; ctx.strokeStyle = INK; ctx.lineWidth = 4;
    roundRect(ctx, -26, -82, 52, 19, 6); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-24, -70, 48, 5);
    ctx.restore();

    // Sticky-syrup magnet aura when Fever or Berry Magnet is active!
    if (w.feverT > 0 || w.magnetT > 0) {
      var gp = 1 + Math.sin(w.animTime * 11) * 0.06;
      ctx.fillStyle = w.feverT > 0 ? 'rgba(255, 224, 66, 0.28)' : 'rgba(255, 110, 150, 0.26)';
      ctx.beginPath(); ctx.ellipse(0, 6, (pw + 34) * gp, 28 * gp, 0, 0, Math.PI * 2); ctx.fill();
    }

    // Bear Chef's Wide Gleaming Skillet / Plate (uses equipped Pan Shop skin!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.fillStyle = panSkin.handle;
    roundRect(ctx, pw - 10, -2, 62, 18, 9); ctx.fill(); ctx.stroke();
    ctx.fillStyle = panSkin.body;
    ctx.beginPath();
    ctx.moveTo(-pw, 0); ctx.lineTo(pw, 0);
    ctx.quadraticCurveTo(pw * 0.9, 28, pw * 0.65, 28);
    ctx.lineTo(-pw * 0.65, 28);
    ctx.quadraticCurveTo(-pw * 0.9, 28, -pw, 0);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = panSkin.rim;
    ctx.beginPath(); ctx.ellipse(0, 0, pw + 3, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = panSkin.body;
    ctx.beginPath(); ctx.ellipse(0, 1, pw * 0.84, 8, 0, 0, Math.PI * 2); ctx.fill();

    // Bear paws gripping sides of plate!
    ctx.fillStyle = '#a86333';
    ctx.beginPath(); ctx.ellipse(-pw + 6, 8, 17, 12, -0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(pw - 6, 8, 17, 12, 0.2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Towering Fluffy Pancake Stack with cheerful spring sway!
    var maxVis = Math.min(w.stack.length, 14);
    var startIdx = Math.max(0, w.stack.length - maxVis);
    for (var s = 0; s < maxVis; s++) {
      var layer = w.stack[startIdx + s];
      var frac = (s + 1) / Math.max(1, maxVis);
      var swayX = layer.offsetX + w.bear.sway * frac * frac * 1.4;
      var ly = -12 - s * PF.STACK_STEP;
      var isTop = (s === maxVis - 1);
      drawPancakeBody(ctx, swayX, ly, 46, layer.kind, layer.golden, 0, layer.squashX, layer.squashY, isTop ? 'happy' : null, w.feverT > 0);
    }

    // Golden Crown atop completed 10-pancake tower!
    if (w.phase === 'celebrate' && maxVis > 0) {
      var crownY = -36 - maxVis * PF.STACK_STEP;
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-26, crownY + 12); ctx.lineTo(-30, crownY - 16); ctx.lineTo(-10, crownY - 2);
      ctx.lineTo(0, crownY - 22); ctx.lineTo(10, crownY - 2); ctx.lineTo(30, crownY - 16); ctx.lineTo(26, crownY + 12);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // Stack height indicator badge right beside plate
    if (w.stacked > 0) {
      ctx.save();
      ctx.translate(-pw - 42, -14);
      ctx.fillStyle = w.syrupMult >= 3 ? '#ff8a24' : INK;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 3;
      roundRect(ctx, -34, -18, 68, 36, 18); ctx.fill(); ctx.stroke();
      ctx.direction = 'ltr';
      ctx.font = '700 18px Fredoka, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText(w.mode === 'order' ? (w.stacked + '/' + w.targetStack) : ('🥞' + w.stacked), 0, 1);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawFalling(ctx, w) {
    var topY = PF.stackTopY(w) + w.camY;
    for (var i = 0; i < w.falling.length; i++) {
      var p = w.falling[i];
      var py = p.y + w.camY;

      // Soft landing target beam & shadow so kids read landings effortlessly!
      if (p.vy >= 0 && py < topY) {
        ctx.save();
        ctx.fillStyle = p.golden ? 'rgba(255, 210, 63, 0.22)' : 'rgba(255, 255, 255, 0.18)';
        ctx.fillRect(p.x - 16, Math.max(0, py), 32, Math.max(0, topY - py));
        ctx.fillStyle = p.golden ? 'rgba(255, 184, 28, 0.55)' : 'rgba(28, 34, 80, 0.22)';
        ctx.beginPath(); ctx.ellipse(p.x, topY + 6, 36, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // Golden trail when flipped/maple!
      if (p.trail.length > 1) {
        ctx.save();
        for (var ti = 0; ti < p.trail.length; ti++) {
          var pt = p.trail[ti];
          ctx.globalAlpha = ((ti + 1) / p.trail.length) * 0.36;
          ctx.fillStyle = '#ffe052';
          ctx.beginPath(); ctx.ellipse(pt.x, pt.y + w.camY, 34 * ((ti + 1) / p.trail.length), 11, 0, 0, Math.PI * 2); ctx.fill();
        }
        ctx.restore();
      }

      drawPancakeBody(ctx, p.x, py, p.r, p.kind, p.golden, p.rot, p.squashX, p.squashY, 'air', w.feverT > 0);
    }
  }

  function drawToaster(ctx, w) {
    if (w.toaster.popT <= 0) return;
    var popLift = Math.sin(Math.min(1, w.toaster.popT / 0.65) * Math.PI) * 24;
    ctx.save();
    ctx.translate(w.toaster.x, PF.COUNTER_Y - 12 - popLift);
    ctx.strokeStyle = INK; ctx.lineWidth = 4; ctx.lineJoin = 'round';
    ctx.fillStyle = '#f2b154';
    roundRect(ctx, -30, -38, 60, 32, 10); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dde7f5';
    roundRect(ctx, -44, -18, 88, 48, 14); ctx.fill(); ctx.stroke();
    ctx.fillStyle = INK;
    ctx.beginPath(); ctx.arc(-10, 4, 3.8, 0, Math.PI * 2); ctx.arc(12, 4, 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(1, 10, 6.5, 0.1, Math.PI - 0.1); ctx.stroke();
    ctx.restore();
  }

  function drawPopups(ctx, popups) {
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      var a = Math.max(0, p.life / p.max);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.direction = /[\u0600-\u06FF]/.test(p.text) ? 'rtl' : 'ltr';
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

  function drawReadyPrompt(ctx, w, screen) {
    if (screen !== 'play' || !w.waiting) return;
    ctx.save();
    var pulse = 1 + Math.sin(w.animTime * 5.5) * 0.04;
    ctx.translate(PF.W * 0.5, 345);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.92)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    roundRect(ctx, -264, -29, 528, 58, 29); ctx.fill(); ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = '700 22px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('حرّك الدب بالفأرة أو الأسهم · انقر أو مسافة للقلب! 🥞', 0, 1);
    ctx.restore();
  }

  function draw(ctx, w, fx, screen) {
    if (!bgCache) bgCache = buildBackdrop();
    ctx.save();
    if (fx && fx.shake) ctx.translate(fx.shake.x, fx.shake.y);

    ctx.drawImage(bgCache, 0, 0);

    if (w.feverT > 0) {
      ctx.fillStyle = 'rgba(255, 210, 63, 0.14)';
      ctx.fillRect(0, 0, PF.W, PF.H);
    }

    drawSkyRings(ctx, w);
    drawToaster(ctx, w);
    drawBearAndStack(ctx, w);
    drawFalling(ctx, w);

    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);
    drawReadyPrompt(ctx, w, screen);

    ctx.restore();
  }

  PF.art = { draw: draw, clearCache: function () { bgCache = null; } };
})();

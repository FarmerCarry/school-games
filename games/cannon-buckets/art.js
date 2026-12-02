/* Cannon Buckets (مدفع الكرات) — 60fps Canvas 2D renderer.
 * Thick #1c2250 cartoon outlines, cached offscreen backdrop ({ alpha: false }),
 * zero per-frame gradients or allocations. */
(function () {
  'use strict';
  var CB = window.CB;
  var INK = '#1c2250';
  var bgCanvas = null;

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

  function starPath(ctx, cx, cy, outerR, innerR, pts) {
    ctx.beginPath();
    for (var i = 0; i < pts * 2; i++) {
      var a = (i * Math.PI) / pts - Math.PI * 0.5;
      var rad = i % 2 === 0 ? outerR : innerR;
      var px = cx + Math.cos(a) * rad;
      var py = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  // Built ONCE and reused forever across all stages and restarts!
  function getBackdrop() {
    if (bgCanvas) return bgCanvas;
    var c = document.createElement('canvas');
    c.width = CB.W;
    c.height = CB.H;
    var g = c.getContext('2d', { alpha: false });

    // Joyful sunlit carnival sky gradient (computed once!)
    var sky = g.createLinearGradient(0, 0, 0, CB.H);
    sky.addColorStop(0, '#5dc8ff');
    sky.addColorStop(0.45, '#a8e4ff');
    sky.addColorStop(0.82, '#fff1cc');
    sky.addColorStop(1, '#ffd99c');
    g.fillStyle = sky;
    g.fillRect(0, 0, CB.W, CB.H);

    // Subtle carnival sunburst rays from cannon center
    g.save();
    g.translate(CB.CANNON_X, CB.CANNON_Y);
    g.fillStyle = 'rgba(255, 255, 255, 0.14)';
    for (var r = 0; r < 14; r++) {
      var a0 = (r / 14) * Math.PI * 2;
      g.beginPath();
      g.moveTo(0, 0);
      g.arc(0, 0, 1400, a0, a0 + 0.14);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Soft pastel clouds in upper sky
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    var clouds = [[190, 150, 44], [240, 144, 52], [295, 154, 40], [980, 148, 42], [1035, 138, 54], [1092, 152, 42]];
    for (var ci = 0; ci < clouds.length; ci++) {
      g.beginPath();
      g.arc(clouds[ci][0], clouds[ci][1], clouds[ci][2], 0, Math.PI * 2);
      g.fill();
    }

    // Playful soft polka-dot board pattern inside playfield
    g.fillStyle = 'rgba(255, 255, 255, 0.20)';
    for (var py = 120; py < 660; py += 58) {
      var off = ((py / 58) | 0) % 2 === 0 ? 0 : 29;
      for (var px = 86 + off; px < CB.W - 80; px += 58) {
        g.beginPath();
        g.arc(px, py, 5.5, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Festive carnival pennant bunting on left & right top corners
    var penColors = ['#ff5c7a', '#ffd23f', '#3ddc84', '#33b5ff', '#b388ff'];
    function drawBunting(x0, y0, x1, y1) {
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) * 0.5, Math.max(y0, y1) + 26, x1, y1);
      g.stroke();
      for (var k = 0; k < 5; k++) {
        var t = (k + 0.5) / 5;
        var bx = x0 + (x1 - x0) * t;
        var by = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 14;
        g.fillStyle = penColors[k % penColors.length];
        g.beginPath();
        g.moveTo(bx - 16, by - 2);
        g.lineTo(bx + 16, by + 2);
        g.lineTo(bx, by + 30);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    drawBunting(CB.WALL_L, 52, 415, 44);
    drawBunting(CB.W - 415, 44, CB.WALL_R, 52);

    // Warm carnival toy stage floor strip behind buckets
    var floorGrad = g.createLinearGradient(0, 668, 0, CB.H);
    floorGrad.addColorStop(0, '#ffae42');
    floorGrad.addColorStop(1, '#d96b27');
    g.fillStyle = floorGrad;
    g.fillRect(CB.WALL_L, 672, CB.WALL_R - CB.WALL_L, CB.H - 672);
    g.fillStyle = '#ffe082';
    g.fillRect(CB.WALL_L, 672, CB.WALL_R - CB.WALL_L, 8);
    g.strokeStyle = INK;
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(CB.WALL_L, 672); g.lineTo(CB.WALL_R, 672); g.stroke();

    // Chunky toy-cabinet frame walls (left, right, top) with candy stripes & brass rivets
    g.fillStyle = '#4056a1';
    g.fillRect(0, 0, CB.WALL_L, CB.H);
    g.fillRect(CB.WALL_R, 0, CB.W - CB.WALL_R, CB.H);
    g.fillRect(0, 0, CB.W, CB.CEIL_Y);

    // Inner bevel trim on walls
    g.fillStyle = '#6c85d6';
    g.fillRect(CB.WALL_L - 10, CB.CEIL_Y - 10, 10, CB.H - CB.CEIL_Y + 10);
    g.fillRect(CB.WALL_R, CB.CEIL_Y - 10, 10, CB.H - CB.CEIL_Y + 10);
    g.fillRect(CB.WALL_L - 10, CB.CEIL_Y - 10, CB.WALL_R - CB.WALL_L + 20, 10);

    // Brass rivets down both side columns
    g.strokeStyle = INK;
    g.lineWidth = 3;
    for (var ry = 88; ry < CB.H - 30; ry += 86) {
      g.fillStyle = '#ffd23f';
      g.beginPath(); g.arc(21, ry, 7, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(CB.W - 21, ry, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    }

    // Thick dark-ink inner arena border
    g.strokeStyle = INK;
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(CB.WALL_L, CB.H);
    g.lineTo(CB.WALL_L, CB.CEIL_Y);
    g.lineTo(CB.WALL_R, CB.CEIL_Y);
    g.lineTo(CB.WALL_R, CB.H);
    g.stroke();

    bgCanvas = c;
    return c;
  }

  function drawPreviewArc(ctx, w) {
    if (w.phase !== 'play' || w.shotsLeft <= 0) return;
    var dots = CB.previewArc(w);
    if (!dots.length) return;
    ctx.save();
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      var frac = 1 - i / dots.length;
      var rad = 3.5 + frac * 4.5;
      var pulse = 0.72 + Math.sin(w.animTime * 9 - i * 0.55) * 0.25;
      ctx.globalAlpha = Math.max(0.18, frac * pulse);
      ctx.fillStyle = d.bounced ? '#4cf0ff' : '#fff8d6';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(d.x, d.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawCannon(ctx, w) {
    var recoilOff = w.recoil * 14;
    var sqX = 1 + w.recoil * 0.22;
    var sqY = 1 - w.recoil * 0.16;

    ctx.save();
    ctx.translate(CB.CANNON_X, CB.CANNON_Y);

    // Top dome mount housing attached to ceiling
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, -48, 58, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rotating chunky confetti barrel!
    ctx.save();
    ctx.rotate(-w.angle);
    ctx.translate(0, -recoilOff);
    ctx.scale(sqX, sqY);

    // Main barrel body (vibrant coral-orange with candy stripe)
    ctx.fillStyle = '#ff5c7a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    roundRect(ctx, -26, -12, 52, 66, 16);
    ctx.fill();
    ctx.stroke();

    // Sunny yellow band around barrel
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(-25, 14, 50, 16);
    ctx.strokeRect(-25, 14, 50, 16);

    // Gloss highlight along barrel side
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    roundRect(ctx, -17, -4, 9, 44, 4);
    ctx.fill();

    // Flared brass muzzle lip
    ctx.fillStyle = '#ffb81c';
    roundRect(ctx, -31, 46, 62, 16, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c2250';
    ctx.fillRect(-20, 56, 40, 5);
    ctx.restore();

    // Center pivot hub cap with star emblem (matches selected ball style color!)
    var st = CB.BALL_STYLES[w.style] || CB.BALL_STYLES[0];
    ctx.fillStyle = st.fill;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, -2, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fff9d6';
    starPath(ctx, 0, -2, 13, 6, 5);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawPeg(ctx, peg) {
    var scale = 1 + peg.hitAnim * 0.28;
    ctx.save();
    ctx.translate(peg.x, peg.y);

    // Musical shockwave ring on hit!
    if (peg.hitAnim > 0.02) {
      ctx.globalAlpha = peg.hitAnim * 0.7;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 5 * peg.hitAnim;
      ctx.beginPath();
      ctx.arc(0, 0, peg.r + (1 - peg.hitAnim) * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.scale(scale, scale);

    // Drop shadow
    ctx.fillStyle = 'rgba(28, 34, 80, 0.20)';
    ctx.beginPath();
    ctx.arc(0, 5, peg.r, 0, Math.PI * 2);
    ctx.fill();

    // Drum peg rim
    ctx.fillStyle = peg.hitAnim > 0.25 ? '#fff7b2' : peg.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, peg.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner bouncy drumhead
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(0, 0, peg.r * 0.62, 0, Math.PI * 2);
    ctx.fill();

    // Gloss dot
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-peg.r * 0.3, -peg.r * 0.3, peg.r * 0.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawMill(ctx, mill) {
    ctx.save();
    ctx.translate(mill.x, mill.y);
    ctx.rotate(mill.angle);
    var stepA = (Math.PI * 2) / mill.blades;

    for (var i = 0; i < mill.blades; i++) {
      ctx.save();
      ctx.rotate(i * stepA);
      // Peppermint candy paddle blade
      ctx.fillStyle = i % 2 === 0 ? '#ff5c7a' : '#33b5ff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      roundRect(ctx, 4, -mill.thick, mill.len - 2, mill.thick * 2, mill.thick);
      ctx.fill();
      ctx.stroke();
      // White candy stripes
      ctx.fillStyle = '#fff8ee';
      ctx.fillRect(mill.len * 0.28, -mill.thick + 2, 13, mill.thick * 2 - 4);
      ctx.fillRect(mill.len * 0.62, -mill.thick + 2, 13, mill.thick * 2 - 4);
      ctx.restore();
    }

    // Golden center hub
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(-5, -5, 5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawGate(ctx, gate, animTime) {
    var hw = gate.w * 0.5;
    var pulse = 0.8 + Math.sin(animTime * 7 + gate.id) * 0.2;
    ctx.save();
    ctx.translate(gate.x, gate.y);

    // Sparkling energy field bar
    ctx.fillStyle = gate.flash > 0.1 ? 'rgba(255, 250, 160, 0.85)' : 'rgba(66, 232, 255, 0.42)';
    roundRect(ctx, -hw, -10, gate.w, 20, 10);
    ctx.fill();
    ctx.strokeStyle = gate.flash > 0.1 ? '#fff' : '#00e5ff';
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // End emitter caps
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(-hw, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(hw, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Crisp ×2 badge in center
    var sc = (1 + gate.flash * 0.35) * (0.96 + pulse * 0.05);
    ctx.scale(sc, sc);
    ctx.fillStyle = '#1c2250';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3;
    roundRect(ctx, -26, -15, 52, 30, 15);
    ctx.fill();
    ctx.stroke();

    ctx.direction = 'ltr';
    ctx.font = '700 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('×2', 0, 1);
    ctx.restore();
  }

  function drawPortalHoop(ctx, x, y, r, color, flash, animTime, label) {
    ctx.save();
    ctx.translate(x, y);
    var sc = 1 + flash * 0.28;
    ctx.scale(sc, sc);

    // Outer magic glow ring
    ctx.fillStyle = flash > 0.1 ? 'rgba(255,255,255,0.55)' : 'rgba(28, 34, 80, 0.26)';
    ctx.beginPath();
    ctx.arc(0, 0, r + 6, 0, Math.PI * 2);
    ctx.fill();

    // Inner dark portal void
    ctx.fillStyle = '#23164d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Colored neon ring
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
    ctx.stroke();

    // Spinning vortex dashes
    ctx.save();
    ctx.rotate(animTime * 3.8);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 3.5;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Center diamond icon
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawPortal(ctx, pr, animTime) {
    // Subtle dotted link curve so children instantly understand A <-> B!
    ctx.save();
    ctx.strokeStyle = pr.color;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 3.5;
    ctx.setLineDash([8, 10]);
    ctx.beginPath();
    ctx.moveTo(pr.ax, pr.ay);
    ctx.quadraticCurveTo((pr.ax + pr.bx) * 0.5, Math.min(pr.ay, pr.by) - 48, pr.bx, pr.by);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    drawPortalHoop(ctx, pr.ax, pr.ay, pr.r, pr.color, pr.flashA, animTime, 'A');
    drawPortalHoop(ctx, pr.bx, pr.by, pr.r, pr.color, pr.flashB, animTime, 'B');
  }

  function drawSpring(ctx, sp) {
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.angle);
    var hw = sp.w * 0.5;
    var push = sp.recoil * 10;

    // Zigzag spring coils underneath
    ctx.strokeStyle = '#6c7a9c';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.55, 8);
    ctx.lineTo(-hw * 0.55, 22 - push * 0.5);
    ctx.moveTo(hw * 0.55, 8);
    ctx.lineTo(hw * 0.55, 22 - push * 0.5);
    ctx.stroke();

    // Base anchor plate
    ctx.fillStyle = '#4056a1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    roundRect(ctx, -hw * 0.78, 18 - push * 0.3, hw * 1.56, 10, 5);
    ctx.fill();
    ctx.stroke();

    // Bouncy spring pad top
    ctx.translate(0, -push);
    ctx.fillStyle = '#ff6b35';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    roundRect(ctx, -hw, -11, sp.w, 22, 11);
    ctx.fill();
    ctx.stroke();

    // Yellow chevron stripes on pad
    ctx.fillStyle = '#ffd23f';
    roundRect(ctx, -hw + 12, -5, sp.w - 24, 9, 4);
    ctx.fill();
    ctx.restore();
  }

  function drawStar(ctx, st, animTime) {
    if (st.got && st.popAnim <= 0) return;
    ctx.save();
    var bob = Math.sin(animTime * 4 + st.phase) * 4;
    ctx.translate(st.x, st.y + bob);
    if (st.got) {
      ctx.globalAlpha = st.popAnim;
      var sc = 1 + (1 - st.popAnim) * 0.9;
      ctx.scale(sc, sc);
    } else {
      ctx.rotate(Math.sin(animTime * 2.5 + st.phase) * 0.14);
      // Warm glow halo
      ctx.fillStyle = 'rgba(255, 224, 80, 0.30)';
      ctx.beginPath();
      ctx.arc(0, 0, st.r * 1.38, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    starPath(ctx, 0, 0, st.r, st.r * 0.48, 5);
    ctx.fill();
    ctx.stroke();

    // Crisp inner shine
    ctx.fillStyle = '#fff9cc';
    starPath(ctx, -2, -2, st.r * 0.48, st.r * 0.22, 5);
    ctx.fill();
    ctx.restore();
  }

  function drawBucket(ctx, b, w) {
    var hw = b.w * 0.5;
    var hh = b.h * 0.5;
    var sqX = 1 + b.chomp * 0.16;
    var sqY = 1 - b.chomp * 0.13 + (b.full ? Math.abs(Math.sin(w.animTime * 6 + b.id)) * 0.06 : 0);

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(sqX, sqY);

    // Contact shadow on stage floor
    ctx.fillStyle = 'rgba(28, 34, 80, 0.25)';
    ctx.beginPath();
    ctx.ellipse(0, hh + 2, hw * 0.95, 11, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute little monster ears/horns on sides!
    ctx.fillStyle = b.dark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-hw + 4, -hh + 14);
    ctx.lineTo(-hw - 12, -hh - 6);
    ctx.lineTo(-hw + 18, -hh + 2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(hw - 4, -hh + 14);
    ctx.lineTo(hw + 12, -hh - 6);
    ctx.lineTo(hw - 18, -hh + 2);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Back dark hungry mouth opening!
    ctx.fillStyle = '#2d1033';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.ellipse(0, -hh + 6, hw, 15, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Playful pink tongue inside mouth
    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath();
    ctx.ellipse(0, -hh + 10, hw * 0.52, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Monster bucket front body (trapezoid with rounded bottom!)
    ctx.fillStyle = b.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-hw, -hh + 6);
    ctx.lineTo(-hw * 0.84, hh - 6);
    ctx.quadraticCurveTo(-hw * 0.82, hh + 4, -hw * 0.68, hh + 4);
    ctx.lineTo(hw * 0.68, hh + 4);
    ctx.quadraticCurveTo(hw * 0.82, hh + 4, hw * 0.84, hh - 6);
    ctx.lineTo(hw, -hh + 6);
    ctx.quadraticCurveTo(0, -hh + 22, -hw, -hh + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cute white monster teeth along front lip
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    var teeth = [-hw * 0.52, 0, hw * 0.52];
    for (var ti = 0; ti < teeth.length; ti++) {
      ctx.beginPath();
      ctx.moveTo(teeth[ti] - 8, -hh + 12);
      ctx.lineTo(teeth[ti], -hh + 24);
      ctx.lineTo(teeth[ti] + 8, -hh + 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Rosy cheeks
    ctx.fillStyle = 'rgba(255, 255, 255, 0.30)';
    ctx.beginPath();
    ctx.ellipse(-hw * 0.52, 4, 11, 7, 0, 0, Math.PI * 2);
    ctx.ellipse(hw * 0.52, 4, 11, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    // Googly eyes tracking nearest flying ball (or happy ^ ^ when full!)
    var trackX = CB.CANNON_X, trackY = CB.CANNON_Y;
    var bestD = 1e9;
    for (var bi = 0; bi < w.balls.length; bi++) {
      var bl = w.balls[bi];
      var d2 = (bl.x - b.x) * (bl.x - b.x) + (bl.y - b.y) * (bl.y - b.y);
      if (d2 < bestD) { bestD = d2; trackX = bl.x; trackY = bl.y; }
    }
    var lookA = Math.atan2(trackY - (b.y - 8), trackX - b.x);

    for (var ei = -1; ei <= 1; ei += 2) {
      var ex = ei * 22;
      var ey = -8;
      if (b.full) {
        // Happy cheering arc eyes!
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(ex, ey + 3, 10, Math.PI * 1.12, Math.PI * 1.88);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(ex, ey, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(ex + Math.cos(lookA) * 4, ey + Math.sin(lookA) * 4, 5.2, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex + Math.cos(lookA) * 4 - 2, ey + Math.sin(lookA) * 4 - 2, 2, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Golden Crown above bucket when FULL!
    if (b.full) {
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-20, -hh - 8);
      ctx.lineTo(-24, -hh - 28);
      ctx.lineTo(-9, -hh - 17);
      ctx.lineTo(0, -hh - 33);
      ctx.lineTo(9, -hh - 17);
      ctx.lineTo(24, -hh - 28);
      ctx.lineTo(20, -hh - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // High-contrast Counter Pill on monster belly (0/5 -> 5/5)
    ctx.fillStyle = b.full ? '#1c8c4c' : '#1c2250';
    ctx.strokeStyle = b.full ? '#a6ffcb' : '#fff';
    ctx.lineWidth = 3;
    roundRect(ctx, -36, 12, 72, 28, 14);
    ctx.fill();
    ctx.stroke();

    ctx.direction = 'ltr';
    ctx.font = '700 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = b.full ? '#fff9b0' : '#fff';
    ctx.fillText(b.full ? ('✓ ' + b.need) : (b.count + '/' + b.need), 0, 27);

    ctx.restore();
  }

  function drawBall(ctx, b, styleIdx) {
    var st = CB.BALL_STYLES[styleIdx] || CB.BALL_STYLES[0];

    // Soft gummy motion trail
    if (b.trail.length > 1) {
      ctx.save();
      for (var ti = 0; ti < b.trail.length; ti++) {
        var pt = b.trail[ti];
        ctx.globalAlpha = ((ti + 1) / b.trail.length) * 0.34;
        ctx.fillStyle = st.trail;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, b.r * (0.38 + 0.52 * (ti / b.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.scale(b.squashX, b.squashY);

    // Golden halo for Golden Ball (idx 5)
    if (styleIdx === 5) {
      ctx.fillStyle = 'rgba(255, 224, 90, 0.38)';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 1.42, 0, Math.PI * 2); ctx.fill();
    }

    // Core gummy ball body
    ctx.fillStyle = st.fill;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.6;
    ctx.beginPath();
    ctx.arc(0, 0, b.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Style-specific details!
    if (styleIdx === 1) {
      // Strawberry seeds & little green leaf
      ctx.fillStyle = '#ffe58f';
      ctx.beginPath();
      ctx.arc(-5, -2, 1.8, 0, Math.PI * 2);
      ctx.arc(5, -1, 1.8, 0, Math.PI * 2);
      ctx.arc(0, 5, 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3ddc84';
      ctx.beginPath(); ctx.ellipse(0, -b.r + 2, 6, 3.2, 0, 0, Math.PI * 2); ctx.fill();
    } else if (styleIdx === 2) {
      // Star emblem
      ctx.fillStyle = '#fff9cc';
      starPath(ctx, 0, 0, b.r * 0.65, b.r * 0.3, 5);
      ctx.fill();
    } else if (styleIdx === 3) {
      // Cute Frog face
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-4.5, -3, 3.8, 0, Math.PI * 2); ctx.arc(4.5, -3, 3.8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-4.5, -3, 1.8, 0, Math.PI * 2); ctx.arc(4.5, -3, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 2, 4.5, 0.15, Math.PI - 0.15); ctx.stroke();
    } else if (styleIdx === 4) {
      // Galaxy ring & sparkles
      ctx.strokeStyle = '#66f0ff';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.15, b.r * 0.4, -0.45, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-4, -4, 2, 0, Math.PI * 2); ctx.arc(5, 3, 1.6, 0, Math.PI * 2); ctx.fill();
    } else {
      // Berry & Gold glossy bubble shine
      ctx.fillStyle = st.light;
      ctx.beginPath();
      ctx.ellipse(-b.r * 0.32, -b.r * 0.32, b.r * 0.32, b.r * 0.2, -0.5, 0, Math.PI * 2);
      ctx.fill();
    }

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

  function drawCoach(ctx, w, idleSec, screen) {
    if (screen !== 'play' || w.phase !== 'play' || w.actions > 0 || idleSec < 1.6) return;
    ctx.save();
    var pulse = 1 + Math.sin(w.animTime * 6) * 0.05;
    ctx.translate(CB.CANNON_X, 206);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.90)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3.5;
    roundRect(ctx, -184, -26, 368, 52, 26);
    ctx.fill();
    ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = '700 21px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('صوّب بالأسهم أو الفأرة واضغط مسافة!', 0, 1);
    ctx.restore();
  }

  function drawStageClearBanner(ctx, w) {
    if (w.phase !== 'celebrate') return;
    ctx.save();
    ctx.translate(CB.W * 0.5, 290);
    var sc = 1 + Math.sin(w.animTime * 12) * 0.05;
    ctx.scale(sc, sc);
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5;
    roundRect(ctx, -205, -38, 410, 76, 38);
    ctx.fill();
    ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = '700 34px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = INK;
    ctx.fillText(w.mode === 'endless' ? ('موجة رائعة! 🎉') : ('أحسنت! امتلأت الدلاء! 🎉'), 0, 2);
    ctx.restore();
  }

  function draw(ctx, w, fx, screen) {
    var bg = getBackdrop();
    ctx.save();
    if (fx && fx.shake) {
      ctx.translate(fx.shake.x, fx.shake.y);
    }

    ctx.drawImage(bg, 0, 0);

    // Trajectory preview arc
    if (screen === 'play') {
      drawPreviewArc(ctx, w);
    }

    // Portals (behind pegs/balls)
    for (var ti = 0; ti < w.portals.length; ti++) drawPortal(ctx, w.portals[ti], w.animTime);

    // Clone gates
    for (var gi = 0; gi < w.gates.length; gi++) drawGate(ctx, w.gates[gi], w.animTime);

    // Spring paddles
    for (var si = 0; si < w.springs.length; si++) drawSpring(ctx, w.springs[si]);

    // Spinning candy windmills
    for (var mi = 0; mi < w.mills.length; mi++) drawMill(ctx, w.mills[mi]);

    // Musical drum pegs
    for (var pi = 0; pi < w.pegs.length; pi++) drawPeg(ctx, w.pegs[pi]);

    // Golden bonus stars
    for (var sti = 0; sti < w.stars.length; sti++) drawStar(ctx, w.stars[sti], w.animTime);

    // Hungry Monster Buckets
    for (var bi = 0; bi < w.buckets.length; bi++) drawBucket(ctx, w.buckets[bi], w);

    // Bouncy gummy balls
    for (var k = 0; k < w.balls.length; k++) drawBall(ctx, w.balls[k], w.style);

    // Confetti-gummy cannon on top!
    drawCannon(ctx, w);

    // Particles & floating popups
    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);

    if (screen === 'play') {
      drawStageClearBanner(ctx, w);
      drawCoach(ctx, w, fx ? fx.idleSec : 0, screen);
    }

    ctx.restore();
  }

  CB.art = { draw: draw };
})();

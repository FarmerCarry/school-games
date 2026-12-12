/* Cannon Buckets (مدفع الكرات) — 60fps Canvas 2D Cartoon Renderer.
 * Thick #1c2250 cartoon outlines, cached offscreen backdrop ({ alpha: false }),
 * zero per-frame gradients or allocations, SwiftShader-friendly (no per-frame setLineDash). */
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

  function getBackdrop() {
    if (bgCanvas) return bgCanvas;
    var c = document.createElement('canvas');
    c.width = CB.W;
    c.height = CB.H;
    var g = c.getContext('2d', { alpha: false });

    var sky = g.createLinearGradient(0, 0, 0, CB.H);
    sky.addColorStop(0, '#5dc8ff');
    sky.addColorStop(0.45, '#a8e4ff');
    sky.addColorStop(0.82, '#fff1cc');
    sky.addColorStop(1, '#ffd99c');
    g.fillStyle = sky;
    g.fillRect(0, 0, CB.W, CB.H);

    // Sunburst rays from cannon mount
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

    // Soft clouds
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    var clouds = [[190, 148, 42], [240, 142, 50], [295, 152, 38], [980, 146, 40], [1035, 136, 52], [1092, 150, 40]];
    for (var ci = 0; ci < clouds.length; ci++) {
      g.beginPath();
      g.arc(clouds[ci][0], clouds[ci][1], clouds[ci][2], 0, Math.PI * 2);
      g.fill();
    }

    // Playful polka dots
    g.fillStyle = 'rgba(255, 255, 255, 0.18)';
    for (var py = 124; py < 660; py += 60) {
      var off = ((py / 60) | 0) % 2 === 0 ? 0 : 30;
      for (var px = 86 + off; px < CB.W - 80; px += 60) {
        g.beginPath();
        g.arc(px, py, 5, 0, Math.PI * 2);
        g.fill();
      }
    }

    // Festive pennant bunting
    var penColors = ['#ff5c7a', '#ffd23f', '#3ddc84', '#33b5ff', '#b388ff'];
    function drawBunting(x0, y0, x1, y1) {
      g.strokeStyle = INK;
      g.lineWidth = 3.5;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) * 0.5, Math.max(y0, y1) + 24, x1, y1);
      g.stroke();
      for (var k = 0; k < 5; k++) {
        var t = (k + 0.5) / 5;
        var bx = x0 + (x1 - x0) * t;
        var by = y0 + (y1 - y0) * t + Math.sin(t * Math.PI) * 12;
        g.fillStyle = penColors[k % penColors.length];
        g.beginPath();
        g.moveTo(bx - 15, by - 2);
        g.lineTo(bx + 15, by + 2);
        g.lineTo(bx, by + 28);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    drawBunting(CB.WALL_L, 52, 415, 44);
    drawBunting(CB.W - 415, 44, CB.WALL_R, 52);

    // Stage floor behind buckets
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

    // Cabinet walls
    g.fillStyle = '#4056a1';
    g.fillRect(0, 0, CB.WALL_L, CB.H);
    g.fillRect(CB.WALL_R, 0, CB.W - CB.WALL_R, CB.H);
    g.fillRect(0, 0, CB.W, CB.CEIL_Y);

    g.fillStyle = '#6c85d6';
    g.fillRect(CB.WALL_L - 10, CB.CEIL_Y - 10, 10, CB.H - CB.CEIL_Y + 10);
    g.fillRect(CB.WALL_R, CB.CEIL_Y - 10, 10, CB.H - CB.CEIL_Y + 10);
    g.fillRect(CB.WALL_L - 10, CB.CEIL_Y - 10, CB.WALL_R - CB.WALL_L + 20, 10);

    g.strokeStyle = INK;
    g.lineWidth = 3;
    for (var ry = 88; ry < CB.H - 30; ry += 86) {
      g.fillStyle = '#ffd23f';
      g.beginPath(); g.arc(21, ry, 7, 0, Math.PI * 2); g.fill(); g.stroke();
      g.beginPath(); g.arc(CB.W - 21, ry, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    }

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
    if (w.over) return;
    var dots = CB.previewArc(w);
    if (!dots.length) return;
    ctx.save();
    for (var i = 0; i < dots.length; i++) {
      var d = dots[i];
      var frac = 1 - i / dots.length;
      var rad = 3.6 + frac * 4.4;
      var pulse = 0.72 + Math.sin(w.animTime * 9 - i * 0.55) * 0.24;
      ctx.globalAlpha = Math.max(0.2, frac * pulse);
      ctx.fillStyle = w.feverT > 0 ? CB.RAINBOW[i % CB.RAINBOW.length] : (d.bounced ? '#4cf0ff' : '#fff8d6');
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
    var recoilOff = w.recoil * 13;
    var sqX = 1 + w.recoil * 0.2;
    var sqY = 1 - w.recoil * 0.14;
    var fever = w.feverT > 0;

    ctx.save();
    ctx.translate(CB.CANNON_X, CB.CANNON_Y);

    // Fever rainbow halo behind cannon!
    if (fever) {
      var fp = 1 + Math.sin(w.animTime * 14) * 0.08;
      ctx.fillStyle = 'rgba(255, 210, 63, 0.34)';
      ctx.beginPath(); ctx.arc(0, 6, 74 * fp, 0, Math.PI * 2); ctx.fill();
    }

    // Top mount dome
    ctx.fillStyle = fever ? '#ff5c7a' : '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, -44, 58, 0, Math.PI);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Rotating rapid-fire barrel
    ctx.save();
    ctx.rotate(-w.angle);
    ctx.translate(0, -recoilOff);
    ctx.scale(sqX, sqY);

    ctx.fillStyle = fever ? '#ffb81c' : '#ff5c7a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    roundRect(ctx, -26, -12, 52, 66, 16);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = fever ? '#fff494' : '#ffd23f';
    ctx.fillRect(-25, 14, 50, 16);
    ctx.strokeRect(-25, 14, 50, 16);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    roundRect(ctx, -17, -4, 9, 44, 4);
    ctx.fill();

    ctx.fillStyle = '#ffb81c';
    roundRect(ctx, -31, 46, 62, 16, 7);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(-20, 56, 40, 5);
    ctx.restore();

    // Pivot hub cap with fever progress arc!
    var st = CB.BALL_STYLES[w.style] || CB.BALL_STYLES[0];
    ctx.fillStyle = st.fill;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.arc(0, -2, 27, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fever charge ring around hub
    var chargeFrac = fever ? (w.feverT / CB.FEVER_DURATION) : (w.feverCharge / CB.FEVER_HITS);
    if (chargeFrac > 0.01) {
      ctx.strokeStyle = fever ? '#ffef5c' : '#3ddc84';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, -2, 33, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * chargeFrac);
      ctx.stroke();
    }

    ctx.fillStyle = '#fff9d6';
    starPath(ctx, 0, -2, 13, 6, 5);
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.restore();
  }

  function drawPeg(ctx, peg, fever) {
    var scale = 1 + peg.hitAnim * 0.3;
    ctx.save();
    ctx.translate(peg.x, peg.y);

    if (peg.hitAnim > 0.02) {
      ctx.globalAlpha = peg.hitAnim * 0.72;
      ctx.strokeStyle = fever ? '#ffd23f' : '#fff';
      ctx.lineWidth = 5 * peg.hitAnim;
      ctx.beginPath();
      ctx.arc(0, 0, peg.r + (1 - peg.hitAnim) * 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    ctx.scale(scale, scale);

    ctx.fillStyle = 'rgba(28, 34, 80, 0.20)';
    ctx.beginPath(); ctx.arc(0, 5, peg.r, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = peg.hitAnim > 0.2 ? '#fff7b2' : peg.color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, peg.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath(); ctx.arc(0, 0, peg.r * 0.62, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-peg.r * 0.3, -peg.r * 0.3, peg.r * 0.2, 0, Math.PI * 2); ctx.fill();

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
      ctx.fillStyle = i % 2 === 0 ? '#ff5c7a' : '#33b5ff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      roundRect(ctx, 4, -mill.thick, mill.len - 2, mill.thick * 2, mill.thick);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8ee';
      ctx.fillRect(mill.len * 0.28, -mill.thick + 2, 13, mill.thick * 2 - 4);
      ctx.fillRect(mill.len * 0.62, -mill.thick + 2, 13, mill.thick * 2 - 4);
      ctx.restore();
    }
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 0, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(-5, -5, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawGate(ctx, gate, animTime) {
    var hw = gate.w * 0.5;
    var is3 = gate.mult >= 3;
    var pulse = 0.8 + Math.sin(animTime * 7 + gate.id) * 0.2;
    ctx.save();
    ctx.translate(gate.x, gate.y);

    // Subtle track bar when gate moves
    if (gate.moveAmp > 0) {
      ctx.fillStyle = 'rgba(28, 34, 80, 0.14)';
      roundRect(ctx, -hw - 12, -3, gate.w + 24, 6, 3);
      ctx.fill();
    }

    ctx.fillStyle = gate.flash > 0.1
      ? 'rgba(255, 250, 160, 0.90)'
      : (is3 ? 'rgba(255, 200, 50, 0.52)' : 'rgba(66, 232, 255, 0.45)');
    roundRect(ctx, -hw, -11, gate.w, 22, 11);
    ctx.fill();
    ctx.strokeStyle = gate.flash > 0.1 ? '#fff' : (is3 ? '#ffb81c' : '#00e5ff');
    ctx.lineWidth = 3.5;
    ctx.stroke();

    // End caps
    ctx.fillStyle = is3 ? '#ff5c7a' : '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(-hw, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(hw, 0, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // Badge (×2 or ×3)
    var sc = (1 + gate.flash * 0.35) * (0.96 + pulse * 0.05);
    ctx.scale(sc, sc);
    ctx.fillStyle = is3 ? '#c9305c' : INK;
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3.2;
    roundRect(ctx, -28, -16, 56, 32, 16);
    ctx.fill(); ctx.stroke();

    ctx.direction = 'ltr';
    ctx.font = '700 21px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('×' + gate.mult, 0, 1);
    ctx.restore();
  }

  function drawPortalHoop(ctx, x, y, r, color, flash, animTime) {
    ctx.save();
    ctx.translate(x, y);
    var sc = 1 + flash * 0.28;
    ctx.scale(sc, sc);

    ctx.fillStyle = flash > 0.1 ? 'rgba(255,255,255,0.55)' : 'rgba(28, 34, 80, 0.26)';
    ctx.beginPath(); ctx.arc(0, 0, r + 6, 0, Math.PI * 2); ctx.fill();

    ctx.fillStyle = '#23164d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, r - 4, 0, Math.PI * 2); ctx.stroke();

    // 4 spinning sparkle dots instead of per-frame setLineDash
    ctx.fillStyle = '#fff';
    for (var i = 0; i < 4; i++) {
      var a = animTime * 3.8 + i * Math.PI * 0.5;
      ctx.beginPath(); ctx.arc(Math.cos(a) * r * 0.54, Math.sin(a) * r * 0.54, 4, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawPortal(ctx, pr, animTime) {
    // 5 gentle link dots (zero setLineDash overhead!)
    ctx.save();
    ctx.fillStyle = pr.color;
    ctx.globalAlpha = 0.36;
    var mx = (pr.ax + pr.bx) * 0.5, my = Math.min(pr.ay, pr.by) - 44;
    for (var i = 1; i <= 5; i++) {
      var t = i / 6;
      var mt = 1 - t;
      var dx = mt * mt * pr.ax + 2 * mt * t * mx + t * t * pr.bx;
      var dy = mt * mt * pr.ay + 2 * mt * t * my + t * t * pr.by;
      ctx.beginPath(); ctx.arc(dx, dy, 4.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    drawPortalHoop(ctx, pr.ax, pr.ay, pr.r, pr.color, pr.flashA, animTime);
    drawPortalHoop(ctx, pr.bx, pr.by, pr.r, pr.color, pr.flashB, animTime);
  }

  function drawSpring(ctx, sp) {
    ctx.save();
    ctx.translate(sp.x, sp.y);
    ctx.rotate(sp.angle);
    var hw = sp.w * 0.5;
    var push = sp.recoil * 10;

    ctx.strokeStyle = '#6c7a9c';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.55, 8); ctx.lineTo(-hw * 0.55, 22 - push * 0.5);
    ctx.moveTo(hw * 0.55, 8); ctx.lineTo(hw * 0.55, 22 - push * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#4056a1';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    roundRect(ctx, -hw * 0.78, 18 - push * 0.3, hw * 1.56, 10, 5);
    ctx.fill(); ctx.stroke();

    ctx.translate(0, -push);
    ctx.fillStyle = '#ff6b35';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    roundRect(ctx, -hw, -11, sp.w, 22, 11);
    ctx.fill(); ctx.stroke();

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
      ctx.fillStyle = 'rgba(255, 224, 80, 0.30)';
      ctx.beginPath(); ctx.arc(0, 0, st.r * 1.38, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ffd23f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.lineJoin = 'round';
    starPath(ctx, 0, 0, st.r, st.r * 0.48, 5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff9cc';
    starPath(ctx, -2, -2, st.r * 0.48, st.r * 0.22, 5);
    ctx.fill();
    ctx.restore();
  }

  function drawBucket(ctx, b, w) {
    var hw = b.w * 0.5;
    var hh = b.h * 0.5;
    var sqX = 1 + b.chomp * 0.16;
    var sqY = 1 - b.chomp * 0.13;
    var isGold = b.mult >= 3;

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.scale(sqX, sqY);

    ctx.fillStyle = 'rgba(28, 34, 80, 0.25)';
    ctx.beginPath(); ctx.ellipse(0, hh + 2, hw * 0.95, 11, 0, 0, Math.PI * 2); ctx.fill();

    // Cute horns/ears
    ctx.fillStyle = b.dark;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-hw + 4, -hh + 14); ctx.lineTo(-hw - 12, -hh - 6); ctx.lineTo(-hw + 18, -hh + 2); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(hw - 4, -hh + 14); ctx.lineTo(hw + 12, -hh - 6); ctx.lineTo(hw - 18, -hh + 2); ctx.closePath(); ctx.fill(); ctx.stroke();

    // Mouth opening
    ctx.fillStyle = '#2d1033';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.5;
    ctx.beginPath(); ctx.ellipse(0, -hh + 6, hw, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    ctx.fillStyle = '#ff6b9d';
    ctx.beginPath(); ctx.ellipse(0, -hh + 10, hw * 0.52, 7, 0, 0, Math.PI * 2); ctx.fill();

    // Bucket front body
    ctx.fillStyle = b.flash > 0.35 ? '#fff3a0' : b.color;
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
    ctx.fill(); ctx.stroke();

    // Teeth
    ctx.fillStyle = '#fff';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3;
    var teeth = [-hw * 0.52, 0, hw * 0.52];
    for (var ti = 0; ti < teeth.length; ti++) {
      ctx.beginPath();
      ctx.moveTo(teeth[ti] - 8, -hh + 12);
      ctx.lineTo(teeth[ti], -hh + 23);
      ctx.lineTo(teeth[ti] + 8, -hh + 12);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Tracking eyes
    var trackX = CB.CANNON_X, trackY = CB.CANNON_Y, bestD = 1e9;
    for (var bi = 0; bi < w.balls.length; bi++) {
      var bl = w.balls[bi];
      var d2 = (bl.x - b.x) * (bl.x - b.x) + (bl.y - b.y) * (bl.y - b.y);
      if (d2 < bestD) { bestD = d2; trackX = bl.x; trackY = bl.y; }
    }
    var lookA = Math.atan2(trackY - (b.y - 8), trackX - b.x);
    for (var ei = -1; ei <= 1; ei += 2) {
      var ex = ei * 22, ey = -8;
      if (b.chomp > 0.35) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.arc(ex, ey + 3, 9, Math.PI * 1.12, Math.PI * 1.88); ctx.stroke();
      } else {
        ctx.fillStyle = '#fff';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(ex, ey, 11.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(ex + Math.cos(lookA) * 4, ey + Math.sin(lookA) * 4, 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex + Math.cos(lookA) * 4 - 2, ey + Math.sin(lookA) * 4 - 2, 2, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Golden Crown on ×3 Bonus Bucket!
    if (isGold) {
      ctx.fillStyle = '#ffd23f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(-20, -hh - 8); ctx.lineTo(-24, -hh - 26); ctx.lineTo(-9, -hh - 16);
      ctx.lineTo(0, -hh - 30); ctx.lineTo(9, -hh - 16); ctx.lineTo(24, -hh - 26); ctx.lineTo(20, -hh - 8);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Bonus multiplier badge on belly!
    ctx.fillStyle = isGold ? '#c9305c' : INK;
    ctx.strokeStyle = isGold ? '#fff494' : '#fff';
    ctx.lineWidth = 3;
    roundRect(ctx, -38, 12, 76, 28, 14);
    ctx.fill(); ctx.stroke();

    ctx.direction = 'ltr';
    ctx.font = '700 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = isGold ? '#fff494' : '#fff';
    ctx.fillText((isGold ? '⭐ ' : '') + '×' + b.mult, 0, 27);

    ctx.restore();
  }

  function drawBall(ctx, b, styleIdx) {
    var st = CB.BALL_STYLES[styleIdx] || CB.BALL_STYLES[0];
    var useRainbow = styleIdx === 0 || b.fever;
    var fill = useRainbow ? b.color : st.fill;

    if (b.trail.length > 1) {
      ctx.save();
      for (var ti = 0; ti < b.trail.length; ti++) {
        var pt = b.trail[ti];
        ctx.globalAlpha = ((ti + 1) / b.trail.length) * 0.34;
        ctx.fillStyle = useRainbow ? b.color : st.trail;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, b.r * (0.36 + 0.52 * (ti / b.trail.length)), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.rot);
    ctx.scale(b.squashX, b.squashY);

    if (styleIdx === 5 || b.fever) {
      ctx.fillStyle = 'rgba(255, 224, 90, 0.38)';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 1.4, 0, Math.PI * 2); ctx.fill();
    }

    ctx.fillStyle = fill;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    if (styleIdx === 1) {
      ctx.fillStyle = '#ffe58f';
      ctx.beginPath();
      ctx.arc(-4.5, -2, 1.7, 0, Math.PI * 2); ctx.arc(4.5, -1, 1.7, 0, Math.PI * 2); ctx.arc(0, 4.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3ddc84';
      ctx.beginPath(); ctx.ellipse(0, -b.r + 2, 5.5, 3, 0, 0, Math.PI * 2); ctx.fill();
    } else if (styleIdx === 2) {
      ctx.fillStyle = '#fff9cc';
      starPath(ctx, 0, 0, b.r * 0.65, b.r * 0.3, 5);
      ctx.fill();
    } else if (styleIdx === 3) {
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(-4.2, -3, 3.5, 0, Math.PI * 2); ctx.arc(4.2, -3, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = INK;
      ctx.beginPath(); ctx.arc(-4.2, -3, 1.7, 0, Math.PI * 2); ctx.arc(4.2, -3, 1.7, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(0, 2, 4.2, 0.15, Math.PI - 0.15); ctx.stroke();
    } else if (styleIdx === 4) {
      ctx.strokeStyle = '#66f0ff';
      ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.ellipse(0, 0, b.r * 1.12, b.r * 0.38, -0.45, 0, Math.PI * 2); ctx.stroke();
    } else {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
      ctx.beginPath(); ctx.ellipse(-b.r * 0.32, -b.r * 0.32, b.r * 0.32, b.r * 0.2, -0.5, 0, Math.PI * 2); ctx.fill();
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

  function drawReadyPrompt(ctx, w, screen) {
    if (screen !== 'play' || !w.waiting) return;
    ctx.save();
    var pulse = 1 + Math.sin(w.animTime * 5.5) * 0.04;
    ctx.translate(CB.CANNON_X, 186);
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(28, 34, 80, 0.92)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4;
    roundRect(ctx, -238, -28, 476, 56, 28);
    ctx.fill(); ctx.stroke();
    ctx.direction = 'rtl';
    ctx.font = '700 22px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText('اضغط باستمرار أو مسافة لإطلاق سيل الكرات! 🎯', 0, 1);
    ctx.restore();
  }

  function drawFeverBorder(ctx, w) {
    if (w.feverT <= 0) return;
    ctx.save();
    ctx.strokeStyle = CB.RAINBOW[Math.floor(w.animTime * 10) % CB.RAINBOW.length];
    ctx.lineWidth = 10;
    ctx.globalAlpha = 0.72;
    ctx.strokeRect(CB.WALL_L + 4, CB.CEIL_Y + 4, CB.WALL_R - CB.WALL_L - 8, CB.H - CB.CEIL_Y - 8);
    ctx.restore();
  }

  function draw(ctx, w, fx, screen) {
    var bg = getBackdrop();
    ctx.save();
    if (fx && fx.shake) ctx.translate(fx.shake.x, fx.shake.y);

    ctx.drawImage(bg, 0, 0);
    drawFeverBorder(ctx, w);

    if (screen === 'play' || screen === 'pause') drawPreviewArc(ctx, w);
    for (var ti = 0; ti < w.portals.length; ti++) drawPortal(ctx, w.portals[ti], w.animTime);
    for (var gi = 0; gi < w.gates.length; gi++) drawGate(ctx, w.gates[gi], w.animTime);
    for (var si = 0; si < w.springs.length; si++) drawSpring(ctx, w.springs[si]);
    for (var mi = 0; mi < w.mills.length; mi++) drawMill(ctx, w.mills[mi]);
    for (var pi = 0; pi < w.pegs.length; pi++) drawPeg(ctx, w.pegs[pi], w.feverT > 0);
    for (var sti = 0; sti < w.stars.length; sti++) drawStar(ctx, w.stars[sti], w.animTime);
    for (var bi = 0; bi < w.buckets.length; bi++) drawBucket(ctx, w.buckets[bi], w);
    for (var k = 0; k < w.balls.length; k++) drawBall(ctx, w.balls[k], w.style);
    drawCannon(ctx, w);

    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);
    drawReadyPrompt(ctx, w, screen);

    ctx.restore();
  }

  CB.art = { draw: draw, clearCache: function () { bgCanvas = null; } };
})();

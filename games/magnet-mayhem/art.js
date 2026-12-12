/* Magnet Mayhem (فوضى المغناطيس) — 60fps Canvas 2D Cartoon Magnetic Bumper Sumo Renderer.
 * Cached offscreen backdrop ({ alpha: false }), zero per-frame gradients or setLineDash,
 * thick #1c2250 dark-ink outlines, squash-and-stretch, and crisp RTL canvas text. */
(function () {
  'use strict';
  var MM = window.MM;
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
    c.width = MM.W;
    c.height = MM.H;
    var g = c.getContext('2d', { alpha: false });
    var A = MM.ARENA;

    // Bright cartoon invention-lab deck around the raised sumo ring
    var outer = g.createLinearGradient(0, 0, 0, MM.H);
    outer.addColorStop(0, '#2a4ca6');
    outer.addColorStop(0.5, '#1e357c');
    outer.addColorStop(1, '#162458');
    g.fillStyle = outer;
    g.fillRect(0, 0, MM.W, MM.H);

    // Subtle blueprint stripes on outer lab deck
    g.strokeStyle = 'rgba(120, 210, 255, 0.08)';
    g.lineWidth = 14;
    for (var sx = -MM.H; sx < MM.W + MM.H; sx += 58) {
      g.beginPath();
      g.moveTo(sx, 0);
      g.lineTo(sx + MM.H, MM.H);
      g.stroke();
    }

    // Side lab power cables & brass brackets
    g.strokeStyle = '#ff9f1c';
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(32, 180); g.lineTo(32, 540);
    g.moveTo(MM.W - 32, 180); g.lineTo(MM.W - 32, 540);
    g.stroke();
    g.strokeStyle = '#4be0ff';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(52, 215); g.lineTo(52, 505);
    g.moveTo(MM.W - 52, 215); g.lineTo(MM.W - 52, 505);
    g.stroke();

    // Raised sumo ring drop shadow
    g.fillStyle = 'rgba(10, 14, 42, 0.50)';
    roundRect(g, A.x - 18, A.y - 6, A.w + 36, A.h + 36, A.r + 16);
    g.fill();

    // Outer hazard bumper rim
    g.fillStyle = '#ffd23f';
    g.strokeStyle = INK;
    g.lineWidth = 6;
    roundRect(g, A.x - 18, A.y - 18, A.w + 36, A.h + 36, A.r + 14);
    g.fill();
    g.stroke();

    // Diagonal sumo ring stripes clipped to outer rim
    g.save();
    roundRect(g, A.x - 15, A.y - 15, A.w + 30, A.h + 30, A.r + 11);
    g.clip();
    g.fillStyle = '#252c60';
    for (var hx = A.x - 600; hx < A.x + A.w + 600; hx += 48) {
      g.beginPath();
      g.moveTo(hx, A.y - 24);
      g.lineTo(hx + 22, A.y - 24);
      g.lineTo(hx - 540, A.y + A.h + 24);
      g.lineTo(hx - 562, A.y + A.h + 24);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Inner bright metallic-mint sumo arena floor
    g.save();
    roundRect(g, A.x, A.y, A.w, A.h, A.r);
    g.clip();
    var floorGrad = g.createLinearGradient(A.x, A.y, A.x, A.y + A.h);
    floorGrad.addColorStop(0, '#f2fbff');
    floorGrad.addColorStop(0.5, '#daf3ff');
    floorGrad.addColorStop(1, '#c0e8fd');
    g.fillStyle = floorGrad;
    g.fillRect(A.x, A.y, A.w, A.h);

    // Subtle crisp laboratory tiles
    g.strokeStyle = 'rgba(42, 108, 178, 0.13)';
    g.lineWidth = 2;
    for (var gx = A.x + 64; gx < A.x + A.w; gx += 64) {
      g.beginPath(); g.moveTo(gx, A.y); g.lineTo(gx, A.y + A.h); g.stroke();
    }
    for (var gy = A.y + 64; gy < A.y + A.h; gy += 64) {
      g.beginPath(); g.moveTo(A.x, gy); g.lineTo(A.x + A.w, gy); g.stroke();
    }

    var cx = A.x + A.w * 0.5, cy = A.y + A.h * 0.5;
    // Soft blue / coral halves
    g.fillStyle = 'rgba(37, 157, 255, 0.06)';
    g.fillRect(A.x, A.y, A.w * 0.5, A.h);
    g.fillStyle = 'rgba(255, 82, 94, 0.05)';
    g.fillRect(cx, A.y, A.w * 0.5, A.h);

    // Center sumo circle markings
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    g.strokeStyle = 'rgba(35, 62, 130, 0.25)';
    g.lineWidth = 6;
    g.beginPath(); g.arc(cx, cy, 118, 0, Math.PI * 2); g.fill(); g.stroke();

    // N / S polarity arcs inside center sumo circle
    g.lineWidth = 11;
    g.strokeStyle = 'rgba(37, 157, 255, 0.34)';
    g.beginPath(); g.arc(cx, cy, 78, Math.PI * 0.56, Math.PI * 1.44); g.stroke();
    g.strokeStyle = 'rgba(255, 75, 92, 0.34)';
    g.beginPath(); g.arc(cx, cy, 78, -Math.PI * 0.44, Math.PI * 0.44); g.stroke();

    g.fillStyle = '#c5e4f8';
    g.strokeStyle = 'rgba(35, 62, 130, 0.28)';
    g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, 24, 0, Math.PI * 2); g.fill(); g.stroke();
    g.restore();

    // Crisp inner wall outline
    g.strokeStyle = INK;
    g.lineWidth = 6;
    roundRect(g, A.x, A.y, A.w, A.h, A.r);
    g.stroke();

    return c;
  }

  function drawPerimeterAndCorners(ctx, w) {
    var A = MM.ARENA;
    var t = w.animTime;

    // Glowing sumo perimeter rail: emerald-cyan safe bumper on Waves 1-2, fiery gold-cyan in Wave 3+/2P
    ctx.save();
    ctx.strokeStyle = w.safeBumpers ? '#2ee59d' : '#38d2ff';
    ctx.lineWidth = 8;
    roundRect(ctx, A.x - 4, A.y - 4, A.w + 8, A.h + 8, A.r + 4);
    ctx.stroke();

    // Wall impact flashes
    ctx.lineCap = 'round';
    ctx.lineWidth = 12;
    if (w.wallFlash[0] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[0] * 0.9) + ')';
      ctx.beginPath(); ctx.moveTo(A.x + 120, A.y); ctx.lineTo(A.x + A.w - 120, A.y); ctx.stroke();
    }
    if (w.wallFlash[2] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[2] * 0.9) + ')';
      ctx.beginPath(); ctx.moveTo(A.x + 120, A.y + A.h); ctx.lineTo(A.x + A.w - 120, A.y + A.h); ctx.stroke();
    }
    if (w.wallFlash[3] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[3] * 0.9) + ')';
      ctx.beginPath(); ctx.moveTo(A.x, A.y + 110); ctx.lineTo(A.x, A.y + A.h - 110); ctx.stroke();
    }
    if (w.wallFlash[1] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[1] * 0.9) + ')';
      ctx.beginPath(); ctx.moveTo(A.x + A.w, A.y + 110); ctx.lineTo(A.x + A.w, A.y + A.h - 110); ctx.stroke();
    }
    ctx.restore();

    // Corners: Safe bouncy shield pads on Waves 1-2; Open KO Vortex Gates on Wave 3+ & 2P!
    for (var i = 0; i < MM.PITS.length; i++) {
      var p = MM.PITS[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      if (w.pitsOpen) {
        ctx.fillStyle = '#ff5263';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

        ctx.fillStyle = '#141738';
        ctx.beginPath(); ctx.arc(0, 0, p.r * 0.78, 0, Math.PI * 2); ctx.fill();

        ctx.rotate(t * (i % 2 === 0 ? 2.0 : -2.0));
        ctx.strokeStyle = '#ff7b89';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        for (var k = 0; k < 3; k++) {
          var a0 = (k * Math.PI * 2) / 3;
          ctx.beginPath(); ctx.arc(0, 0, p.r * 0.54, a0, a0 + 1.05); ctx.stroke();
        }
        ctx.strokeStyle = '#4be0ff';
        ctx.lineWidth = 3;
        for (var m = 0; m < 2; m++) {
          var a1 = m * Math.PI + 0.5;
          ctx.beginPath(); ctx.arc(0, 0, p.r * 0.28, a1, a1 + 1.2); ctx.stroke();
        }
      } else {
        // Safe emerald cushion badge on Waves 1-2 (player bounces safely!)
        ctx.fillStyle = 'rgba(46, 229, 157, 0.24)';
        ctx.strokeStyle = 'rgba(36, 180, 128, 0.55)';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(0, 0, p.r * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#2ee59d';
        ctx.beginPath(); ctx.arc(0, 0, p.r * 0.30, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawBumpers(ctx, w) {
    var t = w.animTime;
    for (var i = 0; i < MM.BUMPERS.length; i++) {
      var b = MM.BUMPERS[i];
      var lit = w.bumperLit[i];
      var sc = 1 + lit * 0.22;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.fillStyle = 'rgba(28, 34, 80, 0.20)';
      ctx.beginPath(); ctx.ellipse(0, 7, b.r * 1.05, b.r * 0.85, 0, 0, Math.PI * 2); ctx.fill();
      ctx.scale(sc, sc);

      if (lit > 0.05) {
        ctx.strokeStyle = 'rgba(255, 224, 66, ' + lit + ')';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, 0, b.r + 12 * lit, 0, Math.PI * 2); ctx.stroke();
      }

      ctx.fillStyle = lit > 0.2 ? '#ffe14f' : '#ff9f1c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.2;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = lit > 0.2 ? '#fff6a6' : '#38d2ff';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.64, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      ctx.fillStyle = lit > 0.2 ? '#ff4757' : '#fff';
      ctx.beginPath();
      ctx.moveTo(3, -10); ctx.lineTo(-7, 1); ctx.lineTo(0, 1);
      ctx.lineTo(-4, 10); ctx.lineTo(8, -2); ctx.lineTo(1, -2);
      ctx.closePath(); ctx.fill();

      var sa = t * 3.2 + i * 1.5;
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(Math.cos(sa) * (b.r * 0.82), Math.sin(sa) * (b.r * 0.82), 3.2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawMagnetFields(ctx, w) {
    for (var i = 0; i < w.bots.length; i++) {
      var b = w.bots[i];
      if (b.respawnT > 0) continue;

      // Subtle auto-magnet vacuum halo on players
      if (b.kind === 'p1' || b.kind === 'p2') {
        var vacR = b.overchargeT > 0 ? 115 : 88;
        ctx.save();
        ctx.strokeStyle = b.kind === 'p1' ? 'rgba(56, 200, 255, 0.24)' : 'rgba(255, 94, 112, 0.24)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(b.x, b.y, vacR, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // Expanding 1-Click Magnetic Shockwave Pulse!
      if (b.pulseT > 0) {
        var prog = 1 - b.pulseT / 0.36;
        var rad = b.r + prog * (b.overchargeT > 0 ? 255 : 215);
        var alpha = (1 - prog) * 0.90;
        ctx.save();
        ctx.strokeStyle = b.overchargeT > 0
          ? ('rgba(255, 215, 40, ' + alpha + ')')
          : (b.team === 0 ? ('rgba(45, 190, 255, ' + alpha + ')') : ('rgba(255, 82, 98, ' + alpha + ')'));
        ctx.lineWidth = 12 * (1 - prog) + 3;
        ctx.beginPath(); ctx.arc(b.x, b.y, rad, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (alpha * 0.85) + ')';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(b.x, b.y, rad * 0.78, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
    }
  }

  function drawItem(ctx, it, w) {
    var r = it.r;
    var t = w.animTime;

    ctx.fillStyle = 'rgba(28, 34, 80, 0.18)';
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + r * 0.68, r * 0.85, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(it.x, it.y);

    if (it.state === 'shot') {
      ctx.fillStyle = it.kind === 'anvil' ? 'rgba(255, 200, 30, 0.38)' : 'rgba(75, 224, 255, 0.36)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2); ctx.fill();
    } else if (it.kind === 'coin' || it.kind === 'gear' || it.kind === 'anvil' || it.kind === 'battery') {
      var pulse = 1 + Math.sin(t * 7 + it.id) * 0.12;
      ctx.fillStyle = it.kind === 'battery' ? 'rgba(61, 220, 132, 0.25)' : 'rgba(255, 214, 51, 0.28)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.32 * pulse, 0, Math.PI * 2); ctx.fill();
    }

    ctx.rotate(it.rot);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';

    if (it.kind === 'coin') {
      // Gleaming Magnetic Gold Coin!
      ctx.rotate(-it.rot);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5bd';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.30, 0, Math.PI * 2); ctx.fill();
    } else if (it.kind === 'gear') {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      var teeth = 8;
      for (var k = 0; k < teeth * 2; k++) {
        var ang = (k / (teeth * 2)) * Math.PI * 2;
        var rad = k % 2 === 0 ? r * 1.06 : r * 0.76;
        if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
        else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      }
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5bd';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (it.kind === 'anvil') {
      ctx.rotate(-it.rot * 0.75);
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.moveTo(-r * 1.12, -r * 0.45); ctx.lineTo(r * 0.95, -r * 0.45);
      ctx.lineTo(r * 1.12, -r * 0.1); ctx.lineTo(r * 0.6, r * 0.15);
      ctx.lineTo(r * 0.82, r * 0.72); ctx.lineTo(-r * 0.82, r * 0.72);
      ctx.lineTo(-r * 0.56, r * 0.12); ctx.lineTo(-r * 0.85, -r * 0.1);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    } else if (it.kind === 'battery') {
      ctx.rotate(-it.rot);
      ctx.fillStyle = '#3ddc84';
      roundRect(ctx, -r * 0.68, -r * 0.82, r * 1.36, r * 1.64, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      roundRect(ctx, -r * 0.34, -r * 1.06, r * 0.68, r * 0.28, 3); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8c4';
      ctx.beginPath();
      ctx.moveTo(2, -r * 0.52); ctx.lineTo(-7, 2); ctx.lineTo(0, 2);
      ctx.lineTo(-4, r * 0.55); ctx.lineTo(8, -3); ctx.lineTo(1, -3);
      ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#b4cce6';
      roundRect(ctx, -r * 0.92, -r * 0.42, r * 1.25, r * 0.84, 5); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6d8cb0';
      roundRect(ctx, r * 0.1, -r * 0.72, r * 0.68, r * 1.44, 5); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawRingOuts(ctx, w) {
    var rivalCols = ['#ff7849', '#9c6bff', '#2ec4b6', '#ff5e8a'];
    for (var i = 0; i < w.ringOuts.length; i++) {
      var ro = w.ringOuts[i];
      var a = Math.max(0, ro.t / ro.max);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.translate(ro.x, ro.y);
      ctx.rotate((1 - a) * 10);
      ctx.scale(0.35 + a * 0.75, 0.35 + a * 0.75);
      ctx.fillStyle = ro.kind === 'boss' ? '#6b2cff' : (ro.kind === 'p1' ? '#259dff' : (ro.kind === 'p2' ? '#ff5263' : rivalCols[ro.colorIdx % rivalCols.length]));
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, ro.kind === 'boss' ? 42 : 26, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  function drawMagnetBot(ctx, b, w) {
    if (b.respawnT > 0) return;
    var r = b.r;
    var t = w.animTime;
    var isBoss = b.kind === 'boss';
    var isPlayer = b.kind === 'p1' || b.kind === 'p2';

    var skin = MM.SHOP_ITEMS[b.skin] || MM.SHOP_ITEMS[0];
    var mainCol, tipA, tipB;
    if (b.kind === 'p1') {
      mainCol = skin.main; tipA = skin.tipA; tipB = skin.tipB;
    } else if (b.kind === 'p2') {
      mainCol = '#ff5263'; tipA = '#ffd23f'; tipB = '#4be0ff';
    } else if (isBoss) {
      mainCol = '#6b2cff'; tipA = '#ff3b5c'; tipB = '#38d2ff';
    } else {
      var rivalCols = ['#ff7849', '#9c6bff', '#2ec4b6', '#ff5e8a'];
      mainCol = rivalCols[b.colorIdx % rivalCols.length];
      tipA = '#ffd23f'; tipB = '#eef6ff';
    }

    var bob = Math.sin(t * 7 + b.id) * 2.5;
    ctx.fillStyle = 'rgba(28, 34, 80, 0.25)';
    ctx.beginPath(); ctx.ellipse(b.x, b.y + r * 0.78, r * 0.94, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();

    if (b.overchargeT > 0) {
      ctx.save();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(b.x, b.y + bob, r + 10 + Math.sin(t * 16) * 3, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    } else if (b.invulnT > 0 && Math.floor(t * 16) % 2 === 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(b.x, b.y + bob, r + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y + bob);
    ctx.scale(b.squashX, b.squashY);

    // Horseshoe U-Magnet arms
    ctx.save();
    ctx.rotate(b.angle);
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBoss ? 5.2 : 4.0;
    ctx.lineJoin = 'round';
    var armLen = r * 1.14, armSep = r * 0.62, armThick = r * 0.34;

    ctx.fillStyle = mainCol;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.96, Math.PI * 0.35, Math.PI * 1.65); ctx.closePath(); ctx.fill(); ctx.stroke();
    roundRect(ctx, -r * 0.1, -armSep - armThick * 0.5, armLen, armThick, 7); ctx.fill(); ctx.stroke();
    roundRect(ctx, -r * 0.1, armSep - armThick * 0.5, armLen, armThick, 7); ctx.fill(); ctx.stroke();

    ctx.fillStyle = tipA;
    roundRect(ctx, armLen - r * 0.42, -armSep - armThick * 0.5, r * 0.34, armThick, 5); ctx.fill(); ctx.stroke();
    ctx.fillStyle = tipB;
    roundRect(ctx, armLen - r * 0.42, armSep - armThick * 0.5, r * 0.34, armThick, 5); ctx.fill(); ctx.stroke();

    if (b.pulseT > 0.1 || isBoss) {
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(armLen - r * 0.12, -armSep + 4);
      ctx.lineTo(armLen + Math.sin(t * 28) * 7, 0);
      ctx.lineTo(armLen - r * 0.12, armSep - 4);
      ctx.stroke();
    }
    ctx.restore();

    // Hover-bot dome
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBoss ? 5.2 : 4.0;
    ctx.fillStyle = mainCol;
    ctx.beginPath(); ctx.arc(0, 0, r * 0.80, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    if (b.kind === 'p1') {
      if (b.skin === 1) {
        ctx.fillStyle = '#ff99d0'; ctx.beginPath(); ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f'; ctx.fillRect(-10, -14, 7, 3);
        ctx.fillStyle = '#4be0ff'; ctx.fillRect(6, -12, 7, 3);
      } else if (b.skin === 2) {
        ctx.fillStyle = '#ff9f1c'; ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.24, Math.PI, 0); ctx.fill(); ctx.stroke();
      } else if (b.skin === 3) {
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(-14, -r * 0.65); ctx.lineTo(-16, -r * 1.15); ctx.lineTo(-5, -r * 0.88);
        ctx.lineTo(0, -r * 1.24); ctx.lineTo(5, -r * 0.88); ctx.lineTo(16, -r * 1.15); ctx.lineTo(14, -r * 0.65);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else if (b.skin === 4) {
        ctx.fillStyle = '#3cf2ff'; ctx.beginPath(); ctx.arc(0, -r * 0.14, r * 0.54, Math.PI, 0); ctx.fill();
      } else if (b.skin === 5) {
        var rCols = ['#ff5964', '#ffd23f', '#3ddc84', '#38b6ff'];
        for (var rc = 0; rc < rCols.length; rc++) {
          ctx.fillStyle = rCols[rc];
          ctx.fillRect(-r * 0.45 + rc * (r * 0.23), -r * 0.62, r * 0.22, r * 0.24);
        }
      } else {
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(2, -r * 0.68); ctx.lineTo(-6, -r * 0.44); ctx.lineTo(0, -r * 0.44);
        ctx.lineTo(-3, -r * 0.26); ctx.lineTo(6, -r * 0.50); ctx.lineTo(1, -r * 0.50);
        ctx.closePath(); ctx.fill();
      }
    } else if (isBoss) {
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-24, -r * 0.65); ctx.lineTo(-30, -r * 1.15); ctx.lineTo(-8, -r * 0.88);
      ctx.lineTo(0, -r * 1.25); ctx.lineTo(8, -r * 0.88); ctx.lineTo(30, -r * 1.15); ctx.lineTo(24, -r * 0.65);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }

    // Face plate
    ctx.fillStyle = isBoss ? '#22174a' : '#fff9f0';
    ctx.beginPath(); ctx.ellipse(0, r * 0.08, r * 0.56, r * 0.42, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    var lookX = Math.cos(b.angle) * (r * 0.08), lookY = Math.sin(b.angle) * (r * 0.06);
    for (var ei = -1; ei <= 1; ei += 2) {
      var ex = ei * r * 0.22 + lookX * 0.4, ey = r * 0.02 + lookY * 0.4;
      ctx.fillStyle = isBoss ? '#ffd23f' : '#fff';
      ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(ex, ey, r * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      if (b.expr === 'zap' || b.stunT > 0.15) {
        ctx.strokeStyle = INK; ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(ex - 4, ey - 4); ctx.lineTo(ex + 4, ey + 4);
        ctx.moveTo(ex + 4, ey - 4); ctx.lineTo(ex - 4, ey + 4);
        ctx.stroke();
      } else {
        ctx.fillStyle = INK;
        ctx.beginPath(); ctx.arc(ex + lookX * 0.5, ey + lookY * 0.5, r * 0.075, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath(); ctx.arc(ex + lookX * 0.5 - 2, ey + lookY * 0.5 - 2, r * 0.03, 0, Math.PI * 2); ctx.fill();
      }
    }

    if (!isPlayer) {
      ctx.strokeStyle = isBoss ? '#ff4757' : INK;
      ctx.lineWidth = isBoss ? 4.2 : 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.18); ctx.lineTo(-r * 0.08, -r * 0.08);
      ctx.moveTo(r * 0.36, -r * 0.18); ctx.lineTo(r * 0.08, -r * 0.08);
      ctx.stroke();
    }

    ctx.strokeStyle = isBoss ? '#fff' : INK;
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    if (b.expr === 'cheer') {
      ctx.fillStyle = '#ff5263';
      ctx.beginPath(); ctx.arc(0, r * 0.25, r * 0.11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (b.stunT > 0.15) {
      ctx.beginPath(); ctx.arc(0, r * 0.32, r * 0.1, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0, r * 0.21, r * 0.13, 0.2, Math.PI - 0.2); ctx.stroke();
    }
    ctx.restore();

    if (isBoss) {
      ctx.save();
      var bw = 112, bh = 12, bx = b.x - bw * 0.5, by = b.y - r - 28;
      ctx.fillStyle = '#1c2250'; roundRect(ctx, bx - 3, by - 3, bw + 6, bh + 6, 8); ctx.fill();
      ctx.fillStyle = '#ff4757'; roundRect(ctx, bx, by, bw * Math.max(0, b.hp / b.maxHp), bh, 5); ctx.fill();
      ctx.restore();
    } else if (isPlayer) {
      ctx.save();
      var iy = b.y - r - 20 + Math.sin(t * 7) * 3;
      ctx.fillStyle = b.kind === 'p1' ? '#259dff' : '#ff5263';
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x, iy + 12); ctx.lineTo(b.x - 10, iy); ctx.lineTo(b.x + 10, iy);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
    }
  }

  function drawPopups(ctx, popups) {
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      var a = Math.max(0, p.life / p.max);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      ctx.lineWidth = 7;
      ctx.strokeStyle = INK;
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
      ctx.restore();
    }
  }

  function drawOverlayCue(ctx, w, screen) {
    if (screen !== 'play') return;
    if (w.waitingStart) {
      var pulse = 1 + Math.sin(w.animTime * 6) * 0.04;
      ctx.save();
      ctx.translate(MM.W * 0.5, 672);
      ctx.scale(pulse, pulse);
      ctx.fillStyle = 'rgba(22, 29, 70, 0.94)';
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 4;
      roundRect(ctx, -330, -24, 660, 48, 24);
      ctx.fill(); ctx.stroke();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 22px Fredoka, sans-serif';
      ctx.fillStyle = '#fff9db';
      ctx.fillText(
        w.duo
          ? 'لاعب 1: WASD + مسافة · لاعب 2: الأسهم + Enter ⚡'
          : 'حرّك بالفأرة أو الأسهم · انقر أو مسافة لإطلاق موجة الدفع! ⚡',
        0, 2
      );
      ctx.restore();
    } else if (!w.duo && w.waveBannerT > 0) {
      var spec = MM.waveSpec(w.wave);
      var alpha = Math.min(1, w.waveBannerT * 1.4);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(MM.W * 0.5, 146);
      ctx.fillStyle = spec.boss ? '#ff4757' : '#1c2250';
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 4.5;
      roundRect(ctx, -230, -26, 460, 52, 26);
      ctx.fill(); ctx.stroke();
      ctx.direction = 'rtl';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '700 25px Fredoka, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(spec.label, 0, 2);
      ctx.restore();
    }
  }

  function draw(ctx, w, fx, screen) {
    if (!bgCache) bgCache = buildStaticBg();
    ctx.save();
    if (fx && fx.shake) ctx.translate(fx.shake.x, fx.shake.y);

    ctx.drawImage(bgCache, 0, 0);
    drawPerimeterAndCorners(ctx, w);
    drawBumpers(ctx, w);
    drawMagnetFields(ctx, w);
    drawRingOuts(ctx, w);

    for (var i = 0; i < w.items.length; i++) {
      if (w.items[i].state !== 'orbit') drawItem(ctx, w.items[i], w);
    }
    for (var bi = 0; bi < w.bots.length; bi++) {
      drawMagnetBot(ctx, w.bots[bi], w);
    }
    for (var oi = 0; oi < w.items.length; oi++) {
      if (w.items[oi].state === 'orbit') drawItem(ctx, w.items[oi], w);
    }

    if (fx && fx.particles) fx.particles.draw(ctx);
    if (fx && fx.popups) drawPopups(ctx, fx.popups);
    drawOverlayCue(ctx, w, screen);
    ctx.restore();
  }

  MM.art = {
    draw: draw,
    clearCache: function () { bgCache = null; }
  };
})();

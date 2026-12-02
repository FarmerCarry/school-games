/* Magnet Mayhem (فوضى المغناطيس) — 60fps Canvas 2D Cartoon Invention Lab Renderer.
 * Single cached offscreen backdrop ({ alpha: false }), zero per-frame gradients,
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

    // Bright cartoon invention-lab deck surrounding the hover-arena
    var outer = g.createLinearGradient(0, 0, 0, MM.H);
    outer.addColorStop(0, '#29489e');
    outer.addColorStop(0.5, '#1e357c');
    outer.addColorStop(1, '#192a63');
    g.fillStyle = outer;
    g.fillRect(0, 0, MM.W, MM.H);

    // Subtle diagonal blueprint lab stripes on outer deck
    g.strokeStyle = 'rgba(120, 210, 255, 0.08)';
    g.lineWidth = 14;
    for (var sx = -MM.H; sx < MM.W + MM.H; sx += 56) {
      g.beginPath();
      g.moveTo(sx, 0);
      g.lineTo(sx + MM.H, MM.H);
      g.stroke();
    }

    // Lab side floor power cables & decorative copper coils outside the arena walls
    g.strokeStyle = '#ff9f1c';
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(28, 180); g.lineTo(28, 540);
    g.moveTo(MM.W - 28, 180); g.lineTo(MM.W - 28, 540);
    g.stroke();
    g.strokeStyle = '#4be0ff';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(46, 210); g.lineTo(46, 510);
    g.moveTo(MM.W - 46, 210); g.lineTo(MM.W - 46, 510);
    g.stroke();

    // Decorative wall rivets & yellow-black lab brackets along left/right edges
    for (var ry = 170; ry <= 550; ry += 76) {
      g.fillStyle = '#ffd23f';
      g.strokeStyle = INK;
      g.lineWidth = 3;
      roundRect(g, 16, ry - 12, 38, 24, 6); g.fill(); g.stroke();
      roundRect(g, MM.W - 54, ry - 12, 38, 24, 6); g.fill(); g.stroke();
      g.fillStyle = '#fff5bd';
      g.beginPath();
      g.arc(35, ry, 4, 0, Math.PI * 2);
      g.arc(MM.W - 35, ry, 4, 0, Math.PI * 2);
      g.fill();
    }

    // Drop shadow beneath the raised hover-arena platform
    g.fillStyle = 'rgba(11, 14, 42, 0.48)';
    roundRect(g, A.x - 16, A.y - 6, A.w + 32, A.h + 32, A.r + 14);
    g.fill();

    // Outer hazard bumper rim around the hover-arena
    g.fillStyle = '#ffd23f';
    g.strokeStyle = INK;
    g.lineWidth = 6;
    roundRect(g, A.x - 16, A.y - 16, A.w + 32, A.h + 32, A.r + 12);
    g.fill();
    g.stroke();

    // Diagonal hazard stripes clipped to the outer rim!
    g.save();
    roundRect(g, A.x - 14, A.y - 14, A.w + 28, A.h + 28, A.r + 10);
    g.clip();
    g.fillStyle = '#252c60';
    for (var hx = A.x - 600; hx < A.x + A.w + 600; hx += 46) {
      g.beginPath();
      g.moveTo(hx, A.y - 24);
      g.lineTo(hx + 22, A.y - 24);
      g.lineTo(hx - 540, A.y + A.h + 24);
      g.lineTo(hx - 562, A.y + A.h + 24);
      g.closePath();
      g.fill();
    }
    g.restore();

    // Inner bright metallic-mint invention-lab floor!
    g.save();
    roundRect(g, A.x, A.y, A.w, A.h, A.r);
    g.clip();
    var floorGrad = g.createLinearGradient(A.x, A.y, A.x, A.y + A.h);
    floorGrad.addColorStop(0, '#eef9ff');
    floorGrad.addColorStop(0.5, '#d6f1ff');
    floorGrad.addColorStop(1, '#bce5fc');
    g.fillStyle = floorGrad;
    g.fillRect(A.x, A.y, A.w, A.h);

    // Subtle crisp laboratory floor tiles
    g.strokeStyle = 'rgba(42, 108, 178, 0.14)';
    g.lineWidth = 2;
    for (var gx = A.x + 64; gx < A.x + A.w; gx += 64) {
      g.beginPath(); g.moveTo(gx, A.y); g.lineTo(gx, A.y + A.h); g.stroke();
    }
    for (var gy = A.y + 64; gy < A.y + A.h; gy += 64) {
      g.beginPath(); g.moveTo(A.x, gy); g.lineTo(A.x + A.w, gy); g.stroke();
    }

    // Center arena magnetic polarity court markings!
    var cx = A.x + A.w * 0.5, cy = A.y + A.h * 0.5;
    // Left blue North half tint & right coral South half tint (very soft so sprites pop!)
    g.fillStyle = 'rgba(37, 157, 255, 0.07)';
    g.fillRect(A.x, A.y, A.w * 0.5, A.h);
    g.fillStyle = 'rgba(255, 82, 94, 0.06)';
    g.fillRect(cx, A.y, A.w * 0.5, A.h);

    // Center divider dashed coil line
    g.strokeStyle = 'rgba(35, 62, 130, 0.22)';
    g.lineWidth = 5;
    g.setLineDash([16, 14]);
    g.beginPath(); g.moveTo(cx, A.y + 20); g.lineTo(cx, A.y + A.h - 20); g.stroke();
    g.setLineDash([]);

    // Center magnetic turbine emblem
    g.fillStyle = 'rgba(255, 255, 255, 0.72)';
    g.strokeStyle = 'rgba(35, 62, 130, 0.26)';
    g.lineWidth = 6;
    g.beginPath(); g.arc(cx, cy, 92, 0, Math.PI * 2); g.fill(); g.stroke();

    // Stylized N/S magnetic rings inside center emblem
    g.lineWidth = 10;
    g.strokeStyle = 'rgba(37, 157, 255, 0.32)';
    g.beginPath(); g.arc(cx, cy, 62, Math.PI * 0.55, Math.PI * 1.45); g.stroke();
    g.strokeStyle = 'rgba(255, 75, 92, 0.32)';
    g.beginPath(); g.arc(cx, cy, 62, -Math.PI * 0.45, Math.PI * 0.45); g.stroke();

    // Center core bolt circle
    g.fillStyle = '#c5e4f8';
    g.strokeStyle = 'rgba(35, 62, 130, 0.28)';
    g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.fill(); g.stroke();

    // Corner danger warning rings painted on floor around the 4 knockout pits
    for (var pi = 0; pi < MM.PITS.length; pi++) {
      var p = MM.PITS[pi];
      g.fillStyle = 'rgba(255, 82, 94, 0.14)';
      g.beginPath(); g.arc(p.x, p.y, p.r + 22, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255, 82, 94, 0.45)';
      g.lineWidth = 4;
      g.setLineDash([10, 8]);
      g.beginPath(); g.arc(p.x, p.y, p.r + 14, 0, Math.PI * 2); g.stroke();
      g.setLineDash([]);
    }
    g.restore();

    // Crisp inner wall outline
    g.strokeStyle = INK;
    g.lineWidth = 6;
    roundRect(g, A.x, A.y, A.w, A.h, A.r);
    g.stroke();

    // Springy copper-coil bumper rails along the 4 straight sides
    drawWallCoil(g, A.x + 170, A.y - 6, A.w - 340, 12, true);
    drawWallCoil(g, A.x + 170, A.y + A.h - 6, A.w - 340, 12, true);
    drawWallCoil(g, A.x - 6, A.y + 150, 12, A.h - 300, false);
    drawWallCoil(g, A.x + A.w - 6, A.y + 150, 12, A.h - 300, false);

    return c;
  }

  function drawWallCoil(g, x, y, w, h, horiz) {
    g.save();
    g.fillStyle = '#38c8ff';
    g.strokeStyle = INK;
    g.lineWidth = 3.5;
    roundRect(g, x, y, w, h, 6);
    g.fill();
    g.stroke();
    g.fillStyle = '#b8f3ff';
    if (horiz) {
      for (var cx = x + 20; cx < x + w - 20; cx += 44) {
        g.fillRect(cx, y + 2, 16, 4);
      }
    } else {
      for (var cy = y + 18; cy < y + h - 18; cy += 44) {
        g.fillRect(x + 2, cy, 4, 16);
      }
    }
    g.restore();
  }

  function drawWallFlashes(ctx, w) {
    var A = MM.ARENA;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 10;
    if (w.wallFlash[0] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[0] * 0.85) + ')';
      ctx.beginPath(); ctx.moveTo(A.x + 160, A.y); ctx.lineTo(A.x + A.w - 160, A.y); ctx.stroke();
    }
    if (w.wallFlash[2] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[2] * 0.85) + ')';
      ctx.beginPath(); ctx.moveTo(A.x + 160, A.y + A.h); ctx.lineTo(A.x + A.w - 160, A.y + A.h); ctx.stroke();
    }
    if (w.wallFlash[3] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[3] * 0.85) + ')';
      ctx.beginPath(); ctx.moveTo(A.x, A.y + 140); ctx.lineTo(A.x, A.y + A.h - 140); ctx.stroke();
    }
    if (w.wallFlash[1] > 0.02) {
      ctx.strokeStyle = 'rgba(255, 232, 74, ' + (w.wallFlash[1] * 0.85) + ')';
      ctx.beginPath(); ctx.moveTo(A.x + A.w, A.y + 140); ctx.lineTo(A.x + A.w, A.y + A.h - 140); ctx.stroke();
    }
    ctx.restore();
  }

  function drawPits(ctx, w) {
    var t = w.animTime;
    for (var i = 0; i < MM.PITS.length; i++) {
      var p = MM.PITS[i];
      ctx.save();
      ctx.translate(p.x, p.y);

      // Outer metallic collar
      ctx.fillStyle = '#ff5263';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Deep cartoon abyss pit
      ctx.fillStyle = '#141738';
      ctx.beginPath(); ctx.arc(0, 0, p.r * 0.80, 0, Math.PI * 2); ctx.fill();

      // Inner spinning neon vortex arcs (no gradients!)
      ctx.rotate(t * (i % 2 === 0 ? 1.8 : -1.8));
      ctx.strokeStyle = '#ff7b89';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      for (var k = 0; k < 3; k++) {
        var a0 = (k * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.56, a0, a0 + 1.05);
        ctx.stroke();
      }
      ctx.strokeStyle = '#4be0ff';
      ctx.lineWidth = 3;
      for (var m = 0; m < 2; m++) {
        var a1 = m * Math.PI + 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, p.r * 0.30, a1, a1 + 1.2);
        ctx.stroke();
      }

      // Dark center void dot
      ctx.fillStyle = '#090b22';
      ctx.beginPath(); ctx.arc(0, 0, p.r * 0.16, 0, Math.PI * 2); ctx.fill();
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

      // Soft contact shadow
      ctx.fillStyle = 'rgba(28, 34, 80, 0.22)';
      ctx.beginPath(); ctx.ellipse(0, 7, b.r * 1.05, b.r * 0.88, 0, 0, Math.PI * 2); ctx.fill();

      ctx.scale(sc, sc);

      // Electric zap halo when hit!
      if (lit > 0.05) {
        ctx.strokeStyle = 'rgba(255, 224, 66, ' + lit + ')';
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.arc(0, 0, b.r + 12 * lit, 0, Math.PI * 2); ctx.stroke();
      }

      // Outer spring cushion ring
      ctx.fillStyle = lit > 0.2 ? '#ffe14f' : '#ff9f1c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Inner Tesla-coil cap
      ctx.fillStyle = lit > 0.2 ? '#fff6a6' : '#38d2ff';
      ctx.beginPath(); ctx.arc(0, 0, b.r * 0.64, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      // Little bolt icon in center
      ctx.fillStyle = lit > 0.2 ? '#ff4757' : '#fff';
      ctx.beginPath();
      ctx.moveTo(3, -11);
      ctx.lineTo(-7, 1);
      ctx.lineTo(0, 1);
      ctx.lineTo(-4, 11);
      ctx.lineTo(8, -2);
      ctx.lineTo(1, -2);
      ctx.closePath();
      ctx.fill();

      // Subtle orbiting spark dot on rim
      var sa = t * 3.2 + i * 1.5;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(Math.cos(sa) * (b.r * 0.82), Math.sin(sa) * (b.r * 0.82), 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawMagnetFields(ctx, w) {
    var t = w.animTime;
    for (var i = 0; i < w.bots.length; i++) {
      var b = w.bots[i];
      if (b.respawnT > 0) continue;

      // Expanding Polarity-Snap Repel shockwave!
      if (b.repelPulseT > 0) {
        var prog = 1 - b.repelPulseT / 0.36;
        var rad = b.r + prog * (b.overchargeT > 0 ? 220 : 175);
        var alpha = (1 - prog) * 0.85;
        ctx.save();
        ctx.strokeStyle = b.overchargeT > 0
          ? ('rgba(255, 215, 40, ' + alpha + ')')
          : (b.team === 0 ? ('rgba(45, 190, 255, ' + alpha + ')') : ('rgba(255, 82, 98, ' + alpha + ')'));
        ctx.lineWidth = 10 * (1 - prog) + 3;
        ctx.beginPath(); ctx.arc(b.x, b.y, rad, 0, Math.PI * 2); ctx.stroke();

        ctx.strokeStyle = 'rgba(255, 255, 255, ' + (alpha * 0.8) + ')';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(b.x, b.y, rad * 0.82, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // Active Attract field + magnetic pull beams to nearby metal!
      if (b.attracting) {
        var fieldR = (b.overchargeT > 0 ? 220 : 175);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.fillStyle = b.team === 0 ? 'rgba(56, 200, 255, 0.11)' : 'rgba(255, 100, 120, 0.11)';
        ctx.beginPath(); ctx.arc(0, 0, fieldR, 0, Math.PI * 2); ctx.fill();

        ctx.rotate(-t * 3.5);
        ctx.strokeStyle = b.overchargeT > 0 ? '#ffd23f' : (b.team === 0 ? '#29b6ff' : '#ff5e70');
        ctx.lineWidth = 4;
        ctx.setLineDash([14, 12]);
        ctx.beginPath(); ctx.arc(0, 0, fieldR * (0.78 + 0.16 * Math.sin(t * 9)), 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        // Draw crisp pull-arcs toward loose items within range
        ctx.save();
        ctx.strokeStyle = b.overchargeT > 0 ? 'rgba(255, 210, 63, 0.7)' : 'rgba(56, 200, 255, 0.65)';
        ctx.lineWidth = 3;
        for (var j = 0; j < w.items.length; j++) {
          var it = w.items[j];
          if (it.state !== 'loose') continue;
          var dx = it.x - b.x, dy = it.y - b.y;
          if (dx * dx + dy * dy < 250 * 250) {
            ctx.beginPath();
            ctx.moveTo(b.x, b.y);
            ctx.quadraticCurveTo((b.x + it.x) * 0.5 + Math.sin(t * 16 + j) * 14, (b.y + it.y) * 0.5 + Math.cos(t * 16 + j) * 14, it.x, it.y);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
  }

  function drawItem(ctx, it, w) {
    var r = it.r;
    var t = w.animTime;

    // Ground hover shadow
    ctx.fillStyle = 'rgba(28, 34, 80, 0.18)';
    ctx.beginPath();
    ctx.ellipse(it.x, it.y + r * 0.68, r * 0.85, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(it.x, it.y);

    // High-speed shot glow ring
    if (it.state === 'shot') {
      ctx.fillStyle = it.kind === 'anvil' ? 'rgba(255, 200, 30, 0.36)' : 'rgba(75, 224, 255, 0.34)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2); ctx.fill();
    } else if (it.kind === 'gear' || it.kind === 'anvil' || it.kind === 'battery') {
      var pulse = 1 + Math.sin(t * 7 + it.id) * 0.12;
      ctx.fillStyle = it.kind === 'battery' ? 'rgba(61, 220, 132, 0.25)' : 'rgba(255, 214, 51, 0.26)';
      ctx.beginPath(); ctx.arc(0, 0, r * 1.32 * pulse, 0, Math.PI * 2); ctx.fill();
    }

    ctx.rotate(it.rot);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';

    if (it.kind === 'gear') {
      // Gleaming 8-tooth Golden Gear!
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      var teeth = 8;
      for (var k = 0; k < teeth * 2; k++) {
        var ang = (k / (teeth * 2)) * Math.PI * 2;
        var rad = k % 2 === 0 ? r * 1.06 : r * 0.76;
        var gx = Math.cos(ang) * rad, gy = Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(gx, gy); else ctx.lineTo(gx, gy);
      }
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff5bd';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (it.kind === 'nut') {
      // Bouncy Spring-Nut!
      ctx.fillStyle = '#ff8a24';
      ctx.beginPath();
      for (var n = 0; n < 6; n++) {
        var na = (n / 6) * Math.PI * 2;
        var nx = Math.cos(na) * r, ny = Math.sin(na) * r;
        if (n === 0) ctx.moveTo(nx, ny); else ctx.lineTo(nx, ny);
      }
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#4be0ff';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (it.kind === 'anvil') {
      // Chunky Golden Anvil (السندان الذهبي)!
      ctx.rotate(-it.rot * 0.75); // keep mostly upright & iconic
      ctx.fillStyle = '#ffbe0b';
      ctx.beginPath();
      ctx.moveTo(-r * 1.15, -r * 0.45);
      ctx.lineTo(r * 0.95, -r * 0.45);
      ctx.lineTo(r * 1.15, -r * 0.1);
      ctx.lineTo(r * 0.6, r * 0.15);
      ctx.lineTo(r * 0.82, r * 0.72);
      ctx.lineTo(-r * 0.82, r * 0.72);
      ctx.lineTo(-r * 0.56, r * 0.12);
      ctx.lineTo(-r * 0.85, -r * 0.1);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff7bd';
      roundRect(ctx, -r * 0.7, -r * 0.34, r * 1.3, r * 0.18, 4);
      ctx.fill();
    } else if (it.kind === 'battery') {
      // Overcharge Battery ⚡!
      ctx.rotate(-it.rot); // upright battery with gentle bob
      ctx.fillStyle = '#3ddc84';
      roundRect(ctx, -r * 0.68, -r * 0.82, r * 1.36, r * 1.64, 7);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      roundRect(ctx, -r * 0.34, -r * 1.06, r * 0.68, r * 0.28, 3);
      ctx.fill(); ctx.stroke();
      // Lightning bolt on battery
      ctx.fillStyle = '#fff8c4';
      ctx.beginPath();
      ctx.moveTo(2, -r * 0.52);
      ctx.lineTo(-7, 2);
      ctx.lineTo(0, 2);
      ctx.lineTo(-4, r * 0.55);
      ctx.lineTo(8, -3);
      ctx.lineTo(1, -3);
      ctx.closePath();
      ctx.fill();
    } else {
      // Steel Bolt!
      ctx.fillStyle = '#b4cce6';
      roundRect(ctx, -r * 0.92, -r * 0.42, r * 1.25, r * 0.84, 5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#6d8cb0';
      roundRect(ctx, r * 0.1, -r * 0.72, r * 0.68, r * 1.44, 5);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#eef8ff';
      ctx.fillRect(-r * 0.74, -r * 0.24, r * 0.66, r * 0.18);
    }

    ctx.restore();
  }

  function drawMagnetBot(ctx, b, w) {
    if (b.respawnT > 0) return;
    var r = b.r;
    var t = w.animTime;
    var isBoss = b.kind === 'boss';
    var isPlayer = b.kind === 'p1' || b.kind === 'p2';

    // Determine palette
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
      tipA = '#ffd23f';
      tipB = '#eef6ff';
    }

    // Hover shadow
    var bob = Math.sin(t * 7 + b.id) * 2.5;
    ctx.fillStyle = 'rgba(28, 34, 80, 0.25)';
    ctx.beginPath();
    ctx.ellipse(b.x, b.y + r * 0.78, r * 0.94, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    // Invulnerability flicker or Overcharge electric aura
    if (b.overchargeT > 0) {
      ctx.save();
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(b.x, b.y + bob, r + 10 + Math.sin(t * 16) * 3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (b.invulnT > 0 && Math.floor(t * 16) % 2 === 0) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(b.x, b.y + bob, r + 7, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();
    }

    // Charge ring when attracting!
    if (b.charge > 0.05) {
      ctx.save();
      ctx.strokeStyle = b.charge > 0.75 ? '#ffd23f' : '#38d2ff';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(b.x, b.y + bob, r + 14, -Math.PI * 0.5, -Math.PI * 0.5 + b.charge * Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(b.x, b.y + bob);
    ctx.scale(b.squashX, b.squashY);

    // Rotated U-Magnet horseshoe arms!
    ctx.save();
    ctx.rotate(b.angle);
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBoss ? 5.5 : 4.2;
    ctx.lineJoin = 'round';

    // Horseshoe U-arms protruding forward
    var armLen = r * 1.15;
    var armSep = r * 0.62;
    var armThick = r * 0.34;

    // Back magnet yoke
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, Math.PI * 0.35, Math.PI * 1.65);
    ctx.closePath();
    ctx.fill(); ctx.stroke();

    // Top pole arm
    ctx.fillStyle = mainCol;
    roundRect(ctx, -r * 0.1, -armSep - armThick * 0.5, armLen, armThick, 7);
    ctx.fill(); ctx.stroke();
    // Bottom pole arm
    roundRect(ctx, -r * 0.1, armSep - armThick * 0.5, armLen, armThick, 7);
    ctx.fill(); ctx.stroke();

    // Bright polarity magnet tips (N / S)!
    ctx.fillStyle = tipA;
    roundRect(ctx, armLen - r * 0.42, -armSep - armThick * 0.5, r * 0.34, armThick, 5);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = tipB;
    roundRect(ctx, armLen - r * 0.42, armSep - armThick * 0.5, r * 0.34, armThick, 5);
    ctx.fill(); ctx.stroke();

    // Spark crackling between the two magnet tips when attracting or boss!
    if (b.attracting || isBoss) {
      ctx.strokeStyle = '#fff59d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(armLen - r * 0.12, -armSep + 4);
      ctx.lineTo(armLen + Math.sin(t * 28) * 7, 0);
      ctx.lineTo(armLen - r * 0.12, armSep - 4);
      ctx.stroke();
    }
    ctx.restore();

    // Main hover-bot dome body
    ctx.strokeStyle = INK;
    ctx.lineWidth = isBoss ? 5.5 : 4.2;
    ctx.fillStyle = mainCol;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.80, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Skin-specific iconic details on the dome!
    if (b.kind === 'p1') {
      if (b.skin === 1) {
        // Donut Magnet frosting + sprinkles
        ctx.fillStyle = '#ff99d0';
        ctx.beginPath(); ctx.arc(0, 0, r * 0.64, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd23f';
        ctx.fillRect(-10, -14, 7, 3);
        ctx.fillStyle = '#4be0ff';
        ctx.fillRect(6, -12, 7, 3);
      } else if (b.skin === 2) {
        // Robo-Crab armor ridges
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath(); ctx.arc(0, -r * 0.45, r * 0.24, Math.PI, 0); ctx.fill(); ctx.stroke();
      } else if (b.skin === 3) {
        // Golden Crown topper!
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(-14, -r * 0.65);
        ctx.lineTo(-16, -r * 1.15);
        ctx.lineTo(-5, -r * 0.88);
        ctx.lineTo(0, -r * 1.24);
        ctx.lineTo(5, -r * 0.88);
        ctx.lineTo(16, -r * 1.15);
        ctx.lineTo(14, -r * 0.65);
        ctx.closePath();
        ctx.fill(); ctx.stroke();
      } else if (b.skin === 4) {
        // Space Magnet glass dome & star stripe
        ctx.fillStyle = '#3cf2ff';
        ctx.beginPath(); ctx.arc(0, -r * 0.14, r * 0.54, Math.PI, 0); ctx.fill();
      } else if (b.skin === 5) {
        // Rainbow Magnet stripes
        var rCols = ['#ff5964', '#ffd23f', '#3ddc84', '#38b6ff'];
        for (var rc = 0; rc < rCols.length; rc++) {
          ctx.fillStyle = rCols[rc];
          ctx.fillRect(-r * 0.45 + rc * (r * 0.23), -r * 0.62, r * 0.22, r * 0.24);
        }
      } else {
        // Lightning Magnet bolt emblem on forehead
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.moveTo(2, -r * 0.68);
        ctx.lineTo(-6, -r * 0.44);
        ctx.lineTo(0, -r * 0.44);
        ctx.lineTo(-3, -r * 0.26);
        ctx.lineTo(6, -r * 0.50);
        ctx.lineTo(1, -r * 0.50);
        ctx.closePath();
        ctx.fill();
      }
    } else if (isBoss) {
      // Giant Boss Magnet royal hazard horns & crown!
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-24, -r * 0.65);
      ctx.lineTo(-30, -r * 1.15);
      ctx.lineTo(-8, -r * 0.88);
      ctx.lineTo(0, -r * 1.25);
      ctx.lineTo(8, -r * 0.88);
      ctx.lineTo(30, -r * 1.15);
      ctx.lineTo(24, -r * 0.65);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
    }

    // Glossy cartoon face plate
    ctx.fillStyle = isBoss ? '#22174a' : '#fff9f0';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.56, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();

    // Expressive cartoon eyes!
    var lookX = Math.cos(b.angle) * (r * 0.08);
    var lookY = Math.sin(b.angle) * (r * 0.06);
    for (var ei = -1; ei <= 1; ei += 2) {
      var ex = ei * r * 0.22 + lookX * 0.4;
      var ey = r * 0.02 + lookY * 0.4;
      ctx.fillStyle = isBoss ? '#ffd23f' : '#fff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath(); ctx.arc(ex, ey, r * 0.16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

      if (b.expr === 'zap' || b.stunT > 0.15) {
        // Silly X-eyes when zapped!
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.6;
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

    // Silly grumpy eyebrows on rivals/boss
    if (!isPlayer) {
      ctx.strokeStyle = isBoss ? '#ff4757' : INK;
      ctx.lineWidth = isBoss ? 4.5 : 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.36, -r * 0.18); ctx.lineTo(-r * 0.08, -r * 0.08);
      ctx.moveTo(r * 0.36, -r * 0.18); ctx.lineTo(r * 0.08, -r * 0.08);
      ctx.stroke();
    }

    // Mouth expression
    ctx.strokeStyle = isBoss ? '#fff' : INK;
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    if (b.expr === 'cheer' || b.expr === 'charge') {
      ctx.fillStyle = '#ff5263';
      ctx.beginPath(); ctx.arc(0, r * 0.25, r * 0.11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (b.stunT > 0.15) {
      ctx.beginPath(); ctx.arc(0, r * 0.32, r * 0.1, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(0, r * 0.21, r * 0.13, 0.2, Math.PI - 0.2); ctx.stroke();
    }

    ctx.restore();

    // Boss HP bar or Player indicator tag above bot
    if (isBoss) {
      ctx.save();
      var bw = 112, bh = 12;
      var bx = b.x - bw * 0.5, by = b.y - r - 28;
      ctx.fillStyle = '#1c2250';
      roundRect(ctx, bx - 3, by - 3, bw + 6, bh + 6, 8); ctx.fill();
      ctx.fillStyle = '#ff4757';
      roundRect(ctx, bx, by, bw * Math.max(0, b.hp / b.maxHp), bh, 5); ctx.fill();
      ctx.restore();
    } else if (!w.demo && isPlayer) {
      ctx.save();
      var iy = b.y - r - 20 + Math.sin(t * 7) * 3;
      ctx.fillStyle = b.kind === 'p1' ? '#259dff' : '#ff5263';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(b.x, iy + 12);
      ctx.lineTo(b.x - 10, iy);
      ctx.lineTo(b.x + 10, iy);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      ctx.restore();
    } else if (!w.demo && b.kind === 'rival' && b.hp < b.maxHp) {
      // Tiny damage pips on damaged rival bots
      ctx.save();
      var rw = 36, rh = 6;
      ctx.fillStyle = '#1c2250';
      roundRect(ctx, b.x - rw * 0.5 - 2, b.y - r - 14, rw + 4, rh + 4, 4); ctx.fill();
      ctx.fillStyle = '#ffd23f';
      roundRect(ctx, b.x - rw * 0.5, b.y - r - 12, rw * Math.max(0, b.hp / b.maxHp), rh, 3); ctx.fill();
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

  function drawWaveBanner(ctx, w, screen) {
    if (screen !== 'play' || w.duo || w.waveBannerT <= 0) return;
    var label = MM.WAVE_LABELS[w.wave - 1] || '';
    var alpha = Math.min(1, w.waveBannerT * 1.4);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(MM.W * 0.5, 162);
    ctx.fillStyle = w.wave === 5 ? '#ff4757' : '#1c2250';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 4.5;
    roundRect(ctx, -210, -28, 420, 56, 28);
    ctx.fill(); ctx.stroke();

    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 26px Fredoka, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(label, 0, 2);
    ctx.restore();
  }

  function drawCoach(ctx, w, idleSec, screen) {
    if (screen !== 'play' || w.actions > 0 || idleSec < 1.6) return;
    var p1 = w.bots[0];
    if (!p1 || p1.respawnT > 0) return;
    ctx.save();
    var pulse = 1 + Math.sin(w.animTime * 7) * 0.06;
    ctx.translate(p1.x, Math.max(138, p1.y - p1.r - 58));
    ctx.scale(pulse, pulse);
    ctx.fillStyle = 'rgba(22, 26, 62, 0.92)';
    ctx.strokeStyle = '#ffd23f';
    ctx.lineWidth = 3.5;
    roundRect(ctx, -145, -25, 290, 50, 25);
    ctx.fill(); ctx.stroke();
    ctx.direction = 'rtl';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 21px Fredoka, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('اضغط مسافة للجذب ثم أفلِت!', 0, 1);
    ctx.restore();
  }

  function draw(ctx, w, fx, screen) {
    if (!bgCache) bgCache = buildStaticBg();

    ctx.save();
    if (fx && fx.shake) {
      ctx.translate(fx.shake.x, fx.shake.y);
    }

    ctx.drawImage(bgCache, 0, 0);
    drawWallFlashes(ctx, w);
    drawPits(ctx, w);
    drawBumpers(ctx, w);
    drawMagnetFields(ctx, w);

    // Draw loose & shot items under/around bots, then bots, then orbiting items cleanly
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
    drawWaveBanner(ctx, w, screen);
    drawCoach(ctx, w, fx ? fx.idleSec : 0, screen);

    ctx.restore();
  }

  MM.art = { draw: draw };
})();

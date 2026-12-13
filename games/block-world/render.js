/* Block World — Vertical Mine Drop & Blast (عالم المكعبات)
 * High-craft 52px vertical-shaft Canvas2D renderer: sunny surface camp & hoist,
 * 5 colorful subterranean strata, chunky beveled tiles & sparkling ores, glowing
 * bottom Treasure Chest, rotating drill cone, vertical Depth Gauge, and juicy FX! */
(function () {
  'use strict';
  var BW = window.BW;
  var TS = BW.TS, T = BW.T, BLOCKS = BW.BLOCKS, STRATA = BW.STRATA;

  BW.createRenderer = function (canvas, ctx) {
    var VW = 1280, VH = 720;
    var SHAFT_W = BW.W * TS; // 15 * 52 = 780px
    var SHAFT_X = Math.round((VW - SHAFT_W) * 0.5); // 250px
    var camY = 0;
    var rings = [];
    var floats = [];

    function tileHash(x, y) {
      var n = (x * 374761393 + y * 668265263) | 0;
      n = ((n ^ (n >>> 13)) * 1274126177) | 0;
      return ((n ^ (n >>> 16)) >>> 0);
    }

    function makeCanvas(w, h, opaque) {
      var c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return { c: c, g: c.getContext('2d', opaque ? { alpha: false } : undefined) };
    }

    // Pre-bake 52x52 chunky tile sprites (opaque offscreen canvases + top-lit variants).
    var sprites = {};
    var spritesTop = {};
    function bakeTiles() {
      for (var idStr in BLOCKS) {
        var b = BLOCKS[idStr];
        if (!b.solid) continue;
        sprites[b.id] = [];
        spritesTop[b.id] = [];
        var variants = (b.tnt || b.id === T.BEDROCK) ? 1 : 3;
        for (var v = 0; v < variants; v++) {
          var tile = makeCanvas(TS, TS, true);
          var c = tile.c, g = tile.g;
          var seed = (b.id * 97 + v * 31) | 0;
          var nextR = function () {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
          };

          var grd = g.createLinearGradient(0, 0, 0, TS);
          grd.addColorStop(0, b.col);
          grd.addColorStop(1, b.lo || b.col);
          g.fillStyle = grd;
          g.fillRect(0, 0, TS, TS);

          if (b.id === T.DIRT || b.id === T.GRASS || b.id === T.SANDSTONE) {
            for (var p = 0; p < 8; p++) {
              g.fillStyle = p % 2 === 0 ? 'rgba(255,232,185,0.16)' : 'rgba(38,20,10,0.22)';
              var px = 5 + Math.floor(nextR() * (TS - 18));
              var py = (b.top ? 16 : 6) + Math.floor(nextR() * (TS - (b.top ? 24 : 16)));
              g.fillRect(px, py, 6 + Math.floor(nextR() * 10), 4 + Math.floor(nextR() * 4));
            }
          } else if (b.id === T.BRICK) {
            g.fillStyle = 'rgba(65,35,6,0.42)';
            g.fillRect(0, 25, TS, 3);
            g.fillRect(v % 2 === 0 ? 24 : 16, 0, 3, 25);
            g.fillRect(v % 2 === 0 ? 38 : 30, 28, 3, 24);
            g.fillStyle = 'rgba(255,246,185,0.36)';
            g.fillRect(3, 3, TS - 6, 4);
            g.fillRect(3, 29, TS - 6, 3);
          } else if (b.id === T.CRYSTAL_BLK) {
            g.fillStyle = 'rgba(220,255,255,0.32)';
            g.beginPath(); g.moveTo(4, 4); g.lineTo(34, 4); g.lineTo(18, 28); g.lineTo(4, 22); g.closePath(); g.fill();
            g.fillStyle = 'rgba(10,70,92,0.30)';
            g.beginPath(); g.moveTo(48, 48); g.lineTo(18, 48); g.lineTo(32, 24); g.lineTo(48, 32); g.closePath(); g.fill();
            g.fillStyle = 'rgba(255,255,255,0.75)';
            g.fillRect(9, 9, 8, 4); g.fillRect(32, 18, 5, 5);
          } else if (!b.tnt) {
            for (var s = 0; s < 5; s++) {
              g.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(12,14,28,0.24)';
              g.fillRect(5 + Math.floor(nextR() * (TS - 22)), 6 + Math.floor(nextR() * (TS - 18)), 10 + Math.floor(nextR() * 12), 5 + Math.floor(nextR() * 4));
            }
          }

          // Chunky top-left bevel & bottom-right shadow
          g.fillStyle = b.hi || 'rgba(255,255,255,0.24)';
          g.globalAlpha = 0.56;
          g.fillRect(2, 2, TS - 4, 4);
          g.fillRect(2, 2, 3, TS - 4);
          g.globalAlpha = 1;
          g.fillStyle = 'rgba(16,12,34,0.36)';
          g.fillRect(2, TS - 5, TS - 4, 4);
          g.fillRect(TS - 4, 2, 3, TS - 4);

          if (b.top) {
            g.fillStyle = b.top;
            g.fillRect(0, 0, TS, 14);
            g.fillStyle = b.hi;
            g.fillRect(0, 0, TS, 6);
            g.fillStyle = '#258f38';
            var drips = v === 0 ? [4, 18, 32, 43] : v === 1 ? [2, 15, 28, 41] : [7, 22, 36];
            for (var di = 0; di < drips.length; di++) {
              g.fillRect(drips[di], 13, 7, 5 + ((di + v) % 3) * 3);
            }
            if (v === 2) { g.fillStyle = '#fff59d'; g.fillRect(16, 4, 5, 5); }
          }

          if (b.ore && b.id !== T.CRYSTAL_BLK) {
            var spots = v === 0
              ? [[11, 12, 12, 11], [29, 25, 13, 12], [12, 34, 10, 8]]
              : v === 1
                ? [[28, 10, 13, 12], [10, 24, 12, 12], [30, 35, 10, 8]]
                : [[14, 11, 11, 11], [32, 18, 11, 11], [20, 31, 13, 12]];
            for (var oi = 0; oi < spots.length; oi++) {
              var sp = spots[oi];
              g.fillStyle = 'rgba(18,14,38,0.62)';
              g.fillRect(sp[0] - 2, sp[1] - 1, sp[2] + 4, sp[3] + 3);
              g.fillStyle = b.ore;
              g.fillRect(sp[0], sp[1], sp[2], sp[3]);
              g.fillStyle = b.shine || '#fff';
              g.fillRect(sp[0] + 2, sp[1] + 2, Math.max(3, Math.floor(sp[2] * 0.42)), Math.max(3, Math.floor(sp[3] * 0.38)));
            }
          }

          if (b.tnt) {
            g.fillStyle = '#991b22';
            g.fillRect(2, 2, TS - 4, TS - 4);
            for (var pl = 0; pl < 4; pl++) {
              g.fillStyle = pl % 2 === 0 ? '#f0424e' : '#d62436';
              g.fillRect(5 + pl * 11, 5, 9, TS - 10);
            }
            g.fillStyle = '#5c2d16';
            g.fillRect(2, 2, TS - 4, 8);
            g.fillRect(2, TS - 10, TS - 4, 8);
            g.fillStyle = '#ffd238';
            g.fillRect(6, 5, 4, 4); g.fillRect(TS - 10, 5, 4, 4);
            g.fillRect(6, TS - 9, 4, 4); g.fillRect(TS - 10, TS - 9, 4, 4);
            g.fillStyle = '#fff9ec';
            g.fillRect(4, 17, TS - 8, 18);
            g.fillStyle = '#1b1640';
            g.font = '800 15px Fredoka, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('TNT', TS / 2, TS / 2 + 1);
          }

          g.strokeStyle = b.tnt || b.id === T.BRICK ? 'rgba(22,18,46,0.78)' : 'rgba(22,18,46,0.34)';
          g.lineWidth = b.tnt ? 2.5 : 1.5;
          g.strokeRect(0.75, 0.75, TS - 1.5, TS - 1.5);
          sprites[b.id].push(c);

          var lit = makeCanvas(TS, TS, true);
          lit.g.drawImage(c, 0, 0);
          lit.g.fillStyle = 'rgba(255,248,215,0.24)';
          lit.g.fillRect(2, 0, TS - 4, 3);
          spritesTop[b.id].push(lit.c);
        }
      }
    }
    bakeTiles();

    // Pre-baked tiled cavern wall backdrops per stratum (lazily baked once!)
    var CAVE_TILE = 104;
    var caveWalls = [null, null, null, null, null];
    function getCaveWall(sIdx) {
      if (caveWalls[sIdx]) return caveWalls[sIdx];
      var th = STRATA[sIdx] || STRATA[0];
      var cell = makeCanvas(CAVE_TILE, CAVE_TILE, true);
      var cg = cell.g;
      cg.fillStyle = th.bg;
      cg.fillRect(0, 0, CAVE_TILE, CAVE_TILE);
      var rects = [[5, 5, 44, 21], [54, 5, 45, 21], [0, 31, 24, 21], [29, 31, 46, 21], [80, 31, 24, 21], [7, 57, 42, 21], [54, 57, 44, 21], [0, 83, 34, 18], [39, 83, 40, 18], [84, 83, 20, 18]];
      for (var r = 0; r < rects.length; r++) {
        var rc = rects[r];
        cg.fillStyle = r % 3 === 0 ? th.dark : th.brick;
        cg.beginPath(); cg.roundRect(rc[0], rc[1], rc[2], rc[3], 5); cg.fill();
      }
      cg.fillStyle = th.speck;
      cg.fillRect(16, 12, 5, 5); cg.fillRect(68, 64, 5, 5); cg.fillRect(42, 38, 4, 4);

      var wallW = VW + CAVE_TILE, wallH = VH + CAVE_TILE;
      var wall = makeCanvas(wallW, wallH, true);
      for (var wy = 0; wy < wallH; wy += CAVE_TILE) {
        for (var wx = 0; wx < wallW; wx += CAVE_TILE) wall.g.drawImage(cell.c, wx, wy);
      }
      caveWalls[sIdx] = wall.c;
      return wall.c;
    }

    // Pre-baked headlamp radial glow
    var glowCanvas = makeCanvas(128, 128, false).c;
    (function () {
      var gg = glowCanvas.getContext('2d');
      var gr = gg.createRadialGradient(64, 64, 6, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,248,205,0.36)');
      gr.addColorStop(0.45, 'rgba(255,215,130,0.14)');
      gr.addColorStop(1, 'rgba(255,200,100,0)');
      gg.fillStyle = gr;
      gg.fillRect(0, 0, 128, 128);
    })();

    // Pre-baked cloud & sun sprites
    var cloudSprite = (function () {
      var cv = makeCanvas(120, 50, false);
      var g = cv.g; g.translate(60, 24);
      g.fillStyle = 'rgba(180,228,255,0.75)';
      g.beginPath(); g.roundRect(-54, 4, 108, 22, 11); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.96)';
      g.beginPath();
      g.roundRect(-52, -2, 104, 22, 11);
      g.roundRect(-34, -18, 44, 24, 12);
      g.roundRect(2, -12, 34, 20, 10);
      g.fill();
      return cv.c;
    })();

    var sunDiskSprite = (function () {
      var cv = makeCanvas(96, 96, false);
      var g = cv.g; g.translate(48, 48);
      g.fillStyle = 'rgba(255,235,120,0.28)';
      g.beginPath(); g.arc(0, 0, 44, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffe14d';
      g.beginPath(); g.arc(0, 0, 28, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff9c4';
      g.beginPath(); g.arc(-6, -6, 12, 0, Math.PI * 2); g.fill();
      return cv.c;
    })();

    // Pre-baked miner sprites (left/right facing)
    var minerSprites = [0, 1].map(function (i) {
      var face = i === 1 ? 1 : -1;
      var cv = makeCanvas(64, 72, false);
      var g = cv.g; g.translate(32, 40);
      g.strokeStyle = '#1b1640'; g.lineWidth = 3.2;
      // Jetpack canister
      g.fillStyle = '#ff9f1c';
      g.beginPath(); g.roundRect(-face * 19 - 5, -10, 12, 23, 5); g.fill(); g.stroke();
      g.fillStyle = '#ffe082'; g.fillRect(-face * 19 - 3, -7, 3, 13);
      // Body & overalls
      g.fillStyle = '#1ecbe1';
      g.beginPath(); g.roundRect(-13, -4, 26, 24, 7); g.fill(); g.stroke();
      g.fillStyle = '#ffd238'; g.fillRect(-11, 9, 22, 4);
      // Head & bright mining helmet
      g.fillStyle = '#f8caa2';
      g.beginPath(); g.roundRect(-15, -26, 30, 24, 8); g.fill(); g.stroke();
      g.fillStyle = '#ffd238';
      g.beginPath(); g.roundRect(-18, -32, 36, 13, [8, 8, 3, 3]); g.fill(); g.stroke();
      g.fillStyle = '#fff9c4';
      g.beginPath(); g.roundRect(face > 0 ? 8 : -18, -28, 10, 8, 3); g.fill(); g.stroke();
      // Eyes & happy smile
      g.fillStyle = '#1b1640';
      g.fillRect(face > 0 ? 4 : -10, -16, 6, 7);
      g.fillStyle = '#fff';
      g.fillRect(face > 0 ? 6 : -8, -15, 2, 2);
      g.fillStyle = 'rgba(255,110,130,0.48)';
      g.fillRect(face > 0 ? 0 : -6, -9, 5, 3);
      return cv.c;
    });

    // Pre-baked Glowing Treasure Chest sprites (closed & bursting open!)
    var chestSprites = [0, 1].map(function (open) {
      var cv = makeCanvas(120, 104, false);
      var g = cv.g; g.translate(60, 66);
      g.strokeStyle = '#1b1640'; g.lineWidth = 4;
      // Pedestal shadow
      g.fillStyle = 'rgba(0,0,0,0.34)';
      g.beginPath(); g.ellipse(0, 24, 42, 8, 0, 0, Math.PI * 2); g.fill();
      // Chest base
      g.fillStyle = '#b85f1c';
      g.beginPath(); g.roundRect(-38, -6, 76, 34, 8); g.fill(); g.stroke();
      // Gold trim bands
      g.fillStyle = '#ffd438';
      g.fillRect(-38, 4, 76, 7);
      g.fillRect(-26, -6, 8, 34);
      g.fillRect(18, -6, 8, 34);
      g.strokeRect(-38, -6, 76, 34);
      if (open) {
        // Overflowing mound of diamonds & gold coins!
        g.fillStyle = '#ffe14d';
        g.beginPath(); g.arc(-14, -8, 13, 0, Math.PI * 2); g.arc(4, -13, 15, 0, Math.PI * 2); g.arc(18, -7, 12, 0, Math.PI * 2); g.fill(); g.stroke();
        g.fillStyle = '#38f6ee';
        g.beginPath(); g.moveTo(0, -34); g.lineTo(12, -20); g.lineTo(0, -8); g.lineTo(-12, -20); g.closePath(); g.fill(); g.stroke();
        // Flipped-open lid
        g.fillStyle = '#d97a26';
        g.beginPath(); g.roundRect(-40, -42, 80, 18, [12, 12, 4, 4]); g.fill(); g.stroke();
      } else {
        // Closed domed lid
        g.fillStyle = '#df832a';
        g.beginPath(); g.roundRect(-40, -24, 80, 22, [14, 14, 4, 4]); g.fill(); g.stroke();
        g.fillStyle = '#ffd438';
        g.fillRect(-26, -24, 8, 22);
        g.fillRect(18, -24, 8, 22);
        // Shining front lock plate
        g.fillStyle = '#fff185';
        g.beginPath(); g.roundRect(-9, -10, 18, 20, 5); g.fill(); g.stroke();
        g.fillStyle = '#1b1640';
        g.beginPath(); g.arc(0, -2, 3, 0, Math.PI * 2); g.fill();
        g.fillRect(-1.5, -1, 3, 6);
      }
      return cv.c;
    });

    // Cached gems, slimes, active TNT bombs, and stroked Arabic text labels
    var gemCache = Object.create(null);
    function getGemSprite(col) {
      if (gemCache[col]) return gemCache[col];
      var cv = makeCanvas(28, 32, false);
      var g = cv.g; g.translate(14, 16);
      g.fillStyle = col; g.strokeStyle = '#1b1640'; g.lineWidth = 2.6;
      g.beginPath(); g.moveTo(0, -12); g.lineTo(10, 0); g.lineTo(0, 12); g.lineTo(-10, 0); g.closePath();
      g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(-3, -6, 3, 5);
      gemCache[col] = cv.c;
      return cv.c;
    }

    var slimeCache = Object.create(null);
    function getSlimeSprite(col) {
      if (slimeCache[col]) return slimeCache[col];
      var cv = makeCanvas(48, 44, false);
      var g = cv.g; g.translate(24, 24);
      g.fillStyle = col; g.strokeStyle = '#1b1640'; g.lineWidth = 3.2;
      g.beginPath(); g.roundRect(-19, -17, 38, 32, 13); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.38)';
      g.beginPath(); g.roundRect(-14, -13, 15, 6, 3); g.fill();
      g.fillStyle = '#fff'; g.fillRect(-11, -7, 8, 9); g.fillRect(3, -7, 8, 9);
      g.fillStyle = '#1b1640'; g.fillRect(-8, -4, 4, 5); g.fillRect(6, -4, 4, 5);
      slimeCache[col] = cv.c;
      return cv.c;
    }

    var tntBombSprites = [0, 1].map(function (flash) {
      var cv = makeCanvas(48, 48, false);
      var g = cv.g; g.translate(24, 24);
      g.fillStyle = flash ? '#fff2a8' : '#e63946';
      g.strokeStyle = '#1b1640'; g.lineWidth = 3.5;
      g.beginPath(); g.roundRect(-19, -19, 38, 38, 8); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.fillRect(-17, -7, 34, 14);
      g.fillStyle = '#1b1640';
      g.font = '800 13px Fredoka, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('TNT', 0, 1);
      return cv.c;
    });

    var textCache = new Map();
    var measureCtx = makeCanvas(1, 1, false).g;
    function getTextSprite(text, size, col, lw) {
      var key = text + '|' + size + '|' + col;
      var hit = textCache.get(key);
      if (hit) return hit;
      var font = '700 ' + size + 'px Fredoka, sans-serif';
      measureCtx.font = font;
      var tw = Math.ceil(measureCtx.measureText(text).width) + lw * 2 + 14;
      var th = Math.ceil(size * 1.48) + lw * 2;
      var cv = makeCanvas(Math.max(16, tw), Math.max(16, th), false);
      var g = cv.g;
      g.direction = 'rtl';
      g.font = font;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineJoin = 'round';
      g.strokeStyle = '#1b1640';
      g.lineWidth = lw;
      g.strokeText(text, cv.c.width / 2, cv.c.height / 2);
      g.fillStyle = col;
      g.fillText(text, cv.c.width / 2, cv.c.height / 2);
      if (textCache.size >= 48) textCache.delete(textCache.keys().next().value);
      textCache.set(key, cv.c);
      return cv.c;
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { textCache.clear(); });
    }

    var skyGrad = ctx.createLinearGradient(0, 0, 0, 240);
    skyGrad.addColorStop(0, '#278eff');
    skyGrad.addColorStop(0.58, '#68d5ff');
    skyGrad.addColorStop(1, '#d2f7ff');

    function addRing(wx, wy, maxR, col) {
      rings.push({ x: wx, y: wy, r: 0.3, maxR: maxR, life: 0.36, max: 0.36, col: col || '#ffae33' });
    }
    function addFloat(wx, wy, text, col) {
      floats.push({ x: wx, y: wy, text: text, col: col || '#ffe853', life: 0.9, max: 0.9 });
      if (floats.length > 24) floats.shift();
    }
    function updateFx(dt) {
      for (var i = rings.length - 1; i >= 0; i--) {
        var r = rings[i]; r.life -= dt;
        if (r.life <= 0) rings.splice(i, 1);
        else r.r = r.maxR * (1 - r.life / r.max);
      }
      for (var j = floats.length - 1; j >= 0; j--) {
        var f = floats[j]; f.life -= dt; f.y -= dt * 1.45;
        if (f.life <= 0) floats.splice(j, 1);
      }
    }
    function clearFx() { rings.length = 0; floats.length = 0; }
    function hasFx() { return rings.length > 0 || floats.length > 0; }

    function drawSky(oy, surfPx, t) {
      var skyH = Math.min(VH, surfPx + 4);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, VW, skyH);

      var sunY = Math.round(Math.min(skyH - 40, 62 - oy * 0.1));
      if (sunY > -40) ctx.drawImage(sunDiskSprite, 1020, sunY - 48);

      var drift = (t * 8) % (VW + 260);
      ctx.drawImage(cloudSprite, Math.round(((160 + drift * 0.45) % (VW + 220)) - 110), Math.round(52 - oy * 0.1));
      ctx.drawImage(cloudSprite, Math.round(((620 + drift * 0.30) % (VW + 220)) - 110), Math.round(36 - oy * 0.1), 96, 40);
      ctx.drawImage(cloudSprite, Math.round(((930 + drift * 0.38) % (VW + 220)) - 110), Math.round(64 - oy * 0.1), 108, 44);

      // Cheerful hills behind the mine shaft entrance
      ctx.fillStyle = '#5bb8e8';
      ctx.beginPath(); ctx.moveTo(0, surfPx);
      for (var mx = 0; mx < VW + 320; mx += 320) {
        ctx.lineTo(mx + 80, surfPx - 64); ctx.lineTo(mx + 160, surfPx - 22);
        ctx.lineTo(mx + 245, surfPx - 76); ctx.lineTo(mx + 320, surfPx);
      }
      ctx.lineTo(VW, surfPx); ctx.closePath(); ctx.fill();

      ctx.fillStyle = '#47b864';
      ctx.beginPath(); ctx.moveTo(0, surfPx);
      for (var hx = 0; hx < VW + 260; hx += 260) {
        ctx.quadraticCurveTo(hx + 65, surfPx - 38, hx + 130, surfPx - 14);
        ctx.quadraticCurveTo(hx + 195, surfPx - 34, hx + 260, surfPx);
      }
      ctx.lineTo(VW, surfPx); ctx.closePath(); ctx.fill();
    }

    // Lush side-margin rock cliff walls outside the 15-tile shaft
    function drawSideWalls(oy, surfPx, sIdx) {
      var top = Math.max(0, surfPx);
      if (top >= VH) return;
      var h = VH - top;
      ctx.fillStyle = '#151226';
      ctx.fillRect(0, top, SHAFT_X, h);
      ctx.fillRect(SHAFT_X + SHAFT_W, top, VW - (SHAFT_X + SHAFT_W), h);

      // Stratified horizontal rock bands & decorative glowing crystals in side margins
      var strat = STRATA[sIdx] || STRATA[0];
      ctx.fillStyle = strat.dark;
      ctx.fillRect(0, top, SHAFT_X - 8, h);
      ctx.fillRect(SHAFT_X + SHAFT_W + 8, top, VW - (SHAFT_X + SHAFT_W + 8), h);

      // Vertical glowing shaft rail trim
      ctx.fillStyle = strat.col;
      ctx.globalAlpha = 0.28;
      ctx.fillRect(SHAFT_X - 6, top, 6, h);
      ctx.fillRect(SHAFT_X + SHAFT_W, top, 6, h);
      ctx.globalAlpha = 1;

      // Wooden support beams every 6 rows along the sides
      var firstRow = Math.max(4, Math.floor((oy + top) / TS));
      var lastRow = Math.min(BW.H - 1, Math.ceil((oy + VH) / TS));
      for (var r = firstRow; r <= lastRow; r++) {
        if (r % 6 !== 0) continue;
        var sy = Math.round(r * TS - oy);
        ctx.fillStyle = '#6e4220';
        ctx.fillRect(SHAFT_X - 46, sy, 42, 12);
        ctx.fillRect(SHAFT_X + SHAFT_W + 4, sy, 42, 12);
        ctx.fillStyle = '#ffd438';
        ctx.fillRect(SHAFT_X - 18, sy + 3, 6, 6);
        ctx.fillRect(SHAFT_X + SHAFT_W + 12, sy + 3, 6, 6);
      }
    }

    // Vertical Depth Progress Gauge on right margin showing 5 strata -> Miner -> Treasure Chest!
    function drawDepthGauge(world, t) {
      var gx = 1204, gy = 136, gw = 26, gh = 470;
      // Frame
      ctx.fillStyle = 'rgba(18,22,54,0.92)';
      ctx.strokeStyle = '#1b1640';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.roundRect(gx - 10, gy - 14, gw + 20, gh + 54, 18); ctx.fill(); ctx.stroke();

      // 5 color-coded strata segments
      var totalRows = BW.H - 4;
      for (var i = 0; i < STRATA.length; i++) {
        var st = STRATA[i];
        var f0 = (st.y0 - 4) / totalRows;
        var f1 = (st.y1 - 3) / totalRows;
        var y0 = gy + f0 * gh, h0 = Math.max(4, (f1 - f0) * gh);
        ctx.fillStyle = st.col;
        ctx.globalAlpha = 0.32;
        ctx.fillRect(gx, y0, gw, h0);
      }
      ctx.globalAlpha = 1;

      // Progress fill bar from top down to miner depth
      var fillH = Math.max(8, world.depth * gh);
      var grad = ctx.createLinearGradient(0, gy, 0, gy + gh);
      grad.addColorStop(0, '#4fd957');
      grad.addColorStop(0.35, '#ffd438');
      grad.addColorStop(0.7, '#38f6ee');
      grad.addColorStop(1, '#ff5286');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.roundRect(gx + 3, gy, gw - 6, fillH, 8); ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.roundRect(gx, gy, gw, gh, 9); ctx.stroke();

      // Miner marker dot gliding down
      var my = Math.round(gy + world.depth * gh);
      ctx.fillStyle = '#ffd238';
      ctx.strokeStyle = '#1b1640';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(gx + gw / 2, my, 12, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1ecbe1';
      ctx.beginPath(); ctx.arc(gx + gw / 2, my, 6, 0, Math.PI * 2); ctx.fill();

      // Pulsing Treasure Chest icon at bottom of gauge
      var pulse = 1 + Math.sin(t * 6) * 0.08;
      var cy = gy + gh + 18;
      ctx.fillStyle = 'rgba(255,214,51,0.34)';
      ctx.beginPath(); ctx.arc(gx + gw / 2, cy, 18 * pulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#df832a';
      ctx.strokeStyle = '#1b1640';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.roundRect(gx + 1, cy - 9, 24, 18, 4); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ffd438';
      ctx.fillRect(gx + 1, cy - 2, 24, 4);

      // Percentage label at top of gauge
      var pct = Math.round(world.depth * 100) + '%';
      var pspr = getTextSprite(pct, 16, '#fff6c9', 4);
      ctx.drawImage(pspr, Math.round(gx + gw / 2 - pspr.width * 0.5), gy - 36);
    }

    function draw(world, opts) {
      opts = opts || {};
      var dt = opts.dt || 0.016;
      var t = opts.t || 0;
      var shake = opts.shake || { x: 0, y: 0 };
      var particles = opts.particles;
      var p = world.p;

      // IMPORTANT: runtime-cleanup.test.mjs hooks clearRect on canvas#game to count paints!
      ctx.clearRect(0, 0, VW, VH);

      // Smooth vertical-only camera with generous downward look-ahead!
      var maxCamY = Math.max(0, world.H * TS - VH);
      var targetCamY = BW.clamp(p.y * TS - VH * 0.36, 0, maxCamY);
      if (opts.snap) camY = targetCamY;
      else camY += (targetCamY - camY) * (1 - Math.exp(-dt * 14));

      var ox = Math.round(-shake.x);
      var oy = Math.round(camY - shake.y);

      // 1. Sunny Sky above y=4
      var surfPx = 4 * TS - oy;
      if (surfPx > 0) drawSky(oy, surfPx, t);

      // 2. Stratified Cavern Backdrop inside shaft
      var strat = BW.stratumForY(Math.floor(p.y));
      var caveTop = Math.max(0, surfPx);
      if (caveTop < VH) {
        var caveH = VH - caveTop;
        var csy = (((oy + caveTop) % CAVE_TILE) + CAVE_TILE) % CAVE_TILE;
        ctx.drawImage(getCaveWall(strat.id), 0, csy, VW, caveH, 0, caveTop, VW, caveH);
      }

      // Lush side rock margins outside the 15-tile shaft
      drawSideWalls(oy, surfPx, strat.id);

      ctx.save();
      ctx.translate(SHAFT_X - ox, -oy);

      // Surface wooden hoist arch above center launch pad
      if (oy < 5 * TS) {
        var archX = 6 * TS, archY = 4 * TS;
        ctx.strokeStyle = '#1b1640'; ctx.lineWidth = 3.5;
        ctx.fillStyle = '#7a4924';
        ctx.fillRect(archX - 10, archY - 62, 13, 64); ctx.strokeRect(archX - 10, archY - 62, 13, 64);
        ctx.fillRect(archX + 3 * TS - 3, archY - 62, 13, 64); ctx.strokeRect(archX + 3 * TS - 3, archY - 62, 13, 64);
        ctx.fillStyle = '#a36533';
        ctx.beginPath(); ctx.roundRect(archX - 18, archY - 74, 3 * TS + 36, 16, 6); ctx.fill(); ctx.stroke();
        // Hanging glowing lantern
        var sway = Math.sin(t * 2.8) * 3;
        var lx = archX + 14 + sway, ly = archY - 46;
        ctx.fillStyle = 'rgba(255,220,100,0.34)';
        ctx.beginPath(); ctx.arc(lx, ly + 4, 24, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ffd633';
        ctx.fillRect(lx - 5, ly - 3, 10, 12); ctx.strokeRect(lx - 5, ly - 3, 10, 12);
      }

      // Golden beacon rays rising upward from the Treasure Vault!
      var ch = world.chest;
      var chPx = ch.x * TS, chPy = ch.y * TS;
      if (chPy - oy > -320 && chPy - oy < VH + 240) {
        ctx.save();
        var beamG = ctx.createLinearGradient(0, chPy - 280, 0, chPy);
        beamG.addColorStop(0, 'rgba(255,224,80,0)');
        beamG.addColorStop(1, 'rgba(255,214,51,0.34)');
        ctx.fillStyle = beamG;
        ctx.beginPath();
        ctx.moveTo(chPx - 46, chPy); ctx.lineTo(chPx - 140, chPy - 280);
        ctx.lineTo(chPx + 140, chPy - 280); ctx.lineTo(chPx + 46, chPy);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }

      // 3. Visible Chunky 52x52 Voxel Tiles
      var W = world.W, tiles = world.tiles, dmgArr = world.dmg;
      var y0 = Math.max(0, Math.floor(oy / TS));
      var y1 = Math.min(world.H - 1, Math.ceil((oy + VH) / TS));
      for (var y = y0; y <= y1; y++) {
        var rowOff = y * W, prevOff = (y - 1) * W, pyTile = y * TS;
        var checkAir = y > 4;
        for (var x = 0; x < W; x++) {
          var ci = rowOff + x;
          var id = tiles[ci];
          if (id === T.AIR) continue;
          var lit = checkAir && tiles[prevOff + x] === T.AIR;
          var list = lit ? spritesTop[id] : sprites[id];
          if (list) {
            var sp = list.length > 1 ? list[tileHash(x, y) % list.length] : list[0];
            var pxTile = x * TS;
            ctx.drawImage(sp, pxTile, pyTile);
            if (id === T.GOLD || id === T.DIAMOND || id === T.RUBY || id === T.CRYSTAL_BLK) {
              var tw = Math.sin(t * 4.5 + x * 1.7 + y * 2.3);
              if (tw > 0.82) {
                var sx2 = pxTile + 14 + ((x * 7 + y * 3) % 24);
                var sy2 = pyTile + 14 + ((x * 5 + y * 11) % 24);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(sx2 - 4, sy2 - 1, 9, 2);
                ctx.fillRect(sx2 - 1, sy2 - 4, 2, 9);
              }
            }
          }
          var dmg = dmgArr[ci];
          if (dmg > 0.03) {
            var dpx = x * TS;
            ctx.strokeStyle = '#1b1640'; ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(dpx + 12, pyTile + 12); ctx.lineTo(dpx + 26, pyTile + 26);
            if (dmg > 0.30) { ctx.lineTo(dpx + 40, pyTile + 16); ctx.moveTo(dpx + 26, pyTile + 26); ctx.lineTo(dpx + 16, pyTile + 42); }
            if (dmg > 0.62) { ctx.moveTo(dpx + 26, pyTile + 26); ctx.lineTo(dpx + 42, pyTile + 40); }
            ctx.stroke();
          }
        }
      }

      // Tactile dashed gold reticle around actively drilled block!
      if (p.drilling) {
        ctx.strokeStyle = '#ffe853';
        ctx.lineWidth = 3.5;
        ctx.strokeRect(p.drilling.x * TS + 3, p.drilling.y * TS + 3, TS - 6, TS - 6);
      }

      // Surface grass tufts & cheerful flowers
      if (y0 <= 4 && y1 >= 3) {
        var by = 4 * TS;
        for (var gx2 = 1; gx2 < W - 1; gx2++) {
          if (tiles[4 * W + gx2] !== T.GRASS || tiles[3 * W + gx2] !== T.AIR) continue;
          var h = tileHash(gx2, 4);
          if (h % 2 !== 0) continue;
          var bx = gx2 * TS + 10 + (h % 20);
          ctx.fillStyle = '#3ed654';
          ctx.fillRect(bx, by - 7, 3, 7); ctx.fillRect(bx + 6, by - 10, 3, 10); ctx.fillRect(bx + 12, by - 6, 3, 6);
          if (h % 4 === 0) { ctx.fillStyle = h % 8 === 0 ? '#ff7eb6' : '#ffe457'; ctx.fillRect(bx + 5, by - 14, 5, 5); }
        }
      }

      // Gentle starter downward chevron right under miner before first block is broken!
      if (world.blocksBroken === 0 && !world.freeMode) {
        var chevY = 4.65 * TS + Math.sin(t * 6) * 7;
        var chevX = 7.5 * TS;
        ctx.fillStyle = '#ffe853'; ctx.strokeStyle = '#1b1640'; ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(chevX - 18, chevY - 10); ctx.lineTo(chevX + 18, chevY - 10); ctx.lineTo(chevX, chevY + 12);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }

      // 4. Glowing Bottom Treasure Chest!
      var chestPulse = 1 + Math.sin(t * 5) * 0.08;
      ctx.fillStyle = 'rgba(255,214,51,0.28)';
      ctx.beginPath(); ctx.arc(chPx, chPy - 8, 68 * chestPulse, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,245,160,0.22)';
      ctx.beginPath(); ctx.arc(chPx, chPy - 8, 92 * chestPulse, 0, Math.PI * 2); ctx.fill();
      ctx.drawImage(chestSprites[ch.open ? 1 : 0], Math.round(chPx - 60), Math.round(chPy - 66));
      if (!ch.open) {
        var chLbl = getTextSprite('✨ صندوق الكنز!', 20, '#fff28a', 5);
        ctx.drawImage(chLbl, Math.round(chPx - chLbl.width * 0.5), Math.round(chPy - 74 + Math.sin(t * 4) * 4));
      }

      // 5. Magnetized Sparkling Gems & Coins
      for (var di = 0; di < world.drops.length; di++) {
        var d = world.drops[di];
        ctx.drawImage(getGemSprite(d.col), Math.round(d.x * TS - 14), Math.round(d.y * TS + Math.sin(t * 8 + d.id) * 3 - 16));
      }

      // 6. Bouncy Gem-Piñata Slimes
      for (var si = 0; si < world.slimes.length; si++) {
        var sl = world.slimes[si];
        if (!sl.alive) continue;
        var sq = sl.vy < -1 ? 1.15 : 0.94;
        var sw = Math.round(48 * (2 - sq)), sh = Math.round(44 * sq);
        ctx.drawImage(getSlimeSprite(sl.col), Math.round(sl.x * TS - sw * 0.5), Math.round(sl.y * TS - 24 * sq), sw, sh);
      }

      // 7. Sizzling Flashing TNT Bombs with Expanding Blast Ring
      for (var ti = 0; ti < world.tnts.length; ti++) {
        var b = world.tnts[ti];
        var bx2 = b.x * TS, by2 = b.y * TS;
        var frac = BW.clamp(b.fuse / b.maxFuse, 0, 1);
        var flash = Math.floor(t * 20) % 2 === 0 ? 1 : 0;
        var sc = 1 + (1 - frac) * 0.28;
        ctx.strokeStyle = 'rgba(255,105,60,0.58)';
        ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.arc(bx2, by2, b.radius * TS * (0.35 + 0.65 * (1 - frac)), 0, Math.PI * 2); ctx.stroke();
        var tsz = Math.round(48 * sc);
        ctx.drawImage(tntBombSprites[flash], Math.round(bx2 - tsz * 0.5), Math.round(by2 - tsz * 0.5), tsz, tsz);
      }

      // 8. Headlamp Glow + Chunky Jetpack Miner + Aimed Spinning Drill Cone!
      var px = Math.round(p.x * TS), py = Math.round(p.y * TS);
      ctx.drawImage(glowCanvas, px - 190, py - 190, 380, 380);

      var blink = p.invuln > 0 && Math.floor(t * 16) % 2 === 0;
      if (!blink) {
        if (p.ground) {
          ctx.fillStyle = 'rgba(12,10,28,0.34)';
          ctx.beginPath(); ctx.ellipse(px, py + 22, 17, 5, 0, 0, Math.PI * 2); ctx.fill();
        }
        if (p.jetting) {
          var fl = 16 + Math.sin(t * 42) * 6;
          var fx0 = px - p.face * 16;
          ctx.fillStyle = '#ff6b2b';
          ctx.beginPath(); ctx.moveTo(fx0 - 8, py + 12); ctx.lineTo(fx0 + 8, py + 12); ctx.lineTo(fx0, py + 18 + fl); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fff380';
          ctx.beginPath(); ctx.moveTo(fx0 - 4, py + 12); ctx.lineTo(fx0 + 4, py + 12); ctx.lineTo(fx0, py + 14 + fl * 0.62); ctx.closePath(); ctx.fill();
        }
        ctx.drawImage(minerSprites[p.face > 0 ? 1 : 0], px - 32, py - 40);

        // Aimed Spinning Spiral Drill Cone (tilts down/side/toward cursor!)
        var jiggle = p.drilling ? Math.sin(p.drillAnim) * 3.5 : 0;
        ctx.save();
        ctx.translate(px, py + 4);
        ctx.rotate(p.aimAngle);
        ctx.translate(16 + jiggle, 0);
        ctx.fillStyle = '#38f6ee';
        ctx.strokeStyle = '#1b1640'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(24, 0); ctx.lineTo(0, 10); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.moveTo(6, -6); ctx.lineTo(11, 5); ctx.moveTo(13, -3); ctx.lineTo(17, 3); ctx.stroke();
        ctx.restore();
      }

      // 9. TNT Shockwave Rings, Particles & Floating Arabic Score Popups
      for (var rIdx = 0; rIdx < rings.length; rIdx++) {
        var rg = rings[rIdx];
        ctx.globalAlpha = BW.clamp(rg.life / rg.max, 0, 1);
        ctx.strokeStyle = rg.col; ctx.lineWidth = 9 * (rg.life / rg.max);
        ctx.beginPath(); ctx.arc(rg.x * TS, rg.y * TS, rg.r * TS, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (particles) particles.draw(ctx);

      for (var fIdx = 0; fIdx < floats.length; fIdx++) {
        var fl2 = floats[fIdx];
        var fspr = getTextSprite(fl2.text, 24, fl2.col, 5);
        ctx.globalAlpha = BW.clamp(fl2.life / fl2.max, 0, 1);
        ctx.drawImage(fspr, Math.round(fl2.x * TS - fspr.width * 0.5), Math.round(fl2.y * TS - fspr.height * 0.5));
      }
      ctx.globalAlpha = 1;

      ctx.restore();

      // 10. Always-Visible Vertical Depth Progress Gauge on right margin!
      drawDepthGauge(world, t);

      // 11. Bottom-Center Glowing Down Arrow pointing straight to the Treasure Chest when off-screen!
      if (!opts.hideArrows && !ch.open) {
        var chestScreenY = chPy - oy;
        if (chestScreenY > VH - 48) {
          var target = BW.activeTarget(world);
          var bounce = Math.sin(t * 6.5) * 5;
          var ax = Math.round(VW * 0.5);
          var ay = Math.round(VH - 44 + bounce);
          ctx.fillStyle = 'rgba(20,24,58,0.92)';
          ctx.strokeStyle = '#ffd633';
          ctx.lineWidth = 3.5;
          ctx.beginPath(); ctx.roundRect(ax - 92, ay - 22, 184, 42, 21); ctx.fill(); ctx.stroke();
          var arrowSpr = getTextSprite('⬇ الكنز • ' + target.dist + 'م', 20, '#fff28a', 4);
          ctx.drawImage(arrowSpr, Math.round(ax - arrowSpr.width * 0.5), Math.round(ay - arrowSpr.height * 0.5));
        }
      }
    }

    return {
      draw: draw,
      addRing: addRing,
      addFloat: addFloat,
      updateFx: updateFx,
      clearFx: clearFx,
      hasFx: hasFx,
      SHAFT_X: SHAFT_X,
      screenToWorld: function (lx, ly) { return { x: (lx - SHAFT_X) / TS, y: (ly + camY) / TS }; }
    };
  };
})();

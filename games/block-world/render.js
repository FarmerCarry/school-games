/* Block World — TNT Mine Dash (عالم المكعبات)
 * High-craft 44px stylized voxel Canvas2D renderer: layered sunny sky & mountain horizon,
 * wooden mine-shaft arch & lantern, glowing runic escape portal, multi-variant textured
 * beveled tiles & sparkling ores, pre-baked cavern walls, headlamp beam, and juicy FX! */
(function () {
  'use strict';
  var BW = window.BW;
  var TS = BW.TS, T = BW.T, BLOCKS = BW.BLOCKS;

  BW.createRenderer = function (canvas, ctx) {
    var VW = 1280, VH = 720;
    var camX = 32 * TS - VW / 2, camY = 9 * TS - VH / 2;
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

    // Pre-bake 3 subtle texture variants per solid tile at 44x44 (opaque offscreen canvases + top-lit variants).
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

          if (b.id === T.DIRT || b.id === T.GRASS) {
            for (var p = 0; p < 7; p++) {
              g.fillStyle = p % 2 === 0 ? 'rgba(255,220,175,0.14)' : 'rgba(38,20,10,0.22)';
              var px = 5 + Math.floor(nextR() * (TS - 16));
              var py = (b.top ? 15 : 5) + Math.floor(nextR() * (TS - (b.top ? 22 : 14)));
              var pw = 5 + Math.floor(nextR() * 8);
              var ph = 3 + Math.floor(nextR() * 4);
              g.fillRect(px, py, pw, ph);
            }
          } else if (b.id === T.BRICK) {
            g.fillStyle = 'rgba(65,35,6,0.42)';
            g.fillRect(0, 21, TS, 3);
            g.fillRect(v % 2 === 0 ? 20 : 14, 0, 3, 21);
            g.fillRect(v % 2 === 0 ? 34 : 28, 24, 3, 20);
            g.fillStyle = 'rgba(255,244,180,0.34)';
            g.fillRect(3, 3, TS - 6, 4);
            g.fillRect(3, 25, TS - 6, 3);
          } else if (b.id === T.CRYSTAL_BLK) {
            g.fillStyle = 'rgba(220,255,255,0.28)';
            g.beginPath(); g.moveTo(4, 4); g.lineTo(28, 4); g.lineTo(14, 24); g.lineTo(4, 18); g.closePath(); g.fill();
            g.fillStyle = 'rgba(10,70,92,0.28)';
            g.beginPath(); g.moveTo(40, 40); g.lineTo(16, 40); g.lineTo(28, 20); g.lineTo(40, 26); g.closePath(); g.fill();
            g.fillStyle = 'rgba(255,255,255,0.68)';
            g.fillRect(8, 8, 6, 3); g.fillRect(28, 16, 4, 4);
          } else if (!b.tnt) {
            for (var s = 0; s < 5; s++) {
              g.fillStyle = s % 2 === 0 ? 'rgba(255,255,255,0.09)' : 'rgba(12,14,28,0.24)';
              var sx = 4 + Math.floor(nextR() * (TS - 18));
              var sy = 5 + Math.floor(nextR() * (TS - 15));
              g.fillRect(sx, sy, 8 + Math.floor(nextR() * 10), 4 + Math.floor(nextR() * 4));
            }
          }

          g.fillStyle = b.hi || 'rgba(255,255,255,0.22)';
          g.globalAlpha = 0.55;
          g.fillRect(2, 2, TS - 4, 4);
          g.fillRect(2, 2, 3, TS - 4);
          g.globalAlpha = 1;
          g.fillStyle = 'rgba(16,12,34,0.34)';
          g.fillRect(2, TS - 5, TS - 4, 4);
          g.fillRect(TS - 4, 2, 3, TS - 4);

          if (b.top) {
            g.fillStyle = b.top;
            g.fillRect(0, 0, TS, 12);
            g.fillStyle = b.hi;
            g.fillRect(0, 0, TS, 5);
            g.fillStyle = '#258f38';
            var drips = v === 0 ? [4, 15, 28, 37] : v === 1 ? [2, 13, 24, 35] : [6, 18, 30];
            for (var di = 0; di < drips.length; di++) {
              var dh = 4 + ((di + v) % 3) * 3;
              g.fillRect(drips[di], 11, 6, dh);
            }
            if (v === 2) {
              g.fillStyle = '#fff59d';
              g.fillRect(14, 3, 4, 4);
            }
          }

          if (b.ore) {
            var spots = v === 0
              ? [[10, 11, 10, 9], [25, 22, 11, 10], [11, 29, 8, 7]]
              : v === 1
                ? [[24, 9, 11, 10], [9, 21, 10, 10], [26, 30, 8, 7]]
                : [[12, 10, 9, 9], [28, 15, 9, 9], [18, 26, 11, 10]];
            for (var oi = 0; oi < spots.length; oi++) {
              var sp = spots[oi];
              g.fillStyle = 'rgba(18,14,38,0.6)';
              g.fillRect(sp[0] - 2, sp[1] - 1, sp[2] + 4, sp[3] + 3);
              g.fillStyle = b.ore;
              g.fillRect(sp[0], sp[1], sp[2], sp[3]);
              g.fillStyle = b.shine || '#fff';
              g.fillRect(sp[0] + 1, sp[1] + 1, Math.max(3, Math.floor(sp[2] * 0.42)), Math.max(3, Math.floor(sp[3] * 0.38)));
            }
          }

          if (b.tnt) {
            g.fillStyle = '#991b22';
            g.fillRect(2, 2, TS - 4, TS - 4);
            for (var pl = 0; pl < 4; pl++) {
              g.fillStyle = pl % 2 === 0 ? '#ef3e4a' : '#d92638';
              g.fillRect(4 + pl * 9, 4, 8, TS - 8);
            }
            g.fillStyle = '#5c2d16';
            g.fillRect(2, 2, TS - 4, 7);
            g.fillRect(2, TS - 9, TS - 4, 7);
            g.fillStyle = '#ffd238';
            g.fillRect(5, 4, 3, 3); g.fillRect(TS - 8, 4, 3, 3);
            g.fillRect(5, TS - 7, 3, 3); g.fillRect(TS - 8, TS - 7, 3, 3);
            g.fillStyle = '#fff9ec';
            g.fillRect(3, 14, TS - 6, 16);
            g.fillStyle = '#1b1640';
            g.font = '800 13px Fredoka, sans-serif';
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText('TNT', TS / 2, TS / 2 + 1);
          }

          g.strokeStyle = b.tnt || b.id === T.BRICK ? 'rgba(22,18,46,0.75)' : 'rgba(22,18,46,0.34)';
          g.lineWidth = b.tnt ? 2.5 : 1.5;
          g.strokeRect(0.75, 0.75, TS - 1.5, TS - 1.5);
          sprites[b.id].push(c);

          // Pre-baked sunlit top-edge variant for blocks facing open cavern air above (zero per-tile fillRect!)
          var lit = makeCanvas(TS, TS, true);
          lit.g.drawImage(c, 0, 0);
          lit.g.fillStyle = 'rgba(255,248,215,0.22)';
          lit.g.fillRect(2, 0, TS - 4, 3);
          spritesTop[b.id].push(lit.c);
        }
      }
    }
    bakeTiles();

    // Pre-baked opaque tiled cavern-wall canvases (VW + 88 x VH + 88), lazily baked once per depth zone!
    var CAVE_TILE = 88;
    var CAVE_THEMES = [
      { bg: '#2c1f24', brick: '#39282e', dark: '#21161a', speck: 'rgba(255,210,150,0.08)' },
      { bg: '#1a2040', brick: '#242d57', dark: '#121630', speck: 'rgba(110,240,255,0.11)' },
      { bg: '#231336', brick: '#331c4d', dark: '#170b26', speck: 'rgba(255,110,160,0.11)' }
    ];
    var caveWalls = [null, null, null];
    function getCaveWall(idx) {
      if (caveWalls[idx]) return caveWalls[idx];
      var th = CAVE_THEMES[idx];
      var cell = makeCanvas(CAVE_TILE, CAVE_TILE, true);
      var cg = cell.g;
      cg.fillStyle = th.bg;
      cg.fillRect(0, 0, CAVE_TILE, CAVE_TILE);
      var rects = [[4, 4, 38, 18], [46, 4, 38, 18], [0, 26, 20, 18], [24, 26, 40, 18], [68, 26, 20, 18], [6, 48, 36, 18], [46, 48, 36, 18], [0, 70, 28, 16], [32, 70, 34, 16], [70, 70, 18, 16]];
      for (var r = 0; r < rects.length; r++) {
        var rc = rects[r];
        cg.fillStyle = r % 3 === 0 ? th.dark : th.brick;
        cg.beginPath(); cg.roundRect(rc[0], rc[1], rc[2], rc[3], 4); cg.fill();
      }
      cg.fillStyle = th.speck;
      cg.fillRect(14, 10, 4, 4); cg.fillRect(58, 54, 4, 4); cg.fillRect(36, 32, 3, 3);

      var wallW = VW + CAVE_TILE;
      var wallH = VH + CAVE_TILE;
      var wall = makeCanvas(wallW, wallH, true);
      var wg = wall.g;
      for (var wy = 0; wy < wallH; wy += CAVE_TILE) {
        for (var wx = 0; wx < wallW; wx += CAVE_TILE) {
          wg.drawImage(cell.c, wx, wy);
        }
      }
      caveWalls[idx] = wall.c;
      return wall.c;
    }

    // Pre-baked glowing radial headlamp halo (128x128 smooth radial gradient, blitted at bounded 360x360)
    var glowCanvas = makeCanvas(128, 128, false).c;
    (function () {
      var gg = glowCanvas.getContext('2d');
      var gr = gg.createRadialGradient(64, 64, 5, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,248,205,0.34)');
      gr.addColorStop(0.45, 'rgba(255,215,130,0.14)');
      gr.addColorStop(1, 'rgba(255,200,100,0)');
      gg.fillStyle = gr;
      gg.fillRect(0, 0, 128, 128);
    })();

    // Pre-baked cloud sprite
    var cloudSprite = (function () {
      var cv = makeCanvas(116, 48, false);
      var g = cv.g;
      g.translate(58, 22);
      g.fillStyle = 'rgba(180,228,255,0.75)';
      g.beginPath(); g.roundRect(-54, 4, 108, 22, 11); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.95)';
      g.beginPath();
      g.roundRect(-52, -2, 104, 22, 11);
      g.roundRect(-34, -18, 44, 24, 12);
      g.roundRect(2, -12, 34, 20, 10);
      g.fill();
      return cv.c;
    })();

    // Pre-baked sun rays & core sprites (replaces 8 per-frame save/rotate/fill loops!)
    var sunRaysSprite = (function () {
      var cv = makeCanvas(124, 124, false);
      var g = cv.g;
      g.translate(62, 62);
      g.fillStyle = 'rgba(255,244,160,0.22)';
      for (var ri = 0; ri < 8; ri++) {
        g.save();
        g.rotate((ri * Math.PI) / 4);
        g.beginPath(); g.moveTo(-8, -32); g.lineTo(8, -32); g.lineTo(0, -58); g.closePath(); g.fill();
        g.restore();
      }
      return cv.c;
    })();
    var sunDiskSprite = (function () {
      var cv = makeCanvas(96, 96, false);
      var g = cv.g;
      g.translate(48, 48);
      g.fillStyle = 'rgba(255,235,120,0.26)';
      g.beginPath(); g.arc(0, 0, 44, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#ffe14d';
      g.beginPath(); g.arc(0, 0, 29, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#fff9c4';
      g.beginPath(); g.arc(-6, -6, 13, 0, Math.PI * 2); g.fill();
      return cv.c;
    })();

    // Pre-baked wooden mine-shaft arch & ladder (only hanging lantern sways live)
    var shaftSprite = (function () {
      var span = 3 * TS; // rightX - leftX = 3 * TS
      var cv = makeCanvas(span + 44, 6 * TS + 62, false);
      var g = cv.g;
      var oxS = 22, topY = 60;
      g.strokeStyle = '#1b1640';
      g.lineWidth = 3;
      g.fillStyle = '#7a4924';
      g.fillRect(oxS - 10, topY - 46, 12, 48);
      g.strokeRect(oxS - 10, topY - 46, 12, 48);
      g.fillRect(oxS + span - 2, topY - 46, 12, 48);
      g.strokeRect(oxS + span - 2, topY - 46, 12, 48);
      g.fillStyle = '#995e30';
      g.beginPath(); g.roundRect(oxS - 18, topY - 56, span + 36, 15, 5); g.fill(); g.stroke();
      var ladX = oxS + 8;
      g.fillStyle = 'rgba(138,85,42,0.72)';
      g.fillRect(ladX, topY, 5, 6 * TS);
      g.fillRect(ladX + 20, topY, 5, 6 * TS);
      for (var ry = topY + 10; ry < topY + 6 * TS; ry += 18) {
        g.fillRect(ladX + 4, ry, 17, 4);
      }
      return cv.c;
    })();

    // Pre-baked static miner sprites (left & right facing, eliminating per-frame roundRect array radii!)
    var minerSprites = [0, 1].map(function (idx) {
      var face = idx === 1 ? 1 : -1;
      var cv = makeCanvas(56, 64, false);
      var g = cv.g;
      g.translate(28, 36);
      g.strokeStyle = '#1b1640';
      g.lineWidth = 3;
      // Metallic Jetpack canister on back
      g.fillStyle = '#ff9f1c';
      g.beginPath(); g.roundRect(-face * 17 - 5, -9, 11, 21, 5); g.fill(); g.stroke();
      g.fillStyle = '#ffe082';
      g.fillRect(-face * 17 - 3, -6, 3, 12);
      // Body + bright overalls strap
      g.fillStyle = '#1ecbe1';
      g.beginPath(); g.roundRect(-12, -4, 24, 22, 6); g.fill(); g.stroke();
      g.fillStyle = '#ffd238';
      g.fillRect(-10, 8, 20, 4);
      // Head + Cheery Mining Helmet + Glowing Headlamp
      g.fillStyle = '#f8caa2';
      g.beginPath(); g.roundRect(-14, -24, 28, 22, 7); g.fill(); g.stroke();
      g.fillStyle = '#ffd238';
      g.beginPath(); g.roundRect(-16, -29, 32, 12, [7, 7, 3, 3]); g.fill(); g.stroke();
      g.fillStyle = '#fff9c4';
      g.beginPath(); g.roundRect(face > 0 ? 7 : -16, -26, 9, 7, 3); g.fill(); g.stroke();
      // Expressive eye + rosy cheek
      g.fillStyle = '#1b1640';
      g.fillRect(face > 0 ? 4 : -9, -15, 5, 6);
      g.fillStyle = '#fff';
      g.fillRect(face > 0 ? 6 : -7, -14, 2, 2);
      g.fillStyle = 'rgba(255,110,130,0.45)';
      g.fillRect(face > 0 ? 0 : -5, -9, 4, 3);
      return cv.c;
    });

    // Pre-baked portal arch sprites (inactive & active, eliminating roundRect arrays & strokeText!)
    var portalSprites = [null, null];
    function getPortalSprite(active) {
      var idx = active ? 1 : 0;
      if (portalSprites[idx]) return portalSprites[idx];
      var cv = makeCanvas(104, 124, false);
      var g = cv.g;
      g.translate(52, 68);
      g.fillStyle = '#5d6485';
      g.strokeStyle = '#1b1640'; g.lineWidth = 3.5;
      g.beginPath(); g.roundRect(-36, 34, 72, 13, 5); g.fill(); g.stroke();
      g.fillStyle = active ? '#1fc488' : '#4e567d';
      g.beginPath(); g.roundRect(-29, -30, 58, 68, [26, 26, 6, 6]); g.fill(); g.stroke();
      g.strokeStyle = active ? '#b5ffe2' : '#ffd238';
      g.lineWidth = 2.5;
      g.beginPath(); g.roundRect(-23, -24, 46, 56, [20, 20, 4, 4]); g.stroke();
      g.fillStyle = active ? '#8affdc' : '#2a2f52';
      g.beginPath(); g.roundRect(-17, -18, 34, 48, [15, 15, 3, 3]); g.fill();
      if (active) {
        g.direction = 'rtl';
        g.fillStyle = '#fff';
        g.strokeStyle = '#1b1640'; g.lineWidth = 4;
        g.font = '800 18px Fredoka, sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'alphabetic';
        g.strokeText('✨ خروج!', 0, -45);
        g.fillText('✨ خروج!', 0, -45);
      }
      portalSprites[idx] = cv.c;
      return cv.c;
    }

    // Pre-baked iconic relic sprites (Crown, Crystal Diamond, Ruby Star)
    var relicSprites = [0, 1, 2].map(function (id) {
      var cv = makeCanvas(56, 56, false);
      var g = cv.g;
      g.translate(28, 28);
      g.strokeStyle = '#1b1640';
      g.lineWidth = 3.2;
      if (id === 0) {
        g.fillStyle = '#ffd633';
        g.beginPath();
        g.moveTo(-18, 12); g.lineTo(-20, -10); g.lineTo(-8, 0); g.lineTo(0, -16);
        g.lineTo(8, 0); g.lineTo(20, -10); g.lineTo(18, 12); g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = '#ff3b73';
        g.beginPath(); g.arc(0, 4, 4.5, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#fff9c4';
        g.fillRect(-14, 7, 28, 3);
      } else if (id === 1) {
        g.fillStyle = '#38f6ee';
        g.beginPath();
        g.moveTo(0, -21); g.lineTo(18, -4); g.lineTo(0, 21); g.lineTo(-18, -4); g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = '#c8ffff';
        g.beginPath(); g.moveTo(0, -18); g.lineTo(9, -4); g.lineTo(0, 2); g.lineTo(-9, -4); g.closePath(); g.fill();
      } else {
        g.fillStyle = '#ff5286';
        g.beginPath();
        for (var k = 0; k < 10; k++) {
          var a = -Math.PI / 2 + (k * Math.PI) / 5;
          var r = k % 2 === 0 ? 21 : 9.5;
          var sx = Math.cos(a) * r, sy = Math.sin(a) * r;
          if (k === 0) g.moveTo(sx, sy); else g.lineTo(sx, sy);
        }
        g.closePath();
        g.fill(); g.stroke();
        g.fillStyle = '#ffe5f0';
        g.beginPath(); g.arc(-4, -4, 4.5, 0, Math.PI * 2); g.fill();
      }
      return cv.c;
    });

    // Pre-baked cached gem, slime, active-TNT, and stroked text label sprites (zero per-frame roundRect/strokeText!)
    var gemCache = Object.create(null);
    function getGemSprite(col) {
      if (gemCache[col]) return gemCache[col];
      var cv = makeCanvas(24, 28, false);
      var g = cv.g;
      g.translate(12, 14);
      g.fillStyle = col;
      g.strokeStyle = '#1b1640';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(0, -11); g.lineTo(9, 0); g.lineTo(0, 11); g.lineTo(-9, 0); g.closePath();
      g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.fillRect(-3, -5, 3, 4);
      gemCache[col] = cv.c;
      return cv.c;
    }

    var slimeCache = Object.create(null);
    function getSlimeSprite(col) {
      if (slimeCache[col]) return slimeCache[col];
      var cv = makeCanvas(44, 40, false);
      var g = cv.g;
      g.translate(22, 22);
      g.fillStyle = col;
      g.strokeStyle = '#1b1640'; g.lineWidth = 3;
      g.beginPath(); g.roundRect(-18, -16, 36, 30, 12); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath(); g.roundRect(-13, -12, 14, 6, 3); g.fill();
      g.fillStyle = '#fff';
      g.fillRect(-10, -6, 7, 8); g.fillRect(3, -6, 7, 8);
      g.fillStyle = '#1b1640';
      g.fillRect(-8, -4, 4, 5); g.fillRect(5, -4, 4, 5);
      slimeCache[col] = cv.c;
      return cv.c;
    }

    var tntBombSprites = [0, 1].map(function (flash) {
      var cv = makeCanvas(44, 44, false);
      var g = cv.g;
      g.translate(22, 22);
      g.fillStyle = flash ? '#fff2a8' : '#e63946';
      g.strokeStyle = '#1b1640'; g.lineWidth = 3.5;
      g.beginPath(); g.roundRect(-18, -18, 36, 36, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff';
      g.fillRect(-16, -6, 32, 12);
      g.fillStyle = '#1b1640';
      g.font = '800 12px Fredoka, sans-serif';
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('TNT', 0, 1);
      return cv.c;
    });

    // Bounded text-label sprite cache (eliminates per-frame strokeText in hot loops!)
    var textCache = new Map();
    var measureCtx = makeCanvas(1, 1, false).g;
    function getTextSprite(text, size, col, lw) {
      var key = text + '|' + size + '|' + col;
      var hit = textCache.get(key);
      if (hit) return hit;
      var font = '700 ' + size + 'px Fredoka, sans-serif';
      measureCtx.font = font;
      var tw = Math.ceil(measureCtx.measureText(text).width) + lw * 2 + 12;
      var th = Math.ceil(size * 1.45) + lw * 2;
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
      document.fonts.ready.then(function () {
        textCache.clear();
        portalSprites[0] = portalSprites[1] = null;
      });
    }

    var skyGrad = ctx.createLinearGradient(0, 0, 0, 240);
    skyGrad.addColorStop(0, '#278eff');
    skyGrad.addColorStop(0.58, '#68d5ff');
    skyGrad.addColorStop(1, '#d2f7ff');

    function addRing(wx, wy, maxR, col) {
      rings.push({ x: wx, y: wy, r: 0.3, maxR: maxR, life: 0.36, max: 0.36, col: col || '#ffae33' });
    }
    function addFloat(wx, wy, text, col) {
      floats.push({ x: wx, y: wy, text: text, col: col || '#ffe853', life: 0.85, max: 0.85 });
      if (floats.length > 24) floats.shift();
    }
    function updateFx(dt) {
      for (var i = rings.length - 1; i >= 0; i--) {
        var r = rings[i];
        r.life -= dt;
        if (r.life <= 0) rings.splice(i, 1);
        else r.r = r.maxR * (1 - r.life / r.max);
      }
      for (var j = floats.length - 1; j >= 0; j--) {
        var f = floats[j];
        f.life -= dt;
        f.y -= dt * 1.4;
        if (f.life <= 0) floats.splice(j, 1);
      }
    }
    function clearFx() { rings.length = 0; floats.length = 0; }
    function hasFx() { return rings.length > 0 || floats.length > 0; }

    function drawCloud(x, y, s) {
      var cw = Math.round(116 * s), ch = Math.round(48 * s);
      ctx.drawImage(cloudSprite, Math.round(x - cw * 0.5), Math.round(y - 22 * s), cw, ch);
    }

    function drawSky(ox, oy, surfPx, t) {
      var skyH = Math.min(VH, surfPx + 4);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, VW, skyH);

      var sunX = Math.round(1005 - ox * 0.04);
      var sunY = Math.round(Math.min(skyH - 42, 62 - oy * 0.08));
      if (sunY > -40) {
        ctx.save();
        ctx.translate(sunX, sunY);
        ctx.rotate(t * 0.16);
        ctx.drawImage(sunRaysSprite, -62, -62);
        ctx.restore();
        ctx.drawImage(sunDiskSprite, sunX - 48, sunY - 48);
      }

      var drift = (t * 9) % (VW + 260);
      drawCloud(((170 - ox * 0.12 + drift * 0.45) % (VW + 220)) - 90, 62 - oy * 0.08, 0.92);
      drawCloud(((530 - ox * 0.14 + drift * 0.3) % (VW + 220)) - 90, 44 - oy * 0.08, 0.78);
      drawCloud(((850 - ox * 0.1 + drift * 0.38) % (VW + 220)) - 90, 56 - oy * 0.08, 0.85);

      ctx.fillStyle = '#5bb8e8';
      ctx.beginPath();
      ctx.moveTo(0, surfPx);
      var mOff = -(ox * 0.12) % 320;
      for (var mx = mOff - 320; mx < VW + 320; mx += 320) {
        ctx.lineTo(mx + 80, surfPx - 68);
        ctx.lineTo(mx + 160, surfPx - 24);
        ctx.lineTo(mx + 245, surfPx - 82);
        ctx.lineTo(mx + 320, surfPx);
      }
      ctx.lineTo(VW, surfPx);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#47b864';
      ctx.beginPath();
      ctx.moveTo(0, surfPx);
      var hOff = -(ox * 0.24) % 260;
      for (var hx = hOff - 260; hx < VW + 260; hx += 260) {
        ctx.quadraticCurveTo(hx + 65, surfPx - 42, hx + 130, surfPx - 14);
        ctx.quadraticCurveTo(hx + 195, surfPx - 36, hx + 260, surfPx);
      }
      ctx.lineTo(VW, surfPx);
      ctx.closePath();
      ctx.fill();

      var treeOff = -(ox * 0.35) % 220;
      ctx.fillStyle = '#5c3820';
      for (var tx = treeOff; tx < VW + 120; tx += 220) ctx.fillRect(tx - 4, surfPx - 14, 8, 14);
      ctx.fillStyle = '#257d46';
      ctx.beginPath();
      for (var tx2 = treeOff; tx2 < VW + 120; tx2 += 220) {
        ctx.moveTo(tx2 - 16, surfPx - 12); ctx.lineTo(tx2, surfPx - 42); ctx.lineTo(tx2 + 16, surfPx - 12); ctx.closePath();
      }
      ctx.fill();
      ctx.fillStyle = '#33a35a';
      ctx.beginPath();
      for (var tx3 = treeOff; tx3 < VW + 120; tx3 += 220) {
        ctx.moveTo(tx3 - 12, surfPx - 24); ctx.lineTo(tx3, surfPx - 48); ctx.lineTo(tx3 + 12, surfPx - 24); ctx.closePath();
      }
      ctx.fill();
    }

    function drawMineShaftDecor(world, t) {
      var sx = Math.floor(world.W / 2);
      var leftX = (sx - 1) * TS;
      var topY = 4 * TS;
      ctx.drawImage(shaftSprite, leftX - 22, topY - 60);

      var sway = Math.sin(t * 2.5) * 2;
      var lx = leftX + 12 + sway, ly = topY - 30;
      ctx.fillStyle = 'rgba(255,220,100,0.28)';
      ctx.beginPath(); ctx.arc(lx, ly + 4, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd633';
      ctx.strokeStyle = '#1b1640';
      ctx.lineWidth = 3;
      ctx.fillRect(lx - 5, ly - 3, 10, 12);
      ctx.strokeRect(lx - 5, ly - 3, 10, 12);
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

      var targetCamX, targetCamY;
      if (opts.titleMode) {
        targetCamX = BW.clamp(32.5 * TS - VW / 2, 0, world.W * TS - VW);
        targetCamY = 20;
      } else {
        targetCamX = BW.clamp(p.x * TS - VW / 2, 0, world.W * TS - VW);
        targetCamY = BW.clamp(p.y * TS - VH / 2, 0, world.H * TS - VH);
      }

      if (opts.snap) { camX = targetCamX; camY = targetCamY; }
      else {
        var k = 1 - Math.exp(-dt * 10);
        camX += (targetCamX - camX) * k;
        camY += (targetCamY - camY) * k;
      }

      var ox = Math.round(camX - shake.x);
      var oy = Math.round(camY - shake.y);

      // 1. Rich layered sky + distant mountains + trees
      var surfPx = 4 * TS - oy;
      if (surfPx > 0) drawSky(ox, oy, surfPx, t);

      // 2. Pre-baked opaque cavern wall backdrop (single integer-aligned drawImage, zero clip/pattern!)
      var caveTop = Math.max(0, surfPx);
      if (caveTop < VH) {
        var depthFrac = BW.clamp(p.y / world.H, 0, 1);
        var patIdx = depthFrac > 0.65 ? 2 : depthFrac > 0.35 ? 1 : 0;
        var caveH = VH - caveTop;
        var csx = ((ox % CAVE_TILE) + CAVE_TILE) % CAVE_TILE;
        var csy = (((oy + caveTop) % CAVE_TILE) + CAVE_TILE) % CAVE_TILE;
        ctx.drawImage(getCaveWall(patIdx), csx, csy, VW, caveH, 0, caveTop, VW, caveH);
      }

      ctx.save();
      ctx.translate(-ox, -oy);

      // Surface mine-shaft wooden arch & ladder (only if in viewport)
      if (oy < 10 * TS + 40) drawMineShaftDecor(world, t);

      // 3. Visible pre-baked opaque voxel tiles!
      var W = world.W, tiles = world.tiles, dmgArr = world.dmg;
      var x0 = Math.max(0, Math.floor(ox / TS));
      var x1 = Math.min(W - 1, Math.ceil((ox + VW) / TS));
      var y0 = Math.max(0, Math.floor(oy / TS));
      var y1 = Math.min(world.H - 1, Math.ceil((oy + VH) / TS));

      for (var y = y0; y <= y1; y++) {
        var rowOff = y * W;
        var prevRowOff = (y - 1) * W;
        var pyTile = y * TS;
        var checkAirAbove = y > 4;
        for (var x = x0; x <= x1; x++) {
          var cellIdx = rowOff + x;
          var id = tiles[cellIdx];
          if (id === T.AIR) continue;
          var lit = checkAirAbove && tiles[prevRowOff + x] === T.AIR;
          var list = lit ? spritesTop[id] : sprites[id];
          if (list) {
            var sp = list.length > 1 ? list[tileHash(x, y) % list.length] : list[0];
            var pxTile = x * TS;
            ctx.drawImage(sp, pxTile, pyTile);
            if (id === T.GOLD || id === T.DIAMOND || id === T.RUBY) {
              var tw = Math.sin(t * 4.2 + x * 1.7 + y * 2.3);
              if (tw > 0.86) {
                var gx = pxTile + 12 + ((x * 7 + y * 3) % 20);
                var gy = pyTile + 12 + ((x * 5 + y * 11) % 20);
                ctx.fillStyle = '#ffffff';
                ctx.fillRect(gx - 3, gy - 1, 7, 2);
                ctx.fillRect(gx - 1, gy - 3, 2, 7);
              }
            }
          }
          var dmg = dmgArr[cellIdx];
          if (dmg > 0.04) {
            ctx.strokeStyle = '#1b1640';
            ctx.lineWidth = 3;
            var dpx = x * TS;
            ctx.beginPath();
            ctx.moveTo(dpx + 10, pyTile + 10);
            ctx.lineTo(dpx + 22, pyTile + 22);
            if (dmg > 0.35) { ctx.lineTo(dpx + 34, pyTile + 14); ctx.moveTo(dpx + 22, pyTile + 22); ctx.lineTo(dpx + 14, pyTile + 36); }
            if (dmg > 0.65) { ctx.moveTo(dpx + 22, pyTile + 22); ctx.lineTo(dpx + 36, pyTile + 34); }
            ctx.stroke();
          }
        }
      }

      // Cute surface grass tufts along grass surface (y=4)
      if (y0 <= 4 && y1 >= 3) {
        var row4 = 4 * W, row3 = 3 * W, by = 4 * TS;
        for (var gx2 = x0; gx2 <= x1; gx2++) {
          if (tiles[row4 + gx2] !== T.GRASS || tiles[row3 + gx2] !== T.AIR) continue;
          var h = tileHash(gx2, 4);
          if (h % 3 !== 0) continue;
          var bx = gx2 * TS + 8 + (h % 20);
          ctx.fillStyle = '#3ed654';
          ctx.fillRect(bx, by - 6, 3, 6);
          ctx.fillRect(bx + 5, by - 9, 3, 9);
          ctx.fillRect(bx + 10, by - 5, 3, 5);
          if (h % 9 === 0) {
            ctx.fillStyle = h % 2 === 0 ? '#ff7eb6' : '#ffe457';
            ctx.fillRect(bx + 4, by - 12, 5, 4);
          }
        }
      }

      // 4. Glowing Stylized Runic Escape Portals (pre-baked arch + text!)
      for (var pi = 0; pi < world.portals.length; pi++) {
        var pt = world.portals[pi];
        var ppx = Math.round(pt.x * TS), ppy = Math.round(pt.y * TS);
        var pulse = 1 + Math.sin(t * 6) * 0.08;
        ctx.fillStyle = pt.active ? 'rgba(64,245,168,0.34)' : 'rgba(130,170,255,0.22)';
        ctx.beginPath(); ctx.arc(ppx, ppy + 6, (pt.active ? 58 : 40) * pulse, 0, Math.PI * 2); ctx.fill();
        ctx.drawImage(getPortalSprite(pt.active), ppx - 52, ppy - 68);
        ctx.strokeStyle = pt.active ? '#ffffff' : 'rgba(120,210,255,0.5)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(ppx, ppy + 6, 9 + Math.sin(t * 7) * 2, t * 3, t * 3 + Math.PI * 1.4);
        ctx.stroke();
        ctx.strokeStyle = '#1b1640'; ctx.lineWidth = 2;
        for (var rk = 0; rk < 3; rk++) {
          ctx.fillStyle = world.relicsGot > rk ? '#ffd633' : '#262b47';
          ctx.beginPath(); ctx.arc(ppx + (rk - 1) * 14, ppy - 30, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        }
      }

      // 5. The 3 Glowing Iconic Relics (pre-baked sprites!)
      for (var ri = 0; ri < world.relics.length; ri++) {
        var rel = world.relics[ri];
        if (rel.got) continue;
        var rx = Math.round(rel.x * TS), ry = Math.round(rel.y * TS + Math.sin(t * 5 + ri) * 6);
        ctx.fillStyle = rel.glow;
        ctx.globalAlpha = 0.28 + Math.sin(t * 6 + ri) * 0.1;
        ctx.beginPath(); ctx.arc(rx, ry, 42, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 0.16;
        ctx.beginPath(); ctx.arc(rx, ry, 56, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.drawImage(relicSprites[rel.id] || relicSprites[0], rx - 28, ry - 28);
        ctx.fillStyle = '#fff';
        for (var sp2 = 0; sp2 < 2; sp2++) {
          var ang2 = (t + ri) * 3.2 + sp2 * Math.PI;
          ctx.beginPath(); ctx.arc(rx + Math.cos(ang2) * 26, ry + Math.sin(ang2) * 18, 3.2, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 6. Magnetized Sparkling Gems (pre-baked sprites!)
      for (var di = 0; di < world.drops.length; di++) {
        var d = world.drops[di];
        var dx = Math.round(d.x * TS), dy = Math.round(d.y * TS + Math.sin(t * 8 + d.id) * 3);
        ctx.drawImage(getGemSprite(d.col), dx - 12, dy - 14);
      }

      // 7. Bouncy Crystal Slimes (pre-baked sprites!)
      for (var si = 0; si < world.slimes.length; si++) {
        var sl = world.slimes[si];
        if (!sl.alive) continue;
        var slx = sl.x * TS, sly = sl.y * TS;
        var sq = sl.vy < -1 ? 1.15 : 0.94;
        var sw = Math.round(44 * (2 - sq)), sh = Math.round(40 * sq);
        ctx.drawImage(getSlimeSprite(sl.col), Math.round(slx - sw * 0.5), Math.round(sly - 22 * sq), sw, sh);
      }

      // 8. Active Flashing TNT Bombs with Fuse Ring (pre-baked TNT sprites!)
      for (var ti = 0; ti < world.tnts.length; ti++) {
        var b = world.tnts[ti];
        var bx2 = b.x * TS, by2 = b.y * TS;
        var frac = BW.clamp(b.fuse / b.maxFuse, 0, 1);
        var flash = Math.floor(t * 18) % 2 === 0 ? 1 : 0;
        var sc = 1 + (1 - frac) * 0.25;
        ctx.strokeStyle = 'rgba(255,100,60,0.48)';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(bx2, by2, b.radius * TS * (0.4 + 0.6 * (1 - frac)), 0, Math.PI * 2); ctx.stroke();
        var tsz = Math.round(44 * sc);
        ctx.drawImage(tntBombSprites[flash], Math.round(bx2 - tsz * 0.5), Math.round(by2 - tsz * 0.5), tsz, tsz);
      }

      // 9. Warm Headlamp Glow + Directional Light Cone + Cute Chunky Jetpack Miner!
      var px = Math.round(p.x * TS), py = Math.round(p.y * TS);
      ctx.drawImage(glowCanvas, px - 180, py - 180, 360, 360);
      ctx.fillStyle = 'rgba(255,248,196,0.12)';
      ctx.beginPath();
      var lx0 = px + p.face * 12, ly0 = py - 20;
      ctx.moveTo(lx0, ly0 - 4); ctx.lineTo(lx0 + p.face * 128, ly0 - 36); ctx.lineTo(lx0 + p.face * 128, ly0 + 36); ctx.lineTo(lx0, ly0 + 6);
      ctx.closePath(); ctx.fill();

      var blink = p.invuln > 0 && Math.floor(t * 16) % 2 === 0;
      if (!blink) {
        if (p.ground) {
          ctx.fillStyle = 'rgba(12,10,28,0.34)';
          ctx.beginPath(); ctx.ellipse(px, py + 19, 15, 4, 0, 0, Math.PI * 2); ctx.fill();
        }
        if (p.jetting || opts.titleMode) {
          var fl = 14 + Math.sin(t * 42) * 6;
          var fx0 = px - p.face * 14;
          ctx.fillStyle = '#ff6b2b';
          ctx.beginPath(); ctx.moveTo(fx0 - 7, py + 10); ctx.lineTo(fx0 + 7, py + 10); ctx.lineTo(fx0, py + 16 + fl); ctx.closePath(); ctx.fill();
          ctx.fillStyle = '#fff380';
          ctx.beginPath(); ctx.moveTo(fx0 - 3.5, py + 10); ctx.lineTo(fx0 + 3.5, py + 10); ctx.lineTo(fx0, py + 12 + fl * 0.62); ctx.closePath(); ctx.fill();
        }
        ctx.drawImage(minerSprites[p.face > 0 ? 1 : 0], px - 28, py - 36);

        // Spinning Spiral Auto-Drill Cone!
        var jiggle = p.drilling ? Math.sin(p.drillAnim) * 3 : 0;
        var drx = px + p.face * 15 + jiggle, dry = py + 4;
        ctx.fillStyle = '#38f6ee';
        ctx.strokeStyle = '#1b1640'; ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(drx, dry - 9); ctx.lineTo(drx + p.face * 20, dry); ctx.lineTo(drx, dry + 9); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(drx + p.face * 5, dry - 5); ctx.lineTo(drx + p.face * 9, dry + 4); ctx.stroke();
      }

      // 10. TNT Shockwave Rings, Particles & Cached Floating Score Popups
      for (var rIdx = 0; rIdx < rings.length; rIdx++) {
        var rg = rings[rIdx];
        ctx.globalAlpha = BW.clamp(rg.life / rg.max, 0, 1);
        ctx.strokeStyle = rg.col;
        ctx.lineWidth = 8 * (rg.life / rg.max);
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

      // 11. Screen-Space Bright Directional Edge Arrow pointing to nearest Relic or Escape Portal!
      if (!opts.hideArrows) {
        var target = BW.activeTarget(world);
        if (target) {
          var sxT = target.x * TS - ox, syT = target.y * TS - oy;
          var onScreen = sxT > 56 && sxT < VW - 56 && syT > 84 && syT < VH - 84;
          if (!onScreen) {
            var ang = Math.atan2(syT - VH / 2, sxT - VW / 2);
            var ex = BW.clamp(VW / 2 + Math.cos(ang) * 560, 74, VW - 74);
            var ey = BW.clamp(VH / 2 + Math.sin(ang) * 280, 108, VH - 96);
            var bounce = Math.sin(t * 7) * 5;
            var ax = Math.round(ex + Math.cos(ang) * bounce);
            var ay = Math.round(ey + Math.sin(ang) * bounce);
            ctx.fillStyle = target.col;
            ctx.strokeStyle = '#1b1640';
            ctx.lineWidth = 4;
            ctx.beginPath(); ctx.arc(ax, ay, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
            ctx.save();
            ctx.translate(ax, ay);
            ctx.rotate(ang);
            ctx.fillStyle = '#1b1640';
            ctx.beginPath(); ctx.moveTo(15, 0); ctx.lineTo(-6, -11); ctx.lineTo(-6, 11); ctx.closePath(); ctx.fill();
            ctx.restore();
            var label = target.kind === 'portal' ? 'خروج ' + target.dist + 'م' : target.dist + 'م';
            var lspr = getTextSprite(label, 17, '#ffffff', 4);
            ctx.drawImage(lspr, Math.round(ax - lspr.width * 0.5), Math.round(ay + 46 - lspr.height * 0.5));
          }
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
      screenToWorld: function (lx, ly) { return { x: (lx + camX) / TS, y: (ly + camY) / TS }; }
    };
  };
})();

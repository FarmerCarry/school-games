/*
 * Penalty Cup («كأس الترجيح») — 2.5D Bold-Inked Cartoon Canvas Renderer
 * Classic script IIFE exposing window.PenaltyCupRenderer = { create }.
 * 1280x720 logical via Kit.fit + lazily pre-baked offscreen stadium backdrops (zero per-frame GC).
 */
(function () {
  'use strict';

  var W = window;
  var M = Math, PI = M.PI, TAU = PI * 2;
  var sin = M.sin, cos = M.cos, abs = M.abs, min = M.min, max = M.max, sqrt = M.sqrt, exp = M.exp, atan2 = M.atan2;

  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function damp(a, b, lambda, dt) { return lerp(a, b, 1 - exp(-lambda * dt)); }

  var LW = 1280, LH = 720;
  var INK = '#141b3d';

  // Locked Goal Screen Bounds
  var STRIKE_GOAL = { x0: 310, x1: 970, cx: 640, hw: 330, y0: 148, y1: 418, h: 270, spotX: 640, spotY: 622 };
  var KEEP_GOAL   = { x0: 128, x1: 1152, cx: 640, hw: 512, y0: 66, y1: 618, h: 552, spotX: 640, spotY: 392 };

  var ZONES = [
    { gx: -0.78, gy: 0.78 }, { gx: 0, gy: 0.78 }, { gx: 0.78, gy: 0.78 },
    { gx: -0.78, gy: 0.24 }, { gx: 0, gy: 0.24 }, { gx: 0.78, gy: 0.24 }
  ];

  var GLOVE_PALETTES = {
    classic: { palm: '#1dd1a1', back: '#10ac84', cuff: '#ffd32a', strap: '#ffffff', hi: '#a8ffef', accent: '#ffd32a', style: 'star' },
    tiger:   { palm: '#ff9f1a', back: '#ee5253', cuff: '#1e272e', strap: '#fff200', hi: '#ffeaa7', accent: '#1e272e', style: 'stripes' },
    cyber:   { palm: '#00f5d4', back: '#7b2cbf', cuff: '#f72585', strap: '#00f5d4', hi: '#ccfbf1', accent: '#f72585', style: 'cyber' },
    frost:   { palm: '#74d7ff', back: '#0abde3', cuff: '#ffffff', strap: '#38bdf8', hi: '#e0f7ff', accent: '#ffffff', style: 'frost' },
    lava:    { palm: '#ff5252', back: '#b33939', cuff: '#ff9f1a', strap: '#fffa65', hi: '#ffbe76', accent: '#fffa65', style: 'lava' },
    royal:   { palm: '#ffd32a', back: '#6c5ce7', cuff: '#fffbeb', strap: '#ffd32a', hi: '#fff9c4', accent: '#8b5cf6', style: 'crown' }
  };

  var MASCOT_META = {
    tiger:  { primary: '#ff9f1a', secondary: '#1e272e', accent: '#fff200', skin: '#ffc987', glove: '#00f5d4', cuff: '#ffd32a' },
    pirate: { primary: '#ef4444', secondary: '#0f172a', accent: '#ffd32a', skin: '#ffcca0', glove: '#ff9f1a', cuff: '#ffd32a' },
    ninja:  { primary: '#7c3aed', secondary: '#1e1b4b', accent: '#00f5d4', skin: '#ffd2ad', glove: '#00f5d4', cuff: '#7c3aed' },
    mech:   { primary: '#00bbf9', secondary: '#1e293b', accent: '#f72585', skin: '#cbd5e1', glove: '#f72585', cuff: '#00f5d4' },
    king:   { primary: '#ffd32a', secondary: '#7c2d12', accent: '#10b981', skin: '#ffd0a2', glove: '#10b981', cuff: '#ffd32a' }
  };

  var THEME_META = {
    school: {
      sky: ['#1677ff', '#48b8ff', '#c9f1ff', '#fff7d6'],
      grassA: '#26cc62', grassB: '#1db553', grassDeep: '#168f41',
      standA: '#2962ff', standB: '#1e3a8a', roof: '#f1f5f9', fascia: '#ffd32a',
      adA: '#1e3a8a', adB: '#ff5252', adIc: '#ffd32a',
      night: false, beamCol: 'rgba(255,248,196,0.18)'
    },
    harbor: {
      sky: ['#0984e3', '#38bdf8', '#b8f2ff', '#fef3c7'],
      grassA: '#25c868', grassB: '#1ba954', grassDeep: '#13823f',
      standA: '#b91c1c', standB: '#0f172a', roof: '#e2e8f0', fascia: '#f59e0b',
      adA: '#0f172a', adB: '#ef4444', adIc: '#ffd32a',
      night: false, beamCol: 'rgba(255,245,204,0.16)'
    },
    dojo: {
      sky: ['#2b1055', '#7c2d8f', '#f472b6', '#fde68a'],
      grassA: '#1eb964', grassB: '#169c51', grassDeep: '#10763d',
      standA: '#4c1d95', standB: '#1e1b4b', roof: '#312e81', fascia: '#00f5d4',
      adA: '#3b0764', adB: '#00d2d3', adIc: '#fef08a',
      night: false, beamCol: 'rgba(254,240,138,0.16)'
    },
    neon: {
      sky: ['#050517', '#130f40', '#2b1055', '#005f73'],
      grassA: '#10b981', grassB: '#0b9668', grassDeep: '#066d4a',
      standA: '#1b144a', standB: '#0b0a26', roof: '#312e81', fascia: '#00f5d4',
      adA: '#3c096c', adB: '#f72585', adIc: '#00f5d4',
      night: true, beamCol: 'rgba(0,245,212,0.16)'
    },
    final: {
      sky: ['#040b1f', '#0f204b', '#1d3557', '#2b4c7e'],
      grassA: '#22c55e', grassB: '#16a34a', grassDeep: '#127c38',
      standA: '#1e293b', standB: '#0f172a', roof: '#e2e8f0', fascia: '#fbbf24',
      adA: '#991b1b', adB: '#f59e0b', adIc: '#fef08a',
      night: true, beamCol: 'rgba(254,243,199,0.20)'
    }
  };

  var CONFETTI_COLS = ['#ff4757', '#ffd32a', '#2ed573', '#00f5d4', '#38bdf8', '#ff9f1a', '#a855f7', '#ffffff'];

  function makeOffscreen(w, h) {
    var c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function rRect(ctx, x, y, w, h, r) {
    if (W.Kit && W.Kit.art && W.Kit.art.round) {
      W.Kit.art.round(ctx, x, y, w, h, r);
      return;
    }
    r = max(0, min(r || 0, w * 0.5, h * 0.5));
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function fillStroke(ctx, fill, lw) {
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    ctx.strokeStyle = INK;
    ctx.lineWidth = lw || 3.5;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  function coordToZone(gx, gy) {
    var row = gy >= 0.5 ? 0 : 1;
    var col = gx < -0.34 ? 0 : (gx > 0.34 ? 2 : 1);
    return row * 3 + col;
  }

  function create(canvas, opts) {
    opts = opts || {};
    var Kit = W.Kit;
    if (!canvas || !Kit || !Kit.fit) return null;

    var fit = Kit.fit(canvas, LW, LH);
    var ctx = fit.ctx;
    if (!ctx) return null;

    /* ---------------------------------------------------- Pre-baked Glow & Shadow Stamps (Created ONCE) */
    function bakeRadialStamp(size, innerCol, midCol, outerCol) {
      var c = makeOffscreen(size, size);
      var g = c.getContext('2d');
      var h = size * 0.5;
      var gr = g.createRadialGradient(h, h, 1, h, h, h);
      gr.addColorStop(0, innerCol);
      gr.addColorStop(0.55, midCol);
      gr.addColorStop(1, outerCol);
      g.fillStyle = gr;
      g.fillRect(0, 0, size, size);
      return c;
    }

    var stamps = {
      shadow:  bakeRadialStamp(64, 'rgba(15,23,42,0.52)', 'rgba(15,23,42,0.28)', 'rgba(15,23,42,0)'),
      gold:    bakeRadialStamp(96, 'rgba(255,247,153,0.95)', 'rgba(255,211,42,0.45)', 'rgba(255,211,42,0)'),
      cyan:    bakeRadialStamp(96, 'rgba(224,255,252,0.92)', 'rgba(0,245,212,0.42)', 'rgba(0,245,212,0)'),
      emerald: bakeRadialStamp(96, 'rgba(167,243,208,0.90)', 'rgba(16,185,129,0.42)', 'rgba(16,185,129,0)'),
      orange:  bakeRadialStamp(96, 'rgba(255,237,213,0.92)', 'rgba(255,159,26,0.45)', 'rgba(255,159,26,0)'),
      magenta: bakeRadialStamp(96, 'rgba(252,231,243,0.90)', 'rgba(247,37,133,0.42)', 'rgba(247,37,133,0)')
    };

    /* ---------------------------------------------------- Lazily Pre-Baked Stadium Backdrops (Reused Forever) */
    var backdropCache = Object.create(null);

    function drawCloud(g, x, y, s, col) {
      g.fillStyle = col || 'rgba(255,255,255,0.92)';
      g.beginPath(); g.arc(x, y, 28 * s, 0, TAU); g.fill();
      g.beginPath(); g.arc(x - 26 * s, y + 6 * s, 20 * s, 0, TAU); g.fill();
      g.beginPath(); g.arc(x + 28 * s, y + 7 * s, 22 * s, 0, TAU); g.fill();
      g.beginPath(); g.arc(x + 8 * s, y - 10 * s, 21 * s, 0, TAU); g.fill();
    }

    function drawFloodlightTower(g, x, baseY, tilt, night, beamCol, beamTargetX) {
      g.save();
      // Volumetric beam first
      g.fillStyle = beamCol;
      g.beginPath();
      g.moveTo(x - 16, baseY - 118);
      g.lineTo(x + 16, baseY - 118);
      g.lineTo(beamTargetX + 120, 440);
      g.lineTo(beamTargetX - 120, 440);
      g.closePath();
      g.fill();

      // Tower pole
      g.strokeStyle = INK;
      g.lineWidth = 4;
      g.fillStyle = '#64748b';
      g.beginPath();
      g.moveTo(x - 8, baseY);
      g.lineTo(x - 4, baseY - 122);
      g.lineTo(x + 4, baseY - 122);
      g.lineTo(x + 8, baseY);
      g.closePath();
      g.fill();
      g.stroke();

      // Light bank
      g.translate(x, baseY - 124);
      g.rotate(tilt);
      rRect(g, -34, -18, 68, 34, 8);
      fillStroke(g, '#1e293b', 3.5);
      for (var r = 0; r < 2; r++) {
        for (var c = 0; c < 3; c++) {
          g.fillStyle = night ? '#fff9c4' : '#fef08a';
          g.beginPath();
          g.arc(-20 + c * 20, -6 + r * 12, 5.2, 0, TAU);
          g.fill();
        }
      }
      g.restore();
    }

    function drawThemeLandmark(g, theme, horizonY, isKeep) {
      g.save();
      if (theme === 'school') {
        // Fluffy clouds + warm red-brick schoolhouse with white clock tower & festive pennants
        drawCloud(g, 210, 82, 1.15);
        drawCloud(g, 990, 74, 1.05);
        drawCloud(g, 610, 62, 0.85);
        var sx = 640, sy = horizonY - 2;
        // Main brick wing
        rRect(g, sx - 210, sy - 92, 420, 94, 8);
        fillStroke(g, '#c84b31', 3.5);
        // Pitched slate roof
        g.beginPath();
        g.moveTo(sx - 224, sy - 90);
        g.lineTo(sx - 180, sy - 126);
        g.lineTo(sx + 180, sy - 126);
        g.lineTo(sx + 224, sy - 90);
        g.closePath();
        fillStroke(g, '#334155', 3.5);
        // Upper windows
        for (var wi = -2; wi <= 2; wi++) {
          if (wi === 0) continue;
          rRect(g, sx + wi * 78 - 18, sy - 74, 36, 42, 6);
          fillStroke(g, '#7dd3fc', 3);
        }
        // Central Clock Tower
        rRect(g, sx - 44, sy - 166, 88, 168, 6);
        fillStroke(g, '#b83b24', 3.5);
        g.beginPath();
        g.moveTo(sx - 52, sy - 166);
        g.lineTo(sx, sy - 214);
        g.lineTo(sx + 52, sy - 166);
        g.closePath();
        fillStroke(g, '#1e293b', 3.5);
        // Clock Face
        g.beginPath();
        g.arc(sx, sy - 130, 24, 0, TAU);
        fillStroke(g, '#ffffff', 3.5);
        g.strokeStyle = INK; g.lineWidth = 3.2;
        g.beginPath(); g.moveTo(sx, sy - 130); g.lineTo(sx - 10, sy - 140); g.moveTo(sx, sy - 130); g.lineTo(sx + 14, sy - 136); g.stroke();
        // Festive pennant string
        var pCols = ['#ff4757', '#ffd32a', '#00f5d4', '#38bdf8', '#2ed573'];
        for (var ps = -1; ps <= 1; ps += 2) {
          for (var pf = 0; pf < 5; pf++) {
            var fx = lerp(sx + ps * 54, sx + ps * 204, pf / 4);
            var fy = lerp(sy - 142, sy - 124, pf / 4) + sin((pf / 4) * PI) * 10;
            g.beginPath();
            g.moveTo(fx - 10, fy); g.lineTo(fx + 10, fy); g.lineTo(fx, fy + 18); g.closePath();
            fillStroke(g, pCols[pf % pCols.length], 2.2);
          }
        }
      } else if (theme === 'harbor') {
        drawCloud(g, 240, 74, 1.15);
        drawCloud(g, 1020, 86, 1.05);
        // Sea horizon strip
        g.fillStyle = '#0284c7';
        g.fillRect(0, horizonY - 26, LW, 30);
        // Red & white striped Harbor Lighthouse on left
        var lx = 265, ly = horizonY - 2;
        g.beginPath();
        g.moveTo(lx - 26, ly); g.lineTo(lx - 18, ly - 156); g.lineTo(lx + 18, ly - 156); g.lineTo(lx + 26, ly); g.closePath();
        fillStroke(g, '#ffffff', 3.5);
        g.fillStyle = '#ef4444';
        g.fillRect(lx - 22, ly - 52, 44, 28);
        g.fillRect(lx - 20, ly - 114, 40, 28);
        rRect(g, lx - 22, ly - 178, 44, 24, 5);
        fillStroke(g, '#fef08a', 3);
        g.beginPath(); g.moveTo(lx - 26, ly - 178); g.lineTo(lx, ly - 204); g.lineTo(lx + 26, ly - 178); g.closePath();
        fillStroke(g, '#ef4444', 3.5);
        // Pirate Galleon Masts & Billowing Striped Sails on right!
        var px = 985, py = horizonY - 4;
        g.fillStyle = '#78350f';
        g.fillRect(px - 6, py - 185, 12, 185);
        g.fillRect(px - 96, py - 148, 10, 148);
        // Main billowing sail
        g.beginPath();
        g.moveTo(px - 64, py - 160); g.quadraticCurveTo(px, py - 172, px + 64, py - 160);
        g.quadraticCurveTo(px + 78, py - 110, px + 56, py - 66);
        g.quadraticCurveTo(px, py - 76, px - 56, py - 66);
        g.quadraticCurveTo(px - 42, py - 112, px - 64, py - 160);
        g.closePath();
        fillStroke(g, '#fff7ed', 3.5);
        g.fillStyle = '#ef4444';
        g.fillRect(px - 52, py - 132, 104, 20);
        g.fillRect(px - 48, py - 94, 96, 16);
        // Pirate crow's nest flag
        g.beginPath(); g.moveTo(px + 2, py - 188); g.lineTo(px + 48, py - 178); g.lineTo(px + 2, py - 168); g.closePath();
        fillStroke(g, '#1e293b', 2.5);
      } else if (theme === 'dojo') {
        // Golden sunset sun & lavender mountain peaks + sweeping Japanese Pagoda roofs!
        g.drawImage(stamps.gold, 510, 10, 260, 260);
        g.fillStyle = '#5b21b6';
        g.beginPath();
        g.moveTo(0, horizonY); g.lineTo(180, horizonY - 118); g.lineTo(390, horizonY - 48);
        g.lineTo(640, horizonY - 132); g.lineTo(910, horizonY - 52); g.lineTo(1110, horizonY - 122);
        g.lineTo(LW, horizonY - 24); g.lineTo(LW, horizonY); g.closePath();
        g.fill();
        // Tiered Pagoda silhouette behind stands
        var dx = 640, dy = horizonY - 4;
        for (var tier = 0; tier < 3; tier++) {
          var tw = 240 - tier * 56, ty = dy - 38 - tier * 46;
          rRect(g, dx - tw * 0.38, ty, tw * 0.76, 40, 4);
          fillStroke(g, tier === 1 ? '#312e81' : '#1e1b4b', 3);
          g.beginPath();
          g.moveTo(dx - tw * 0.62, ty + 4);
          g.quadraticCurveTo(dx, ty - 26, dx + tw * 0.62, ty + 4);
          g.lineTo(dx + tw * 0.44, ty + 14);
          g.lineTo(dx - tw * 0.44, ty + 14);
          g.closePath();
          fillStroke(g, '#4c1d95', 3.5);
          // Glowing cyan paper lantern eaves
          g.fillStyle = '#00f5d4';
          g.beginPath(); g.arc(dx - tw * 0.48, ty + 18, 6, 0, TAU); g.fill();
          g.beginPath(); g.arc(dx + tw * 0.48, ty + 18, 6, 0, TAU); g.fill();
        }
        // Pagoda spire
        g.fillStyle = '#ffd32a';
        g.fillRect(dx - 4, dy - 202, 8, 38);
      } else if (theme === 'neon') {
        // Starry cyber sky + 3 glowing concentric neon cyber arches + magenta beams
        g.fillStyle = '#fef9c3';
        for (var st = 0; st < 36; st++) {
          var sx2 = ((st * 197 + 43) % LW), sy2 = ((st * 89 + 19) % 175);
          g.beginPath(); g.arc(sx2, sy2, (st % 3 === 0) ? 2.4 : 1.5, 0, TAU); g.fill();
        }
        var archCols = ['#38bdf8', '#f72585', '#00f5d4'];
        var archRads = [390, 315, 240];
        for (var a = 0; a < 3; a++) {
          g.strokeStyle = archCols[a];
          g.lineWidth = 9 - a * 1.5;
          g.beginPath();
          g.arc(640, horizonY + 12, archRads[a], PI, 0);
          g.stroke();
        }
        // Extra crossing magenta beams
        g.fillStyle = 'rgba(247,37,133,0.14)';
        g.beginPath(); g.moveTo(210, 62); g.lineTo(250, 62); g.lineTo(840, 440); g.lineTo(660, 440); g.closePath(); g.fill();
        g.beginPath(); g.moveTo(1030, 62); g.lineTo(1070, 62); g.lineTo(620, 440); g.lineTo(440, 440); g.closePath(); g.fill();
      } else {
        // FINAL: Starry night sky + Grand Wembley Silver/Gold Arch + Giant Gleaming Golden Championship Trophy!
        g.fillStyle = '#fef9c3';
        for (var sf = 0; sf < 44; sf++) {
          var sfx = ((sf * 173 + 61) % LW), sfy = ((sf * 97 + 14) % 180);
          g.beginPath(); g.arc(sfx, sfy, (sf % 4 === 0) ? 2.6 : 1.5, 0, TAU); g.fill();
        }
        // Grand Overhead Silver/Gold Arch
        g.strokeStyle = '#f8fafc'; g.lineWidth = 14;
        g.beginPath(); g.arc(640, horizonY + 115, 420, PI * 1.12, -PI * 0.12); g.stroke();
        g.strokeStyle = '#fbbf24'; g.lineWidth = 5;
        g.beginPath(); g.arc(640, horizonY + 115, 408, PI * 1.12, -PI * 0.12); g.stroke();

        // Giant Gleaming Golden World Cup Trophy Monument behind North Stand!
        var tx = 640, ty2 = isKeep ? (horizonY - 4) : (horizonY - 8);
        g.drawImage(stamps.gold, tx - 135, ty2 - 220, 270, 250);
        // Pedestal
        rRect(g, tx - 56, ty2 - 36, 112, 36, 6);
        fillStroke(g, '#1e293b', 3.5);
        rRect(g, tx - 46, ty2 - 44, 92, 12, 4);
        fillStroke(g, '#fbbf24', 3);
        // Stem & Chalice Bowl
        g.beginPath();
        g.moveTo(tx - 16, ty2 - 44); g.lineTo(tx - 12, ty2 - 86); g.lineTo(tx + 12, ty2 - 86); g.lineTo(tx + 16, ty2 - 44); g.closePath();
        fillStroke(g, '#f59e0b', 3.5);
        g.beginPath();
        g.moveTo(tx - 48, ty2 - 156); g.lineTo(tx + 48, ty2 - 156);
        g.quadraticCurveTo(tx + 42, ty2 - 90, tx + 14, ty2 - 84);
        g.lineTo(tx - 14, ty2 - 84);
        g.quadraticCurveTo(tx - 42, ty2 - 90, tx - 48, ty2 - 156);
        g.closePath();
        fillStroke(g, '#ffd32a', 4);
        // Gloss highlight stripe on cup
        g.fillStyle = '#fff9c4';
        g.beginPath(); g.ellipse(tx - 16, ty2 - 124, 8, 22, -0.12, 0, TAU); g.fill();
        // Trophy handles
        g.strokeStyle = INK; g.lineWidth = 10;
        g.beginPath(); g.arc(tx - 48, ty2 - 126, 20, PI * 0.5, PI * 1.5); g.stroke();
        g.beginPath(); g.arc(tx + 48, ty2 - 126, 20, -PI * 0.5, PI * 0.5); g.stroke();
        g.strokeStyle = '#fbbf24'; g.lineWidth = 5;
        g.beginPath(); g.arc(tx - 48, ty2 - 126, 20, PI * 0.5, PI * 1.5); g.stroke();
        g.beginPath(); g.arc(tx + 48, ty2 - 126, 20, -PI * 0.5, PI * 0.5); g.stroke();
        // Star atop trophy
        drawStarPoly(g, tx, ty2 - 182, 18, 8, 5, '#fff799', 3);
      }
      g.restore();
    }

    function drawStarPoly(g, cx, cy, rOut, rIn, pts, fill, lw) {
      g.beginPath();
      for (var i = 0; i < pts * 2; i++) {
        var a = (i / (pts * 2)) * TAU - PI * 0.5;
        var r = (i & 1) ? rIn : rOut;
        var px = cx + cos(a) * r, py = cy + sin(a) * r;
        if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
      }
      g.closePath();
      fillStroke(g, fill, lw || 2.5);
    }

    function bakeStadiumBackdrop(theme, mode) {
      var th = THEME_META[theme] || THEME_META.school;
      var c = makeOffscreen(LW, LH);
      var g = c.getContext('2d');
      var isKeep = mode === 'keep';
      var horizonY = isKeep ? 276 : 268;
      var pitchTop = isKeep ? 330 : 394;

      // 1. Sky Gradient (baked ONCE offscreen!)
      var skyG = g.createLinearGradient(0, 0, 0, pitchTop);
      skyG.addColorStop(0, th.sky[0]);
      skyG.addColorStop(0.45, th.sky[1]);
      skyG.addColorStop(0.82, th.sky[2]);
      skyG.addColorStop(1, th.sky[3]);
      g.fillStyle = skyG;
      g.fillRect(0, 0, LW, pitchTop + 20);

      // 2. Theme Skyline Landmark behind North/South Stands
      drawThemeLandmark(g, theme, horizonY, isKeep);

      // 3. Twin Stadium Floodlight Towers framing left & right
      drawFloodlightTower(g, 118, horizonY + 12, 0.14, th.night, th.beamCol, 420);
      drawFloodlightTower(g, 1162, horizonY + 12, -0.14, th.night, th.beamCol, 860);

      // 4. Curved Stadium Grandstand Bowl + Canopy Roof + Rounded Cheering Crowd
      g.fillStyle = th.standB;
      g.beginPath();
      g.moveTo(0, horizonY - 12);
      g.quadraticCurveTo(640, horizonY - 36, LW, horizonY - 12);
      g.lineTo(LW, pitchTop + 6);
      g.lineTo(0, pitchTop + 6);
      g.closePath();
      g.fill();
      g.strokeStyle = INK; g.lineWidth = 4; g.stroke();

      // Stadium Roof Fascia Ribbon
      g.fillStyle = th.roof;
      g.beginPath();
      g.moveTo(0, horizonY - 26); g.quadraticCurveTo(640, horizonY - 52, LW, horizonY - 26);
      g.lineTo(LW, horizonY - 10); g.quadraticCurveTo(640, horizonY - 34, 0, horizonY - 10);
      g.closePath();
      g.fill(); g.stroke();
      g.strokeStyle = th.fascia; g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, horizonY - 11); g.quadraticCurveTo(640, horizonY - 35, LW, horizonY - 11); g.stroke();

      // Bleacher tiers + colorful rounded crowd dots (deterministic pseudo-random!)
      var rows = isKeep ? 3 : 4;
      for (var r = 0; r < rows; r++) {
        var ry = horizonY + 8 + r * ((pitchTop - horizonY - 46) / rows);
        g.fillStyle = (r & 1) ? th.standA : th.standB;
        g.fillRect(0, ry, LW, 24);
        var stepX = 24;
        for (var x = 14 + (r & 1) * 11; x < LW - 10; x += stepX) {
          var idx = ((x * 7 + r * 19) | 0) % (CONFETTI_COLS.length - 1);
          var jitter = ((x * 13 + r * 5) % 5) - 2;
          g.fillStyle = CONFETTI_COLS[idx];
          g.beginPath();
          g.arc(x, ry + 11 + jitter, 7.5, PI, 0);
          g.fill();
          g.fillStyle = (idx % 3 === 0) ? '#ffe0bd' : ((idx % 3 === 1) ? '#f4b082' : '#d68c5c');
          g.beginPath();
          g.arc(x, ry + 4 + jitter, 4.6, 0, TAU);
          g.fill();
        }
      }

      // 5. Geometric Stadium Ad-Boards (ZERO text!)
      var adY = pitchTop - 34;
      g.fillStyle = INK;
      g.fillRect(0, adY - 3, LW, 38);
      var segW = 80;
      for (var ai = 0; ai < 16; ai++) {
        var ax = ai * segW;
        g.fillStyle = (ai & 1) ? th.adB : th.adA;
        g.fillRect(ax + 3, adY + 1, segW - 6, 30);
        g.fillStyle = th.adIc;
        var midX = ax + segW * 0.5, midY = adY + 16;
        if (ai % 3 === 0) {
          g.beginPath(); g.moveTo(midX, midY - 9); g.lineTo(midX + 12, midY); g.lineTo(midX, midY + 9); g.lineTo(midX - 12, midY); g.closePath(); g.fill();
        } else if (ai % 3 === 1) {
          g.beginPath(); g.moveTo(midX - 12, midY - 8); g.lineTo(midX + 4, midY); g.lineTo(midX - 12, midY + 8); g.lineTo(midX - 4, midY); g.closePath(); g.fill();
        } else {
          g.beginPath(); g.arc(midX, midY, 7, 0, TAU); g.fill();
        }
      }

      // 6. Lush Perspective Mowed Soccer Pitch
      var turfG = g.createLinearGradient(0, pitchTop, 0, LH);
      turfG.addColorStop(0, th.grassDeep);
      turfG.addColorStop(0.28, th.grassB);
      turfG.addColorStop(1, th.grassA);
      g.fillStyle = turfG;
      g.fillRect(0, pitchTop, LW, LH - pitchTop);

      // Perspective mowed grass bands
      g.fillStyle = 'rgba(255,255,255,0.08)';
      var bandCount = 7;
      for (var bi = 0; bi < bandCount; bi += 2) {
        var u0 = bi / bandCount, u1 = (bi + 1) / bandCount;
        var yTop = lerp(pitchTop, LH, u0 * u0 * 0.55 + u0 * 0.45);
        var yBot = lerp(pitchTop, LH, u1 * u1 * 0.55 + u1 * 0.45);
        g.fillRect(0, yTop, LW, yBot - yTop);
      }
      // Subtle radiating vertical perspective lawn stripes
      g.fillStyle = 'rgba(0,0,0,0.055)';
      for (var vs = -4; vs <= 4; vs += 2) {
        g.beginPath();
        g.moveTo(640 + vs * 110, pitchTop);
        g.lineTo(640 + (vs + 1) * 110, pitchTop);
        g.lineTo(640 + (vs + 1) * 240, LH);
        g.lineTo(640 + vs * 240, LH);
        g.closePath();
        g.fill();
      }

      // 7. Crisp White Pitch Markings
      g.strokeStyle = 'rgba(255,255,255,0.92)';
      g.lineCap = 'round';
      g.lineJoin = 'round';
      if (!isKeep) {
        // Striker View: Goal line, 6-yard box, 18-yard box, and 11m Penalty Spot at (640, 622)
        g.lineWidth = 6;
        g.beginPath(); g.moveTo(0, 418); g.lineTo(LW, 418); g.stroke();
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(220, 418); g.lineTo(132, 520); g.lineTo(1148, 520); g.lineTo(1060, 418);
        g.stroke();
        g.lineWidth = 5.5;
        g.beginPath();
        g.moveTo(76, 418); g.lineTo(-40, 696); g.lineTo(1320, 696); g.lineTo(1204, 418);
        g.stroke();
        // Penalty spot white disc at (640, 636)
        g.fillStyle = '#ffffff';
        g.beginPath(); g.ellipse(640, 638, 18, 7, 0, 0, TAU); g.fill();
      } else {
        // First-Person Keeper View: Goal line at bottom, 6-yard box, 18-yard box & 11m spot at (640, 392)
        g.lineWidth = 7;
        g.beginPath(); g.moveTo(0, 624); g.lineTo(LW, 624); g.stroke();
        g.lineWidth = 5;
        g.beginPath();
        g.moveTo(180, 624); g.lineTo(315, 480); g.lineTo(965, 480); g.lineTo(1100, 624);
        g.stroke();
        g.lineWidth = 4;
        g.beginPath();
        g.moveTo(80, 624); g.lineTo(385, 366); g.lineTo(895, 366); g.lineTo(1200, 624);
        g.stroke();
        // Distant penalty arc & spot at (640, 392)
        g.beginPath(); g.ellipse(640, 366, 98, 22, 0, PI, TAU); g.stroke();
        g.fillStyle = '#ffffff';
        g.beginPath(); g.ellipse(640, 398, 12, 4.5, 0, 0, TAU); g.fill();
      }

      return c;
    }

    function getBackdrop(theme, mode) {
      var tKey = THEME_META[theme] ? theme : 'school';
      var mKey = mode === 'keep' ? 'keep' : 'strike';
      var key = tKey + ':' + mKey;
      if (!backdropCache[key]) {
        backdropCache[key] = bakeStadiumBackdrop(tKey, mKey);
      }
      return backdropCache[key];
    }

    /* ---------------------------------------------------- Pre-Allocated VFX Pools (Zero Per-Frame GC!) */
    var PART_CAP = 140;
    var parts = [];
    for (var pi = 0; pi < PART_CAP; pi++) {
      parts.push({ x: 0, y: 0, vx: 0, vy: 0, rot: 0, vrot: 0, sz: 8, col: '#ffd32a', kind: 0, life: 0, maxLife: 1, g: 480 });
    }
    var activeParts = 0;

    var TRAIL_CAP = 14;
    var trailPts = [];
    for (var ti = 0; ti < TRAIL_CAP; ti++) trailPts.push({ x: 0, y: 0, r: 0, a: 0 });
    var trailCount = 0;

    var SPEED_LINES = [];
    for (var sli = 0; sli < 24; sli++) {
      SPEED_LINES.push({ ang: (sli / 24) * TAU, r0: 90 + (sli % 3) * 35, r1: 340 + (sli % 4) * 55, w: 3 + (sli % 3) * 2.2 });
    }

    var rngSeed = 0x51a7f00d;
    function rnd() {
      rngSeed = (rngSeed * 1664525 + 1013904223) >>> 0;
      return rngSeed / 4294967296;
    }
    function rndBi() { return rnd() * 2 - 1; }

    function spawnPart(x, y, vx, vy, sz, col, kind, life, grav) {
      if (activeParts >= PART_CAP) return;
      var p = parts[activeParts++];
      p.x = x; p.y = y; p.vx = vx; p.vy = vy;
      p.rot = rnd() * TAU; p.vrot = rndBi() * 10;
      p.sz = sz; p.col = col; p.kind = kind; // 0: confetti, 1: star, 2: spark, 3: dust
      p.life = life; p.maxLife = life; p.g = grav != null ? grav : 460;
    }

    /* ---------------------------------------------------- Transient Visual State */
    var gloveSkinId = 'classic';
    var currentRole = 'strike';
    var animTime = 0;
    var shakeTrauma = 0;
    var goalShudder = 0;
    var goldenBurstTimer = 0;
    var goldenBurstX = 640, goldenBurstY = 340;
    var feintPopTimer = 0;
    var feintPopX = 640, feintPopY = 260;
    var kickSmearTimer = 0;
    var localNetHit = { active: false, gx: 0, gy: 0.5, strength: 0, age: 0 };
    var smoothGloveX = 0, smoothGloveY = 0.42;
    var ballSpinAngle = 0;
    var blinkTimer = 2.4;
    var blinkVal = 0;

    function addShake(amt) {
      if (Kit.motion && Kit.motion.reduced()) return;
      shakeTrauma = min(1, shakeTrauma + amt);
    }

    /* ---------------------------------------------------- Coordinate Mapping API */
    function goalToScreen(gx, gy, role) {
      var r = role || currentRole;
      if (r === 'keep') {
        return { x: KEEP_GOAL.cx + gx * KEEP_GOAL.hw, y: KEEP_GOAL.y1 - gy * KEEP_GOAL.h };
      }
      return { x: STRIKE_GOAL.cx + gx * STRIKE_GOAL.hw, y: STRIKE_GOAL.y1 - gy * STRIKE_GOAL.h };
    }

    function screenToGoal(clientX, clientY) {
      var pt = fit.toLogical(clientX, clientY);
      var gx, gy;
      if (currentRole === 'keep') {
        gx = clamp((pt.x - KEEP_GOAL.cx) / KEEP_GOAL.hw, -1.15, 1.15);
        gy = clamp((KEEP_GOAL.y1 - pt.y) / KEEP_GOAL.h, -0.05, 1.15);
      } else {
        gx = clamp((pt.x - STRIKE_GOAL.cx) / STRIKE_GOAL.hw, -1.15, 1.15);
        gy = clamp((STRIKE_GOAL.y1 - pt.y) / STRIKE_GOAL.h, -0.05, 1.15);
      }
      return { gx: gx, gy: gy, zone: coordToZone(gx, gy) };
    }

    /* ---------------------------------------------------- Drawing Helpers: Ball, Goal, Boss Keepers, Gloves */
    function drawSoccerBall(x, y, r, rot, style) {
      ctx.save();
      ctx.translate(x, y);

      // Style aura behind ball
      if (style === 'super') {
        ctx.drawImage(stamps.cyan, -r * 2.5, -r * 2.5, r * 5, r * 5);
      } else if (style === 'panenka') {
        ctx.drawImage(stamps.gold, -r * 2.1, -r * 2.1, r * 4.2, r * 4.2);
      }

      // Main sphere
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.fillStyle = style === 'super' ? '#e0f7ff' : '#ffffff';
      ctx.fill();

      // Clip interior shading & pentagon panels
      ctx.save();
      ctx.clip();
      // Cel lower-right shadow crescent
      ctx.fillStyle = style === 'super' ? 'rgba(56,189,248,0.34)' : 'rgba(148,163,184,0.38)';
      ctx.beginPath();
      ctx.arc(r * 0.24, r * 0.28, r * 0.96, 0, TAU);
      ctx.fill();

      // Rotating classic pentagons
      ctx.rotate(rot);
      var pFill = style === 'super' ? '#0f172a' : '#1e272e';
      ctx.fillStyle = pFill;
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = max(1.2, r * 0.08);
      // Center pentagon
      ctx.beginPath();
      for (var i = 0; i < 5; i++) {
        var a = (i / 5) * TAU - PI * 0.5;
        var px = cos(a) * r * 0.40, py = sin(a) * r * 0.40;
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      // Seam spokes + rim pentagons
      for (var j = 0; j < 5; j++) {
        var a2 = (j / 5) * TAU - PI * 0.5;
        var sx = cos(a2) * r * 0.40, sy = sin(a2) * r * 0.40;
        var ex = cos(a2) * r * 0.88, ey = sin(a2) * r * 0.88;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.beginPath(); ctx.arc(cos(a2) * r * 1.02, sin(a2) * r * 1.02, r * 0.30, 0, TAU); ctx.fill();
      }
      ctx.restore();

      // Bold cartoon outline + glossy highlight
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.strokeStyle = INK;
      ctx.lineWidth = clamp(r * 0.14, 2.2, 5.2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.36, r * 0.28, r * 0.14, -0.55, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    function drawStrikerGoalAndNet(netHit, reduced) {
      var x0 = STRIKE_GOAL.x0, x1 = STRIKE_GOAL.x1, y0 = STRIKE_GOAL.y0, y1 = STRIKE_GOAL.y1;
      var bx0 = x0 + 38, bx1 = x1 - 38, by0 = y0 + 26, by1 = y1 - 24;
      var shX = 0;
      if (goalShudder > 0 && !reduced) {
        shX = sin(animTime * 58) * goalShudder * goalShudder * 9;
      }

      ctx.save();
      ctx.translate(shX, 0);

      // Subtle dark translucent depth shadow inside goal box
      ctx.fillStyle = 'rgba(15,23,42,0.28)';
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y1); ctx.lineTo(x0, y1); ctx.closePath();
      ctx.fill();

      // Back steel stanchion frame
      ctx.strokeStyle = 'rgba(203,213,225,0.75)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(x0, y0); ctx.lineTo(bx0, by0); ctx.lineTo(bx0, by1); ctx.lineTo(x0, y1);
      ctx.moveTo(x1, y0); ctx.lineTo(bx1, by0); ctx.lineTo(bx1, by1); ctx.lineTo(x1, y1);
      ctx.moveTo(bx0, by0); ctx.lineTo(bx1, by0);
      ctx.moveTo(bx0, by1); ctx.lineTo(bx1, by1);
      ctx.stroke();

      // Dynamic deforming diamond/grid net cords (back wall + top + side walls)
      var hasRipple = !!(netHit && netHit.active && !reduced);
      var nhAge = hasRipple ? (netHit.age || 0) : 0;
      var nhEnv = hasRipple ? exp(-nhAge * 2.8) * clamp(netHit.strength || 1, 0.3, 1.6) : 0;
      var hitSx = hasRipple ? (STRIKE_GOAL.cx + clamp(netHit.gx || 0, -1, 1) * STRIKE_GOAL.hw) : 640;
      var hitSy = hasRipple ? (STRIKE_GOAL.y1 - clamp(netHit.gy != null ? netHit.gy : 0.5, 0, 1) * STRIKE_GOAL.h) : 280;

      function netPtX(px, py, w) {
        if (nhEnv < 0.01 || w <= 0) return px;
        var dx = px - hitSx, dy = py - hitSy;
        var d = sqrt(dx * dx + dy * dy);
        var wave = exp(-(d * d) / 14500) * 20 + sin(d * 0.055 - nhAge * 20) * exp(-d * 0.008) * 6;
        return px + (dx / (d + 25)) * wave * nhEnv * w;
      }
      function netPtY(px, py, w) {
        if (nhEnv < 0.01 || w <= 0) return py;
        var dx = px - hitSx, dy = py - hitSy;
        var d = sqrt(dx * dx + dy * dy);
        var wave = exp(-(d * d) / 14500) * 24 + sin(d * 0.055 - nhAge * 20) * exp(-d * 0.008) * 7;
        return py - wave * nhEnv * w * 0.65;
      }

      ctx.strokeStyle = 'rgba(241,248,255,0.68)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      var cols = 16, rows = 7;
      var c, r, u, v, px0, py0;
      // Back net vertical cords
      for (c = 0; c <= cols; c++) {
        u = c / cols;
        var topX = lerp(bx0, bx1, u);
        for (r = 0; r <= rows; r++) {
          v = r / rows;
          var w = sin(u * PI) * sin(v * PI);
          px0 = netPtX(topX, lerp(by0, by1, v), w);
          py0 = netPtY(topX, lerp(by0, by1, v), w);
          if (r === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
        }
      }
      // Back net horizontal cords
      for (r = 0; r <= rows; r++) {
        v = r / rows;
        var rowY = lerp(by0, by1, v);
        for (c = 0; c <= cols; c++) {
          u = c / cols;
          var w2 = sin(u * PI) * sin(v * PI);
          px0 = netPtX(lerp(bx0, bx1, u), rowY, w2);
          py0 = netPtY(lerp(bx0, bx1, u), rowY, w2);
          if (c === 0) ctx.moveTo(px0, py0); else ctx.lineTo(px0, py0);
        }
      }
      // Side & Top net connecting cords
      for (r = 1; r < rows; r++) {
        v = r / rows;
        ctx.moveTo(x0, lerp(y0, y1, v)); ctx.lineTo(bx0, lerp(by0, by1, v));
        ctx.moveTo(x1, lerp(y0, y1, v)); ctx.lineTo(bx1, lerp(by0, by1, v));
      }
      for (c = 1; c < cols; c++) {
        u = c / cols;
        ctx.moveTo(lerp(x0, x1, u), y0); ctx.lineTo(lerp(bx0, bx1, u), by0);
      }
      ctx.stroke();

      // Chunky Extruded 3D-Shaded White Goalposts & Crossbar
      var pw = 16;
      // Left post
      rRect(ctx, x0 - pw, y0 - pw, pw, (y1 - y0) + pw + 2, 5);
      fillStroke(ctx, '#f8fafc', 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x0 - 6, y0, 4, y1 - y0);
      // Right post
      rRect(ctx, x1, y0 - pw, pw, (y1 - y0) + pw + 2, 5);
      fillStroke(ctx, '#f8fafc', 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x1 + 2, y0, 4, y1 - y0);
      // Crossbar
      rRect(ctx, x0 - pw, y0 - pw, (x1 - x0) + pw * 2, pw, 6);
      fillStroke(ctx, '#ffffff', 4);
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(x0 - pw + 4, y0 - 5, (x1 - x0) + pw * 2 - 8, 4);

      ctx.restore();
    }

    function drawBossKeeper(kp, mascot, lookGx, lookGy, reduced, duoKeeperTeam) {
      var mm = MASCOT_META[mascot] || MASCOT_META.tiger;
      var prim = mm.primary, sec = mm.secondary, acc = mm.accent;
      if (duoKeeperTeam != null) {
        prim = duoKeeperTeam === 0 ? '#38bdf8' : '#fb7185';
        acc = '#ffd32a';
      }

      var kGx = kp && kp.gx != null ? kp.gx : 0;
      var kGy = kp && kp.gy != null ? kp.gy : 0.34;
      var kState = (kp && kp.state) || 'idle';
      var dp = clamp(kp && kp.diveProgress != null ? kp.diveProgress : 0, 0, 1);

      var baseX = STRIKE_GOAL.cx + kGx * (STRIKE_GOAL.hw * 0.88);
      var baseY = STRIKE_GOAL.y1 - 12;
      var bodyY = baseY - 82;
      var bodyRot = 0;
      var armLAng = -2.25, armRAng = -0.88;
      var legSpread = 0.16;

      if (kState === 'diveL' || kState === 'diveR') {
        var dir = kState === 'diveL' ? -1 : 1;
        var prog = sin(min(1, dp * 1.25) * PI * 0.5);
        bodyRot = dir * prog * 1.38;
        bodyY = lerp(baseY - 78, STRIKE_GOAL.y1 - clamp(kGy, 0.14, 0.88) * STRIKE_GOAL.h, prog);
        armLAng = dir < 0 ? -PI * 0.52 : -PI * 0.42;
        armRAng = dir > 0 ? -PI * 0.48 : -PI * 0.58;
        legSpread = 0.08;
      } else if (kState === 'jump') {
        bodyY = STRIKE_GOAL.y1 - clamp(kGy, 0.45, 0.92) * STRIKE_GOAL.h;
        armLAng = -PI * 0.62;
        armRAng = -PI * 0.38;
      } else if (kState === 'celebrate') {
        var hop = reduced ? 10 : abs(sin(animTime * 9.5)) * 28;
        bodyY -= hop;
        armLAng = -PI * 0.72;
        armRAng = -PI * 0.28;
      } else if (kState === 'sad') {
        bodyY += 16;
        armLAng = 2.2;
        armRAng = 0.95;
      } else if (kState === 'taunt') {
        var wv = reduced ? 0 : sin(animTime * 11) * 0.22;
        bodyY -= reduced ? 0 : abs(sin(animTime * 5.5)) * 8;
        armLAng = -2.55 + wv;
        armRAng = -0.58 - wv;
      } else {
        var bounce = reduced ? 0 : abs(sin(animTime * 4.8)) * 8;
        bodyY -= bounce;
        armLAng = -2.35 - bounce * 0.02;
        armRAng = -0.78 + bounce * 0.02;
      }

      // Ground shadow under keeper
      var shW = (kState === 'diveL' || kState === 'diveR') ? 168 : 112;
      ctx.drawImage(stamps.shadow, baseX - shW * 0.5, baseY - 12, shW, 34);

      ctx.save();
      ctx.translate(baseX, bodyY);
      ctx.rotate(bodyRot);

      // Mascot back-layer flair (Tiger tail / King royal cape / Ninja flowing scarf)
      if (mascot === 'tiger') {
        var tailWag = reduced ? 0 : sin(animTime * 6.5) * 12;
        ctx.strokeStyle = INK; ctx.lineWidth = 14; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-18, 28); ctx.quadraticCurveTo(-56, 22 + tailWag, -64, -4 + tailWag); ctx.stroke();
        ctx.strokeStyle = '#ff9f1a'; ctx.lineWidth = 8;
        ctx.stroke();
      } else if (mascot === 'king') {
        var capeFlap = reduced ? 0 : sin(animTime * 4.5) * 8;
        ctx.beginPath();
        ctx.moveTo(-26, -24); ctx.lineTo(-48 - capeFlap, 54); ctx.lineTo(48 + capeFlap, 54); ctx.lineTo(26, -24); ctx.closePath();
        fillStroke(ctx, '#b91c1c', 3.5);
        ctx.strokeStyle = '#ffd32a'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-46 - capeFlap, 50); ctx.lineTo(46 + capeFlap, 50); ctx.stroke();
      } else if (mascot === 'ninja') {
        var scarf = reduced ? 0 : sin(animTime * 8.5) * 9;
        ctx.beginPath();
        ctx.moveTo(16, -42); ctx.quadraticCurveTo(56, -54 + scarf, 78, -36 - scarf);
        ctx.lineTo(72, -24 - scarf); ctx.quadraticCurveTo(48, -40 + scarf, 14, -30); ctx.closePath();
        fillStroke(ctx, '#00f5d4', 3);
      }

      // Legs & Cleats
      for (var ls = -1; ls <= 1; ls += 2) {
        ctx.save();
        ctx.translate(ls * 15, 28);
        ctx.rotate(ls * legSpread);
        rRect(ctx, -9, 0, 18, 42, 7);
        fillStroke(ctx, '#ffffff', 3.2);
        rRect(ctx, -12, 34, 24, 15, 6);
        fillStroke(ctx, '#ff4757', 3.2);
        ctx.restore();
      }

      // Shorts
      rRect(ctx, -28, 12, 56, 26, 10);
      fillStroke(ctx, sec, 3.5);

      // Chunky Keeper Jersey Torso + Bold V-Chevron
      rRect(ctx, -32, -32, 64, 52, 16);
      fillStroke(ctx, prim, 3.8);
      // Chevron detail
      ctx.beginPath();
      ctx.moveTo(-22, -16); ctx.lineTo(0, 2); ctx.lineTo(22, -16);
      ctx.lineTo(22, -4); ctx.lineTo(0, 14); ctx.lineTo(-22, -4); ctx.closePath();
      ctx.fillStyle = acc; ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.stroke();
      // Mech thruster shoulders
      if (mascot === 'mech') {
        rRect(ctx, -44, -34, 18, 22, 6); fillStroke(ctx, '#334155', 3);
        rRect(ctx,  26, -34, 18, 22, 6); fillStroke(ctx, '#334155', 3);
        ctx.fillStyle = '#00f5d4';
        ctx.beginPath(); ctx.arc(-35, -23, 4.5, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc(35, -23, 4.5, 0, TAU); ctx.fill();
      }

      // Articulated Arms + Oversized Bright Cartoon Gloves
      var armAngs = [armLAng, armRAng];
      for (var as = 0; as < 2; as++) {
        var side = as === 0 ? -1 : 1;
        ctx.save();
        ctx.translate(side * 30, -18);
        ctx.rotate(armAngs[as] + PI * 0.5);
        rRect(ctx, -9, -46, 18, 48, 8);
        fillStroke(ctx, prim, 3.4);
        // Yellow cuff
        rRect(ctx, -12, -52, 24, 11, 4);
        fillStroke(ctx, mm.cuff, 3);
        // Oversized padded glove!
        rRect(ctx, -18, -80, 36, 32, 12);
        fillStroke(ctx, mm.glove, 3.6);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        ctx.beginPath(); ctx.ellipse(-4, -68, 8, 5, -0.3, 0, TAU); ctx.fill();
        ctx.restore();
      }

      // Expressive Cartoon Head
      ctx.save();
      ctx.translate(0, -56);

      // Tiger ears behind head
      if (mascot === 'tiger') {
        for (var te = -1; te <= 1; te += 2) {
          ctx.beginPath(); ctx.arc(te * 24, -22, 12, 0, TAU); fillStroke(ctx, '#ff9f1a', 3.5);
          ctx.beginPath(); ctx.arc(te * 24, -22, 6, 0, TAU); ctx.fillStyle = '#ffd32a'; ctx.fill();
        }
      }

      // Main head circle
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, TAU);
      fillStroke(ctx, mascot === 'ninja' ? '#4c1d95' : (mascot === 'mech' ? '#e2e8f0' : mm.skin), 3.8);

      // Mascot Headgear & Face Features
      if (mascot === 'tiger') {
        // Stripes + Red headband
        ctx.fillStyle = '#ff9f1a';
        ctx.beginPath(); ctx.arc(0, -2, 28, PI, TAU); ctx.fill();
        ctx.strokeStyle = INK; ctx.lineWidth = 3.2;
        ctx.beginPath(); ctx.moveTo(-20, -4); ctx.lineTo(-10, -2); ctx.moveTo(20, -4); ctx.lineTo(10, -2); ctx.stroke();
        rRect(ctx, -29, -18, 58, 10, 4); fillStroke(ctx, '#ff4757', 3);
      } else if (mascot === 'pirate') {
        // Red bandana + Pirate Tricorn Hat with golden emblem
        rRect(ctx, -29, -18, 58, 11, 4); fillStroke(ctx, '#ef4444', 3);
        ctx.beginPath();
        ctx.moveTo(-40, -16); ctx.quadraticCurveTo(0, -54, 40, -16);
        ctx.quadraticCurveTo(0, -24, -40, -16); ctx.closePath();
        fillStroke(ctx, '#0f172a', 3.6);
        ctx.beginPath(); ctx.arc(0, -30, 7, 0, TAU); fillStroke(ctx, '#ffd32a', 2.4);
      } else if (mascot === 'ninja') {
        // Face slit + glowing headband
        rRect(ctx, -21, -8, 42, 16, 7); fillStroke(ctx, '#ffd2ad', 2.8);
        rRect(ctx, -29, -20, 58, 9, 4); fillStroke(ctx, '#00f5d4', 3);
      } else if (mascot === 'mech') {
        // Antenna + neon visor
        ctx.strokeStyle = INK; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(0, -29); ctx.lineTo(0, -45); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, -47, 6, 0, TAU); fillStroke(ctx, '#00f5d4', 2.8);
        rRect(ctx, -23, -10, 46, 17, 7); fillStroke(ctx, '#0f172a', 3);
      } else if (mascot === 'king') {
        // Gleaming 3-point Golden Royal Crown + ruby gem!
        ctx.beginPath();
        ctx.moveTo(-24, -18); ctx.lineTo(-28, -42); ctx.lineTo(-10, -30);
        ctx.lineTo(0, -48); ctx.lineTo(10, -30); ctx.lineTo(28, -42);
        ctx.lineTo(24, -18); ctx.closePath();
        fillStroke(ctx, '#ffd32a', 3.5);
        ctx.beginPath(); ctx.arc(0, -28, 5.5, 0, TAU); fillStroke(ctx, '#ef4444', 2);
      }

      // Eyes (Dizzy spiral/X on Panenka fooled, blinking, or tracking lookGx/lookGy!)
      var trackX = clamp((lookGx - kGx) * 3.8, -4, 4);
      var trackY = clamp((0.5 - lookGy) * 2.8, -3, 3);
      if (kState === 'dizzy') {
        ctx.strokeStyle = mascot === 'mech' ? '#f72585' : INK;
        ctx.lineWidth = 3.2;
        for (var ex = -1; ex <= 1; ex += 2) {
          var cxE = ex * 10;
          ctx.beginPath();
          ctx.moveTo(cxE - 5, -5); ctx.lineTo(cxE + 5, 5);
          ctx.moveTo(cxE + 5, -5); ctx.lineTo(cxE - 5, 5);
          ctx.stroke();
        }
        // Spinning dizzy stars above head!
        for (var ds = 0; ds < 3; ds++) {
          var da = (reduced ? 0 : animTime * 6.5) + (ds / 3) * TAU;
          drawStarPoly(ctx, cos(da) * 30, -44 + sin(da) * 8, 8, 3.6, 5, ds === 1 ? '#00f5d4' : '#ffd32a', 2);
        }
      } else if (mascot === 'mech') {
        ctx.fillStyle = '#f72585';
        ctx.beginPath(); ctx.arc(-10 + trackX * 0.7, -1 + trackY * 0.5, 5.2, 0, TAU); ctx.fill();
        ctx.beginPath(); ctx.arc( 10 + trackX * 0.7, -1 + trackY * 0.5, 5.2, 0, TAU); ctx.fill();
      } else {
        var eyeH = blinkVal > 0.5 ? 1.5 : 8.5;
        for (var es = -1; es <= 1; es += 2) {
          var ex2 = es * 10;
          // Pirate eyepatch on left eye
          if (mascot === 'pirate' && es < 0) {
            ctx.beginPath(); ctx.arc(ex2, -1, 8.5, 0, TAU); fillStroke(ctx, '#0f172a', 2.5);
            continue;
          }
          ctx.fillStyle = mascot === 'ninja' ? '#00f5d4' : '#ffffff';
          ctx.beginPath(); ctx.ellipse(ex2, -1, 7.5, eyeH, 0, 0, TAU); ctx.fill();
          ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.stroke();
          if (eyeH > 3) {
            ctx.fillStyle = INK;
            ctx.beginPath(); ctx.arc(ex2 + trackX, -1 + trackY, 3.8, 0, TAU); ctx.fill();
            ctx.fillStyle = '#ffffff';
            ctx.beginPath(); ctx.arc(ex2 + trackX + 1.4, -2.6 + trackY, 1.4, 0, TAU); ctx.fill();
          }
        }
      }

      // Expressive Mouth / King Mustache
      if (mascot === 'king') {
        ctx.beginPath();
        ctx.moveTo(0, 10); ctx.quadraticCurveTo(-12, 6, -18, 14); ctx.quadraticCurveTo(-8, 17, 0, 12);
        ctx.quadraticCurveTo(8, 17, 18, 14); ctx.quadraticCurveTo(12, 6, 0, 10);
        fillStroke(ctx, '#f8fafc', 2.2);
      } else if (mascot !== 'ninja' && mascot !== 'mech') {
        ctx.fillStyle = INK;
        if (kState === 'dizzy' || kState === 'sad') {
          ctx.beginPath(); ctx.arc(0, 15, 6, 0, TAU); ctx.fill();
        } else if (kState === 'taunt' || kState === 'celebrate') {
          ctx.beginPath(); ctx.arc(0, 10, 9, 0, PI); ctx.fill();
        } else {
          ctx.strokeStyle = INK; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(-7, 13); ctx.quadraticCurveTo(0, 16, 7, 13); ctx.stroke();
        }
      }

      ctx.restore();
      ctx.restore();
    }

    function drawForegroundStriker(st, aim, duoShooterTeam, reduced) {
      var stState = (st && st.state) || 'ready';
      var prog = clamp(st && st.progress != null ? st.progress : 0, 0, 1);
      var jersey = duoShooterTeam != null ? (duoShooterTeam === 0 ? '#38bdf8' : '#fb7185') : '#10b981';

      // Poised left-behind the ball so sightline to goal & timing ring stays 100% unobstructed!
      var sx = 492, sy = 674;
      var lean = 0, kickAng = -0.25, armAng = 0.25;
      if (stState === 'run') {
        sx = lerp(478, 568, prog);
        sy = lerp(686, 654, prog) - abs(sin(prog * PI * 3)) * 16;
        lean = 0.16;
        kickAng = sin(prog * PI * 3) * 0.72;
        armAng = -kickAng;
      } else if (stState === 'kick') {
        sx = 574; sy = 650;
        lean = 0.22;
        kickAng = 1.18;
        armAng = -0.85;
      } else if (stState === 'celebrate') {
        sx = 548;
        sy = 662 - (reduced ? 12 : abs(sin(animTime * 9.5)) * 34);
        armAng = -2.45;
      } else if (stState === 'sad') {
        sx = 532; sy = 672;
        lean = 0.28;
        armAng = 0.65;
      } else if (aim && aim.charging) {
        var coil = 1 - clamp(aim.timingRing != null ? aim.timingRing : 0.5, 0, 1);
        sx = 492 - coil * 10;
        sy = 674 + coil * 4;
        lean = -0.08 - coil * 0.10;
        kickAng = -0.35 - coil * 0.55;
      }

      // Ground shadow
      ctx.drawImage(stamps.shadow, sx - 52, sy - 10, 104, 28);

      // Comic Kick Smear-Arc!
      if (kickSmearTimer > 0 && !reduced) {
        ctx.save();
        ctx.globalAlpha = clamp(kickSmearTimer * 3.8, 0, 0.9);
        ctx.strokeStyle = '#fff9c4';
        ctx.lineWidth = 18 * kickSmearTimer * 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(sx + 48, sy - 38, 66, -0.55, 0.75);
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(sx, sy - 68);
      ctx.rotate(lean);

      // Back kicking leg (right leg)
      ctx.save();
      ctx.translate(10, 24);
      ctx.rotate(-kickAng);
      rRect(ctx, -9, 0, 18, 44, 7); fillStroke(ctx, '#ffffff', 3.4);
      rRect(ctx, -6, 36, 26, 15, 6); fillStroke(ctx, '#ff4757', 3.4);
      ctx.restore();

      // Plant leg (left leg)
      ctx.save();
      ctx.translate(-12, 24);
      ctx.rotate(0.14);
      rRect(ctx, -9, 0, 18, 44, 7); fillStroke(ctx, '#ffffff', 3.4);
      rRect(ctx, -8, 36, 24, 15, 6); fillStroke(ctx, '#1e293b', 3.4);
      ctx.restore();

      // Shorts & Jersey (seen from sporty 3/4 rear angle)
      rRect(ctx, -24, 10, 48, 24, 9); fillStroke(ctx, '#0f172a', 3.5);
      rRect(ctx, -28, -32, 56, 48, 15); fillStroke(ctx, jersey, 3.8);
      rRect(ctx, -16, -20, 32, 10, 4); ctx.fillStyle = '#fef08a'; ctx.fill();
      rRect(ctx, -10, -4, 20, 14, 4); ctx.fillStyle = '#ffffff'; ctx.fill();

      // Arms
      for (var s = -1; s <= 1; s += 2) {
        ctx.save();
        ctx.translate(s * 26, -20);
        ctx.rotate(stState === 'celebrate' ? s * -2.35 : (s < 0 ? armAng : -armAng * 0.8));
        rRect(ctx, -8, 0, 16, 38, 7); fillStroke(ctx, '#ffc89b', 3.2);
        rRect(ctx, -9, 0, 18, 16, 6); fillStroke(ctx, jersey, 3.2);
        ctx.restore();
      }

      // Head + Spiky Sporty Hair + Yellow Headband Tails
      ctx.beginPath(); ctx.arc(0, -54, 25, 0, TAU); fillStroke(ctx, '#ffc89b', 3.6);
      ctx.beginPath(); ctx.arc(0, -57, 25, PI * 0.9, TAU + PI * 0.1); fillStroke(ctx, '#1e272e', 3.4);
      // Hair tufts
      ctx.beginPath(); ctx.moveTo(-12, -78); ctx.lineTo(-4, -92); ctx.lineTo(6, -79); ctx.lineTo(16, -89); ctx.lineTo(20, -72); ctx.closePath();
      fillStroke(ctx, '#1e272e', 3);
      // Headband + trailing tails
      rRect(ctx, -25, -66, 50, 9, 4); fillStroke(ctx, '#ffd32a', 2.8);
      ctx.beginPath(); ctx.moveTo(-18, -60); ctx.lineTo(-36, -50); ctx.lineTo(-32, -43); ctx.lineTo(-14, -55); ctx.closePath();
      fillStroke(ctx, '#ffd32a', 2.4);

      ctx.restore();
    }

    function drawRivalBossStriker(st, mascot, reduced) {
      var mm = MASCOT_META[mascot] || MASCOT_META.tiger;
      var prog = clamp(st && st.progress != null ? st.progress : 0, 0, 1);
      var stState = (st && st.state) || 'ready';
      var sx = lerp(572, 624, prog);
      var sy = lerp(368, 392, prog);
      var sc = lerp(0.56, 0.76, prog);
      var bob = (stState === 'run' && !reduced) ? abs(sin(prog * PI * 4)) * 12 : 0;

      ctx.drawImage(stamps.shadow, sx - 36 * sc, sy - 6 * sc, 72 * sc, 20 * sc);

      ctx.save();
      ctx.translate(sx, sy - 46 * sc - bob);
      ctx.scale(sc, sc);

      // Legs
      var stride = stState === 'run' ? sin(prog * PI * 4) * 0.55 : (stState === 'kick' ? 0.95 : 0.12);
      ctx.save(); ctx.translate(-10, 22); ctx.rotate(-stride);
      rRect(ctx, -7, 0, 14, 34, 6); fillStroke(ctx, '#ffffff', 3.2);
      rRect(ctx, -9, 28, 18, 12, 5); fillStroke(ctx, mm.secondary, 3);
      ctx.restore();
      ctx.save(); ctx.translate(10, 22); ctx.rotate(stride);
      rRect(ctx, -7, 0, 14, 34, 6); fillStroke(ctx, '#ffffff', 3.2);
      rRect(ctx, -9, 28, 18, 12, 5); fillStroke(ctx, '#ff4757', 3);
      ctx.restore();

      // Torso & Head
      rRect(ctx, -24, -26, 48, 50, 13); fillStroke(ctx, mm.primary, 3.6);
      rRect(ctx, -18, -10, 36, 10, 4); ctx.fillStyle = mm.accent; ctx.fill();
      ctx.beginPath(); ctx.arc(0, -48, 22, 0, TAU); fillStroke(ctx, mascot === 'ninja' ? '#4c1d95' : mm.skin, 3.5);
      // Mini boss crown/hat/ears silhouette
      if (mascot === 'king') {
        ctx.beginPath(); ctx.moveTo(-18, -62); ctx.lineTo(-20, -82); ctx.lineTo(0, -86); ctx.lineTo(20, -82); ctx.lineTo(18, -62); ctx.closePath();
        fillStroke(ctx, '#ffd32a', 3);
      } else if (mascot === 'pirate') {
        ctx.beginPath(); ctx.moveTo(-30, -60); ctx.quadraticCurveTo(0, -88, 30, -60); ctx.closePath();
        fillStroke(ctx, '#0f172a', 3.2);
      } else if (mascot === 'tiger') {
        ctx.beginPath(); ctx.arc(-18, -64, 9, 0, TAU); fillStroke(ctx, '#ff9f1a', 3);
        ctx.beginPath(); ctx.arc( 18, -64, 9, 0, TAU); fillStroke(ctx, '#ff9f1a', 3);
      } else if (mascot === 'mech') {
        rRect(ctx, -16, -54, 32, 12, 5); fillStroke(ctx, '#0f172a', 2.8);
        ctx.fillStyle = '#f72585'; ctx.fillRect(-10, -50, 20, 4);
      } else if (mascot === 'ninja') {
        rRect(ctx, -22, -62, 44, 7, 3); fillStroke(ctx, '#00f5d4', 2.6);
      }
      ctx.restore();
    }

    function drawSingleGlove(side, skin, spread, parryGlow) {
      // Drawn centered at palm (0,0), side = -1 (left glove) or +1 (right glove)
      ctx.save();
      ctx.scale(side, 1);

      if (parryGlow > 0) {
        ctx.globalAlpha = clamp(parryGlow, 0, 1) * 0.75;
        ctx.drawImage(stamps.gold, -110, -115, 220, 220);
        ctx.globalAlpha = 1;
      }

      // Wrist cuff & strap
      rRect(ctx, -38, 42, 76, 38, 12);
      fillStroke(ctx, skin.cuff, 5);
      rRect(ctx, -44, 52, 88, 16, 7);
      fillStroke(ctx, skin.strap, 4.2);

      // 4 Chunky Rounded Fingers (spread wider during parryTimer > 0!)
      var fXs = [-32, -11, 11, 31];
      var fHs = [56, 66, 62, 50];
      var fAngs = [-0.18 - spread * 0.16, -0.05 - spread * 0.06, 0.06 + spread * 0.06, 0.20 + spread * 0.16];
      for (var fi = 0; fi < 4; fi++) {
        ctx.save();
        ctx.translate(fXs[fi], -22);
        ctx.rotate(fAngs[fi]);
        rRect(ctx, -12, -fHs[fi], 24, fHs[fi] + 14, 12);
        fillStroke(ctx, skin.palm, 4.8);
        // Glossy fingertip highlight
        ctx.fillStyle = skin.hi;
        ctx.beginPath(); ctx.ellipse(0, -fHs[fi] + 14, 5.5, 8, 0, 0, TAU); ctx.fill();
        ctx.restore();
      }

      // Chunky Inner Thumb pointing toward center (-X in local coords because side flips!)
      ctx.save();
      ctx.translate(-42, 8);
      ctx.rotate(-0.62 - spread * 0.22);
      rRect(ctx, -13, -46, 26, 52, 13);
      fillStroke(ctx, skin.palm, 4.8);
      ctx.fillStyle = skin.hi;
      ctx.beginPath(); ctx.ellipse(0, -32, 5, 7, 0, 0, TAU); ctx.fill();
      ctx.restore();

      // Big Padded Glove Palm
      rRect(ctx, -46, -34, 92, 82, 28);
      fillStroke(ctx, skin.palm, 5.2);

      // Inner padded grip patch + skin pattern
      rRect(ctx, -32, -18, 64, 50, 18);
      ctx.fillStyle = skin.back;
      ctx.fill();
      ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke();

      if (skin.style === 'star') {
        drawStarPoly(ctx, 0, 7, 16, 7, 5, skin.accent, 2.6);
      } else if (skin.style === 'stripes') {
        ctx.strokeStyle = skin.accent; ctx.lineWidth = 5; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(14, 0); ctx.moveTo(-16, 8); ctx.lineTo(18, 12); ctx.moveTo(-12, 22); ctx.lineTo(14, 24); ctx.stroke();
      } else if (skin.style === 'cyber') {
        ctx.strokeStyle = skin.accent; ctx.lineWidth = 4.5;
        ctx.beginPath(); ctx.moveTo(-18, 14); ctx.lineTo(0, -6); ctx.lineTo(18, 14); ctx.stroke();
        ctx.fillStyle = skin.hi; ctx.beginPath(); ctx.arc(0, 14, 5, 0, TAU); ctx.fill();
      } else if (skin.style === 'frost') {
        ctx.strokeStyle = skin.accent; ctx.lineWidth = 3.5;
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, 24); ctx.moveTo(-15, 7); ctx.lineTo(15, 7); ctx.moveTo(-11, -4); ctx.lineTo(11, 18); ctx.moveTo(11, -4); ctx.lineTo(-11, 18); ctx.stroke();
      } else if (skin.style === 'lava') {
        ctx.strokeStyle = skin.accent; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(-4, 6); ctx.lineTo(-10, 22); ctx.moveTo(14, -8); ctx.lineTo(4, 8); ctx.lineTo(16, 20); ctx.stroke();
      } else if (skin.style === 'crown') {
        ctx.beginPath(); ctx.moveTo(-16, 16); ctx.lineTo(-18, -4); ctx.lineTo(-6, 6); ctx.lineTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(18, -4); ctx.lineTo(16, 16); ctx.closePath();
        fillStroke(ctx, '#ffd32a', 2.4);
      }

      ctx.restore();
    }

    function drawFirstPersonGloves(gloves, reduced) {
      var skin = GLOVE_PALETTES[gloveSkinId] || GLOVE_PALETTES.classic;
      var pt = goalToScreen(smoothGloveX, smoothGloveY, 'keep');
      var parryOn = gloves && gloves.parryTimer > 0;
      var catchFlash = gloves && gloves.catchFlash > 0 ? gloves.catchFlash : 0;
      var spread = parryOn ? 1 : (catchFlash > 0 ? 0.6 : 0);
      var gap = parryOn ? 88 : (catchFlash > 0 ? 58 : 74);
      var reachTilt = clamp(smoothGloveX * 0.28, -0.34, 0.34);
      var bob = reduced ? 0 : sin(animTime * 4.2) * 5;
      var sc = parryOn ? 1.12 : 1.0;

      ctx.save();
      ctx.translate(pt.x, pt.y + bob);
      ctx.rotate(reachTilt);
      ctx.scale(sc, sc);

      // Left Glove
      ctx.save();
      ctx.translate(-gap, 0);
      ctx.rotate(-0.14 - spread * 0.12);
      drawSingleGlove(-1, skin, spread, parryOn ? 0.9 : catchFlash);
      ctx.restore();

      // Right Glove
      ctx.save();
      ctx.translate(gap, 0);
      ctx.rotate(0.14 + spread * 0.12);
      drawSingleGlove(1, skin, spread, parryOn ? 0.9 : catchFlash);
      ctx.restore();

      ctx.restore();
    }

    function drawKeeperGoalFrame() {
      var x0 = KEEP_GOAL.x0, x1 = KEEP_GOAL.x1, y0 = KEEP_GOAL.y0, y1 = KEEP_GOAL.y1;
      // Subtle corner net webbing framing edges of viewport!
      ctx.save();
      ctx.strokeStyle = 'rgba(241,248,255,0.42)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (var i = 0; i <= 7; i++) {
        var u = i / 7;
        // Left side net
        ctx.moveTo(0, lerp(y0 - 20, LH, u)); ctx.lineTo(x0, lerp(y0, y1, u));
        // Right side net
        ctx.moveTo(LW, lerp(y0 - 20, LH, u)); ctx.lineTo(x1, lerp(y0, y1, u));
      }
      for (var j = 0; j <= 10; j++) {
        var v = j / 10;
        ctx.moveTo(lerp(0, LW, v), 0); ctx.lineTo(lerp(x0, x1, v), y0);
      }
      ctx.stroke();

      // Chunky Foreground Outer Goalposts & Crossbar
      var pw = 24;
      rRect(ctx, x0 - pw, y0 - pw, pw, (y1 - y0) + pw + 32, 8);
      fillStroke(ctx, '#f8fafc', 5);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(x0 - 8, y0, 5, y1 - y0 + 26);

      rRect(ctx, x1, y0 - pw, pw, (y1 - y0) + pw + 32, 8);
      fillStroke(ctx, '#f8fafc', 5);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(x1 + 3, y0, 5, y1 - y0 + 26);

      rRect(ctx, x0 - pw, y0 - pw, (x1 - x0) + pw * 2, pw, 8);
      fillStroke(ctx, '#ffffff', 5);
      ctx.fillStyle = '#cbd5e1'; ctx.fillRect(x0 - pw + 8, y0 - 7, (x1 - x0) + pw * 2 - 16, 5);
      ctx.restore();
    }

    function drawTelegraphRing(tel, reduced) {
      if (!tel || !tel.active) return;
      var pt = goalToScreen(tel.shownGx || 0, tel.shownGy != null ? tel.shownGy : 0.5, 'keep');
      var prog = clamp(tel.progress || 0, 0, 1);
      var baseR = (tel.radius || 0.28) * 165;
      var shrinkR = lerp(baseR * 1.9, baseR * 0.72, prog);
      var col = tel.isPanenka ? '#00f5d4' : (tel.feintSwitched ? '#ffd32a' : '#ff4757');

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.drawImage(tel.isPanenka ? stamps.cyan : stamps.gold, -baseR * 1.4, -baseR * 1.4, baseR * 2.8, baseR * 2.8);

      // Outer pulsing target ring
      ctx.strokeStyle = INK; ctx.lineWidth = 9;
      ctx.beginPath(); ctx.arc(0, 0, baseR, 0, TAU); ctx.stroke();
      ctx.strokeStyle = col; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(0, 0, baseR, 0, TAU); ctx.stroke();

      // Shrinking lock-in timing ring
      ctx.setLineDash(tel.isPanenka ? [12, 8] : []);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, shrinkR, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);

      // Center dot
      ctx.beginPath(); ctx.arc(0, 0, 9, 0, TAU); fillStroke(ctx, col, 3);
      ctx.restore();

      // Bright yellow "!" comic feint burst when feintSwitched triggers!
      if ((tel.feintSwitched || feintPopTimer > 0) && !reduced) {
        var popScale = feintPopTimer > 0 ? (1 + sin(feintPopTimer * 18) * 0.14) : 1;
        ctx.save();
        ctx.translate(pt.x, pt.y - baseR - 30);
        ctx.scale(popScale, popScale);
        drawStarPoly(ctx, 0, 0, 34, 20, 8, '#ffd32a', 3.5);
        ctx.fillStyle = INK;
        ctx.direction = 'rtl';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '900 34px Fredoka, sans-serif';
        ctx.fillText('!', 0, 2);
        ctx.restore();
      }
    }

    function drawStrikeAimUI(aim, superMeter, reduced) {
      if (!aim) return;
      var style = aim.style || 'power';
      var zoneIdx = aim.zone != null ? aim.zone : coordToZone(aim.gx || 0, aim.gy || 0.5);

      // Subtle 6-zone hover highlights inside goal
      var cellW = (STRIKE_GOAL.x1 - STRIKE_GOAL.x0) / 3;
      var cellH = (STRIKE_GOAL.y1 - STRIKE_GOAL.y0) / 2;
      for (var z = 0; z < 6; z++) {
        var col = z % 3, row = (z >= 3) ? 1 : 0;
        var zx = STRIKE_GOAL.x0 + col * cellW + 8;
        var zy = STRIKE_GOAL.y0 + row * cellH + 8;
        var isSel = z === zoneIdx;
        rRect(ctx, zx, zy, cellW - 16, cellH - 16, 14);
        ctx.fillStyle = isSel
          ? (style === 'super' ? 'rgba(0,245,212,0.20)' : style === 'panenka' ? 'rgba(56,189,248,0.18)' : 'rgba(255,211,42,0.16)')
          : 'rgba(255,255,255,0.04)';
        ctx.fill();
        ctx.strokeStyle = isSel ? 'rgba(255,255,255,0.45)' : 'rgba(255,255,255,0.10)';
        ctx.lineWidth = isSel ? 2.5 : 1.5;
        ctx.stroke();
      }

      // Crisp Target Crosshair & Visible Curved Target Arc from penalty spot to (aim.gx, aim.gy)
      var pt = goalToScreen(aim.gx || 0, aim.gy != null ? aim.gy : 0.5, 'strike');
      var pulse = reduced ? 1 : (1 + sin(animTime * 6.5) * 0.08);
      var cCol = style === 'super' ? '#00f5d4' : (style === 'panenka' ? '#38bdf8' : (aim.sweetSpot ? '#2ed573' : '#ffd32a'));

      // Visible dotted shot trajectory arc from ball spot to target crosshair
      var sx0 = STRIKE_GOAL.spotX, sy0 = STRIKE_GOAL.spotY;
      var arcLift = style === 'panenka' ? 145 : (style === 'super' ? 24 : 68);
      var ctrlX = (sx0 + pt.x) * 0.5, ctrlY = (sy0 + pt.y) * 0.5 - arcLift;
      ctx.save();
      ctx.lineCap = 'round';
      ctx.setLineDash([12, 12]);
      ctx.lineDashOffset = reduced ? 0 : -(animTime * 48);
      ctx.strokeStyle = 'rgba(20,27,61,0.48)'; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.quadraticCurveTo(ctrlX, ctrlY, pt.x, pt.y); ctx.stroke();
      ctx.strokeStyle = cCol; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(sx0, sy0); ctx.quadraticCurveTo(ctrlX, ctrlY, pt.x, pt.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.scale(pulse, pulse);
      ctx.strokeStyle = INK; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.stroke();
      ctx.strokeStyle = cCol; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, 26, 0, TAU); ctx.stroke();
      // Crosshair ticks
      ctx.beginPath();
      ctx.moveTo(-36, 0); ctx.lineTo(-16, 0); ctx.moveTo(16, 0); ctx.lineTo(36, 0);
      ctx.moveTo(0, -36); ctx.lineTo(0, -16); ctx.moveTo(0, 16); ctx.lineTo(0, 36);
      ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.stroke();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.8; ctx.stroke();
      ctx.beginPath(); ctx.arc(0, 0, 5.5, 0, TAU); fillStroke(ctx, cCol, 2.2);
      ctx.restore();

      // Shrinking Bullseye Timing Ring around the penalty ball at (640, 622)!
      var bx = STRIKE_GOAL.spotX, by = STRIKE_GOAL.spotY;
      var tr = clamp(aim.timingRing != null ? aim.timingRing : 0.72, 0, 1);
      var sweet = !!aim.sweetSpot;
      var charging = !!aim.charging;

      ctx.save();
      ctx.translate(bx, by);

      if (style === 'super' || (superMeter >= 100 && style === 'super')) {
        ctx.drawImage(stamps.cyan, -92, -92, 184, 184);
        // Crackling lightning aura!
        if (!reduced) {
          ctx.strokeStyle = '#00f5d4'; ctx.lineWidth = 3.2;
          for (var lb = 0; lb < 6; lb++) {
            var la = (lb / 6) * TAU + animTime * 7;
            ctx.beginPath();
            ctx.moveTo(cos(la) * 32, sin(la) * 32);
            ctx.lineTo(cos(la + 0.18) * 52, sin(la + 0.18) * 52);
            ctx.lineTo(cos(la - 0.12) * 72, sin(la - 0.12) * 72);
            ctx.stroke();
          }
        }
      } else if (sweet && charging) {
        ctx.drawImage(stamps.emerald, -84, -84, 168, 168);
      }

      // Sweet-spot inner target band (r = 38)
      ctx.strokeStyle = 'rgba(20,27,61,0.55)'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.stroke();
      ctx.strokeStyle = style === 'panenka' ? '#38bdf8' : (sweet ? '#2ed573' : '#ffd32a');
      ctx.lineWidth = 5;
      if (style === 'panenka') ctx.setLineDash([10, 7]);
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.stroke();
      ctx.setLineDash([]);

      // Live oscillating outer ring
      var ringR = charging ? (34 + tr * 56) : (58 + (reduced ? 0 : sin(animTime * 4) * 4));
      var rCol = style === 'super' ? '#00f5d4' : (style === 'panenka' ? '#7dd3fc' : (sweet ? '#2ed573' : '#ffd32a'));
      ctx.strokeStyle = INK; ctx.lineWidth = 8.5;
      ctx.beginPath(); ctx.arc(0, 0, ringR, 0, TAU); ctx.stroke();
      ctx.strokeStyle = rCol; ctx.lineWidth = 4.5;
      ctx.beginPath(); ctx.arc(0, 0, ringR, 0, TAU); ctx.stroke();

      ctx.restore();
    }

    // Visible goal-line glove indicator for turn-based 2P keeper (← ↑ →)
    function drawDuoKeeperIndicator(duoObj, phase, reduced) {
      if (!duoObj) return;
      var kLane = duoObj.keeperLane | 0;
      var kTeam = duoObj.keeper | 0;
      var teamCol = kTeam === 0 ? '#38bdf8' : '#fb7185';
      var lanes = [
        { lane: -1, gx: -0.78, sym: '←' },
        { lane: 0,  gx: 0,     sym: '↑' },
        { lane: 1,  gx: 0.78,  sym: '→' }
      ];
      var lineY = STRIKE_GOAL.y1 + 22;
      ctx.save();
      for (var i = 0; i < lanes.length; i++) {
        var ln = lanes[i];
        var lp = goalToScreen(ln.gx, 0.08, 'strike');
        var active = ln.lane === kLane;
        var bob = (active && !reduced) ? sin(animTime * 8) * 3 : 0;
        var rw = active ? 76 : 56, rh = active ? 32 : 24;
        rRect(ctx, lp.x - rw / 2, lineY - rh / 2 + bob, rw, rh, rh / 2);
        ctx.fillStyle = active ? teamCol : 'rgba(20,27,61,0.68)';
        ctx.fill();
        ctx.lineWidth = active ? 4 : 2.5;
        ctx.strokeStyle = active ? '#ffffff' : 'rgba(255,255,255,0.4)';
        ctx.stroke();
        ctx.font = '700 ' + (active ? '20' : '16') + 'px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(active ? ('🧤 ' + ln.sym) : ln.sym, lp.x, lineY + 1 + bob);
        if (active) {
          // Upward pointer chevron toward the goal line
          ctx.beginPath();
          ctx.moveTo(lp.x, lineY - rh / 2 - 11 + bob);
          ctx.lineTo(lp.x - 9, lineY - rh / 2 - 1 + bob);
          ctx.lineTo(lp.x + 9, lineY - rh / 2 - 1 + bob);
          ctx.closePath();
          fillStroke(ctx, '#ffd32a', 2.5);
        }
      }
      ctx.restore();
    }

    function drawGoldenCatchBurst(reduced) {
      if (goldenBurstTimer <= 0) return;
      var alpha = clamp(goldenBurstTimer * 2.2, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      // Radial anime/comic speed-lines bursting from catch point!
      if (!reduced) {
        ctx.translate(goldenBurstX, goldenBurstY);
        for (var i = 0; i < SPEED_LINES.length; i++) {
          var sl = SPEED_LINES[i];
          var a = sl.ang + animTime * 0.6;
          ctx.strokeStyle = (i & 1) ? '#ffd32a' : '#ffffff';
          ctx.lineWidth = sl.w;
          ctx.beginPath();
          ctx.moveTo(cos(a) * sl.r0, sin(a) * sl.r0);
          ctx.lineTo(cos(a) * sl.r1, sin(a) * sl.r1);
          ctx.stroke();
        }
        drawStarPoly(ctx, 0, 0, 118 * alpha + 30, 56 * alpha + 14, 10, 'rgba(255,211,42,0.52)', 4);
      }
      ctx.restore();
    }

    function drawParticles(dt, reduced) {
      if (activeParts <= 0) return;
      for (var i = activeParts - 1; i >= 0; i--) {
        var p = parts[i];
        p.life -= dt;
        if (p.life <= 0) {
          activeParts--;
          if (i < activeParts) {
            var tmp = parts[i];
            parts[i] = parts[activeParts];
            parts[activeParts] = tmp;
          }
          continue;
        }
        if (!reduced) {
          p.vy += p.g * dt;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.rot += p.vrot * dt;
        }
        var u = clamp(p.life / p.maxLife, 0, 1);
        ctx.save();
        ctx.globalAlpha = min(1, u * 1.4);
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        if (p.kind === 1) {
          drawStarPoly(ctx, 0, 0, p.sz * u, p.sz * 0.45 * u, 5, p.col, 2);
        } else if (p.kind === 2) {
          ctx.fillStyle = p.col;
          ctx.fillRect(-p.sz * 1.2, -p.sz * 0.28, p.sz * 2.4, p.sz * 0.56);
        } else if (p.kind === 3) {
          ctx.fillStyle = p.col;
          ctx.beginPath(); ctx.arc(0, 0, p.sz * (1.2 - u * 0.5), 0, TAU); ctx.fill();
        } else {
          ctx.fillStyle = p.col;
          ctx.strokeStyle = INK; ctx.lineWidth = 1.6;
          ctx.fillRect(-p.sz * 0.55, -p.sz * 0.35, p.sz * 1.1, p.sz * 0.7);
          ctx.strokeRect(-p.sz * 0.55, -p.sz * 0.35, p.sz * 1.1, p.sz * 0.7);
        }
        ctx.restore();
      }
    }

    function drawTrail(style) {
      if (trailCount < 2) return;
      ctx.save();
      for (var i = trailCount - 1; i >= 1; i--) {
        var pt = trailPts[i];
        var frac = 1 - i / trailCount;
        var col = style === 'super' ? ((i & 1) ? '#00f5d4' : '#ffd32a')
          : style === 'panenka' ? CONFETTI_COLS[i % 6]
          : 'rgba(255,255,255,0.75)';
        ctx.globalAlpha = frac * 0.55;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, max(2, pt.r * frac * 0.85), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    /* ---------------------------------------------------- Event Triggers */
    function triggerEvent(ev) {
      if (!ev || !ev.type) return;
      var reduced = !!(Kit.motion && Kit.motion.reduced());
      var t = ev.type;
      var i, a, sp, pt;

      if (t === 'kick') {
        trailCount = 0;
        kickSmearTimer = 0.24;
        addShake(ev.style === 'super' ? 0.38 : 0.16);
        if (!reduced && currentRole !== 'keep') {
          for (i = 0; i < 12; i++) {
            a = rnd() * TAU; sp = 60 + rnd() * 190;
            spawnPart(STRIKE_GOAL.spotX + rndBi() * 14, STRIKE_GOAL.spotY + 12, cos(a) * sp, -abs(sin(a)) * sp - 40, 7 + rnd() * 5, (i % 3 === 0) ? '#ffffff' : (ev.style === 'super' ? '#00f5d4' : '#7bed9f'), 3, 0.38 + rnd() * 0.18, 260);
          }
        }
      } else if (t === 'feint') {
        feintPopTimer = 0.55;
        addShake(0.14);
        if (!reduced) {
          pt = goalToScreen(ev.gx || 0, ev.gy != null ? ev.gy : 0.5, 'keep');
          feintPopX = pt.x; feintPopY = pt.y;
          for (i = 0; i < 10; i++) {
            a = (i / 10) * TAU; sp = 140 + rnd() * 180;
            spawnPart(pt.x, pt.y, cos(a) * sp, sin(a) * sp, 10, '#ffd32a', 1, 0.42, 120);
          }
        }
      } else if (t === 'postHit') {
        goalShudder = 1.0;
        addShake(0.42);
        if (!reduced) {
          pt = goalToScreen(ev.gx || 0, ev.gy != null ? ev.gy : 0.95, currentRole);
          for (i = 0; i < 18; i++) {
            a = rnd() * TAU; sp = 140 + rnd() * 340;
            spawnPart(pt.x, pt.y, cos(a) * sp, sin(a) * sp - 60, 9, (i & 1) ? '#fff799' : '#ffffff', 2, 0.38 + rnd() * 0.2, 420);
          }
        }
      } else if (t === 'save') {
        var isGold = !!ev.goldenCatch;
        addShake(isGold ? 0.44 : 0.24);
        pt = goalToScreen(ev.gx || 0, ev.gy != null ? ev.gy : 0.5, currentRole);
        if (isGold) {
          goldenBurstTimer = 0.52;
          goldenBurstX = pt.x;
          goldenBurstY = pt.y;
        }
        if (!reduced) {
          var cnt = isGold ? 28 : 14;
          for (i = 0; i < cnt; i++) {
            a = (i / cnt) * TAU + rnd() * 0.2;
            sp = (isGold ? 180 : 120) + rnd() * 280;
            spawnPart(pt.x, pt.y, cos(a) * sp, sin(a) * sp - 40, isGold ? 13 : 9, (i & 1) ? '#ffd32a' : '#00f5d4', (i % 3 === 0) ? 1 : 2, 0.48 + rnd() * 0.28, 320);
          }
        }
      } else if (t === 'goal') {
        pt = goalToScreen(ev.gx || 0, ev.gy != null ? ev.gy : 0.5, currentRole);
        localNetHit.active = true;
        localNetHit.gx = ev.gx || 0;
        localNetHit.gy = ev.gy != null ? ev.gy : 0.5;
        localNetHit.strength = ev.style === 'super' ? 1.5 : 1.05;
        localNetHit.age = 0;
        addShake(ev.style === 'super' ? 0.45 : 0.28);
        if (!reduced) {
          // Twin goalpost confetti cannons!
          for (var side = -1; side <= 1; side += 2) {
            var cx = side < 0 ? (currentRole === 'keep' ? 140 : 300) : (currentRole === 'keep' ? 1140 : 980);
            var cy = currentRole === 'keep' ? 560 : 410;
            for (i = 0; i < 24; i++) {
              spawnPart(cx + rndBi() * 14, cy, -side * (90 + rnd() * 240) + rndBi() * 80, -(320 + rnd() * 340), 10 + rnd() * 6, CONFETTI_COLS[i % CONFETTI_COLS.length], 0, 1.0 + rnd() * 0.55, 420);
            }
          }
          // Star burst at scoring point
          for (i = 0; i < 12; i++) {
            a = (i / 12) * TAU; sp = 140 + rnd() * 220;
            spawnPart(pt.x, pt.y, cos(a) * sp, sin(a) * sp - 60, 12, (i & 1) ? '#ffd32a' : '#00f5d4', 1, 0.62, 240);
          }
        }
      } else if (t === 'superReady') {
        if (!reduced) {
          for (i = 0; i < 14; i++) {
            a = (i / 14) * TAU;
            spawnPart(STRIKE_GOAL.spotX, STRIKE_GOAL.spotY, cos(a) * 190, sin(a) * 190, 11, (i & 1) ? '#00f5d4' : '#ffd32a', 1, 0.5, 80);
          }
        }
      } else if (t === 'turnStart') {
        trailCount = 0;
        localNetHit.active = false;
      }
    }

    /* ---------------------------------------------------- Main Frame Render */
    function render(simState, uiState, dt) {
      simState = simState || {};
      uiState = uiState || {};
      var stepDt = clamp(dt > 0 ? dt : 1 / 60, 0, 0.1);
      var reduced = !!(uiState.reducedMotion || (Kit.motion && Kit.motion.reduced()));
      var attract = !!uiState.attract;
      animTime += stepDt;

      // Update timers
      if (goalShudder > 0) goalShudder = max(0, goalShudder - stepDt * 2.6);
      if (goldenBurstTimer > 0) goldenBurstTimer = max(0, goldenBurstTimer - stepDt);
      if (feintPopTimer > 0) feintPopTimer = max(0, feintPopTimer - stepDt);
      if (kickSmearTimer > 0) kickSmearTimer = max(0, kickSmearTimer - stepDt);
      if (localNetHit.active) {
        localNetHit.age += stepDt;
        if (localNetHit.age > 1.6) localNetHit.active = false;
      }
      blinkTimer -= stepDt;
      if (blinkTimer <= 0) blinkTimer = 2.6 + rnd() * 2.4;
      blinkVal = blinkTimer < 0.12 ? 1 : 0;

      var role = simState.turnRole || 'strike';
      currentRole = role;
      var phase = simState.phase || 'aim';
      var theme = simState.theme || 'school';
      var mascot = simState.mascot || (simState.keeper && simState.keeper.mascot) || 'tiger';
      var isKeep = role === 'keep';

      // Smooth gloves tracking
      var gl = simState.gloves || {};
      var tgtGX = gl.gx != null ? gl.gx : 0;
      var tgtGY = gl.gy != null ? gl.gy : 0.42;
      smoothGloveX = reduced ? tgtGX : damp(smoothGloveX, tgtGX, 18, stepDt);
      smoothGloveY = reduced ? tgtGY : damp(smoothGloveY, tgtGY, 18, stepDt);

      // Compute camera shake
      var shX = 0, shY = 0;
      if (shakeTrauma > 0) {
        if (reduced) shakeTrauma = 0;
        else {
          shakeTrauma = max(0, shakeTrauma - stepDt * 2.8);
          var mag = shakeTrauma * shakeTrauma * 14;
          shX = sin(animTime * 68) * mag;
          shY = cos(animTime * 59) * mag;
        }
      }

      // Compute 180-degree camera flip transform during flipAnim (0..1)
      var flipA = clamp(simState.flipAnim != null ? simState.flipAnim : 0, 0, 1);
      var flipScaleX = 1;
      if (flipA > 0.01 && flipA < 0.99 && !reduced) {
        flipScaleX = max(0.08, abs(cos(flipA * PI)));
      }

      ctx.save();
      ctx.clearRect(0, 0, LW, LH);
      if (flipScaleX < 0.995) {
        ctx.translate(LW * 0.5, 0);
        ctx.scale(flipScaleX, 1);
        ctx.translate(-LW * 0.5, 0);
      }
      ctx.translate(shX, shY);

      // 1. Draw Lazily Pre-Baked Stadium Backdrop (1 drawImage, zero per-frame gradients!)
      ctx.drawImage(getBackdrop(theme, isKeep ? 'keep' : 'strike'), 0, 0, LW, LH);

      // 2. Render Striker View OR First-Person Keeper View
      var ball = simState.ball || {};
      var nh = (simState.netHit && simState.netHit.active) ? simState.netHit : (localNetHit.active ? localNetHit : null);
      var duoObj = simState.duo || null;
      var isDuoLive = !attract && simState.mode === 'duo' && !!duoObj;

      if (!isKeep) {
        /* ==================== STRIKER VIEW (1P Strike / 2P Duo / Title Attract) ==================== */
        drawStrikerGoalAndNet(nh, reduced);

        // Aim UI (1P Strike AND turn-based 2P Duo — visible target arc!)
        if (!attract && phase === 'aim' && role !== 'keep') {
          drawStrikeAimUI(simState.aim, simState.superMeter || 0, reduced);
        }

        // Boss Keeper (or P2/P1 Keeper in Duo)
        var lookGx = simState.aim ? (simState.aim.gx || 0) : (ball.gx || 0);
        var lookGy = simState.aim ? (simState.aim.gy != null ? simState.aim.gy : 0.5) : (ball.gy != null ? ball.gy : 0.5);
        var duoKeeperTeam = (simState.mode === 'duo' && duoObj) ? (duoObj.keeper | 0) : null;
        var duoShooterTeam = (simState.mode === 'duo' && duoObj) ? (duoObj.shooter | 0) : null;

        // If ball is deep inside net (z < 0), draw ball BEHIND keeper if keeper dove in front, otherwise draw keeper then ball
        var bz = ball.z != null ? ball.z : 1;
        var bVis = ball.visible !== false;
        var bT = clamp(1 - bz, 0, 1.18);
        var goalPt = goalToScreen(ball.gx || 0, ball.gy != null ? ball.gy : 0.5, 'strike');
        var bStyle = ball.style || (simState.aim && simState.aim.style) || 'power';
        var loftArc = bStyle === 'panenka' ? 165 : (bStyle === 'super' ? 16 : (40 + (1 - (ball.gy || 0.5)) * 22));
        var ballX = lerp(STRIKE_GOAL.spotX, goalPt.x, min(1, bT));
        var ballY = lerp(STRIKE_GOAL.spotY, goalPt.y, min(1, bT)) - sin(min(1, bT) * PI) * loftArc;
        if (bT > 1) ballY += (bT - 1) * 48; // drops softly in net pocket
        var ballR = lerp(28, 12.5, clamp(bT, 0, 1));
        var shadowX = lerp(STRIKE_GOAL.spotX, goalPt.x, min(1, bT));
        var shadowY = lerp(STRIKE_GOAL.spotY + 22, STRIKE_GOAL.y1 + 6, min(1, bT));

        if (phase === 'flight' && !reduced) {
          ballSpinAngle += (10 + abs(ball.spin || 0) * 14) * stepDt;
          // Push trail point
          var top = min(trailCount, TRAIL_CAP - 1);
          for (var tt = top; tt > 0; tt--) {
            trailPts[tt].x = trailPts[tt - 1].x;
            trailPts[tt].y = trailPts[tt - 1].y;
            trailPts[tt].r = trailPts[tt - 1].r;
          }
          trailPts[0].x = ballX; trailPts[0].y = ballY; trailPts[0].r = ballR;
          if (trailCount < TRAIL_CAP) trailCount++;
        } else if (attract && !reduced) {
          ballSpinAngle += 1.6 * stepDt;
          trailCount = 0;
        } else if (trailCount > 0) {
          trailCount = max(0, trailCount - 1);
        }

        if (bz < 0 && bVis) {
          drawTrail(bStyle);
          ctx.drawImage(stamps.shadow, shadowX - ballR * 1.1, shadowY - ballR * 0.4, ballR * 2.2, ballR * 0.8);
          drawSoccerBall(ballX, ballY, ballR, ballSpinAngle, bStyle);
        }

        drawBossKeeper(simState.keeper, mascot, lookGx, lookGy, reduced, duoKeeperTeam);

        // Visible goal-line glove indicator for 2P keeper during aim, runup & flight
        if (isDuoLive && (phase === 'aim' || phase === 'runup' || phase === 'flight')) {
          drawDuoKeeperIndicator(duoObj, phase, reduced);
        }

        // Foreground Cartoon Striker
        drawForegroundStriker(simState.striker, simState.aim, duoShooterTeam, reduced);

        if (bz >= 0 && bVis) {
          drawTrail(bStyle);
          ctx.drawImage(stamps.shadow, shadowX - ballR * 1.25, shadowY - ballR * 0.42, ballR * 2.5, ballR * 0.84);
          drawSoccerBall(ballX, ballY, ballR, ballSpinAngle, bStyle);
        }

        // Live Glove Preview floating gently on Shop screen!
        if (uiState.showGlovePreview) {
          ctx.save();
          ctx.translate(640, 340);
          ctx.scale(1.18, 1.18);
          var prevSkin = GLOVE_PALETTES[gloveSkinId] || GLOVE_PALETTES.classic;
          var pBob = reduced ? 0 : sin(animTime * 3.8) * 8;
          ctx.drawImage(stamps.gold, -180, -140 + pBob, 360, 280);
          ctx.save(); ctx.translate(-78, pBob); ctx.rotate(-0.16); drawSingleGlove(-1, prevSkin, 0.35, 0.35); ctx.restore();
          ctx.save(); ctx.translate( 78, pBob); ctx.rotate( 0.16); drawSingleGlove( 1, prevSkin, 0.35, 0.35); ctx.restore();
          ctx.restore();
        }
      } else {
        /* ==================== FIRST-PERSON GOALKEEPER VIEW ==================== */
        // Distant Rival Boss Striker at 11m spot (640, 392)
        drawRivalBossStriker(simState.striker, mascot, reduced);

        // Telegraph Target Ring (and feint "!" burst)
        drawTelegraphRing(simState.telegraph, reduced);

        // Incoming Soccer Ball scaling dramatically from r=11 (z=1) to r=54 (z=0)!
        var kbz = ball.z != null ? ball.z : 1;
        var kbVis = ball.visible !== false;
        var kbT = clamp(1 - kbz, 0, 1.04);
        var kbPersp = kbT * kbT * 0.55 + kbT * 0.45;
        var kbStyle = ball.style || 'power';
        var kGoalPt = goalToScreen(ball.gx || 0, ball.gy != null ? ball.gy : 0.5, 'keep');
        var kArc = kbStyle === 'panenka' ? 162 : (kbStyle === 'super' ? 16 : 52);
        var kbX, kbY, kbR;

        if (ball.stuckInGloves) {
          var glPt = goalToScreen(smoothGloveX, smoothGloveY, 'keep');
          kbX = glPt.x;
          kbY = glPt.y - 6;
          kbR = 46;
        } else {
          kbX = lerp(KEEP_GOAL.spotX, kGoalPt.x, kbPersp);
          kbY = lerp(KEEP_GOAL.spotY, kGoalPt.y, kbPersp) - sin(min(1, kbT) * PI) * kArc;
          kbR = lerp(11, 54, kbPersp);
        }

        if (phase === 'flight' && !ball.stuckInGloves && !reduced) {
          ballSpinAngle += 14 * stepDt;
          var kTop = min(trailCount, TRAIL_CAP - 1);
          for (var kt = kTop; kt > 0; kt--) {
            trailPts[kt].x = trailPts[kt - 1].x;
            trailPts[kt].y = trailPts[kt - 1].y;
            trailPts[kt].r = trailPts[kt - 1].r;
          }
          trailPts[0].x = kbX; trailPts[0].y = kbY; trailPts[0].r = kbR;
          if (trailCount < TRAIL_CAP) trailCount++;
        } else if (trailCount > 0) {
          trailCount = max(0, trailCount - 1);
        }

        // Foreground outer goalposts & corner net framing viewport
        drawKeeperGoalFrame();

        // Draw ball behind gloves if approaching, or gripped tightly inside gloves on catch!
        if (kbVis && !ball.stuckInGloves) {
          drawTrail(kbStyle);
          var kShY = lerp(KEEP_GOAL.spotY + 10, KEEP_GOAL.y1 + 10, kbPersp);
          ctx.drawImage(stamps.shadow, kbX - kbR * 1.1, kShY - kbR * 0.35, kbR * 2.2, kbR * 0.7);
          drawSoccerBall(kbX, kbY, kbR, ballSpinAngle, kbStyle);
        }

        // Golden Catch comic starburst behind gloves
        drawGoldenCatchBurst(reduced);

        // Two Giant Chunky Goalkeeper Gloves!
        drawFirstPersonGloves(simState.gloves, reduced);

        if (kbVis && ball.stuckInGloves) {
          drawSoccerBall(kbX, kbY, kbR, ballSpinAngle, kbStyle);
        }
      }

      // 3. Confetti, Stars & Sparks Particle Layer
      drawParticles(stepDt, reduced);

      // Flip motion-blur flash line during transition peak
      if (flipScaleX < 0.35 && !reduced) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(0, 0, LW, LH);
      }

      ctx.restore();
    }

    function setGloveSkin(skinId) {
      gloveSkinId = GLOVE_PALETTES[skinId] ? skinId : 'classic';
    }

    function resize() {
      if (fit && fit.resize) fit.resize();
    }

    function reset() {
      activeParts = 0;
      trailCount = 0;
      shakeTrauma = 0;
      goalShudder = 0;
      goldenBurstTimer = 0;
      feintPopTimer = 0;
      kickSmearTimer = 0;
      localNetHit.active = false;
      localNetHit.age = 0;
      smoothGloveX = 0;
      smoothGloveY = 0.42;
      // NOTE: Do NOT recreate backdropCache or stamps — reuse pre-baked canvases across restarts!
    }

    var disposed = false;
    function dispose() {
      if (disposed) return;
      disposed = true;
      backdropCache = Object.create(null);
      activeParts = 0;
      trailCount = 0;
    }

    return {
      screenToGoal: screenToGoal,
      goalToScreen: goalToScreen,
      setGloveSkin: setGloveSkin,
      triggerEvent: triggerEvent,
      render: render,
      resize: resize,
      reset: reset,
      dispose: dispose
    };
  }

  W.PenaltyCupRenderer = { create: create };
})();

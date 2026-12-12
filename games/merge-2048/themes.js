/* Candy Merge Blitz (دمج 2048) — Crisp Canvas-drawn Candy/Food Emblems + Bold Numerals & Themes.
 * Zero emoji font flakiness: every tier (2 Cherry -> 64 Crown -> 2048 Rainbow) is drawn in crisp vector canvas art! */
(function () {
  'use strict';

  var TIER_NAMES = [
    'كرز', 'فراولة', 'دونات', 'بيتزا', 'كعكة', 'تاج',
    'نجمة', 'ألماس', 'صاروخ', 'كأس', 'قوس قزح', 'أسطورة'
  ];
  var TIER_EMOJI = ['🍒', '🍓', '🍩', '🍕', '🎂', '👑', '🌟', '💎', '🚀', '🏆', '🌈', '✨'];

  // 4 joyful themes — Candy Blitz is active on boot (req: 0)!
  var THEMES = [
    {
      id: 'candy', name: 'حلوى', req: 0, style: 'candy', icon: 64,
      bg: ['#ff88c8', '#7d4cff'], page: '#8f52e8', deco: 'sprinkles',
      board: '#fff3f9', boardLip: '#d64c94', cell: '#f7d6e9',
      tiles: [
        ['#fff0f6', '#a82259'], ['#ffd1e1', '#9e1c4b'], ['#ffe0a3', '#8c4b00'], ['#ffad66', '#692600'],
        ['#ff6b9d', '#ffffff'], ['#ffd43b', '#5c3300'], ['#a66bff', '#ffffff'], ['#35e0f0', '#063d4a'],
        ['#4f8bff', '#ffffff'], ['#ff4f7b', '#ffffff'], ['#ff9e2c', '#ffffff'], ['#26d99a', '#ffffff']
      ]
    },
    {
      id: 'berry', name: 'فواكه', req: 0, style: 'chunky', icon: 64,
      bg: ['#45e6cc', '#1c8fd9'], page: '#1c8fd9', deco: 'bubbles',
      board: '#fff8ec', boardLip: '#d9903b', cell: '#f7e1c1',
      tiles: [
        ['#ffe6ea', '#961e31'], ['#ffccd5', '#8a172c'], ['#ffe49e', '#824c00'], ['#ffb35c', '#632900'],
        ['#ff6987', '#ffffff'], ['#ffc928', '#522e00'], ['#8b6bff', '#ffffff'], ['#2fd8eb', '#063d4a'],
        ['#457eff', '#ffffff'], ['#ff4778', '#ffffff'], ['#2bd67b', '#ffffff'], ['#262e59', '#ffffff']
      ]
    },
    {
      id: 'neon', name: 'نيون', req: 128, style: 'neon', icon: 128,
      bg: ['#180b47', '#070317'], page: '#070317', deco: 'grid',
      board: '#100c2b', boardLip: '#7842ff', cell: '#1b1545',
      tiles: [
        ['#ff66b5'], ['#ff4f7b'], ['#ffb84d'], ['#ff8533'],
        ['#ff3bd4'], ['#ffe53b'], ['#b65cff'], ['#3ff0ff'],
        ['#4d9bff'], ['#39ff88'], ['#ffffff'], ['#ffe53b']
      ]
    },
    {
      id: 'gold', name: 'كنز', req: 256, style: 'metal', icon: 256,
      bg: ['#57229e', '#1a083d'], page: '#1a083d', deco: 'sparkle',
      board: '#3d1f10', boardLip: '#d69731', cell: 'rgba(255,215,120,0.16)',
      tiles: [
        ['#f5c589', '#4a2605'], ['#f0a875', '#4a2105'], ['#ffd97d', '#543300'], ['#ffad54', '#542300'],
        ['#ff7597', '#ffffff'], ['#ffd700', '#4a2d00'], ['#b27bff', '#ffffff'], ['#5ef5f0', '#0b3a4a'],
        ['#5b8cff', '#ffffff'], ['#ff4d6d', '#ffffff'], ['#ffe966', '#4a2d00'], ['#ffffff', '#22123f']
      ]
    }
  ];

  var byId = {};
  THEMES.forEach(function (t) { byId[t.id] = t; });

  function tierIdx(v) {
    var k = Math.round(Math.log(Math.max(2, v)) / Math.LN2) - 1;
    return k < 0 ? 0 : k;
  }
  function entry(theme, v) {
    var k = tierIdx(v);
    return theme.tiles[Math.min(k, theme.tiles.length - 1)];
  }
  function tileColor(theme, v) { return entry(theme, v)[0]; }
  function tileName(v) { return TIER_NAMES[Math.min(tierIdx(v), TIER_NAMES.length - 1)]; }
  function tileEmoji(v) { return TIER_EMOJI[Math.min(tierIdx(v), TIER_EMOJI.length - 1)]; }

  function hexRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function shade(hex, amt) {
    if (hex.charAt(0) !== '#') return hex;
    var c = hexRgb(hex), t = amt < 0 ? 0 : 255, p = Math.abs(amt);
    return 'rgb(' + Math.round(c[0] + (t - c[0]) * p) + ',' + Math.round(c[1] + (t - c[1]) * p) + ',' + Math.round(c[2] + (t - c[2]) * p) + ')';
  }
  function rgba(hex, a) { var c = hexRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }

  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }

  function star(c, x, y, r, pts) {
    pts = pts || 5;
    c.beginPath();
    for (var i = 0; i < pts * 2; i++) {
      var a = i * Math.PI / pts - Math.PI / 2, rad = i % 2 ? r * 0.44 : r;
      if (i === 0) c.moveTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
      else c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
    }
    c.closePath();
  }

  // Crisp vector canvas-drawn food/crown emblems — 100% consistent on every school PC!
  function drawEmblem(c, v, cx, cy, r) {
    var k = Math.min(tierIdx(v), 11);
    c.save();
    c.translate(cx, cy);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    c.strokeStyle = '#22123f';
    c.lineWidth = Math.max(1.8, r * 0.14);

    if (k === 0) {
      // 2: Twin Cherries
      c.beginPath(); c.moveTo(-r * 0.34, r * 0.12); c.quadraticCurveTo(-r * 0.08, -r * 0.72, r * 0.12, -r * 0.85);
      c.moveTo(r * 0.36, r * 0.22); c.quadraticCurveTo(r * 0.22, -r * 0.48, r * 0.12, -r * 0.85); c.stroke();
      c.fillStyle = '#38d968';
      c.beginPath(); c.ellipse(r * 0.34, -r * 0.72, r * 0.34, r * 0.17, -0.35, 0, 6.28); c.fill(); c.stroke();
      c.fillStyle = '#ff2a55';
      c.beginPath(); c.arc(-r * 0.36, r * 0.34, r * 0.42, 0, 6.28); c.fill(); c.stroke();
      c.beginPath(); c.arc(r * 0.34, r * 0.40, r * 0.40, 0, 6.28); c.fill(); c.stroke();
      c.fillStyle = '#fff';
      c.beginPath(); c.arc(-r * 0.48, r * 0.20, r * 0.12, 0, 6.28); c.arc(r * 0.22, r * 0.26, r * 0.11, 0, 6.28); c.fill();
    } else if (k === 1) {
      // 4: Plump Strawberry
      c.fillStyle = '#ff385c';
      c.beginPath();
      c.moveTo(0, r * 0.88);
      c.bezierCurveTo(-r * 0.85, r * 0.38, -r * 0.88, -r * 0.55, 0, -r * 0.55);
      c.bezierCurveTo(r * 0.88, -r * 0.55, r * 0.85, r * 0.38, 0, r * 0.88);
      c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#3ad65f';
      c.beginPath(); c.moveTo(-r * 0.52, -r * 0.44); c.lineTo(-r * 0.15, -r * 0.88); c.lineTo(0, -r * 0.55);
      c.lineTo(r * 0.18, -r * 0.88); c.lineTo(r * 0.52, -r * 0.44); c.lineTo(0, -r * 0.28); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ffe66d';
      [[-0.28, -0.05], [0.28, -0.05], [0, 0.18], [-0.22, 0.42], [0.22, 0.42]].forEach(function (pt) {
        c.beginPath(); c.arc(pt[0] * r, pt[1] * r, r * 0.08, 0, 6.28); c.fill();
      });
    } else if (k === 2) {
      // 8: Pink Frosted Donut
      c.fillStyle = '#f2a654';
      c.beginPath(); c.arc(0, 0, r * 0.84, 0, 6.28); c.fill(); c.stroke();
      c.fillStyle = '#ff5ca8';
      c.beginPath(); c.arc(0, -r * 0.06, r * 0.72, 0, 6.28); c.fill();
      c.fillStyle = '#ffe0a3';
      c.beginPath(); c.arc(0, 0, r * 0.28, 0, 6.28); c.fill(); c.stroke();
      var sp = [[-0.42, -0.32, '#fff'], [0.40, -0.28, '#ffe042'], [0.12, -0.52, '#4ce8ff'], [-0.36, 0.32, '#4fdc7a'], [0.38, 0.28, '#fff']];
      for (var i = 0; i < sp.length; i++) {
        c.fillStyle = sp[i][2]; c.fillRect(sp[i][0] * r - r * 0.1, sp[i][1] * r - r * 0.05, r * 0.22, r * 0.1);
      }
    } else if (k === 3) {
      // 16: Cheesy Pizza Slice
      c.fillStyle = '#ffd54a';
      c.beginPath(); c.moveTo(0, r * 0.86); c.lineTo(-r * 0.78, -r * 0.56); c.lineTo(r * 0.78, -r * 0.56); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#d9822b';
      rr(c, -r * 0.82, -r * 0.78, r * 1.64, r * 0.30, r * 0.14); c.fill(); c.stroke();
      c.fillStyle = '#e63244';
      [[-0.24, -0.18], [0.26, -0.14], [0, 0.28]].forEach(function (pt) {
        c.beginPath(); c.arc(pt[0] * r, pt[1] * r, r * 0.18, 0, 6.28); c.fill(); c.stroke();
      });
    } else if (k === 4) {
      // 32: Birthday Cake with Lit Candle
      c.fillStyle = '#fff5e6';
      rr(c, -r * 0.72, -r * 0.18, r * 1.44, r * 0.96, r * 0.16); c.fill(); c.stroke();
      c.fillStyle = '#ff4d94';
      rr(c, -r * 0.74, -r * 0.22, r * 1.48, r * 0.38, r * 0.14); c.fill(); c.stroke();
      c.fillStyle = '#4fb8ff';
      c.fillRect(-r * 0.11, -r * 0.62, r * 0.22, r * 0.42); c.strokeRect(-r * 0.11, -r * 0.62, r * 0.22, r * 0.42);
      c.fillStyle = '#ffe03b';
      c.beginPath(); c.ellipse(0, -r * 0.78, r * 0.16, r * 0.24, 0, 0, 6.28); c.fill(); c.stroke();
    } else if (k === 5) {
      // 64: Royal Golden Crown (Stage 1 Trophy!)
      c.fillStyle = '#ffd633';
      c.beginPath();
      c.moveTo(-r * 0.78, r * 0.62); c.lineTo(-r * 0.86, -r * 0.36); c.lineTo(-r * 0.32, r * 0.08);
      c.lineTo(0, -r * 0.66); c.lineTo(r * 0.32, r * 0.08); c.lineTo(r * 0.86, -r * 0.36);
      c.lineTo(r * 0.78, r * 0.62); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ff3b73'; c.beginPath(); c.arc(0, r * 0.26, r * 0.17, 0, 6.28); c.fill(); c.stroke();
      c.fillStyle = '#38f6ee';
      c.beginPath(); c.arc(-r * 0.46, r * 0.32, r * 0.11, 0, 6.28); c.arc(r * 0.46, r * 0.32, r * 0.11, 0, 6.28); c.fill();
    } else if (k === 6) {
      // 128: Radiant Super Star
      c.fillStyle = '#ffe142';
      star(c, 0, 0, r * 0.88, 5); c.fill(); c.stroke();
      c.fillStyle = '#fff9c4';
      star(c, -r * 0.08, -r * 0.08, r * 0.36, 5); c.fill();
    } else if (k === 7) {
      // 256: Faceted Sparkling Diamond
      c.fillStyle = '#38f6ee';
      c.beginPath(); c.moveTo(0, -r * 0.84); c.lineTo(r * 0.82, -r * 0.14); c.lineTo(0, r * 0.86); c.lineTo(-r * 0.82, -r * 0.14); c.closePath();
      c.fill(); c.stroke();
      c.fillStyle = '#c8ffff';
      c.beginPath(); c.moveTo(0, -r * 0.72); c.lineTo(r * 0.42, -r * 0.14); c.lineTo(0, r * 0.12); c.lineTo(-r * 0.42, -r * 0.14); c.closePath(); c.fill();
    } else if (k === 8) {
      // 512: Cartoon Space Rocket
      c.fillStyle = '#ff5938';
      c.beginPath(); c.moveTo(-r * 0.24, r * 0.56); c.lineTo(0, r * 0.94); c.lineTo(r * 0.24, r * 0.56); c.closePath(); c.fill();
      c.fillStyle = '#ff3b6b';
      c.beginPath(); c.moveTo(-r * 0.42, r * 0.18); c.lineTo(-r * 0.76, r * 0.62); c.lineTo(-r * 0.30, r * 0.52); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(r * 0.42, r * 0.18); c.lineTo(r * 0.76, r * 0.62); c.lineTo(r * 0.30, r * 0.52); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ffffff';
      c.beginPath(); c.moveTo(0, -r * 0.88); c.quadraticCurveTo(r * 0.54, -r * 0.24, r * 0.38, r * 0.54);
      c.lineTo(-r * 0.38, r * 0.54); c.quadraticCurveTo(-r * 0.54, -r * 0.24, 0, -r * 0.88); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#38f6ee'; c.beginPath(); c.arc(0, -r * 0.10, r * 0.22, 0, 6.28); c.fill(); c.stroke();
    } else if (k === 9) {
      // 1024: Champion Trophy
      c.fillStyle = '#ffd633';
      c.beginPath(); c.moveTo(-r * 0.56, -r * 0.66); c.lineTo(r * 0.56, -r * 0.66); c.lineTo(r * 0.36, r * 0.18); c.lineTo(-r * 0.36, r * 0.18); c.closePath(); c.fill(); c.stroke();
      c.fillRect(-r * 0.14, r * 0.18, r * 0.28, r * 0.34); c.strokeRect(-r * 0.14, r * 0.18, r * 0.28, r * 0.34);
      rr(c, -r * 0.48, r * 0.48, r * 0.96, r * 0.28, r * 0.10); c.fill(); c.stroke();
      c.beginPath(); c.arc(-r * 0.54, -r * 0.32, r * 0.24, Math.PI * 0.5, Math.PI * 1.5); c.stroke();
      c.beginPath(); c.arc(r * 0.54, -r * 0.32, r * 0.24, -Math.PI * 0.5, Math.PI * 0.5); c.stroke();
    } else {
      // 2048+: Radiant Rainbow Arch & Clouds!
      var cols = ['#ff3b6b', '#ff9f1c', '#ffe142', '#38d968', '#38c7ff'];
      for (var b = 0; b < cols.length; b++) {
        c.strokeStyle = cols[b];
        c.lineWidth = r * 0.18;
        c.beginPath(); c.arc(0, r * 0.38, r * (0.82 - b * 0.14), Math.PI, 0); c.stroke();
      }
      c.fillStyle = '#ffffff'; c.strokeStyle = '#22123f'; c.lineWidth = Math.max(1.5, r * 0.11);
      c.beginPath(); c.arc(-r * 0.64, r * 0.44, r * 0.26, 0, 6.28); c.arc(r * 0.64, r * 0.44, r * 0.26, 0, 6.28); c.fill(); c.stroke();
    }
    c.restore();
  }

  function drawTile(c, theme, v, s) {
    var e = entry(theme, v), fill = e[0], txt = e[1] || '#ffffff';
    var r = s * 0.18;
    c.save();

    if (theme.style === 'neon') {
      var lw = Math.max(2, s * 0.045);
      rr(c, lw, lw, s - lw * 2, s - lw * 2, r);
      c.fillStyle = '#120d30'; c.fill();
      c.fillStyle = rgba(fill, 0.16); c.fill();
      c.shadowColor = fill; c.shadowBlur = s * 0.14;
      c.strokeStyle = fill; c.lineWidth = lw; c.stroke();
      c.shadowBlur = 0;
      drawEmblem(c, v, s * 0.5, s * 0.35, s * 0.24);
      var nfs = s * (String(v).length >= 4 ? 0.24 : String(v).length === 3 ? 0.28 : 0.33);
      c.font = '700 ' + nfs + 'px Fredoka';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#ffffff';
      c.fillText(String(v), s * 0.5, s * 0.76);
      c.restore();
      return;
    }

    var d = Math.max(3, s * 0.075), fh = s - d;
    if (v >= 64) {
      c.save();
      c.shadowColor = v >= 2048 ? '#fff3a0' : shade(fill, 0.32);
      c.shadowBlur = s * (v >= 512 ? 0.20 : 0.11);
      rr(c, 0, 0, s, s, r); c.fillStyle = shade(fill, -0.28); c.fill();
      c.restore();
    }
    // Chunky 3D lip
    rr(c, 0, d, s, fh, r); c.fillStyle = shade(fill, -0.28); c.fill();
    // Glossy gradient face
    var g = c.createLinearGradient(0, 0, 0, fh);
    g.addColorStop(0, shade(fill, theme.style === 'metal' ? 0.48 : 0.16));
    g.addColorStop(1, fill);
    rr(c, 0, 0, s, fh, r); c.fillStyle = g; c.fill();

    // Candy diagonal stripe sheen
    if (theme.style === 'candy') {
      c.save(); rr(c, 0, 0, s, fh, r); c.clip();
      c.strokeStyle = 'rgba(255,255,255,0.20)'; c.lineWidth = s * 0.085;
      for (var i = -2; i < 5; i++) { c.beginPath(); c.moveTo(i * s * 0.3, fh + 4); c.lineTo(i * s * 0.3 + fh, -4); c.stroke(); }
      c.restore();
    }
    // Top gloss highlight
    rr(c, s * 0.08, s * 0.05, s * 0.84, fh * 0.32, r * 0.72);
    c.fillStyle = 'rgba(255,255,255,0.34)'; c.fill();

    // 1. Crisp vector candy/food/crown emblem (top 54%)
    drawEmblem(c, v, s * 0.5, fh * 0.38, s * 0.25);

    // 2. Bold high-contrast numeral below emblem (bottom 40%)
    var digits = String(v).length;
    var fs = s * (digits >= 4 ? 0.24 : digits === 3 ? 0.29 : 0.34);
    c.font = '700 ' + fs + 'px Fredoka';
    c.textAlign = 'center'; c.textBaseline = 'middle';
    var ny = fh * 0.79;
    c.fillStyle = txt === '#ffffff' ? 'rgba(34,18,63,0.45)' : 'rgba(255,255,255,0.45)';
    c.fillText(String(v), s * 0.5, ny + s * 0.025);
    c.fillStyle = txt;
    c.fillText(String(v), s * 0.5, ny);

    // Sparkle accents on trophy tiles (>=64)
    if (v >= 64) {
      c.fillStyle = '#ffffff';
      star(c, s * 0.84, s * 0.16, s * 0.075, 4); c.fill();
    }
    c.restore();
  }

  window.M2048 = {
    themes: THEMES,
    byId: byId,
    tileColor: tileColor,
    tileName: tileName,
    tileEmoji: tileEmoji,
    drawTile: drawTile,
    drawEmblem: drawEmblem,
    shade: shade,
    rgba: rgba,
    rr: rr,
    star: star
  };
})();

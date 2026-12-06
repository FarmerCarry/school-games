/* Paint Grab — art: colors, territory patterns, cute blob heads with faces. All drawn in code. */
(function () {
  'use strict';
  var PG = window.PG = window.PG || {};
  var Art = PG.Art = {};

  function hexToRgb(h) { h = h.replace('#', ''); return [parseInt(h.substr(0, 2), 16), parseInt(h.substr(2, 2), 16), parseInt(h.substr(4, 2), 16)]; }
  function mix(c, d, t) { return [Math.round(c[0] + (d[0] - c[0]) * t), Math.round(c[1] + (d[1] - c[1]) * t), Math.round(c[2] + (d[2] - c[2]) * t)]; }
  function css(c, a) { return a == null ? 'rgb(' + c[0] + ',' + c[1] + ',' + c[2] + ')' : 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
  function u32(c) { return ((255 << 24) | (c[2] << 16) | (c[1] << 8) | c[0]) >>> 0; }
  function hsl(h, s, l) {
    s /= 100; l /= 100;
    var k = function (n) { return (n + h / 30) % 12; };
    var a = s * Math.min(l, 1 - l);
    var f = function (n) { return l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))); };
    return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
  }
  Art.hexToRgb = hexToRgb; Art.mix = mix; Art.css = css; Art.u32 = u32;
  var WHITE = [255, 255, 255], BLACK = [20, 16, 40];

  function tones(base) {
    return {
      base: base, light: mix(base, WHITE, 0.38), gloss: mix(base, WHITE, 0.52), dark: mix(base, BLACK, 0.2), shade: mix(base, BLACK, 0.34),
      rim: mix(base, BLACK, 0.42), ink: mix(base, BLACK, 0.55), flash: mix(base, WHITE, 0.72)
    };
  }

  // Build a resolved skin used by the renderer.
  Art.makeSkin = function (colorIdx, faceIdx, patIdx, extra) {
    var col = PG.COLORS[colorIdx] || PG.COLORS[0];
    var base = hexToRgb(col.hex);
    var t = tones(base);
    var sk = {
      colorIdx: colorIdx, faceIdx: faceIdx, patIdx: patIdx,
      special: col.special || null,
      face: (PG.FACES[faceIdx] || PG.FACES[0]).id,
      pattern: (PG.PATTERNS[patIdx] || PG.PATTERNS[0]).id,
      rgb: t,
      c: { base: css(t.base), light: css(t.light), dark: css(t.dark), ink: css(t.ink), trail: css(t.light, 0.82), trailEdge: css(t.base, 0.9) },
      u: { base: u32(t.base), light: u32(t.light), gloss: u32(t.gloss), dark: u32(t.dark), shade: u32(t.shade), rim: u32(t.rim), flash: u32(t.flash) },
      brows: extra && extra.brows || null
    };
    if (sk.special === 'rainbow') {
      sk.rainbow = [];
      for (var i = 0; i < 60; i++) {
        var rb = tones(hsl(i * 6, 90, 68));
        sk.rainbow.push({ base: u32(rb.base), light: u32(rb.light), gloss: u32(rb.gloss), dark: u32(rb.dark), shade: u32(rb.shade), rim: u32(rb.rim), flash: u32(rb.flash) });
      }
    }
    if (sk.special === 'gold') {
      var g2 = tones([255, 214, 70]);
      sk.gold2 = { base: u32(g2.light), light: u32(mix(g2.light, WHITE, 0.6)) };
    }
    return sk;
  };

  // Texel color for cell (cx,cy), sub-texel (px,py) in 0..3
  Art.texel = function (sk, cx, cy, px, py) {
    var U = sk.u;
    if (sk.rainbow) U = sk.rainbow[((cx + cy) >> 1) % 60];
    var k = 0;
    switch (sk.pattern) {
      case 'checker': k = (cx + cy) & 1; break;
      case 'stripes': k = ((cx + cy) >> 1) & 1; break;
      case 'dots': k = ((cx & 1) === 0 && (cy & 1) === 0 && px >= 1 && px <= 2 && py >= 1 && py <= 2) ? 1 : 0; break;
      case 'tiles': k = ((cx % 3 === 0 && px === 0) || (cy % 3 === 0 && py === 0)) ? 2 : 0; break;
      case 'bricks': k = (((cy & 1) === 1 && py === 3) || (((cx + ((cy >> 1) & 1) * 2) & 3) === 0 && px === 0)) ? 1 : 0; break;
      case 'zigzag': { var v = cy % 6, z = v < 3 ? v : 6 - v; k = ((cx + z) % 6) < 2 ? 1 : 0; break; }
    }
    if (sk.special === 'gold') {
      var hsh = ((cx * 73856093) ^ (cy * 19349663)) >>> 0;
      if ((hsh % 11) === 0 && px === 1 && py === 1) return sk.gold2.light;
      if (k === 0 && (hsh % 3) === 0) return sk.gold2.base;
    }
    return k === 1 ? U.light : k === 2 ? U.dark : U.base;
  };
  Art.uOf = function (sk, cx, cy) { return sk.rainbow ? sk.rainbow[((cx + cy) >> 1) % 60] : sk.u; };

  /* ------------------------------------------------------------ blob heads */
  var INK = '#2b2350', TAU = 6.2832;
  function fs(ctx, f, s, w) { if (f) { ctx.fillStyle = f; ctx.fill(); } if (s) { ctx.strokeStyle = s; if (w) ctx.lineWidth = w; ctx.stroke(); } }
  function el(ctx, x, y, rx, ry, rot, end) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, end || TAU); }
  function ar(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); }
  function ln(ctx, x0, y0, x1, y1) { ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); }

  function eye(ctx, x, y, r, lx, ly, blink) {
    el(ctx, x, y, r, r * (blink ? 0.15 : 1.08)); fs(ctx, '#fff', INK, r * 0.28);
    if (blink) return;
    ar(ctx, x + lx * r * 0.38, y + ly * r * 0.38, r * 0.52); fs(ctx, INK);
    ar(ctx, x + lx * r * 0.38 - r * 0.2, y + ly * r * 0.38 - r * 0.22, r * 0.18); fs(ctx, '#fff');
  }
  function smile(ctx, r, w, open) {
    ctx.strokeStyle = INK; ctx.lineWidth = r * 0.09; ctx.lineCap = 'round';
    if (open) {
      ctx.beginPath(); ctx.moveTo(-r * w, r * 0.22); ctx.quadraticCurveTo(0, r * 0.78, r * w, r * 0.22); ctx.closePath();
      fs(ctx, '#8a2446', INK);
      el(ctx, 0, r * 0.44, r * w * 0.45, r * 0.12); fs(ctx, '#ff8fb1');
    } else {
      ctx.beginPath(); ctx.moveTo(-r * w, r * 0.28); ctx.quadraticCurveTo(0, r * 0.56, r * w, r * 0.28); ctx.stroke();
    }
  }
  function cheeks(ctx, r) {
    ctx.fillStyle = 'rgba(255,110,150,0.45)';
    el(ctx, -r * 0.62, r * 0.22, r * 0.16, r * 0.1); ctx.fill();
    el(ctx, r * 0.62, r * 0.22, r * 0.16, r * 0.1); ctx.fill();
  }
  function star(ctx, x, y, R, rIn) {
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var a = -Math.PI / 2 + i * Math.PI / 5, rr = i & 1 ? rIn : R;
      if (i) ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    ctx.closePath();
  }
  function heart(ctx, x, y, s) {
    ctx.beginPath();
    ctx.moveTo(x, y + s * 0.9);
    ctx.bezierCurveTo(x - s * 1.4, y - s * 0.1, x - s * 0.6, y - s * 1.2, x, y - s * 0.35);
    ctx.bezierCurveTo(x + s * 0.6, y - s * 1.2, x + s * 1.4, y - s * 0.1, x, y + s * 0.9);
    ctx.closePath();
  }
  Art.star = star; Art.heart = heart;

  // Parts drawn behind the body (ears etc.)
  function back(ctx, sk, r, t) {
    var f = sk.face, s;
    ctx.lineWidth = r * 0.12; ctx.strokeStyle = sk.c.ink; ctx.lineJoin = 'round';
    if (f === 'cat') {
      for (s = -1; s <= 1; s += 2) {
        ctx.beginPath(); ctx.moveTo(s * r * 0.85, -r * 0.35); ctx.lineTo(s * r * 0.75, -r * 1.25); ctx.lineTo(s * r * 0.2, -r * 0.8); ctx.closePath();
        fs(ctx, sk.c.base, sk.c.ink);
        ctx.beginPath(); ctx.moveTo(s * r * 0.7, -r * 0.55); ctx.lineTo(s * r * 0.68, -r * 1.02); ctx.lineTo(s * r * 0.36, -r * 0.78); ctx.closePath();
        fs(ctx, '#ffb3cc');
      }
    } else if (f === 'bunny') {
      for (s = -1; s <= 1; s += 2) {
        ctx.save(); ctx.translate(s * r * 0.4, -r * 0.7); ctx.rotate(s * (0.18 + Math.sin(t * 5) * 0.06));
        el(ctx, 0, -r * 0.6, r * 0.26, r * 0.7); fs(ctx, sk.c.base, sk.c.ink);
        el(ctx, 0, -r * 0.6, r * 0.12, r * 0.5); fs(ctx, '#ffb3cc');
        ctx.restore();
      }
    } else if (f === 'ninja') {
      var wv = Math.sin(t * 12) * r * 0.12;
      ctx.beginPath(); ctx.moveTo(r * 0.8, -r * 0.25); ctx.quadraticCurveTo(r * 1.3, -r * 0.2 + wv, r * 1.55, r * 0.05 + wv); ctx.lineTo(r * 1.4, r * 0.25 + wv); ctx.quadraticCurveTo(r * 1.1, r * 0.05, r * 0.8, r * 0.05); ctx.closePath();
      fs(ctx, '#e8414f', sk.c.ink);
    }
  }

  function front(ctx, sk, r, lx, ly, t, blink) {
    var f = sk.face, ex = r * 0.36, ey = -r * 0.12, er = r * 0.27, s;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    switch (f) {
      case 'happy':
        ctx.strokeStyle = INK; ctx.lineWidth = r * 0.11;
        for (s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.arc(s * ex, ey + r * 0.06, er * 0.8, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke(); }
        cheeks(ctx, r); smile(ctx, r, 0.34, true);
        break;
      case 'cool':
        for (s = -1; s <= 1; s += 2) { el(ctx, s * ex, ey, er * 1.25, er * 0.95); fs(ctx, INK); }
        ctx.fillRect(-ex, ey - er * 0.5, ex * 2, er * 0.35);
        for (s = -1; s <= 1; s += 2) { el(ctx, s * ex - er * 0.4, ey - er * 0.35, er * 0.35, er * 0.18, -0.4); fs(ctx, 'rgba(255,255,255,0.7)'); }
        ctx.strokeStyle = INK; ctx.lineWidth = r * 0.09;
        ctx.beginPath(); ctx.moveTo(-r * 0.25, r * 0.36); ctx.quadraticCurveTo(r * 0.1, r * 0.5, r * 0.32, r * 0.28); ctx.stroke();
        break;
      case 'cat':
        eye(ctx, -ex, ey, er, lx, ly, blink); eye(ctx, ex, ey, er, lx, ly, blink);
        ctx.beginPath(); ctx.moveTo(-r * 0.08, r * 0.15); ctx.lineTo(r * 0.08, r * 0.15); ctx.lineTo(0, r * 0.25); ctx.closePath(); fs(ctx, '#ff7aa2');
        ctx.strokeStyle = INK; ctx.lineWidth = r * 0.07;
        ctx.beginPath(); ctx.moveTo(0, r * 0.25); ctx.quadraticCurveTo(-r * 0.12, r * 0.42, -r * 0.24, r * 0.3); ctx.moveTo(0, r * 0.25); ctx.quadraticCurveTo(r * 0.12, r * 0.42, r * 0.24, r * 0.3); ctx.stroke();
        ctx.lineWidth = r * 0.04; ctx.beginPath();
        for (s = -1; s <= 1; s += 2) { ln(ctx, s * r * 0.4, r * 0.22, s * r * 0.85, r * 0.12); ln(ctx, s * r * 0.4, r * 0.3, s * r * 0.85, r * 0.36); }
        ctx.stroke();
        break;
      case 'stars':
        var sp = 1 + Math.sin(t * 8) * 0.08;
        for (s = -1; s <= 1; s += 2) { star(ctx, s * ex, ey, er * 1.25 * sp, er * 0.55 * sp); fs(ctx, '#ffd23f', INK, r * 0.07); }
        el(ctx, 0, r * 0.38, r * 0.14, r * 0.17); fs(ctx, '#8a2446', INK);
        break;
      case 'tongue':
        ctx.strokeStyle = INK; ctx.lineWidth = r * 0.1;
        for (s = -1; s <= 1; s += 2) { ctx.beginPath(); ctx.moveTo(s * (ex + er * 0.7), ey - er * 0.6); ctx.lineTo(s * (ex - er * 0.6), ey); ctx.lineTo(s * (ex + er * 0.7), ey + er * 0.6); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(-r * 0.3, r * 0.28); ctx.quadraticCurveTo(0, r * 0.42, r * 0.3, r * 0.28); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(-r * 0.12, r * 0.34); ctx.lineTo(-r * 0.12, r * 0.52); ctx.arc(0, r * 0.52, r * 0.12, Math.PI, 0, true); ctx.lineTo(r * 0.12, r * 0.34); ctx.closePath();
        fs(ctx, '#ff6f91', INK, r * 0.06);
        cheeks(ctx, r);
        break;
      case 'hearts':
        var hp = 1 + Math.max(0, Math.sin(t * 7)) * 0.15;
        for (s = -1; s <= 1; s += 2) { heart(ctx, s * ex, ey, er * 0.95 * hp); fs(ctx, '#ff3d6e', INK, r * 0.06); }
        cheeks(ctx, r); smile(ctx, r, 0.28, false);
        break;
      case 'crown':
        eye(ctx, -ex, ey, er, lx, ly, blink); eye(ctx, ex, ey, er, lx, ly, blink);
        smile(ctx, r, 0.3, false);
        break;
      case 'ninja':
        ctx.fillStyle = '#e8414f'; ctx.fillRect(-r * 0.97, ey - er * 1.1, r * 1.94, er * 2.2);
        for (s = -1; s <= 1; s += 2) {
          el(ctx, s * ex, ey, er * 0.9, er * 0.55, -s * 0.15); fs(ctx, '#fff');
          ar(ctx, s * ex + lx * er * 0.35, ey + ly * er * 0.2, er * 0.4); fs(ctx, INK);
        }
        ctx.strokeStyle = INK; ctx.lineWidth = r * 0.08;
        ctx.beginPath(); ln(ctx, -r * 0.18, r * 0.4, r * 0.18, r * 0.4); ctx.stroke();
        break;
      case 'robot':
        for (s = -1; s <= 1; s += 2) {
          ctx.fillStyle = INK; ctx.fillRect(s * ex - er, ey - er, er * 2, er * 2);
          ctx.fillStyle = blink ? '#1d5a70' : '#5ff2ff'; ctx.fillRect(s * ex - er * 0.6 + lx * er * 0.25, ey - er * 0.6 + ly * er * 0.25, er * 1.2, er * 1.2);
        }
        ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = r * 0.06;
        ctx.fillRect(-r * 0.3, r * 0.28, r * 0.6, r * 0.2); ctx.strokeRect(-r * 0.3, r * 0.28, r * 0.6, r * 0.2);
        ctx.beginPath(); ln(ctx, -r * 0.1, r * 0.28, -r * 0.1, r * 0.48); ln(ctx, r * 0.1, r * 0.28, r * 0.1, r * 0.48); ctx.stroke();
        break;
      case 'alien':
        eye(ctx, -ex * 1.1, ey + r * 0.05, er * 0.8, lx, ly, blink);
        eye(ctx, ex * 1.1, ey + r * 0.05, er * 0.8, lx, ly, blink);
        eye(ctx, 0, ey - r * 0.3, er * 0.95, lx, ly, blink);
        ctx.strokeStyle = INK; ctx.lineWidth = r * 0.08;
        ctx.beginPath(); ctx.arc(0, r * 0.3, r * 0.16, 0.2, Math.PI - 0.2); ctx.stroke();
        break;
      case 'bunny':
        eye(ctx, -ex, ey, er, lx, ly, blink); eye(ctx, ex, ey, er, lx, ly, blink);
        el(ctx, 0, r * 0.16, r * 0.09, r * 0.06); fs(ctx, '#ff7aa2');
        ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = r * 0.05;
        ctx.fillRect(-r * 0.11, r * 0.3, r * 0.1, r * 0.16); ctx.strokeRect(-r * 0.11, r * 0.3, r * 0.1, r * 0.16);
        ctx.fillRect(r * 0.01, r * 0.3, r * 0.1, r * 0.16); ctx.strokeRect(r * 0.01, r * 0.3, r * 0.1, r * 0.16);
        ctx.lineWidth = r * 0.07; ctx.beginPath(); ctx.moveTo(-r * 0.22, r * 0.28); ctx.quadraticCurveTo(0, r * 0.36, r * 0.22, r * 0.28); ctx.stroke();
        cheeks(ctx, r);
        break;
      default: // classic
        eye(ctx, -ex, ey, er, lx, ly, blink); eye(ctx, ex, ey, er, lx, ly, blink);
        smile(ctx, r, 0.22, false);
    }
    // bot personality brows
    if (sk.brows === 'angry' || sk.brows === 'worried') {
      var ang = sk.brows === 'angry';
      ctx.strokeStyle = INK; ctx.lineWidth = r * (ang ? 0.11 : 0.09);
      ctx.beginPath();
      for (s = -1; s <= 1; s += 2) ln(ctx, s * (ex + er), ey - er * (ang ? 1.5 : 1.0), s * (ex - er * (ang ? 0.8 : 0.7)), ey - er * (ang ? 0.9 : 1.6));
      ctx.stroke();
    }
  }

  function top(ctx, sk, r, t) {
    var f = sk.face;
    if (f === 'crown') {
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.5, -r * 0.78); ctx.lineTo(-r * 0.58, -r * 1.3); ctx.lineTo(-r * 0.25, -r * 1.02); ctx.lineTo(0, -r * 1.42);
      ctx.lineTo(r * 0.25, -r * 1.02); ctx.lineTo(r * 0.58, -r * 1.3); ctx.lineTo(r * 0.5, -r * 0.78); ctx.closePath();
      fs(ctx, '#ffd23f', INK, r * 0.08);
      ar(ctx, 0, -r * 0.98, r * 0.09); fs(ctx, '#ff5b6e');
    } else if (f === 'robot' || f === 'alien') {
      var sw = Math.sin(t * 6) * r * 0.1, xs = f === 'robot' ? [0] : [-0.4, 0.4];
      ctx.strokeStyle = INK; ctx.lineWidth = r * 0.08;
      xs.forEach(function (xx) {
        ctx.beginPath(); ln(ctx, xx * r, -r * 0.9, xx * r * 1.3 + sw, -r * 1.4); ctx.stroke();
        ar(ctx, xx * r * 1.3 + sw, -r * 1.45, r * 0.14); fs(ctx, f === 'robot' ? '#ff5b6e' : '#b6ff5c', INK);
      });
    }
  }

  // Draw a blob head centred at (0,0) — caller translates. opts: look angle, t, sx/sy squash, blink
  Art.drawHead = function (ctx, sk, r, opts) {
    opts = opts || {};
    var t = opts.t || 0, la = opts.look, lx = la != null ? Math.cos(la) : 0, ly = la != null ? Math.sin(la) : 0;
    ctx.save();
    ctx.scale(opts.sx || 1, opts.sy || 1);
    if (!opts.noShadow) { el(ctx, 0, r * 0.95, r * 0.9, r * 0.28); fs(ctx, 'rgba(40,20,80,0.18)'); }
    back(ctx, sk, r, t);
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.bezierCurveTo(-r, -r * 1.1, r, -r * 1.1, r, 0);
    ctx.bezierCurveTo(r, r * 0.92, -r, r * 0.92, -r, 0);
    ctx.closePath();
    fs(ctx, sk.special === 'rainbow' ? rainbowFill(ctx, r, t) : sk.c.base, sk.c.ink, r * 0.13);
    el(ctx, 0, r * 0.42, r * 0.78, r * 0.28, 0, 3.1416); fs(ctx, 'rgba(0,0,0,0.08)');
    el(ctx, -r * 0.45, -r * 0.5, r * 0.22, r * 0.13, -0.6); fs(ctx, 'rgba(255,255,255,0.55)');
    front(ctx, sk, r, lx, ly, t, opts.blink);
    top(ctx, sk, r, t);
    ctx.restore();
  };

  function rainbowFill(ctx, r, t) {
    var g = ctx.createLinearGradient(-r, -r, r, r), o = (t * 60) % 360;
    for (var i = 0; i <= 4; i++) g.addColorStop(i / 4, css(hsl((o + i * 70) % 360, 90, 66)));
    return g;
  }

  // Small swatch of a territory pattern onto a canvas (for the skins screen)
  Art.drawSwatch = function (cv, sk, cells) {
    cells = cells || 8;
    var ctx = cv.getContext('2d');
    var W = cells * 4;
    var img = ctx.createImageData(W, W);
    var u = new Uint32Array(img.data.buffer);
    for (var cy = 0; cy < cells; cy++) for (var cx = 0; cx < cells; cx++) for (var py = 0; py < 4; py++) for (var px = 0; px < 4; px++)
      u[(cy * 4 + py) * W + cx * 4 + px] = Art.texel(sk, cx, cy, px, py);
    var tmp = document.createElement('canvas'); tmp.width = W; tmp.height = W;
    tmp.getContext('2d').putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.drawImage(tmp, 0, 0, cv.width, cv.height);
  };
})();

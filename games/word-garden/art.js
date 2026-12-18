/* حديقة الكلمات — drawing: the garden (drawn once per size into an offscreen canvas), the
 * picture card, the rising letter bubbles, the flower bed, the bee and the race clock. The
 * pictures come from pics.js. Extends WG.art. */
(function () {
  'use strict';
  var WG = window.WG, A = WG.art, W = WG.W, H = WG.H, TAU = Math.PI * 2, INK = '#1c2250';
  A.BED = 648;   // top of the flower bed
  A.BUBBLE_COLORS = ['#ff8fab', '#ffd43b', '#74c0fc', '#8ce99a', '#d0bfff', '#ffa94d'];
  A.FLOWER_COLORS = ['#ff6b9d', '#ffd43b', '#b197fc', '#ff922b', '#4dabf7', '#ff6b6b', '#ffffff'];

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }

  // The garden behind everything, drawn once at scale k; night is the race's evening sky.
  var cache = {};
  A.background = function (c, night, k) {
    k = k || 1;
    var key = (night ? 'n' : 'd') + k, img = cache[key];
    if (!img) {
      img = document.createElement('canvas'); img.width = Math.round(W * k); img.height = Math.round(H * k);
      var g = img.getContext('2d'); g.scale(k, k);
      paintBackground(g, night);
      cache[key] = img;
    }
    c.drawImage(img, 0, 0, W, H);
  };
  function paintBackground(c, night) {
    var g = c.createLinearGradient(0, 0, 0, A.BED);
    g.addColorStop(0, night ? '#3b2f8f' : '#86d4ff'); g.addColorStop(1, night ? '#ff9ec7' : '#e6f8ff');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if (night) {
      c.fillStyle = '#fff';
      for (var s = 0; s < 40; s++) { circle(c, (s * 233) % W, (s * 97) % 300, 1.5 + (s % 3)); c.fill(); }
      c.fillStyle = '#fff3bf'; circle(c, 1120, 100, 44); c.fill();
      c.fillStyle = '#3b2f8f'; circle(c, 1140, 88, 40); c.fill();
    } else {
      c.fillStyle = '#fff3bf88'; circle(c, 1150, 96, 78); c.fill();
      c.fillStyle = '#ffe066'; circle(c, 1150, 96, 54); c.fill();
      c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(1150, 104, 16, 0.2, Math.PI - 0.2); c.stroke();
      c.fillStyle = INK; circle(c, 1138, 90, 4); c.fill(); circle(c, 1162, 90, 4); c.fill();
    }
    c.fillStyle = night ? '#ffffff55' : '#ffffffd9';
    [[170, 120, 1], [560, 70, 0.8], [880, 150, 0.9]].forEach(function (p) {
      var k = p[2];
      c.beginPath(); c.ellipse(p[0], p[1], 78 * k, 26 * k, 0, 0, TAU); c.ellipse(p[0] + 44 * k, p[1] - 16 * k, 46 * k, 26 * k, 0, 0, TAU); c.ellipse(p[0] - 40 * k, p[1] - 8 * k, 36 * k, 20 * k, 0, 0, TAU); c.fill();
    });
    c.fillStyle = night ? '#5c9d6b' : '#a9e48f'; c.beginPath(); c.ellipse(240, A.BED + 30, 520, 160, 0, Math.PI, 0); c.fill();
    c.fillStyle = night ? '#4f8c5e' : '#8fd879'; c.beginPath(); c.ellipse(1040, A.BED + 40, 560, 180, 0, Math.PI, 0); c.fill();
    // a fence along the back of the bed
    c.fillStyle = night ? '#d9c7ff' : '#fff6e0'; c.strokeStyle = INK; c.lineWidth = 3;
    for (var f = 10; f < W; f += 54) { rr(c, f, A.BED - 62, 26, 66, [12, 12, 0, 0]); c.fill(); c.stroke(); }
    c.fillRect(0, A.BED - 40, W, 10); c.strokeRect(-4, A.BED - 40, W + 8, 10);
    // the bed
    c.fillStyle = '#7a4b2a'; c.fillRect(0, A.BED, W, H - A.BED);
    c.fillStyle = '#6a3f22'; for (var i = 0; i < 40; i++) { circle(c, (i * 173) % W, A.BED + 22 + (i * 37) % 50, 4 + (i % 3)); c.fill(); }
    c.fillStyle = '#5cc94a'; c.beginPath(); c.moveTo(0, A.BED + 6);
    for (var x = 0; x <= W; x += 24) c.lineTo(x, A.BED - (x / 24 % 2 ? 10 : 2));
    c.lineTo(W, A.BED + 10); c.lineTo(0, A.BED + 10); c.fill();
  }

  // The picture card, centred at (x, y), at scale s, on a tinted page.
  A.card = function (c, id, mod, x, y, s, tint) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#1c225044'; rr(c, -150, -116, 300, 250, 34); c.fill();
    c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 6; rr(c, -150, -125, 300, 250, 34); c.fill(); c.stroke();
    c.fillStyle = tint || '#fff3bf'; rr(c, -134, -109, 268, 218, 24); c.fill();
    A.pic(c, id, mod, 0, 0, 200);
    c.restore();
  };

  // A letter bubble. look: '' | 'hover' | 'gone' | 'nudge'. t is the clock for the shine.
  var grads = {};
  A.bubble = function (c, x, y, r, ch, color, look, t) {
    c.save();
    if (look === 'gone') c.globalAlpha = 0.25;
    if (look === 'nudge') {
      var p = 0.5 + Math.sin(t * 8) * 0.5;
      c.fillStyle = 'rgba(255,242,122,' + (0.35 + p * 0.35).toFixed(3) + ')'; circle(c, x, y, r + 16 + p * 6); c.fill();
    }
    c.translate(x, y);
    var g = grads[color + r];
    if (!g) {
      g = c.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
      g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, color); g.addColorStop(1, color);
      grads[color + r] = g;
    }
    c.fillStyle = g; circle(c, 0, 0, r); c.fill();
    c.lineWidth = look === 'hover' || look === 'nudge' ? 8 : 6; c.strokeStyle = look === 'nudge' ? '#ff9f1c' : INK; c.stroke();
    c.fillStyle = '#ffffffaa'; c.beginPath(); c.ellipse(-r * 0.38, -r * 0.45, r * 0.22, r * 0.12, -0.6, 0, TAU); c.fill();
    c.fillStyle = INK; c.font = '700 ' + Math.round(r * 1.12) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(ch, 0, r * (WG.isArabic(ch) ? 0.02 : 0.06));
    c.restore();
  };
  // A popped bubble: a ring and drops flying out, k 0..1.
  A.pop = function (c, x, y, r, color, k) {
    c.save();
    c.globalAlpha = 1 - k;
    c.strokeStyle = color; c.lineWidth = 6 * (1 - k) + 1;
    circle(c, x, y, r * (1 + k * 0.8)); c.stroke();
    c.fillStyle = color;
    for (var i = 0; i < 8; i++) { var a = i / 8 * TAU; circle(c, x + Math.cos(a) * r * (1 + k * 1.4), y + Math.sin(a) * r * (1 + k * 1.4), 6 * (1 - k)); c.fill(); }
    c.restore();
  };

  // A soil mound (a seed waiting) at (x, y).
  A.mound = function (c, x, y) {
    c.fillStyle = '#5a341b'; c.beginPath(); c.ellipse(x, y + 4, 40, 15, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#c8a26a'; c.beginPath(); c.ellipse(x, y - 4, 7, 5, 0.3, 0, TAU); c.fill();
  };

  // A flower grown k (0..1) at (x, y) on the soil, size s, colour index n, swaying by sway.
  A.flower = function (c, x, y, k, n, s, sway) {
    if (k <= 0) return;
    var col = A.FLOWER_COLORS[n % A.FLOWER_COLORS.length], h = 84 * s * Math.min(1, k * 1.4), top = y - h, bend = (sway || 0) * 10 * s;
    c.save();
    c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = 9 * s; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + bend * 0.3, y - h / 2, x + bend, top); c.stroke();
    c.strokeStyle = '#3fae3a'; c.lineWidth = 5 * s; c.stroke();
    var lk = Math.min(1, Math.max(0, (k - 0.25) / 0.35));
    if (lk > 0) {
      c.fillStyle = '#5cc94a'; c.strokeStyle = INK; c.lineWidth = 2.5 * s;
      c.beginPath(); c.ellipse(x - 13 * s * lk, y - h * 0.4, 14 * s * lk, 6 * s * lk, -0.5, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(x + 13 * s * lk, y - h * 0.58, 14 * s * lk, 6 * s * lk, 0.5, 0, TAU); c.fill(); c.stroke();
    }
    var pk = Math.min(1, Math.max(0, (k - 0.5) / 0.5)), px = x + bend, R = 22 * s * pk;
    if (pk > 0) {
      c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = 2.5 * s;
      var petals = 5 + (n % 3);
      for (var i = 0; i < petals; i++) {
        var a = i / petals * TAU + n;
        c.beginPath(); c.ellipse(px + Math.cos(a) * R * 0.75, top + Math.sin(a) * R * 0.75, R * 0.55, R * 0.36, a, 0, TAU); c.fill(); c.stroke();
      }
      c.fillStyle = '#ffd43b'; circle(c, px, top, R * 0.45); c.fill(); c.stroke();
      if (s >= 0.9) {
        c.fillStyle = INK; circle(c, px - R * 0.15, top - R * 0.05, R * 0.07); c.fill(); circle(c, px + R * 0.15, top - R * 0.05, R * 0.07); c.fill();
        c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.arc(px, top + R * 0.08, R * 0.14, 0.3, Math.PI - 0.3); c.stroke();
      }
    } else {
      c.fillStyle = '#5cc94a'; c.strokeStyle = INK; c.lineWidth = 2.5 * s; circle(c, px, top, 7 * s); c.fill(); c.stroke();
    }
    c.restore();
  };

  // The bee buddy at (x, y); carry: a letter it holds under it; dir: -1 faces left.
  A.bee = function (c, x, y, t, s, carry, dir) {
    c.save(); c.translate(x, y); c.scale((s || 1) * (dir || 1), s || 1);
    var f = Math.sin(t * 40) * 0.5 + 0.5;
    if (carry) {
      c.save(); c.scale(dir || 1, 1);
      c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 3; circle(c, 0, 34, 22); c.fill(); c.stroke();
      c.fillStyle = '#2f9e44'; c.font = '700 28px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(carry, 0, 35);
      c.restore();
    }
    c.fillStyle = '#ffffffcc'; c.strokeStyle = INK; c.lineWidth = 2;
    c.beginPath(); c.ellipse(-4, -12, 8, 12 * (0.6 + f * 0.4), -0.4, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(6, -12, 8, 12 * (0.6 + f * 0.4), 0.4, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#ffd43b'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, 18, 12, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = INK; c.fillRect(-6, -11, 5, 22); c.fillRect(4, -11, 5, 22);
    circle(c, 13, -3, 2.5); c.fill();
    c.strokeStyle = INK; c.lineWidth = 1.5; c.beginPath(); c.arc(12, 2, 3, 0.2, Math.PI - 0.2); c.stroke();
    c.restore();
  };

  // The race clock: a ring that empties, with the seconds left in it.
  A.clock = function (c, x, y, r, left, total, t) {
    var k = Math.max(0, Math.min(1, left / total)), low = left < 10;
    c.save();
    c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 5; circle(c, x, y, r); c.fill(); c.stroke();
    c.fillStyle = low ? '#ff6b6b' : '#5cc94a';
    c.beginPath(); c.moveTo(x, y); c.arc(x, y, r - 7, -Math.PI / 2, -Math.PI / 2 + k * TAU); c.closePath(); c.fill();
    c.fillStyle = '#fff'; circle(c, x, y, r * 0.58); c.fill();
    var pulse = low ? 1 + Math.abs(Math.sin(t * 6)) * 0.12 : 1;
    c.fillStyle = INK; c.font = '700 ' + Math.round(r * 0.62 * pulse) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(Math.ceil(left)), x, y + 2);
    c.restore();
  };
})();

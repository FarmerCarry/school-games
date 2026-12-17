/* حديقة الكلمات — drawing: the garden, the picture card, letter bubbles, flowers and bees.
 * The garden behind everything is drawn once per size into an offscreen canvas; a frame is a
 * blit, the card, the word and a few bubbles. Pictures come from pics.js. Extends WG.art. */
(function () {
  'use strict';
  var WG = window.WG, A = WG.art, W = WG.W, H = WG.H, TAU = Math.PI * 2, INK = '#1c2250';
  A.BED = 640;   // top of the garden bed
  A.BUBBLE_COLORS = ['#ff8fab', '#ffd43b', '#74c0fc', '#8ce99a', '#d0bfff', '#ffa94d'];
  A.FLOWER_COLORS = ['#ff6b9d', '#ffd43b', '#b197fc', '#ff922b', '#4dabf7', '#ff6b6b', '#ffffff'];

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }

  A.background = function (c, night) {
    var g = c.createLinearGradient(0, 0, 0, A.BED);
    g.addColorStop(0, night ? '#2b2f77' : '#8fd8ff'); g.addColorStop(1, night ? '#6c5ce7' : '#e3f7ff');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#ffe066'; circle(c, 1130, 110, 52); c.fill();
    c.fillStyle = '#fff3bf88'; circle(c, 1130, 110, 74); c.fill();
    c.fillStyle = '#ffffffd9';
    [[170, 120, 1], [520, 80, 0.8], [880, 150, 0.9]].forEach(function (p) {
      var s = p[2];
      c.beginPath(); c.ellipse(p[0], p[1], 78 * s, 26 * s, 0, 0, TAU); c.ellipse(p[0] + 44 * s, p[1] - 16 * s, 46 * s, 26 * s, 0, 0, TAU); c.ellipse(p[0] - 40 * s, p[1] - 8 * s, 36 * s, 20 * s, 0, 0, TAU); c.fill();
    });
    c.fillStyle = '#a9e48f'; c.beginPath(); c.ellipse(260, A.BED + 30, 520, 150, 0, Math.PI, 0); c.fill();
    c.fillStyle = '#8fd879'; c.beginPath(); c.ellipse(1040, A.BED + 40, 560, 170, 0, Math.PI, 0); c.fill();
    // the bed
    c.fillStyle = '#7a4b2a'; c.fillRect(0, A.BED, W, H - A.BED);
    c.fillStyle = '#6a3f22'; for (var i = 0; i < 40; i++) { circle(c, (i * 173) % W, A.BED + 22 + (i * 37) % 60, 4 + (i % 3)); c.fill(); }
    c.fillStyle = '#5cc94a'; c.beginPath(); c.moveTo(0, A.BED + 6);
    for (var x = 0; x <= W; x += 20) c.lineTo(x, A.BED + (x / 20 % 2 ? -8 : 6));
    c.lineTo(W, A.BED + 14); c.lineTo(0, A.BED + 14); c.fill();
  };

  // The picture card of a word at (x, y) (its middle), s = 1 for 300 x 250.
  A.card = function (c, id, mod, x, y, s, tint) {
    c.save(); c.translate(x, y); c.scale(s, s);
    c.fillStyle = '#1c225044'; rr(c, -150, -118, 300, 250, 34); c.fill();
    c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 6; rr(c, -150, -125, 300, 250, 34); c.fill(); c.stroke();
    c.fillStyle = tint || '#fff3bf'; rr(c, -134, -109, 268, 218, 24); c.fill();
    A.pic(c, id, mod, 0, 0, 200);
    c.restore();
  };

  // A letter bubble. state: '' | 'hover' | 'gone' | 'nudge' ; t is time for the shine.
  A.bubble = function (c, x, y, r, ch, color, state, t) {
    c.save();
    if (state === 'gone') c.globalAlpha = 0.28;
    if (state === 'nudge') { c.shadowColor = '#fff27a'; c.shadowBlur = 34; }
    var g = c.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.35, color); g.addColorStop(1, color);
    c.fillStyle = g; circle(c, x, y, r); c.fill();
    c.shadowBlur = 0;
    c.lineWidth = state === 'hover' || state === 'nudge' ? 8 : 6; c.strokeStyle = state === 'nudge' ? '#ffb000' : INK; c.stroke();
    c.fillStyle = '#ffffffaa'; c.beginPath(); c.ellipse(x - r * 0.38, y - r * 0.45, r * 0.22, r * 0.12, -0.6, 0, TAU); c.fill();
    c.fillStyle = INK; c.font = '700 ' + Math.round(r * 1.12) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(ch, x, y + r * (WG.isArabic(ch) ? 0.02 : 0.06));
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
      if (s >= 0.9) { c.fillStyle = INK; circle(c, px - R * 0.15, top - R * 0.05, R * 0.07); c.fill(); circle(c, px + R * 0.15, top - R * 0.05, R * 0.07); c.fill(); }
    } else {
      c.fillStyle = '#5cc94a'; c.strokeStyle = INK; c.lineWidth = 2.5 * s; circle(c, px, top, 7 * s); c.fill(); c.stroke();
    }
    c.restore();
  };

  A.bee = function (c, x, y, t, s) {
    c.save(); c.translate(x, y); c.scale(s || 1, s || 1);
    var f = Math.sin(t * 40) * 0.5 + 0.5;
    c.fillStyle = '#ffffffcc'; c.strokeStyle = INK; c.lineWidth = 2;
    c.beginPath(); c.ellipse(-4, -12, 8, 12 * (0.6 + f * 0.4), -0.4, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(6, -12, 8, 12 * (0.6 + f * 0.4), 0.4, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#ffd43b'; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, 18, 12, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = INK; c.fillRect(-6, -11, 5, 22); c.fillRect(4, -11, 5, 22);
    circle(c, 13, -3, 2.5); c.fill();
    c.restore();
  };
})();

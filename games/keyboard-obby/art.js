/* مغامرة الكيبورد — drawing: the sky, the giant keyboard (drawn once per size), زرّور the
 * jelly and the glow on the key he wants. Extends KO with KO.art. */
(function () {
  'use strict';
  var KO = window.KO, W = KO.W, H = KO.H, TAU = Math.PI * 2, INK = '#1c1a3a';
  var A = KO.art = {};
  A.U = 80; A.X0 = (W - 15 * A.U) / 2; A.Y0 = 296; A.DEPTH = 9;

  A.keyRect = function (k) { return { x: A.X0 + k.x * A.U + 4, y: A.Y0 + k.row * A.U + 4, w: k.w * A.U - 8, h: A.U - 8 - A.DEPTH }; };
  A.keyTop = function (code) { var k = KO.KEY[code], r = A.keyRect(k); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; };

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }

  A.sky = function (c, color) {
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#2b2a6e'); g.addColorStop(0.45, '#5b4bb7'); g.addColorStop(1, '#ff8fc7');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.fillStyle = '#ffffff';
    for (var i = 0; i < 50; i++) { var s = (i % 3) + 1; c.globalAlpha = 0.25 + (i % 4) * 0.12; c.fillRect((i * 263) % W, (i * 131) % 260, s, s); }
    c.globalAlpha = 1;
    // the desk under the keyboard
    c.fillStyle = '#2a2350'; rr(c, A.X0 - 22, A.Y0 - 18, 15 * A.U + 44, 5 * A.U + 40, 30); c.fill();
    c.fillStyle = color || '#ffd23f'; c.globalAlpha = 0.35; rr(c, A.X0 - 22, A.Y0 - 18, 15 * A.U + 44, 8, 4); c.fill(); c.globalAlpha = 1;
  };

  // One key cap; state: '' | 'used' (never asked) | 'pool' (this level uses it).
  A.key = function (c, k, state, legend) {
    var r = A.keyRect(k), used = state === 'pool';
    c.fillStyle = used ? '#bcb6e6' : '#4a4280'; rr(c, r.x, r.y + A.DEPTH, r.w, r.h, 12); c.fill();
    c.fillStyle = used ? '#ffffff' : '#6b62a8'; rr(c, r.x, r.y, r.w, r.h, 12); c.fill();
    c.strokeStyle = INK; c.lineWidth = 3; rr(c, r.x, r.y, r.w, r.h + A.DEPTH, 12); c.stroke();
    var big = legend === 'en' ? k.lat : k.ar || k.lat, small = legend === 'en' ? k.ar : k.lat;
    c.fillStyle = used ? INK : '#cfc9f5';
    c.textBaseline = 'middle'; c.textAlign = 'center';
    if (k.code === 'Space') { c.font = '700 20px Fredoka, sans-serif'; c.fillText('مسافة · Space', r.x + r.w / 2, r.y + r.h / 2); }
    else if (k.w > 1.2) { c.font = '700 16px Fredoka, sans-serif'; c.fillText(k.lat, r.x + r.w / 2, r.y + r.h / 2); }
    else {
      c.font = '700 30px Fredoka, sans-serif'; c.fillText(big || '', r.x + r.w / 2, r.y + r.h / 2 + 4);
      if (small && small !== big) { c.font = '700 15px Fredoka, sans-serif'; c.textAlign = 'left'; c.fillText(small, r.x + 7, r.y + 13); }
    }
    if (k.bump) { c.fillStyle = used ? '#1c1a3a88' : '#cfc9f588'; rr(c, r.x + r.w / 2 - 9, r.y + r.h - 10, 18, 4, 2); c.fill(); }
  };
  A.keyboard = function (c, pool, legend) {
    for (var i = 0; i < KO.KEYS.length; i++) A.key(c, KO.KEYS[i], pool.indexOf(KO.KEYS[i].code) >= 0 || KO.KEYS[i].code === 'Enter' ? 'pool' : '', legend);
  };

  // The glow on the wanted key (pulse 0..1), and a pressed key sinking (down 0..1).
  A.glow = function (c, code, pulse, color) {
    var r = A.keyRect(KO.KEY[code]);
    c.save();
    c.shadowColor = color; c.shadowBlur = 22 + pulse * 18;
    c.strokeStyle = color; c.lineWidth = 7; rr(c, r.x - 3, r.y - 3, r.w + 6, r.h + A.DEPTH + 6, 15); c.stroke();
    c.restore();
    c.fillStyle = color; c.globalAlpha = 0.25 + pulse * 0.2; rr(c, r.x, r.y, r.w, r.h, 12); c.fill(); c.globalAlpha = 1;
  };
  A.flashKey = function (c, code, color, a) {
    var r = A.keyRect(KO.KEY[code]);
    c.fillStyle = color; c.globalAlpha = a; rr(c, r.x, r.y, r.w, r.h + A.DEPTH, 12); c.fill(); c.globalAlpha = 1;
  };
  A.coin = function (c, x, y, s, t) {
    var w = Math.abs(Math.cos(t * 3)) * 0.8 + 0.2;
    c.save(); c.translate(x, y); c.scale(w * s, s);
    c.fillStyle = '#ffd23f'; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 11, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#fff3b0'; c.beginPath(); c.arc(-3, -3, 3.5, 0, TAU); c.fill();
    c.restore();
  };

  // زرّور at (x, y) (his feet), squash sq (-1..1), looking dx, colour, mood: '' | 'oops' | 'yay' | 'slime'.
  A.hero = function (c, x, y, sq, dx, color, mood, t) {
    var sx = 1 + sq * 0.25, sy = 1 - sq * 0.25;
    c.save(); c.translate(x, y); c.scale(sx, sy);
    var fill = color;
    if (color === 'rainbow') { fill = c.createLinearGradient(-30, -60, 30, 0); ['#ff5e5e', '#ffd23f', '#5be3a6', '#5bc0ff', '#9f7aea'].forEach(function (k, i) { fill.addColorStop(i / 4, k); }); }
    c.fillStyle = '#00000033'; c.beginPath(); c.ellipse(0, 2, 30, 8, 0, 0, TAU); c.fill();
    c.fillStyle = fill; c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.moveTo(-30, 0); c.quadraticCurveTo(-34, -52, 0, -56); c.quadraticCurveTo(34, -52, 30, 0); c.quadraticCurveTo(0, 6, -30, 0); c.fill(); c.stroke();
    c.fillStyle = '#ffffff88'; c.beginPath(); c.ellipse(-12, -40, 8, 5, -0.5, 0, TAU); c.fill();
    var ex = dx * 4;
    if (mood === 'yay') {
      c.strokeStyle = INK; c.lineWidth = 3.5;
      c.beginPath(); c.arc(-10 + ex, -28, 5, Math.PI, 0); c.stroke(); c.beginPath(); c.arc(10 + ex, -28, 5, Math.PI, 0); c.stroke();
    } else {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-10 + ex, -30, 7, 9, 0, 0, TAU); c.ellipse(10 + ex, -30, 7, 9, 0, 0, TAU); c.fill();
      c.fillStyle = INK; c.beginPath(); c.arc(-9 + ex * 1.6, mood === 'oops' ? -34 : -29, 3.6, 0, TAU); c.arc(11 + ex * 1.6, mood === 'oops' ? -34 : -29, 3.6, 0, TAU); c.fill();
    }
    c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath();
    if (mood === 'oops') c.arc(ex, -12, 5, 0, TAU); else c.arc(ex, -18, 7, 0.2, Math.PI - 0.2);
    c.stroke();
    if (mood === 'slime') { c.fillStyle = '#ff6fae99'; c.beginPath(); c.ellipse(0, -48, 24, 12, 0, 0, TAU); c.fill(); }
    c.restore();
  };
})();

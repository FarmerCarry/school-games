/* ابحث وكبّر — drawing: the four places and every little thing that can hide in them.
 * Each thing is drawn around (0, 0) with radius r in its colour, with a dark outline, so the
 * same picture works in the scene, through the lens and in the tray. Exposes SZ.art. */
(function () {
  'use strict';
  var SZ = window.SZ, W = SZ.W, H = SZ.H, TAU = Math.PI * 2, INK = '#2a1d3a';
  var A = SZ.art = {};

  function shade(hex, k) {
    var n = parseInt(hex.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
    var f = function (v) { return Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k); };
    return 'rgb(' + f(r) + ',' + f(g) + ',' + f(b) + ')';
  }
  function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, TAU); }
  function eyes(c, r, dx, dy, s) {
    c.fillStyle = '#fff'; circle(c, -dx * r, dy * r, s * r); c.fill(); circle(c, dx * r, dy * r, s * r); c.fill();
    c.fillStyle = INK; circle(c, -dx * r + s * r * 0.2, dy * r, s * r * 0.55); c.fill(); circle(c, dx * r + s * r * 0.2, dy * r, s * r * 0.55); c.fill();
  }

  var D = {
    flower: function (c, r, col) {
      c.fillStyle = col;
      for (var i = 0; i < 5; i++) { var a = i * TAU / 5; circle(c, Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5, r * 0.45); c.fill(); c.stroke(); }
      c.fillStyle = '#ffd23f'; circle(c, 0, 0, r * 0.35); c.fill(); c.stroke();
    },
    kite: function (c, r, col) {
      c.fillStyle = col;
      c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.7, -r * 0.1); c.lineTo(0, r * 0.75); c.lineTo(-r * 0.7, -r * 0.1); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, -r); c.lineTo(0, r * 0.75); c.moveTo(-r * 0.7, -r * 0.1); c.lineTo(r * 0.7, -r * 0.1); c.stroke();
      c.beginPath(); c.moveTo(0, r * 0.75); c.quadraticCurveTo(r * 0.3, r * 0.95, 0, r * 1.15); c.stroke();
    },
    ball: function (c, r, col) {
      c.fillStyle = col; circle(c, 0, 0, r * 0.85); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-r * 0.85, 0); c.quadraticCurveTo(0, -r * 0.5, r * 0.85, 0); c.quadraticCurveTo(0, r * 0.1, -r * 0.85, 0); c.fill(); c.stroke();
    },
    duck: function (c, r, col) {
      c.fillStyle = col;
      c.beginPath(); c.ellipse(-r * 0.05, r * 0.3, r * 0.75, r * 0.5, 0, 0, TAU); c.fill(); c.stroke();
      circle(c, r * 0.35, -r * 0.3, r * 0.42); c.fill(); c.stroke();
      c.fillStyle = '#ff9a1f'; c.beginPath(); c.ellipse(r * 0.82, -r * 0.22, r * 0.25, r * 0.12, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = INK; circle(c, r * 0.45, -r * 0.38, r * 0.08); c.fill();
    },
    leaf: function (c, r, col) {
      c.fillStyle = col;
      c.beginPath(); c.moveTo(-r, r * 0.2); c.quadraticCurveTo(-r * 0.2, -r, r, -r * 0.3); c.quadraticCurveTo(r * 0.2, r * 0.9, -r, r * 0.2); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-r, r * 0.2); c.lineTo(r * 0.6, -r * 0.2); c.stroke();
    },
    mushroom: function (c, r, col) {
      c.fillStyle = '#fff3dc'; c.beginPath(); c.roundRect(-r * 0.28, -r * 0.1, r * 0.56, r * 0.95, r * 0.15); c.fill(); c.stroke();
      c.fillStyle = col; c.beginPath(); c.moveTo(-r, 0); c.quadraticCurveTo(-r, -r, 0, -r); c.quadraticCurveTo(r, -r, r, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff'; circle(c, -r * 0.4, -r * 0.4, r * 0.14); c.fill(); circle(c, r * 0.3, -r * 0.55, r * 0.12); c.fill();
    },
    apple: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, -r * 0.55);
      c.bezierCurveTo(r * 0.9, -r * 0.95, r * 1.1, r * 0.4, 0, r * 0.85); c.bezierCurveTo(-r * 1.1, r * 0.4, -r * 0.9, -r * 0.95, 0, -r * 0.55); c.fill(); c.stroke();
      c.strokeStyle = INK; c.beginPath(); c.moveTo(0, -r * 0.55); c.lineTo(r * 0.1, -r * 0.95); c.stroke();
      c.fillStyle = '#5fd35a'; c.beginPath(); c.ellipse(r * 0.32, -r * 0.82, r * 0.22, r * 0.1, -0.5, 0, TAU); c.fill(); c.stroke();
    },
    snail: function (c, r, col) {
      c.fillStyle = '#ffd9a8'; c.beginPath(); c.ellipse(0, r * 0.55, r, r * 0.25, 0, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(r * 0.75, r * 0.45); c.lineTo(r * 0.95, -r * 0.1); c.stroke();
      c.fillStyle = col; circle(c, -r * 0.1, 0, r * 0.62); c.fill(); c.stroke();
      c.beginPath(); c.arc(-r * 0.1, 0, r * 0.35, 0, Math.PI * 1.5); c.stroke();
    },
    balloon: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.ellipse(0, -r * 0.2, r * 0.68, r * 0.8, 0, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, r * 0.6); c.quadraticCurveTo(-r * 0.25, r * 0.85, 0, r * 1.1); c.stroke();
      c.fillStyle = '#ffffff99'; c.beginPath(); c.ellipse(-r * 0.25, -r * 0.45, r * 0.12, r * 0.22, -0.4, 0, TAU); c.fill();
    },
    cat: function (c, r, col) {
      c.fillStyle = col;
      c.beginPath(); c.moveTo(-r * 0.75, -r * 0.2); c.lineTo(-r * 0.6, -r * 0.95); c.lineTo(-r * 0.15, -r * 0.6); c.lineTo(r * 0.15, -r * 0.6); c.lineTo(r * 0.6, -r * 0.95); c.lineTo(r * 0.75, -r * 0.2); c.closePath(); c.fill(); c.stroke();
      circle(c, 0, 0, r * 0.78); c.fill(); c.stroke();
      eyes(c, r, 0.3, -0.05, 0.16);
      c.fillStyle = '#ff8fb0'; circle(c, 0, r * 0.22, r * 0.08); c.fill();
    },
    fish: function (c, r, col) {
      c.fillStyle = col;
      c.beginPath(); c.moveTo(-r * 0.6, 0); c.lineTo(-r, -r * 0.45); c.lineTo(-r, r * 0.45); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(r * 0.05, 0, r * 0.72, r * 0.48, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = INK; circle(c, r * 0.4, -r * 0.1, r * 0.09); c.fill();
    },
    shell: function (c, r, col) {
      c.fillStyle = col;
      c.beginPath(); c.moveTo(0, r * 0.8); c.lineTo(-r * 0.9, -r * 0.1); c.quadraticCurveTo(0, -r * 1.2, r * 0.9, -r * 0.1); c.closePath(); c.fill(); c.stroke();
      for (var i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(0, r * 0.8); c.lineTo(i * r * 0.32, -r * 0.62 + Math.abs(i) * r * 0.18); c.stroke(); }
    },
    crab: function (c, r, col) {
      c.fillStyle = col;
      circle(c, -r * 0.75, -r * 0.45, r * 0.24); c.fill(); c.stroke(); circle(c, r * 0.75, -r * 0.45, r * 0.24); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, r * 0.1, r * 0.72, r * 0.5, 0, 0, TAU); c.fill(); c.stroke();
      eyes(c, r, 0.22, -0.2, 0.15);
    },
    star: function (c, r, col) {
      c.fillStyle = col; c.beginPath();
      for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.42 : r; c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
      c.closePath(); c.fill(); c.stroke();
    },
    boat: function (c, r, col) {
      c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.65, r * 0.2); c.lineTo(0, r * 0.2); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, -r); c.lineTo(0, r * 0.3); c.stroke();
      c.fillStyle = col; c.beginPath(); c.moveTo(-r, r * 0.3); c.lineTo(r, r * 0.3); c.lineTo(r * 0.65, r * 0.8); c.lineTo(-r * 0.65, r * 0.8); c.closePath(); c.fill(); c.stroke();
    },
    heart: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.moveTo(0, r * 0.85);
      c.bezierCurveTo(-r * 1.3, -r * 0.1, -r * 0.55, -r * 1.05, 0, -r * 0.35); c.bezierCurveTo(r * 0.55, -r * 1.05, r * 1.3, -r * 0.1, 0, r * 0.85); c.fill(); c.stroke();
    },
    car: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.roundRect(-r, -r * 0.1, r * 2, r * 0.6, r * 0.2); c.fill(); c.stroke();
      c.beginPath(); c.roundRect(-r * 0.55, -r * 0.55, r * 1.05, r * 0.5, r * 0.2); c.fill(); c.stroke();
      c.fillStyle = '#bfe8ff'; c.fillRect(-r * 0.4, -r * 0.45, r * 0.75, r * 0.3);
      c.fillStyle = INK; circle(c, -r * 0.55, r * 0.55, r * 0.24); c.fill(); circle(c, r * 0.55, r * 0.55, r * 0.24); c.fill();
    },
    bear: function (c, r, col) {
      c.fillStyle = col;
      circle(c, -r * 0.6, -r * 0.6, r * 0.28); c.fill(); c.stroke(); circle(c, r * 0.6, -r * 0.6, r * 0.28); c.fill(); c.stroke();
      circle(c, 0, 0, r * 0.78); c.fill(); c.stroke();
      c.fillStyle = shade(col, 0.5); c.beginPath(); c.ellipse(0, r * 0.25, r * 0.32, r * 0.24, 0, 0, TAU); c.fill();
      c.fillStyle = INK; circle(c, -r * 0.28, -r * 0.15, r * 0.09); c.fill(); circle(c, r * 0.28, -r * 0.15, r * 0.09); c.fill(); circle(c, 0, r * 0.18, r * 0.1); c.fill();
    },
    robot: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.roundRect(-r * 0.7, -r * 0.6, r * 1.4, r * 1.3, r * 0.25); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(0, -r * 0.6); c.lineTo(0, -r); c.stroke();
      c.fillStyle = '#ff4d4d'; circle(c, 0, -r, r * 0.12); c.fill();
      c.fillStyle = '#fff'; c.fillRect(-r * 0.45, -r * 0.3, r * 0.3, r * 0.3); c.fillRect(r * 0.15, -r * 0.3, r * 0.3, r * 0.3);
      c.fillStyle = INK; c.fillRect(-r * 0.4, r * 0.25, r * 0.8, r * 0.12);
    },
    cupcake: function (c, r, col) {
      c.fillStyle = '#ffd9a8'; c.beginPath(); c.moveTo(-r * 0.65, 0); c.lineTo(r * 0.65, 0); c.lineTo(r * 0.45, r * 0.85); c.lineTo(-r * 0.45, r * 0.85); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.8, 0); c.quadraticCurveTo(-r * 0.8, -r * 0.8, 0, -r * 0.75); c.quadraticCurveTo(r * 0.8, -r * 0.8, r * 0.8, 0); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ff4d4d'; circle(c, 0, -r * 0.85, r * 0.15); c.fill(); c.stroke();
    },
    sock: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.4, -r); c.lineTo(r * 0.25, -r); c.lineTo(r * 0.25, r * 0.2); c.quadraticCurveTo(r * 0.9, r * 0.3, r * 0.8, r * 0.75); c.lineTo(-r * 0.1, r * 0.75); c.quadraticCurveTo(-r * 0.45, r * 0.6, -r * 0.4, r * 0.2); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#fff'; c.fillRect(-r * 0.4, -r, r * 0.65, r * 0.25); c.strokeRect(-r * 0.4, -r, r * 0.65, r * 0.25);
    },
    key: function (c, r, col) {
      c.fillStyle = col; circle(c, -r * 0.5, 0, r * 0.42); c.fill(); c.stroke();
      c.fillStyle = '#fff8'; circle(c, -r * 0.5, 0, r * 0.15); c.fill();
      c.fillStyle = col; c.beginPath(); c.rect(-r * 0.1, -r * 0.12, r * 1.05, r * 0.24); c.rect(r * 0.6, 0, r * 0.15, r * 0.35); c.rect(r * 0.3, 0, r * 0.15, r * 0.28); c.fill(); c.stroke();
    },
    bell: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.75, r * 0.5); c.quadraticCurveTo(-r * 0.65, -r * 0.85, 0, -r * 0.85); c.quadraticCurveTo(r * 0.65, -r * 0.85, r * 0.75, r * 0.5); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = INK; circle(c, 0, r * 0.62, r * 0.16); c.fill();
    },
    rocket: function (c, r, col) {
      c.fillStyle = '#ff9a1f'; c.beginPath(); c.moveTo(-r * 0.2, r * 0.65); c.lineTo(0, r * 1.05); c.lineTo(r * 0.2, r * 0.65); c.fill();
      c.fillStyle = col; c.beginPath(); c.moveTo(-r * 0.35, r * 0.65); c.lineTo(-r * 0.35, -r * 0.3); c.quadraticCurveTo(0, -r * 1.1, r * 0.35, -r * 0.3); c.lineTo(r * 0.35, r * 0.65); c.closePath(); c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-r * 0.35, r * 0.2); c.lineTo(-r * 0.7, r * 0.7); c.lineTo(-r * 0.35, r * 0.65); c.moveTo(r * 0.35, r * 0.2); c.lineTo(r * 0.7, r * 0.7); c.lineTo(r * 0.35, r * 0.65); c.fill(); c.stroke();
      c.fillStyle = '#bfe8ff'; circle(c, 0, -r * 0.2, r * 0.17); c.fill(); c.stroke();
    },
    planet: function (c, r, col) {
      c.fillStyle = col; circle(c, 0, 0, r * 0.62); c.fill(); c.stroke();
      c.strokeStyle = INK; c.beginPath(); c.ellipse(0, 0, r, r * 0.3, -0.35, 0.15, Math.PI - 0.15); c.stroke();
      c.strokeStyle = shade(col, 0.5); c.lineWidth *= 0.7; c.beginPath(); c.ellipse(0, 0, r, r * 0.3, -0.35, 0.15, Math.PI - 0.15); c.stroke();
    },
    ufo: function (c, r, col) {
      c.fillStyle = '#bfe8ffcc'; c.beginPath(); c.arc(0, -r * 0.1, r * 0.42, Math.PI, 0); c.fill(); c.stroke();
      c.fillStyle = col; c.beginPath(); c.ellipse(0, r * 0.1, r, r * 0.32, 0, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#ffe14d'; circle(c, -r * 0.5, r * 0.12, r * 0.08); c.fill(); circle(c, 0, r * 0.2, r * 0.08); c.fill(); circle(c, r * 0.5, r * 0.12, r * 0.08); c.fill();
    },
    moon: function (c, r, col) {
      c.fillStyle = col; c.beginPath(); c.arc(0, 0, r * 0.8, Math.PI * 0.35, Math.PI * 1.65); c.quadraticCurveTo(-r * 0.1, 0, r * 0.8 * Math.cos(Math.PI * 0.35), r * 0.8 * Math.sin(Math.PI * 0.35)); c.fill(); c.stroke();
    }
  };
  A.kinds = Object.keys(D);

  // One thing, centred at (x, y), radius r.
  A.thing = function (c, kind, color, x, y, r, rot) {
    var draw = D[kind];
    if (!draw) return;
    c.save();
    c.translate(x, y);
    if (rot) c.rotate(rot);
    c.lineJoin = 'round'; c.lineCap = 'round';
    c.strokeStyle = INK; c.lineWidth = Math.max(1.2, r * 0.11);
    draw(c, r, color);
    c.restore();
  };

  // A place, filling the whole picture (the tray covers the bottom).
  A.scene = function (c, id) {
    var g, i;
    if (id === 'park') {
      g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#8fd8ff'); g.addColorStop(0.45, '#d9f4ff'); g.addColorStop(0.46, '#8ee07a'); g.addColorStop(1, '#5cbf4f');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#ffffffcc';
      [[180, 120], [620, 90], [1050, 140]].forEach(function (p) { c.beginPath(); c.ellipse(p[0], p[1], 80, 26, 0, 0, TAU); c.ellipse(p[0] + 50, p[1] - 14, 50, 24, 0, 0, TAU); c.fill(); });
      c.fillStyle = '#7ccf63'; c.beginPath(); c.ellipse(300, 340, 420, 90, 0, Math.PI, 0); c.ellipse(980, 340, 460, 110, 0, Math.PI, 0); c.fill();
      c.fillStyle = '#f3d9a4'; c.beginPath(); c.moveTo(560, H); c.quadraticCurveTo(700, 470, 640, 330); c.lineTo(690, 330); c.quadraticCurveTo(780, 480, 760, H); c.fill();
      for (i = 0; i < 6; i++) { var tx = 90 + i * 220, ty = 300 + (i % 2) * 30; c.fillStyle = '#8a5a2b'; c.fillRect(tx - 10, ty, 20, 70); c.fillStyle = i % 2 ? '#3fae4a' : '#4cc35a'; circle(c, tx, ty - 10, 58); c.fill(); }
    } else if (id === 'beach') {
      g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#6fd0ff'); g.addColorStop(0.32, '#c8f0ff'); g.addColorStop(0.33, '#2fa6e0'); g.addColorStop(0.55, '#5cc6ef'); g.addColorStop(0.56, '#ffe3a3'); g.addColorStop(1, '#f6cf7e');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#ffe14d'; circle(c, 1100, 110, 56); c.fill();
      c.strokeStyle = '#ffffff99'; c.lineWidth = 4;
      for (i = 0; i < 9; i++) { c.beginPath(); c.arc(80 + i * 150, 330, 30, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); }
      c.fillStyle = '#ffffff55'; c.beginPath(); c.moveTo(0, 395); for (i = 0; i <= 32; i++) c.lineTo(i * 40, 395 + Math.sin(i) * 8); c.lineTo(W, 410); c.lineTo(0, 410); c.fill();
      c.fillStyle = '#e9b866'; for (i = 0; i < 40; i++) { circle(c, (i * 331) % W, 430 + (i * 97) % 200, 3); c.fill(); }
    } else if (id === 'toys') {
      c.fillStyle = '#ffe9f3'; c.fillRect(0, 0, W, H);
      c.fillStyle = '#ffd6e8'; for (i = 0; i < 16; i++) c.fillRect(i * 80, 0, 40, 430);
      c.fillStyle = '#c98b55'; c.fillRect(0, 430, W, H - 430);
      c.fillStyle = '#b77a46'; for (i = 0; i < 10; i++) c.fillRect(0, 450 + i * 32, W, 4);
      c.fillStyle = '#8fd3ff'; c.beginPath(); c.ellipse(640, 560, 420, 110, 0, 0, TAU); c.fill();
      c.fillStyle = '#ffffff55'; c.beginPath(); c.ellipse(640, 560, 330, 80, 0, 0, TAU); c.fill();
      c.fillStyle = '#9c6a3e'; c.fillRect(80, 190, 360, 14); c.fillRect(840, 160, 360, 14); c.fillRect(80, 320, 360, 14); c.fillRect(840, 290, 360, 14);
      c.fillStyle = '#bfe8ff'; c.strokeStyle = '#fff'; c.lineWidth = 10; c.fillRect(530, 110, 220, 160); c.strokeRect(530, 110, 220, 160);
    } else {
      g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b0d3a'); g.addColorStop(1, '#2a145a');
      c.fillStyle = g; c.fillRect(0, 0, W, H);
      c.fillStyle = '#7a4dff33'; c.beginPath(); c.ellipse(380, 260, 300, 120, -0.3, 0, TAU); c.fill();
      c.fillStyle = '#ff6bd633'; c.beginPath(); c.ellipse(900, 330, 260, 100, 0.4, 0, TAU); c.fill();
      c.fillStyle = '#fff'; for (i = 0; i < 160; i++) { var s = (i % 3) + 1; c.fillRect((i * 367) % W, (i * 211) % H, s, s); }
      c.fillStyle = '#b7b3d6'; c.beginPath(); c.ellipse(640, 760, 900, 220, 0, 0, TAU); c.fill();
      c.fillStyle = '#9a96c0'; [[260, 600, 40], [520, 640, 26], [900, 610, 48], [1120, 650, 30]].forEach(function (p) { c.beginPath(); c.ellipse(p[0], p[1], p[2], p[2] * 0.4, 0, 0, TAU); c.fill(); });
    }
  };

  // The whole round (place + crowd, without the things that move) as a picture at k x size.
  A.picture = function (w, k) {
    var cv = document.createElement('canvas');
    cv.width = Math.round(W * k); cv.height = Math.round(H * k);
    var c = cv.getContext('2d');
    c.scale(k, k);
    A.scene(c, SZ.SCENES[w.scene].id);
    w.decoys.forEach(function (d) { A.thing(c, d.kind, SZ.COLORS[d.color], d.x, d.y, d.r, d.rot); });
    w.targets.forEach(function (t) { if (!t.move) A.thing(c, t.kind, SZ.COLORS[t.color], t.x, t.y, t.r, t.rot); });
    return cv;
  };
})();

/* برج السندويش — canvas art: ingredients and silly pieces, the crane, the three worlds and
 * the eaters. Every draw call takes the piece's centre x and its bottom y on screen. */
(function () {
  'use strict';
  var INK = '#3a2216';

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
  function fillStroke(c, fill, lw) {
    c.fillStyle = fill; c.fill();
    c.lineWidth = lw || 4; c.strokeStyle = INK; c.stroke();
  }
  function eyes(c, x, y, s, closed) {
    if (closed) {
      c.strokeStyle = INK; c.lineWidth = 3;
      c.beginPath(); c.arc(x - s, y, s * 0.6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      c.beginPath(); c.arc(x + s, y, s * 0.6, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
      return;
    }
    c.fillStyle = '#fff';
    c.beginPath(); c.arc(x - s, y, s * 0.75, 0, 7); c.arc(x + s, y, s * 0.75, 0, 7); c.fill();
    c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
    c.fillStyle = INK;
    c.beginPath(); c.arc(x - s + 1, y + 1, s * 0.35, 0, 7); c.arc(x + s + 1, y + 1, s * 0.35, 0, 7); c.fill();
  }

  var DRAW = {
    plate: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x, y - h * 0.4, w / 2, h * 0.75, 0, 0, 7); fillStroke(c, '#f4f7ff', 5);
      c.beginPath(); c.ellipse(x, y - h * 0.55, w * 0.36, h * 0.38, 0, 0, 7); c.fillStyle = '#dfe6f7'; c.fill();
    },
    bread: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, 16); fillStroke(c, '#f2b45a');
      rr(c, x - w / 2 + 10, y - h + 7, w - 20, h - 16, 10); c.fillStyle = '#ffdc93'; c.fill();
    },
    bun: function (c, x, y, w, h) {
      c.beginPath();
      c.moveTo(x - w / 2, y - 6);
      c.quadraticCurveTo(x - w / 2, y - h * 1.15, x, y - h * 1.1);
      c.quadraticCurveTo(x + w / 2, y - h * 1.15, x + w / 2, y - 6);
      c.quadraticCurveTo(x + w / 2, y, x + w / 2 - 12, y);
      c.lineTo(x - w / 2 + 12, y); c.quadraticCurveTo(x - w / 2, y, x - w / 2, y - 6);
      c.closePath(); fillStroke(c, '#f0a443');
      c.beginPath(); c.ellipse(x - w * 0.2, y - h * 0.75, w * 0.14, h * 0.13, -0.3, 0, 7); c.fillStyle = '#ffd08a'; c.fill();
      c.fillStyle = '#fff6dd';
      for (var i = 0; i < 7; i++) {
        c.beginPath(); c.ellipse(x - w * 0.3 + i * w * 0.1, y - h * 0.55 - (i % 2) * h * 0.18, 5, 3, 0.5, 0, 7); c.fill();
      }
    },
    lettuce: function (c, x, y, w, h) {
      c.beginPath();
      c.moveTo(x - w / 2, y - h * 0.5);
      for (var i = 0; i <= 10; i++) {
        var px = x - w / 2 + (w * i) / 10;
        c.quadraticCurveTo(px - w / 20, y - h * (i % 2 ? 1.15 : 0.6), px, y - h * 0.55);
      }
      c.lineTo(x + w / 2 - 6, y); c.lineTo(x - w / 2 + 6, y); c.closePath();
      fillStroke(c, '#5fd35a');
      c.strokeStyle = '#a8f08f'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x - w * 0.35, y - h * 0.35); c.lineTo(x + w * 0.35, y - h * 0.35); c.stroke();
    },
    tomato: function (c, x, y, w, h) {
      var n = 3, sw = w / n;
      for (var i = 0; i < n; i++) {
        c.beginPath(); c.ellipse(x - w / 2 + sw * (i + 0.5), y - h / 2, sw / 2 + 4, h / 2, 0, 0, 7); fillStroke(c, '#ff4b4b', 3.5);
        c.beginPath(); c.ellipse(x - w / 2 + sw * (i + 0.5), y - h / 2, sw / 2 - 8, h / 2 - 5, 0, 0, 7); c.fillStyle = '#ff8a7a'; c.fill();
      }
    },
    cheese: function (c, x, y, w, h) {
      c.beginPath();
      c.moveTo(x - w / 2, y - h); c.lineTo(x + w / 2, y - h); c.lineTo(x + w / 2, y);
      c.lineTo(x + w * 0.1, y); c.lineTo(x, y + 14); c.lineTo(x - w * 0.1, y); c.lineTo(x - w / 2, y); c.closePath();
      fillStroke(c, '#ffd23f');
      c.fillStyle = '#f2b91f';
      c.beginPath(); c.arc(x - w * 0.28, y - h / 2, 4, 0, 7); c.arc(x + w * 0.22, y - h / 2 + 1, 5, 0, 7); c.arc(x + w * 0.38, y - h * 0.6, 3, 0, 7); c.fill();
    },
    ham: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, h / 2); fillStroke(c, '#ff8fa8');
      c.strokeStyle = '#ffd0db'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x - w * 0.38, y - h / 2); c.quadraticCurveTo(x, y - h, x + w * 0.38, y - h / 2); c.stroke();
    },
    egg: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x, y - h / 2, w / 2, h / 2 + 3, 0, 0, 7); fillStroke(c, '#fffaf0');
      c.beginPath(); c.ellipse(x + 6, y - h / 2 - 1, w * 0.17, h * 0.42, 0, 0, 7); fillStroke(c, '#ffc21a', 3);
      c.beginPath(); c.arc(x, y - h / 2 - 4, 3, 0, 7); c.fillStyle = '#fff'; c.fill();
    },
    pickles: function (c, x, y, w, h) {
      for (var i = 0; i < 4; i++) {
        var px = x - w / 2 + w * (i + 0.5) / 4;
        c.beginPath(); c.ellipse(px, y - h / 2, w / 8 + 3, h / 2, 0, 0, 7); fillStroke(c, '#7cc24a', 3);
        c.fillStyle = '#c7ef8f';
        c.beginPath(); c.arc(px - 5, y - h / 2, 2.2, 0, 7); c.arc(px + 5, y - h / 2, 2.2, 0, 7); c.fill();
      }
    },
    pancake: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, h / 2); fillStroke(c, '#e9a24a');
      rr(c, x - w / 2 + 6, y - h + 4, w - 12, h * 0.45, 6); c.fillStyle = '#ffd08a'; c.fill();
      c.fillStyle = '#b35d1c';
      c.beginPath(); c.moveTo(x - 20, y - h); c.quadraticCurveTo(x - 14, y - h + 16, x - 8, y - h); c.fill();
    },
    onion: function (c, x, y, w, h) {
      for (var i = 0; i < 3; i++) {
        var px = x - w / 3 + i * w / 3;
        c.beginPath(); c.ellipse(px, y - h / 2, w / 6 + 6, h / 2, 0, 0, 7); fillStroke(c, '#e7c6ff', 3.5);
        c.beginPath(); c.ellipse(px, y - h / 2, w / 6 - 6, h / 2 - 6, 0, 0, 7); c.strokeStyle = '#b07ad6'; c.lineWidth = 2.5; c.stroke();
      }
    },
    cat: function (c, x, y, w, h, t) {
      c.beginPath(); c.ellipse(x, y - h * 0.45, w / 2, h * 0.47, 0, 0, 7); fillStroke(c, '#ff9f43');
      c.beginPath(); c.moveTo(x + w * 0.22, y - h * 0.7); c.lineTo(x + w * 0.3, y - h * 1.08); c.lineTo(x + w * 0.4, y - h * 0.68); fillStroke(c, '#ff9f43', 3.5);
      c.beginPath(); c.moveTo(x + w * 0.02, y - h * 0.75); c.lineTo(x + w * 0.1, y - h * 1.1); c.lineTo(x + w * 0.2, y - h * 0.76); fillStroke(c, '#ff9f43', 3.5);
      c.strokeStyle = '#e07a1f'; c.lineWidth = 5;
      c.beginPath(); c.moveTo(x - w * 0.3, y - h * 0.8); c.lineTo(x - w * 0.25, y - h * 0.2); c.moveTo(x - w * 0.1, y - h * 0.88); c.lineTo(x - w * 0.06, y - h * 0.2); c.stroke();
      eyes(c, x + w * 0.21, y - h * 0.5, 9, true);
      c.beginPath(); c.moveTo(x - w / 2 + 4, y - h * 0.3); c.quadraticCurveTo(x - w / 2 - 24, y - h * 0.5, x - w / 2 - 8, y - h * 0.9); c.lineWidth = 9; c.strokeStyle = INK; c.stroke();
      c.lineWidth = 5; c.strokeStyle = '#ff9f43'; c.stroke();
      var z = ((t || 0) * 0.8) % 1;
      c.globalAlpha = 1 - z;
      c.fillStyle = '#fff'; c.font = '700 22px Fredoka, sans-serif'; c.textAlign = 'center';
      c.fillText('z', x + w * 0.45 + z * 14, y - h - z * 26);
      c.globalAlpha = 1;
    },
    shoe: function (c, x, y, w, h) {
      c.beginPath();
      c.moveTo(x - w / 2, y); c.lineTo(x - w / 2, y - h * 0.9); c.quadraticCurveTo(x - w * 0.2, y - h * 1.05, x - w * 0.05, y - h * 0.6);
      c.quadraticCurveTo(x + w * 0.4, y - h * 0.6, x + w / 2, y - h * 0.2); c.lineTo(x + w / 2, y); c.closePath();
      fillStroke(c, '#4f9bff');
      rr(c, x - w / 2, y - 12, w, 12, 5); fillStroke(c, '#fff', 3);
      c.strokeStyle = '#fff'; c.lineWidth = 3;
      c.beginPath(); for (var i = 0; i < 3; i++) { c.moveTo(x - w * 0.15 + i * 12, y - h * 0.75 + i * 4); c.lineTo(x - w * 0.02 + i * 12, y - h * 0.82 + i * 4); } c.stroke();
    },
    duck: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x - 6, y - h * 0.32, w * 0.42, h * 0.32, 0, 0, 7); fillStroke(c, '#ffd23f');
      c.beginPath(); c.arc(x + w * 0.2, y - h * 0.72, h * 0.28, 0, 7); fillStroke(c, '#ffd23f');
      c.beginPath(); c.moveTo(x + w * 0.34, y - h * 0.72); c.quadraticCurveTo(x + w * 0.56, y - h * 0.7, x + w * 0.36, y - h * 0.6); fillStroke(c, '#ff8a3d', 3);
      eyes(c, x + w * 0.2, y - h * 0.78, 5);
    },
    pizza: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, 8); fillStroke(c, '#ffc75a');
      rr(c, x - w / 2 + 4, y - h + 4, w - 8, h * 0.5, 4); c.fillStyle = '#ffe08a'; c.fill();
      c.fillStyle = '#e8402f';
      for (var i = 0; i < 4; i++) { c.beginPath(); c.arc(x - w * 0.33 + i * w * 0.22, y - h * 0.55, 6, 0, 7); c.fill(); }
    },
    book: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, 6); fillStroke(c, '#9b6bff');
      c.fillStyle = '#fff6dd'; c.fillRect(x - w / 2 + 6, y - h * 0.55, w - 12, h * 0.4);
      c.strokeStyle = '#c9b28a'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - w / 2 + 8, y - h * 0.35); c.lineTo(x + w / 2 - 8, y - h * 0.35); c.stroke();
      c.fillStyle = '#ffd23f'; c.fillRect(x - 12, y - h + 4, 24, 6);
    },
    fish: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x - 10, y - h / 2, w * 0.4, h / 2, 0, 0, 7); fillStroke(c, '#4dd0ff');
      c.beginPath(); c.moveTo(x + w * 0.26, y - h / 2); c.lineTo(x + w / 2, y - h); c.lineTo(x + w / 2, y); c.closePath(); fillStroke(c, '#4dd0ff', 3.5);
      eyes(c, x - w * 0.3, y - h * 0.6, 5);
      c.strokeStyle = '#1e8fc4'; c.lineWidth = 3;
      c.beginPath(); c.arc(x - 4, y - h / 2, 10, -1, 1); c.arc(x + 14, y - h / 2, 10, -1, 1); c.stroke();
    },
    donut: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x, y - h / 2, w / 2, h / 2, 0, 0, 7); fillStroke(c, '#e9a24a');
      c.beginPath(); c.ellipse(x, y - h / 2 - 3, w / 2 - 6, h / 2 - 7, 0, 0, 7); c.fillStyle = '#ff8fd1'; c.fill();
      c.beginPath(); c.ellipse(x, y - h / 2 - 2, w * 0.12, h * 0.16, 0, 0, 7); fillStroke(c, '#7a4a1f', 3);
      var cols = ['#fff', '#ffd23f', '#4dd0ff', '#5fd35a'];
      for (var i = 0; i < 9; i++) { c.fillStyle = cols[i % 4]; c.fillRect(x - w * 0.36 + i * w * 0.08, y - h * 0.68 + (i % 3) * 5, 6, 3); }
    },
    teddy: function (c, x, y, w, h) {
      c.beginPath(); c.arc(x - w * 0.28, y - h * 0.86, 12, 0, 7); c.arc(x + w * 0.28, y - h * 0.86, 12, 0, 7); fillStroke(c, '#b97a45', 3.5);
      c.beginPath(); c.ellipse(x, y - h * 0.48, w / 2, h * 0.48, 0, 0, 7); fillStroke(c, '#c98a55');
      c.beginPath(); c.ellipse(x, y - h * 0.32, w * 0.18, h * 0.14, 0, 0, 7); c.fillStyle = '#f2d0a4'; c.fill();
      eyes(c, x, y - h * 0.56, 9);
      c.fillStyle = INK; c.beginPath(); c.arc(x, y - h * 0.36, 4, 0, 7); c.fill();
    }
  };

  function piece(c, id, x, y, w, h, t) {
    (DRAW[id] || DRAW.bread)(c, x, y, w, h, t);
  }

  /* ------------------------------------------------------------ worlds */
  var SKY = [['#bfe9ff', '#fff2d6'], ['#8fd6ff', '#d8ffcf'], ['#1b1450', '#3a2a8a']];
  var gradCache = {};
  function sky(c, world, W, H, camY) {
    var key = world + ':' + H;
    var g = gradCache[key];
    if (!g) {
      g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, SKY[world][0]); g.addColorStop(1, SKY[world][1]);
      gradCache[key] = g;
    }
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    // High towers climb into the sky: blue, then evening, then stars.
    var up = Math.min(1, camY / 2600);
    if (world < 2 && up > 0) { c.fillStyle = 'rgba(30,20,90,' + (up * 0.75) + ')'; c.fillRect(0, 0, W, H); }
    if (world === 2 || up > 0.5) {
      c.fillStyle = '#fff';
      for (var i = 0; i < 60; i++) {
        var sx = (i * 197) % W, sy = ((i * 113) + camY * 0.2) % H;
        c.globalAlpha = world === 2 ? 0.8 : (up - 0.5) * 1.6;
        c.fillRect(sx, sy, 2.5, 2.5);
      }
      c.globalAlpha = 1;
    }
  }
  function scenery(c, world, W, H, groundY, camY, t) {
    var gy = groundY + camY;
    // Clouds drift at their own depth.
    c.fillStyle = world === 2 ? '#ffffff22' : '#ffffffcc';
    for (var k = 0; k < 5; k++) {
      var cx = ((k * 311 + t * (12 + k * 3)) % (W + 300)) - 150, cy = 90 + k * 120 - (camY * 0.35) % 600;
      var yy = ((cy % 700) + 700) % 700 - 60;
      c.beginPath(); c.ellipse(cx, yy, 70, 24, 0, 0, 7); c.ellipse(cx + 40, yy - 14, 44, 22, 0, 0, 7); c.ellipse(cx - 40, yy - 6, 40, 18, 0, 0, 7); c.fill();
    }
    if (gy > H + 200) return;
    if (world === 0) {
      // A kitchen counter with tiles.
      c.fillStyle = '#fff6e5'; c.fillRect(0, gy - 210, W, 210);
      c.strokeStyle = '#f0dcc0'; c.lineWidth = 2;
      for (var x = 0; x < W; x += 60) { c.beginPath(); c.moveTo(x, gy - 210); c.lineTo(x, gy); c.stroke(); }
      for (var y = gy - 210; y < gy; y += 60) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      c.fillStyle = '#e8754a'; c.fillRect(0, gy, W, 26);
      c.fillStyle = '#b8552f'; c.fillRect(0, gy + 26, W, H);
    } else if (world === 1) {
      c.fillStyle = '#7fd36b';
      c.beginPath(); c.moveTo(0, gy - 60); c.quadraticCurveTo(W * 0.25, gy - 150, W * 0.5, gy - 70); c.quadraticCurveTo(W * 0.75, gy - 10, W, gy - 90); c.lineTo(W, gy); c.lineTo(0, gy); c.fill();
      for (var tr = 0; tr < 4; tr++) {
        var tx = 80 + tr * 360;
        c.fillStyle = '#8a5a2b'; c.fillRect(tx - 8, gy - 120, 16, 80);
        c.fillStyle = '#4fbf55'; c.beginPath(); c.arc(tx, gy - 140, 46, 0, 7); c.fill();
      }
      // A picnic blanket.
      c.fillStyle = '#ff6b6b'; c.fillRect(0, gy, W, H);
      c.fillStyle = '#fff';
      for (var bx = 0; bx < W; bx += 64) for (var by = 0; by < 160; by += 64) c.fillRect(bx + ((by / 64) % 2) * 32, gy + by, 32, 32);
    } else {
      c.fillStyle = '#d9d4f0';
      c.beginPath(); c.arc(W * 0.82, gy - 380, 70, 0, 7); c.fill();
      c.fillStyle = '#bfb6e6'; c.beginPath(); c.arc(W * 0.8, gy - 395, 14, 0, 7); c.arc(W * 0.85, gy - 360, 9, 0, 7); c.fill();
      c.fillStyle = '#c9c2e8'; c.fillRect(0, gy, W, H);
      c.fillStyle = '#aca3d6';
      for (var cr = 0; cr < 8; cr++) { c.beginPath(); c.ellipse(60 + cr * 170, gy + 40 + (cr % 2) * 30, 40, 10, 0, 0, 7); c.fill(); }
    }
  }

  function crane(c, x, y, W, swing) {
    c.fillStyle = '#ffb02e'; c.fillRect(0, y - 70, W, 12);
    c.fillStyle = INK; c.fillRect(0, y - 58, W, 3);
    rr(c, x - 34, y - 80, 68, 30, 10); fillStroke(c, '#ff5c5c', 4);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 16, y - 52, 6, 0, 7); c.arc(x + 16, y - 52, 6, 0, 7); c.fill();
    c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.moveTo(x, y - 50); c.lineTo(x + swing * 6, y - 6); c.stroke();
    c.beginPath(); c.arc(x + swing * 6, y - 2, 7, Math.PI, 2 * Math.PI); c.stroke();
  }

  /* ------------------------------------------------------------ eaters */
  var EATER_COL = { monster: ['#a66cf0', '#7d45d4'], dog: ['#d79b5c', '#a86b35'], dino: ['#5fd35a', '#38a83a'], shark: ['#7fb2d9', '#4d84b0'], robot: ['#b8c3d6', '#7f8ba3'] };
  // open: 0 closed .. 1 wide. x,y: the mouth's centre.
  function eater(c, id, x, y, s, open, look) {
    var col = EATER_COL[id] || EATER_COL.monster;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    // head
    c.beginPath(); c.ellipse(60, 0, 190, 170, 0, 0, 7); fillStroke(c, col[0], 8);
    if (id === 'dog') { c.beginPath(); c.ellipse(140, -150, 50, 90, 0.6, 0, 7); fillStroke(c, col[1], 7); }
    if (id === 'dino') { for (var sp = 0; sp < 4; sp++) { c.beginPath(); c.moveTo(20 + sp * 50, -160); c.lineTo(45 + sp * 50, -210); c.lineTo(70 + sp * 50, -155); fillStroke(c, '#ffb347', 6); } }
    if (id === 'shark') { c.beginPath(); c.moveTo(40, -160); c.lineTo(100, -250); c.lineTo(140, -150); fillStroke(c, col[0], 7); }
    if (id === 'robot') { c.fillStyle = INK; c.fillRect(56, -210, 8, 50); c.beginPath(); c.arc(60, -215, 16, 0, 7); fillStroke(c, '#ff5c5c', 6); }
    if (id === 'monster') { c.beginPath(); c.moveTo(0, -150); c.lineTo(-20, -220); c.lineTo(40, -160); fillStroke(c, '#ffd23f', 6); c.beginPath(); c.moveTo(110, -160); c.lineTo(140, -225); c.lineTo(160, -140); fillStroke(c, '#ffd23f', 6); }
    // eyes look at the sandwich
    var lx = look || -1;
    for (var e = 0; e < 2; e++) {
      var ex = 10 + e * 90, ey = -70;
      c.beginPath(); c.arc(ex, ey, 34, 0, 7); fillStroke(c, '#fff', 6);
      c.beginPath(); c.arc(ex + lx * 12, ey + 6, 14, 0, 7); c.fillStyle = INK; c.fill();
      c.beginPath(); c.arc(ex + lx * 12 - 5, ey, 5, 0, 7); c.fillStyle = '#fff'; c.fill();
    }
    // mouth
    var mh = 20 + open * 110;
    c.beginPath(); c.ellipse(20, 60, 130, mh / 2 + 6, 0, 0, 7); fillStroke(c, '#5a1428', 7);
    c.fillStyle = '#ff6f91'; c.beginPath(); c.ellipse(30, 60 + mh * 0.28, 70, mh * 0.18 + 4, 0, 0, 7); c.fill();
    c.fillStyle = '#fff';
    for (var tth = 0; tth < 4; tth++) { c.fillRect(-70 + tth * 48, 60 - mh / 2, 26, 18 + open * 6); c.fillRect(-60 + tth * 48, 60 + mh / 2 - 16 - open * 6, 26, 16 + open * 6); }
    if (id === 'dog') { c.beginPath(); c.ellipse(-40, -10, 34, 26, 0, 0, 7); c.fillStyle = INK; c.fill(); }
    c.restore();
  }

  window.STArt = { piece: piece, sky: sky, scenery: scenery, crane: crane, eater: eater, rr: rr, INK: INK };
})();

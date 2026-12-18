/* برج السندويش — canvas art: ingredients, specials and silly pieces, the claw, the four
 * worlds and the eaters. A piece is drawn from its centre x and its bottom y on screen. */
(function () {
  'use strict';
  var INK = '#3a2216';

  function rr(c, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function fs(c, fill, lw) {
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
  function smile(c, x, y, r) {
    c.strokeStyle = INK; c.lineWidth = 2.5;
    c.beginPath(); c.arc(x, y, r, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
  }

  var DRAW = {
    plate: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x, y - h * 0.42, w / 2, h * 0.72, 0, 0, 7); fs(c, '#f4f7ff', 5);
      c.beginPath(); c.ellipse(x, y - h * 0.58, w * 0.36, h * 0.36, 0, 0, 7); c.fillStyle = '#dfe6f7'; c.fill();
      c.strokeStyle = '#8fb4ff'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(x, y - h * 0.42, w / 2 - 10, h * 0.55, 0, 0.15, Math.PI - 0.15); c.stroke();
    },
    bread: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, 16); fs(c, '#e9a547');
      rr(c, x - w / 2 + 9, y - h + 7, w - 18, h - 15, 10); c.fillStyle = '#ffe2a3'; c.fill();
      eyes(c, x, y - h * 0.55, 7, true); smile(c, x, y - h * 0.45, 6);
    },
    bun: function (c, x, y, w, h) {
      c.beginPath();
      c.moveTo(x - w / 2, y - 6);
      c.quadraticCurveTo(x - w / 2, y - h * 1.15, x, y - h * 1.1);
      c.quadraticCurveTo(x + w / 2, y - h * 1.15, x + w / 2, y - 6);
      c.quadraticCurveTo(x + w / 2, y, x + w / 2 - 12, y);
      c.lineTo(x - w / 2 + 12, y); c.quadraticCurveTo(x - w / 2, y, x - w / 2, y - 6);
      c.closePath(); fs(c, '#f0a443');
      c.beginPath(); c.ellipse(x - w * 0.2, y - h * 0.78, w * 0.13, h * 0.12, -0.3, 0, 7); c.fillStyle = '#ffd08a'; c.fill();
      c.fillStyle = '#fff6dd';
      for (var i = 0; i < 7; i++) { c.beginPath(); c.ellipse(x - w * 0.3 + i * w * 0.1, y - h * 0.58 - (i % 2) * h * 0.18, 5, 3, 0.5, 0, 7); c.fill(); }
    },
    lettuce: function (c, x, y, w, h) {
      c.beginPath();
      c.moveTo(x - w / 2, y - h * 0.5);
      for (var i = 0; i <= 10; i++) {
        var px = x - w / 2 + (w * i) / 10;
        c.quadraticCurveTo(px - w / 20, y - h * (i % 2 ? 1.2 : 0.6), px, y - h * 0.55);
      }
      c.lineTo(x + w / 2 - 6, y); c.lineTo(x - w / 2 + 6, y); c.closePath();
      fs(c, '#5fd35a');
      c.strokeStyle = '#b4f59a'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x - w * 0.35, y - h * 0.35); c.lineTo(x + w * 0.35, y - h * 0.35); c.stroke();
    },
    tomato: function (c, x, y, w, h) {
      var n = 3, sw = w / n;
      for (var i = 0; i < n; i++) {
        var cx = x - w / 2 + sw * (i + 0.5);
        c.beginPath(); c.ellipse(cx, y - h / 2, sw / 2 + 4, h / 2, 0, 0, 7); fs(c, '#ff4b4b', 3.5);
        c.beginPath(); c.ellipse(cx, y - h / 2, sw / 2 - 8, h / 2 - 5, 0, 0, 7); c.fillStyle = '#ff8a7a'; c.fill();
        c.fillStyle = '#ffe08a'; c.beginPath(); c.arc(cx - 8, y - h / 2, 2.5, 0, 7); c.arc(cx + 8, y - h / 2, 2.5, 0, 7); c.fill();
      }
    },
    cheese: function (c, x, y, w, h) {
      c.beginPath();
      c.moveTo(x - w / 2, y - h); c.lineTo(x + w / 2, y - h); c.lineTo(x + w / 2, y);
      c.lineTo(x + w * 0.12, y); c.lineTo(x + w * 0.02, y + 14); c.lineTo(x - w * 0.08, y); c.lineTo(x - w / 2, y); c.closePath();
      fs(c, '#ffd23f');
      c.fillStyle = '#f2b91f';
      c.beginPath(); c.arc(x - w * 0.3, y - h / 2, 4, 0, 7); c.arc(x + w * 0.22, y - h / 2 + 1, 5, 0, 7); c.arc(x + w * 0.38, y - h * 0.6, 3, 0, 7); c.fill();
    },
    ham: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, h / 2); fs(c, '#ff8fa8');
      c.strokeStyle = '#ffd0db'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x - w * 0.38, y - h / 2); c.quadraticCurveTo(x, y - h, x + w * 0.38, y - h / 2); c.stroke();
    },
    egg: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x, y - h / 2, w / 2, h / 2 + 3, 0, 0, 7); fs(c, '#fffaf0');
      c.beginPath(); c.ellipse(x + 6, y - h / 2 - 1, w * 0.17, h * 0.42, 0, 0, 7); fs(c, '#ffc21a', 3);
      c.beginPath(); c.arc(x + 1, y - h / 2 - 4, 3, 0, 7); c.fillStyle = '#fff'; c.fill();
    },
    pickles: function (c, x, y, w, h) {
      for (var i = 0; i < 4; i++) {
        var px = x - w / 2 + w * (i + 0.5) / 4;
        c.beginPath(); c.ellipse(px, y - h / 2, w / 8 + 3, h / 2, 0, 0, 7); fs(c, '#7cc24a', 3);
        c.fillStyle = '#c7ef8f';
        c.beginPath(); c.arc(px - 5, y - h / 2, 2.2, 0, 7); c.arc(px + 5, y - h / 2, 2.2, 0, 7); c.fill();
      }
    },
    pancake: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, h / 2); fs(c, '#e9a24a');
      rr(c, x - w / 2 + 6, y - h + 4, w - 12, h * 0.45, 6); c.fillStyle = '#ffd08a'; c.fill();
      c.fillStyle = '#b35d1c';
      c.beginPath(); c.moveTo(x - 20, y - h); c.quadraticCurveTo(x - 14, y - h + 16, x - 8, y - h); c.fill();
    },
    onion: function (c, x, y, w, h) {
      for (var i = 0; i < 3; i++) {
        var px = x - w / 3 + i * w / 3;
        c.beginPath(); c.ellipse(px, y - h / 2, w / 6 + 6, h / 2, 0, 0, 7); fs(c, '#e7c6ff', 3.5);
        c.beginPath(); c.ellipse(px, y - h / 2, w / 6 - 6, h / 2 - 6, 0, 0, 7); c.strokeStyle = '#b07ad6'; c.lineWidth = 2.5; c.stroke();
      }
    },
    // Honey: a sticky golden layer with drips; it pulls the tower straight.
    honey: function (c, x, y, w, h, t) {
      rr(c, x - w / 2, y - h, w, h, h / 2); fs(c, '#ffb000');
      c.fillStyle = '#ffb000';
      for (var i = 0; i < 4; i++) {
        var dx = x - w * 0.36 + i * w * 0.24, len = 10 + ((i * 7) % 3) * 6 + Math.sin((t || 0) * 3 + i) * 3;
        c.beginPath(); c.moveTo(dx - 7, y - 2); c.lineTo(dx + 7, y - 2); c.lineTo(dx + 4, y + len - 4); c.arc(dx, y + len - 4, 4, 0, Math.PI); c.closePath(); c.fill();
        c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
      }
      c.fillStyle = '#ffe48a'; rr(c, x - w * 0.36, y - h + 4, w * 0.5, 5, 3); c.fill();
    },
    // Jelly: a wobbly see-through block with a smiley.
    jelly: function (c, x, y, w, h, t) {
      var wob = Math.sin((t || 0) * 9) * 3;
      c.beginPath();
      c.moveTo(x - w / 2, y);
      c.quadraticCurveTo(x - w / 2 - wob, y - h * 0.6, x - w / 2 + 10, y - h);
      c.lineTo(x + w / 2 - 10, y - h);
      c.quadraticCurveTo(x + w / 2 + wob, y - h * 0.6, x + w / 2, y);
      c.closePath(); fs(c, '#ff5fa2');
      c.fillStyle = '#ffffff66'; rr(c, x - w * 0.38, y - h + 5, w * 0.22, 6, 3); c.fill();
      eyes(c, x, y - h * 0.58, 6); smile(c, x, y - h * 0.42, 6);
    },
    // Butter: a slippery pale slab with shine lines.
    butter: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, 5); fs(c, '#fff1a8');
      c.strokeStyle = '#fff'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(x - w * 0.3, y - h * 0.65); c.lineTo(x - w * 0.1, y - h * 0.65); c.moveTo(x + w * 0.05, y - h * 0.4); c.lineTo(x + w * 0.3, y - h * 0.4); c.stroke();
    },
    cat: function (c, x, y, w, h, t) {
      c.beginPath(); c.ellipse(x, y - h * 0.45, w / 2, h * 0.47, 0, 0, 7); fs(c, '#ff9f43');
      c.beginPath(); c.moveTo(x + w * 0.22, y - h * 0.7); c.lineTo(x + w * 0.3, y - h * 1.08); c.lineTo(x + w * 0.4, y - h * 0.68); fs(c, '#ff9f43', 3.5);
      c.beginPath(); c.moveTo(x + w * 0.02, y - h * 0.75); c.lineTo(x + w * 0.1, y - h * 1.1); c.lineTo(x + w * 0.2, y - h * 0.76); fs(c, '#ff9f43', 3.5);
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
      fs(c, '#4f9bff');
      rr(c, x - w / 2, y - 12, w, 12, 5); fs(c, '#fff', 3);
      c.strokeStyle = '#fff'; c.lineWidth = 3;
      c.beginPath(); for (var i = 0; i < 3; i++) { c.moveTo(x - w * 0.15 + i * 12, y - h * 0.75 + i * 4); c.lineTo(x - w * 0.02 + i * 12, y - h * 0.82 + i * 4); } c.stroke();
    },
    duck: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x - 6, y - h * 0.32, w * 0.42, h * 0.32, 0, 0, 7); fs(c, '#ffd23f');
      c.beginPath(); c.arc(x + w * 0.2, y - h * 0.72, h * 0.28, 0, 7); fs(c, '#ffd23f');
      c.beginPath(); c.moveTo(x + w * 0.34, y - h * 0.72); c.quadraticCurveTo(x + w * 0.56, y - h * 0.7, x + w * 0.36, y - h * 0.6); fs(c, '#ff8a3d', 3);
      eyes(c, x + w * 0.2, y - h * 0.78, 5);
    },
    pizza: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, 8); fs(c, '#ffc75a');
      rr(c, x - w / 2 + 4, y - h + 4, w - 8, h * 0.5, 4); c.fillStyle = '#ffe08a'; c.fill();
      c.fillStyle = '#e8402f';
      for (var i = 0; i < 4; i++) { c.beginPath(); c.arc(x - w * 0.33 + i * w * 0.22, y - h * 0.55, 6, 0, 7); c.fill(); }
    },
    book: function (c, x, y, w, h) {
      rr(c, x - w / 2, y - h, w, h, 6); fs(c, '#9b6bff');
      c.fillStyle = '#fff6dd'; c.fillRect(x - w / 2 + 6, y - h * 0.55, w - 12, h * 0.4);
      c.strokeStyle = '#c9b28a'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(x - w / 2 + 8, y - h * 0.35); c.lineTo(x + w / 2 - 8, y - h * 0.35); c.stroke();
      c.fillStyle = '#ffd23f'; c.fillRect(x - 12, y - h + 4, 24, 6);
    },
    fish: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x - 10, y - h / 2, w * 0.4, h / 2, 0, 0, 7); fs(c, '#4dd0ff');
      c.beginPath(); c.moveTo(x + w * 0.26, y - h / 2); c.lineTo(x + w / 2, y - h); c.lineTo(x + w / 2, y); c.closePath(); fs(c, '#4dd0ff', 3.5);
      eyes(c, x - w * 0.3, y - h * 0.6, 5);
      c.strokeStyle = '#1e8fc4'; c.lineWidth = 3;
      c.beginPath(); c.arc(x - 4, y - h / 2, 10, -1, 1); c.arc(x + 14, y - h / 2, 10, -1, 1); c.stroke();
    },
    donut: function (c, x, y, w, h) {
      c.beginPath(); c.ellipse(x, y - h / 2, w / 2, h / 2, 0, 0, 7); fs(c, '#e9a24a');
      c.beginPath(); c.ellipse(x, y - h / 2 - 3, w / 2 - 6, h / 2 - 7, 0, 0, 7); c.fillStyle = '#ff8fd1'; c.fill();
      c.beginPath(); c.ellipse(x, y - h / 2 - 2, w * 0.12, h * 0.16, 0, 0, 7); fs(c, '#7a4a1f', 3);
      var cols = ['#fff', '#ffd23f', '#4dd0ff', '#5fd35a'];
      for (var i = 0; i < 9; i++) { c.fillStyle = cols[i % 4]; c.fillRect(x - w * 0.36 + i * w * 0.08, y - h * 0.68 + (i % 3) * 5, 6, 3); }
    },
    teddy: function (c, x, y, w, h) {
      c.beginPath(); c.arc(x - w * 0.28, y - h * 0.86, 12, 0, 7); c.arc(x + w * 0.28, y - h * 0.86, 12, 0, 7); fs(c, '#b97a45', 3.5);
      c.beginPath(); c.ellipse(x, y - h * 0.48, w / 2, h * 0.48, 0, 0, 7); fs(c, '#c98a55');
      c.beginPath(); c.ellipse(x, y - h * 0.32, w * 0.18, h * 0.14, 0, 0, 7); c.fillStyle = '#f2d0a4'; c.fill();
      eyes(c, x, y - h * 0.56, 9);
      c.fillStyle = INK; c.beginPath(); c.arc(x, y - h * 0.36, 4, 0, 7); c.fill();
    }
  };

  // sq: squash (0 = none, 1 = just landed). gold: a shiny golden piece.
  function piece(c, id, x, y, w, h, t, sq, gold) {
    if (sq) {
      var s = Math.sin(sq * Math.PI) * 0.22 * sq;
      c.save(); c.translate(x, y); c.scale(1 + s, 1 - s); c.translate(-x, -y);
    }
    (DRAW[id] || DRAW.bread)(c, x, y, w, h, t);
    if (gold) {
      c.globalAlpha = 0.45; rr(c, x - w / 2 + 2, y - h + 2, w - 4, h - 4, h / 2); c.fillStyle = '#ffe14a'; c.fill(); c.globalAlpha = 1;
      var k = ((t || 0) * 1.4) % 1;
      c.fillStyle = '#fff';
      star(c, x - w * 0.42 + k * w * 0.84, y - h * 0.5, 7);
      star(c, x + w * 0.36, y - h - 6, 5 + Math.sin((t || 0) * 8) * 2);
    }
    if (sq) c.restore();
  }
  function star(c, x, y, r) {
    c.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, rr2 = i % 2 ? r * 0.35 : r; c.lineTo(x + Math.cos(a) * rr2, y + Math.sin(a) * rr2); }
    c.closePath(); c.fill();
  }
  // A small icon of a piece for the order ticket: centre x, centre y, box width.
  function icon(c, id, x, y, boxW, t) {
    var w0 = 170, h0 = Math.max(52, Math.min(96, (ICON_H[id] || 30) * 1.7)), s = boxW / w0;
    c.save(); c.translate(x, y); c.scale(s, s);
    piece(c, id, 0, h0 / 2, w0, h0, t);
    c.restore();
  }
  var ICON_H = {};
  function sizes(food) { for (var k in food) ICON_H[k] = food[k].h; }

  /* ------------------------------------------------------------ worlds */
  var grads = {};
  function grad(c, key, H, a, b) {
    var g = grads[key];
    if (!g) { g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, a); g.addColorStop(1, b); grads[key] = g; }
    return g;
  }
  var SKIES = [['#bfe9ff', '#fff2d6'], ['#8fd6ff', '#e0ffd6'], ['#ffc48a', '#ffe9c4'], ['#120d3a', '#2e2470']];
  // up: how far the camera has climbed (0..1+). High towers leave the room for the sky,
  // then the night, then space.
  function sky(c, world, W, H, camY) {
    var s = SKIES[world] || SKIES[0];
    c.fillStyle = grad(c, 'w' + world + H, H, s[0], s[1]); c.fillRect(0, 0, W, H);
    var up = world === 3 ? 0 : Math.min(1, camY / 1600);
    if (up > 0) { c.fillStyle = 'rgba(18,13,58,' + (up * 0.85).toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
    if (world === 3 || up > 0.45) {
      c.fillStyle = '#fff';
      c.globalAlpha = world === 3 ? 0.85 : Math.min(1, (up - 0.45) * 2);
      for (var i = 0; i < 70; i++) {
        var sx = (i * 197) % W, sy = (((i * 113) + camY * 0.15) % H + H) % H, r = i % 3 ? 2 : 3;
        c.fillRect(sx, sy, r, r);
      }
      c.globalAlpha = 1;
    }
  }
  function cloud(c, x, y, s) {
    c.beginPath(); c.ellipse(x, y, 70 * s, 24 * s, 0, 0, 7); c.ellipse(x + 40 * s, y - 14 * s, 44 * s, 22 * s, 0, 0, 7); c.ellipse(x - 40 * s, y - 6 * s, 40 * s, 18 * s, 0, 0, 7); c.fill();
  }
  // gy: the counter top on screen. Everything below the counter is the counter's front.
  function scenery(c, world, W, H, gy, camY, t) {
    if (world !== 3) {
      c.fillStyle = world === 2 ? '#ffffff88' : '#ffffffcc';
      for (var k = 0; k < 5; k++) {
        var cx = ((k * 311 + t * (10 + k * 3)) % (W + 300)) - 150;
        var cy = ((90 + k * 140 + camY * 0.3) % 760 + 760) % 760 - 40;
        cloud(c, cx, cy, 0.8 + (k % 3) * 0.2);
      }
    }
    if (gy - 420 > H) return;
    if (world === 0) kitchen(c, W, H, gy, t);
    else if (world === 1) picnic(c, W, H, gy, t);
    else if (world === 2) truck(c, W, H, gy, t);
    else moon(c, W, H, gy, t);
  }
  function kitchen(c, W, H, gy) {
    c.fillStyle = '#fff6e5'; c.fillRect(0, gy - 330, W, 330);
    c.strokeStyle = '#f0dcc0'; c.lineWidth = 2;
    c.beginPath();
    for (var x = 0; x < W; x += 64) { c.moveTo(x, gy - 330); c.lineTo(x, gy); }
    for (var y = gy - 330; y < gy; y += 64) { c.moveTo(0, y); c.lineTo(W, y); }
    c.stroke();
    // a window with the sun, and a shelf of jars
    rr(c, 70, gy - 300, 200, 150, 14); fs(c, '#9fe0ff', 6);
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(200, gy - 250, 26, 0, 7); c.fill();
    c.fillStyle = INK; c.fillRect(167, gy - 300, 6, 150); c.fillRect(70, gy - 228, 200, 6);
    c.fillStyle = '#ff8fa8'; rr(c, 56, gy - 312, 228, 22, 10); c.fill();
    c.fillStyle = '#c98a55'; c.fillRect(950, gy - 230, 260, 14);
    var jars = ['#ff6b6b', '#5fd35a', '#ffd23f', '#4dd0ff'];
    for (var j = 0; j < 4; j++) { rr(c, 965 + j * 62, gy - 290, 44, 60, 10); fs(c, jars[j], 4); c.fillStyle = '#fff'; c.fillRect(972 + j * 62, gy - 282, 30, 8); }
    counter(c, W, H, gy, '#e8754a', '#b8552f');
  }
  function picnic(c, W, H, gy, t) {
    c.fillStyle = '#7fd36b';
    c.beginPath(); c.moveTo(0, gy - 70); c.quadraticCurveTo(W * 0.25, gy - 170, W * 0.5, gy - 80); c.quadraticCurveTo(W * 0.75, gy - 10, W, gy - 100); c.lineTo(W, gy); c.lineTo(0, gy); c.fill();
    for (var tr = 0; tr < 4; tr++) {
      var tx = 90 + tr * 360, sw = Math.sin(t * 1.5 + tr) * 4;
      c.fillStyle = '#8a5a2b'; c.fillRect(tx - 9, gy - 140, 18, 100);
      c.fillStyle = '#4fbf55'; c.beginPath(); c.arc(tx + sw, gy - 165, 52, 0, 7); c.arc(tx - 34 + sw, gy - 140, 34, 0, 7); c.arc(tx + 36 + sw, gy - 142, 32, 0, 7); c.fill();
    }
    // the picnic table with a checked cloth
    c.fillStyle = '#ff6b6b'; c.fillRect(0, gy, W, H - gy + 40);
    c.fillStyle = '#fff';
    for (var bx = 0; bx < W; bx += 64) for (var by = 0; by < 200; by += 32) if (((bx / 32) + (by / 32)) % 2 === 0) c.fillRect(bx, gy + by, 32, 32);
    c.fillStyle = INK; c.fillRect(0, gy - 3, W, 6);
  }
  function truck(c, W, H, gy, t) {
    // the street behind, then the truck's serving hatch
    c.fillStyle = '#ffd6a8';
    for (var b = 0; b < 6; b++) { var bh = 160 + (b * 53) % 120; c.fillRect(b * 230 - 20, gy - 160 - bh, 180, bh + 160); }
    c.fillStyle = '#ffb36b';
    for (var b2 = 0; b2 < 6; b2++) for (var wy = 0; wy < 3; wy++) c.fillRect(b2 * 230 + 10 + (wy % 2) * 60, gy - 280 + wy * 50, 34, 26);
    c.fillStyle = '#4dc3ff'; c.fillRect(0, gy - 120, W, 120);
    c.fillStyle = '#ffffff55'; c.fillRect(0, gy - 112, W, 10);
    // the conveyor belt the plate rides on
    c.fillStyle = '#58627a'; c.fillRect(0, gy - 4, W, 26);
    c.fillStyle = '#8b95ad';
    var off = (t * 60) % 40;
    for (var r = -40; r < W + 40; r += 40) { c.beginPath(); c.arc(r + off, gy + 9, 8, 0, 7); c.fill(); }
    c.fillStyle = INK; c.fillRect(0, gy - 6, W, 4);
    c.fillStyle = '#e04a4a'; c.fillRect(0, gy + 22, W, H - gy);
    c.fillStyle = '#fff';
    for (var s = 0; s < W; s += 80) c.fillRect(s, gy + 22, 40, 14);
  }
  function moon(c, W, H, gy) {
    c.fillStyle = '#4d8bff'; c.beginPath(); c.arc(1060, gy - 380, 60, 0, 7); c.fill();
    c.fillStyle = '#5fd35a'; c.beginPath(); c.ellipse(1040, gy - 395, 24, 16, 0.5, 0, 7); c.ellipse(1082, gy - 360, 16, 10, -0.3, 0, 7); c.fill();
    c.fillStyle = '#c9c2e8';
    c.beginPath(); c.moveTo(0, gy - 50); c.quadraticCurveTo(W * 0.3, gy - 110, W * 0.55, gy - 40); c.quadraticCurveTo(W * 0.8, gy - 90, W, gy - 40); c.lineTo(W, gy); c.lineTo(0, gy); c.fill();
    c.fillStyle = '#aca3d6';
    for (var cr = 0; cr < 6; cr++) { c.beginPath(); c.ellipse(80 + cr * 220, gy - 30 + (cr % 2) * 12, 34, 9, 0, 0, 7); c.fill(); }
    // a little diner sign
    rr(c, 70, gy - 250, 230, 70, 18); fs(c, '#2e2470', 5);
    c.fillStyle = '#ff9fe0'; c.font = '700 30px Fredoka, sans-serif'; c.textAlign = 'center'; c.direction = 'rtl';
    c.fillText('مطعم القمر 🌙', 185, gy - 204);
    counter(c, W, H, gy, '#9aa6c4', '#6c7796');
  }
  function counter(c, W, H, gy, top, front) {
    c.fillStyle = top; c.fillRect(0, gy, W, 26);
    c.fillStyle = front; c.fillRect(0, gy + 26, W, Math.max(0, H - gy));
    c.fillStyle = INK; c.fillRect(0, gy - 2, W, 4);
  }

  /* ------------------------------------------------------------ the claw */
  // x: the claw's centre; y: where the held piece's top is. open: 0 holding .. 1 open.
  function claw(c, x, y, W, lean, open) {
    var rail = y - 92;
    c.fillStyle = '#ffb02e'; c.fillRect(0, rail - 8, W, 14);
    c.fillStyle = INK; c.fillRect(0, rail + 6, W, 3);
    rr(c, x - 38, rail - 22, 76, 32, 12); fs(c, '#ff5c5c', 4);
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x - 18, rail + 10, 7, 0, 7); c.arc(x + 18, rail + 10, 7, 0, 7); c.fill();
    c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    var hx = x + lean * 8;
    c.strokeStyle = INK; c.lineWidth = 5;
    c.beginPath(); c.moveTo(x, rail + 8); c.lineTo(hx, y - 34); c.stroke();
    rr(c, hx - 22, y - 40, 44, 16, 6); fs(c, '#ffd23f', 4);
    var spread = 18 + open * 26;
    c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(hx - 16, y - 26); c.quadraticCurveTo(hx - spread - 14, y - 10, hx - spread, y + 6); c.stroke();
    c.beginPath(); c.moveTo(hx + 16, y - 26); c.quadraticCurveTo(hx + spread + 14, y - 10, hx + spread, y + 6); c.stroke();
    c.lineCap = 'butt';
  }

  /* ------------------------------------------------------------ eaters */
  var EATER_COL = { monster: ['#a66cf0', '#7d45d4'], dog: ['#d79b5c', '#a86b35'], dino: ['#5fd35a', '#38a83a'], shark: ['#7fb2d9', '#4d84b0'], robot: ['#b8c3d6', '#7f8ba3'] };
  // x,y: the mouth's centre. open: 0 closed .. 1 wide. look: -1 left, 1 right. full: 0..1 a
  // rounder, happier face as it eats.
  function eater(c, id, x, y, s, open, look, full) {
    var col = EATER_COL[id] || EATER_COL.monster;
    full = full || 0;
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    // body and bib
    c.beginPath(); c.ellipse(60, 250, 230 + full * 30, 160, 0, Math.PI, 2 * Math.PI); fs(c, col[1], 8);
    c.beginPath(); c.moveTo(-30, 120); c.lineTo(150, 120); c.lineTo(110, 230); c.lineTo(10, 230); c.closePath(); fs(c, '#fff', 6);
    c.fillStyle = '#ff6b6b'; for (var d = 0; d < 3; d++) { c.beginPath(); c.arc(30 + d * 30, 170 + (d % 2) * 20, 9, 0, 7); c.fill(); }
    // head
    c.beginPath(); c.ellipse(60, 0, 190 + full * 14, 170, 0, 0, 7); fs(c, col[0], 8);
    if (id === 'dog') { c.beginPath(); c.ellipse(-110, -110, 50, 90, -0.6, 0, 7); fs(c, col[1], 7); c.beginPath(); c.ellipse(230, -110, 50, 90, 0.6, 0, 7); fs(c, col[1], 7); }
    if (id === 'dino') { for (var sp = 0; sp < 4; sp++) { c.beginPath(); c.moveTo(-10 + sp * 50, -160); c.lineTo(15 + sp * 50, -215); c.lineTo(40 + sp * 50, -158); fs(c, '#ffb347', 6); } }
    if (id === 'shark') { c.beginPath(); c.moveTo(30, -160); c.lineTo(90, -255); c.lineTo(140, -150); fs(c, col[0], 7); }
    if (id === 'robot') { c.fillStyle = INK; c.fillRect(56, -215, 8, 50); c.beginPath(); c.arc(60, -220, 16, 0, 7); fs(c, '#ff5c5c', 6); c.fillStyle = '#7f8ba3'; c.fillRect(-150, -30, 30, 60); c.fillRect(240, -30, 30, 60); }
    if (id === 'monster') { c.beginPath(); c.moveTo(-10, -150); c.lineTo(-30, -225); c.lineTo(40, -162); fs(c, '#ffd23f', 6); c.beginPath(); c.moveTo(110, -160); c.lineTo(150, -228); c.lineTo(160, -140); fs(c, '#ffd23f', 6); }
    // eyes look at the sandwich; happy arcs when full
    var lx = look || -1;
    for (var e = 0; e < 2; e++) {
      var ex = 10 + e * 100, ey = -70;
      if (full > 0.66 && open < 0.2) { c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.arc(ex, ey + 8, 24, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); continue; }
      c.beginPath(); c.arc(ex, ey, 34, 0, 7); fs(c, '#fff', 6);
      c.beginPath(); c.arc(ex + lx * 12, ey + 6, 15, 0, 7); c.fillStyle = INK; c.fill();
      c.beginPath(); c.arc(ex + lx * 12 - 5, ey, 5, 0, 7); c.fillStyle = '#fff'; c.fill();
    }
    if (full > 0) { c.fillStyle = '#ff8fa8'; c.globalAlpha = 0.4 + full * 0.4; c.beginPath(); c.ellipse(-60, 10, 26, 16, 0, 0, 7); c.ellipse(190, 10, 26, 16, 0, 0, 7); c.fill(); c.globalAlpha = 1; }
    // mouth
    var mh = 20 + open * 120;
    c.beginPath(); c.ellipse(50, 60, 140, mh / 2 + 6, 0, 0, 7); fs(c, '#5a1428', 7);
    c.fillStyle = '#ff6f91'; c.beginPath(); c.ellipse(60, 60 + mh * 0.28, 74, mh * 0.18 + 4, 0, 0, 7); c.fill();
    c.fillStyle = '#fff';
    for (var tth = 0; tth < 4; tth++) { c.fillRect(-40 + tth * 48, 60 - mh / 2, 26, 18 + open * 6); c.fillRect(-30 + tth * 48, 60 + mh / 2 - 16 - open * 6, 26, 16 + open * 6); }
    if (id === 'dog') { c.beginPath(); c.ellipse(60, -8, 36, 26, 0, 0, 7); c.fillStyle = INK; c.fill(); }
    if (id === 'shark') { c.strokeStyle = col[1]; c.lineWidth = 6; c.beginPath(); for (var g = 0; g < 3; g++) { c.moveTo(200 + g * 16, -20); c.lineTo(194 + g * 16, 30); } c.stroke(); }
    c.restore();
  }

  window.STArt = { piece: piece, icon: icon, sizes: sizes, sky: sky, scenery: scenery, claw: claw, eater: eater, rr: rr, star: star, INK: INK };
})();

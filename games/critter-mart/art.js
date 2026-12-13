/* Critter Mart (سوق الحيوانات) — 60fps Canvas 2D Single-Screen Critter Diner Counter Renderer.
 * Cached offscreen cafe backdrop ({ alpha: false }), crisp illustrated snacks & adorable cartoon critters. */
(function () {
  'use strict';
  var CM = window.CM = window.CM || {};
  var A = CM.art = {};
  var TAU = Math.PI * 2;
  var OUT = '#4a2e1f';
  var bgCache = null;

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
  function ell(c, x, y, rx, ry, rot) { c.beginPath(); c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot || 0, 0, TAU); }
  function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, TAU); }
  function fs(c, fill, stroke, lw) {
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 3; c.stroke(); }
  }
  function star(c, x, y, n, r1, r2) {
    c.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var r = i % 2 === 0 ? r1 : r2, a = -Math.PI / 2 + i * Math.PI / n;
      if (i === 0) c.moveTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
      else c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }
  function makeCanvas(w, h) { var cv = document.createElement('canvas'); cv.width = w; cv.height = h; return cv; }

  /* ------------------------------------------------------------ snacks */
  var SNACK_DRAW = {
    apple: function (c) {
      c.beginPath();
      c.moveTo(32, 18); c.bezierCurveTo(46, 8, 60, 18, 54, 40);
      c.bezierCurveTo(50, 56, 40, 60, 32, 55); c.bezierCurveTo(24, 60, 14, 56, 10, 40);
      c.bezierCurveTo(4, 18, 18, 8, 32, 18); c.closePath();
      fs(c, '#ff4848', OUT, 3.2);
      c.beginPath(); c.moveTo(32, 18); c.quadraticCurveTo(33, 9, 38, 5);
      c.strokeStyle = '#6b4a2a'; c.lineWidth = 4; c.stroke();
      c.beginPath(); c.moveTo(35, 10); c.quadraticCurveTo(47, 2, 53, 9); c.quadraticCurveTo(45, 17, 35, 10);
      fs(c, '#58c947', OUT, 2.2);
      ell(c, 21, 29, 4.5, 8, 0.35); c.fillStyle = 'rgba(255,255,255,0.78)'; c.fill();
    },
    milk: function (c) {
      rr(c, 23, 5, 18, 10, 3); fs(c, '#2d8cff', OUT, 3);
      c.beginPath();
      c.moveTo(24, 15); c.lineTo(40, 15); c.lineTo(48, 26); c.lineTo(48, 55);
      c.quadraticCurveTo(48, 60, 43, 60); c.lineTo(21, 60);
      c.quadraticCurveTo(16, 60, 16, 55); c.lineTo(16, 26); c.closePath();
      fs(c, '#fbfdff', OUT, 3.2);
      rr(c, 16, 33, 32, 15, 2); fs(c, '#6ab3ff');
      c.beginPath(); c.moveTo(32, 34); c.quadraticCurveTo(38, 42, 32, 46); c.quadraticCurveTo(26, 42, 32, 34); fs(c, '#ffffff');
      rr(c, 21, 21, 4.5, 28, 2); c.fillStyle = 'rgba(255,255,255,0.9)'; c.fill();
    },
    cupcake: function (c) {
      // Wrapper cup
      c.beginPath(); c.moveTo(15, 35); c.lineTo(49, 35); c.lineTo(44, 58); c.lineTo(20, 58); c.closePath();
      fs(c, '#ffd23f', OUT, 3);
      c.strokeStyle = '#e09614'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(24, 36); c.lineTo(26, 57); c.moveTo(32, 36); c.lineTo(32, 57); c.moveTo(40, 36); c.lineTo(38, 57); c.stroke();
      // Swirly pink frosting cloud
      circ(c, 20, 31, 10); fs(c, '#ff7ec0', OUT, 3);
      circ(c, 44, 31, 10); fs(c, '#ff7ec0', OUT, 3);
      circ(c, 32, 23, 14); fs(c, '#ff8ec8', OUT, 3);
      circ(c, 32, 28, 12); fs(c, '#ff8ec8');
      // Cherry on top + sprinkles
      circ(c, 32, 10, 5.5); fs(c, '#ff334b', OUT, 2.5);
      c.fillStyle = '#fff59d'; c.fillRect(22, 24, 4, 2.5);
      c.fillStyle = '#5ce1ff'; c.fillRect(36, 22, 4, 2.5);
      c.fillStyle = '#7bf08a'; c.fillRect(29, 30, 4, 2.5);
    },
    pizza: function (c) {
      // Crust arc
      c.beginPath(); c.moveTo(10, 18); c.quadraticCurveTo(32, 5, 54, 18); c.lineTo(50, 25); c.quadraticCurveTo(32, 14, 14, 25); c.closePath();
      fs(c, '#e89d42', OUT, 3);
      // Cheesy triangle
      c.beginPath(); c.moveTo(13, 22); c.quadraticCurveTo(32, 13, 51, 22); c.lineTo(32, 60); c.closePath();
      fs(c, '#ffd43b', OUT, 3);
      // Pepperoni circles
      circ(c, 26, 29, 4.5); fs(c, '#e63946', OUT, 2);
      circ(c, 39, 31, 4.5); fs(c, '#e63946', OUT, 2);
      circ(c, 32, 44, 4.2); fs(c, '#e63946', OUT, 2);
      circ(c, 24, 39, 2.5); fs(c, '#58c947');
    },
    strawberry: function (c) {
      c.beginPath();
      c.moveTo(32, 16); c.bezierCurveTo(50, 14, 56, 30, 47, 46);
      c.quadraticCurveTo(39, 59, 32, 60); c.quadraticCurveTo(25, 59, 17, 46);
      c.bezierCurveTo(8, 30, 14, 14, 32, 16); c.closePath();
      fs(c, '#ff3562', OUT, 3.2);
      // Leafy crown
      c.beginPath(); c.moveTo(18, 17); c.lineTo(25, 10); c.lineTo(32, 15); c.lineTo(39, 10); c.lineTo(46, 17); c.lineTo(38, 22); c.lineTo(32, 18); c.lineTo(26, 22); c.closePath();
      fs(c, '#4cc947', OUT, 2.4);
      // Little golden seeds
      c.fillStyle = '#fff29c';
      var seeds = [[24, 28], [32, 26], [40, 28], [21, 37], [29, 36], [37, 36], [43, 37], [27, 46], [36, 46], [32, 53]];
      for (var i = 0; i < seeds.length; i++) { ell(c, seeds[i][0], seeds[i][1], 1.6, 2.4); c.fill(); }
    }
  };

  var snackCache = {};
  A.snackCanvas = function (id) {
    if (!snackCache[id]) {
      var cv = makeCanvas(96, 96), c = cv.getContext('2d');
      c.scale(1.5, 1.5); c.lineJoin = 'round'; c.lineCap = 'round';
      if (SNACK_DRAW[id]) SNACK_DRAW[id](c);
      snackCache[id] = cv;
    }
    return snackCache[id];
  };
  A.snack = function (c, id, x, y, size) {
    var cv = A.snackCanvas(id);
    c.drawImage(cv, x - size * 0.5, y - size * 0.5, size, size);
  };

  /* ------------------------------------------------------------ critters */
  var SP = A.SPECIES = {
    raccoon: { body: '#9ea3b5', belly: '#eef0f5', dark: '#4b4f63', ear: 'raccoon', face: 'raccoon' },
    bunny:   { body: '#fbf6f0', belly: '#ffffff', dark: '#f4a6b8', ear: 'long',    face: 'bunny' },
    cat:     { body: '#ffa94d', belly: '#fff1dc', dark: '#d9731a', ear: 'cat',     face: 'cat' },
    panda:   { body: '#ffffff', belly: '#f7f8fc', dark: '#2c2c38', ear: 'panda',   face: 'panda' },
    fox:     { body: '#ff8a3d', belly: '#fff5ea', dark: '#4a2a18', ear: 'fox',     face: 'fox' },
    bear:    { body: '#b27a4c', belly: '#ecc99d', dark: '#6b4428', ear: 'round',   face: 'bear' },
    duck:    { body: '#ffe14d', belly: '#fff4b0', dark: '#ff9f1c', ear: 'tuft',    face: 'duck' },
    pig:     { body: '#ffb6c8', belly: '#ffd3de', dark: '#e0708f', ear: 'pig',     face: 'pig' },
    sheep:   { body: '#fffdf5', belly: '#ffffff', dark: '#6d5a4d', ear: 'sheep',   face: 'sheep', wool: true }
  };

  function eyes(c, lx, y, gap, size, blink, happy) {
    for (var s = -1; s <= 1; s += 2) {
      var ex = lx + s * gap;
      if (happy) {
        c.beginPath(); c.arc(ex, y + 2, size * 1.05, Math.PI * 1.12, Math.PI * 1.88);
        c.strokeStyle = '#231a1a'; c.lineWidth = 2.8; c.stroke();
        continue;
      }
      if (blink) {
        c.beginPath(); c.moveTo(ex - 3, y); c.lineTo(ex + 3, y);
        c.strokeStyle = '#222'; c.lineWidth = 2.5; c.stroke();
        continue;
      }
      ell(c, ex, y, size * 0.82, size); fs(c, '#231a1a');
      circ(c, ex + 1.2, y - size * 0.38, size * 0.38); fs(c, '#ffffff');
    }
  }

  function hat(c, h) {
    switch (h) {
      case 'cap':
        c.beginPath(); c.arc(0, -8, 17, Math.PI, 0); c.closePath(); fs(c, '#ff4d5e', OUT, 3);
        ell(c, 0, -8, 21, 5); fs(c, '#e02e45', OUT, 3);
        circ(c, 0, -25, 3); fs(c, '#ffd23f', OUT, 2);
        break;
      case 'flower':
        for (var i = 0; i < 5; i++) { var a = i / 5 * TAU; circ(c, 11 + Math.cos(a) * 5.5, -15 + Math.sin(a) * 5.5, 4.5); fs(c, '#ff8fbf', OUT, 2); }
        circ(c, 11, -15, 3.5); fs(c, '#ffd23f', OUT, 2);
        break;
      case 'chef':
        rr(c, -12, -24, 24, 14, 3); fs(c, '#ffffff', OUT, 3);
        circ(c, -9, -28, 8); fs(c, '#fff', OUT, 3);
        circ(c, 9, -28, 8); fs(c, '#fff', OUT, 3);
        circ(c, 0, -33, 9); fs(c, '#fff', OUT, 3);
        c.fillStyle = '#fff'; c.fillRect(-10, -28, 20, 12);
        break;
      case 'straw':
        ell(c, 0, -12, 28, 8); fs(c, '#f5d36b', OUT, 3);
        c.beginPath(); c.arc(0, -13, 13, Math.PI, 0); c.closePath(); fs(c, '#f5d36b', OUT, 3);
        rr(c, -13, -17, 26, 4, 1); fs(c, '#ff5d5d');
        break;
      case 'party':
        c.beginPath(); c.moveTo(-11, -14); c.lineTo(0, -44); c.lineTo(11, -14); c.closePath(); fs(c, '#6c63ff', OUT, 3);
        circ(c, 0, -45, 4.5); fs(c, '#ff5d8f', OUT, 2);
        break;
      case 'crown':
        c.beginPath();
        c.moveTo(-14, -12); c.lineTo(-15, -30); c.lineTo(-7, -21); c.lineTo(0, -33);
        c.lineTo(7, -21); c.lineTo(15, -30); c.lineTo(14, -12); c.closePath();
        fs(c, '#ffd23f', OUT, 3);
        circ(c, 0, -17, 3); fs(c, '#ff4d5e');
        circ(c, -8, -16, 2.2); fs(c, '#3d8bfd');
        circ(c, 8, -16, 2.2); fs(c, '#3ddc84');
        break;
    }
  }

  A.head = function (c, sp, x, y, s, o) {
    o = o || {};
    var d = SP[sp] || SP.bunny;
    var body = o.gold ? '#ffcf3f' : (o.color || d.body);
    var dark = o.gold ? '#d99a00' : d.dark;
    var look = o.look || 0, mood = o.mood == null ? 1 : o.mood, happy = !!o.happy;
    c.save(); c.translate(x, y); c.scale(s, s);
    c.lineJoin = 'round'; c.lineCap = 'round';

    switch (d.ear) {
      case 'raccoon':
        c.beginPath(); c.moveTo(-17, -6); c.lineTo(-15, -24); c.lineTo(-4, -16); c.closePath(); fs(c, body, OUT, 3);
        c.beginPath(); c.moveTo(17, -6); c.lineTo(15, -24); c.lineTo(4, -16); c.closePath(); fs(c, body, OUT, 3);
        break;
      case 'long':
        ell(c, -8, -30, 6.5, 17, -0.18); fs(c, body, OUT, 3);
        ell(c, 8, -30, 6.5, 17, 0.18); fs(c, body, OUT, 3);
        ell(c, -8, -29, 3, 12, -0.18); fs(c, '#ffb7c9');
        ell(c, 8, -29, 3, 12, 0.18); fs(c, '#ffb7c9');
        break;
      case 'panda':
        circ(c, -15, -16, 8); fs(c, dark, OUT, 3);
        circ(c, 15, -16, 8); fs(c, dark, OUT, 3);
        break;
      case 'round':
        circ(c, -14, -15, 7.5); fs(c, body, OUT, 3);
        circ(c, 14, -15, 7.5); fs(c, body, OUT, 3);
        circ(c, -14, -15, 3.5); fs(c, d.belly);
        circ(c, 14, -15, 3.5); fs(c, d.belly);
        break;
      case 'cat': case 'fox':
        c.beginPath(); c.moveTo(-18, -4); c.lineTo(-14, -27); c.lineTo(-3, -16); c.closePath(); fs(c, body, OUT, 3);
        c.beginPath(); c.moveTo(18, -4); c.lineTo(14, -27); c.lineTo(3, -16); c.closePath(); fs(c, body, OUT, 3);
        c.beginPath(); c.moveTo(-14, -11); c.lineTo(-13, -21); c.lineTo(-8, -15); c.closePath(); fs(c, d.ear === 'fox' ? dark : '#ffb7c9');
        c.beginPath(); c.moveTo(14, -11); c.lineTo(13, -21); c.lineTo(8, -15); c.closePath(); fs(c, d.ear === 'fox' ? dark : '#ffb7c9');
        break;
      case 'pig':
        c.beginPath(); c.moveTo(-16, -8); c.lineTo(-17, -24); c.lineTo(-5, -17); c.closePath(); fs(c, body, OUT, 3);
        c.beginPath(); c.moveTo(16, -8); c.lineTo(17, -24); c.lineTo(5, -17); c.closePath(); fs(c, body, OUT, 3);
        break;
      case 'sheep':
        ell(c, -20, -3, 8, 4.5, 0.4); fs(c, '#f2d6c4', OUT, 2.5);
        ell(c, 20, -3, 8, 4.5, -0.4); fs(c, '#f2d6c4', OUT, 2.5);
        break;
    }

    if (d.wool) {
      for (var i = 0; i < 9; i++) { var a = i / 9 * TAU; circ(c, Math.cos(a) * 16, Math.sin(a) * 15, 8); fs(c, body, OUT, 3); }
      circ(c, 0, 0, 17); fs(c, body);
      ell(c, 0, 4, 12, 12); fs(c, '#f2d6c4', OUT, 2.5);
      circ(c, 0, -12, 8); fs(c, body);
    } else {
      circ(c, 0, 0, 19); fs(c, body, OUT, 3);
    }
    if (d.ear === 'tuft') {
      c.beginPath(); c.moveTo(-2, -18); c.quadraticCurveTo(-6, -30, 2, -28); c.moveTo(1, -18); c.quadraticCurveTo(4, -30, 9, -24);
      c.strokeStyle = OUT; c.lineWidth = 3; c.stroke();
    }

    var lx = look * 4, blink = !!o.blink;
    if (d.face === 'raccoon') {
      ell(c, lx - 7.5, -2, 8, 6.5, 0.15); fs(c, dark);
      ell(c, lx + 7.5, -2, 8, 6.5, -0.15); fs(c, dark);
      eyes(c, lx, -2, 7.5, 3.8, blink, happy);
      ell(c, lx * 1.2, 7, 9, 6.5); fs(c, d.belly);
      ell(c, lx * 1.3, 3.5, 3.5, 2.5); fs(c, '#231a1a');
    } else if (d.face === 'panda') {
      ell(c, lx - 7.5, -2, 6.5, 5.5, -0.2); fs(c, dark);
      ell(c, lx + 7.5, -2, 6.5, 5.5, 0.2); fs(c, dark);
      // Panda eyes with crisp white highlight
      for (var pe = -1; pe <= 1; pe += 2) {
        if (happy) {
          c.beginPath(); c.arc(lx + pe * 7.5, 0, 3.4, Math.PI * 1.1, Math.PI * 1.9);
          c.strokeStyle = '#fff'; c.lineWidth = 2.4; c.stroke();
        } else {
          circ(c, lx + pe * 7.5, -2, 2.8); fs(c, '#fff');
          circ(c, lx + pe * 7.5, -2, 1.4); fs(c, '#111');
        }
      }
      ell(c, lx * 1.2, 4.5, 3.6, 2.5); fs(c, '#231a1a');
    } else if (d.face === 'bunny') {
      eyes(c, lx, -2, 7, 3.6, blink, happy);
      c.beginPath(); c.moveTo(lx - 2.5, 4); c.lineTo(lx + 2.5, 4); c.lineTo(lx, 7); c.closePath(); fs(c, '#ff8fb0');
    } else if (d.face === 'pig') {
      eyes(c, lx, -4, 8, 3.4, blink, happy);
      ell(c, lx * 1.3, 5, 8, 6); fs(c, '#ff9bb3', OUT, 2.5);
      ell(c, lx * 1.3 - 3, 5, 1.5, 2.5); fs(c, '#a0405a');
      ell(c, lx * 1.3 + 3, 5, 1.5, 2.5); fs(c, '#a0405a');
    } else if (d.face === 'bear') {
      eyes(c, lx, -4, 7.5, 3.4, blink, happy);
      ell(c, lx * 1.2, 6, 8.5, 6.5); fs(c, d.belly);
      ell(c, lx * 1.3, 3.5, 3.5, 2.5); fs(c, '#231a1a');
    } else if (d.face === 'cat') {
      eyes(c, lx, -3, 7.5, 3.6, blink, happy);
      c.beginPath(); c.moveTo(lx - 2.5, 3); c.lineTo(lx + 2.5, 3); c.lineTo(lx, 5.5); c.closePath(); fs(c, '#ff8fb0');
      c.strokeStyle = 'rgba(60,40,30,0.6)'; c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(lx - 6, 6); c.lineTo(lx - 15, 4); c.moveTo(lx - 6, 8); c.lineTo(lx - 15, 9);
      c.moveTo(lx + 6, 6); c.lineTo(lx + 15, 4); c.moveTo(lx + 6, 8); c.lineTo(lx + 15, 9);
      c.stroke();
    } else if (d.face === 'duck') {
      eyes(c, lx, -4, 7.5, 3.4, blink, happy);
      ell(c, lx * 1.3, 5, 10, 5); fs(c, '#ff9f1c', OUT, 2.5);
    } else if (d.face === 'fox') {
      c.beginPath(); c.moveTo(lx - 17, 2); c.quadraticCurveTo(lx - 8, 16, lx, 12); c.quadraticCurveTo(lx + 8, 16, lx + 17, 2); c.quadraticCurveTo(lx, 6, lx - 17, 2); fs(c, d.belly);
      eyes(c, lx, -4, 7.5, 3.4, blink, happy);
      ell(c, lx * 1.3, 6, 3.2, 2.4); fs(c, '#231a1a');
    } else {
      eyes(c, lx, 1, 5.5, 3, blink, happy);
      ell(c, lx, 8, 3, 2); fs(c, '#a0685a');
    }

    // Rosy cheeks + smile/mouth
    if (d.face !== 'sheep') {
      ell(c, lx - 12, 5, 4, 2.5); c.fillStyle = 'rgba(255,110,140,0.45)'; c.fill();
      ell(c, lx + 12, 5, 4, 2.5); c.fill();
    }
    if (d.face !== 'duck' && d.face !== 'pig') {
      var my = d.face === 'sheep' ? 11 : 10;
      c.beginPath();
      if (happy || mood > 0.45) c.arc(lx * 1.2, my - 2, 4, 0.2, Math.PI - 0.2);
      else if (mood > 0.20) { c.moveTo(lx - 3.5, my); c.lineTo(lx + 3.5, my); }
      else c.arc(lx * 1.2, my + 3, 3.5, Math.PI + 0.35, -0.35);
      c.strokeStyle = '#3a2218'; c.lineWidth = 2.2; c.stroke();
    }

    if (o.hat && o.hat !== 'none') hat(c, o.hat);
    if (o.bow) {
      var bx = 12, by = -16;
      c.beginPath();
      c.moveTo(bx, by); c.lineTo(bx - 7, by - 5); c.lineTo(bx - 7, by + 5); c.closePath();
      c.moveTo(bx, by); c.lineTo(bx + 7, by - 5); c.lineTo(bx + 7, by + 5); c.closePath();
      fs(c, o.bow, OUT, 2);
    }
    c.restore();
  };

  function drawCritterUpper(c, x, y, s, o) {
    var d = SP[o.sp] || SP.bunny;
    var body = o.gold ? '#ffcf3f' : (o.color || d.body);
    c.save();
    c.translate(x, y);
    c.scale(s, s);
    c.lineJoin = 'round'; c.lineCap = 'round';
    // Torso peeking above the counter
    ell(c, 0, -14, 18, 20); fs(c, body, OUT, 3);
    ell(c, 0, -10, 11, 12); fs(c, d.belly);
    if (o.apron) {
      c.beginPath(); c.moveTo(-11, -24); c.lineTo(11, -24); c.lineTo(13, 0); c.lineTo(-13, 0); c.closePath();
      fs(c, o.apron, OUT, 2.5);
      rr(c, -6, -15, 12, 8, 2); fs(c, '#ffd23f', OUT, 1.5);
    }
    // Paws resting happily on the counter or cheering up!
    var pawY = o.happy ? -32 : -10;
    ell(c, -17, pawY, 6, 7, 0.3); fs(c, body, OUT, 2.5);
    ell(c, 17, pawY, 6, 7, -0.3); fs(c, body, OUT, 2.5);
    A.head(c, o.sp, 0, -44, 1.05, o);
    c.restore();
  }

  /* ------------------------------------------------------------ static diner backdrop */
  function buildBg() {
    var cv = makeCanvas(CM.W, CM.H);
    var g = cv.getContext('2d', { alpha: false });

    // Warm sunlit cream-apricot cafe wall
    var wall = g.createLinearGradient(0, 0, 0, 440);
    wall.addColorStop(0, '#fff3d2');
    wall.addColorStop(1, '#ffe4b5');
    g.fillStyle = wall;
    g.fillRect(0, 0, CM.W, CM.H);

    // Subtle sunny wallpaper vertical stripes
    g.fillStyle = 'rgba(255, 255, 255, 0.35)';
    for (var sx = 0; sx < CM.W; sx += 72) g.fillRect(sx, 0, 34, 430);

    // Big cheerful sunny cafe window in back center!
    rr(g, 330, 82, 620, 210, 26);
    var sky = g.createLinearGradient(0, 82, 0, 292);
    sky.addColorStop(0, '#78d5ff');
    sky.addColorStop(1, '#d8f6ff');
    fs(g, sky, OUT, 6);

    // Fluffy clouds + bright sun in window
    g.save();
    rr(g, 334, 86, 612, 202, 22);
    g.clip();
    circ(g, 875, 134, 34); fs(g, '#ffe14f');
    // Rolling green park hills outside window
    ell(g, 480, 305, 230, 68); fs(g, '#7bd865');
    ell(g, 810, 310, 240, 72); fs(g, '#66c954');
    // Fluffy white clouds
    var clouds = [[430, 140], [640, 126], [780, 152]];
    for (var ci = 0; ci < clouds.length; ci++) {
      var cx = clouds[ci][0], cy = clouds[ci][1];
      g.fillStyle = 'rgba(255, 255, 255, 0.92)';
      circ(g, cx, cy, 20); g.fill();
      circ(g, cx + 22, cy - 5, 24); g.fill();
      circ(g, cx + 44, cy + 2, 18); g.fill();
    }
    g.restore();

    // Wooden window mullions
    g.strokeStyle = '#9c6638'; g.lineWidth = 6;
    g.beginPath();
    g.moveTo(536, 86); g.lineTo(536, 288);
    g.moveTo(744, 86); g.lineTo(744, 288);
    g.moveTo(334, 190); g.lineTo(946, 190);
    g.stroke();

    // Cozy side wooden wall shelves with cute bakery jars
    var shelves = [[62, 175, 210], [1008, 175, 210], [62, 268, 210], [1008, 268, 210]];
    for (var si = 0; si < shelves.length; si++) {
      var sh = shelves[si];
      rr(g, sh[0], sh[1], sh[2], 18, 8); fs(g, '#d99352', OUT, 3.5);
      // Little decorative jars
      var jCols = ['#ff7eb6', '#ffd23f', '#6fd3ff'];
      for (var ji = 0; ji < 3; ji++) {
        rr(g, sh[0] + 24 + ji * 60, sh[1] - 32, 34, 32, 8); fs(g, jCols[(ji + si) % 3], OUT, 2.8);
        rr(g, sh[0] + 28 + ji * 60, sh[1] - 40, 26, 10, 4); fs(g, '#fff6e0', OUT, 2.2);
      }
    }

    // Main gleaming wooden Diner Counter top!
    rr(g, 20, 392, CM.W - 40, 62, 18); fs(g, '#f4b868', OUT, 5);
    rr(g, 34, 402, CM.W - 68, 16, 8); fs(g, 'rgba(255, 250, 232, 0.55)');

    // Front cozy striped diner counter skirt & serving deck
    var skirt = g.createLinearGradient(0, 448, 0, CM.H);
    skirt.addColorStop(0, '#c77a3c');
    skirt.addColorStop(1, '#9d5928');
    g.fillStyle = skirt;
    g.fillRect(0, 448, CM.W, CM.H - 448);

    // Warm cream apron panel behind snack trays
    rr(g, 36, 466, CM.W - 72, 236, 26); fs(g, '#fff6e4', OUT, 5);
    rr(g, 52, 480, CM.W - 104, 208, 18); fs(g, '#f7e5c6');

    return cv;
  }

  function drawAwning(ctx, w) {
    var fever = w.feverT > 0;
    var stripes = 14, sw = CM.W / stripes;
    for (var i = 0; i < stripes; i++) {
      var x = i * sw;
      var col = fever
        ? (['#ff5964', '#ffd23f', '#3ddc84', '#38b6ff', '#c77dff'][((i + Math.floor(w.animTime * 8)) % 5)])
        : (i % 2 === 0 ? '#ff5d6c' : '#fff8ea');
      ctx.fillStyle = col;
      ctx.strokeStyle = OUT;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + sw, 0);
      ctx.lineTo(x + sw, 46);
      ctx.arc(x + sw * 0.5, 46, sw * 0.5, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  function drawDecor(ctx, w, decor) {
    var t = w.animTime;
    if (decor.plants) {
      var px = [92, 1188];
      for (var i = 0; i < 2; i++) {
        ctx.save(); ctx.translate(px[i], 392);
        ctx.beginPath(); ctx.moveTo(-24, -26); ctx.lineTo(24, -26); ctx.lineTo(18, 0); ctx.lineTo(-18, 0); ctx.closePath();
        fs(ctx, '#e2724a', OUT, 3.5);
        circ(ctx, -12, -40, 16); fs(ctx, '#4fbf45', OUT, 3);
        circ(ctx, 12, -40, 16); fs(ctx, '#4fbf45', OUT, 3);
        circ(ctx, 0, -54, 18); fs(ctx, '#62d257', OUT, 3);
        circ(ctx, -4, -58, 5); fs(ctx, '#ff8fbf');
        ctx.restore();
      }
    }
    if (decor.balloons) {
      var bPos = [[280, 124, '#ff5964'], [316, 108, '#ffd23f'], [964, 108, '#38b6ff'], [1000, 124, '#ff8fbf']];
      for (var bi = 0; bi < bPos.length; bi++) {
        var bp = bPos[bi], bob = Math.sin(t * 3 + bi) * 5;
        ctx.strokeStyle = OUT; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(bp[0], bp[1] + 22 + bob); ctx.lineTo(bp[0], bp[1] + 72); ctx.stroke();
        ell(ctx, bp[0], bp[1] + bob, 16, 20); fs(ctx, bp[2], OUT, 3);
        ell(ctx, bp[0] - 5, bp[1] - 6 + bob, 4, 6, 0.3); fs(ctx, 'rgba(255,255,255,0.65)');
      }
    }
    if (decor.lights) {
      ctx.strokeStyle = OUT; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(40, 82); ctx.quadraticCurveTo(640, 134, 1240, 82); ctx.stroke();
      var lCols = ['#ffd23f', '#ff5964', '#38d2ff', '#3ddc84', '#ff8fbf'];
      for (var li = 0; li < 11; li++) {
        var u = (li + 0.5) / 11;
        var lx = 40 + u * 1200;
        var ly = 82 + 4 * u * (1 - u) * 52;
        var glow = 0.65 + 0.35 * Math.sin(t * 6 + li);
        ctx.fillStyle = lCols[li % lCols.length];
        ctx.globalAlpha = glow;
        circ(ctx, lx, ly + 8, 11); ctx.fill();
        ctx.globalAlpha = 1;
        circ(ctx, lx, ly + 8, 7); fs(ctx, lCols[li % lCols.length], OUT, 2.5);
      }
    }
    if (decor.statue) {
      // Gleaming Golden Raccoon Trophy right beside the counter!
      ctx.save(); ctx.translate(1152, 392);
      rr(ctx, -32, -22, 64, 22, 6); fs(ctx, '#c9ccd6', OUT, 3.5);
      A.head(ctx, 'raccoon', 0, -48, 1.1, { gold: true, hat: 'crown' });
      ctx.restore();
    }
    if (w.up.helper > 0) {
      // Cute Helper Cat wearing cap on far right of counter earning bonus coins!
      var hBob = Math.sin(t * 4) * 3;
      drawCritterUpper(ctx, 1164, 446 + hBob, 1.08, { sp: 'cat', color: '#ffa94d', apron: '#ff6eb4', hat: 'cap', mood: 1, happy: (t % 3.5) < 0.4 });
    }
  }

  function drawGuestAndBubble(ctx, w, seat) {
    var g = seat.guest;
    // Colorful diner stool backrest behind seat
    rr(ctx, seat.x - 52, 354, 104, 42, 16); fs(ctx, '#ff8a5b', OUT, 3.5);
    if (!g) return;

    var t = w.animTime;
    var ratio = Math.max(0, g.patience / g.maxPatience);
    var happy = g.state === 'happy';
    var leave = g.state === 'leave';
    var jump = happy ? Math.abs(Math.sin((0.48 - g.happyT) * 14)) * 28 : Math.sin(t * 4.5 + g.phase) * 3;
    var slideY = leave ? (0.35 - g.happyT) * 260 : g.hopY;
    var cy = seat.y + 22 + slideY - jump;

    // VIP golden sparkle aura behind VIP critters
    if (g.vip && !leave) {
      ctx.save();
      ctx.translate(seat.x, cy - 55);
      ctx.rotate(t * 1.4);
      star(ctx, 0, 0, 8, 72, 54);
      fs(ctx, 'rgba(255, 215, 64, 0.34)');
      ctx.restore();
    }

    drawCritterUpper(ctx, seat.x, cy, 1.48, {
      sp: g.sp,
      color: g.color,
      bow: g.bow,
      gold: g.vip,
      hat: g.vip ? 'crown' : 'none',
      mood: leave ? 0 : ratio,
      happy: happy,
      blink: ((t + g.phase) % 3.8) < 0.12
    });

    // Huge crystal-clear Order Picture Bubble!
    if (g.state === 'wait' || g.state === 'enter') {
      var snack = CM.SNACKS[g.snackIdx];
      var bx = seat.x, by = 204 + Math.sin(t * 5 + g.phase) * 3.5;
      var pulse = ratio < 0.28 ? (1 + Math.sin(t * 18) * 0.06) : 1;

      ctx.save();
      ctx.translate(bx, by);
      ctx.scale(pulse, pulse);

      // Speech bubble pointer tail
      ctx.beginPath();
      ctx.moveTo(-14, 52); ctx.lineTo(0, 72); ctx.lineTo(14, 52); ctx.closePath();
      fs(ctx, '#ffffff', OUT, 4);

      // Main big white speech bubble with snack-colored ring!
      rr(ctx, -64, -56, 128, 114, 28);
      fs(ctx, '#ffffff', g.vip ? '#ffb703' : snack.color, 5.5);
      rr(ctx, -64, -56, 128, 114, 28);
      fs(ctx, null, OUT, 3);

      // Huge crisp snack illustration inside bubble!
      A.snack(ctx, snack.id, 0, -4, 76);

      // Matching key number badge (1-5) on corner of bubble so kids connect bubble <-> tray instantly!
      circ(ctx, 48, -42, 18); fs(ctx, snack.color, OUT, 3);
      ctx.fillStyle = '#fff';
      ctx.font = '700 20px Fredoka, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(snack.key, 48, -41);

      // VIP x2 tag
      if (g.vip) {
        rr(ctx, -56, -68, 54, 24, 12); fs(ctx, '#ffd23f', OUT, 2.5);
        ctx.fillStyle = '#4a2e1f';
        ctx.font = '700 15px Fredoka, sans-serif';
        ctx.fillText('×2 👑', -29, -55);
      }

      // Smooth patience bar at bottom of bubble
      var bw = 96, bh = 11;
      rr(ctx, -bw * 0.5, 39, bw, bh, 6); fs(ctx, '#ece6dc', OUT, 2);
      var barCol = ratio > 0.5 ? '#3ddc84' : (ratio > 0.25 ? '#ffb703' : '#ff4d5e');
      if (ratio > 0.02) {
        rr(ctx, -bw * 0.5 + 1.5, 40.5, (bw - 3) * ratio, bh - 3, 4); fs(ctx, barCol);
      }
      ctx.restore();
    } else if (happy) {
      // Joyful heart/star pop above happy critter!
      ctx.save();
      ctx.translate(seat.x, 198 - (0.48 - g.happyT) * 45);
      star(ctx, 0, 0, 5, 26, 12); fs(ctx, '#ffd23f', OUT, 3);
      ctx.restore();
    }
  }

  function drawTrays(ctx, w, ui) {
    var t = w.animTime;
    // Find which snacks are currently ordered (to highlight matching trays softly!)
    var wanted = {};
    var firstWanted = -1;
    for (var s = 0; s < w.seats.length; s++) {
      var g = w.seats[s].guest;
      if (g && (g.state === 'wait' || g.state === 'enter')) {
        wanted[g.snackIdx] = true;
        if (firstWanted === -1) firstWanted = g.snackIdx;
      }
    }

    for (var i = 0; i < w.trays.length; i++) {
      var tr = w.trays[i];
      var sn = tr.snack;
      var isCursor = i === w.cursor;
      var isHover = ui && ui.hoverTray === i;
      var isWanted = !!wanted[i];
      var bounce = w.trayBounce[i];
      var wrong = w.trayWrong[i];
      var shakeX = wrong > 0 ? Math.sin(wrong * 45) * 9 : 0;
      var lift = (isHover ? -6 : 0) - bounce * 10;

      ctx.save();
      ctx.translate(tr.cx + shakeX, tr.cy + lift);
      var sc = 1 + bounce * 0.10;
      ctx.scale(sc, sc);

      // Gentle glowing guide ring on first wanted tray during waitingStart!
      if (w.waitingStart && i === firstWanted) {
        var gp = 1 + Math.sin(t * 7) * 0.06;
        ctx.save(); ctx.scale(gp, gp);
        rr(ctx, -tr.w * 0.5 - 9, -tr.h * 0.5 - 9, tr.w + 18, tr.h + 18, 28);
        ctx.strokeStyle = '#ffd23f'; ctx.lineWidth = 6; ctx.stroke();
        ctx.restore();
      }

      // Tray shadow
      rr(ctx, -tr.w * 0.5, -tr.h * 0.5 + 8, tr.w, tr.h, 22);
      fs(ctx, 'rgba(74, 46, 31, 0.22)');

      // Chunky wooden/colored snack tray card!
      rr(ctx, -tr.w * 0.5, -tr.h * 0.5, tr.w, tr.h, 22);
      fs(ctx, wrong > 0 ? '#ffd6dc' : (isWanted ? sn.bg : '#fffaf0'), isCursor ? '#ffb703' : OUT, isCursor ? 6 : 4);

      // Snack rim highlight
      if (isWanted) {
        rr(ctx, -tr.w * 0.5 + 6, -tr.h * 0.5 + 6, tr.w - 12, tr.h - 12, 16);
        ctx.strokeStyle = sn.color; ctx.lineWidth = 3; ctx.stroke();
      }

      // Crisp illustrated snack icon!
      A.snack(ctx, sn.id, 0, -14, 78);

      // Arabic snack label
      ctx.direction = 'rtl';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 22px Fredoka, sans-serif';
      ctx.fillStyle = OUT;
      ctx.fillText(sn.name, 0, 42);

      // Keyboard shortcut badge (1-5) on top-left corner
      circ(ctx, -tr.w * 0.5 + 22, -tr.h * 0.5 + 22, 16);
      fs(ctx, sn.color, OUT, 2.8);
      ctx.fillStyle = '#fff';
      ctx.font = '700 18px Fredoka, sans-serif';
      ctx.fillText(sn.key, -tr.w * 0.5 + 22, -tr.h * 0.5 + 23);

      ctx.restore();
    }
  }

  function drawFlyingAndDrag(ctx, w, ui) {
    for (var i = 0; i < w.flying.length; i++) {
      var f = w.flying[i];
      var u = Math.min(1, f.t / f.dur);
      var x = f.x0 + (f.x1 - f.x0) * u;
      var y = f.y0 + (f.y1 - f.y0) * u - Math.sin(u * Math.PI) * 110;
      A.snack(ctx, f.snackId, x, y, 72 * (1 - u * 0.2));
    }
    if (ui && ui.drag && ui.drag.active) {
      var sn = CM.SNACKS[ui.drag.snackIdx];
      ctx.save();
      ctx.globalAlpha = 0.94;
      A.snack(ctx, sn.id, ui.drag.x, ui.drag.y, 88);
      ctx.restore();
    }
  }

  function drawFeverMeter(ctx, w) {
    var x = 640, y = 492, bw = 340, bh = 24;
    var fever = w.feverT > 0;
    var need = Math.max(3, 5 - Math.min(2, w.up.fever));
    var fill = fever ? (w.feverT / w.feverMax) : (w.feverMeter / need);

    ctx.save();
    rr(ctx, x - bw * 0.5, y - bh * 0.5, bw, bh, 12);
    fs(ctx, '#4a2e1f', OUT, 3);
    if (fill > 0.02) {
      rr(ctx, x - bw * 0.5 + 3, y - bh * 0.5 + 3, (bw - 6) * Math.min(1, fill), bh - 6, 9);
      fs(ctx, fever ? '#ffd23f' : '#ff6b6b');
    }
    ctx.direction = 'rtl';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 16px Fredoka, sans-serif';
    ctx.fillStyle = fever ? '#4a2e1f' : '#fff';
    ctx.fillText(fever ? '🔥 حمّى التقديم ×3! 🔥' : ('شريط الحماس (' + w.feverMeter + '/' + need + ') 🔥'), x, y + 1);
    ctx.restore();
  }

  function drawPopupsAndBanner(ctx, w, fx) {
    if (fx && fx.popups) {
      for (var i = 0; i < fx.popups.length; i++) {
        var p = fx.popups[i];
        var a = Math.max(0, p.life / p.max);
        ctx.save();
        ctx.globalAlpha = a;
        ctx.direction = 'rtl';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.font = '700 ' + p.size + 'px Fredoka, sans-serif';
        ctx.lineWidth = 6; ctx.strokeStyle = OUT;
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }
    }

    if (w.waitingStart) {
      var pulse = 1 + Math.sin(w.animTime * 6) * 0.03;
      ctx.save();
      ctx.translate(640, 514);
      ctx.scale(pulse, pulse);
      rr(ctx, -295, -20, 590, 40, 20);
      fs(ctx, '#4a2e1f', '#ffd23f', 3.5);
      ctx.direction = 'rtl';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 20px Fredoka, sans-serif';
      ctx.fillStyle = '#fff9db';
      ctx.fillText('انقر الطعام المطابق (أو اضغط 1–' + w.spec.snacks + ') لتقديمه للحيوانات! 🍎', 0, 1);
      ctx.restore();
    } else if (w.bannerT > 0) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, w.bannerT * 1.4);
      ctx.translate(640, 424);
      rr(ctx, -220, -22, 440, 44, 22);
      fs(ctx, '#ff5d6c', '#ffd23f', 4);
      ctx.direction = 'rtl';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 23px Fredoka, sans-serif';
      ctx.fillStyle = '#fff';
      ctx.fillText(w.spec.label, 0, 2);
      ctx.restore();
    }
  }

  A.draw = function (ctx, w, meta, fx, ui) {
    if (!bgCache) bgCache = buildBg();
    // Explicit full-canvas fillRect(0, 0, 1280, 720) keeps paint instrumentation exact!
    ctx.fillStyle = '#fff3d2';
    ctx.fillRect(0, 0, CM.W, CM.H);

    ctx.save();
    if (fx && fx.shake) ctx.translate(fx.shake.x, fx.shake.y);
    ctx.drawImage(bgCache, 0, 0);
    drawAwning(ctx, w);
    drawDecor(ctx, w, w.decor);

    // Draw seated critters + order bubbles
    for (var i = 0; i < w.seats.length; i++) {
      drawGuestAndBubble(ctx, w, w.seats[i]);
    }

    // Draw our cheerful Raccoon Chef behind the counter left side!
    var chefHop = w.chefJumpT > 0 ? Math.sin((w.chefJumpT / 0.32) * Math.PI) * 20 : Math.sin(w.animTime * 3.5) * 2.5;
    drawCritterUpper(ctx, 118, 446 - chefHop, 1.16, {
      sp: 'raccoon',
      apron: '#1fb5a8',
      hat: (meta && meta.hat && meta.hat !== 'none') ? meta.hat : 'chef',
      look: w.chefLook,
      mood: 1,
      happy: w.chefJumpT > 0 || w.feverT > 0
    });

    // Draw fever meter, snack trays & flying snacks
    if (!w.waitingStart) drawFeverMeter(ctx, w);
    drawTrays(ctx, w, ui);
    drawFlyingAndDrag(ctx, w, ui);

    if (fx && fx.particles) fx.particles.draw(ctx);
    drawPopupsAndBanner(ctx, w, fx);
    ctx.restore();
  };

  A.clearCache = function () { bgCache = null; };
})();

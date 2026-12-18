/* المراحل الماكرة — the drawing: the four worlds, the tiles, the tricks (and the marks a seen trick
 * leaves), the prankster troll and the hero with its nine looks. Canvas 2D only, 1280 x 720. */
(function (root) {
  'use strict';
  var SL = root.SL, T = SL.T, W = SL.W, H = SL.H, COLS = SL.COLS, ROWS = SL.ROWS, M = Math;
  var A = root.SLArt = {};

  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  A.rr = rr;
  function world(def) { return SL.WORLDS[def.world] || SL.WORLDS[0]; }

  /* ------------------------------------------------------------ the sky and the still tiles */
  function sky(c, wd, wi) {
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, wd.sky[0]); g.addColorStop(1, wd.sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    c.save();
    if (wi === 0) {          // clouds and far hills
      c.fillStyle = '#ffffffb0';
      [[180, 110, 1], [620, 70, 0.8], [1050, 130, 1.1]].forEach(function (k) { cloud(c, k[0], k[1], k[2]); });
      c.fillStyle = '#9ee6a0'; c.beginPath(); c.moveTo(0, 560);
      for (var x = 0; x <= W; x += 80) c.lineTo(x, 520 + 30 * M.sin(x / 140));
      c.lineTo(W, H); c.lineTo(0, H); c.fill();
    } else if (wi === 1) {   // candy stripes and lollipops
      c.globalAlpha = 0.25;
      for (var s = -H; s < W; s += 90) { c.fillStyle = s % 180 ? '#ffffff' : '#ff9fd2'; c.beginPath(); c.moveTo(s, 0); c.lineTo(s + 45, 0); c.lineTo(s + 45 + H, H); c.lineTo(s + H, H); c.fill(); }
      c.globalAlpha = 1;
      [[160, 300], [1100, 260], [640, 200]].forEach(function (p) {
        c.fillStyle = '#ffffff80'; c.fillRect(p[0] - 3, p[1], 6, 200);
        c.fillStyle = '#ff7ac0aa'; c.beginPath(); c.arc(p[0], p[1], 34, 0, 7); c.fill();
        c.strokeStyle = '#fff8'; c.lineWidth = 6; c.beginPath(); c.arc(p[0], p[1], 20, 0.5, 5); c.stroke();
      });
    } else if (wi === 2) {   // a cave with stars of ice
      c.fillStyle = '#ffffff22';
      for (var i = 0; i < 40; i++) { var px = (i * 331) % W, py = (i * 197) % 420; c.beginPath(); c.arc(px, py, 2 + (i % 3), 0, 7); c.fill(); }
      c.fillStyle = '#9fd8ff40';
      for (var k = 0; k < W; k += 70) { c.beginPath(); c.moveTo(k, 0); c.lineTo(k + 35, 60 + (k % 3) * 25); c.lineTo(k + 70, 0); c.fill(); }
    } else {                 // castle bricks and banners
      c.strokeStyle = '#ffffff12'; c.lineWidth = 2;
      for (var by = 0; by < H; by += 36) for (var bx = (by / 36) % 2 ? -40 : 0; bx < W; bx += 80) c.strokeRect(bx, by, 80, 36);
      [[200, '#ff5d73'], [1080, '#ffd84d']].forEach(function (b) {
        c.fillStyle = b[1]; c.beginPath(); c.moveTo(b[0] - 40, 60); c.lineTo(b[0] + 40, 60); c.lineTo(b[0] + 40, 200); c.lineTo(b[0], 170); c.lineTo(b[0] - 40, 200); c.fill();
        c.fillStyle = '#0005'; c.font = '900 40px sans-serif'; c.textAlign = 'center'; c.fillText('😈', b[0], 135);
      });
    }
    c.restore();
  }
  function cloud(c, x, y, s) {
    c.beginPath(); c.arc(x, y, 34 * s, 0, 7); c.arc(x + 40 * s, y - 14 * s, 42 * s, 0, 7); c.arc(x + 86 * s, y, 32 * s, 0, 7); c.fill();
  }
  // one ground tile; the top row gets the world's grass / icing / snow / stone
  function ground(c, x, y, wd, top, wi) {
    c.fillStyle = wd.ground; c.fillRect(x, y, T, T);
    c.fillStyle = '#0000001a';
    c.fillRect(x + ((x / T) % 2 ? 6 : 20), y + 14, 8, 6); c.fillRect(x + ((x / T) % 2 ? 24 : 8), y + 28, 6, 5);
    if (top) {
      c.fillStyle = wd.top; c.fillRect(x, y, T, 11);
      c.beginPath();
      for (var k = 0; k <= 4; k++) c.arc(x + k * 10, y + 11, 5, 0, M.PI);
      c.fill();
      if (wi === 1) { c.fillStyle = ['#ff5d73', '#4dd2ff', '#ffd84d'][(x / T) % 3]; c.fillRect(x + 12, y + 3, 6, 3); }
    }
  }
  function ice(c, x, y, top) {
    var g = c.createLinearGradient(x, y, x, y + T);
    g.addColorStop(0, '#e9fbff'); g.addColorStop(1, '#8fd3f5');
    c.fillStyle = g; c.fillRect(x, y, T, T);
    c.strokeStyle = '#ffffffaa'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x + 8, y + (top ? 10 : 6)); c.lineTo(x + 20, y + 6); c.stroke();
  }
  function oneway(c, x, y, wd) {
    c.fillStyle = wd.color; rr(c, x + 1, y, T - 2, 12, 6); c.fill();
    c.fillStyle = '#ffffff66'; c.fillRect(x + 6, y + 2, T - 12, 3);
  }
  function spike(c, x, y, dir, col) {
    c.save(); c.translate(x + T / 2, y + T / 2);
    c.rotate(dir === '^' ? 0 : dir === 'v' ? M.PI : dir === '<' ? -M.PI / 2 : M.PI / 2);
    c.fillStyle = col || '#e8ecf5'; c.strokeStyle = '#5a6078'; c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(-18, 20); c.lineTo(-9, -2); c.lineTo(0, 20); c.lineTo(9, -2); c.lineTo(18, 20); c.closePath();
    c.fill(); c.stroke();
    c.restore();
  }
  A.spike = spike;
  // the still level: drawn once per level (and again after a resize)
  A.bake = function (c, def) {
    var p = SL.parse(def), wd = world(def), wi = def.world;
    sky(c, wd, wi);
    for (var r = 0; r < ROWS; r++) for (var cc = 0; cc < COLS; cc++) {
      var t = p.tiles[r * COLS + cc], x = cc * T, y = r * T;
      var above = r > 0 ? p.tiles[(r - 1) * COLS + cc] : 0, topOpen = !(above === 1 || above === 2 || above === 4);
      if (t === 1 || t === 2) ground(c, x, y, wd, topOpen, wi);   // fake ground looks just like ground
      else if (t === 4) ice(c, x, y, topOpen);
      else if (t === 3) oneway(c, x, y, wd);
    }
    p.spikes.forEach(function (s) { spike(c, s.c * T, s.r * T, s.dir); });
  };

  /* ------------------------------------------------------------ the moving parts */
  function groupCell(c, g, x, y, wd, wi) {
    if (g.kind === 'spike') return spike(c, x, y, g.dir, '#ffd0dc');
    if (g.kind === 'spring') return springAt(c, x, y, 0);
    if (g.kind === 'oneway') return oneway(c, x, y, wd);
    if (g.kind === 'ice') return ice(c, x, y, true);
    ground(c, x, y, wd, true, wi);
  }
  function springAt(c, x, y, squash) {
    var h = 14 - squash * 6;
    c.fillStyle = '#5a6078'; c.fillRect(x + 6, y + T - 4, T - 12, 4);
    c.strokeStyle = '#ffb627'; c.lineWidth = 4;
    c.beginPath();
    for (var k = 0; k <= 3; k++) c.lineTo(x + (k % 2 ? 12 : 28), y + T - 4 - k * h / 3);
    c.stroke();
    c.fillStyle = '#ff5d73'; rr(c, x + 4, y + T - 8 - h, T - 8, 7, 3); c.fill();
  }
  function cracks(c, x, y) {
    c.strokeStyle = '#2a1608'; c.lineWidth = 2.5; c.globalAlpha = 0.75;
    c.beginPath(); c.moveTo(x + 6, y + 4); c.lineTo(x + 16, y + 16); c.lineTo(x + 12, y + 26); c.lineTo(x + 22, y + 36);
    c.moveTo(x + 16, y + 16); c.lineTo(x + 30, y + 12); c.stroke();
    c.globalAlpha = 1;
  }
  function dashed(c, x, y, col) {
    c.save(); c.setLineDash([6, 5]); c.strokeStyle = col || '#ff3355'; c.lineWidth = 3;
    c.strokeRect(x + 3, y + 3, T - 6, T - 6); c.restore();
  }
  function warn(c, x, y, t) {
    c.save(); c.globalAlpha = 0.65 + 0.35 * M.sin(t * 6);
    c.fillStyle = '#ff3355'; c.font = '900 22px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('!', x + T / 2, y + T / 2 + 4); c.restore();
  }
  // which groups a seen trick drops, shows or moves: those get a mark from then on
  function marks(w) {
    var m = {};
    (w.def.tricks || []).forEach(function (tr, i) {
      if (!w.seen[i]) return;
      (tr.act || []).forEach(function (a) { if (a[0] === 'fall' || a[0] === 'show' || a[0] === 'move') String(a[1]).split('').forEach(function (id) { m[id] = a[0]; }); });
    });
    return m;
  }
  A.door = function (c, x, y, t, fake, bite) {
    c.save();
    c.fillStyle = '#00000030'; rr(c, x - 2, y + 4, T + 4, 2 * T - 2, 10); c.fill();
    c.fillStyle = '#8a4f24'; rr(c, x - 2, y, T + 4, 2 * T, 10); c.fill();
    c.fillStyle = fake && bite ? '#a43a4a' : '#ffcf4d'; rr(c, x + 3, y + 5, T - 6, 2 * T - 5, 7); c.fill();
    c.fillStyle = '#ffffff55'; c.fillRect(x + 8, y + 10, 5, 2 * T - 20);
    c.fillStyle = '#8a4f24'; c.beginPath(); c.arc(x + T - 11, y + T + 4, 4, 0, 7); c.fill();
    if (fake && bite) {   // a fake door, found out: it has teeth
      c.fillStyle = '#fff';
      for (var k = 0; k < 4; k++) { c.beginPath(); c.moveTo(x + 4 + k * 8, y + 30); c.lineTo(x + 8 + k * 8, y + 42); c.lineTo(x + 12 + k * 8, y + 30); c.fill(); }
      c.fillStyle = '#111'; c.beginPath(); c.arc(x + 13, y + 20, 3.5, 0, 7); c.arc(x + 27, y + 20, 3.5, 0, 7); c.fill();
    } else if (!fake) {
      c.globalAlpha = 0.5 + 0.3 * M.sin(t * 4);
      c.fillStyle = '#fff'; c.font = '700 18px sans-serif'; c.textAlign = 'center'; c.fillText('★', x + T / 2, y + 30);
    }
    c.restore();
  };
  function flag(c, x, y, up, wd) {
    c.fillStyle = '#5a6078'; c.fillRect(x + 17, y - T + 6, 5, 2 * T - 6);
    c.fillStyle = up ? '#ffd84d' : '#ffffffaa';
    var fy = up ? y - T + 8 : y + 4;
    c.beginPath(); c.moveTo(x + 22, fy); c.lineTo(x + 40, fy + 9); c.lineTo(x + 22, fy + 18); c.fill();
  }
  function button(c, x, y, pressed, t) {
    c.fillStyle = '#5a6078'; rr(c, x + 4, y + T - 8, T - 8, 8, 3); c.fill();
    c.fillStyle = pressed ? '#3fbf62' : '#ff3355';
    var h = pressed ? 4 : 10 + M.sin(t * 5);
    rr(c, x + 9, y + T - 8 - h, T - 18, h + 2, 4); c.fill();
    if (!pressed) { c.fillStyle = '#fff'; c.font = '700 15px sans-serif'; c.textAlign = 'center'; c.fillText('🪣', x + T / 2, y + T - 22); }
  }

  /* ------------------------------------------------------------ the troll */
  // mood: idle | laugh | angry | wet | sad
  A.troll = function (c, x, y, mood, t, opts) {
    opts = opts || {};
    c.save(); c.translate(x, y);
    var bob = mood === 'laugh' ? M.sin(t * 30) * 3 : M.sin(t * 2.5) * 2;
    if (!opts.bare) { c.fillStyle = '#ffffffcc'; cloud(c, -46, 10, 0.55); }
    c.translate(0, bob);
    // legs swinging over the cloud
    c.strokeStyle = '#3c8a3a'; c.lineWidth = 6; c.lineCap = 'round';
    var sw = M.sin(t * 4) * 6;
    c.beginPath(); c.moveTo(-8, -6); c.lineTo(-10 + sw, 10); c.moveTo(8, -6); c.lineTo(10 - sw, 10); c.stroke();
    // body and head
    c.fillStyle = mood === 'angry' ? '#e0574a' : '#5fc05a';
    c.beginPath(); c.ellipse(0, -22, 22, 20, 0, 0, 7); c.fill();
    c.beginPath(); c.ellipse(0, -50, 24, 21, 0, 0, 7); c.fill();
    // ears
    c.beginPath(); c.moveTo(-20, -56); c.lineTo(-38, -66); c.lineTo(-18, -46); c.moveTo(20, -56); c.lineTo(38, -66); c.lineTo(18, -46); c.fill();
    // hat
    c.fillStyle = '#7a3cff'; c.beginPath(); c.moveTo(-16, -66); c.lineTo(4, -98); c.lineTo(16, -66); c.fill();
    c.fillStyle = '#ffd84d'; c.beginPath(); c.arc(4, -98, 5, 0, 7); c.fill();
    // face
    c.fillStyle = '#fff'; c.beginPath(); c.arc(-9, -54, 7, 0, 7); c.arc(9, -54, 7, 0, 7); c.fill();
    c.fillStyle = '#222';
    var look = opts.look || 0;
    c.beginPath(); c.arc(-9 + look * 2.5, -53, 3.2, 0, 7); c.arc(9 + look * 2.5, -53, 3.2, 0, 7); c.fill();
    c.strokeStyle = '#222'; c.lineWidth = 3;
    if (mood === 'angry') { c.beginPath(); c.moveTo(-16, -64); c.lineTo(-4, -60); c.moveTo(16, -64); c.lineTo(4, -60); c.stroke(); }
    if (mood === 'laugh') {
      c.fillStyle = '#7a1f2b'; c.beginPath(); c.ellipse(0, -40, 11, 8, 0, 0, M.PI); c.fill();
      c.fillStyle = '#fff'; c.fillRect(-8, -40, 16, 3);
    } else if (mood === 'angry' || mood === 'sad' || mood === 'wet') {
      c.beginPath(); c.arc(0, -34, 8, M.PI + 0.4, -0.4); c.stroke();
    } else {
      c.beginPath(); c.arc(2, -44, 9, 0.2, M.PI - 0.6); c.stroke();   // a sly grin
    }
    if (mood === 'wet') {
      c.fillStyle = '#4dd2ff';
      for (var k = 0; k < 6; k++) { var dx = -24 + k * 10, dy = -80 + ((t * 120 + k * 23) % 90); c.beginPath(); c.ellipse(dx, dy, 3, 5, 0, 0, 7); c.fill(); }
      c.fillStyle = '#8a8fa8'; rr(c, -18, -118, 36, 22, 5); c.fill();   // the bucket on his head
    }
    c.restore();
  };

  /* ------------------------------------------------------------ the hero */
  var SKIN = {
    blob: { body: '#ff8a3d' }, party: { body: '#ff5d9e' }, shades: { body: '#4dd2ff' }, cat: { body: '#ffb84d' },
    ninja: { body: '#3b3f58' }, crown: { body: '#a77bff' }, alien: { body: '#7ee05a' }, astro: { body: '#ffffff' }, gold: { body: '#ffd84d' }
  };
  // h: { x, y (top-left of the 26 x 34 box), face, vx, vy, ground, t, skin, dead }
  A.hero = function (c, h) {
    var sk = SKIN[h.skin] || SKIN.blob, PW = SL.PW, PH = SL.PH;
    var sq = h.ground ? 1 + M.min(0.08, M.abs(h.vx) / 4000) : 1 - M.max(-0.12, M.min(0.12, h.vy / 6000));
    c.save();
    c.translate(h.x + PW / 2, h.y + PH);
    c.scale(1 / sq, sq);
    if (h.dead) c.rotate(M.sin(h.t * 40) * 0.3);
    var run = h.ground && M.abs(h.vx) > 20 ? M.sin(h.t * 18) : 0;
    c.fillStyle = '#00000030'; c.beginPath(); c.ellipse(0, -1, 14, 3, 0, 0, 7); c.fill();
    c.fillStyle = sk.body; c.strokeStyle = '#00000040'; c.lineWidth = 2;
    // feet
    c.beginPath(); c.ellipse(-6 + run * 3, -3, 6, 4, 0, 0, 7); c.ellipse(6 - run * 3, -3, 6, 4, 0, 0, 7); c.fill();
    // body
    rr(c, -14, -PH, 28, PH - 3, 13); c.fill(); c.stroke();
    c.fillStyle = '#ffffff40'; c.beginPath(); c.ellipse(-6, -PH + 9, 5, 7, -0.4, 0, 7); c.fill();
    if (h.skin === 'astro') { c.strokeStyle = '#9fd8ff'; c.lineWidth = 3; rr(c, -11, -PH + 4, 22, 16, 7); c.stroke(); }
    if (h.skin === 'ninja') { c.fillStyle = '#e0574a'; c.fillRect(-14, -PH + 9, 28, 6); c.fillRect(h.face > 0 ? -20 : 14, -PH + 9, 6, 3); }
    // eyes
    var ex = h.face * 3;
    if (h.dead) {
      c.strokeStyle = '#222'; c.lineWidth = 2.5;
      [-6, 6].forEach(function (e) { c.beginPath(); c.moveTo(e - 3 + ex, -PH + 9); c.lineTo(e + 3 + ex, -PH + 15); c.moveTo(e + 3 + ex, -PH + 9); c.lineTo(e - 3 + ex, -PH + 15); c.stroke(); });
    } else if (h.skin === 'shades') {
      c.fillStyle = '#111'; rr(c, -12 + ex, -PH + 8, 24, 8, 3); c.fill();
    } else {
      c.fillStyle = '#fff'; c.beginPath(); c.arc(-5 + ex, -PH + 12, 5, 0, 7); c.arc(5 + ex, -PH + 12, 5, 0, 7); c.fill();
      c.fillStyle = '#222'; c.beginPath(); c.arc(-5 + ex + h.face * 1.5, -PH + 12, 2.4, 0, 7); c.arc(5 + ex + h.face * 1.5, -PH + 12, 2.4, 0, 7); c.fill();
    }
    // mouth
    c.strokeStyle = '#222'; c.lineWidth = 2;
    c.beginPath(); if (h.dead) c.arc(ex, -PH + 24, 4, M.PI, 0); else c.arc(ex, -PH + 19, 4, 0.2, M.PI - 0.2); c.stroke();
    // hats and extras
    if (h.skin === 'party') { c.fillStyle = '#ffd84d'; c.beginPath(); c.moveTo(-8, -PH + 1); c.lineTo(0, -PH - 16); c.lineTo(8, -PH + 1); c.fill(); }
    if (h.skin === 'crown' || h.skin === 'gold') { c.fillStyle = h.skin === 'gold' ? '#fff3b0' : '#ffd84d'; c.beginPath(); c.moveTo(-10, -PH + 2); c.lineTo(-10, -PH - 8); c.lineTo(-5, -PH - 3); c.lineTo(0, -PH - 10); c.lineTo(5, -PH - 3); c.lineTo(10, -PH - 8); c.lineTo(10, -PH + 2); c.fill(); }
    if (h.skin === 'cat') { c.fillStyle = sk.body; c.beginPath(); c.moveTo(-13, -PH + 6); c.lineTo(-10, -PH - 8); c.lineTo(-3, -PH + 2); c.moveTo(13, -PH + 6); c.lineTo(10, -PH - 8); c.lineTo(3, -PH + 2); c.fill(); }
    if (h.skin === 'alien') { c.strokeStyle = '#3c8a3a'; c.lineWidth = 2; c.beginPath(); c.moveTo(-4, -PH); c.lineTo(-8, -PH - 10); c.moveTo(4, -PH); c.lineTo(8, -PH - 10); c.stroke(); c.fillStyle = '#ffd84d'; c.beginPath(); c.arc(-8, -PH - 11, 3, 0, 7); c.arc(8, -PH - 11, 3, 0, 7); c.fill(); }
    c.restore();
  };

  /* ------------------------------------------------------------ a whole frame */
  // o: { t, skin, peek (the glasses show every trick), troll: { mood }, hideHero }
  A.frame = function (c, w, o) {
    var def = w.def, p = w.p, wd = world(def), wi = def.world, t = o.t, i, j;
    var mk = marks(w);
    // fake ground found out (or seen through the glasses)
    for (i = 0; i < p.tiles.length; i++) if (p.tiles[i] === 2 && (w.floorSeen[i] || o.peek)) {
      var fx = (i % COLS) * T, fy = M.floor(i / COLS) * T;
      c.fillStyle = '#00000055'; c.fillRect(fx, fy, T, T); dashed(c, fx, fy, '#ffd84d');
    }
    // groups
    w.groups.forEach(function (g) {
      if (g.gone) return;
      var vis = g.on && (!g.ghost || o.peek);
      var jit = g.drop && g.shake > 0 ? M.sin(t * 90) * 2.5 : 0;
      g.cells.forEach(function (cell) {
        var x = cell[0] * T + g.ox + jit, y = cell[1] * T + g.oy;
        if (vis) {
          c.save();
          if (g.ghost || (g.o.ghost && w.revealed[g.id])) c.globalAlpha = g.ghost ? 0.45 : 0.8;
          if (g.pop < 1 && g.kind === 'spike') { c.translate(x + T / 2, y + T); c.scale(1, g.pop); c.translate(-x - T / 2, -y - T); }
          groupCell(c, g, x, y, wd, wi);
          c.restore();
          if (mk[g.id] === 'fall' || (o.peek && willFall(def, g.id))) cracks(c, x, y);
          if (g.o.ghost && w.revealed[g.id]) { c.fillStyle = '#ffffffaa'; c.fillRect(x + 6, y + 6, 4, 4); c.fillRect(x + 28, y + 24, 3, 3); }
        } else if (!g.on && (mk[g.id] === 'show' || o.peek)) {
          dashed(c, x, y); warn(c, x, y, t);
        } else if (g.ghost && o.peek) dashed(c, x, y, '#ffffff');
      });
    });
    // springs
    p.springs.forEach(function (s) { springAt(c, s.c * T, s.r * T, 0); });
    // flags and the button
    p.flags.forEach(function (f, k) { flag(c, f.c * T, f.r * T, k <= w.cp, wd); });
    if (p.button) button(c, p.button.c * T, p.button.r * T, w.pranked, t);
    // fake doors (teeth once one bit you, or through the glasses) and the real one
    p.fakes.forEach(function (f, k) { A.door(c, f.c * T, (f.r - 1) * T, t, true, w.fakeSeen[k] || o.peek); });
    A.door(c, w.door.x, w.door.y, t, false, false);
    // where a seen trick will send the door
    if (o.peek) (def.tricks || []).forEach(function (tr) {
      (tr.act || []).forEach(function (a) {
        if (a[0] !== 'door') return;
        c.save(); c.globalAlpha = 0.35; c.setLineDash([6, 6]); c.strokeStyle = '#ffd84d'; c.lineWidth = 3;
        c.strokeRect(a[1] * T, (a[2] - 1) * T, T, 2 * T); c.restore();
      });
    });
    // the troll on his perch, looking at the hero
    if (def.troll) {
      var tx = def.troll[0] * T + T / 2, ty = def.troll[1] * T + T;
      A.troll(c, tx, ty, o.troll ? o.troll.mood : 'idle', t, { look: M.sign(w.pl.x - tx) });
    }
    // the hero (gone through the door once a level is won)
    if (!o.hideHero) A.hero(c, { x: w.pl.x, y: w.pl.y, face: w.pl.face, vx: w.pl.vx, vy: w.pl.vy, ground: w.pl.ground, t: t, skin: o.skin, dead: w.phase === 'dead' });
    if (o.peek) {
      c.save(); c.fillStyle = '#7a3cff22'; c.fillRect(0, 0, W, H);
      c.strokeStyle = '#7a3cff'; c.lineWidth = 10; c.strokeRect(5, 5, W - 10, H - 10); c.restore();
    }
  };
  function willFall(def, id) {
    return (def.tricks || []).some(function (tr) { return (tr.act || []).some(function (a) { return a[0] === 'fall' && String(a[1]).indexOf(id) >= 0; }); });
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);

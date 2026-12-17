/*
 * المراحل الماكرة — the drawing (Canvas 2D, 1280 x 720 logical px): five world looks, the
 * tiles baked once per level, the moving parts each frame, the hero and its outfits, the
 * cheeky door, speech bubbles, and the marks that a trick already seen leaves behind.
 */
(function () {
  'use strict';
  var SL = window.SL, T = SL.T, W = SL.W, H = SL.H, TAU = Math.PI * 2;
  var INK = '#1c1a3a';
  var THEMES = {
    garden: { sky: ['#7cc8ff', '#d8f3ff'], far: '#9edc86', far2: '#7cc86a', top: '#5fd35a', top2: '#8be26f', body: '#b9774a', body2: '#a0623a', plank: '#d9944f', spike: '#e9eef7', text: INK },
    candy: { sky: ['#ffb8dc', '#fff0f8'], far: '#ffa3cf', far2: '#ff8cc2', top: '#fff7fb', top2: '#ffd6ea', body: '#a8643c', body2: '#93522e', plank: '#ff6fb5', spike: '#f6f6ff', text: INK },
    cave: { sky: ['#1e1440', '#4a2f7c'], far: '#35235f', far2: '#2a1b4e', top: '#a98cff', top2: '#c9b6ff', body: '#4f3e86', body2: '#45357a', plank: '#7fe7ff', spike: '#c9f3ff', text: '#ffffff' },
    factory: { sky: ['#ffcf96', '#fff1dc'], far: '#d1bea6', far2: '#bba68d', top: '#ffb547', top2: '#ffd27a', body: '#8c94a3', body2: '#7b8393', plank: '#ffcf4a', spike: '#eef2f8', text: INK },
    moon: { sky: ['#081233', '#22336e'], far: '#2b3b6e', far2: '#1f2c57', top: '#d7dded', top2: '#f0f3fa', body: '#8b94ad', body2: '#7c859f', plank: '#4dc3ff', spike: '#e8f1ff', text: '#ffffff' }
  };
  var A = { THEMES: THEMES, INK: INK };
  A.theme = function (lv) { return THEMES[SL.WORLDS[lv.world].theme] || THEMES.garden; };

  function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, r); }
  function hash(x, y) { var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return h - Math.floor(h); }
  A.rr = rr;

  /* ------------------------------------------------------------ the sky and far scenery */
  function sky(c, th, theme) {
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.sky[0]); g.addColorStop(1, th.sky[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    var i, x, y;
    if (theme === 'garden') {
      c.fillStyle = '#ffffffcc';
      [[180, 110, 1], [560, 70, 0.8], [930, 130, 1.1], [1160, 60, 0.7]].forEach(function (k) { cloud(c, k[0], k[1], k[2]); });
      hills(c, th.far, 470, 90, 0.004, 1); hills(c, th.far2, 520, 70, 0.006, 2);
    } else if (theme === 'candy') {
      c.fillStyle = '#ffffffb0';
      [[240, 90, 0.9], [760, 120, 1], [1100, 70, 0.8]].forEach(function (k) { cloud(c, k[0], k[1], k[2]); });
      for (i = 0; i < 7; i++) lolly(c, 90 + i * 190, 430 + (i % 2) * 40, 26 + (i % 3) * 6, ['#ff6fb5', '#ffd23f', '#7fd0ff', '#9be15d'][i % 4]);
      hills(c, th.far, 540, 50, 0.005, 3);
    } else if (theme === 'cave') {
      for (i = 0; i < 40; i++) { x = hash(i, 1) * W; y = hash(i, 2) * H * 0.9; c.fillStyle = 'rgba(201,182,255,' + (0.15 + hash(i, 3) * 0.35) + ')'; c.beginPath(); c.arc(x, y, 1 + hash(i, 4) * 2.2, 0, TAU); c.fill(); }
      c.fillStyle = th.far;
      for (i = 0; i < 14; i++) { x = i * 96 + hash(i, 5) * 40; var hh = 60 + hash(i, 6) * 120; c.beginPath(); c.moveTo(x - 30, 0); c.lineTo(x + 30, 0); c.lineTo(x, hh); c.closePath(); c.fill(); }
      for (i = 0; i < 9; i++) crystal(c, 60 + i * 150 + hash(i, 7) * 50, 560 - hash(i, 8) * 40, 18 + hash(i, 9) * 16, '#8f6bff55');
      hills(c, th.far2, 600, 40, 0.007, 4);
    } else if (theme === 'factory') {
      for (i = 0; i < 6; i++) gear(c, 110 + i * 220, 200 + (i % 2) * 140, 50 + (i % 3) * 18, th.far, i * 0.4);
      c.fillStyle = th.far2; c.fillRect(0, 470, W, 250);
      c.fillStyle = '#ffffff22'; for (i = 0; i < 16; i++) c.fillRect(i * 84, 470, 6, 250);
    } else if (theme === 'moon') {
      for (i = 0; i < 90; i++) { x = hash(i, 11) * W; y = hash(i, 12) * H; c.fillStyle = 'rgba(255,255,255,' + (0.25 + hash(i, 13) * 0.75) + ')'; c.fillRect(x, y, 1.5 + hash(i, 14) * 1.5, 1.5 + hash(i, 14) * 1.5); }
      // the Earth, far away
      c.fillStyle = '#3f8cff'; c.beginPath(); c.arc(1110, 120, 48, 0, TAU); c.fill();
      c.fillStyle = '#5fd35a'; c.beginPath(); c.ellipse(1095, 108, 18, 12, 0.5, 0, TAU); c.fill(); c.beginPath(); c.ellipse(1128, 140, 14, 9, -0.3, 0, TAU); c.fill();
      c.strokeStyle = '#ffffff55'; c.lineWidth = 3; c.beginPath(); c.arc(1110, 120, 52, 0, TAU); c.stroke();
      hills(c, th.far, 600, 50, 0.005, 5);
    }
  }
  function cloud(c, x, y, s) { c.beginPath(); c.arc(x, y, 26 * s, 0, TAU); c.arc(x + 30 * s, y - 12 * s, 32 * s, 0, TAU); c.arc(x + 64 * s, y, 24 * s, 0, TAU); c.rect(x, y - 4 * s, 64 * s, 28 * s); c.fill(); }
  function hills(c, col, base, amp, freq, seed) {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
    for (var x = 0; x <= W; x += 16) c.lineTo(x, base - amp * (0.6 + 0.4 * Math.sin(x * freq + seed) * Math.sin(x * freq * 0.37 + seed * 2)));
    c.lineTo(W, H); c.closePath(); c.fill();
  }
  function lolly(c, x, y, r, col) {
    c.fillStyle = '#ffffff99'; c.fillRect(x - 3, y, 6, 140);
    c.fillStyle = col; c.globalAlpha = 0.55; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.strokeStyle = '#ffffff'; c.lineWidth = 4; c.beginPath(); c.arc(x, y, r * 0.55, 0.3, 5.6); c.stroke(); c.globalAlpha = 1;
  }
  function crystal(c, x, y, s, col) { c.fillStyle = col; c.beginPath(); c.moveTo(x, y - s * 2.4); c.lineTo(x + s, y - s * 0.6); c.lineTo(x + s * 0.6, y); c.lineTo(x - s * 0.6, y); c.lineTo(x - s, y - s * 0.6); c.closePath(); c.fill(); }
  function gear(c, x, y, r, col, a) {
    c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = col;
    c.beginPath();
    for (var i = 0; i < 20; i++) { var ang = i / 20 * TAU, rad = i % 2 ? r : r * 1.18; c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad); }
    c.closePath(); c.fill();
    c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(0, 0, r * 0.38, 0, TAU); c.fill();
    c.restore();
  }

  /* ------------------------------------------------------------ tiles */
  // One ground tile; `open` says which sides face air: drawn with an outline there and a
  // grassy (frosted, crystal...) top when the tile above is open.
  function ground(c, x, y, th, up, down, left, right, kx, ky) {
    c.fillStyle = th.body; c.fillRect(x, y, T, T);
    c.fillStyle = th.body2;
    if (hash(kx, ky) > 0.45) c.fillRect(x + 8 + hash(ky, kx) * 16, y + 14 + hash(kx + 3, ky) * 14, 8, 6);
    if (hash(kx + 7, ky) > 0.6) c.fillRect(x + 4 + hash(kx, ky + 5) * 24, y + 6 + hash(kx + 1, ky + 2) * 24, 5, 5);
    if (up) {
      c.fillStyle = th.top; c.fillRect(x, y, T, 11);
      c.beginPath(); for (var i = 0; i < 4; i++) c.arc(x + 5 + i * 10, y + 11, 5, 0, Math.PI); c.fill();
      c.fillStyle = th.top2; c.fillRect(x, y + 2, T, 3);
    }
    c.strokeStyle = INK; c.lineWidth = 3; c.lineCap = 'round';
    c.beginPath();
    if (up) { c.moveTo(x, y + 1.5); c.lineTo(x + T, y + 1.5); }
    if (down) { c.moveTo(x, y + T - 1.5); c.lineTo(x + T, y + T - 1.5); }
    if (left) { c.moveTo(x + 1.5, y); c.lineTo(x + 1.5, y + T); }
    if (right) { c.moveTo(x + T - 1.5, y); c.lineTo(x + T - 1.5, y + T); }
    c.stroke();
  }
  A.ground = ground;
  function spike(c, x, y, dir, th) {
    c.save(); c.translate(x + T / 2, y + T / 2);
    c.rotate(dir === '^' ? 0 : dir === 'v' ? Math.PI : dir === '<' ? -Math.PI / 2 : Math.PI / 2);
    c.fillStyle = th.spike; c.strokeStyle = INK; c.lineWidth = 2.5; c.lineJoin = 'round';
    for (var k = 0; k < 2; k++) {
      var bx = -T / 2 + 2 + k * 18;
      c.beginPath(); c.moveTo(bx, T / 2); c.lineTo(bx + 9, -2); c.lineTo(bx + 18, T / 2); c.closePath(); c.fill(); c.stroke();
      c.strokeStyle = '#ffffffaa'; c.lineWidth = 2; c.beginPath(); c.moveTo(bx + 7, 6); c.lineTo(bx + 9, 1); c.stroke();
      c.strokeStyle = INK; c.lineWidth = 2.5;
    }
    c.restore();
  }
  A.spike = spike;
  function plank(c, x, y, th) {
    c.fillStyle = th.plank; rr(c, x + 1, y + 1, T - 2, 12, 5); c.fill();
    c.fillStyle = '#ffffff66'; c.fillRect(x + 6, y + 3, T - 12, 3);
    c.strokeStyle = INK; c.lineWidth = 2.5; rr(c, x + 1, y + 1, T - 2, 12, 5); c.stroke();
  }
  A.plank = plank;

  // Everything that never moves, drawn once per level (the fake ground looks just like ground).
  A.bake = function (c, st) {
    var lv = st.def, th = A.theme(lv), p = st.p, theme = SL.WORLDS[lv.world].theme;
    sky(c, th, theme);
    var solid = function (x, y) { var t = SL.tileAt(st, x, y); return x < 0 || x >= SL.COLS || y >= SL.ROWS ? true : t === 1 || t === 2; };
    for (var y = 0; y < SL.ROWS; y++) for (var x = 0; x < SL.COLS; x++) {
      var t = p.tiles[y * SL.COLS + x];
      if (t === 1 || t === 2) ground(c, x * T, y * T, th, y > 0 && !solid(x, y - 1), !solid(x, y + 1), !solid(x - 1, y), !solid(x + 1, y), x, y);
      else if (t === 3) plank(c, x * T, y * T, th);
      else if (typeof t === 'string') spike(c, x * T, y * T, t, th);
    }
  };

  /* ------------------------------------------------------------ marks of tricks already seen */
  // For each group: which tricks touch it (fall, show, move...), so a seen trick can be marked.
  A.marks = function (lv) {
    if (lv._marks) return lv._marks;
    var m = {};
    (lv.tricks || []).forEach(function (tr, i) {
      ['fall', 'show', 'hide'].forEach(function (k) { if (typeof tr[k] === 'string') tr[k].split('').forEach(function (id) { (m[id] = m[id] || []).push({ k: k, i: i }); }); });
      ['move', 'place'].forEach(function (k) {
        if (!tr[k]) return;
        (typeof tr[k][0] === 'string' ? [tr[k]] : tr[k]).forEach(function (q) { (m[q[0]] = m[q[0]] || []).push({ k: 'move', i: i }); });
      });
    });
    lv._marks = m;
    return m;
  };
  function seenKind(st, g) {
    var list = A.marks(st.def)[g.id] || [];
    for (var i = 0; i < list.length; i++) if (st.seen['t' + list[i].i] || st.seen[g.id]) return list[i].k;
    return null;
  }
  function dashed(c, x, y, w, h, col) {
    c.save(); c.setLineDash([6, 6]); c.strokeStyle = col; c.lineWidth = 3; rr(c, x + 3, y + 3, w - 6, h - 6, 6); c.stroke(); c.restore();
  }

  /* ------------------------------------------------------------ the moving parts */
  A.groups = function (c, st, t, th) {
    for (var i = 0; i < st.groups.length; i++) {
      var g = st.groups[i];
      if (g.gone) continue;
      var sx = g.shakeT > 0 ? Math.sin(t * 90 + i) * 2.5 : 0, k, tx, ty;
      var seen = seenKind(st, g);
      if (g.hidden || (g.ghost && !g.revealed)) {
        // not there (yet): what a seen trick gives away
        if (!seen && !(g.ghost && st.seen[g.id])) continue;
        for (k = 0; k < g.tiles.length; k++) {
          tx = g.tiles[k][0] * T + g.ox; ty = g.tiles[k][1] * T + g.oy;
          if (g.kind === 'spike') tips(c, tx, ty, g.dir, th);
          else if (g.kind === 'saw') { c.fillStyle = '#00000033'; c.beginPath(); c.ellipse(tx + T / 2, ty + T - 3, 14, 4, 0, 0, TAU); c.fill(); }
          else dashed(c, tx, ty, T, g.kind === 'oneway' ? 16 : T, th.text === '#ffffff' ? '#ffffffaa' : '#1c1a3a88');
        }
        continue;
      }
      for (k = 0; k < g.tiles.length; k++) {
        tx = g.tiles[k][0] * T + g.ox + sx; ty = g.tiles[k][1] * T + g.oy;
        if (g.kind === 'spike') spike(c, tx, ty, g.dir, th);
        else if (g.kind === 'saw') saw(c, tx + T / 2, ty + T / 2, t * 9 + i);
        else if (g.kind === 'oneway') plank(c, tx, ty, th);
        else if (g.kind === 'spring') spring(c, tx, ty, 0, th);
        else {
          var gx = g.tiles[k][0], gy = g.tiles[k][1];
          ground(c, tx, ty, th, !inGroup(g, gx, gy - 1), !inGroup(g, gx, gy + 1), !inGroup(g, gx - 1, gy), !inGroup(g, gx + 1, gy), gx, gy);
          if (seen === 'fall' || (seen === 'move' && g.fall < 0)) cracks(c, tx, ty, gx, gy);
        }
      }
      // a block that shakes is about to go: a warning mark above it
      if (g.shakeT > 0 && g.kind !== 'spike') { c.fillStyle = '#ff4b4b'; c.font = '700 26px Fredoka, sans-serif'; c.textAlign = 'center'; c.fillText('!', g.bx + g.ox + g.bw / 2, g.by + g.oy - 8); }
    }
  };
  function inGroup(g, x, y) { for (var i = 0; i < g.tiles.length; i++) if (g.tiles[i][0] === x && g.tiles[i][1] === y) return true; return false; }
  function cracks(c, x, y, kx, ky) {
    c.strokeStyle = INK; c.lineWidth = 2; c.lineCap = 'round';
    var a = hash(kx, ky);
    c.beginPath(); c.moveTo(x + 8 + a * 10, y + 4); c.lineTo(x + 16 + a * 6, y + 16); c.lineTo(x + 10 + a * 8, y + 24); c.lineTo(x + 20, y + 36);
    c.moveTo(x + 16 + a * 6, y + 16); c.lineTo(x + 30, y + 20); c.stroke();
  }
  function tips(c, x, y, dir, th) {
    c.save(); c.translate(x + T / 2, y + T / 2);
    c.rotate(dir === '^' ? 0 : dir === 'v' ? Math.PI : dir === '<' ? -Math.PI / 2 : Math.PI / 2);
    c.fillStyle = th.spike; c.strokeStyle = INK; c.lineWidth = 2;
    for (var k = 0; k < 2; k++) { var bx = -T / 2 + 2 + k * 18; c.beginPath(); c.moveTo(bx + 3, T / 2); c.lineTo(bx + 9, T / 2 - 7); c.lineTo(bx + 15, T / 2); c.closePath(); c.fill(); c.stroke(); }
    c.restore();
  }
  function saw(c, x, y, a) {
    c.save(); c.translate(x, y); c.rotate(a);
    c.fillStyle = '#dfe5ee'; c.strokeStyle = INK; c.lineWidth = 2.5;
    c.beginPath();
    for (var i = 0; i < 16; i++) { var ang = i / 16 * TAU, rad = i % 2 ? 14 : 20; c.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad); }
    c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#ff5d5d'; c.beginPath(); c.arc(0, 0, 6, 0, TAU); c.fill(); c.stroke();
    c.restore();
  }
  A.saw = saw;
  function spring(c, x, y, squash, th) {
    var h = 14 - squash * 6;
    c.strokeStyle = INK; c.lineWidth = 2.5;
    c.fillStyle = '#9aa3b5'; rr(c, x + 6, y + T - 5, T - 12, 5, 2); c.fill(); c.stroke();
    c.strokeStyle = '#5b6275'; c.lineWidth = 3; c.beginPath();
    for (var i = 0; i <= 4; i++) c.lineTo(x + (i % 2 ? 26 : 14), y + T - 5 - i * (h - 4) / 4);
    c.stroke();
    c.fillStyle = '#ff5d5d'; c.strokeStyle = INK; c.lineWidth = 2.5; rr(c, x + 4, y + T - h - 7, T - 8, 7, 3); c.fill(); c.stroke();
    c.fillStyle = '#ffffff88'; c.fillRect(x + 8, y + T - h - 6, T - 20, 2);
  }
  A.spring = spring;

  A.things = function (c, st, t, th, fx) {
    var p = st.p, i;
    for (i = 0; i < p.springs.length; i++) { var sp = p.springs[i]; spring(c, sp.x - 4, sp.y - T + 14, (fx.spring[i] || 0), th); }
    for (i = 0; i < p.buttons.length; i++) {
      var b = p.buttons[i], on = st.pressed[i];
      c.fillStyle = '#9aa3b5'; c.strokeStyle = INK; c.lineWidth = 2.5; rr(c, b.x - 2, b.y + 4, b.w + 4, 6, 2); c.fill(); c.stroke();
      c.fillStyle = on ? '#5fd35a' : '#ff4b4b'; rr(c, b.x + 4, on ? b.y + 1 : b.y - 6, b.w - 8, on ? 4 : 11, 4); c.fill(); c.stroke();
    }
    for (i = 0; i < p.pads.length; i++) {
      var pd = p.pads[i], cx = pd.x + pd.w / 2, cy = pd.y + pd.h / 2, pulse = 1 + Math.sin(t * 5 + i) * 0.08;
      c.fillStyle = '#4dc3ff44'; c.beginPath(); c.arc(cx, cy, 22 * pulse, 0, TAU); c.fill();
      c.fillStyle = '#4dc3ff'; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.arc(cx, cy, 15, 0, TAU); c.fill(); c.stroke();
      // the arrow shows where you will fall
      var d = st.grav > 0 ? -1 : 1;
      c.fillStyle = '#ffffff'; c.beginPath(); c.moveTo(cx, cy + d * 10); c.lineTo(cx + 8, cy - d * 2); c.lineTo(cx + 3, cy - d * 2); c.lineTo(cx + 3, cy - d * 9); c.lineTo(cx - 3, cy - d * 9); c.lineTo(cx - 3, cy - d * 2); c.lineTo(cx - 8, cy - d * 2); c.closePath(); c.fill();
    }
    for (i = 0; i < p.flags.length; i++) flag(c, p.flags[i], st.flagsOn[i], t, SL.WORLDS[st.def.world].color, flippedAt(st, p.flags[i].cx, Math.floor(p.flags[i].y / T)));
    if (st.coinAt && !st.coin) coin(c, st.coinAt.x, st.coinAt.y + Math.sin(t * 3) * 3, t);
    for (i = 0; i < st.fakes.length; i++) {
      var f = st.fakes[i];
      if (!f.gone) door(c, f.x, f.y, { t: t, look: st.x - f.x, seen: st.seen['E' + i], flip: flippedAt(st, Math.floor(f.x / T), Math.floor(f.y / T) + 1) });
    }
  };
  // a thing hangs from the ceiling when the tile below it is open and the one above is ground
  function flippedAt(st, cx, cy) { return SL.tileAt(st, cx, cy - 1) === 1 && SL.tileAt(st, cx, cy + 1) !== 1; }
  A.flippedAt = flippedAt;
  function flag(c, f, on, t, col, flip) {
    c.save();
    if (flip) { c.translate(0, f.y * 2 + T); c.scale(1, -1); }
    var x = f.x + 12, y0 = f.y + T, y1 = f.y - 20;
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
    c.strokeStyle = '#d9dce8'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x, y0); c.lineTo(x, y1); c.stroke();
    var wave = Math.sin(t * 6) * 3, top = on ? y1 : y0 - 26;
    c.fillStyle = on ? col : '#c4c8d8'; c.strokeStyle = INK; c.lineWidth = 2.5;
    c.beginPath(); c.moveTo(x + 2, top); c.quadraticCurveTo(x + 18, top + 4 + wave, x + 30, top + 10 + wave); c.lineTo(x + 2, top + 22); c.closePath(); c.fill(); c.stroke();
    if (on) { c.fillStyle = '#fff'; c.font = '700 13px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('✓', x + 13, top + 11); }
    c.restore();
  }
  function coin(c, x, y, t) {
    var s = Math.abs(Math.cos(t * 2.4)) * 0.75 + 0.25;
    c.fillStyle = '#ffe14d44'; c.beginPath(); c.arc(x, y, 22, 0, TAU); c.fill();
    c.save(); c.translate(x, y); c.scale(s, 1);
    c.fillStyle = '#ffd23f'; c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath(); c.arc(0, 0, 15, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = '#fff6b0'; star(c, 0, 0, 8); c.fill();
    c.restore();
  }
  A.coin = coin;
  function star(c, x, y, r) {
    c.beginPath();
    for (var i = 0; i < 10; i++) { var a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    c.closePath();
  }
  A.star = star;

  /* ------------------------------------------------------------ the door (a cheeky one) */
  // o: { t, look (where the player is, dx), run (legs), talk, seen (a fake already found), flip }
  function door(c, x, y, o) {
    c.save();
    if (o.flip) { c.translate(0, y * 2 + 2 * T); c.scale(1, -1); }
    var bob = o.run ? Math.abs(Math.sin(o.t * 20)) * -4 : 0;
    y += bob;
    if (o.run) {
      c.strokeStyle = INK; c.lineWidth = 4; c.lineCap = 'round';
      var s = Math.sin(o.t * 20) * 6;
      c.beginPath(); c.moveTo(x + 12, y + 2 * T - 2); c.lineTo(x + 12 + s, y + 2 * T + 8); c.moveTo(x + 28, y + 2 * T - 2); c.lineTo(x + 28 - s, y + 2 * T + 8); c.stroke();
    }
    c.fillStyle = '#7a4a2a'; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x + 1, y + 2 * T); c.lineTo(x + 1, y + 18); c.arc(x + T / 2, y + 18, T / 2 - 1, Math.PI, 0); c.lineTo(x + T - 1, y + 2 * T); c.closePath(); c.fill(); c.stroke();
    c.fillStyle = '#b06d3e'; c.beginPath(); c.moveTo(x + 6, y + 2 * T); c.lineTo(x + 6, y + 20); c.arc(x + T / 2, y + 20, T / 2 - 6, Math.PI, 0); c.lineTo(x + T - 6, y + 2 * T); c.closePath(); c.fill();
    c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(x + T - 11, y + 50, 3.5, 0, TAU); c.fill(); c.stroke();
    if (o.seen) { c.fillStyle = '#ff4b4b'; c.font = '700 22px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('✗', x + T / 2, y + 64); }
    // a face: it watches you
    var lx = Math.max(-2.5, Math.min(2.5, (o.look || 0) / 60));
    c.fillStyle = '#fff'; c.lineWidth = 2;
    c.beginPath(); c.ellipse(x + 13, y + 22, 5.5, 6.5, 0, 0, TAU); c.fill(); c.stroke();
    c.beginPath(); c.ellipse(x + 27, y + 22, 5.5, 6.5, 0, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = INK; c.beginPath(); c.arc(x + 13 + lx, y + 23, 2.6, 0, TAU); c.arc(x + 27 + lx, y + 23, 2.6, 0, TAU); c.fill();
    c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath();
    if (o.talk) { c.fillStyle = '#4a1a2a'; c.ellipse(x + 20, y + 35, 5, 4 + Math.abs(Math.sin(o.t * 14)) * 3, 0, 0, TAU); c.fill(); }
    else { c.arc(x + 20, y + 30, 7, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); }
    c.restore();
  }
  A.door = door;
  A.doorGhost = function (c, x, y, flip, col) {
    c.save();
    if (flip) { c.translate(0, y * 2 + 2 * T); c.scale(1, -1); }
    c.setLineDash([6, 6]); c.strokeStyle = col; c.lineWidth = 3;
    c.beginPath(); c.moveTo(x + 2, y + 2 * T); c.lineTo(x + 2, y + 18); c.arc(x + T / 2, y + 18, T / 2 - 2, Math.PI, 0); c.lineTo(x + T - 2, y + 2 * T); c.stroke();
    c.restore();
  };

  /* ------------------------------------------------------------ the hero */
  var SKIN = {
    blob: { body: '#ffffff', cheek: '#ffb3c7' }, party: { body: '#ffe8a3', cheek: '#ff9fb5' },
    shades: { body: '#9fe3ff', cheek: '#ff9fb5' }, cat: { body: '#ffd9a0', cheek: '#ff9f9f' },
    ninja: { body: '#3b3b55', cheek: '#ff7a8a' }, crown: { body: '#ffffff', cheek: '#ffb3c7' },
    alien: { body: '#8dff8a', cheek: '#4fd14c' }, astro: { body: '#ffffff', cheek: '#ffb3c7' },
    gold: { body: '#ffd23f', cheek: '#ff9f5a' }
  };
  A.SKIN = SKIN;
  // h: { x, y (the hitbox), face, vx, vy, grav, ground, squash, t, dead, skin, blink, cheer }
  A.hero = function (c, h) {
    var sk = SKIN[h.skin] || SKIN.blob, cx = h.x + SL.PW / 2, by = h.y + SL.PH;
    c.save();
    if (h.grav < 0) { c.translate(0, h.y * 2 + SL.PH); c.scale(1, -1); }
    var st = Math.max(-0.22, Math.min(0.25, -h.vy * h.grav / 2600)) + (h.squash || 0);
    var sx = 1 - st * 0.6, sy = 1 + st;
    if (h.cheer) { sy *= 1 + Math.abs(Math.sin(h.t * 12)) * 0.08; }
    c.translate(cx, by); c.scale(sx, sy);
    var w = 34, hh = 38;
    // shadow-ish outline body
    c.fillStyle = sk.body; c.strokeStyle = INK; c.lineWidth = 3;
    c.beginPath(); c.moveTo(-w / 2, -6); c.quadraticCurveTo(-w / 2, -hh, 0, -hh); c.quadraticCurveTo(w / 2, -hh, w / 2, -6); c.quadraticCurveTo(w / 2, 0, w / 2 - 6, 0); c.lineTo(-w / 2 + 6, 0); c.quadraticCurveTo(-w / 2, 0, -w / 2, -6); c.closePath();
    c.fill(); c.stroke();
    if (h.skin === 'gold') { c.fillStyle = '#ffffffaa'; c.beginPath(); c.ellipse(-7, -hh + 9, 5, 3, -0.5, 0, TAU); c.fill(); }
    // feet
    var step = h.ground && Math.abs(h.vx) > 30 ? Math.sin(h.t * 22) * 3 : 0;
    c.fillStyle = INK; c.beginPath(); c.ellipse(-8 + step, 0, 6, 3.5, 0, 0, TAU); c.ellipse(8 - step, 0, 6, 3.5, 0, 0, TAU); c.fill();
    // face
    var f = h.face || 1, ex = f * 4, ey = -24;
    if (h.dead) {
      c.strokeStyle = INK; c.lineWidth = 3;
      [[-7, ey], [7, ey]].forEach(function (e) { c.beginPath(); c.moveTo(e[0] + ex - 4, e[1] - 4); c.lineTo(e[0] + ex + 4, e[1] + 4); c.moveTo(e[0] + ex + 4, e[1] - 4); c.lineTo(e[0] + ex - 4, e[1] + 4); c.stroke(); });
    } else if (h.blink) {
      c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(-11 + ex, ey); c.lineTo(-3 + ex, ey); c.moveTo(3 + ex, ey); c.lineTo(11 + ex, ey); c.stroke();
    } else {
      c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 2;
      c.beginPath(); c.ellipse(-7 + ex, ey, 5.5, 7, 0, 0, TAU); c.fill(); c.stroke();
      c.beginPath(); c.ellipse(7 + ex, ey, 5.5, 7, 0, 0, TAU); c.fill(); c.stroke();
      var py = h.ground ? 1 : (h.vy * h.grav < 0 ? -2 : 2);
      c.fillStyle = INK; c.beginPath(); c.arc(-7 + ex + f * 2, ey + py, 2.8, 0, TAU); c.arc(7 + ex + f * 2, ey + py, 2.8, 0, TAU); c.fill();
    }
    c.fillStyle = sk.cheek; c.globalAlpha = 0.7; c.beginPath(); c.ellipse(-13 + ex, -14, 3.5, 2.2, 0, 0, TAU); c.ellipse(13 + ex, -14, 3.5, 2.2, 0, 0, TAU); c.fill(); c.globalAlpha = 1;
    c.strokeStyle = INK; c.lineWidth = 2.5; c.beginPath();
    if (h.cheer || (!h.ground && !h.dead)) { c.fillStyle = '#4a1a2a'; c.ellipse(ex, -12, 4, 3.5, 0, 0, TAU); c.fill(); }
    else if (h.dead) { c.arc(ex, -9, 4, 1.1 * Math.PI, 1.9 * Math.PI); c.stroke(); }
    else { c.arc(ex, -15, 4.5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
    accessory(c, h.skin, f, hh, h.t);
    c.restore();
  };
  function accessory(c, skin, f, hh, t) {
    c.strokeStyle = INK; c.lineWidth = 2.5;
    if (skin === 'party') {
      c.fillStyle = '#ff6fb5'; c.beginPath(); c.moveTo(-8, -hh + 3); c.lineTo(2, -hh - 20); c.lineTo(10, -hh + 3); c.closePath(); c.fill(); c.stroke();
      c.fillStyle = '#ffd23f'; c.beginPath(); c.arc(2, -hh - 21, 4, 0, TAU); c.fill(); c.stroke();
    } else if (skin === 'shades') {
      c.fillStyle = INK; rr(c, -14 + f * 4, -30, 12, 8, 3); c.fill(); rr(c, 2 + f * 4, -30, 12, 8, 3); c.fill();
      c.beginPath(); c.moveTo(-2 + f * 4, -27); c.lineTo(2 + f * 4, -27); c.stroke();
    } else if (skin === 'cat') {
      c.fillStyle = '#ffd9a0';
      [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(s * 6, -hh + 4); c.lineTo(s * 14, -hh - 10); c.lineTo(s * 16, -hh + 9); c.closePath(); c.fill(); c.stroke(); });
      c.beginPath(); c.moveTo(-20, -16); c.lineTo(-12, -15); c.moveTo(20, -16); c.lineTo(12, -15); c.stroke();
    } else if (skin === 'ninja') {
      c.fillStyle = '#ff4b4b'; c.fillRect(-17, -33, 34, 6); c.strokeRect(-17, -33, 34, 6);
      c.beginPath(); c.moveTo(-f * 17, -30); c.lineTo(-f * 27, -36 + Math.sin(t * 9) * 3); c.moveTo(-f * 17, -30); c.lineTo(-f * 26, -25 + Math.sin(t * 9 + 1) * 3); c.stroke();
    } else if (skin === 'crown') {
      c.fillStyle = '#ffd23f'; c.beginPath(); c.moveTo(-11, -hh + 4); c.lineTo(-11, -hh - 10); c.lineTo(-5, -hh - 3); c.lineTo(0, -hh - 13); c.lineTo(5, -hh - 3); c.lineTo(11, -hh - 10); c.lineTo(11, -hh + 4); c.closePath(); c.fill(); c.stroke();
    } else if (skin === 'alien') {
      [-1, 1].forEach(function (s) { c.beginPath(); c.moveTo(s * 6, -hh + 2); c.lineTo(s * 11, -hh - 12); c.stroke(); c.fillStyle = '#ff6fb5'; c.beginPath(); c.arc(s * 11, -hh - 14, 4, 0, TAU); c.fill(); c.stroke(); });
    } else if (skin === 'astro') {
      c.fillStyle = '#bfe9ff55'; c.beginPath(); c.arc(0, -21, 21, 0, TAU); c.fill(); c.stroke();
      c.fillStyle = '#ffffffaa'; c.beginPath(); c.ellipse(-9, -31, 5, 3, -0.6, 0, TAU); c.fill();
    } else if (skin === 'gold') {
      c.fillStyle = '#fff6b0'; star(c, 12, -hh - 4 + Math.sin(t * 4) * 2, 5); c.fill();
    }
  }

  /* ------------------------------------------------------------ talk */
  A.bubble = function (c, x, y, text, k, down) {
    c.save();
    c.font = '700 21px Fredoka, sans-serif';
    var w = Math.min(420, c.measureText(text).width + 30), h = 40, s = Math.min(1, k * 5);
    var bx = Math.max(10, Math.min(W - w - 10, x - w / 2)), by = down ? y + 16 : y - h - 16;
    by = Math.max(8, Math.min(H - h - 8, by));
    c.translate(x, y); c.scale(s, s); c.translate(-x, -y);
    c.fillStyle = '#ffffff'; c.strokeStyle = INK; c.lineWidth = 3;
    rr(c, bx, by, w, h, 18); c.fill(); c.stroke();
    var tx = Math.max(bx + 18, Math.min(bx + w - 18, x));
    c.beginPath();
    if (down) { c.moveTo(tx - 8, by + 1); c.lineTo(tx, by - 12); c.lineTo(tx + 8, by + 1); }
    else { c.moveTo(tx - 8, by + h - 1); c.lineTo(tx, by + h + 12); c.lineTo(tx + 8, by + h - 1); }
    c.fill(); c.stroke();
    c.fillStyle = '#ffffff'; c.fillRect(tx - 7, down ? by : by + h - 4, 14, 5);
    c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, bx + w / 2, by + h / 2 + 1, w - 20);
    c.restore();
  };
  A.pill = function (c, x, y, text, bg, fg, size, align) {
    c.font = '700 ' + (size || 22) + 'px Fredoka, sans-serif';
    var w = c.measureText(text).width + 30, h = (size || 22) + 18, x0 = align === 'right' ? x - w : align === 'left' ? x : x - w / 2;
    c.fillStyle = bg; rr(c, x0, y - h / 2, w, h, h / 2); c.fill();
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, x0 + w / 2, y + 1);
    return w;
  };

  window.SLArt = A;
})();

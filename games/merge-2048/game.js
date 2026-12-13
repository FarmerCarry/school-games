/* Candy Merge Blitz (دمج 2048) — Zero-Title Instant Boot Arcade Merge!
 * Colorful Canvas-drawn candy/food icons + crisp numbers, fast Stage Blitz goals
 * (Stage 1 = 64 Crown -> 128 Star -> 256 Diamond -> 512 Rocket -> 1024 Trophy -> 2048 Rainbow),
 * earned 1-Click Candy Hammer every 5 merges, combo streak spawns, Kit.dda & deferred Kit.stats.round()! */
(function () {
  'use strict';

  var W = 1280, H = 720, SLUG = 'merge-2048';
  var E = window.M2048Engine, M = window.M2048, J = Kit.juice, THEMES = M.themes;
  var store = Kit.store(SLUG);
  var dda = Kit.dda(SLUG, { id: 'blitz', target: 0.78, tiers: 5 });
  function $(id) { return document.getElementById(id); }

  /* -------------------------------------------- Save & Retry Status */
  var dirty = {}, saveTimer = 0, saveUI = Kit.saveStatus({ retry: function () { saveGame(false); } });
  function put(k, v) { if (store.set(k, v)) delete dirty[k]; else dirty[k] = v; }
  function readSaved(k, d) { return k in dirty ? dirty[k] : store.get(k, d); }
  function flushSaves() {
    clearTimeout(saveTimer); saveTimer = 0;
    Object.keys(dirty).forEach(function (k) { put(k, dirty[k]); });
    if (Object.keys(dirty).length) saveUI.failed(); else saveUI.saved();
  }
  window.addEventListener('pagehide', flushSaves);
  window.addEventListener('beforeunload', flushSaves);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushSaves(); });

  var SLIDE = 0.10, POP = 0.22, SPAWN = 0.17;
  var KEYDIR = { ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3 };
  var INK = '#22123f', BX = 335, BY = 56, BS = 610, GAP = 0.03;

  var canvas = $('game'), ui = $('ui');
  var sprites = {}, spriteN = 0, bgCache = {}, boardCache = {};
  var frameDirty = true;
  var view = Kit.fit(canvas, W, H, { onResize: onResize });
  var ctx = view.ctx;

  function onResize(v) {
    ui.style.left = canvas.style.left;
    ui.style.top = canvas.style.top;
    ui.style.transform = 'scale(' + v.scale + ')';
    clearCaches();
  }
  function clearCaches() { sprites = {}; spriteN = 0; bgCache = {}; boardCache = {}; frameDirty = true; }

  /* -------------------------------------------- Persistent Meta Save */
  function num(v, d) { v = Number(v); return isFinite(v) && v >= 0 ? v : d; }
  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }
  var rawBest = obj(store.get('best', {}));
  var rawBt = obj(store.get('bt', {}));
  var save = {
    theme: store.get('theme', 'candy'),
    bestTile: num(store.get('bestTile', 0), 0),
    best: { 4: num(rawBest[4], 0) },
    bt: { 4: num(rawBt[4], 0) },
    ts: num(store.get('ts', 0), 0),
    wins: num(store.get('wins', 0), 0)
  };
  if (!M.byId[save.theme] || save.bestTile < M.byId[save.theme].req) save.theme = 'candy';
  function unlocked(t) { return save.bestTile >= t.req; }
  function theme() { return M.byId[save.theme] || THEMES[0]; }
  var freshPeriod = Kit.period && Kit.period.isFresh ? Kit.period.isFresh(save.ts) : false;

  /* -------------------------------------------- Visual Board Mirror */
  var now = 0, queue = [];
  function later(d, fn, keep) { queue.push({ at: now + d, fn: fn, keep: !!keep }); }
  function clearQueue() { for (var i = queue.length - 1; i >= 0; i--) if (!queue[i].keep) queue.splice(i, 1); }

  // Visual tile objects mirroring E state for juicy slide/pop/spawn animations
  var vis = { tiles: [], ghosts: [] };
  function syncVisFromGrid(grid, N, stagger) {
    vis.tiles = []; vis.ghosts = [];
    for (var i = 0; i < grid.length; i++) {
      var v = grid[i];
      if (!v) continue;
      var r = (i / N) | 0, c = i % N;
      vis.tiles.push({ v: v, r: r, c: c, fr: r, fc: c, t0: -9, born: now + (stagger ? (r + c) * stagger : 0), pop: -9 });
    }
  }
  function settleVis() {
    vis.ghosts.length = 0;
    for (var i = 0; i < vis.tiles.length; i++) {
      var q = vis.tiles[i];
      q.fr = q.r; q.fc = q.c;
      q.pop = Math.min(q.pop, now - POP);
      q.born = Math.min(q.born, now - SPAWN);
    }
  }

  var G = {
    screen: 'play', // 'play' | 'pause' | 'win' | 'over'
    st: null,
    dead: false,
    deadAt: 0,
    winPending: false,
    hammerAim: false,
    roundStarted: false,
    tutDone: false,
    touched: false,
    startBest: 0,
    newBest: false
  };

  var fx = { parts: [], floats: [], rings: [], big: null, shake: 0, sx: 0, sy: 0, bx: 0, by: 0, shim: 0, shimCol: '#ffd23f' };

  /* -------------------------------------------- Audio (Zero BGM, Pentatonic Chimes!) */
  var A = Kit.audio, PENTA = [0, 2, 4, 7, 9], slideN = 0;
  function log2(v) { return Math.round(Math.log(Math.max(2, v)) / Math.LN2); }
  function noteFreq(k) { var i = Math.max(0, k - 1); return 261.63 * Math.pow(2, (12 * Math.floor(i / 5) + PENTA[i % 5]) / 12); }
  function tn(f, dur, vol, to, tp, dl) {
    var ac = A.ctx; if (!ac || A.muted) return;
    var t0 = ac.currentTime + (dl || 0);
    var osc = ac.createOscillator(); osc.type = tp ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(f, t0);
    if (to) osc.frequency.exponentialRampToValueAtTime(to, t0 + dur);
    var g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(A.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }
  var sfx = {
    slide: function () { var f = (slideN++ & 1) ? 210 : 236; tn(f * 1.4, 0.06, 0.06, f, 0, 0); },
    merge: function (v, i) {
      if (i > 3) return;
      var k = log2(v), f = noteFreq(k), d = i * 0.048;
      tn(f * 0.78, 0.18, 0.22, f, 1, d);
      tn(f * 2, 0.14, 0.07, 0, 0, d + 0.012);
    },
    blocked: function () { tn(145, 0.11, 0.22, 95, 1); },
    hammer: function () { J.impact(0.95); tn(620, 0.18, 0.22, 180, 1); tn(980, 0.12, 0.12, 1480, 0, 0.04); },
    hammerReady: function () { J.chime(2); },
    undo: function () { tn(860, 0.20, 0.16, 340, 0); },
    win: function () { J.levelUp(); [523, 659, 784, 1047, 1319].forEach(function (f, i) { tn(f, 0.18, 0.22, 0, 1, i * 0.09); }); },
    lose: function () { J.fail(); }
  };

  /* -------------------------------------------- Sprite & Board Caches */
  function res() { return view.scale * view.dpr; }
  function sprite(th, v, s) {
    var key = th.id + ':' + v + ':' + Math.round(s * 10);
    if (sprites[key]) return sprites[key];
    if (spriteN > 180) { sprites = {}; spriteN = 0; }
    var P = Math.ceil(s * 0.15), full = s + P * 2, k = res() * 1.2;
    var cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.ceil(full * k)); cv.height = cv.width;
    var c = cv.getContext('2d');
    c.scale(cv.width / full, cv.height / full); c.translate(P, P);
    c.direction = 'ltr';
    M.drawTile(c, th, v, s);
    var sp = { cv: cv, full: full };
    sprites[key] = sp; spriteN++;
    return sp;
  }
  function drawTileAt(th, v, s, cx, cy, sx, sy) {
    var sp = sprite(th, v, s), w = sp.full * sx, h = sp.full * sy;
    ctx.drawImage(sp.cv, cx - w / 2, cy - h / 2, w, h);
  }
  function geom(N, S) { var g = S * GAP; return { g: g, s: (S - g * (N + 1)) / N }; }
  function tileCenter(N, S, x, y, r, c) {
    var gm = geom(N, S);
    return { x: x + gm.g + c * (gm.s + gm.g) + gm.s / 2, y: y + gm.g + r * (gm.s + gm.g) + gm.s / 2, s: gm.s };
  }
  function cellAtPoint(lx, ly) {
    var N = G.st ? G.st.N : 4, gm = geom(N, BS);
    if (lx < BX || lx > BX + BS || ly < BY || ly > BY + BS) return -1;
    var c = Math.floor((lx - BX - gm.g * 0.5) / (gm.s + gm.g));
    var r = Math.floor((ly - BY - gm.g * 0.5) / (gm.s + gm.g));
    if (r < 0 || r >= N || c < 0 || c >= N) return -1;
    return r * N + c;
  }

  function boardSprite(th, N, S) {
    var key = th.id + ':' + N + ':' + S;
    if (boardCache[key]) return boardCache[key];
    var P = 24, full = S + P * 2, k = res();
    var cv = document.createElement('canvas');
    cv.width = Math.ceil(full * k); cv.height = cv.width;
    var c = cv.getContext('2d');
    c.scale(k, k); c.translate(P, P);
    var R = S * 0.045, lip = Math.max(6, S * 0.022);
    c.fillStyle = 'rgba(0,0,0,0.24)'; M.rr(c, 6, lip + 8, S - 12, S, R); c.fill();
    c.fillStyle = th.boardLip; M.rr(c, 0, lip, S, S, R); c.fill();
    if (th.style === 'neon') { c.shadowColor = th.boardLip; c.shadowBlur = 20; }
    c.fillStyle = th.board; M.rr(c, 0, 0, S, S, R); c.fill();
    c.shadowBlur = 0;
    c.strokeStyle = th.style === 'neon' ? th.boardLip : 'rgba(255,255,255,0.22)';
    c.lineWidth = 3; M.rr(c, 2, 2, S - 4, S - 4, R * 0.94); c.stroke();
    var gm = geom(N, S);
    for (var r = 0; r < N; r++) for (var q = 0; q < N; q++) {
      var x = gm.g + q * (gm.s + gm.g), y = gm.g + r * (gm.s + gm.g);
      c.fillStyle = th.cell; M.rr(c, x, y, gm.s, gm.s, gm.s * 0.16); c.fill();
      c.fillStyle = 'rgba(0,0,0,0.07)'; M.rr(c, x, y, gm.s, gm.s * 0.16, gm.s * 0.12); c.fill();
    }
    var o = { cv: cv, P: P, full: full };
    boardCache[key] = o;
    return o;
  }

  /* -------------------------------------------- Joyful Animated Backdrop */
  var deco = [];
  function buildDeco() {
    deco.length = 0;
    var th = theme();
    for (var i = 0; i < 24; i++) {
      deco.push({ x: Math.random() * W, y: Math.random() * H, s: Kit.rand(0.45, 1), ph: Math.random() * 6.28, rot: Math.random() * 6.28, v: Kit.rand(0.4, 1),
        col: ['#ff5fa2', '#ffe066', '#5fd3ff', '#7fe0bd', '#b88bff', '#ffffff'][i % 6] });
    }
    document.body.style.backgroundColor = th.page;
  }
  function bgSprite(th) {
    if (bgCache[th.id]) return bgCache[th.id];
    var k = Math.min(res(), 1.5);
    var cv = document.createElement('canvas');
    cv.width = Math.ceil(W * k); cv.height = Math.ceil(H * k);
    var c = cv.getContext('2d'); c.scale(k, k);
    var g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.bg[0]); g.addColorStop(1, th.bg[1]);
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    var rg = c.createRadialGradient(W / 2, H * 0.48, 50, W / 2, H * 0.48, 680);
    rg.addColorStop(0, 'rgba(255,255,255,0.18)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = rg; c.fillRect(0, 0, W, H);
    if (th.deco === 'sprinkles') {
      c.fillStyle = 'rgba(255,255,255,0.12)';
      for (var y3 = -40; y3 < H + 80; y3 += 140) { c.beginPath(); c.moveTo(0, y3); c.lineTo(W, y3 + 160); c.lineTo(W, y3 + 195); c.lineTo(0, y3 + 35); c.fill(); }
    } else if (th.deco === 'grid') {
      c.strokeStyle = 'rgba(255,59,212,0.30)'; c.lineWidth = 2;
      for (var i = 0; i < 10; i++) { var y = 470 + Math.pow(i / 9, 2) * 250; c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
      for (var j = -10; j <= 10; j++) { c.beginPath(); c.moveTo(W / 2 + j * 24, 470); c.lineTo(W / 2 + j * 165, H); c.stroke(); }
    }
    bgCache[th.id] = cv;
    return cv;
  }
  function drawBG(t) {
    var th = theme();
    ctx.drawImage(bgSprite(th), 0, 0, W, H);
    if (Kit.motion.reduced()) t = 0;
    for (var i = 0; i < deco.length; i++) {
      var d = deco[i];
      if (th.deco === 'sprinkles') {
        var yy = (d.y + t * 26 * d.v) % (H + 40) - 20;
        ctx.save(); ctx.translate(d.x, yy); ctx.rotate(d.rot + t * d.v);
        ctx.fillStyle = d.col; M.rr(ctx, -11, -4, 22, 8, 4); ctx.fill(); ctx.restore();
      } else if (th.deco === 'bubbles') {
        var y = (d.y - t * 20 * d.v) % (H + 100); if (y < -50) y += H + 100;
        ctx.fillStyle = 'rgba(255,255,255,0.12)';
        ctx.beginPath(); ctx.arc(d.x + Math.sin(t * 0.7 + d.ph) * 18, y, 10 + d.s * 28, 0, 6.28); ctx.fill();
      } else {
        ctx.fillStyle = th.deco === 'sparkle' ? '#ffd76a' : '#ffffff';
        ctx.globalAlpha = (0.4 + 0.5 * Math.sin(t * 2 * d.v + d.ph));
        M.star(ctx, d.x, d.y * (th.deco === 'grid' ? 0.65 : 1), 3 + d.s * 7, 4); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  /* -------------------------------------------- Particles & Juice FX */
  function easeOut(p) { return 1 - (1 - p) * (1 - p) * (1 - p); }
  function easeBack(p) { var c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); }

  function part(x, y, vx, vy, life, size, col, type, grav) {
    if (fx.parts.length > 360) fx.parts.splice(0, 20);
    fx.parts.push({ x: x, y: y, vx: vx, vy: vy, life: life, max: life, size: size, col: col, type: type || 0, g: grav == null ? 480 : grav, rot: Math.random() * 6.28, vr: Kit.rand(-9, 9) });
  }
  function burst(x, y, n, speed, cols, size, type, grav) {
    if (Kit.motion.reduced()) n = Math.ceil(n / 2);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * 6.28, sp = speed * Kit.rand(0.35, 1);
      part(x, y, Math.cos(a) * sp, Math.sin(a) * sp - speed * 0.2, Kit.rand(0.38, 0.78), size * Kit.rand(0.65, 1.2), cols[i % cols.length], type, grav);
    }
  }
  function confetti(n, fromTop) {
    var cols = ['#ff4f9a', '#ffd23f', '#4fdc7a', '#4fb8ff', '#b88bff', '#ff8a3d', '#ffffff'];
    if (Kit.motion.reduced()) n = Math.min(n, 10);
    for (var i = 0; i < n; i++) {
      if (fromTop) part(Kit.rand(0, W), Kit.rand(-100, -10), Kit.rand(-60, 60), Kit.rand(80, 250), Kit.rand(2.2, 3.6), Kit.rand(9, 14), cols[i % cols.length], 1, 120);
      else { var a = Kit.rand(-2.4, -0.7), sp = Kit.rand(360, 780); part(W / 2 + Kit.rand(-80, 80), H * 0.55, Math.cos(a) * sp, Math.sin(a) * sp, Kit.rand(1.8, 3.2), Kit.rand(9, 14), cols[i % cols.length], 1, 400); }
    }
  }
  function floatText(x, y, text, size, col) {
    if (fx.floats.length > 20) fx.floats.shift();
    fx.floats.push({ x: x, y: y, text: text, size: size, col: col, t: 0, max: 0.8 });
  }
  function bigText(text, col, sub) { fx.big = { text: text, col: col, sub: sub || '', t: 0, max: 0.9 }; }

  function updateFX(dt) {
    var i, p;
    for (i = fx.parts.length - 1; i >= 0; i--) {
      p = fx.parts[i]; p.life -= dt;
      if (p.life <= 0) { fx.parts.splice(i, 1); continue; }
      if (p.type === 1) { p.vx *= 0.985; p.vy = Math.min(p.vy + p.g * dt, 260); p.x += Math.sin(p.life * 5 + p.rot) * 28 * dt; }
      else p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    for (i = fx.floats.length - 1; i >= 0; i--) { fx.floats[i].t += dt; if (fx.floats[i].t >= fx.floats[i].max) fx.floats.splice(i, 1); }
    for (i = fx.rings.length - 1; i >= 0; i--) { fx.rings[i].t += dt; if (fx.rings[i].t >= fx.rings[i].max) fx.rings.splice(i, 1); }
    if (fx.big) { fx.big.t += dt; if (fx.big.t >= fx.big.max) fx.big = null; }
    fx.shake = Kit.motion.reduced() ? 0 : Math.max(0, fx.shake - dt * 30);
    fx.sx = (Math.random() - 0.5) * 2 * fx.shake; fx.sy = (Math.random() - 0.5) * 2 * fx.shake;
    var damp = Math.pow(0.0005, dt); fx.bx *= damp; fx.by *= damp;
    fx.shim = Math.max(0, fx.shim - dt * 1.8);
  }

  function drawBoard(x, y, S, th, dim) {
    var N = G.st.N;
    var bs = boardSprite(th, N, S);
    ctx.drawImage(bs.cv, x - bs.P, y - bs.P, bs.full, bs.full);
    var gm = geom(N, S), g = gm.g, s = gm.s;
    function cx(c) { return x + g + c * (s + g) + s / 2; }
    function cy(r) { return y + g + r * (s + g) + s / 2; }
    var i, p, e;
    for (i = 0; i < vis.ghosts.length; i++) {
      var gh = vis.ghosts[i];
      p = (now - gh.t0) / SLIDE;
      if (p >= 1) continue;
      e = easeOut(Math.max(0, p));
      drawTileAt(th, gh.v, s, cx(Kit.lerp(gh.fc, gh.c, e)), cy(Kit.lerp(gh.fr, gh.r, e)), 1, 1);
    }
    var pops = null;
    for (i = 0; i < vis.tiles.length; i++) {
      var t = vis.tiles[i];
      if (t.born > now || t.pop > now) continue;
      if (t.pop > -9 && now - t.pop < POP) { (pops || (pops = [])).push(t); continue; }
      var sx = 1, sy = 1, px = t.c, py = t.r;
      p = (now - t.t0) / SLIDE;
      if (p < 1 && (t.fr !== t.r || t.fc !== t.c)) {
        e = easeOut(Math.max(0, p));
        px = Kit.lerp(t.fc, t.c, e); py = Kit.lerp(t.fr, t.r, e);
        var st = 0.13 * Math.sin(Math.PI * p);
        if (t.fr === t.r) { sx = 1 + st; sy = 1 - st * 0.6; } else { sy = 1 + st; sx = 1 - st * 0.6; }
      }
      var q = (now - t.born) / SPAWN;
      if (q < 1) { var sc = easeBack(Math.max(0, q)); sx *= sc; sy *= sc; }
      drawTileAt(th, t.v, s, cx(px), cy(py), sx, sy);
    }
    if (pops) for (i = 0; i < pops.length; i++) {
      var tp = pops[i], qq = (now - tp.pop) / POP;
      var k = 1 + 0.30 * Math.sin(Math.PI * qq) * (1 - qq * 0.4);
      var sq = 0.08 * Math.sin(Math.PI * 2 * qq);
      var X = cx(tp.c), Y = cy(tp.r);
      drawTileAt(th, tp.v, s, X, Y, k * (1 + sq), k * (1 - sq));
      var fl = (1 - qq) * (1 - qq) * 0.5;
      if (fl > 0.02) {
        ctx.globalAlpha = fl; ctx.fillStyle = '#ffffff';
        M.rr(ctx, X - s * k / 2, Y - s * k / 2, s * k, s * k * 0.93, s * 0.17 * k); ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
    // Hammer Aim targeting ring overlay over occupied tiles!
    if (G.hammerAim && G.screen === 'play') {
      var pulse = 0.65 + 0.35 * Math.sin(now * 8);
      ctx.strokeStyle = 'rgba(255,214,51,' + pulse.toFixed(2) + ')';
      ctx.lineWidth = 5;
      for (var hi = 0; hi < G.st.grid.length; hi++) {
        if (!G.st.grid[hi]) continue;
        var hr = (hi / N) | 0, hc = hi % N;
        M.rr(ctx, x + g + hc * (s + g) + 3, y + g + hr * (s + g) + 3, s - 6, s - 6, s * 0.16);
        ctx.stroke();
      }
    }
    if (dim > 0) {
      ctx.globalAlpha = dim; ctx.fillStyle = '#1a0d3a';
      M.rr(ctx, x, y, S, S, S * 0.045); ctx.fill(); ctx.globalAlpha = 1;
    }
    if (fx.shim > 0.02 && !Kit.motion.reduced()) {
      ctx.save();
      var p2 = 1 - fx.shim, gx = x + (p2 * 1.6 - 0.3) * S;
      var sg = ctx.createLinearGradient(gx - 110, y, gx + 110, y + S);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, fx.shimCol); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.globalAlpha = fx.shim * 0.85; ctx.strokeStyle = sg; ctx.lineWidth = 7;
      M.rr(ctx, x + 2, y + 2, S - 4, S - 4, S * 0.045); ctx.stroke();
      ctx.restore();
    }
  }

  function drawFX() {
    var i, p;
    for (i = 0; i < fx.rings.length; i++) {
      var rg = fx.rings[i], q = rg.t / rg.max;
      ctx.globalAlpha = (1 - q) * 0.85; ctx.strokeStyle = rg.col; ctx.lineWidth = 10 * (1 - q) + 2;
      ctx.beginPath(); ctx.arc(rg.x, rg.y, rg.r0 + (rg.r1 - rg.r0) * easeOut(q), 0, 6.28); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    for (i = 0; i < fx.parts.length; i++) {
      p = fx.parts[i]; ctx.globalAlpha = Math.min(1, p.life / p.max * 1.6); ctx.fillStyle = p.col;
      if (p.type === 1) { ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.scale(1, Math.cos(p.rot * 1.7)); ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2); ctx.restore(); }
      else if (p.type === 2) { M.star(ctx, p.x, p.y, p.size, 4); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + 0.6 * p.life / p.max), 0, 6.28); ctx.fill(); }
    }
    ctx.globalAlpha = 1;
    ctx.direction = 'ltr'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    for (i = 0; i < fx.floats.length; i++) {
      var f = fx.floats[i], q2 = f.t / f.max;
      var sc = q2 < 0.15 ? 0.6 + q2 / 0.15 * 0.5 : 1.05;
      ctx.globalAlpha = q2 > 0.6 ? 1 - (q2 - 0.6) / 0.4 : 1;
      ctx.font = '700 ' + Math.round(f.size * sc) + 'px Fredoka';
      var yy = f.y - easeOut(q2) * 56;
      ctx.lineWidth = f.size * 0.2; ctx.strokeStyle = INK; ctx.strokeText(f.text, f.x, yy);
      ctx.fillStyle = f.col; ctx.fillText(f.text, f.x, yy);
    }
    ctx.globalAlpha = 1;
    if (fx.big) {
      var b = fx.big, qb = b.t / b.max, scb = easeBack(Math.min(1, b.t / 0.22));
      ctx.save();
      ctx.globalAlpha = qb > 0.6 ? 1 - (qb - 0.6) / 0.4 : 1;
      ctx.translate(BX + BS / 2, BY + BS / 2); ctx.scale(scb, scb); ctx.rotate(-0.04);
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.font = '700 62px Fredoka'; ctx.lineWidth = 13; ctx.strokeStyle = INK; ctx.strokeText(b.text, 0, 0);
      ctx.fillStyle = b.col; ctx.fillText(b.text, 0, 0);
      if (b.sub) { ctx.font = '700 28px Fredoka'; ctx.lineWidth = 8; ctx.strokeText(b.sub, 0, 50); ctx.fillStyle = '#fff'; ctx.fillText(b.sub, 0, 50); }
      ctx.restore();
    }
  }

  /* -------------------------------------------- Telemetry & Game Flow */
  function beginRoundIfNeeded() {
    if (G.roundStarted || !G.st) return;
    G.roundStarted = true;
    var rid = G.st.stage <= 6 ? ('st' + G.st.stage) : 'endless';
    Kit.stats.round(rid);
    Kit.stats.tutorial('start');
    $('btnResumeSaved').hidden = true;
  }

  function liveSavedBoard() {
    var raw = readSaved('g4', null);
    var st = E.restore(raw, dda.level);
    if (!st || st.moves <= 0) return null;
    if (!E.canMove(st.grid, st.N) && !st.stageCleared) return null;
    return st;
  }

  function saveGame(defer, force) {
    if (G.st && (G.touched || force)) {
      save.ts = Date.now();
      dirty.ts = save.ts;
      dirty.g4 = E.serialize(G.st);
    }
    if (defer === true) { clearTimeout(saveTimer); saveTimer = setTimeout(flushSaves, 250); }
    else flushSaves();
  }

  function startBoard(opts) {
    opts = opts || {};
    clearQueue();
    fx.parts.length = 0; fx.floats.length = 0; fx.rings.length = 0; fx.big = null;
    G.hammerAim = false;
    canvas.classList.remove('hammer-aim');
    if (opts.restoreState) {
      G.st = opts.restoreState;
    } else {
      G.st = E.createState({ N: 4, stage: 1, ddaLevel: dda.level });
    }
    syncVisFromGrid(G.st.grid, G.st.N, 0.025);
    G.dead = !E.canMove(G.st.grid, G.st.N);
    G.deadAt = now + 0.3;
    G.winPending = !!G.st.stageCleared;
    G.roundStarted = false;
    G.touched = !!(opts.restoreState || opts.saveNow);
    G.startBest = save.best[4];
    G.newBest = G.startBest > 0 && G.st.score > G.startBest;
    setScreen('play');
    var showRes = !opts.restoreState && !freshPeriod && !opts.hideResume && !!liveSavedBoard();
    $('btnResumeSaved').hidden = !showRes;
    refreshHUD();
    if (opts.saveNow) saveGame(false, true);
    if (G.winPending) later(0.38, showWin);
  }

  function setHammerAim(on) {
    G.hammerAim = !!on && !!(G.st && G.st.hammers > 0 && E.countTiles(G.st.grid) >= 2);
    canvas.classList.toggle('hammer-aim', G.hammerAim);
    refreshHUD();
    frameDirty = true;
  }

  function triggerHammer(targetIdx) {
    if (!G.st || (G.screen !== 'play' && G.screen !== 'over')) return false;
    if (G.st.hammers <= 0) {
      J.error();
      var bh = $('btnHammer'); bh.classList.remove('shake'); void bh.offsetWidth; bh.classList.add('shake');
      toast('ادمج ' + (G.st.hammerCost - G.st.hammerProg) + ' مرات لشحن المطرقة! 🔨', true);
      return false;
    }
    beginRoundIfNeeded();
    var res = E.useHammer(G.st, targetIdx);
    if (!res.ok) { J.error(); return false; }
    G.touched = true;
    setHammerAim(false);
    clearQueue();
    G.dead = false;
    G.winPending = false;
    if (G.screen === 'over') setScreen('play');
    syncVisFromGrid(G.st.grid, G.st.N, 0);
    var c = tileCenter(G.st.N, BS, BX, BY, res.r, res.c);
    fx.rings.push({ x: c.x, y: c.y, r0: c.s * 0.2, r1: c.s * 1.15, t: 0, max: 0.38, col: '#ffd23f' });
    burst(c.x, c.y, 24, 340, ['#ffd23f', '#ff4f9a', '#38f6ee', '#ffffff'], 8, 2, 320);
    floatText(c.x, c.y - 10, '🔨 سحق!', 32, '#ffd23f');
    fx.shake = Math.max(fx.shake, 7);
    sfx.hammer();
    Kit.track.hit();
    refreshHUD();
    saveGame(true);
    return true;
  }

  function doMove(dir) {
    if (G.screen !== 'play' || G.dead || !G.st) return false;
    if (G.hammerAim) setHammerAim(false);
    beginRoundIfNeeded();

    var r = E.slide(G.st, dir);
    if (!r.moved) {
      fx.bx = E.DC[dir] * 9; fx.by = E.DR[dir] * 9;
      sfx.blocked();
      return false;
    }
    G.touched = true;

    // Build visual tiles + merge ghosts cleanly from slide result
    var N = G.st.N;
    var moveMap = {};
    for (var mi = 0; mi < r.moves.length; mi++) {
      var mv = r.moves[mi];
      moveMap[mv.r * N + mv.c] = mv;
    }
    var mergeMap = {};
    vis.ghosts.length = 0;
    for (var gi = 0; gi < r.merges.length; gi++) {
      var mg = r.merges[gi];
      mergeMap[mg.r * N + mg.c] = mg;
      vis.ghosts.push({ v: mg.baseV, fr: mg.fromA[0], fc: mg.fromA[1], r: mg.r, c: mg.c, t0: now });
      vis.ghosts.push({ v: mg.baseV, fr: mg.fromB[0], fc: mg.fromB[1], r: mg.r, c: mg.c, t0: now });
    }
    vis.tiles = [];
    for (var idx = 0; idx < G.st.grid.length; idx++) {
      var val = G.st.grid[idx];
      if (!val) continue;
      var rr = (idx / N) | 0, cc = idx % N;
      if (r.spawn && r.spawn.idx === idx) {
        vis.tiles.push({ v: val, r: rr, c: cc, fr: rr, fc: cc, t0: -9, born: now + SLIDE * 0.85, pop: -9 });
      } else if (mergeMap[idx]) {
        vis.tiles.push({ v: val, r: rr, c: cc, fr: rr, fc: cc, t0: now, born: -9, pop: now + SLIDE });
      } else if (moveMap[idx]) {
        vis.tiles.push({ v: val, r: rr, c: cc, fr: moveMap[idx].fr, fc: moveMap[idx].fc, t0: now, born: -9, pop: -9 });
      } else {
        vis.tiles.push({ v: val, r: rr, c: cc, fr: rr, fc: cc, t0: -9, born: -9, pop: -9 });
      }
    }

    if (!Kit.motion.reduced()) { fx.bx = E.DC[dir] * 3; fx.by = E.DR[dir] * 3; }
    sfx.slide();
    if (r.merges.length) {
      Kit.track.hit();
      later(SLIDE, function () { mergeFX(r); });
      if (!G.tutDone && G.st.mergesTotal >= 3) { G.tutDone = true; Kit.stats.tutorial('done'); }
    }
    if (r.hammerEarned > 0) {
      later(SLIDE + 0.08, function () {
        sfx.hammerReady();
        toast('🔨 مطرقة الحلوى جاهزة! اضغط مسافة أو انقر عليها!', true);
      });
    }

    // Track best score & best tile & theme unlocks
    if (G.st.score > save.best[4]) {
      save.best[4] = G.st.score; dirty.best = save.best;
      if (!G.newBest && G.startBest > 0) {
        G.newBest = true;
        later(SLIDE + 0.12, function () { toast('🏆 رقم قياسي جديد!'); J.chime(3); confetti(36, true); }, true);
      }
    }
    var mx = E.maxTile(G.st.grid);
    if (mx > save.bt[4]) { save.bt[4] = mx; dirty.bt = save.bt; }
    if (mx > save.bestTile) {
      var prev = save.bestTile;
      save.bestTile = mx; dirty.bestTile = mx;
      THEMES.forEach(function (th) {
        if (th.req > prev && th.req <= mx) later(0.65, function () {
          toast('🔓 شكل جديد: «' + th.name + '»! اضغط T'); J.chime(3);
        }, true);
      });
    }

    if (r.stageWon) {
      G.winPending = true;
      later(0.42, showWin);
    } else if (r.over) {
      markDead();
    }

    refreshHUD();
    saveGame(true);
    return true;
  }

  var COMBO_TXT = { 2: 'مزدوج!', 3: 'ثلاثي!', 4: 'رائع!', 5: 'خارق!' };
  var COMBO_COL = { 2: '#4fdc7a', 3: '#ffd23f', 4: '#ff8a3d', 5: '#ff4f9a' };
  function mergeFX(r) {
    var th = theme();
    for (var i = 0; i < r.merges.length; i++) {
      var m = r.merges[i], k = log2(m.v);
      var c = tileCenter(G.st.N, BS, BX, BY, m.r, m.c);
      var col = M.tileColor(th, m.v);
      burst(c.x, c.y, Math.min(24, 7 + k * 2), 185 + k * 20, [col, '#ffffff', '#ffd23f'], 5 + k * 0.45, k >= 6 ? 2 : 0, 400);
      if (k >= 5) fx.rings.push({ x: c.x, y: c.y, r0: c.s * 0.35, r1: c.s * 1.0, t: 0, max: 0.36, col: '#fff3a0' });
      floatText(c.x, c.y - c.s * 0.1, '+' + m.v, Math.min(42, 22 + k * 2), k >= 6 ? '#ffd23f' : '#ffffff');
      sfx.merge(m.v, i);
    }
    fx.shim = Math.min(1, 0.5 + r.merges.length * 0.22);
    fx.shimCol = r.combo >= 2 ? '#ffd23f' : '#ff4f9a';
    if (r.merges.length >= 2) {
      var cn = Math.min(5, r.merges.length);
      bigText(COMBO_TXT[cn], COMBO_COL[cn], r.combo >= 2 ? ('🔥 كومبو ×' + r.combo) : '');
    } else if (r.combo >= 3) {
      bigText('🔥 كومبو ×' + r.combo + '!', '#ffd23f', r.combo >= 4 ? 'بلاطة 8 🍩 هدية!' : 'بلاطة 4 🍓 هدية!');
    }
    bumpScore(r.gained);
  }

  function markDead() {
    G.dead = true; G.deadAt = now + 0.28;
    later(0.45, sfx.lose);
    later(0.95, function () { if (G.screen === 'play' && G.dead) showOver(); });
  }

  function undo() {
    if (!(G.screen === 'play' || G.screen === 'over') || !G.st) return false;
    if (!E.undo(G.st)) {
      J.error();
      var bu = $('btnUndo'); bu.classList.remove('shake'); void bu.offsetWidth; bu.classList.add('shake');
      if (G.st.undos <= 0) toast('لا مزيد من التراجع في هذه اللوحة', true);
      return false;
    }
    clearQueue();
    G.dead = false;
    G.winPending = !!G.st.stageCleared;
    setHammerAim(false);
    fx.big = null;
    syncVisFromGrid(G.st.grid, G.st.N, 0.01);
    if (G.screen === 'over') {
      G.roundStarted = false;
      setScreen('play');
    }
    sfx.undo();
    refreshHUD();
    saveGame(false);
    if (G.winPending) later(0.38, showWin);
    return true;
  }

  function restart() {
    J.select();
    if (G.roundStarted && G.st && !G.st.stageCleared && !G.dead) {
      Kit.stats.end('quit', G.st.score);
    }
    startBoard({ saveNow: true, hideResume: true });
  }

  /* -------------------------------------------- Screens & Modals */
  function setScreen(s) {
    G.screen = s; frameDirty = true;
    $('scrPause').hidden = s !== 'pause';
    $('scrOver').hidden = s !== 'over';
    $('scrWin').hidden = s !== 'win';
    armRestart(false);
    if (s === 'play') try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  function pause() {
    if (G.screen !== 'play') return;
    J.back();
    setHammerAim(false);
    saveGame(false);
    fx.shake = fx.sx = fx.sy = fx.bx = fx.by = fx.shim = 0;
    settleVis();
    $('pauseSub').textContent = 'المرحلة ' + G.st.stage + ' • الهدف ' + G.st.goal + ' ' + M.tileEmoji(G.st.goal);
    setScreen('pause');
  }

  function resume() {
    if (G.screen !== 'pause') return;
    J.select();
    setScreen('play');
    if (G.winPending) later(0.28, showWin);
    else if (G.dead) later(0.45, function () { if (G.screen === 'play' && G.dead) showOver(); });
  }

  function showWin() {
    if (G.screen !== 'play' || !G.winPending) return;
    G.winPending = false;
    save.wins++; dirty.wins = save.wins;
    saveGame(false);
    if (!G.roundStarted) beginRoundIfNeeded();
    if (!G.tutDone) { G.tutDone = true; Kit.stats.tutorial('done'); }
    // Log win & report DDA outcome!
    var outcome = Kit.clamp(0.65 + (G.st.moves < 45 ? 0.25 : 0.1), 0, 1);
    dda.result(outcome);
    Kit.stats.end('win', G.st.score);
    G.roundStarted = false;

    var gVal = G.st.goal;
    var nextGoal = E.goalForStage(G.st.stage + 1);
    while (nextGoal <= E.maxTile(G.st.grid)) nextGoal *= 2;
    $('winNum').textContent = String(gVal);
    $('winSub').textContent = '🎉 أنجزت المرحلة ' + G.st.stage + ' (' + M.tileName(gVal) + ') • +1 مطرقة هدية!';
    $('nextGoalBtn').textContent = nextGoal + ' ' + M.tileEmoji(nextGoal);
    drawIcon($('winTile'), theme(), gVal);
    setScreen('win');
    confetti(120, false);
    later(0.42, function () { confetti(60, true); });
    fx.shake = 7;
    sfx.win();
  }

  function keepGoing() {
    if (G.screen !== 'win') return;
    J.select();
    E.advanceStage(G.st);
    G.dead = !E.canMove(G.st.grid, G.st.N);
    saveGame(false);
    setScreen('play');
    refreshHUD();
    toast('🎯 الهدف الجديد: ' + G.st.goal + ' ' + M.tileEmoji(G.st.goal) + '!', true);
    if (G.dead) showOver();
  }

  function showOver() {
    saveGame(false);
    if (G.roundStarted) {
      dda.result(0.25);
      Kit.stats.end('end', G.st.score);
      G.roundStarted = false;
    }
    setScreen('over');
    var mx = E.maxTile(G.st.grid) || 2;
    $('overScore').textContent = Kit.fmt(G.st.score);
    $('overBestVal').textContent = Kit.fmt(save.best[4]);
    $('overBest').hidden = !G.newBest;
    $('overHead').textContent = G.newBest ? 'نتيجة رائعة!' : 'امتلأت اللوحة!';
    var canH = G.st.hammers > 0 && E.countTiles(G.st.grid) >= 2;
    var canU = G.st.undos > 0 && G.st.hist.length > 0;
    $('btnOverHammer').hidden = !canH;
    $('btnOverUndo').hidden = !canU;
    $('overUndoN').textContent = canU ? '(' + G.st.undos + ')' : '';
    drawIcon($('overTile'), theme(), mx);
    $('overHint').textContent = canH
      ? 'معك مطرقة حلوى! اسحق بلاطة صغيرة وأكمل اللعب! 🔨'
      : (mx >= G.st.goal / 2 ? ('كنت قريباً جداً من ' + G.st.goal + ' ' + M.tileEmoji(G.st.goal) + '! 😮') : 'نصيحة: اجمع أكبر حلوى في الزاوية واشحن المطرقة!');
    if (G.newBest) { confetti(70, false); J.chime(3); }
  }

  /* -------------------------------------------- HUD Sync & Icons */
  function drawIcon(cv, th, v) {
    var c = cv.getContext('2d'), w = cv.width;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, w, w);
    var s = w * 0.80;
    c.translate((w - s) / 2, (w - s) / 2);
    c.direction = 'ltr';
    M.drawTile(c, th, v, s);
    c.setTransform(1, 0, 0, 1, 0, 0);
  }

  function refreshHUD() {
    if (!G.st) return;
    var st = G.st, th = theme();
    $('score').textContent = Kit.fmt(st.score);
    $('best').textContent = Kit.fmt(save.best[4]);
    $('stageLbl').textContent = st.stage <= 6 ? ('المرحلة ' + st.stage) : 'بلا نهاية';
    $('goalTxt').textContent = String(st.goal);
    $('goalName').textContent = M.tileName(st.goal) + ' ' + M.tileEmoji(st.goal);
    drawIcon($('goalTile'), th, st.goal);
    var mx = Math.max(2, E.maxTile(st.grid));
    $('goalBar').style.width = Math.min(100, Math.round(log2(mx) / log2(st.goal) * 100)) + '%';

    // Streak pill
    var showStreak = st.streak >= 2;
    $('streakPill').hidden = !showStreak;
    if (showStreak) $('streakNum').textContent = '×' + st.streak;

    // Candy Hammer booster button & charge pips
    var bh = $('btnHammer');
    $('hammerCount').textContent = st.hammers + '/' + E.MAX_HAMMERS;
    bh.classList.toggle('ready', st.hammers > 0 && !G.hammerAim);
    bh.classList.toggle('aiming', G.hammerAim);
    bh.setAttribute('aria-pressed', String(G.hammerAim));
    var pips = $('hammerPips');
    if (pips.children.length !== st.hammerCost) {
      pips.innerHTML = '';
      for (var pi = 0; pi < st.hammerCost; pi++) pips.appendChild(document.createElement('i'));
    }
    for (var pj = 0; pj < pips.children.length; pj++) {
      pips.children[pj].className = (st.hammers >= E.MAX_HAMMERS || pj < st.hammerProg) ? 'on' : '';
    }

    // Undo dots & theme label
    var dots = $('undoDots').querySelectorAll('i');
    for (var i = 0; i < 3; i++) dots[i].className = i < st.undos ? '' : 'off';
    $('undoN').textContent = String(st.undos);
    $('btnUndo').classList.toggle('empty', st.undos <= 0 || !st.hist.length);
    $('themeName').textContent = th.name;
  }

  function bumpScore(gained) {
    var box = $('scoreBox');
    box.classList.remove('bump'); void box.offsetWidth; box.classList.add('bump');
    if (gained > 0) {
      if (Kit.motion.reduced()) box.querySelectorAll('.plus').forEach(function (p) { box.removeChild(p); });
      var el = document.createElement('div');
      el.className = 'plus'; el.textContent = '+' + gained;
      box.appendChild(el);
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 900);
    }
  }

  var toastQ = [], toastBusy = false, toastT1 = 0, toastT2 = 0;
  function toast(text, now2) {
    if (now2) { clearTimeout(toastT1); clearTimeout(toastT2); toastQ = [text]; nextToast(); return; }
    toastQ.push(text);
    if (!toastBusy) nextToast();
  }
  function nextToast() {
    var el = $('toast');
    if (!toastQ.length) { toastBusy = false; return; }
    toastBusy = true;
    el.textContent = toastQ.shift();
    el.classList.add('show');
    toastT1 = setTimeout(function () { el.classList.remove('show'); toastT2 = setTimeout(nextToast, 320); }, 1900);
  }

  var restartArmed = false, restartTimer = 0;
  function armRestart(on) {
    restartArmed = !!on;
    var b = $('btnRestart');
    b.classList.toggle('warn', restartArmed);
    $('restartLbl').textContent = restartArmed ? 'متأكد؟ انقر مجدداً' : 'لوحة جديدة';
    clearTimeout(restartTimer);
    if (restartArmed) restartTimer = setTimeout(function () { armRestart(false); }, 3500);
  }

  function setTheme(id) {
    var th = M.byId[id]; if (!th || !unlocked(th)) return;
    save.theme = id; put('theme', id); flushSaves();
    buildDeco(); frameDirty = true; refreshHUD();
  }
  function cycleTheme() {
    var list = THEMES.filter(unlocked), i = 0;
    for (var j = 0; j < list.length; j++) if (list[j].id === save.theme) i = j;
    var nx = list[(i + 1) % list.length];
    if (list.length < 2) { J.error(); return; }
    setTheme(nx.id); J.tap();
    toast('🎨 ' + nx.name, true);
  }

  /* -------------------------------------------- Input (Keys + Drag + Click) */
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    var k = e.code;
    var go = k === 'Enter' || k === 'NumpadEnter' || k === 'Space';
    if (go || KEYDIR[k] != null) e.preventDefault();
    if (e.repeat) return;

    if (G.screen === 'play') {
      if (KEYDIR[k] != null) doMove(KEYDIR[k]);
      else if (k === 'KeyH' || k === 'Space') triggerHammer(null);
      else if (k === 'KeyU' || k === 'KeyZ' || k === 'Backspace') undo();
      else if (k === 'KeyP' || k === 'Escape') {
        if (G.hammerAim && k === 'Escape') setHammerAim(false);
        else pause();
      } else if (k === 'KeyT') cycleTheme();
    } else if (G.screen === 'pause') {
      if (go || k === 'KeyP' || k === 'Escape') resume();
      else if (k === 'KeyR') restart();
    } else if (G.screen === 'win') {
      if (go) keepGoing();
      else if (k === 'KeyR') restart();
    } else if (G.screen === 'over') {
      if (k === 'KeyH' && G.st && G.st.hammers > 0) triggerHammer(null);
      else if (k === 'KeyU' || k === 'KeyZ' || k === 'Backspace') undo();
      else if (go || k === 'KeyR') restart();
    }
  });

  var drag = null;
  window.addEventListener('pointerdown', function (e) {
    if (e.button !== 0) return;
    if (e.target && e.target.closest && e.target.closest('button, .panel, .box')) return;
    var p = view.toLogical(e.clientX, e.clientY);
    if (p.x < 10 && p.y < 10) return; // Ignore top-left corner audio-unlock click
    if (G.screen === 'play' && G.hammerAim) {
      var cell = cellAtPoint(p.x, p.y);
      if (cell >= 0 && G.st.grid[cell] > 0) { triggerHammer(cell); return; }
      setHammerAim(false);
      return;
    }
    drag = { x: p.x, y: p.y, done: false };
  });
  window.addEventListener('pointermove', function (e) {
    if (!drag || drag.done || G.screen !== 'play') return;
    var p = view.toLogical(e.clientX, e.clientY), dx = p.x - drag.x, dy = p.y - drag.y;
    if (dx * dx + dy * dy < 32 * 32) return;
    drag.done = true;
    var dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
    doMove(dir);
  });
  window.addEventListener('pointerup', function () { drag = null; });
  window.addEventListener('pointercancel', function () { drag = null; });

  ui.addEventListener('keydown', function (e) {
    if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
  }, true);
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('button');
    if (b && e.detail > 0) b.blur();
  });

  function on(id, fn) {
    $(id).addEventListener('click', function (e) {
      e.stopPropagation(); fn(e);
      if (e.detail > 0 && G.screen === 'play' && $('hud').contains(e.currentTarget)) {
        try { canvas.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      }
    });
  }
  on('btnHammer', function () {
    if (!G.st) return;
    if (G.st.hammers <= 0) { triggerHammer(null); return; }
    if (G.hammerAim) triggerHammer(null); // Second click = instant auto-smash!
    else { setHammerAim(true); toast('🔨 انقر أي بلاطة لسحقها (أو اضغط مسافة)!', true); }
  });
  on('btnUndo', undo);
  on('btnTheme', cycleTheme);
  on('btnPause', pause);
  on('btnRestart', function (e) {
    if (G.st && G.st.moves >= 3 && !restartArmed && !G.dead) { J.tap(); armRestart(true); return; }
    if (e.detail > 1) return;
    restart();
  });
  on('btnResumeSaved', function () {
    var saved = liveSavedBoard();
    if (!saved) { $('btnResumeSaved').hidden = true; return; }
    J.select();
    startBoard({ restoreState: saved, hideResume: true });
  });
  on('btnResume', resume);
  on('btnPauseRestart', restart);
  on('btnAgain', restart);
  on('btnOverUndo', undo);
  on('btnOverHammer', function () { triggerHammer(null); });
  on('btnKeep', keepGoing);
  on('btnWinNew', restart);

  Kit.muteButton();

  /* -------------------------------------------- Loop & Lifecycle */
  function update(dt) {
    if (G.screen === 'pause') return;
    now += dt;
    for (var i = 0; i < queue.length; i++) {
      if (queue[i].at <= now) { var q = queue[i]; queue.splice(i, 1); i--; q.fn(); }
    }
    updateFX(dt);
  }
  function render() {
    ctx.save();
    drawBG(now);
    if (G.st) {
      var dim = G.dead ? Math.min(0.35, Math.max(0, now - G.deadAt) * 0.6) : 0;
      drawBoard(BX + fx.sx + fx.bx, BY + fx.sy + fx.by, BS, theme(), dim);
    }
    drawFX();
    ctx.restore();
  }
  function frame() {
    if (G.screen === 'pause' && !frameDirty) return;
    frameDirty = false;
    render();
  }

  Kit.motion.onChange(function (reduced) { frameDirty = true; if (reduced) { fx.parts.length = 0; fx.shake = 0; } });
  buildDeco();
  // Boot STRAIGHT onto a live playable 4x4 Stage 1 board (deferred Kit.stats.round until first move)!
  startBoard({ saveNow: false });

  function repaintArt() { clearCaches(); if (G.st) refreshHUD(); }
  canvas.addEventListener('contextrestored', function () { view.resize(); repaintArt(); });
  if (document.fonts && document.fonts.load) {
    Promise.all([document.fonts.load('700 40px Fredoka', '2048'), document.fonts.load('700 40px Fredoka', 'دمج')]).then(repaintArt, function () {});
    if (document.fonts.ready) document.fonts.ready.then(repaintArt, function () {});
  }
  Kit.loop(update, frame);

  window.__game = {
    state: function () {
      var st = G.st;
      return {
        screen: G.screen, N: st ? st.N : 4, stage: st ? st.stage : 1, goal: st ? st.goal : 64,
        score: st ? st.score : 0, moves: st ? st.moves : 0, mergesTotal: st ? st.mergesTotal : 0,
        streak: st ? st.streak : 0, hammers: st ? st.hammers : 0, hammerProg: st ? st.hammerProg : 0,
        hammerCost: st ? st.hammerCost : 5, hammerAim: G.hammerAim,
        undos: st ? st.undos : 0, hist: st ? st.hist.length : 0,
        won: !!(st && st.stageCleared), stageCleared: !!(st && st.stageCleared),
        dead: G.dead, max: st ? E.maxTile(st.grid) : 0, values: st ? st.grid.slice() : null,
        theme: save.theme, best: save.best, bestTile: save.bestTile,
        roundStarted: G.roundStarted, parts: fx.parts.length
      };
    },
    set: function (vals, opts) {
      if (!G.st || !E.validGrid(vals, G.st.N)) return false;
      for (var i = 0; i < vals.length; i++) G.st.grid[i] = vals[i];
      if (opts && typeof opts.hammers === 'number') G.st.hammers = opts.hammers;
      if (opts && typeof opts.stage === 'number') { G.st.stage = opts.stage; G.st.goal = E.goalForStage(opts.stage); }
      G.st.stageCleared = false;
      G.winPending = false;
      G.dead = false;
      G.touched = true;
      syncVisFromGrid(G.st.grid, G.st.N, 0.01);
      refreshHUD(); saveGame(false, true); return true;
    },
    move: doMove,
    hammer: triggerHammer,
    undo: undo,
    pause: pause,
    resume: resume,
    restart: restart,
    keepGoing: keepGoing,
    setTheme: setTheme,
    unlockAll: function () { save.bestTile = Math.max(save.bestTile, 2048); store.set('bestTile', save.bestTile); refreshHUD(); },
    nearWin: function () {
      var half = G.st.goal / 2;
      return this.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, half, half, 4, 0]);
    },
    forceOver: function () {
      var v = [2, 4, 2, 4, 4, 2, 4, 2, 2, 4, 2, 4, 4, 2, 4, 2];
      if (!this.set(v)) return false;
      markDead(); return true;
    }
  };

  Kit.lifecycle({ pause: pause, reset: function () { drag = null; setHammerAim(false); } });
  Kit.ready();
})();

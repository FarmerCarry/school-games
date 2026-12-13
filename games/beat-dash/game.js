/*
 * Beat Dash — game flow, rendering, menus and saving.
 * The physics lives in engine.js (deterministic, 60 Hz ticks with 4 substeps).
 */
(function () {
  'use strict';

  var W = 1280, H = 720, U = 56, GROUND0 = 560, PLAYER_SX = 6.2;
  var TAU = Math.PI * 2;
  var CP_LOOK = 45; // practice checkpoints need 0.75 s of safe running ahead (a kid's reaction time)
  // A try counts as fully good (1) once the cube has run this many seconds (at the level's own
  // speed) or reached the gate; a crash within 6 s is a poor try (< 0.3) for the difficulty.
  var TRY_GOAL_S = 20;
  // Tutorial (level 1 until it is done): the run slows to TUT_SLOW from TUT_LEAD blocks before
  // the spot to jump, and waits there in slow motion until the player jumps or passes it.
  var TUT_SLOW = 0.3, TUT_LEAD = 3;
  // Checkpoint flags: the normal mode saves the run at each of these fractions of a course, so
  // a crash goes back to the last flag passed instead of the start (5,767 rounds in November
  // ended in only 21 wins, most of them crashing within seconds of the start). Practice mode
  // keeps its own, more frequent checkpoints.
  var FLAGS = [0.25, 0.5, 0.75];
  var BD = window.BD;

  var canvas = document.getElementById('game');
  var uiEl = document.getElementById('ui');
  // Art kit before fit, so the first scale is the sprite bucket.
  Kit.art.init({ canvas: canvas, mode: '2d', theme: 'neon' });
  var view = Kit.fit(canvas, W, H, { onResize: layoutUI });
  var ctx = view.ctx;
  // Pooled juice. The game's own bursts stay, so their Math.random order is unchanged.
  var juice = Kit.art.fx(36);
  var squish = Kit.art.spring(240, 15);
  // A paused run is drawn once (see render); this marks when it must be drawn again.
  var frameDirty = true;
  // after a GPU reset the canvas comes back blank (render sets the transform every frame)
  canvas.addEventListener('contextrestored', function () { frameDirty = true; gradCache = {}; patCache = {}; });
  Kit.art.quality.on(function () { patCache = {}; frameDirty = true; });
  var ptr = Kit.pointer(view);
  var store = Kit.store('beat-dash');
  // One difficulty for this PC (children share it). Read at every try's start: it slows the
  // run down and widens the timing for players who keep crashing early (BD.forgivingAt).
  var dda = Kit.dda('beat-dash', { id: 'main' });
  // Kit.art.shake replaces Kit.shake. Kit.shake called Math.random twice a frame for a
  // purely visual offset; the art shake uses Kit.art.rand and never touches that stream.
  var muteBtn = Kit.muteButton();
  muteBtn.setAttribute('aria-label', 'تشغيل الصوت أو كتمه');

  function layoutUI(v) {
    frameDirty = true;
    var r = canvas.style;
    uiEl.style.left = r.left; uiEl.style.top = r.top;
    uiEl.style.transform = 'scale(' + v.scale + ')';
  }
  layoutUI(view);

  /* ------------------------------------------------------------ levels */
  var LEVELS = window.BD_LEVELS.map(function (def) {
    var L = BD.compile(def);
    L.song = BD.makeSong(def.song, def.bpm);
    L.theme = def.theme;
    // checkpoint flags of the normal mode, as fractions of the course (see "checkpoint flags")
    L.flags = (def.flags || FLAGS).map(function (f) { return Math.round(f * L.finishX); });
    return L;
  });
  var MENU_BPM = 128;
  var menuSong = BD.makeSong({ root: 60, scale: 'major', prog: [0, 5, 3, 4], chill: true, intro: 2 }, MENU_BPM);
  var demoL = (function () {
    var pat = ['....|....|..^.|....|....|....|..^.|..^.|....|....|..##|##..|....|....|..^^|....|....|..Y.|....|....|....|....|..^.|....'];
    var chunks = [];
    for (var i = 0; i < 14; i++) chunks.push(pat);
    var L = BD.compile({ id: 'demo', name: 'demo', bpm: MENU_BPM, chunks: chunks });
    L.period = 96;
    return L;
  })();

  /* -------------------------------------------------------------- save */
  var save = {
    best: store.get('best', {}), bestP: store.get('bestP', {}),
    done: store.get('done', {}), doneP: store.get('doneP', {}),
    flawless: store.get('flawless', {}),
    stars: store.get('stars', {}), att: store.get('att', {}),
    total: store.get('total', { attempts: 0, jumps: 0 }),
    face: store.get('face', 0), c1: store.get('c1', 0), c2: store.get('c2', 1),
    seen: store.get('seen', null), gseen: store.get('gseen', []), last: store.get('last', 0),
    tut: store.get('tut', 0) // 1 once level 1's tutorial was finished on this PC
  };
  // A failed write stays listed until it succeeds; the in-memory save keeps this session's progress.
  var saveStatus = Kit.saveStatus({ retry: retrySaves }), failedKeys = {};
  function persist(k) {
    if (store.set(k, save[k])) {
      delete failedKeys[k];
      if (!Object.keys(failedKeys).length) saveStatus.saved();
    } else { failedKeys[k] = true; saveStatus.failed(); }
  }
  function retrySaves() { Object.keys(failedKeys).forEach(persist); }
  function popcnt(n) { var c = 0; while (n) { c += n & 1; n >>>= 1; } return c; }
  function totalStars() { var t = 0; LEVELS.forEach(function (L) { t += popcnt(save.stars[L.id] || 0); }); return t; }
  function maxStars() { var t = 0; LEVELS.forEach(function (L) { t += L.stars; }); return t; }
  // The first two levels are always open (the first song came before Neon Steps later, so a PC
  // that already played Neon Steps keeps it); a level that was ever reached stays open.
  function levelUnlocked(i) {
    if (i <= 1) return true;
    var id = LEVELS[i].id, prev = LEVELS[i - 1].id;
    return !!save.done[prev] || !!save.doneP[prev] || !!save.best[id] || !!save.bestP[id] || !!save.done[id];
  }
  function levelById(id) { for (var i = 0; i < LEVELS.length; i++) if (LEVELS[i].id === id) return LEVELS[i]; return null; }
  function beatenCount() { var n = 0; LEVELS.forEach(function (L) { if (save.done[L.id]) n++; }); return n; }
  function needMet(need) {
    if (!need) return true;
    if (need.lvl != null) return !!(levelById(need.lvl) && save.done[need.lvl]);
    if (need.stars != null) return totalStars() >= need.stars;
    if (need.attempts != null) return save.total.attempts >= need.attempts;
    if (need.jumps != null) return save.total.jumps >= need.jumps;
    return false;
  }
  // Arabic counted nouns: 1 نجمة واحدة, 2 نجمتان, 3-10 نجوم, 11+ نجمة
  function countAr(n, one, two, few, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    return n + ' ' + (n >= 3 && n <= 10 ? few : many);
  }
  function needText(need) {
    if (need.lvl != null) return 'أكمل مرحلة «' + levelById(need.lvl).name + '» لتفتحه';
    if (need.stars != null) return 'اجمع ' + countAr(need.stars, 'نجمة واحدة', 'نجمتين', 'نجوم', 'نجمة') + ' لتفتحه (معك ' + totalStars() + ')';
    if (need.attempts != null) return 'العب ' + countAr(need.attempts, 'محاولة واحدة', 'محاولتين', 'محاولات', 'محاولة') + ' لتفتحه (لعبت ' + save.total.attempts + ')';
    if (need.jumps != null) return 'اقفز ' + countAr(need.jumps, 'قفزة واحدة', 'قفزتين', 'قفزات', 'قفزة') + ' لتفتحه (قفزت ' + save.total.jumps + ')';
    return '';
  }
  function allUnlockKeys() {
    var out = [];
    BD.FACES.forEach(function (f, i) { if (needMet(f.need)) out.push('f' + i); });
    BD.COLORS.forEach(function (c, i) { if (needMet(c.need)) out.push('c' + i); });
    return out;
  }
  if (!save.seen) { save.seen = allUnlockKeys(); persist('seen'); save.gseen = save.seen.slice(); persist('gseen'); }
  // returns newly unlocked items [{kind:'f'|'c', i}]
  function checkUnlocks() {
    var now = allUnlockKeys(), fresh = [];
    now.forEach(function (k) { if (save.seen.indexOf(k) < 0) { save.seen.push(k); fresh.push({ kind: k[0], i: +k.slice(1) }); } });
    if (fresh.length) persist('seen');
    return fresh;
  }
  function itemName(u) { return u.kind === 'l' ? 'فتحت مرحلة جديدة: ' + LEVELS[u.i].def.name + '!' : u.kind === 'f' ? 'وجه جديد: ' + BD.FACES[u.i].name + '!' : 'لون جديد: ' + BD.COLORS[u.i].name + '!'; }
  function myLook() {
    return { face: BD.FACES[save.face] ? BD.FACES[save.face].id : 'smile', c1: (BD.COLORS[save.c1] || BD.COLORS[0]).c, c2: (BD.COLORS[save.c2] || BD.COLORS[1]).c };
  }

  /* ----------------------------------------------------------- helpers */
  function $(id) { return document.getElementById(id); }
  function lerp(a, b, t) { return a + (b - a) * t; }
  // Reduced motion: no full-screen flashes, beat pulsing or spinning shapes.
  // Read every frame, so a change applies at once.
  function calm() { return Kit.motion.reduced(); }
  function hash(n) { n = Math.imul(n | 0, 374761393) + 668265263 | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  function hexA(hex, a) {
    var h = hex.replace('#', '');
    var r = parseInt(h.substr(0, 2), 16), g = parseInt(h.substr(2, 2), 16), b = parseInt(h.substr(4, 2), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }

  /* ------------------------------------------------------------- sound */
  var A = Kit.audio;
  // There is no music: the player plays the notes. A jump, landing, pad or orb sounds a note of
  // the level's chord at that moment (key and chords from levels.js, read from the same game clock
  // as the visual beat). deg 0, 2, 4 = the chord's root, third and fifth; with arp, the beat
  // nearest to now adds root, third, fifth or octave, so jumping in time plays an arpeggio.
  function noteHz(deg, oct, arp) {
    var song = G.L ? G.L.song : menuSong, b = Math.round((G.s ? BD.time(G.s) : 0) * song.bpm / 60);
    return BD.mtof(BD.chordNote(song, Math.floor(b / 4), deg + (arp ? [0, 2, 4, 7][b % 4] : 0), oct));
  }
  // Soft, rounded effects (triangle/sine), so quick repeats never buzz.
  var sfx = {
    jump: function () { var f = noteHz(0, 1, true); A.tone({ freq: f * 0.75, to: f, type: 'triangle', dur: 0.06, vol: 0.07 }); A.tone({ freq: f, type: 'sine', dur: 0.14, vol: 0.05, delay: 0.03 }); },
    land: function (p) { if (p > 0.15) { var f = noteHz(0, -1); A.tone({ freq: f, to: f / 2, type: 'sine', dur: 0.07, vol: 0.06 + 0.12 * p }); } },
    pad: function () { var f = noteHz(0, 0), g = noteHz(4, 1); A.tone({ freq: f, to: f * 4, type: 'triangle', dur: 0.18, vol: 0.16 }); A.tone({ freq: g, to: g * 2, type: 'sine', dur: 0.2, vol: 0.1 }); },
    orb: function () { A.tone({ freq: noteHz(0, 1, true), type: 'sine', dur: 0.18, vol: 0.18 }); A.tone({ freq: noteHz(4, 1, true), type: 'sine', dur: 0.22, vol: 0.12, delay: 0.04 }); },
    portal: function () { A.noise({ dur: 0.3, vol: 0.12, filter: 2600, to: 300 }); A.tone({ freq: 200, to: 800, type: 'sine', dur: 0.3, vol: 0.14 }); },
    star: function () { [1047, 1319, 1568, 2093].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.14, delay: i * 0.05 }); }); },
    die: function () { A.noise({ dur: 0.4, vol: 0.32, filter: 1800, to: 90 }); A.tone({ freq: 260, to: 45, type: 'triangle', dur: 0.32, vol: 0.26 }); },
    bump: function () { A.tone({ freq: 180, to: 120, type: 'triangle', dur: 0.06, vol: 0.1 }); },
    best: function () { [784, 988, 1175, 1568].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.14, vol: 0.2, delay: 0.25 + i * 0.07 }); }); },
    win: function () { [523, 659, 784, 1047, 784, 1047, 1319].forEach(function (f, i) { A.tone({ freq: f, type: 'triangle', dur: 0.2, vol: 0.2, delay: i * 0.09 }); A.tone({ freq: f / 2, type: 'sine', dur: 0.2, vol: 0.08, delay: i * 0.09 }); }); },
    click: function () { A.tone({ freq: 660, to: 990, type: 'triangle', dur: 0.06, vol: 0.14 }); },
    nope: function () { A.tone({ freq: 220, to: 160, type: 'triangle', dur: 0.14, vol: 0.16 }); },
    cp: function () { A.tone({ freq: 660, type: 'triangle', dur: 0.08, vol: 0.14 }); A.tone({ freq: 990, type: 'triangle', dur: 0.12, vol: 0.14, delay: 0.06 }); },
    firework: function () { A.noise({ dur: 0.45, vol: 0.09, filter: 1600, to: 120, delay: Math.random() * 0.1 }); }
  };

  /* --------------------------------------------------------- particles */
  var parts = [], PMAX = 700;
  // world: x,y in blocks (y up). screen: x,y in px.
  function spawn(p) {
    if (parts.length >= PMAX) parts[Math.floor(Math.random() * parts.length)] = p; else parts.push(p);
    return p;
  }
  function burst(x, y, n, o) {
    for (var i = 0; i < n; i++) {
      var a = o.angle != null ? o.angle + (Math.random() - 0.5) * (o.spread || TAU) : Math.random() * TAU;
      var sp = (o.speed || 5) * (0.35 + Math.random() * 0.65);
      spawn({
        x: x + (o.jx ? (Math.random() - 0.5) * o.jx : 0), y: y + (o.jy ? (Math.random() - 0.5) * o.jy : 0),
        vx: Math.cos(a) * sp + (o.vx || 0), vy: Math.sin(a) * sp + (o.vy || 0),
        life: (o.life || 0.6) * (0.6 + Math.random() * 0.4), max: o.life || 0.6,
        size: (o.size || 0.15) * (0.6 + Math.random() * 0.7),
        color: o.colors ? o.colors[Math.floor(Math.random() * o.colors.length)] : o.color,
        g: o.g == null ? -14 : o.g, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 12,
        shape: o.shape || 0, screen: !!o.screen, drag: o.drag || 0
      });
    }
  }
  function ring(x, y, color, r0, r1, life, screen) {
    spawn({ x: x, y: y, vx: 0, vy: 0, life: life, max: life, size: r0, size1: r1, color: color, g: 0, rot: 0, vr: 0, shape: 3, screen: !!screen });
  }
  function updateParts(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt;
      if (p.life <= 0) { parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
      p.vy += p.g * dt;
      if (p.drag) { p.vx *= 1 - p.drag * dt; p.vy *= 1 - p.drag * dt; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
  }
  function drawParts(camX, gy, screenPass) {
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.screen !== screenPass) continue;
      var k = p.life / p.max;
      var x = screenPass ? p.x : (p.x - camX) * U, y = screenPass ? p.y : gy - p.y * U;
      var s = screenPass ? p.size : p.size * U;
      ctx.globalAlpha = Math.min(1, k * 1.4);
      if (p.shape === 3) {
        var r = lerp(p.size1, p.size, k) * (screenPass ? 1 : U);
        ctx.strokeStyle = p.color; ctx.lineWidth = 2 + 8 * k;
        ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      } else if (p.shape === 1) {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, s * 0.5 * (0.4 + 0.6 * k), 0, TAU); ctx.fill();
      } else if (p.shape === 4) {
        ctx.fillStyle = p.color; ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot); BD.starPath(ctx, 0, 0, s, s * 0.45, 5, 0); ctx.fill(); ctx.restore();
      } else if (s < 9) {
        ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(x, y, s * 0.48, 0, TAU); ctx.fill();
      } else {
        // Candy shard: the cube pops, it does not break into metal.
        ctx.fillStyle = p.color; ctx.save(); ctx.translate(x, y); ctx.rotate(p.rot);
        BD.rr(ctx, -s / 2, -s * 0.32, s, s * 0.64, Math.max(2, s * 0.18)); ctx.fill(); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------- state */
  var scene = 'title';
  var G = {
    li: 0, L: null, s: null, practice: false, cps: [], sessionAtt: 0,
    dead: false, deadT: 0, won: false, wonT: 0, paused: false,
    camY: 0, rot: 0, sqx: 1, sqy: 1, trail: [], blinkT: 2, blink: 0,
    flash: 0, flashCol: '#fff', popups: [], flashes: {}, winX: 0, winShown: false,
    lastCpTick: 0, jumpsAtStart: 0, runBestShown: false, fireT: 0, winUnlocks: [], newBestRun: false,
    // this try: opt = how forgiving it is (from the difficulty), sim = opt with the tutorial's
    // slow motion; wait = the run waits for a press; latch = ignore a jump key still held
    // from before; played = the player pressed something; reported = told the difficulty
    opt: BD.forgiving(), sim: BD.forgiving(), slow: 1, wait: false, latch: false, played: false,
    reported: false, jumps0: 0, cpWanted: false, deadBy: null,
    // tutorial: on for this try, the next step, each step's spot to jump, crashes before its end
    tutOn: false, tutStep: 0, tutWins: [], tutFails: 0, tutAgain: false,
    // checkpoint flags (normal mode): the next flag still ahead, and a passed flag waiting for a safe spot
    flagNext: 0, flagWant: false, cpRespawns: 0, flawlessWin: false
  };
  var demo = { s: null, L: demoL, camY: 0, rot: 0, trail: [], t: 0 };
  var menuT = 0, sel = 0, themeNow = LEVELS[0].theme, themeFade = null;
  // Calm mode switched on mid-effect: the flash and the screen-space fireworks/confetti stop at once.
  Kit.motion.onChange(function (reduced) {
    if (reduced) {
      G.flash = 0;
      for (var i = parts.length - 1; i >= 0; i--) if (parts[i].screen) { parts[i] = parts[parts.length - 1]; parts.pop(); }
    }
    frameDirty = true;
  });

  /* ============================================================ SCREENS */
  var screens = { title: $('scr-title'), select: $('scr-select'), garage: $('scr-garage'), pause: $('scr-pause'), win: $('scr-win') };
  function show(name) {
    for (var k in screens) screens[k].hidden = (k !== name);
    $('b-pause').hidden = !(scene === 'play' && name === null);
  }
  // Buttons never keep focus (so Space/Enter never "click" them by accident).
  document.addEventListener('mousedown', function (e) { if (e.target.closest && e.target.closest('button')) e.preventDefault(); });
  uiEl.addEventListener('pointerdown', function (e) { if (e.target.closest && e.target.closest('button, .card, .item, .dots i')) e.stopPropagation(); });
  function onClick(id, fn) {
    $(id).addEventListener('click', function (e) { e.preventDefault(); Kit.audio.unlock(); fn(e); });
  }
  $('b-pause').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
  onClick('b-pause', function () { if (scene === 'play' && !G.won) pauseGame(); });

  function goTitle() {
    scene = 'title'; show('title');
    var st = totalStars();
    $('title-summary').innerHTML = BD.starSVG(true).replace('<svg', '<svg style="width:24px;height:24px;vertical-align:-4px"') + ' النجوم: ' + st + ' من ' + maxStars() + ' &nbsp;·&nbsp; المراحل المكتملة: ' + beatenCount() + ' من ' + LEVELS.length;
    setTheme(LEVELS[0].theme);
  }
  onClick('b-play', function () { sfx.click(); goSelect(); });
  onClick('b-garage', function () { sfx.click(); goGarage(); });

  /* ---------------------------------------------------------- level select */
  function goSelect(idx) {
    closeRound('quit', G.s && G.L ? pct(G.s) : 0);
    scene = 'select'; show('select');
    if (idx != null) sel = idx;
    else {
      // A new page load is often a new child on a shared lab PC, so it starts on the first song
      // (the play statistics showed children starting on the last level someone else played).
      sel = sessionLast;
      if (!levelUnlocked(sel)) sel = 0;
    }
    selBeat.lvl = -1;
    var dots = $('dots'); dots.innerHTML = '';
    LEVELS.forEach(function (L, i) {
      var d = document.createElement('i');
      d.addEventListener('click', function () { sel = i; sfx.click(); refreshSelect(true); });
      dots.appendChild(d);
    });
    refreshSelect(false);
  }
  function refreshSelect(anim) {
    var L = LEVELS[sel], def = L.def, th = L.theme, unlocked = levelUnlocked(sel);
    var card = $('card');
    card.style.background = 'linear-gradient(135deg, ' + th.bg2 + ', ' + th.bg1 + ')';
    card.style.borderColor = th.line;
    if (anim) { card.classList.remove('bump'); void card.offsetWidth; card.classList.add('bump'); }
    $('lvl-num').textContent = 'المرحلة ' + (sel + 1);
    $('lvl-name').textContent = def.name;
    var D = BD.DIFFS[def.face];
    $('lvl-diff').textContent = D.label;
    $('lvl-diff').style.color = D.col;
    var sb = save.stars[L.id] || 0, sh = '';
    for (var i = 0; i < L.stars; i++) sh += BD.starSVG(!!(sb & (1 << i)));
    $('lvl-stars').innerHTML = sh;
    var bn = save.best[L.id] || 0, bp = save.bestP[L.id] || 0;
    $('bar-n').style.width = bn + '%'; $('bar-n-t').textContent = bn + '%';
    $('bar-p').style.width = bp + '%'; $('bar-p-t').textContent = bp + '%';
    var fc = $('diff-face').getContext('2d');
    fc.clearRect(0, 0, 120, 120); BD.drawDiffFace(fc, def.face, 120);
    var lock = $('lvl-lock');
    lock.hidden = unlocked;
    if (!unlocked) lock.innerHTML = '<svg viewBox="0 0 24 24"><rect x="4" y="10" width="16" height="12" rx="3" fill="#ffe14d"/><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="#ffe14d" stroke-width="2.6" fill="none"/></svg>أكمل مرحلة «' + LEVELS[sel - 1].def.name + '» لتفتح هذه<small>(إكمالها في التدريب يُحسب أيضًا!)</small>';
    $('lvl-done').hidden = !save.done[L.id];
    $('lvl-flawless').hidden = !save.flawless[L.id];
    $('b-go').disabled = !unlocked; $('b-practice').disabled = !unlocked;
    $('b-go').style.opacity = unlocked ? 1 : 0.4; $('b-practice').style.opacity = unlocked ? 1 : 0.4;
    $('b-prev').disabled = sel === 0; $('b-next').disabled = sel === LEVELS.length - 1;
    var ds = $('dots').children;
    for (var j = 0; j < ds.length; j++) {
      ds[j].className = (j === sel ? 'on' : '') + (save.done[LEVELS[j].id] ? ' done' : '');
    }
    $('sel-stars').innerHTML = BD.starSVG(true).replace('<svg', '<svg style="width:26px;height:26px;vertical-align:-4px"') + ' ' + totalStars() + ' من ' + maxStars();
    setTheme(th);
    if (selBeat.lvl !== sel) { selBeat.lvl = sel; selBeat.t0 = menuT; }
  }
  // The level select pulses at the chosen level's tempo, from the first bar after its intro (see render).
  var selBeat = { lvl: -1, t0: 0 };
  var sessionLast = 0; // the level last played since this page loaded
  var sessionTutDone = false; // fresh-session tutorial state (ignores shared-PC save.tut on page load)
  function selMove(d) {
    var n = Math.max(0, Math.min(LEVELS.length - 1, sel + d));
    if (n !== sel) { sel = n; sfx.click(); refreshSelect(true); }
  }
  onClick('b-prev', function () { selMove(-1); });
  onClick('b-next', function () { selMove(1); });
  onClick('b-sel-back', function () { sfx.click(); goTitle(); });
  function trySelectPlay(practice) {
    if (!levelUnlocked(sel)) { sfx.nope(); return; }
    sfx.click(); G.auto = null; startLevel(sel, practice);
  }
  onClick('b-go', function () { trySelectPlay(false); });
  onClick('b-practice', function () { trySelectPlay(true); });
  $('card').addEventListener('click', function () { Kit.audio.unlock(); trySelectPlay(false); });

  /* ---------------------------------------------------------- garage */
  var garTab = 'face';
  function goGarage() {
    scene = 'garage'; show('garage');
    buildGrid();
  }
  onClick('b-gar-back', function () { sfx.click(); markGarageSeen(); goTitle(); });
  Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (t) {
    t.addEventListener('click', function () {
      garTab = t.getAttribute('data-tab'); sfx.click();
      Array.prototype.forEach.call(document.querySelectorAll('.tab'), function (x) { x.classList.toggle('on', x === t); });
      buildGrid();
    });
  });
  function markGarageSeen() { save.gseen = allUnlockKeys(); persist('gseen'); }
  function buildGrid() {
    var grid = $('grid'); grid.innerHTML = '';
    var look = myLook();
    var list = garTab === 'face' ? BD.FACES : BD.COLORS;
    var cur = garTab === 'face' ? save.face : garTab === 'c1' ? save.c1 : save.c2;
    list.forEach(function (it, i) {
      var el = document.createElement('div');
      var ok = needMet(it.need), key = (garTab === 'face' ? 'f' : 'c') + i;
      el.className = 'item' + (i === cur ? ' on' : '') + (ok ? '' : ' locked');
      if (garTab === 'face') {
        var cv = document.createElement('canvas'); cv.width = 168; cv.height = 168;
        var c2 = cv.getContext('2d'); c2.translate(84, 84); BD.drawCube(c2, 120, it.id, look.c1, look.c2, 0);
        el.appendChild(cv);
      } else {
        var sw = document.createElement('div'); sw.className = 'swatch'; sw.style.background = it.c; el.appendChild(sw);
      }
      if (ok && save.gseen.indexOf(key) < 0) { var nb = document.createElement('span'); nb.className = 'new'; nb.textContent = 'جديد'; el.appendChild(nb); }
      el.addEventListener('mouseenter', function () { $('grid-info').textContent = ok ? it.name : '🔒 ' + needText(it.need); });
      el.addEventListener('mouseleave', function () { $('grid-info').textContent = 'أكمل المراحل واجمع النجوم لتفتح المزيد!'; });
      el.addEventListener('click', function () {
        Kit.audio.unlock();
        if (!ok) { sfx.nope(); $('grid-info').textContent = '🔒 ' + needText(it.need); el.animate && el.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'translateX(0)' }], { duration: 180 }); return; }
        if (garTab === 'face') { save.face = i; persist('face'); }
        else if (garTab === 'c1') { save.c1 = i; persist('c1'); }
        else { save.c2 = i; persist('c2'); }
        sfx.click(); G.previewHop = 1;
        buildGrid();
      });
      grid.appendChild(el);
    });
    $('preview-name').textContent = BD.FACES[save.face].name;
    $('unlock-count').textContent = 'فتحت ' + allUnlockKeys().length + ' من ' + (BD.FACES.length + BD.COLORS.length);
    $('gar-stars').innerHTML = BD.starSVG(true).replace('<svg', '<svg style="width:26px;height:26px;vertical-align:-4px"') + ' ' + totalStars() + ' من ' + maxStars();
  }

  /* ---------------------------------------------------------- pause */
  function pauseGame() {
    if (scene !== 'play' || G.paused || G.won) return;
    G.paused = true;
    // the still paused frame is drawn without a half-faded flash or a shake offset
    G.flash = 0; Kit.art.shake.update(8); frameDirty = true;
    show('pause');
    $('pause-level').textContent = G.L.def.name + (G.practice ? ' — تدريب' : '') + ' — المحاولة ' + G.sessionAtt;
    var bn = save.best[G.L.id] || 0, bp = save.bestP[G.L.id] || 0;
    $('pbar-n').style.width = bn + '%'; $('pbar-n-t').textContent = bn + '%';
    $('pbar-p').style.width = bp + '%'; $('pbar-p-t').textContent = bp + '%';
    $('b-toggle-practice').textContent = G.practice ? 'الوضع العادي' : 'وضع التدريب';
    var rt = G.practice && G.cps.length ? 'من نقطة الحفظ' : 'من البداية';
    // (in the normal mode a crash goes back to the last flag; this button goes back to the start)
    $('b-restart').textContent = rt; $('pause-r-t').textContent = rt;
  }
  function resumeGame() {
    if (!G.paused) return;
    G.paused = false; show(null);
    Kit.keys.reset();
  }
  onClick('b-resume', function () { sfx.click(); resumeGame(); });
  onClick('b-restart', function () { sfx.click(); G.paused = false; show(null); G.cps = G.practice ? G.cps : []; restartFromStart(); });
  onClick('b-toggle-practice', function () { sfx.click(); G.paused = false; startLevel(G.li, !G.practice); });
  onClick('b-menu', function () { sfx.click(); G.paused = false; goSelect(G.li); });

  /* ---------------------------------------------------------- win */
  function showWin() {
    G.winShown = true;
    show('win');
    var L = G.L;
    var t = $('win-title');
    t.textContent = G.practice ? 'أكملت التدريب!' : 'أكملت المرحلة!';
    t.className = 'win-title' + (G.practice ? ' practice' : '');
    $('win-level').textContent = L.def.name;
    var sb = save.stars[L.id] || 0, sh = '';
    for (var i = 0; i < L.stars; i++) sh += BD.starSVG(!!(sb & (1 << i)));
    $('win-stars').innerHTML = G.practice ? '' : sh;
    $('win-flawless').hidden = !(!G.practice && G.flawlessWin);
    var jumps = G.s.jumps;
    $('win-stats').innerHTML = G.practice
      ? 'تدريب رائع! الآن جرّبها <b>بجدّ</b> بدون نقاط حفظ!'
      : 'المحاولات: <b>' + G.sessionAtt + '</b> &nbsp;·&nbsp; القفزات: <b>' + jumps + '</b>' + (popcnt(sb) < L.stars ? '<br>هل تجد النجوم الثلاث كلها؟' : '<br><b>وجدت كل النجوم!</b>');
    var un = $('win-unlocks'); un.innerHTML = '';
    G.winUnlocks.forEach(function (u) { un.appendChild(unlockRow(u)); });
    var next = G.li + 1 < LEVELS.length && levelUnlocked(G.li + 1);
    var nb = $('b-win-next');
    if (G.practice) nb.textContent = 'العبها بجدّ!';
    else nb.textContent = next ? 'المرحلة التالية' : 'العب مجددًا';
    $('b-win-again').textContent = G.practice ? 'تدرّب مجددًا' : 'العب مجددًا';
    $('win-enter-t').textContent = G.practice ? 'العبها بجدّ' : next ? 'التالي' : 'مجددًا';
    $('b-win-again').style.display = (!G.practice && !next) ? 'none' : '';
  }
  function unlockRow(u) {
    var row = document.createElement('div'); row.className = 'unlock-row';
    var look = myLook();
    if (u.kind === 'l') {
      var dc = document.createElement('canvas'); dc.width = 88; dc.height = 88;
      BD.drawDiffFace(dc.getContext('2d'), LEVELS[u.i].def.face, 88);
      row.appendChild(dc);
    } else if (u.kind === 'f') {
      var cv = document.createElement('canvas'); cv.width = 88; cv.height = 88;
      var c2 = cv.getContext('2d'); c2.translate(44, 44); BD.drawCube(c2, 64, BD.FACES[u.i].id, look.c1, look.c2, 0);
      row.appendChild(cv);
    } else { var sw = document.createElement('div'); sw.className = 'swatch'; sw.style.background = BD.COLORS[u.i].c; row.appendChild(sw); }
    var tx = document.createElement('span'); tx.textContent = itemName(u); row.appendChild(tx);
    return row;
  }
  function winNext() {
    if (G.wonT < 1.9) return;
    sfx.click();
    if (G.practice) { startLevel(G.li, false); return; }
    if (G.li + 1 < LEVELS.length && levelUnlocked(G.li + 1)) startLevel(G.li + 1, false);
    else startLevel(G.li, false);
  }
  onClick('b-win-next', winNext);
  onClick('b-win-again', function () { sfx.click(); startLevel(G.li, G.practice); });
  function winMenu() { sfx.click(); var n = Math.min(G.li + (G.practice ? 0 : 1), LEVELS.length - 1); goSelect(levelUnlocked(n) ? n : G.li); }
  onClick('b-win-menu', winMenu);

  /* ---------------------------------------------------------- toast */
  var toastT = 0, toastQ = [];
  function toast(msg) { toastQ.push(msg); }
  function updateToast(dt) {
    var el = $('toast');
    // A death popup ("رقم قياسي جديد!") sits centred just below the toast, so the toast steps aside
    // while one is up: a showing toast goes back to the front of the queue (unless nearly done).
    if (centrePopupUp()) {
      if (toastT > 0) { if (toastT > 0.6) toastQ.unshift(el.textContent); toastT = 0; el.hidden = true; }
      return;
    }
    if (toastT > 0) { toastT -= dt; if (toastT <= 0) el.hidden = true; return; }
    // the toast sits top-centre, so it waits while a live run keeps the cube up near the ceiling
    if (toastQ.length && !cubeHigh()) { el.textContent = toastQ.shift(); el.hidden = false; el.style.animation = 'none'; void el.offsetWidth; el.style.animation = ''; toastT = 2.6; }
  }

  /* ---------------------------------------------------------- theme */
  function setTheme(th) {
    if (th === themeNow) return;
    themeFade = { from: themeNow, t: 0 };
    themeNow = th;
  }

  /* ============================================================ GAMEPLAY */
  function startLevel(li, practice) {
    closeRound('quit', G.s && G.L ? pct(G.s) : 0);
    scene = 'play';
    G.li = li; G.L = LEVELS[li]; G.practice = practice; G.cps = []; G.sessionAtt = 0;
    G.paused = false; G.won = false; G.winShown = false; G.tutFails = 0; G.tutAgain = false;
    G.cpRespawns = 0; G.flawlessWin = false;
    save.last = li; persist('last'); sessionLast = li;
    setTheme(G.L.theme); themeFade = null;
    show(null);
    parts.length = 0;
    Kit.keys.reset();
    newAttempt(false);
  }
  function restartFromStart() { if (!G.practice) G.cps = []; newAttempt(false); }

  function newAttempt(fromDeath) {
    var L = G.L;
    G.sessionAtt++;
    save.att[L.id] = (save.att[L.id] || 0) + 1; persist('att');
    save.total.attempts++; persist('total');
    // how forgiving this try is: the PC's difficulty, read now (replays always run as designed)
    G.opt = G.auto ? BD.forgiving({ rate: L.def.pace }) : BD.forgivingAt(dda.level, L.def.slowest, L.def.pace);
    G.sim.rate = G.opt.rate; G.sim.haz = G.opt.haz; G.sim.buf = G.opt.buf; G.slow = 1;
    var s;
    // a checkpoint that is no longer safe at this try's settings is dropped, never respawned into
    while (G.cps.length && !practiceSafe(G.cps[G.cps.length - 1].s)) G.cps.pop();
    var fromCp = G.cps.length > 0;
    if (fromCp) G.cpRespawns++; else G.cpRespawns = 0;
    G.runBestShown = false;
    // Keep a single telemetry round open across checkpoint respawns; close & reopen only when restarting from 0%.
    if (!fromCp && G.roundOpen) closeRound(G.dead ? 'lose' : 'quit', G.s ? pct(G.s) : 0);
    if (fromCp) s = BD.clone(G.cps[G.cps.length - 1].s);
    else s = BD.newState(L);
    G.flagNext = 0; G.flagWant = false;
    while (G.flagNext < L.flags.length && L.flags[G.flagNext] <= s.x) G.flagNext++;
    s.ev = []; s.px = s.x; s.py = s.y; s.buf = 0;
    G.s = s; G.dead = false; G.deadT = 0; G.won = false; G.wonT = 0; G.winShown = false;
    G.jumpsAtStart = s.jumps; G.newBestRun = false;
    G.camY = targetCamY(s, 0, true);
    G.trail.length = 0; G.rot = 0; G.sqx = G.sqy = 1; G.flashes = {};
    G.lastCpTick = s.tick;
    G.attemptX = s.x;
    // Auto-retries after any crash (and checkpoint respawns) pause cleanly with a pulsing prompt
    // until the player presses Space/Up/Click, preventing AFK crash loops and ghost rounds.
    G.wait = !G.auto && (!!fromDeath || (G.sessionAtt > 1 && (G.practice || fromCp)));
    G.played = false; G.reported = false; G.cpWanted = false; G.jumps0 = s.jumps;
    // a jump key still held from the last try (or the menu) does nothing until it is let go
    G.latch = !G.auto && jumpHeld();
    setupTutorial(s);
    // play stats: one round spans checkpoint respawns; a fresh run defers Kit.stats.round()
    // until the player's first real jump press so idle/AFK runs never log zero-input ghost rounds.
    if (!fromCp) G.roundOpen = false;
    checkUnlocks().forEach(function (u) { toast(itemName(u)); });
  }

  /* ---------------------------------------------------------- tutorial */
  // Level 1 teaches by doing: on every fresh page load (shared school PCs rotate students),
  // the run slows down in front of each step until 3 clean jumps finish the session coach
  // (or comes back after two crashes in a row before its end).
  var takeoffCache = {};
  function setupTutorial(s) {
    var steps = G.L.def.tutorial, key = G.L.id + ':' + G.opt.haz.toFixed(3);
    // Ignore shared-PC save.tut on fresh page load so every new student gets the 3-jump coach.
    G.tutOn = !!steps && !G.auto && (!sessionTutDone || G.tutAgain);
    G.tutStep = 0;
    if (!steps) { G.tutWins = []; return; }
    if (!takeoffCache[key]) takeoffCache[key] = steps.map(function (st) { return BD.takeoff(G.L, st.x, G.opt); });
    G.tutWins = takeoffCache[key];
    // a practice respawn part-way starts at the first step still ahead
    while (G.tutStep < steps.length && s.x > steps[G.tutStep].x - 1) G.tutStep++;
  }
  function tutorialSlow(s) {
    var w = G.tutOn && G.tutWins[G.tutStep], tgt = 1;
    if (w && s.mode === 0 && s.onGround && s.x <= w.b + 0.2) {
      var d = w.a - s.x; // blocks still to go to the first good spot
      tgt = d <= 0 ? TUT_SLOW : d >= TUT_LEAD ? 1 : lerp(TUT_SLOW, 1, d / TUT_LEAD);
    }
    G.slow += (tgt - G.slow) * (tgt < G.slow ? 0.5 : 0.07);
    if (Math.abs(G.slow - 1) < 0.002) G.slow = 1;
  }
  function tutorialProgress(s) {
    var steps = G.L.def.tutorial, st = steps && steps[G.tutStep];
    if (!G.tutOn || !st || s.x < st.x + 1.2 || s.x > st.x + 6) return;
    G.tutStep++;
    sfx.cp();
    if (G.tutStep < steps.length) return;
    G.tutOn = false; G.tutAgain = false; G.tutFails = 0;
    sessionTutDone = true;
    if (!G.auto && G.tutReported) { G.tutReported = false; Kit.stats.tutorial('done'); }
    if (!save.tut) { save.tut = 1; persist('tut'); }
    popup('أحسنت!', 'أنت جاهز!', '#7dff5a');
  }
  function tutorialPrompt() {
    var s = G.s, w = G.tutOn && !G.dead && G.tutWins[G.tutStep];
    if (!w || !s.onGround || s.mode !== 0 || s.x < w.a - TUT_LEAD - 3 || s.x > w.b) return null;
    return { text: G.L.def.tutorial[G.tutStep].text, now: s.x >= w.a };
  }

  // play stats: one round stays open across checkpoint respawns; the tutorial reports its
  // start once per showing and its end when its last step is passed (tutorialProgress).
  function closeRound(outcome, score) {
    if (!G.auto && G.roundOpen) { G.roundOpen = false; Kit.stats.end(outcome, score); }
  }
  function startRound() {
    if (G.auto || G.roundOpen) return;
    G.roundOpen = true;
    if (G.tutOn && !G.tutReported) { G.tutReported = true; Kit.stats.tutorial('start'); }
    Kit.stats.round(G.L.id + (G.practice ? ':practice' : ''));
  }

  // One result per try that the player actually played: how far it got, up to TRY_GOAL_S.
  function reportTry(won) {
    if (G.auto || G.reported || !G.played) return;
    G.reported = true;
    var L = G.L, goal = Math.min(L.finishX - G.attemptX, TRY_GOAL_S * L.speed);
    dda.result(won ? 1 : goal > 0 ? Math.max(0, Math.min(1, (G.s.x - G.attemptX) / goal)) : 0);
  }

  function targetCamY(s, cur, snap) {
    var y = s.y, t = cur, top = (s.mode === 1 || s.grav < 0) ? 7.4 : 5.2;
    if (y - t > top) t = y - top;
    if (y - t < 1.2) t = Math.max(0, y - 1.2);
    if (s.onGround && s.y < 0.01 && s.grav > 0) t = 0;
    return snap ? Math.max(0, t) : t;
  }

  function cubeHigh() {
    if (scene !== 'play' || !G.s || G.dead || G.won || G.paused) return false;
    return GROUND0 + G.camY * U - (G.s.y + 0.5) * U < 300;
  }

  function jumpHeld() { return Kit.keys.anyDown(['Space', 'ArrowUp', 'KeyW']) || ptr.down; }
  function jumpPressed() { return Kit.keys.anyPressed(['Space', 'ArrowUp', 'KeyW']) || ptr.pressed; }

  function pct(s) { return Math.max(0, Math.min(100, Math.floor(s.x / G.L.finishX * 100))); }

  function killPlayer() {
    var s = G.s, L = G.L;
    G.dead = true; G.deadT = 0.42;
    var look = myLook();
    var cx = s.x + 0.5, cy = s.y + 0.5;
    burst(cx, cy, 26, { speed: 11, life: 0.8, size: 0.26, colors: [look.c1, look.c2, '#ffffff'], g: -22, drag: 0.8 });
    burst(cx, cy, 20, { speed: 16, life: 0.5, size: 0.1, color: '#ffffff', g: 0, shape: 1, drag: 2 });
    ring(cx, cy, look.c1, 0.3, 2.6, 0.45);
    // The cube pops: confetti in screen space and a mild shake. No hit-stop:
    // Kit.art.layer holds its camera on the wall clock during one, so a later
    // paused redraw would not match the frame drawn while it was frozen.
    var camX = s.x - PLAYER_SX, gy = GROUND0 + G.camY * U;
    var px = (cx - camX) * U, py = gy - cy * U;
    juice.burst(px, py, { n: 12, color: look.c1, speed: 260, life: 0.5, size: 8, shape: 'confetti' });
    juice.burst(px, py, { n: 8, color: look.c2, speed: 180, life: 0.42, size: 7, shape: 'star' });
    Kit.art.shake.add(0.45);
    if (!calm()) { G.flash = 0.45; G.flashCol = '#ffffff'; }
    sfx.die();
    save.total.jumps += s.jumps - G.jumpsAtStart; G.jumpsAtStart = s.jumps; persist('total');
    reportTry(false);
    // two crashes in a row before the tutorial's end bring its help back (a new child on this PC)
    var steps = L.def.tutorial;
    if (steps && G.played && !G.auto) {
      if (s.x < steps[steps.length - 1].x + 1.2) { if (++G.tutFails >= 2 && sessionTutDone) G.tutAgain = true; }
      else G.tutFails = 0;
    }
    var p = pct(s);
    // Keep the round open across checkpoint respawns instead of logging a full 'lose' on every checkpoint death.
    if (!G.cps.length) closeRound('lose', p); // score: % of the level reached
    var key = G.practice ? 'bestP' : 'best';
    if (p > (save[key][L.id] || 0)) {
      save[key][L.id] = p; persist(key);
      if (!G.practice && p >= 5) {
        popup('رقم قياسي جديد!', p + '%', '#ffe14d');
        sfx.best();
        // the confetti is pure decoration: calm mode keeps just the popup and the sound
        if (!calm()) burst(W / 2, 250, 40, { speed: 520, life: 1.1, size: 12, colors: ['#ffe14d', '#ff5ad1', '#3df2ff', '#7dff5a'], g: 700, screen: true, shape: 4 });
      }
    } else if (!G.practice && p >= 85) popup('قريب جدًا!', p + '%', '#ff8ad8');
    // stuck? point kids at practice mode (4th try in a row, then every 8 more, until they pass 70%)
    var tries = G.sessionAtt;
    if (!G.practice && (tries === 4 || (tries > 4 && (tries - 4) % 8 === 0)) && (save.best[L.id] || 0) < 70) toast('صعبة؟ جرّب وضع التدريب: اضغط P ثم «وضع التدريب»');
  }

  var lastBumpT = -1;
  // Popups during a live run (stars) sit behind the cube, which is always PLAYER_SX blocks from the left,
  // so they never hide the lane ahead, even upside down or in a rocket tunnel. Death popups sit centred,
  // above the "المحاولة N" text of the next attempt and just below the toast band (toasts wait for them).
  function popup(big, small, col) {
    var live = scene === 'play' && !G.dead && !G.won;
    G.popups.push({ big: big, small: small, col: col, t: 0, life: 1.6, x: live ? 180 : W / 2, y: live ? 200 : 150, centre: !live });
    // The percent / practice line also pops beside the bar. The big RTL line stays in drawPopups.
    Kit.art.pop(small || big, live ? 220 : W / 2, live ? 78 : 92, { color: col, size: live ? 30 : 36 });
  }
  function centrePopupUp() {
    for (var i = 0; i < G.popups.length; i++) if (G.popups[i].centre) return true;
    return false;
  }

  function handleEvents(s) {
    var th = G.L.theme;
    for (var i = 0; i < s.ev.length; i++) {
      var e = s.ev[i], o = e.o;
      switch (e.t) {
        case 'jump':
          G.sqx = 0.78; G.sqy = 1.25;
          squish.kick(2.4);
          burst(s.x + 0.5, s.grav > 0 ? s.y : s.y + 1, 6, { speed: 3, life: 0.3, size: 0.12, color: th.line, angle: s.grav > 0 ? -Math.PI / 2 : Math.PI / 2, spread: 1.8, g: 0 });
          sfx.jump();
          break;
        case 'land':
          var power = Math.min(1, (o || 0) / 30);
          G.sqx = 1.2 + 0.15 * power; G.sqy = 0.78 - 0.1 * power;
          squish.kick(-2.2 - power);
          burst(s.x + 0.5, s.grav > 0 ? s.y : s.y + 1, 5 + Math.round(power * 8), { speed: 3 + 3 * power, life: 0.35, size: 0.13, color: th.line, angle: s.grav > 0 ? Math.PI / 2 : -Math.PI / 2, spread: 2.6, g: s.grav > 0 ? -12 : 12 });
          if (power > 0.3) Kit.art.shake.add(Math.min(0.28, 0.08 + 0.16 * power));
          sfx.land(power);
          break;
        case 'pad':
          G.flashes[o.id] = 1;
          G.sqx = 0.7; G.sqy = 1.35;
          squish.kick(3);
          burst(o.x1 + 0.4, o.dir > 0 ? o.y1 + 0.2 : o.y2 - 0.2, 16, { speed: 7, life: 0.5, size: 0.14, color: o.kind === 'Y' ? '#ffe14d' : '#4dc3ff', angle: o.dir > 0 ? Math.PI / 2 : -Math.PI / 2, spread: 1.4, g: 0, drag: 2 });
          sfx.pad();
          break;
        case 'orb':
          G.flashes[o.id] = 1;
          var oc = orbCol(o.kind);
          ring(o.cx, o.cy, oc, 0.4, 1.7, 0.4);
          burst(o.cx, o.cy, 14, { speed: 6, life: 0.4, size: 0.13, color: oc, g: 0, drag: 3, shape: 1 });
          G.sqx = 0.75; G.sqy = 1.3;
          squish.kick(2.6);
          sfx.orb();
          break;
        case 'portal':
          G.flashes[o.id] = 1;
          if (!calm()) { G.flash = 0.35; G.flashCol = portalCol(o.kind); }
          burst(o.cx, o.cy, 18, { speed: 6, life: 0.5, size: 0.15, color: portalCol(o.kind), g: 0, jy: 2.5, drag: 2 });
          Kit.art.shake.add(0.18);
          sfx.portal();
          break;
        case 'star':
          burst(o.cx, o.cy, 22, { speed: 8, life: 0.8, size: 0.28, colors: ['#ffe14d', '#fff6b0', '#ffffff'], g: -6, shape: 4, drag: 1.5 });
          ring(o.cx, o.cy, '#ffe14d', 0.3, 1.8, 0.5);
          popup('نجمة!', popcnt(s.stars) + ' من ' + G.L.stars, '#ffe14d');
          if (!G.practice) {
            save.stars[G.L.id] = (save.stars[G.L.id] || 0) | (1 << o.idx); persist('stars');
            checkUnlocks().forEach(function (u) { toast(itemName(u)); });
          }
          sfx.star();
          break;
        case 'bump': if (menuT - lastBumpT > 0.15) { lastBumpT = menuT; sfx.bump(); } break;
        case 'die': G.deadBy = o ? o.t : 'fall'; killPlayer(); break;
        case 'win': winLevel(); break;
      }
    }
    s.ev.length = 0;
  }

  function winLevel() {
    var L = G.L, s = G.s;
    var nextWasLocked = G.li + 1 < LEVELS.length && !levelUnlocked(G.li + 1);
    closeRound('win', 100);
    G.won = true; G.wonT = 0; G.winX = s.x; G.fireT = 0;
    save.total.jumps += s.jumps - G.jumpsAtStart; G.jumpsAtStart = s.jumps; persist('total');
    reportTry(true);
    if (G.practice) { save.doneP[L.id] = true; persist('doneP'); save.bestP[L.id] = 100; persist('bestP'); G.flawlessWin = false; }
    else {
      save.done[L.id] = true; persist('done'); save.best[L.id] = 100; persist('best');
      G.flawlessWin = !G.cpRespawns;
      if (G.flawlessWin && !save.flawless[L.id]) { save.flawless[L.id] = 1; persist('flawless'); }
    }
    G.winUnlocks = checkUnlocks();
    if (nextWasLocked) G.winUnlocks.unshift({ kind: 'l', i: G.li + 1 });
    if (!calm()) { G.flash = 0.6; G.flashCol = '#ffffff'; }
    Kit.art.shake.add(0.32);
    sfx.win();
    // calm mode: no full-screen fireworks (the win panel and its stars still appear at once)
    if (calm()) sfx.firework();
    else for (var i = 0; i < 5; i++) firework(true);
  }

  function firework(big) {
    var x = 200 + Math.random() * (W - 400), y = 110 + Math.random() * 260;
    var th = G.L ? G.L.theme : themeNow;
    var cols = [['#ffe14d', '#fff6b0'], ['#ff5ad1', '#ffb3e6'], ['#3df2ff', '#b8fbff'], ['#7dff5a', '#d6ffc4'], [th.line, '#ffffff']][Math.floor(Math.random() * 5)];
    burst(x, y, big ? 46 : 34, { speed: 380, life: 1.2, size: 7, colors: cols, g: 260, screen: true, shape: 1, drag: 1.4 });
    ring(x, y, cols[0], 10, 150, 0.5, true);
    // only the fireworks of the ~2 s win fanfare crackle; the later ones behind the result panel are silent
    if (G.wonT < 2) sfx.firework();
  }

  // A checkpoint state is safe when the cube survives the next 0.75 s (real time, at this try's
  // settings) with no input at all (a rocket: holding or not), with no remembered press.
  function practiceSafe(s) {
    var t = BD.clone(s); t.ev = null; t.buf = 0;
    for (var i = 0; i < CP_LOOK; i++) { BD.tick(G.L, t, false, false, G.opt); if (t.dead) break; }
    if (!t.dead) return true;
    if (s.mode === 1) {
      t = BD.clone(s); t.ev = null; t.buf = 0;
      for (i = 0; i < CP_LOOK; i++) { BD.tick(G.L, t, true, i === 0, G.opt); if (t.dead) return false; }
      return true;
    }
    return false;
  }
  // Practice checkpoints only go where the cube stands (or a rocket flies) and is safe.
  function cpSpot(s) { return !s.dead && (s.mode === 1 || s.onGround) && practiceSafe(s); }
  function addCheckpoint(manual) {
    var s = G.s;
    if (G.dead || G.won) return;
    var c = BD.clone(s); c.ev = []; c.buf = 0;
    G.cps.push({ s: c });
    if (G.cps.length > 60) G.cps.shift();
    G.lastCpTick = s.tick;
    if (manual) { sfx.cp(); burst(s.x + 0.5, s.y + 0.5, 10, { speed: 4, life: 0.4, size: 0.14, color: '#7dff5a', g: 0, shape: 1 }); }
  }

  function updatePlay(dt) {
    var s = G.s, L = G.L;
    // keys
    if (!G.won && Kit.keys.anyPressed(['KeyP', 'Escape'])) {
      if (G.paused) resumeGame(); else pauseGame();
      return;
    }
    if (G.paused) {
      if (Kit.keys.pressed('KeyR')) { G.paused = false; show(null); restartFromStart(); }
      else if (Kit.keys.pressed('Enter')) resumeGame();
      return;
    }
    if (G.won) {
      G.wonT += dt;
      G.winX += L.speed * BD.PHYS.TIERS[s.tier] * G.opt.rate * dt;
      G.fireT -= dt;
      if (G.fireT <= 0 && G.wonT < 6 && !calm()) { firework(false); G.fireT = 0.28 + Math.random() * 0.25; }
      if (G.wonT > 1.4 && !G.winShown) showWin();
      if (G.winShown && G.wonT > 1.9) {
        if (Kit.keys.anyPressed(['Enter', 'Space'])) winNext();
        else if (Kit.keys.pressed('KeyR')) { sfx.click(); startLevel(G.li, G.practice); }
        else if (Kit.keys.pressed('Escape')) winMenu();
      }
      return;
    }
    if (Kit.keys.pressed('KeyR') && !G.dead) { restartFromStart(); return; }
    if (G.practice) {
      // Z in mid-air or just before a spike waits for the next safe spot instead of trapping the player
      if (Kit.keys.pressed('KeyZ') && !G.dead) { if (cpSpot(s)) addCheckpoint(true); else G.cpWanted = true; }
      if (Kit.keys.pressed('KeyX') && G.cps.length) { G.cps.pop(); sfx.bump(); }
    }
    if (G.dead) {
      G.deadT -= dt;
      if (G.deadT <= 0) newAttempt(true);
      return;
    }
    var held = jumpHeld(), pressed = jumpPressed();
    if (G.auto) { held = G.auto[s.tick] === '1'; pressed = held && G.auto[s.tick - 1] !== '1'; }
    else {
      // a press is a new edge, so it also ends a latch; a held key alone does nothing
      if (G.latch && (pressed || !held)) G.latch = false;
      if (G.latch) held = pressed = false;
      if (pressed) {
        G.played = true;
        if (!G.roundOpen) startRound();
      }
      if (G.wait) {
        if (!pressed) return;
        // the press that starts the run is not a jump (so it never jumps into anything)
        G.wait = false; G.latch = true; sfx.click();
        return;
      }
    }
    tutorialSlow(s);
    G.sim.rate = G.opt.rate * G.slow;
    BD.tick(L, s, held, pressed, G.sim);
    handleEvents(s);
    if (G.dead || G.won) return;
    tutorialProgress(s);
    // practice checkpoints: a wanted one (Z) at the next safe spot; automatic ones every
    // 140 ticks once the player has jumped in this try (an idle run places none)
    if (G.practice) {
      if (G.cpWanted) { if (cpSpot(s)) { G.cpWanted = false; addCheckpoint(true); } }
      else if (s.tick - G.lastCpTick > 140 && s.jumps > G.jumps0 && cpSpot(s)) addCheckpoint(false);
    } else if (!G.auto) {
      // checkpoint flags: a passed flag saves the run at the next spot that is safe to respawn on
      if (!G.flagWant && G.flagNext < L.flags.length && s.x >= L.flags[G.flagNext]) G.flagWant = true;
      if (G.flagWant && cpSpot(s)) {
        G.flagWant = false;
        while (G.flagNext < L.flags.length && L.flags[G.flagNext] <= s.x) G.flagNext++;
        addCheckpoint(true);
        popup('نقطة حفظ!', 'تكمل من هنا', '#7dff5a');
      }
      var pbPct = save.best[L.id] || 0;
      if (!G.runBestShown && pbPct > 10 && !save.done[L.id] && s.x >= L.finishX * pbPct / 100) {
        G.runBestShown = true;
        popup('تجاوزت رقمك!', 'أفضل: ' + pbPct + '%', '#ffe14d');
        sfx.cp();
      }
    }
    // visuals
    if (s.mode === 0) {
      if (!s.onGround) G.rot += 0.135 * s.grav * G.sim.rate;
      else { var tr = Math.round(G.rot / (Math.PI / 2)) * (Math.PI / 2); G.rot += (tr - G.rot) * 0.4; }
    } else {
      var ang = -Math.atan2(s.vy, L.speed * BD.PHYS.TIERS[s.tier]) * 0.9;
      G.rot += (ang - G.rot) * 0.35;
    }
    G.trail.push(s.x + 0.5, s.y + 0.5);
    if (G.trail.length > 28) G.trail.splice(0, 2);
    var look = myLook();
    if (s.mode === 0 && s.onGround && s.tick % 3 === 0) spawn({ x: s.x + 0.1, y: s.grav > 0 ? s.y + 0.05 : s.y + 0.95, vx: -2 - Math.random() * 2, vy: (Math.random() * 2) * s.grav, life: 0.35, max: 0.35, size: 0.1, color: G.L.theme.line, g: 0, rot: 0, vr: 0, shape: 0 });
    if (s.mode === 1) spawn({ x: s.x - 0.1, y: s.y + 0.45 + (Math.random() - 0.5) * 0.2, vx: -6 - Math.random() * 3, vy: (Math.random() - 0.5) * 2, life: 0.4, max: 0.4, size: 0.2, color: Math.random() < 0.5 ? '#ffb000' : look.c2, g: 0, rot: 0, vr: 5, shape: 1 });
  }

  /* ---------------------------------------------------------- demo (menus) */
  function demoAI(s) {
    function ok(h) { var t = BD.clone(s); t.ev = null; for (var i = 0; i < 26; i++) { BD.tick(demoL, t, h && i < 2, h && i === 0); if (t.dead) return false; } return true; }
    if (ok(false)) return false;
    return ok(true);
  }
  function updateDemo(dt) {
    if (!demo.s) { demo.s = BD.newState(demoL); demo.s.ev = []; }
    var s = demo.s;
    var h = s.onGround && demoAI(s);
    BD.tick(demoL, s, h, h);
    for (var i = 0; i < s.ev.length; i++) {
      var e = s.ev[i];
      if (e.t === 'jump') { demo.sqx = 0.8; demo.sqy = 1.22; squish.kick(2); }
      if (e.t === 'land') { demo.sqx = 1.2; demo.sqy = 0.8; squish.kick(-2); burst(s.x + 0.5, s.y, 6, { speed: 3, life: 0.3, size: 0.12, color: themeNow.line, angle: Math.PI / 2, spread: 2.4, g: -10 }); }
      if (e.t === 'pad') { burst(e.o.x1 + 0.4, e.o.y1 + 0.2, 12, { speed: 6, life: 0.4, size: 0.13, color: '#ffe14d', angle: Math.PI / 2, spread: 1.3, g: 0, drag: 2 }); demo.sqx = 0.7; demo.sqy = 1.3; squish.kick(2.6); }
    }
    s.ev.length = 0;
    if (s.dead) { demo.s = null; return; }
    if (!s.onGround) demo.rot = (demo.rot || 0) + 0.135;
    else { var tr = Math.round((demo.rot || 0) / (Math.PI / 2)) * (Math.PI / 2); demo.rot += (tr - demo.rot) * 0.4; }
    demo.sqx = lerp(demo.sqx || 1, 1, 0.2); demo.sqy = lerp(demo.sqy || 1, 1, 0.2);
    if (s.x > demoL.period * 8) {
      var sh = demoL.period * 6;
      s.x -= sh; s.px -= sh;
      for (var k = 0; k < parts.length; k++) if (!parts[k].screen) parts[k].x -= sh;
    }
    if (s.onGround && s.tick % 3 === 0) spawn({ x: s.x + 0.1, y: s.y + 0.05, vx: -2 - Math.random() * 2, vy: Math.random() * 2, life: 0.35, max: 0.35, size: 0.1, color: themeNow.line, g: 0, rot: 0, vr: 0, shape: 0 });
  }

  /* ============================================================ UPDATE */
  function update(dt) {
    // Paused: only the pause keys and the toast run. Particles, pop-ups, flashes and the
    // menuT-driven bob/swirl hold still, so the paused frame never needs redrawing.
    if (scene === 'play' && G.paused) {
      updatePlay(dt);
      updateToast(dt);
      Kit.keys.endFrame(); ptr.endFrame();
      return;
    }
    menuT += dt;
    if (themeFade) { themeFade.t += dt * 2.5; if (themeFade.t >= 1) themeFade = null; }
    if (scene === 'play') updatePlay(dt);
    else {
      updateDemo(dt);
      var k = Kit.keys;
      if (scene === 'title') {
        if (k.anyPressed(['Enter', 'Space'])) { sfx.click(); goSelect(); }
        else if (k.pressed('KeyC')) { sfx.click(); goGarage(); }
      } else if (scene === 'select') {
        if (k.anyPressed(['ArrowLeft', 'KeyA'])) selMove(-1);
        else if (k.anyPressed(['ArrowRight', 'KeyD'])) selMove(1);
        else if (k.anyPressed(['Enter', 'Space'])) trySelectPlay(false);
        else if (k.anyPressed(['Escape', 'Backspace'])) { sfx.click(); goTitle(); }
      } else if (scene === 'garage') {
        if (k.anyPressed(['Escape', 'Backspace'])) { sfx.click(); markGarageSeen(); goTitle(); }
      }
    }
    // shared visuals
    updateParts(dt);
    Kit.art.shake.update(dt);
    squish.update(dt);
    juice.update(dt);
    Kit.art.pop.update(dt);
    Kit.art.flash.update(dt);
    G.sqx = lerp(G.sqx, 1, 0.2); G.sqy = lerp(G.sqy, 1, 0.2);
    G.flash = Math.max(0, G.flash - dt * 1.8);
    for (var id in G.flashes) { G.flashes[id] -= dt * 3; if (G.flashes[id] <= 0) delete G.flashes[id]; }
    for (var i = G.popups.length - 1; i >= 0; i--) { G.popups[i].t += dt; if (G.popups[i].t > G.popups[i].life) G.popups.splice(i, 1); }
    G.blinkT -= dt; if (G.blinkT < 0) { G.blink = 0.12; G.blinkT = 2 + Math.random() * 3; }
    G.blink = Math.max(0, G.blink - dt);
    if (G.previewHop) G.previewHop = Math.max(0, G.previewHop - dt * 2);
    if (scene === 'play' && G.s) {
      var tgt = targetCamY(G.s, G.camY, false);
      G.camY += (tgt - G.camY) * 0.09;
      if (G.camY < 0.001) G.camY = Math.max(0, G.camY);
    } else if (demo.s) demo.camY = 0;
    updateToast(dt);
    Kit.keys.endFrame(); ptr.endFrame();
  }

  /* ============================================================ RENDER */
  var gradCache = {}, patCache = {}, patM = null;
  var farSpr, midSpr, nearSpr, farL, midL, nearL, layerKey = '', layerTheme = null;
  function mixHex(a, b, t) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = Math.round(lerp(pa >> 16, pb >> 16, t)), g = Math.round(lerp((pa >> 8) & 255, (pb >> 8) & 255, t)), bl = Math.round(lerp(pa & 255, pb & 255, t));
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1);
  }
  function curTheme() {
    if (!themeFade) return themeNow;
    var f = themeFade.from, t = themeNow, k = Math.min(1, themeFade.t), o = {};
    for (var key in t) if (typeof t[key] === 'string' && t[key][0] === '#' && f[key]) o[key] = mixHex(f[key], t[key], k); else o[key] = t[key];
    return o;
  }

  function beatInfo(song, time) {
    var b = time * song.bpm / 60;
    var frac = b - Math.floor(b);
    var bar = Math.floor(b / 4);
    var sec = BD.songSection(song, bar);
    var amp = sec === 0 ? 0.55 : sec === 2 ? 1 : 0.8, glow = Math.exp(-frac * 5) * amp;
    // pulse moves and grows things on the beat; tint only brightens glows and outlines.
    // calm: everything that pulses or hops on the beat (and the title logo) holds still,
    // and the beat still shows as colour alone
    if (calm()) return { pulse: 0, tint: glow, beat: 0, sec: sec, frac: frac };
    return { pulse: glow, tint: glow, beat: Math.floor(b), sec: sec, frac: frac };
  }

  function modp(a, n) { a %= n; return a < 0 ? a + n : a; }
  function fillSky(th) {
    var gk = th.bg1 + th.bg2, g = gradCache[gk];
    if (!g) {
      if (Object.keys(gradCache).length > 12) gradCache = {};
      g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, th.bg1); g.addColorStop(1, th.bg2);
      gradCache[gk] = g;
    }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function repaint(spr, fn) {
    var c = spr.canvas.getContext('2d'), sx = spr.canvas.width / spr.w, sy = spr.canvas.height / spr.h;
    c.setTransform(sx, 0, 0, sy, 0, 0);
    c.clearRect(0, 0, spr.w, spr.h);
    c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    fn(c, spr.w, spr.h);
  }
  function paintFar(c, w, h) {
    var th = layerTheme, i, x, y, s;
    // Sparkling synthwave stars + glowing retro arcade sun orb
    for (i = 0; i < 24; i++) {
      x = hash(i * 19 + 3) * w; y = hash(i * 29 + 7) * h * 0.56; s = 2 + hash(i * 13) * 3.5;
      c.globalAlpha = 0.45 + hash(i * 5) * 0.45;
      c.fillStyle = i % 3 ? '#fff' : th.line;
      c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
    }
    var sg = c.createLinearGradient(0, h * 0.16, 0, h * 0.62);
    sg.addColorStop(0, '#ffe14d'); sg.addColorStop(0.55, th.deco); sg.addColorStop(1, th.bg2);
    c.globalAlpha = 0.52; c.fillStyle = sg;
    c.beginPath(); c.arc(w * 0.5, h * 0.46, 130, 0, TAU); c.fill();
    // Crisp neon synth mountain ridges
    c.globalAlpha = 0.88; c.fillStyle = Kit.art.shade(th.bg1, -0.32);
    c.beginPath(); c.moveTo(0, h);
    for (i = 0; i <= 16; i++) {
      x = i / 16 * w;
      y = h * (i % 2 ? 0.57 + hash(i * 11) * 0.09 : 0.72 + hash(i * 7) * 0.05);
      c.lineTo(x, y);
    }
    c.lineTo(w, h); c.closePath(); c.fill();
    c.globalAlpha = 0.55; c.strokeStyle = th.deco; c.lineWidth = 4; c.stroke();
    c.globalAlpha = 1;
  }
  function paintMid(c, w, h) {
    var th = layerTheme, slot = 128, n = Math.round(w / slot), i, bw, bh, x;
    for (i = 0; i < n; i++) {
      bw = 66 + (hash(i * 5) * 38 | 0); bh = 68 + hash(i * 9) * (h - 76);
      x = i * slot + (slot - bw) / 2;
      c.globalAlpha = 0.92; c.fillStyle = Kit.art.shade(th.bg1, -0.18);
      Kit.art.round(c, x, h - bh, bw, bh + 26, 10); c.fill();
      // Glowing neon roof trim & spire
      c.globalAlpha = 0.85; c.fillStyle = i % 2 ? th.line : th.deco;
      c.fillRect(x + 6, h - bh, bw - 12, 4);
      if (i % 3 === 0) c.fillRect(x + bw / 2 - 2, h - bh - 22, 4, 22);
      // Crisp bright arcade windows
      c.globalAlpha = 0.58; c.fillStyle = i % 2 ? th.line : th.accent;
      for (var wy = h - bh + 16; wy < h - 18; wy += 22)
        for (var wx = x + 12; wx < x + bw - 14; wx += 18) c.fillRect(wx, wy, 7, 10);
    }
    c.globalAlpha = 1;
  }
  function paintNear(c, w, h) {
    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.45, layerTheme.line);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    c.globalAlpha = 0.55; c.fillStyle = g; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
  }
  function syncLayers(th) {
    var key = th.bg1 + th.line + th.deco + th.bg2;
    layerTheme = th;
    if (!farL) {
      farSpr = Kit.art.sprite('bd-far', W, H, function (c, w, h) { paintFar(c, w, h); }, { scale: 0.4 });
      midSpr = Kit.art.sprite('bd-mid', W, 200, function (c, w, h) { paintMid(c, w, h); }, { scale: 0.7 });
      nearSpr = Kit.art.sprite('bd-near', W, 64, function (c, w, h) { paintNear(c, w, h); }, { scale: 0.5 });
      farL = Kit.art.layer(farSpr, 0.14);
      midL = Kit.art.layer(midSpr, 0.42);
      nearL = Kit.art.layer(nearSpr, 0.88);
      layerKey = key;
      return;
    }
    if (key === layerKey) return;
    layerKey = key;
    repaint(farSpr, paintFar); repaint(midSpr, paintMid); repaint(nearSpr, paintNear);
  }
  // One horizontal band of a parallax layer, clipped so the wrap tile above it is not drawn.
  function drawBand(layer, camX, y, h) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, y, W, h); ctx.clip();
    ctx.translate(0, y);
    layer.draw(ctx, camX, 0);
    ctx.restore();
  }
  function beatAlpha(bi) { return Kit.art.quality.tier === 0 ? 1 : (0.8 + 0.2 * bi.tint); }

  function drawBackground(th, t, bi, camX, camY) {
    // One full-canvas gradient (the paint marker). Layers cross-fade only between two baked themes.
    if (themeFade && themeFade.from) {
      fillSky(themeFade.from);
      ctx.save(); ctx.globalAlpha = Math.min(1, themeFade.t); fillSky(themeNow); ctx.restore();
    } else fillSky(themeNow);
    syncLayers(themeNow);
    var gy = GROUND0 + camY * U;
    ctx.save();
    ctx.globalAlpha = beatAlpha(bi);
    farL.draw(ctx, camX * U, -camY * U);
    ctx.globalAlpha = beatAlpha(bi) * 0.95;
    if (gy < H + 40 && gy > 80) {
      drawBand(midL, camX * U, gy - 200, 200);
      // Beat-pulsing neon equalizer bars along the horizon!
      ctx.globalAlpha = 0.24 + 0.22 * bi.tint;
      for (var eq = 0; eq < 16; eq++) {
        var eh = 20 + (hash(eq * 17) * 52 + bi.pulse * 44) * (0.65 + 0.35 * Math.sin(eq * 1.4 + bi.beat));
        ctx.fillStyle = eq % 2 ? th.line : th.deco;
        ctx.fillRect(eq * 80 + 18, gy - eh, 44, eh);
      }
    }
    ctx.restore();
  }

  function groundSpr(th) {
    return Kit.art.sprite('bd-gnd:' + th.ground1 + th.ground2, 16, 200, function (c, w, h) {
      var g = c.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, th.ground1); g.addColorStop(1, th.ground2);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    });
  }
  function tileSpr(th) {
    var tw = U * 2;
    return Kit.art.sprite('bd-tile:' + th.line, tw * 2, tw, function (c, w, h) {
      c.strokeStyle = hexA(th.line, 0.2); c.lineWidth = 3;
      Kit.art.round(c, 8, 10, tw - 16, tw - 20, 12); c.stroke();
      Kit.art.round(c, tw + 8, 10, tw - 16, tw - 20, 12); c.stroke();
    });
  }
  function drawGround(th, camX, camY, bi) {
    var gy = GROUND0 + camY * U;
    if (gy >= H) return;
    th = themeNow;
    var spr = groundSpr(th), gh = Math.min(220, H - gy);
    if (spr.canvas) ctx.drawImage(spr.canvas, 0, gy, W, gh);
    if (gy + gh < H) { ctx.fillStyle = th.ground2; ctx.fillRect(0, gy + gh, W, H - gy - gh); }
    var tiles = tileSpr(th);
    if (tiles.canvas) {
      var tw = tiles.w, off = modp(camX * U, tw), x;
      ctx.save(); ctx.beginPath(); ctx.rect(0, gy, W, H - gy); ctx.clip();
      for (x = -off; x < W; x += tw) ctx.drawImage(tiles.canvas, x, gy + 4, tw, tiles.h);
      ctx.restore();
    }
    if (Kit.art.quality.tier >= 1) Kit.art.gloss(ctx, 0, gy, W, 28);
    if (nearL && gy > 20) {
      ctx.save(); ctx.globalAlpha = beatAlpha(bi) * 0.85;
      drawBand(nearL, camX * U, gy - 30, 64);
      ctx.restore();
    }
    ctx.strokeStyle = th.line;
    ctx.globalAlpha = Kit.art.quality.tier === 0 ? 0.55 : (0.3 + 0.4 * bi.tint); ctx.lineWidth = 12;
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(W, gy); ctx.stroke();
  }

  function orbCol(k) { return k === 'o' ? '#ffe14d' : k === 'p' ? '#ff6bd6' : '#4dc3ff'; }
  function portalCol(k) { return { G: '#ffb300', N: '#35c6ff', R: '#ff4fd8', C: '#7dff5a', '1': '#ff9f40', '2': '#4dc3ff', '3': '#7dff5a', '4': '#ff4fd8' }[k]; }

  function paintCandy(c, w, h, th, tier) {
    var r = Math.min(14, w * 0.2, h * 0.42);
    if (tier >= 1) {
      var glow = Kit.art.glow(th.blockLine, Math.round(Math.min(w, h) * 0.55) || 16);
      if (glow.canvas) {
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.9;
        c.drawImage(glow.canvas, -w * 0.04, -h * 0.06, w * 1.08, h * 1.1); c.restore();
      }
    }
    Kit.art.round(c, 2, 2, w - 4, h - 4, r);
    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, Kit.art.shade(th.blockLine, 0.2));
    g.addColorStop(0.38, Kit.art.shade(th.block, 0.58));
    g.addColorStop(1, Kit.art.shade(th.block, -0.08));
    Kit.art.outlined(c, g, 3.5);
    Kit.art.gloss(c, 6, 4, w - 12, h * 0.42);
    c.globalAlpha = 0.9; c.fillStyle = Kit.art.shade(th.block, -0.15);
    Kit.art.round(c, w * 0.22, h * 0.28, w * 0.56, h * 0.42, r * 0.4); c.fill();
    c.globalAlpha = 1; c.strokeStyle = th.blockLine; c.lineWidth = Math.max(2, w * 0.05);
    c.stroke();
  }
  function paintSpike(c, w, h, th, dir, tier) {
    if (tier >= 1) {
      var glow = Kit.art.glow(th.spike, 18);
      if (glow.canvas) {
        c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.65;
        c.drawImage(glow.canvas, w * 0.12, h * 0.12, w * 0.76, h * 0.76); c.restore();
      }
    }
    c.beginPath();
    if (dir > 0) {
      c.moveTo(w * 0.16, h * 0.94);
      c.quadraticCurveTo(w * 0.5, h * 0.02, w * 0.84, h * 0.94);
      c.quadraticCurveTo(w * 0.5, h * 0.7, w * 0.16, h * 0.94);
    } else {
      c.moveTo(w * 0.16, h * 0.06);
      c.quadraticCurveTo(w * 0.5, h * 0.98, w * 0.84, h * 0.06);
      c.quadraticCurveTo(w * 0.5, h * 0.3, w * 0.16, h * 0.06);
    }
    var g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, Kit.art.shade(th.spike, dir > 0 ? 0.35 : -0.1));
    g.addColorStop(1, Kit.art.shade(th.spike, dir > 0 ? -0.12 : 0.35));
    Kit.art.outlined(c, g, 3);
    var ey = dir > 0 ? h * 0.62 : h * 0.4, flip = dir > 0 ? 1 : -1;
    c.fillStyle = Kit.art.pal.ink;
    c.beginPath(); c.arc(w * 0.4, ey - 7 * flip, 2.4, 0, TAU); c.arc(w * 0.6, ey - 7 * flip, 2.4, 0, TAU); c.fill();
    c.strokeStyle = Kit.art.pal.ink; c.lineWidth = Math.max(2, w * 0.06); c.lineCap = 'round';
    c.beginPath(); c.moveTo(w * 0.38, ey); c.quadraticCurveTo(w * 0.5, ey + 7 * flip, w * 0.62, ey); c.stroke();
  }
  function blockPattern(th, phaseX, phaseY) {
    var tier = Kit.art.quality.tier;
    var spr = Kit.art.sprite('bd-blk:' + th.block + th.blockLine + tier, U, U, function (c, w, h) { paintCandy(c, w, h, th, tier); });
    if (!spr.canvas || !ctx.createPattern) return null;
    var key = th.block + th.blockLine + tier + ':' + spr.canvas.width, pat = patCache[key];
    if (!pat) { pat = ctx.createPattern(spr.canvas, 'repeat'); if (pat) patCache[key] = pat; }
    if (!pat || typeof DOMMatrix !== 'function') return pat;
    if (!patM) patM = new DOMMatrix();
    var scx = spr.w / spr.canvas.width, scy = spr.h / spr.canvas.height;
    patM.a = scx; patM.b = 0; patM.c = 0; patM.d = scy; patM.e = phaseX; patM.f = phaseY;
    pat.setTransform(patM);
    return pat;
  }
  function slabSprite(th) {
    var tier = Kit.art.quality.tier;
    return Kit.art.sprite('bd-slab:' + th.block + th.blockLine + tier, U, U * 0.5, function (c, w, h) { paintCandy(c, w, h, th, tier); }, { pad: 2 });
  }
  function spikeSprite(th, dir, mini) {
    var tier = Kit.art.quality.tier, w = mini ? U * 0.62 : U * 0.86, h = mini ? U * 0.5 : U * 0.9;
    return Kit.art.sprite('bd-spk:' + (dir > 0 ? 'u' : 'd') + (mini ? 'm' : '') + th.spike + tier, w, h, function (c, ww, hh) { paintSpike(c, ww, hh, th, dir, tier); }, { pad: 3 });
  }

  function drawLevel(L, th, camX, camY, t, bi, s, savedStars) {
    var gy = GROUND0 + camY * U;
    function sx(x) { return (x - camX) * U; }
    function sy(y) { return gy - y * U; }
    var c0 = Math.max(0, Math.floor(camX) - 1), c1 = Math.min(L.cols.length - 1, Math.floor(camX + W / U) + 2);
    var c, i, o, list;
    var used = s ? s.used : [];
    // Sprites are keyed by the discrete theme so a 0.4 s fade does not rebake every frame.
    th = themeNow;
    ctx.beginPath();
    for (c = c0; c <= c1; c++) {
      list = L.cols[c];
      for (i = 0; i < list.length; i++) { o = list[i]; if (o.t === 'block' && o.c0 === c) ctx.rect(sx(o.x1), sy(o.y2), U, U); }
    }
    var pat = blockPattern(th, modp(-camX * U, U), modp(gy, U));
    ctx.fillStyle = pat || th.block;
    ctx.fill();
    var slab = slabSprite(th);
    for (c = c0; c <= c1; c++) {
      list = L.cols[c];
      for (i = 0; i < list.length; i++) {
        o = list[i];
        if (o.t === 'slab' && o.c0 === c) Kit.art.blit(ctx, slab, sx(o.x1) + U / 2, sy(o.y2) + slab.h / 2);
        else if (o.haz && o.c0 === c) {
          var sp = spikeSprite(th, o.dir, o.t === 'mini');
          var cy = o.dir > 0 ? sy(o.r) - sp.h / 2 : sy(o.r + 1) + sp.h / 2;
          Kit.art.blit(ctx, sp, sx(o.c) + U / 2, cy);
        }
      }
    }
    // --- pads, orbs, portals, stars
    for (c = c0; c <= c1; c++) {
      list = L.cols[c];
      for (i = 0; i < list.length; i++) {
        o = list[i]; if (o.c0 !== c || o.solid || o.haz) continue;
        var fl = G.flashes[o.id] || 0;
        if (o.t === 'pad') drawPad(o, sx(o.c + 0.5), o.dir > 0 ? sy(o.r) : sy(o.r + 1), bi, fl, t);
        else if (o.t === 'orb') drawOrb(o, sx(o.cx), sy(o.cy), bi, fl, t, used.indexOf(o.id) >= 0);
        else if (o.t === 'portal') drawPortal(o, sx(o.cx), sy(o.cy), bi, fl, t);
        else if (o.t === 'star') {
          if (s && (s.stars & (1 << o.idx))) continue;
          drawStar(sx(o.cx), sy(o.cy) + Math.sin(t * 3 + o.idx) * 5, t, !!(savedStars & (1 << o.idx)), bi);
        }
      }
    }
    // --- finish gate
    var fx = sx(L.finishX);
    if (fx < W + 100) {
      ctx.save();
      var gg = ctx.createLinearGradient(fx - 140, 0, fx + 40, 0);
      gg.addColorStop(0, 'rgba(255,255,255,0)'); gg.addColorStop(1, hexA(th.line, 0.55));
      ctx.fillStyle = gg; ctx.fillRect(fx - 140, 0, 180, gy);
      var sq = 20;
      for (var yy = 0; yy * sq < gy; yy++) {
        for (var xx = 0; xx < 2; xx++) {
          ctx.fillStyle = (xx + yy) % 2 ? '#ffffff' : '#1b1033';
          ctx.fillRect(fx + xx * sq, gy - (yy + 1) * sq, sq, sq);
        }
      }
      ctx.restore();
    }
  }

  function drawPad(o, x, y, bi, fl, t) {
    var col = o.kind === 'Y' ? '#ffe14d' : '#4dc3ff';
    var d = o.dir;
    ctx.save(); ctx.translate(x, y); if (d < 0) ctx.scale(1, -1);
    var w = U * 0.42 * (1 + 0.1 * bi.pulse + fl * 0.3), h = U * 0.22 * (1 + fl * 0.6);
    ctx.globalAlpha = 0.3 + 0.3 * bi.pulse;
    ctx.fillStyle = col;
    for (var k = 0; k < 3; k++) {
      var ph = ((t * 1.6 + k / 3) % 1);
      ctx.globalAlpha = (1 - ph) * 0.5;
      ctx.fillRect(-w * 0.6 + k * w * 0.5, -h - ph * U * 0.9, 4, 10);
    }
    ctx.globalAlpha = 1;
    ctx.beginPath(); ctx.ellipse(0, 0, w, h, 0, Math.PI, 0); ctx.closePath();
    ctx.fillStyle = col; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#1b1033'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(-w * 0.5, -h * 0.7, w * 0.5, 3);
    ctx.restore();
  }
  function drawOrb(o, x, y, bi, fl, t, used) {
    var col = orbCol(o.kind);
    var r = U * 0.3;
    ctx.save(); ctx.translate(x, y);
    ctx.globalAlpha = used ? 0.35 : 1;
    ctx.strokeStyle = col; ctx.lineWidth = 4;
    ctx.globalAlpha *= 0.55 + 0.3 * bi.tint;
    ctx.beginPath(); ctx.arc(0, 0, U * 0.5 * (1 + 0.14 * bi.pulse), 0, TAU); ctx.stroke();
    ctx.globalAlpha = used ? 0.35 : 1;
    ctx.fillStyle = col; ctx.beginPath(); ctx.arc(0, 0, r * (1 + fl * 0.5), 0, TAU); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = Kit.art.pal.ink; ctx.stroke();
    Kit.art.gloss(ctx, -r, -r * 0.95, r * 2, r);
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.35, r * 0.3, 0, TAU); ctx.fill();
    if (o.kind === 'b') {
      ctx.strokeStyle = '#1b1033'; ctx.lineWidth = 3; ctx.beginPath();
      ctx.moveTo(0, -r * 0.55); ctx.lineTo(0, r * 0.55); ctx.moveTo(-r * 0.3, -r * 0.25); ctx.lineTo(0, -r * 0.55); ctx.lineTo(r * 0.3, -r * 0.25);
      ctx.moveTo(-r * 0.3, r * 0.25); ctx.lineTo(0, r * 0.55); ctx.lineTo(r * 0.3, r * 0.25); ctx.stroke();
    }
    ctx.restore();
  }
  function drawPortal(o, x, y, bi, fl, t) {
    var col = portalCol(o.kind), k = o.kind;
    ctx.save(); ctx.translate(x, y);
    if (k >= '1' && k <= '4') {
      var n = +k;
      ctx.lineJoin = 'round'; ctx.lineCap = 'round';
      for (var j = 0; j < n; j++) {
        var ox = (j - (n - 1) / 2) * U * 0.34 + Math.sin(t * 8 + j) * 2;
        ctx.beginPath(); ctx.moveTo(ox - U * 0.18, -U * 0.8); ctx.lineTo(ox + U * 0.2, 0); ctx.lineTo(ox - U * 0.18, U * 0.8);
        ctx.strokeStyle = '#1b1033'; ctx.lineWidth = 16; ctx.stroke();
        ctx.strokeStyle = col; ctx.lineWidth = 10; ctx.stroke();
      }
      ctx.restore(); return;
    }
    var rw = U * 0.55, rh = U * 1.5 * (1 + 0.05 * bi.pulse + fl * 0.2);
    ctx.fillStyle = hexA(col, 0.18 + 0.1 * bi.tint);
    ctx.beginPath(); ctx.ellipse(0, 0, rw, rh, 0, 0, TAU); ctx.fill();
    ctx.lineWidth = 14; ctx.strokeStyle = '#1b1033'; ctx.stroke();
    ctx.lineWidth = 9; ctx.strokeStyle = col; ctx.stroke();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.ellipse(0, 0, rw - 9, rh - 9, 0, 0, TAU); ctx.stroke();
    // swirling dots
    for (var q = 0; q < 5; q++) {
      var a = t * 3 + q * TAU / 5;
      ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.7;
      ctx.beginPath(); ctx.arc(Math.cos(a) * rw * 0.5, Math.sin(a) * rh * 0.6, 3, 0, TAU); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // icon
    ctx.lineWidth = 5; ctx.strokeStyle = '#1b1033'; ctx.fillStyle = col; ctx.lineJoin = 'round';
    if (k === 'G' || k === 'N') {
      var dir = k === 'G' ? -1 : 1;
      ctx.beginPath();
      ctx.moveTo(-6, -dir * 16); ctx.lineTo(6, -dir * 16); ctx.lineTo(6, 0); ctx.lineTo(14, 0);
      ctx.lineTo(0, dir * 18); ctx.lineTo(-14, 0); ctx.lineTo(-6, 0); ctx.closePath();
      ctx.stroke(); ctx.fill();
    } else if (k === 'R') {
      ctx.save(); ctx.scale(0.55, 0.55); BD.drawRocket(ctx, U, 'smile', col, '#ffffff', t); ctx.restore();
    } else if (k === 'C') {
      ctx.fillRect(-12, -12, 24, 24); ctx.strokeRect(-12, -12, 24, 24);
    }
    ctx.restore();
  }
  function drawStar(x, y, t, ghost, bi) {
    if (Kit.art.quality.tier >= 1) {
      var gl = Kit.art.glow(ghost ? '#9fd8ff' : '#ffe14d', 22);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      Kit.art.blit(ctx, gl, x, y, { alpha: 0.35 + 0.2 * bi.tint });
      ctx.restore();
    }
    ctx.save(); ctx.translate(x, y); ctx.rotate(calm() ? 0 : Math.sin(t * 2) * 0.25);
    var r = U * 0.42 * (1 + 0.08 * bi.pulse);
    ctx.globalAlpha = 0.35 + 0.2 * bi.tint;
    ctx.fillStyle = ghost ? '#9fd8ff' : '#ffe14d';
    ctx.beginPath(); ctx.arc(0, 0, r * 1.25, 0, TAU); ctx.fill();
    ctx.globalAlpha = ghost ? 0.6 : 1;
    BD.starPath(ctx, 0, 0, r, r * 0.46, 5, 0);
    ctx.fillStyle = ghost ? '#cfeaff' : '#ffe14d'; ctx.fill();
    ctx.lineWidth = 3.5; ctx.strokeStyle = ghost ? '#3a6d9a' : '#8a5a00'; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.beginPath(); ctx.arc(-r * 0.15, -r * 0.2, r * 0.14, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function cubeSpr(look, blink) {
    return Kit.art.sprite('bd-cube:' + look.face + look.c1 + look.c2 + blink, U, U, function (c, w, h) {
      c.translate(w / 2, h / 2);
      BD.drawCube(c, w, look.face, look.c1, look.c2, blink);
    }, { pad: 8 });
  }
  function trailDot(color) {
    return Kit.art.sprite('bd-dot:' + color, 16, 16, function (c, w, h) {
      c.fillStyle = color; c.beginPath(); c.arc(w / 2, h / 2, w * 0.46, 0, TAU); c.fill();
    });
  }
  function drawPlayer(s, x, y, camX, gy, rot, sqx, sqy, look, t) {
    var cx = (x + 0.5 - camX) * U, cy = gy - (y + 0.5) * U;
    var tr = s === G.s && !G.won ? G.trail : null;
    if (tr && tr.length > 4) {
      var dot = trailDot(look.c2), i, k, sz;
      if (dot.canvas) for (i = 2; i < tr.length; i += 4) {
        k = i / tr.length; sz = 7 + k * 14; ctx.globalAlpha = k * 0.55;
        ctx.drawImage(dot.canvas, (tr[i] - camX) * U - sz / 2, gy - tr[i + 1] * U - sz / 2, sz, sz);
      }
      ctx.globalAlpha = 1;
    }
    if (s.mode === 0) Kit.art.shadow(ctx, cx - U * 0.46, cy - U * 0.15, U * 0.92, U * 0.72, 0.4);
    ctx.save();
    ctx.translate(cx, cy);
    if (s.mode === 0) {
      var gs = s.grav, syS = sqy * squish.sy;
      ctx.translate(0, gs * (1 - syS) * U / 2);
      ctx.scale(sqx * squish.sx, syS);
      if (gs < 0) ctx.scale(1, -1);
      ctx.rotate(rot * gs);
      var spr = cubeSpr(look, G.blink > 0 ? 1 : 0);
      if (spr.canvas) {
        var dw = spr.w + spr.ox * 2, dh = spr.h + spr.oy * 2;
        ctx.drawImage(spr.canvas, -dw / 2, -dh / 2, dw, dh);
      }
    } else {
      ctx.rotate(rot);
      if (s.grav < 0) ctx.scale(1, -1);
      ctx.scale(squish.sx, squish.sy);
      BD.drawFlame(ctx, U, calm() ? 0 : t);
      BD.drawRocket(ctx, U, look.face, look.c1, look.c2, calm() ? 0 : t, true);
    }
    ctx.restore();
  }

  // The normal mode's checkpoint flags: a waving green flag where the run was saved (the
  // flags still ahead are marked on the progress bar).
  function drawFlags(L, s, camX, gy, t) {
    var wave = calm() ? 0 : Math.sin(t * 6) * 4, i, fx, fy;
    function flag(x, y) {
      ctx.fillStyle = '#f2f2f2'; ctx.fillRect(x - 2, y - 92, 5, 92);
      ctx.fillStyle = '#7dff5a'; ctx.strokeStyle = '#0a4a26'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(x + 3, y - 92); ctx.quadraticCurveTo(x + 24, y - 88 + wave, x + 44, y - 78);
      ctx.lineTo(x + 3, y - 62); ctx.closePath(); ctx.fill(); ctx.stroke();
    }
    for (i = 0; i < G.cps.length; i++) {
      var cp = G.cps[i].s;
      fx = (cp.x + 0.5 - camX) * U; fy = cp.grav > 0 ? gy - cp.y * U : gy - (cp.y + 1) * U + 92;
      if (fx > -60 && fx < W + 60) flag(fx, fy);
    }
    var pb = save.best[L.id] || 0;
    if (pb > 10 && !save.done[L.id]) {
      var pbx = (L.finishX * pb / 100 + 0.5 - camX) * U;
      if (pbx > -110 && pbx < W + 110) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,225,77,0.45)'; ctx.lineWidth = 3;
        ctx.setLineDash([7, 7]);
        ctx.beginPath(); ctx.moveTo(pbx, gy - 150); ctx.lineTo(pbx, gy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = '#fff5b0'; ctx.fillRect(pbx - 2, gy - 104, 5, 104);
        ctx.fillStyle = '#ffe14d'; ctx.strokeStyle = '#6a3b00'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(pbx + 3, gy - 104); ctx.quadraticCurveTo(pbx + 24, gy - 100 + wave, pbx + 44, gy - 90);
        ctx.lineTo(pbx + 3, gy - 74); ctx.closePath(); ctx.fill(); ctx.stroke();
        var lbl = 'أفضل: ' + pb + '%';
        ctx.font = '700 18px Fredoka, "Segoe UI", sans-serif';
        var lw = Math.max(88, ctx.measureText(lbl).width + 22);
        ctx.fillStyle = 'rgba(16,10,48,0.88)'; BD.rr(ctx, pbx - lw / 2, gy - 138, lw, 30, 15); ctx.fill();
        ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffe14d'; ctx.stroke();
        ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillStyle = '#ffe14d'; ctx.fillText(lbl, pbx, gy - 122);
        ctx.restore();
      }
    }
  }

  function drawHUD(L, s, t) {
    // progress bar
    var p = s.x / L.finishX; if (p > 1) p = 1;
    var bw = 440, bx = (W - bw) / 2, by = 18, bh = 18;
    ctx.fillStyle = 'rgba(10,5,40,0.6)'; BD.rr(ctx, bx - 4, by - 4, bw + 8, bh + 8, 13); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = Kit.art.pal.ink; ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; BD.rr(ctx, bx, by, bw, bh, 9); ctx.fill();
    var best = (G.practice ? save.bestP : save.best)[L.id] || 0;
    var showPb = !G.practice && best > 10 && !save.done[L.id];
    if (best > 0) {
      var bxp = bx + bw * best / 100;
      ctx.fillStyle = showPb ? '#ffe14d' : 'rgba(255,255,255,0.35)';
      ctx.fillRect(bxp - 2, by - (showPb ? 5 : 3), 4, bh + (showPb ? 10 : 6));
      if (showPb) {
        ctx.beginPath(); ctx.moveTo(bxp, by - 11); ctx.lineTo(bxp + 5, by - 5); ctx.lineTo(bxp - 5, by - 5); ctx.closePath();
        ctx.fill();
      }
    }
    var flagsAt = G.practice ? [] : L.flags;
    if (p > 0.005) {
      var span = Math.max(bh, bw * p);
      ctx.fillStyle = G.practice ? '#35c6ff' : '#7dff5a';
      BD.rr(ctx, bx, by, span, bh, 9); ctx.fill();
      Kit.art.gloss(ctx, bx, by, span, bh);
      if (Kit.art.quality.tier >= 1) {
        var travel = calm() ? span * 0.32 : ((t * 80) % (span + 28)) - 14;
        ctx.save(); ctx.beginPath(); ctx.rect(bx, by, span, bh); ctx.clip();
        ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(bx + travel, by + 1, 12, bh - 2); ctx.restore();
      }
    }
    for (var fi = 0; fi < flagsAt.length; fi++) {
      var fxp = bx + bw * flagsAt[fi] / L.finishX;
      ctx.fillStyle = fi < G.flagNext ? '#0a4a26' : '#ffffff';
      ctx.fillRect(fxp - 1.5, by - 7, 3, bh + 7);
      ctx.beginPath(); ctx.moveTo(fxp + 1.5, by - 7); ctx.lineTo(fxp + 11, by - 3); ctx.lineTo(fxp + 1.5, by + 1); ctx.closePath();
      ctx.fillStyle = fi < G.flagNext ? '#7dff5a' : '#ffffff'; ctx.fill();
    }
    ctx.font = '700 26px Fredoka, "Segoe UI", sans-serif';
    ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    var txt = Math.floor(p * 100) + '%';
    ctx.strokeText(txt, bx + bw + 16, by + bh / 2 + 1); ctx.fillStyle = '#fff'; ctx.fillText(txt, bx + bw + 16, by + bh / 2 + 1);
    // stars this run
    if (!G.practice) {
      for (var i = 0; i < L.stars; i++) {
        var got = s.stars & (1 << i), saved = (save.stars[L.id] || 0) & (1 << i);
        ctx.save(); ctx.translate(bx - 90 + i * 30, by + bh / 2);
        BD.starPath(ctx, 0, 0, 12, 5.5, 5, 0);
        ctx.fillStyle = got ? '#ffe14d' : saved ? 'rgba(159,216,255,0.5)' : 'rgba(0,0,0,0.35)'; ctx.fill();
        ctx.lineWidth = 2; ctx.strokeStyle = got ? '#8a5a00' : 'rgba(255,255,255,0.4)'; ctx.stroke();
        ctx.restore();
      }
    }
    if (G.practice) drawPracticeHUD();
    else if (showPb) {
      var pbt = 'أفضل: ' + best + '%';
      ctx.font = '700 18px Fredoka, "Segoe UI", sans-serif';
      var pbw = Math.max(108, ctx.measureText(pbt).width + 26);
      ctx.fillStyle = 'rgba(10,5,40,0.72)'; BD.rr(ctx, 16, 14, pbw, 34, 17); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffe14d'; ctx.stroke();
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffe14d'; ctx.fillText(pbt, 16 + pbw / 2, 32);
    }
    ctx.direction = 'ltr';
  }

  // Practice legend (top-left): badge, then keycap rows laid out right-to-left.
  function drawKeycap(x, y, label) {
    ctx.fillStyle = '#9aa3c7'; BD.rr(ctx, x, y + 3, 30, 28, 7); ctx.fill();
    ctx.fillStyle = '#ffffff'; BD.rr(ctx, x, y, 30, 28, 7); ctx.fill();
    ctx.direction = 'ltr'; ctx.textAlign = 'center'; ctx.fillStyle = '#1d2340';
    ctx.font = '700 17px Fredoka, "Segoe UI", sans-serif';
    ctx.fillText(label, x + 15, y + 15);
  }
  function drawPracticeHUD() {
    var rows = [['Z', 'ضع نقطة حفظ'], ['X', 'احذف آخر نقطة']];
    ctx.textBaseline = 'middle';
    ctx.font = '700 18px Fredoka, "Segoe UI", sans-serif';
    var w = 0;
    for (var i = 0; i < rows.length; i++) w = Math.max(w, ctx.measureText(rows[i][1]).width);
    var pw = Math.max(170, w + 30 + 10 + 24), px = 16;
    ctx.fillStyle = 'rgba(10,5,40,0.55)'; BD.rr(ctx, px, 14, pw, 34 + 10 + rows.length * 36, 17); ctx.fill();
    ctx.fillStyle = 'rgba(53,198,255,0.95)'; BD.rr(ctx, px, 14, pw, 36, 17); ctx.fill();
    ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = '#062a44';
    ctx.font = '700 22px Fredoka, "Segoe UI", sans-serif';
    ctx.fillText('تدريب', px + pw - 16, 33);
    // checkpoint counter: green diamond + number (same marker as in the world)
    ctx.save(); ctx.translate(px + 22, 32); ctx.rotate(Math.PI / 4);
    ctx.fillStyle = '#7dff5a'; ctx.strokeStyle = '#0a4a26'; ctx.lineWidth = 2;
    ctx.fillRect(-6, -6, 12, 12); ctx.strokeRect(-6, -6, 12, 12); ctx.restore();
    ctx.direction = 'ltr'; ctx.textAlign = 'left'; ctx.fillStyle = '#062a44';
    ctx.fillText(String(G.cps.length), px + 36, 33);
    for (i = 0; i < rows.length; i++) {
      var ry = 58 + i * 36, kx = px + pw - 12 - 30;
      drawKeycap(kx, ry, rows[i][0]);
      ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.fillStyle = '#ffffff';
      ctx.font = '700 18px Fredoka, "Segoe UI", sans-serif';
      ctx.fillText(rows[i][1], kx - 10, ry + 15);
    }
    ctx.direction = 'ltr';
  }

  function drawPopups() {
    for (var i = 0; i < G.popups.length; i++) {
      var p = G.popups[i];
      var k = p.t / p.life;
      var sc = k < 0.15 ? 0.5 + k / 0.15 * 0.7 : k < 0.25 ? 1.2 - (k - 0.15) : 1.1;
      var a = k > 0.75 ? 1 - (k - 0.75) / 0.25 : 1;
      ctx.save(); ctx.globalAlpha = a;
      ctx.translate(p.x, p.y - i * 10 - k * 20); ctx.scale(sc, sc); ctx.rotate(-0.04);
      ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '700 72px Fredoka, "Segoe UI", sans-serif';
      ctx.lineWidth = 12; ctx.strokeStyle = '#1b1033'; ctx.lineJoin = 'round';
      ctx.strokeText(p.big, 0, 0); ctx.fillStyle = p.col; ctx.fillText(p.big, 0, 0);
      if (p.small) {
        ctx.font = '700 40px Fredoka, "Segoe UI", sans-serif'; ctx.lineWidth = 9;
        ctx.strokeText(p.small, 0, 58); ctx.fillStyle = '#fff'; ctx.fillText(p.small, 0, 58);
      }
      ctx.restore();
    }
  }

  function worldText(txt, x, y, camX, gy, size, col, alpha) {
    var px = (x - camX) * U, py = gy - y * U;
    if (px < -800 || px > W + 800) return;
    ctx.save(); ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.font = '700 ' + size + 'px Fredoka, "Segoe UI", sans-serif';
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.2; ctx.strokeStyle = 'rgba(15,6,40,0.85)';
    ctx.strokeText(txt, px, py); ctx.fillStyle = col || '#fff'; ctx.fillText(txt, px, py);
    ctx.restore();
  }

  // Level 1's tutorial steps: a green strip on the ground under the spots to jump from
  // (where the middle of the cube is when the press clears it), lit up while the cube is on it.
  function drawJumpSpots(L, s, x, camX, gy, bi) {
    var steps = L.def.tutorial;
    if (!steps || G.won) return;
    for (var i = 0; i < steps.length; i++) {
      var w = G.tutWins[i];
      if (!w || (i < G.tutStep && G.tutOn) || x > w.b + 1) continue;
      var x1 = (w.a + 0.5 - camX) * U, x2 = (w.b + 0.5 - camX) * U;
      if (x2 < -20 || x1 > W + 20) continue;
      var on = x >= w.a && x <= w.b && !G.dead, a = on ? 1 : 0.5 + 0.25 * bi.tint;
      ctx.save();
      ctx.globalAlpha = a * 0.35;
      ctx.fillStyle = '#7dff5a';
      BD.rr(ctx, x1 - 6, gy - 16, x2 - x1 + 12, 22, 11); ctx.fill();
      ctx.globalAlpha = a;
      BD.rr(ctx, x1, gy - 9, x2 - x1, 9, 4.5); ctx.fill();
      ctx.lineWidth = 2.5; ctx.strokeStyle = '#0a4a26'; ctx.stroke();
      // up arrows: "jump here"
      ctx.fillStyle = '#7dff5a'; ctx.strokeStyle = '#0a4a26'; ctx.lineJoin = 'round';
      for (var ax = x1 + 14; ax < x2 - 6; ax += 34) {
        ctx.beginPath(); ctx.moveTo(ax - 9, gy - 18); ctx.lineTo(ax, gy - 30); ctx.lineTo(ax + 9, gy - 18); ctx.closePath();
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }
  }

  // The run's prompts: "press to go" while a try waits for the player, and the tutorial's
  // "jump now!", each with the keys to press. Drawn above the cube (screen px).
  function drawPrompt(cx, cy, t) {
    var tp = G.wait ? { text: 'اضغط لتنطلق!', now: true } : tutorialPrompt();
    if (!tp || G.paused || G.won) return;
    var k = tp.now && !calm() ? 1 + 0.06 * Math.sin(t * 9) : 1;
    // ahead of the cube and just above it, below the try's "المحاولة N" (5.2 blocks up)
    var px = Math.max(250, Math.min(W - 250, cx + 150)), py = Math.max(150, Math.min(cy - 125, 400));
    ctx.save();
    ctx.translate(px, py); ctx.scale(k, k);
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
    ctx.font = '700 56px Fredoka, "Segoe UI", sans-serif';
    ctx.lineWidth = 11; ctx.strokeStyle = '#1b1033'; ctx.strokeText(tp.text, 0, 0);
    ctx.fillStyle = tp.now ? '#7dff5a' : '#ffffff'; ctx.fillText(tp.text, 0, 0);
    // [مسافة] أو [انقر], read right to left
    ctx.font = '700 22px Fredoka, "Segoe UI", sans-serif';
    var a = 'مسافة', b = 'انقر', or = 'أو', wa = ctx.measureText(a).width + 26, wb = ctx.measureText(b).width + 26, wo = ctx.measureText(or).width + 20;
    var x0 = (wa + wo + wb) / 2, y0 = 46;
    keycap(x0 - wa, y0, wa, a);
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
    ctx.lineWidth = 5; ctx.strokeStyle = '#1b1033'; ctx.strokeText(or, x0 - wa - wo / 2, y0 + 17); ctx.fillText(or, x0 - wa - wo / 2, y0 + 17);
    keycap(x0 - wa - wo - wb, y0, wb, b);
    ctx.restore();
  }
  function keycap(x, y, w, label) {
    ctx.fillStyle = '#9aa3c7'; BD.rr(ctx, x, y + 4, w, 32, 8); ctx.fill();
    ctx.fillStyle = '#ffffff'; BD.rr(ctx, x, y, w, 32, 8); ctx.fill();
    ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.fillStyle = '#1d2340';
    ctx.fillText(label, x + w / 2, y + 17);
  }

  function render(alpha) {
    // A paused run is a still picture: draw it once, then again only after a resize,
    // a restored canvas, a late font or a motion-setting change.
    if (scene === 'play' && G.paused) {
      if (!frameDirty) return;
      alpha = 1; // the last simulated tick, so every redraw is the same picture
    }
    frameDirty = false;
    var t = menuT;
    var th = curTheme();
    ctx.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var look = myLook();
    if (scene === 'play' && G.s) {
      var s = G.s, L = G.L;
      // the beat follows the game clock (the level's tempo also sets its speed); a slowed try
      // slows its beat too, so the beat stays on the course's grid
      var still = G.dead || G.paused || G.wait || G.won;
      var songTime = BD.time(s) + (still ? 0 : alpha * G.sim.rate / 60);
      var bi = lastBeat = beatInfo(L.song, G.won ? songTime + G.wonT * G.opt.rate : songTime);
      var x = G.won ? G.winX : lerp(s.px, s.x, G.dead || G.wait ? 1 : alpha);
      var y = G.dead || G.wait ? s.y : lerp(s.py, s.y, alpha);
      var camX = Math.min(x, G.won ? G.winX : 1e9) - PLAYER_SX;
      if (G.won) camX = Math.min(G.winX, L.finishX + 2) - PLAYER_SX;
      var camY = G.camY;
      drawBackground(th, t, bi, camX, camY);
      ctx.save(); Kit.art.shake.apply(ctx);
      var gy = GROUND0 + camY * U;
      // signs (world-space) + centered attempt label below top progress bar
      var signs = L.def.signs || [];
      for (var i = 0; i < signs.length; i++) worldText(signs[i].text, signs[i].x, signs[i].y, camX, gy, 32, signs[i].col || '#fff');
      drawLevel(L, th, camX, camY, t, bi, s, save.stars[L.id] || 0);
      // checkpoints: practice diamonds, the normal mode's flags
      if (!G.practice) drawFlags(L, s, camX, gy, t);
      else {
        for (var j = 0; j < G.cps.length; j++) {
          var cp = G.cps[j].s, cx = (cp.x + 0.5 - camX) * U, cy = gy - (cp.y + 0.5) * U;
          if (cx < -40 || cx > W + 40) continue;
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
          ctx.fillStyle = '#7dff5a'; ctx.strokeStyle = '#0a4a26'; ctx.lineWidth = 3;
          ctx.fillRect(-11, -11, 22, 22); ctx.strokeRect(-11, -11, 22, 22); ctx.restore();
        }
      }
      drawGround(th, camX, camY, bi);
      drawJumpSpots(L, s, x, camX, gy, bi);
      if (!G.dead) drawPlayer(s, x, y, camX, gy, G.rot, G.sqx, G.sqy, look, t);
      drawParts(camX, gy, false);
      ctx.restore();
      if (Kit.art.quality.tier >= 1) Kit.art.vignette(ctx, W, H, 0.28);
      drawHUD(L, s, t);
      var attAlpha = Math.max(0, Math.min(1, 1 - (s.x - (G.attemptX || 0) - 9) / 6));
      if (attAlpha > 0.02 && !G.won) {
        ctx.save(); ctx.globalAlpha = attAlpha;
        ctx.font = '700 32px Fredoka, "Segoe UI", sans-serif';
        ctx.direction = 'rtl'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
        ctx.lineWidth = 7; ctx.strokeStyle = '#1b1033';
        ctx.strokeText('المحاولة ' + G.sessionAtt, W / 2, 74);
        ctx.fillStyle = '#ffffff'; ctx.fillText('المحاولة ' + G.sessionAtt, W / 2, 74);
        ctx.restore();
      }
      drawPrompt((x + 0.5 - camX) * U, gy - (y + 0.5) * U, t);
    } else {
      // menu backdrop: attract mode
      var ds = demo.s || BD.newState(demoL);
      var bsong = scene === 'select' ? LEVELS[sel].song : menuSong;
      var bi2 = lastBeat = beatInfo(bsong, scene === 'select' ? menuT - selBeat.t0 + bsong.intro * 4 * 60 / bsong.bpm : menuT);
      var dx = lerp(ds.px, ds.x, alpha), dy = lerp(ds.py, ds.y, alpha);
      var camX2 = dx - (scene === 'title' ? 3.5 : 3.5);
      drawBackground(th, t, bi2, camX2, 0);
      var gy2 = GROUND0;
      ctx.save(); Kit.art.shake.apply(ctx);
      drawLevel(demoL, th, camX2, 0, t, bi2, ds, 0);
      drawGround(th, camX2, 0, bi2);
      drawPlayer(ds, dx, dy, camX2, gy2, demo.rot || 0, demo.sqx || 1, demo.sqy || 1, look, t);
      drawParts(camX2, gy2, false);
      ctx.restore();
      if (Kit.art.quality.tier >= 1) Kit.art.vignette(ctx, W, H, 0.32);
      if (scene === 'title') {
        // only touch the DOM when the value changes (avoids a style recalc every frame)
        var pk = (1 + 0.05 * bi2.pulse).toFixed(3);
        if (pk !== titlePulse) {
          titlePulse = pk;
          if (logoEl) logoEl.style.transform = 'rotate(-4deg) scale(' + pk + ')';
          if (playEl) playEl.style.transform = 'scale(' + pk + ')';
        }
      }
      if (scene === 'garage') drawPreview(look, t, bi2);
    }
    drawParts(0, 0, true);
    juice.draw(ctx);
    if (G.flash > 0) { ctx.globalAlpha = Math.min(0.4, G.flash); ctx.fillStyle = G.flashCol; ctx.fillRect(0, 0, W, H); ctx.globalAlpha = 1; }
    Kit.art.pop.draw(ctx);
    drawPopups();
  }

  var logoEl = document.querySelector('.logo'), playEl = $('b-play'), titlePulse = '';
  var lastBeat = null; // the beat of the last drawn frame (test hook)
  var pvc = $('preview'), pctx = pvc.getContext('2d');
  function drawPreview(look, t, bi) {
    pctx.setTransform(1, 0, 0, 1, 0, 0);
    pctx.clearRect(0, 0, 260, 260);
    var still = calm();
    var hop = (still ? 0 : Math.abs(Math.sin(t * Math.PI * MENU_BPM / 60 / 2)) * 40) + (G.previewHop || 0) * 30;
    pctx.fillStyle = 'rgba(0,0,0,0.35)';
    pctx.beginPath(); pctx.ellipse(130, 222, 70 - hop * 0.4, 12, 0, 0, TAU); pctx.fill();
    pctx.save(); pctx.translate(130, 150 - hop);
    if (!still) pctx.rotate(Math.sin(t * 2) * 0.12);
    BD.drawCube(pctx, 130, look.face, look.c1, look.c2, G.blink > 0 ? 1 : 0);
    pctx.restore();
  }

  /* ============================================================ BOOT */
  Kit.art.loop(update, render);
  goTitle();
  // canvas text (HUD, attempt count, pop-ups) uses the rounded font: repaint a paused frame once it arrives
  if (document.fonts && document.fonts.load) document.fonts.load('700 40px Fredoka', 'المحاولة 0%').then(function () { frameDirty = true; }, function () {});

  // Debug / test hook
  window.__game = {
    get scene() { return scene; },
    get beat() { return lastBeat; },
    get level() { return G.L ? G.L.id : null; },
    get state() { var s = G.s; return s ? { x: +s.x.toFixed(2), y: +s.y.toFixed(2), pct: G.L ? pct(s) : 0, dead: G.dead, won: G.won, mode: s.mode, grav: s.grav, stars: s.stars, attempt: G.sessionAtt, practice: G.practice, paused: G.paused, cps: G.cps.length, wait: G.wait, onGround: s.onGround, rate: +G.sim.rate.toFixed(3), deadBy: G.dead ? G.deadBy : null, roundOpen: !!G.roundOpen } : null; },
    // level 1's tutorial: on for this try, the next step, its spots to jump from, done in this session
    get tutorial() { return { on: G.tutOn, step: G.tutStep, steps: G.L && G.L.def.tutorial ? G.L.def.tutorial.length : 0, spots: G.tutWins, done: sessionTutDone, savedDone: !!save.tut }; },
    skipTutorial: function () { sessionTutDone = true; G.tutOn = false; G.tutAgain = false; },
    // the PC's difficulty (0..1) and how forgiving the current try is
    get difficulty() { return { level: dda.level, opt: G.opt }; },
    save: save,
    levels: LEVELS.map(function (L) { return { id: L.id, name: L.name, length: L.finishX, seconds: +(L.finishX / L.speed).toFixed(1) }; }),
    start: function (i, practice) { G.auto = null; startLevel(i, !!practice); },
    // replay a recorded input string ('0'/'1' per 60 Hz tick) from the start of level i
    // (G.auto is set first, so a replay never reports play stats)
    autoplay: function (i, inputs, practice) { G.auto = inputs; startLevel(i, !!practice); },
    // jump forward to a percentage (debug only; uses a clean state at that x)
    skipTo: function (p) { if (!G.s) return; var s = G.s; s.x = G.L.finishX * p / 100; s.px = s.x; s.y = 0; s.py = 0; s.vy = 0; s.onGround = true; },
    // run n game ticks right now (debug / automated tests)
    ff: function (n) { for (var i = 0; i < n; i++) update(1 / 60); return this.state; }
  };
  Kit.lifecycle({ pause: pauseGame });
  Kit.ready();
})();


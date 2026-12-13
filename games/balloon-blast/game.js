/* Balloon Blast — Water-Balloon Toss Arena: zero-title live boot, 3-tile direct toss, 1P & 2P, Kit.dda. */
(function () {
  'use strict';

  var D = window.BBData, E = window.BBEngine, AI = window.BBAI;
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game'), ui = $('ui'), W = 1280, H = 720, TILE = D.TILE;
  var OX = (W - D.COLS * TILE) / 2, OY = 92, pausePainted = false;

  function place(v) {
    ui.style.transform = 'translate(' + canvas.style.left + ',' + canvas.style.top + ') scale(' + v.scale + ')';
    pausePainted = false;
  }
  var view = Kit.fit(canvas, W, H, { onResize: place });
  Kit.muteButton();

  var store = Kit.store('balloon-blast');
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  var dda = Kit.dda('balloon-blast', { id: 'main', start: 0.25, target: 0.72, tiers: 5 });
  var shake = Kit.shake ? Kit.shake() : { x: 0, y: 0, add: function () {}, update: function () {} };

  function clampInt(n, lo, hi) { n = n | 0; return n < lo ? lo : n > hi ? hi : n; }
  function loadSave() {
    var raw = store.get('save', null);
    var s = { v: 3, coins: 0, stars: 0, wins: 0, diff: 'easy', skin: 'ninja', owned: { ninja: 1 }, best: {} };
    if (raw && typeof raw === 'object') {
      s.coins = clampInt(raw.coins, 0, 999999); s.stars = clampInt(raw.stars, 0, 9999); s.wins = clampInt(raw.wins, 0, 9999);
      if (D.DIFFICULTIES[raw.diff]) s.diff = raw.diff;
      if (raw.owned && typeof raw.owned === 'object') D.SKINS.forEach(function (sk) { if (raw.owned[sk.id]) s.owned[sk.id] = 1; });
      if (s.owned[raw.skin]) s.skin = raw.skin;
      if (raw.best && typeof raw.best === 'object') D.STAGES.forEach(function (st) { s.best[st.id] = clampInt(raw.best[st.id], 0, 3); });
    }
    return s;
  }
  var save = loadSave();
  function persist() { var ok = store.set('save', save) !== false; if (ok) saveUI.saved(); else saveUI.failed(); return ok; }

  var sfx = {
    tap: function () { if (Kit.juice) Kit.juice.tap(); },
    select: function () { if (Kit.juice) Kit.juice.select(); },
    back: function () { if (Kit.juice) Kit.juice.back(); },
    toss: function () { if (Kit.juice) Kit.juice.whoosh(0.75); },
    land: function () { if (Kit.juice) Kit.juice.pop(0.35); },
    warp: function () { if (Kit.juice) Kit.juice.chime(1); },
    item: function () { if (Kit.juice) Kit.juice.coin(); },
    shield: function () { if (Kit.juice) Kit.juice.pop(0.85); },
    ko: function () { if (Kit.juice) Kit.juice.star(2); },
    win: function () { if (Kit.juice) Kit.juice.levelUp(); },
    lose: function () { if (Kit.juice) Kit.juice.fail(); },
    pause: function (on) { if (Kit.juice) Kit.juice.toggle(!!on); },
    splash: function (cells) {
      if (Kit.juice) { Kit.juice.whoosh(Math.min(1, 0.68 + (cells || 3) * 0.04)); Kit.juice.pop(0.75); if (cells >= 6) Kit.juice.streak(3); }
      if (Kit.audio && typeof Kit.audio.noise === 'function') { try { Kit.audio.noise({ dur: 0.14, vol: 0.16, filter: 1200 }); } catch (e) {} }
    }
  };

  /* ---- Procedural Cartoon Sprites ---- */
  var SPR = {}, localSprites = {}, skyCache = {};
  var arenaCv = null, arenaCtx = null, bakedArenaId = '', bakedGrid = new Uint8Array(D.COLS * D.ROWS);
  function makeSprite(key, w, h, drawFn) {
    if (!localSprites[key]) {
      var cv = document.createElement('canvas'); cv.width = w; cv.height = h;
      drawFn(cv.getContext('2d'), w, h); localSprites[key] = cv;
    }
    return localSprites[key];
  }
  function rr(c, x, y, w, h, r) {
    c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function drawEyes(c, cx, cy, dir, rad) {
    var lx = dir === 1 ? 3 : dir === 3 ? -3 : 0, ly = dir === 2 ? 2.5 : dir === 0 ? -2.5 : 0;
    for (var s = -1; s <= 1; s += 2) {
      c.fillStyle = '#fff'; c.beginPath(); c.ellipse(cx + s * rad * 0.36, cy, rad * 0.27, rad * 0.32, 0, 0, 6.283); c.fill();
      c.strokeStyle = '#0f2942'; c.lineWidth = 2; c.stroke();
      c.fillStyle = '#0f2942'; c.beginPath(); c.arc(cx + s * rad * 0.36 + lx, cy + ly, rad * 0.14, 0, 6.283); c.fill();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(cx + s * rad * 0.36 + lx - 1.8, cy + ly - 2, rad * 0.055, 0, 6.283); c.fill();
    }
  }

  function bootSprites() {
    bakedArenaId = ''; skyCache = {};
    ['sand', 'soda', 'soap'].forEach(function (aid) {
      var a = D.ARENAS[aid];
      skyCache[aid] = makeSprite('bg_' + aid, W, H, function (c) {
        var gr = c.createLinearGradient(0, 0, 0, H);
        gr.addColorStop(0, a.sky[0]); gr.addColorStop(1, a.sky[1]);
        c.fillStyle = gr; c.fillRect(0, 0, W, H);
        c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 2;
        for (var gx = 0; gx <= W; gx += 48) { c.beginPath(); c.moveTo(gx, 0); c.lineTo(gx, H); c.stroke(); }
        for (var gy = 0; gy <= H; gy += 48) { c.beginPath(); c.moveTo(0, gy); c.lineTo(W, gy); c.stroke(); }
        var rings = [[96, 360, 54], [116, 580, 40], [1180, 410, 56], [1160, 615, 38]];
        for (var ri = 0; ri < rings.length; ri++) {
          c.strokeStyle = 'rgba(255,255,255,0.2)'; c.lineWidth = 4;
          c.beginPath(); c.arc(rings[ri][0], rings[ri][1], rings[ri][2], 0, 6.283); c.stroke();
        }
        rr(c, OX - 22, OY - 22, D.COLS * TILE + 44, D.ROWS * TILE + 44, 28);
        c.fillStyle = 'rgba(255,255,255,0.22)'; c.fill();
      });
      SPR['fl_' + aid] = makeSprite('fl_' + aid, TILE, TILE, function (c) {
        c.fillStyle = a.floor[0]; c.fillRect(0, 0, TILE, TILE);
        c.fillStyle = a.floor[1]; c.fillRect(0, 0, 32, 32); c.fillRect(32, 32, 32, 32);
        c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1.5; c.strokeRect(1, 1, TILE - 2, TILE - 2);
      });
      SPR['pl_' + aid] = makeSprite('pl_' + aid, TILE, TILE, function (c) {
        c.fillStyle = 'rgba(15,41,66,0.22)'; rr(c, 5, 10, TILE - 8, TILE - 10, 12); c.fill();
        rr(c, 4, 6, TILE - 8, TILE - 8, 12); c.fillStyle = a.pillarDk; c.fill();
        rr(c, 4, 3, TILE - 8, TILE - 13, 12); c.fillStyle = a.pillar; c.fill();
        c.lineWidth = 3; c.strokeStyle = '#0f2942'; c.stroke();
        rr(c, 10, 7, TILE - 20, 9, 5); c.fillStyle = a.pillarHi; c.fill();
      });
      SPR['cr_' + aid] = makeSprite('cr_' + aid, TILE, TILE, function (c) {
        c.fillStyle = 'rgba(15,41,66,0.22)'; rr(c, 6, 10, TILE - 10, TILE - 10, 10); c.fill();
        rr(c, 5, 7, TILE - 10, TILE - 10, 10); c.fillStyle = a.crateDk; c.fill();
        rr(c, 5, 4, TILE - 10, TILE - 12, 10); c.fillStyle = a.crate; c.fill();
        c.lineWidth = 3; c.strokeStyle = '#0f2942'; c.stroke();
        c.strokeStyle = a.crateHi; c.lineWidth = 4; c.lineCap = 'round';
        c.beginPath(); c.moveTo(14, 13); c.lineTo(TILE - 14, TILE - 17); c.moveTo(TILE - 14, 13); c.lineTo(14, TILE - 17); c.stroke();
      });
      SPR['pp_' + aid] = makeSprite('pp_' + aid, TILE, TILE, function (c) {
        c.fillStyle = a.floor[0]; c.fillRect(0, 0, TILE, TILE);
        c.fillStyle = a.pipeDk; c.beginPath(); c.arc(32, 34, 24, 0, 6.283); c.fill();
        c.fillStyle = a.pipe; c.beginPath(); c.arc(32, 30, 24, 0, 6.283); c.fill();
        c.lineWidth = 3.5; c.strokeStyle = '#0f2942'; c.stroke();
        c.fillStyle = '#082f49'; c.beginPath(); c.arc(32, 30, 13, 0, 6.283); c.fill();
      });
    });

    SPR.jelly = makeSprite('jelly', TILE, TILE, function (c) {
      rr(c, 4, 4, TILE - 8, TILE - 8, 14); c.fillStyle = '#38bdf8'; c.fill();
      c.lineWidth = 3; c.strokeStyle = '#0284c7'; c.stroke();
    });

    D.SKINS.forEach(function (sk) {
      for (var dir = 0; dir < 4; dir++) for (var fr = 0; fr < 2; fr++) {
        var key = 'cm_' + sk.id + '_' + dir + '_' + fr;
        SPR[key] = makeSprite(key, 80, 80, (function (s, d, f) {
          return function (c) {
            var bob = f ? -3 : 0;
            c.fillStyle = 'rgba(15,41,66,0.22)'; c.beginPath(); c.ellipse(40, 71, 20, 6, 0, 0, 6.283); c.fill();
            c.fillStyle = '#0f2942';
            c.beginPath(); c.arc(31, 65 + (f ? -2 : 1), 7, 0, 6.283); c.fill();
            c.beginPath(); c.arc(49, 65 + (f ? 1 : -2), 7, 0, 6.283); c.fill();
            rr(c, 16, 30 + bob, 48, 24, 10); c.fillStyle = s.splash; c.fill();
            c.fillStyle = s.suit; c.beginPath(); c.arc(40, 41 + bob, 23, 0, 6.283); c.fill();
            c.lineWidth = 3.5; c.strokeStyle = '#0f2942'; c.stroke();
            rr(c, 23, 27 + bob, 34, 21, 10); c.fillStyle = s.visor; c.fill();
            c.lineWidth = 2.5; c.strokeStyle = '#0f2942'; c.stroke();
            rr(c, 18, 20 + bob, 44, 9, 5); c.fillStyle = s.band; c.fill(); c.stroke();
            if (s.id === 'shark') {
              c.fillStyle = s.suit; c.beginPath(); c.moveTo(34, 20 + bob); c.lineTo(41, 6 + bob); c.lineTo(48, 20 + bob); c.closePath(); c.fill(); c.stroke();
            } else if (s.id === 'gold') {
              c.fillStyle = '#fde047'; c.beginPath();
              c.moveTo(26, 20 + bob); c.lineTo(29, 8 + bob); c.lineTo(36, 16 + bob); c.lineTo(40, 6 + bob);
              c.lineTo(44, 16 + bob); c.lineTo(51, 8 + bob); c.lineTo(54, 20 + bob); c.closePath(); c.fill(); c.stroke();
            }
            drawEyes(c, 40, 38 + bob, d, 19);
          };
        })(sk, dir, fr));
      }
    });

    for (var tf = 0; tf < 2; tf++) {
      SPR['mt_' + tf] = makeSprite('mt_' + tf, 76, 52, (function (f) {
        return function (c) {
          c.fillStyle = '#10b981'; rr(c, 10, 14 + (f ? -2 : 0), 56, 28, 14); c.fill();
          c.lineWidth = 3; c.strokeStyle = '#0f2942'; c.stroke();
          c.fillStyle = '#38bdf8';
          c.beginPath(); c.arc(10, 28, 7, 0, 6.283); c.fill(); c.stroke();
          c.beginPath(); c.arc(66, 28, 7, 0, 6.283); c.fill(); c.stroke();
        };
      })(tf));
    }

    for (var bf = 0; bf < 2; bf++) {
      SPR['bs_king_' + bf] = makeSprite('bs_king_' + bf, 124, 124, (function (f) {
        return function (c) {
          var bob = f ? -4 : 0;
          c.fillStyle = 'rgba(15,41,66,0.28)'; c.beginPath(); c.ellipse(62, 110, 42, 10, 0, 0, 6.283); c.fill();
          c.fillStyle = '#eab308'; c.beginPath(); c.arc(62, 64 + bob, 40, 0, 6.283); c.fill();
          c.lineWidth = 4.5; c.strokeStyle = '#0f2942'; c.stroke();
          c.fillStyle = '#fef08a'; c.beginPath();
          c.moveTo(38, 28 + bob); c.lineTo(44, 8 + bob); c.lineTo(54, 22 + bob); c.lineTo(62, 6 + bob);
          c.lineTo(70, 22 + bob); c.lineTo(80, 8 + bob); c.lineTo(86, 28 + bob); c.closePath(); c.fill(); c.stroke();
          drawEyes(c, 62, 58 + bob, 2, 30);
        };
      })(bf));
    }

    var bCols = { blue: ['#22b8ff', '#0284c7'], teal: ['#00e0c6', '#047857'], neon: ['#e879f9', '#9333ea'], gold: ['#fde047', '#d97706'], boss: ['#fb7185', '#be123c'] };
    Object.keys(bCols).forEach(function (ck) {
      var col = bCols[ck][0], dk = bCols[ck][1];
      for (var wf = 0; wf < 2; wf++) {
        SPR['bl_' + ck + '_' + wf] = makeSprite('bl_' + ck + '_' + wf, TILE, TILE, (function (cl, dcl, f) {
          return function (c) {
            c.fillStyle = 'rgba(15,41,66,0.26)'; c.beginPath(); c.ellipse(32, 56, 18, 6, 0, 0, 6.283); c.fill();
            c.fillStyle = cl; c.strokeStyle = '#0f2942'; c.lineWidth = 3;
            c.beginPath(); c.moveTo(26, 8); c.lineTo(38, 8); c.lineTo(35, 16); c.lineTo(29, 16); c.closePath(); c.fill(); c.stroke();
            var rx = f ? 23 : 21, ry = f ? 20 : 22;
            var gr = c.createRadialGradient(24, 27, 4, 32, 36, 25);
            gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.24, cl); gr.addColorStop(1, dcl);
            c.fillStyle = gr; c.beginPath(); c.ellipse(32, 36, rx, ry, 0, 0, 6.283); c.fill();
            c.lineWidth = 3.5; c.strokeStyle = '#0f2942'; c.stroke();
            c.fillStyle = 'rgba(255,255,255,0.88)';
            c.beginPath(); c.ellipse(23, 27, 6.5, 3.8, -0.55, 0, 6.283); c.fill();
            c.fillStyle = '#fef08a'; rr(c, 28, 14, 8, 4, 2); c.fill(); c.strokeStyle = '#0f2942'; c.lineWidth = 1.6; c.stroke();
          };
        })(col, dk, wf));
      }
      SPR['spc_' + ck] = makeSprite('spc_' + ck, TILE, TILE, function (c) {
        c.fillStyle = col; c.beginPath(); c.arc(32, 32, 28, 0, 6.283); c.fill();
        c.fillStyle = '#fff'; c.beginPath(); c.arc(32, 32, 18, 0, 6.283); c.fill();
      });
    });

    var puColors = { balloon: ['#38bdf8', '🎈'], range: ['#0ea5e9', '💦'], speed: ['#22c55e', '👟'], kick: ['#f97316', '🥊'], shield: ['#a855f7', '🫧'], turtle: ['#10b981', '🐢'] };
    Object.keys(puColors).forEach(function (pk) {
      SPR['pu_' + pk] = makeSprite('pu_' + pk, 56, 56, function (c) {
        c.fillStyle = '#fff'; c.beginPath(); c.arc(28, 28, 23, 0, 6.283); c.fill();
        c.lineWidth = 4; c.strokeStyle = puColors[pk][0]; c.stroke();
        c.lineWidth = 2; c.strokeStyle = '#0f2942'; c.beginPath(); c.arc(28, 28, 25, 0, 6.283); c.stroke();
        c.font = '700 26px Fredoka'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillStyle = '#0f2942'; c.fillText(puColors[pk][1], 28, 29);
      });
    });
  }

  var parts = [], bubbleKOs = [], floats = [], partHead = 0;
  for (var pi = 0; pi < 200; pi++) parts.push({ on: 0 });
  function spawnBurst(x, y, count, col, upward) {
    if (Kit.motion && Kit.motion.reduced()) return;
    for (var i = 0; i < count; i++) {
      var p = parts[partHead]; partHead = (partHead + 1) % parts.length;
      var ang = Math.random() * 6.283, spd = 80 + Math.random() * 210;
      p.on = 1; p.x = x; p.y = y; p.vx = Math.cos(ang) * spd; p.vy = Math.sin(ang) * spd - (upward ? 200 : 50);
      p.life = p.max = 0.42 + Math.random() * 0.25; p.r = 3 + Math.random() * 4; p.col = col;
    }
  }
  function addFloat(x, y, txt, col) {
    if (Kit.motion && Kit.motion.reduced()) return;
    floats.push({ x: x, y: y, txt: txt, col: col || '#fde047', life: 0.9, max: 0.9 });
    if (floats.length > 10) floats.shift();
  }
  function pushBubbleKO(e) {
    bubbleKOs.push({
      x: OX + e.x, y: OY + e.y, vx: (Math.random() - 0.5) * 90, vy: -155,
      rot: 0, spin: (Math.random() < 0.5 ? -1 : 1) * 3.5,
      spr: SPR['cm_' + (e.skin || 'shark') + '_2_0'], life: 1.45, max: 1.45
    });
    spawnBurst(OX + e.x, OY + e.y, 18, '#38bdf8', true);
    spawnBurst(OX + e.x, OY + e.y, 12, '#fde047', true);
    addFloat(OX + e.x, OY + e.y - 34, 'فقاعة! 🫧', '#7dd3fc');
  }

  var screenState = 'play', activeModal = null, paused = false, world = null, cfg = null;
  var scores = [0, 0, 0, 0], roundOpen = false, reported = false, resultDelay = 0, animT = 0;
  var pointerPos = null, pointerThrow = null, pointerCell = null;
  var tutStart = false, tutDone = false, matchSeed = 100;

  function showModal(id) {
    activeModal = id;
    ['scrStages', 'scrShop', 'scrPause', 'scrResult'].forEach(function (sid) { $(sid).hidden = sid !== id; });
    var inPlay = screenState === 'play' && !paused && !activeModal;
    $('bombBtn').hidden = !(inPlay && cfg && !cfg.duo);
    $('startHint').hidden = !(inPlay && world && !world.started);
    pausePainted = false;
  }

  function syncHudPills() {
    var isDuo = !!(cfg && cfg.duo);
    $('btn2P').setAttribute('aria-pressed', String(isDuo));
    $('btn2P').textContent = isDuo ? '👤 لاعب 1' : '👥 لاعبان';
    $('bPause2P').textContent = isDuo ? '👤 العودة للاعب 1' : '👥 وضع لاعبين';
    $('r2P').textContent = isDuo ? '👤 لعب فردي' : '👥 تحدي لاعبين';
    $('startHint').textContent = isDuo
      ? 'اللاعب 1: WASD + مسافة  ·  اللاعب 2: الأسهم + Enter 💦'
      : 'حرّك بالفأرة أو الأسهم · انقر أو مسافة لرمي البالون! 💦';
  }

  function closeTelemetry(outcome) {
    if (!roundOpen || reported || !cfg) return;
    reported = true; roundOpen = false;
    Kit.stats.end(outcome, scores[0] | 0);
  }

  function ensureRoundStarted() {
    if (roundOpen || !cfg || !world) return;
    roundOpen = true; reported = false;
    var rKey = cfg.duo ? 'duo-arena' : (cfg.stage ? cfg.stage.roundKey : 'stage-1');
    Kit.stats.round(rKey);
    if (!tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
    $('startHint').hidden = true;
  }

  function beginMatch(nextCfg) {
    if (roundOpen && !reported) closeTelemetry('quit');
    cfg = nextCfg;
    paused = false; roundOpen = false; reported = false; scores = [0, 0, 0, 0];
    bubbleKOs = []; floats = []; pointerPos = null; pointerThrow = null; pointerCell = null;
    screenState = 'play';
    var diffId = cfg.diff || save.diff;
    var baseTier = cfg.stage ? cfg.stage.botTier : D.diffById(diffId).botTier;
    var ddaShift = diffId === 'easy' ? dda.pick([0, 0, 0, 1, 1]) : dda.pick([-1, 0, 0, 1, 1]);
    var tunedTier = Math.max(1, Math.min(5, baseTier + ddaShift));
    var seed = cfg.seed || (++matchSeed * 17 + 5);

    if (cfg.duo) {
      world = E.newMatch({
        seed: seed, diff: diffId, tier: tunedTier, skin: save.skin, skin2: 'shark',
        arena: cfg.arena || 'sand', duo: true, round: 1, freeze: 0, started: !!cfg.started,
        roundTime: D.ROUND_TIME, stageNum: 1
      });
    } else {
      var st = cfg.stage || D.STAGES[0];
      cfg.stage = st;
      world = E.newStage({
        stage: st, seed: seed, diff: diffId, tier: tunedTier, skin: save.skin,
        duo: false, round: 1, freeze: 0, started: !!cfg.started
      });
    }
    if (!tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
    if (cfg.started) ensureRoundStarted();
    syncHudPills();
    showModal(null);
    Kit.keys.reset();
    try { canvas.focus({ preventScroll: true }); } catch (e) {}
  }

  function drainEvents(w) {
    if (!w || !w.events.length) return;
    var list = w.events.splice(0, w.events.length);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.t === 'score' && e.id >= 0 && e.id < scores.length) scores[e.id] += e.pts;
      else if (e.t === 'throw') sfx.toss();
      else if (e.t === 'land') sfx.land();
      else if (e.t === 'boom') { sfx.splash(e.n); spawnBurst(OX + (e.c + 0.5) * TILE, OY + (e.r + 0.5) * TILE, 12, '#e0f2fe', false); }
      else if (e.t === 'crate') spawnBurst(OX + (e.c + 0.5) * TILE, OY + (e.r + 0.5) * TILE, 8, '#fbbf24', true);
      else if (e.t === 'kick') sfx.toss();
      else if (e.t === 'warp') { sfx.warp(); spawnBurst(OX + (e.c + 0.5) * TILE, OY + (e.r + 0.5) * TILE, 10, '#67e8f9', false); }
      else if (e.t === 'item') { sfx.item(); spawnBurst(OX + (e.c + 0.5) * TILE, OY + (e.r + 0.5) * TILE, 8, '#fde047', false); addFloat(OX + (e.c + 0.5) * TILE, OY + e.r * TILE, '+قوة!', '#4ade80'); }
      else if (e.t === 'mercy') { sfx.shield(); spawnBurst(OX + e.x, OY + e.y, 8, '#7dd3fc', false); addFloat(OX + e.x, OY + e.y - 26, 'آمن! 🫧', '#7dd3fc'); }
      else if (e.t === 'shieldPop' || e.t === 'unmount') {
        sfx.shield(); spawnBurst(OX + e.x, OY + e.y, 12, '#c084fc', false);
        if (e.by === 0 && e.id !== 0) Kit.track.hit();
      } else if (e.t === 'bossHit') {
        sfx.ko(); spawnBurst(OX + e.x, OY + e.y, 16, '#fb7185', true);
        if (e.by === 0) Kit.track.hit();
      } else if (e.t === 'ko') {
        sfx.ko(); pushBubbleKO(e);
        if (e.by === 0 && e.victim !== 0) Kit.track.hit();
        else if (e.victim === 0) Kit.track.miss();
      }
    }
  }

  function onMatchEnded() {
    var outcome = world.outcome || 'lose', p1Win = outcome === 'win', earned = 0;
    if (!cfg.duo && cfg.stage) {
      var st = world.stars || (p1Win ? 1 : 0);
      if (p1Win) {
        if (st > (save.best[cfg.stage.id] || 0)) save.best[cfg.stage.id] = st;
        save.stars = 0; D.STAGES.forEach(function (s) { save.stars += save.best[s.id] || 0; });
        save.wins++;
      }
      earned = p1Win ? (14 + st * 8) : 8;
    } else {
      earned = 18;
    }
    save.coins = clampInt(save.coins + earned, 0, 999999); persist();
    if (!cfg.duo) dda.result(p1Win ? 1 : 0);
    closeTelemetry(cfg.duo ? 'end' : outcome);

    var banner = $('resBanner');
    if (cfg.duo) {
      banner.className = 'banner';
      banner.textContent = world.winner === 0 ? 'فاز اللاعب 1! 🏆' : world.winner === 1 ? 'فاز اللاعب 2! 🏆' : 'انتهت الجولة! 💦';
    } else {
      banner.className = 'banner' + (p1Win ? '' : ' lose');
      banner.textContent = p1Win ? 'انتصار ساحق! 🏆' : (outcome === 'draw' ? 'تعادل مثير! 💦' : 'حاول مجدداً! 🎈');
    }
    $('resStars').textContent = (!cfg.duo && cfg.stage) ? ('★'.repeat(world.stars || 0) + '☆'.repeat(3 - (world.stars || 0))) : '';
    $('resSub').textContent = 'النقاط: ' + String(scores[0]) + ' · ربحت ' + String(earned) + ' عملة · الرصيد: ' + String(save.coins);

    var nextStage = (!cfg.duo && cfg.stage && p1Win) ? D.STAGES[D.STAGES.indexOf(cfg.stage) + 1] || null : null;
    $('rNext').hidden = !nextStage;
    $('rNext').onclick = nextStage ? function () { sfx.tap(); beginMatch({ stage: nextStage, duo: false, diff: save.diff }); } : null;

    screenState = 'over'; paused = false; resultDelay = 0.35;
    showModal('scrResult');
    if (p1Win || cfg.duo) sfx.win(); else sfx.lose();
  }

  function pauseGame() { if (screenState !== 'play' || paused) return; paused = true; showModal('scrPause'); sfx.pause(true); Kit.keys.reset(); }
  function resumeGame() { if (screenState !== 'play' || !paused) return; paused = false; showModal(null); sfx.pause(false); try { canvas.focus({ preventScroll: true }); } catch (e) {} }
  function restartGame() { if (!cfg) return; sfx.tap(); beginMatch({ duo: cfg.duo, stage: cfg.stage, diff: save.diff, arena: cfg.arena }); }

  function pointerToArena(ev) {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    var lx = (ev.clientX - rect.left) * (W / rect.width);
    var ly = (ev.clientY - rect.top) * (H / rect.height);
    var ax = lx - OX, ay = ly - OY;
    if (ax < 0 || ay < 0 || ax >= D.COLS * TILE || ay >= D.ROWS * TILE) return null;
    var c = Math.floor(ax / TILE), r = Math.floor(ay / TILE);
    return E.inside(c, r) ? { x: ax, y: ay, c: c, r: r } : null;
  }

  canvas.addEventListener('pointermove', function (ev) {
    if (screenState !== 'play' || paused || activeModal || !world || (cfg && cfg.duo)) return;
    var pt = pointerToArena(ev);
    if (!pt) return;
    pointerPos = { x: pt.x, y: pt.y };
    pointerCell = { c: pt.c, r: pt.r };
    ensureRoundStarted();
  });

  canvas.addEventListener('pointerdown', function (ev) {
    if (screenState !== 'play' || paused || activeModal || !world || (cfg && cfg.duo)) return;
    if (ev.button !== 0 && ev.button !== 2) return;
    var pt = pointerToArena(ev);
    if (!pt) return;
    pointerPos = { x: pt.x, y: pt.y };
    pointerCell = { c: pt.c, r: pt.r };
    pointerThrow = { c: pt.c, r: pt.r };
    ensureRoundStarted();
  });

  canvas.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  function readHumanInput(idxP, duo) {
    var K = Kit.keys;
    if (!duo) {
      var kx = (K.down('ArrowRight') || K.down('KeyD') ? 1 : 0) - (K.down('ArrowLeft') || K.down('KeyA') ? 1 : 0);
      var ky = (K.down('ArrowDown') || K.down('KeyS') ? 1 : 0) - (K.down('ArrowUp') || K.down('KeyW') ? 1 : 0);
      if (kx || ky) { pointerPos = null; pointerCell = null; }
      var thr = K.pressed('Space') || K.pressed('Enter') || K.pressed('NumpadEnter') || !!pointerThrow;
      var aim = pointerThrow || (pointerCell && !kx && !ky ? pointerCell : null);
      pointerThrow = null;
      var inp = {
        x: kx, y: ky,
        pointerX: (!kx && !ky && pointerPos) ? pointerPos.x : null,
        pointerY: (!kx && !ky && pointerPos) ? pointerPos.y : null,
        throw: thr, drop: thr,
        aimC: aim ? aim.c : null, aimR: aim ? aim.r : null,
        kick: K.pressed('KeyE')
      };
      if (kx || ky || thr || inp.kick || inp.pointerX != null) ensureRoundStarted();
      return inp;
    }
    if (idxP === 0) {
      var x1 = (K.down('KeyD') ? 1 : 0) - (K.down('KeyA') ? 1 : 0);
      var y1 = (K.down('KeyS') ? 1 : 0) - (K.down('KeyW') ? 1 : 0);
      var t1 = K.pressed('Space');
      if (x1 || y1 || t1) ensureRoundStarted();
      return { x: x1, y: y1, throw: t1, drop: t1, kick: K.pressed('KeyE') };
    }
    var x2 = (K.down('ArrowRight') ? 1 : 0) - (K.down('ArrowLeft') ? 1 : 0);
    var y2 = (K.down('ArrowDown') ? 1 : 0) - (K.down('ArrowUp') ? 1 : 0);
    var t2 = K.pressed('Enter') || K.pressed('NumpadEnter') || K.pressed('Slash');
    if (x2 || y2 || t2) ensureRoundStarted();
    return { x: x2, y: y2, throw: t2, drop: t2, kick: K.pressed('Period') };
  }

  function update(dt) {
    var K = Kit.keys;
    animT += dt;
    if (screenState === 'play') {
      if (activeModal === 'scrStages' || activeModal === 'scrShop') {
        if (K.pressed('Escape')) { sfx.back(); paused = false; showModal(null); }
        K.endFrame(); return;
      }
      if (paused) {
        if (K.anyPressed(['KeyP', 'Escape'])) resumeGame();
        else if (K.pressed('KeyR')) restartGame();
        K.endFrame(); return;
      }
      if (K.anyPressed(['KeyP', 'Escape'])) { pauseGame(); K.endFrame(); return; }
      if (K.pressed('KeyR')) { restartGame(); K.endFrame(); return; }
      if (world) {
        var duo = !!(cfg && cfg.duo);
        var humans = world.players.map(function (p, i) { return p.cpu ? null : readHumanInput(i, duo); });
        E.step(world, dt, AI.mix(world, humans));
        drainEvents(world);
        if (world.started && !$('startHint').hidden) $('startHint').hidden = true;
        if (world.pendingShake) { shake.add(world.pendingShake); world.pendingShake = 0; }
        shake.update(dt);
        if (world.phase !== 'play') onMatchEnded();
      }
    } else if (screenState === 'over') {
      if (resultDelay > 0) resultDelay -= dt;
      else if (K.anyPressed(['Enter', 'NumpadEnter', 'Space', 'KeyR'])) restartGame();
    }
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i]; if (!p.on) continue;
      p.life -= dt; if (p.life <= 0) { p.on = 0; continue; }
      p.vy += 480 * dt; p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (var k = bubbleKOs.length - 1; k >= 0; k--) {
      var ko = bubbleKOs[k]; ko.life -= dt; ko.x += ko.vx * dt + Math.sin(animT * 6 + k) * 28 * dt;
      ko.y += ko.vy * dt; ko.rot += ko.spin * dt;
      if (ko.life <= 0) bubbleKOs.splice(k, 1);
    }
    for (var fi = floats.length - 1; fi >= 0; fi--) {
      floats[fi].life -= dt; floats[fi].y -= 42 * dt;
      if (floats[fi].life <= 0) floats.splice(fi, 1);
    }
    K.endFrame();
  }

  function drawText(ctx, str, x, y, size, align, fill, plain, dir) {
    ctx.save(); ctx.direction = dir || 'rtl'; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.font = '700 ' + size + 'px Fredoka';
    if (!plain) { ctx.lineJoin = 'round'; ctx.strokeStyle = '#0f2942'; ctx.lineWidth = Math.max(3, size * 0.16); ctx.strokeText(str, x, y); }
    ctx.fillStyle = fill || '#fff'; ctx.fillText(str, x, y); ctx.restore();
  }

  function balloonColorKey(b) {
    if (b.owner < 0) return 'boss';
    return b.color === '#00d2b8' ? 'teal' : b.color === '#d946ef' ? 'neon' : b.color === '#fbbf24' ? 'gold' : 'blue';
  }

  function drawSplash(ctx, s) {
    var cells = s.cells; if (!cells.length) return;
    var ox = OX + (cells[0].c + 0.5) * TILE, oy = OY + (cells[0].r + 0.5) * TILE;
    var ck = s.color === '#00d2b8' ? 'teal' : s.color === '#d946ef' ? 'neon' : s.color === '#fbbf24' ? 'gold' : s.color === '#f43f5e' ? 'boss' : 'blue';
    ctx.save(); ctx.globalAlpha = Math.min(1, (s.life / s.max) * 1.6); ctx.lineCap = 'round';
    ctx.beginPath();
    for (var i = 1; i < cells.length; i++) { ctx.moveTo(ox, oy); ctx.lineTo(OX + (cells[i].c + 0.5) * TILE, OY + (cells[i].r + 0.5) * TILE); }
    ctx.lineWidth = TILE * 0.78; ctx.strokeStyle = s.color || '#22b8ff'; ctx.stroke();
    ctx.lineWidth = TILE * 0.34; ctx.strokeStyle = '#fff'; ctx.stroke();
    if (SPR['spc_' + ck]) ctx.drawImage(SPR['spc_' + ck], ox - 32, oy - 32);
    ctx.restore();
  }

  function drawAimReticle(ctx, w, p, col) {
    if (!p || p.state !== 'play') return;
    var aimC = (!p.id && !(cfg && cfg.duo) && pointerCell) ? pointerCell.c : null;
    var aimR = (!p.id && !(cfg && cfg.duo) && pointerCell) ? pointerCell.r : null;
    var target = E.resolveTossTarget(w, p, aimC, aimR);
    if (!target) return;
    var sx = OX + p.x, sy = OY + p.y - 10;
    var tx = OX + E.center(target.c), ty = OY + E.center(target.r);
    var mx = (sx + tx) * 0.5, my = (sy + ty) * 0.5 - 48;
    ctx.save();
    ctx.strokeStyle = col || 'rgba(56,189,248,0.85)';
    ctx.lineWidth = 3;
    ctx.setLineDash([7, 7]);
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(mx, my, tx, ty); ctx.stroke();
    ctx.setLineDash([]);
    var pulse = 0.5 + 0.5 * Math.sin(animT * 7);
    ctx.fillStyle = 'rgba(56,189,248,0.22)';
    ctx.beginPath(); ctx.arc(tx, ty, 19 + pulse * 4, 0, 6.283); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = '#fff';
    ctx.beginPath(); ctx.arc(tx, ty, 19 + pulse * 4, 0, 6.283); ctx.stroke();
    ctx.restore();
  }

  function drawFighterCard(ctx, p, x, y, scoreVal) {
    var sk = D.skinById(p.skin), out = p.state === 'out', isHero = !p.cpu;
    ctx.save();
    if (out) ctx.globalAlpha = 0.52;
    rr(ctx, x, y + 4, 192, 74, 18); ctx.fillStyle = 'rgba(15,41,66,0.35)'; ctx.fill();
    rr(ctx, x, y, 192, 74, 18);
    ctx.fillStyle = out ? '#334155' : 'rgba(15,35,60,0.92)'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = isHero ? '#fde047' : sk.splash; ctx.stroke();
    ctx.fillStyle = sk.suit; ctx.beginPath(); ctx.arc(x + 32, y + 37, 24, 0, 6.283); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#0f2942'; ctx.stroke();
    var spr = SPR['cm_' + p.skin + '_2_0'];
    if (spr) ctx.drawImage(spr, x + 8, y + 10, 48, 48);
    drawText(ctx, p.name, x + 180, y + 23, 17, 'right', isHero ? '#fde047' : '#fff', true);
    drawText(ctx, out ? '🫧' : ('⭐' + String(scoreVal || 0)), x + 64, y + 23, 14, 'left', out ? '#7dd3fc' : '#4ade80', true, 'ltr');
    var chips = '🎈×' + String(p.balloons) + '  💦×' + String(p.range) + (p.shield ? '  🛡️' : '');
    drawText(ctx, chips, x + 180, y + 52, 15, 'right', '#bae6fd', true, 'ltr');
    ctx.restore();
  }

  function drawArenaCell(mc, aid, c, r, t) {
    var x = c * TILE, y = r * TILE;
    mc.drawImage(SPR['fl_' + aid], x, y);
    if (t === D.PILLAR) mc.drawImage(SPR['pl_' + aid], x, y);
    else if (t === D.CRATE) mc.drawImage(SPR['cr_' + aid], x, y);
    else if (t === D.PIPE) mc.drawImage(SPR['pp_' + aid], x, y);
    else if (t === D.JELLY) mc.drawImage(SPR.jelly, x, y);
  }

  function render() {
    if (paused && pausePainted) return;
    var w = world; if (!w) return;
    var ctx = view.ctx, arena = D.arenaById(w.arena);
    var bgSpr = skyCache[w.arena];
    if (bgSpr) ctx.drawImage(bgSpr, 0, 0);
    else { ctx.fillStyle = arena.sky[0]; ctx.fillRect(0, 0, W, H); }

    ctx.save();
    if (screenState === 'play' && !paused) ctx.translate(shake.x || 0, shake.y || 0);
    rr(ctx, OX - 14, OY - 10, D.COLS * TILE + 28, D.ROWS * TILE + 28, 24); ctx.fillStyle = arena.rimDk; ctx.fill();
    rr(ctx, OX - 14, OY - 14, D.COLS * TILE + 28, D.ROWS * TILE + 26, 24); ctx.fillStyle = arena.rim; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#0f2942'; ctx.stroke();

    if (!arenaCv) {
      arenaCv = document.createElement('canvas'); arenaCv.width = D.COLS * TILE; arenaCv.height = D.ROWS * TILE;
      arenaCtx = arenaCv.getContext('2d');
    }
    var g = w.grid, len = D.COLS * D.ROWS;
    if (bakedArenaId !== w.arena) {
      for (var r = 0; r < D.ROWS; r++) for (var c = 0; c < D.COLS; c++) {
        var idx0 = r * D.COLS + c, t0 = g[idx0];
        bakedGrid[idx0] = t0;
        drawArenaCell(arenaCtx, w.arena, c, r, t0);
      }
      bakedArenaId = w.arena;
    } else {
      for (var gi = 0; gi < len; gi++) {
        if (bakedGrid[gi] !== g[gi]) {
          bakedGrid[gi] = g[gi];
          drawArenaCell(arenaCtx, w.arena, gi % D.COLS, (gi / D.COLS) | 0, g[gi]);
        }
      }
    }
    ctx.drawImage(arenaCv, OX, OY);

    // Draw crisp 3-tile water-balloon throw arc preview for human players
    if (screenState === 'play' && !paused && !activeModal) {
      drawAimReticle(ctx, w, w.players[0], '#38bdf8');
      if (cfg && cfg.duo && w.players[1] && !w.players[1].cpu) drawAimReticle(ctx, w, w.players[1], '#00f5d4');
    }

    for (var di = 0; di < w.drops.length; di++) {
      var drp = w.drops[di], pSpr = SPR['pu_' + drp.kind];
      if (pSpr) ctx.drawImage(pSpr, OX + drp.c * TILE + 4, OY + drp.r * TILE + 4 + Math.sin(animT * 5 + di) * 4);
    }

    for (var bi = 0; bi < w.balloons.length; bi++) {
      var b = w.balloons[bi], hot = !b.lob && b.fuse < 0.55;
      var bx = OX + b.x, by = OY + b.y;
      if (b.lob) {
        var u = Math.min(1, b.lob.t / b.lob.dur);
        ctx.fillStyle = 'rgba(15,41,66,0.22)';
        ctx.beginPath(); ctx.ellipse(bx, by + 16, 16 * (1 - Math.sin(u * 3.1415) * 0.35), 6, 0, 0, 6.283); ctx.fill();
      } else {
        var pulse = 0.5 + 0.5 * Math.sin(animT * (hot ? 22 : 9) + b.id);
        ctx.strokeStyle = hot ? 'rgba(244,63,94,' + (0.6 + pulse * 0.35) + ')' : 'rgba(14,165,233,' + (0.4 + pulse * 0.25) + ')';
        ctx.lineWidth = hot ? 4 : 3;
        ctx.beginPath(); ctx.arc(bx, by + 6, 22 + pulse * (hot ? 6 : 3), 0, 6.283); ctx.stroke();
      }
      var bSpr = SPR['bl_' + balloonColorKey(b) + '_' + (Math.floor(animT * (hot ? 14 : 6) + b.id) % 2)];
      var arcY = b.lob ? Math.sin(Math.min(1, b.lob.t / b.lob.dur) * 3.1415) * 58 : 0;
      var sc = b.lob ? 1.15 : (hot ? 1 + Math.sin(animT * 24) * 0.12 : 1.05);
      ctx.save(); ctx.translate(bx, by - arcY); ctx.scale(sc, sc);
      if (bSpr) ctx.drawImage(bSpr, -TILE / 2, -TILE / 2);
      ctx.restore();
    }

    for (var si = 0; si < w.splashes.length; si++) drawSplash(ctx, w.splashes[si]);

    for (var pi2 = 0; pi2 < w.players.length; pi2++) {
      var pl = w.players[pi2];
      if (pl.state !== 'play' || (pl.invT > 0 && Math.floor(animT * 16) % 2 === 1)) continue;
      var px = OX + pl.x, py = OY + pl.y, fr2 = Math.floor(animT * 7 + pl.id) % 2;
      if (pl.mount) ctx.drawImage(SPR['mt_' + fr2], px - 38, py - 12);
      ctx.drawImage(SPR['cm_' + pl.skin + '_' + pl.face + '_' + fr2], px - 40, py - (pl.mount ? 58 : 48));
      if (pl.shield > 0) {
        ctx.save(); ctx.strokeStyle = '#e0f2fe'; ctx.fillStyle = 'rgba(56,189,248,0.22)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(px, py - 8, 32, 0, 6.283); ctx.fill(); ctx.stroke(); ctx.restore();
      }
      if (!pl.cpu) drawText(ctx, (cfg && cfg.duo) ? (pl.id === 0 ? 'ل1' : 'ل2') : 'أنت', px, py - (pl.mount ? 66 : 54), 15, 'center', '#fde047');
    }

    if (w.boss && w.boss.hp > 0 && !(w.boss.invT > 0 && Math.floor(animT * 18) % 2 === 1)) {
      ctx.drawImage(SPR['bs_king_' + (Math.floor(animT * 6) % 2)], OX + w.boss.x - 62, OY + w.boss.y - 68);
    }

    // Giant shimmering trapped-in-bubble floating KO animations!
    for (var ki = 0; ki < bubbleKOs.length; ki++) {
      var ko = bubbleKOs[ki];
      ctx.save(); ctx.translate(ko.x, ko.y);
      ctx.globalAlpha = Math.min(1, (ko.life / ko.max) * 1.4);
      ctx.save(); ctx.rotate(ko.rot); if (ko.spr) ctx.drawImage(ko.spr, -30, -30, 60, 60); ctx.restore();
      ctx.fillStyle = 'rgba(125, 211, 252, 0.35)';
      ctx.strokeStyle = '#e0f2fe'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 42, 0, 6.283); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.ellipse(-14, -14, 10, 6, -0.6, 0, 6.283); ctx.fill();
      ctx.restore();
    }

    for (var qi = 0; qi < parts.length; qi++) {
      var pt = parts[qi]; if (!pt.on) continue;
      ctx.globalAlpha = Math.max(0, pt.life / pt.max); ctx.fillStyle = pt.col;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r, 0, 6.283); ctx.fill();
    }
    for (var fli = 0; fli < floats.length; fli++) {
      var fl = floats[fli];
      ctx.globalAlpha = Math.min(1, (fl.life / fl.max) * 1.5);
      drawText(ctx, fl.txt, fl.x, fl.y, 24, 'center', fl.col);
    }
    ctx.globalAlpha = 1; ctx.restore();

    // Top-center 30s Timer + Stage Pill
    var rem = Math.max(0, Math.ceil(w.roundTime - w.time));
    var titleLbl = cfg && cfg.duo ? ('👥 لاعبان  ·  ⏱ ' + String(rem)) : ('المرحلة ' + String(w.stageNum) + '  ·  ⏱ ' + String(rem));
    rr(ctx, 490, 14, 300, 48, 24);
    ctx.fillStyle = w.rush ? '#be123c' : 'rgba(15,35,60,0.92)'; ctx.fill();
    ctx.lineWidth = 3.5; ctx.strokeStyle = w.rush ? '#fde047' : '#38bdf8'; ctx.stroke();
    drawText(ctx, titleLbl, 640, 39, 22, 'center', w.rush ? '#fef08a' : '#fff', true);

    if (w.boss && w.boss.hp > 0) {
      rr(ctx, 480, 66, 320, 20, 10); ctx.fillStyle = '#0f2942'; ctx.fill();
      rr(ctx, 483, 69, 314 * (w.boss.hp / w.boss.maxHp), 14, 7); ctx.fillStyle = '#ef4444'; ctx.fill();
      drawText(ctx, w.boss.name + ' (' + String(w.boss.hp) + '/' + String(w.boss.maxHp) + ')', 640, 76, 13, 'center', '#fff');
    }

    for (var fi2 = 0; fi2 < w.players.length && fi2 < 4; fi2++) {
      drawFighterCard(ctx, w.players[fi2], fi2 % 2 === 0 ? 16 : 1072, 104 + Math.floor(fi2 / 2) * 88, scores[w.players[fi2].id] || 0);
    }
    if (paused) pausePainted = true;
  }

  function renderStagesMenu() {
    $('diffDesc').textContent = D.diffById(save.diff).desc;
    var btns = $('diffBar').querySelectorAll('button');
    for (var i = 0; i < btns.length; i++) btns[i].className = btns[i].getAttribute('data-diff') === save.diff ? 'on' : '';
    var grid = $('stageGrid'); grid.innerHTML = '';
    D.STAGES.forEach(function (st) {
      var card = document.createElement('button'), best = save.best[st.id] || 0;
      card.type = 'button';
      card.className = 'stage-card' + (st.boss ? ' boss' : '') + (cfg && cfg.stage && cfg.stage.id === st.id && !cfg.duo ? ' active' : '');
      card.innerHTML = '<strong>' + (st.boss ? '👑 ' : '') + st.num + '. ' + st.name + '</strong><span>' + (st.selfSafe ? '🫧 آمن من بالونك' : '⚡ تحدي سريع') + '</span><span class="st-stars">' + '★'.repeat(best) + '☆'.repeat(3 - best) + '</span>';
      card.onclick = function () { sfx.tap(); beginMatch({ stage: st, duo: false, diff: save.diff }); };
      grid.appendChild(card);
    });
  }

  function renderShopMenu() {
    $('lockerBal').textContent = 'العملات: ' + String(save.coins) + ' · النجوم: ' + String(save.stars);
    var grid = $('skinGrid'); grid.innerHTML = '';
    D.SKINS.forEach(function (sk) {
      var owned = !!save.owned[sk.id], active = save.skin === sk.id, div = document.createElement('div');
      div.className = 'skin-card' + (active ? ' active' : '');
      div.innerHTML = '<div class="swatch" style="background:' + sk.suit + ';box-shadow:inset 0 -8px 0 ' + sk.band + '"></div><div class="skin-info"><strong>' + sk.name + '</strong><small>' + sk.desc + '</small></div>';
      var act = document.createElement('button'); act.type = 'button'; act.className = 'skin-act' + (owned ? ' owned' : '');
      if (active) { act.textContent = 'مُجهّز'; act.disabled = true; }
      else if (owned) {
        act.textContent = 'اختيار';
        act.onclick = function () { save.skin = sk.id; if (world && world.players[0]) world.players[0].skin = sk.id; sfx.select(); persist(); renderShopMenu(); };
      } else {
        act.textContent = 'شراء (' + String(sk.cost) + ')'; act.disabled = save.coins < sk.cost;
        act.onclick = function () {
          if (save.coins < sk.cost) return;
          save.coins -= sk.cost; save.owned[sk.id] = 1; save.skin = sk.id;
          if (world && world.players[0]) world.players[0].skin = sk.id;
          sfx.item(); persist(); renderShopMenu();
        };
      }
      div.appendChild(act); grid.appendChild(div);
    });
  }

  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) { if (e.detail > 0) el.blur(); fn(); });
  }
  $('diffBar').addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-diff]'); if (!btn) return;
    save.diff = btn.getAttribute('data-diff'); sfx.select(); persist(); renderStagesMenu();
  });
  bindBtn('pauseBtn', function () { if (paused) resumeGame(); else pauseGame(); });
  bindBtn('btn2P', function () { sfx.tap(); beginMatch({ duo: !(cfg && cfg.duo), stage: D.STAGES[0], diff: save.diff }); });
  bindBtn('btnStages', function () { sfx.select(); paused = true; renderStagesMenu(); showModal('scrStages'); });
  bindBtn('btnShop', function () { sfx.select(); paused = true; renderShopMenu(); showModal('scrShop'); });
  bindBtn('stagesBack', function () { sfx.back(); paused = false; showModal(null); });
  bindBtn('shopBack', function () { sfx.back(); paused = false; showModal(null); });
  bindBtn('bResume', resumeGame);
  bindBtn('bRestart', restartGame);
  bindBtn('bPause2P', function () { sfx.tap(); beginMatch({ duo: !(cfg && cfg.duo), stage: D.STAGES[0], diff: save.diff }); });
  bindBtn('bPauseStages', function () { sfx.select(); renderStagesMenu(); showModal('scrStages'); });
  bindBtn('rAgain', restartGame);
  bindBtn('r2P', function () { sfx.tap(); beginMatch({ duo: !(cfg && cfg.duo), stage: D.STAGES[0], diff: save.diff }); });

  $('bombBtn').addEventListener('pointerdown', function (ev) {
    ev.stopPropagation(); ev.preventDefault();
    if (screenState === 'play' && !paused && !activeModal && world && world.players[0]) {
      pointerThrow = E.resolveTossTarget(world, world.players[0]);
      ensureRoundStarted();
    }
  });

  Kit.lifecycle({
    pause: function () { pauseGame(); },
    reset: function () { pointerPos = null; pointerThrow = null; pointerCell = null; }
  });
  canvas.addEventListener('contextrestored', function () { bootSprites(); pausePainted = false; });

  window.__game = {
    get screen() { return screenState; },
    get paused() { return paused; },
    get world() { return world; },
    get scores() { return scores; },
    get roundOpen() { return roundOpen; },
    get save() { return save; },
    info: function () {
      var p = world && world.players[0];
      return {
        t: world ? Number(world.time.toFixed(3)) : 0,
        px: p ? Math.round(p.x) : 0, py: p ? Math.round(p.y) : 0,
        freeze: world ? world.freeze : 0, started: world ? world.started : false,
        throws: world ? world.throws : 0, balloons: world ? world.balloons.length : 0,
        stage: world ? world.stageNum : 1, duo: !!(cfg && cfg.duo)
      };
    },
    start: function (o) {
      o = o || {};
      var st = o.stage ? (typeof o.stage === 'string' ? D.stageById(o.stage) : D.stageByNum(o.stage)) : D.STAGES[0];
      beginMatch({ duo: !!o.duo, stage: st, diff: o.diff || save.diff, seed: o.seed, started: !!o.started });
    },
    winRound: function (team) { if (world) E.forceEnd(world, team == null ? 0 : team); },
    setTime: function (sec) { if (world) { world.started = true; world.freeze = 0; world.time = sec; } },
    pause: pauseGame, resume: resumeGame, restart: restartGame
  };

  bootSprites();
  // Zero-Title Live Stage 1 Boot!
  beginMatch({ stage: D.STAGES[0], duo: false, diff: save.diff, seed: 101, started: false });
  Kit.loop(update, render);
  Kit.ready();
})();

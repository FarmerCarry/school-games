/* هجوم الروبوتات — 1-Hand Bot Magnet Survivor (1P & 2P Co-op).
 * Zero-title Wave 1 boot, 1-hand Mouse-Follow + Arrows/WASD steering, auto foam blaster,
 * giant 240px magnetic bolt vacuum, ~8s 1-click Upgrade Cards (SAW / ZAP / MISSILES / DUCK TORNADO),
 * Left-Click / Space Blast Shield knockback, 1-click 2P Co-op toggle, and Kit.dda pacing.
 */
(function () {
  'use strict';

  var D = window.RSData, E = window.RSEngine;
  var VW = D.VIEW_W, VH = D.VIEW_H, TILE = 256;
  var canvas = document.getElementById('game'), uiEl = document.getElementById('ui');

  var view = Kit.fit(canvas, VW, VH, { maxDpr: 1.5, onResize: syncUi });
  var ctx = view.ctx, dirty = true;

  function syncUi(v) {
    var cur = v || view;
    uiEl.style.left = canvas.style.left;
    uiEl.style.top = canvas.style.top;
    uiEl.style.transform = 'scale(' + cur.scale + ')';
    dirty = true;
  }
  canvas.addEventListener('contextrestored', function () { spriteCache = Object.create(null); dirty = true; });

  var store = Kit.store('robo-swarm');
  var saveStatus = Kit.saveStatus ? Kit.saveStatus({ retry: persist }) : null;
  var rawSave = store.get('save', null);
  if (!rawSave || typeof rawSave !== 'object') rawSave = {};
  var save = {
    coins: Math.max(0, rawSave.coins | 0),
    equipped: Math.max(0, Math.min(4, rawSave.equipped | 0)),
    skins: Array.isArray(rawSave.skins) && rawSave.skins.length === 5
      ? [1, rawSave.skins[1] ? 1 : 0, rawSave.skins[2] ? 1 : 0, rawSave.skins[3] ? 1 : 0, rawSave.skins[4] ? 1 : 0]
      : [1, 0, 0, 0, 0],
    wins: Math.max(0, rawSave.wins | 0),
    best: Math.max(0, rawSave.best | 0)
  };
  function persist() {
    var ok = store.set('save', save) !== false;
    if (saveStatus) { if (ok) saveStatus.saved(); else saveStatus.failed(); }
  }

  var dda = Kit.dda('robo-swarm', { id: 'arena', start: 0.30, target: 0.72, tiers: 5 });
  var shake = Kit.shake();
  Kit.muteButton();

  var spriteCache = Object.create(null);
  function bake(key, w, h, fn) {
    var cached = spriteCache[key];
    if (cached) return cached;
    var c = document.createElement('canvas'); c.width = w; c.height = h;
    fn(c.getContext('2d'), w, h);
    spriteCache[key] = c;
    return c;
  }
  function rr(g, x, y, w, h, r) {
    g.beginPath(); g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
  }

  function tileSprite(idx) {
    var a = D.arenas[idx];
    return bake('tile_' + a.id, TILE, TILE, function (g) {
      g.fillStyle = a.bg; g.fillRect(0, 0, TILE, TILE);
      var plates = [[10, 10, 108, 108], [138, 10, 108, 108], [10, 138, 108, 108], [138, 138, 108, 108]];
      for (var p = 0; p < plates.length; p++) {
        var pl = plates[p];
        g.fillStyle = (p === 0 || p === 3) ? a.plate : 'rgba(255,255,255,0.035)';
        rr(g, pl[0], pl[1], pl[2], pl[3], 12); g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.09)'; g.lineWidth = 1.5; g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.22)';
        var rv = [[10, 10], [pl[2] - 10, 10], [10, pl[3] - 10], [pl[2] - 10, pl[3] - 10]];
        for (var r = 0; r < 4; r++) { g.beginPath(); g.arc(pl[0] + rv[r][0], pl[1] + rv[r][1], 2.2, 0, 6.28); g.fill(); }
      }
      g.strokeStyle = a.grid; g.lineWidth = 2;
      g.beginPath(); g.moveTo(128, 0); g.lineTo(128, TILE); g.moveTo(0, 128); g.lineTo(TILE, 128); g.stroke();
      g.fillStyle = a.border; g.globalAlpha = 0.36;
      g.beginPath(); g.arc(128, 128, 5, 0, 6.28); g.fill();
      g.globalAlpha = 1;
    });
  }

  function mechSprite(skinIdx) {
    var sk = D.skins[skinIdx] || D.skins[0];
    return bake('mech_' + skinIdx, 96, 96, function (g) {
      g.translate(48, 48);
      g.fillStyle = sk.trim;
      g.beginPath(); g.moveTo(-26, -9); g.lineTo(-40, 0); g.lineTo(-26, 9); g.closePath(); g.fill();
      g.lineWidth = 3; g.strokeStyle = '#090d1a';
      g.fillStyle = '#92b4d8';
      rr(g, 8, -24, 31, 12, 5); g.fill(); g.stroke();
      rr(g, 8, 12, 31, 12, 5); g.fill(); g.stroke();
      g.fillStyle = sk.trim;
      rr(g, 30, -22, 9, 8, 3); g.fill();
      rr(g, 30, 14, 9, 8, 3); g.fill();
      g.fillStyle = sk.dark;
      rr(g, -22, -32, 36, 16, 8); g.fill(); g.stroke();
      rr(g, -22, 16, 36, 16, 8); g.fill(); g.stroke();
      g.fillStyle = sk.body;
      rr(g, -24, -22, 48, 44, 15); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.32)';
      rr(g, -17, -16, 22, 12, 6); g.fill();
      g.fillStyle = '#0c1326'; rr(g, 1, -14, 18, 28, 7); g.fill();
      g.fillStyle = sk.visor; rr(g, 4, -11, 12, 22, 5); g.fill();
      g.fillStyle = '#fff'; rr(g, 7, -8, 4, 8, 2); g.fill();
    });
  }

  function enemySprite(kind, frame) {
    if (kind === 5) {
      return bake('boss_' + frame, 168, 168, function (g) {
        g.translate(84, 84);
        var weak = frame === 2;
        g.lineWidth = 5; g.strokeStyle = '#0d0612';
        g.fillStyle = '#2d142c';
        rr(g, -54, -66, 56, 26, 10); g.fill(); g.stroke();
        rr(g, -54, 40, 56, 26, 10); g.fill(); g.stroke();
        g.fillStyle = '#ff9f1c';
        for (var r = -46; r <= -12; r += 16) { g.beginPath(); g.arc(r, -53, 5, 0, 6.28); g.arc(r, 53, 5, 0, 6.28); g.fill(); }
        g.fillStyle = weak ? '#ff8a24' : '#d92648';
        rr(g, -50, -48, 98, 96, 24); g.fill(); g.stroke();
        // Golden King Robot crown on top!
        g.fillStyle = '#ffe14a';
        g.beginPath(); g.moveTo(-26, -46); g.lineTo(-34, -70); g.lineTo(-10, -56); g.lineTo(0, -76); g.lineTo(10, -56); g.lineTo(34, -70); g.lineTo(26, -46); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#8fa6c9';
        rr(g, 32, -32, 32, 18, 7); g.fill(); g.stroke();
        rr(g, 32, 14, 32, 18, 7); g.fill(); g.stroke();
        g.fillStyle = '#140b1c'; g.beginPath(); g.arc(-4, 0, 24, 0, 6.28); g.fill();
        g.fillStyle = weak ? '#fff275' : '#ff3ea5'; g.beginPath(); g.arc(-4, 0, weak ? 19 : 13, 0, 6.28); g.fill();
        g.fillStyle = '#ffe14a'; rr(g, 18, -22, 16, 44, 6); g.fill();
      });
    }
    return bake('bot_' + kind + '_' + frame, 88, 88, function (g) {
      g.translate(44, 44);
      var off = frame ? 3 : -3;
      g.lineWidth = 3.5; g.strokeStyle = '#0d1021';
      if (kind === 0) {
        // Cute wind-up toy robot with turning gold key on its back!
        g.fillStyle = '#ffe14a';
        rr(g, -30, -4 + off * 0.4, 14, 8, 3); g.fill(); g.stroke();
        g.beginPath(); g.arc(-32, -6 + off * 0.4, 6, 0, 6.28); g.arc(-32, 6 + off * 0.4, 6, 0, 6.28); g.fill(); g.stroke();
        g.fillStyle = '#25b8ff';
        g.beginPath(); g.arc(0, 0, 19, 0, 6.28); g.fill(); g.stroke();
        g.fillStyle = '#ffe14a'; g.beginPath(); g.arc(7, -6, 5, 0, 6.28); g.arc(7, 6, 5, 0, 6.28); g.fill();
        g.fillStyle = '#0d1021'; g.beginPath(); g.arc(8.5, -6, 2.2, 0, 6.28); g.arc(8.5, 6, 2.2, 0, 6.28); g.fill();
      } else if (kind === 1) {
        g.fillStyle = '#ffe14a';
        g.beginPath(); g.moveTo(19, 0); g.lineTo(-13, -15 - off * 0.4); g.lineTo(-6, 0); g.lineTo(-13, 15 + off * 0.4); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(5, 0, 4.5, 0, 6.28); g.fill();
      } else if (kind === 2) {
        g.fillStyle = '#28e7ff'; rr(g, -30, -10, 9, 20, 4); g.fill();
        g.fillStyle = '#ff6b2b'; rr(g, -22, -18, 42, 36, 10); g.fill(); g.stroke();
        g.fillStyle = '#ffe14a'; g.beginPath(); g.moveTo(29, 0); g.lineTo(12, -17); g.lineTo(12, 17); g.closePath(); g.fill(); g.stroke();
      } else if (kind === 3) {
        g.fillStyle = 'rgba(194,102,255,0.42)';
        g.beginPath(); g.arc(-14, -17, 10 + (frame ? 1 : 0), 0, 6.28); g.arc(-14, 17, 10 + (frame ? 0 : 1), 0, 6.28); g.fill();
        g.fillStyle = '#a64dff'; rr(g, -16, -16, 34, 32, 12); g.fill(); g.stroke();
        g.fillStyle = '#ff3864'; g.beginPath(); g.arc(10, 0, 7, 0, 6.28); g.fill();
      } else {
        g.fillStyle = '#4a608a'; rr(g, -26, -26, 52, 52, 14); g.fill(); g.stroke();
        g.fillStyle = '#5ce07a'; rr(g, -16, -18, 32, 36, 9); g.fill();
        g.fillStyle = '#ff385c'; rr(g, 6, -11, 10, 22, 4); g.fill();
      }
    });
  }

  function boltSprite() {
    return bake('bolt_pickup', 28, 28, function (g) {
      g.translate(14, 14); g.fillStyle = '#ffe14a'; g.strokeStyle = '#1b1200'; g.lineWidth = 2.5;
      g.beginPath();
      for (var i = 0; i < 6; i++) { var a = i * 1.047; if (i === 0) g.moveTo(Math.cos(a) * 10, Math.sin(a) * 10); else g.lineTo(Math.cos(a) * 10, Math.sin(a) * 10); }
      g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#fff8b8'; g.beginPath(); g.arc(0, 0, 4, 0, 6.28); g.fill();
    });
  }

  function sawSprite() {
    return bake('buzzsaw', 44, 44, function (g) {
      g.translate(22, 22); g.fillStyle = '#ffe14a';
      for (var i = 0; i < 8; i++) { g.save(); g.rotate(i * 0.785); g.beginPath(); g.moveTo(0, -20); g.lineTo(6, -11); g.lineTo(-6, -11); g.closePath(); g.fill(); g.restore(); }
      g.fillStyle = '#28e7ff'; g.beginPath(); g.arc(0, 0, 11, 0, 6.28); g.fill();
      g.fillStyle = '#0d152b'; g.beginPath(); g.arc(0, 0, 4, 0, 6.28); g.fill();
    });
  }

  function duckSprite() {
    return bake('rubber_duck', 46, 46, function (g) {
      g.translate(23, 25); g.lineWidth = 3; g.strokeStyle = '#141428';
      g.fillStyle = '#ffe14a';
      g.beginPath(); g.ellipse(-2, 4, 15, 11, 0, 0, 6.28); g.fill(); g.stroke();
      g.beginPath(); g.arc(7, -8, 10, 0, 6.28); g.fill(); g.stroke();
      g.fillStyle = '#ff7b24';
      g.beginPath(); g.ellipse(17, -6, 6, 4, 0, 0, 6.28); g.fill(); g.stroke();
      g.fillStyle = '#141428'; g.beginPath(); g.arc(10, -10, 2.3, 0, 6.28); g.fill();
    });
  }

  var PMAX = 140, POP_MAX = 20, sparks = new Array(PMAX), spIdx = 0, popups = new Array(POP_MAX), popIdx = 0;
  for (var si = 0; si < PMAX; si++) sparks[si] = { on: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, max: 1, r: 4, color: '#fff' };
  for (var pi = 0; pi < POP_MAX; pi++) popups[pi] = { on: false, x: 0, y: 0, life: 0, label: '', color: '#fff' };

  function addBurst(x, y, n, color, spd) {
    if (Kit.motion && Kit.motion.reduced()) n = Math.min(3, n);
    for (var i = 0; i < n; i++) {
      var p = sparks[spIdx]; spIdx = (spIdx + 1) % PMAX;
      var a = (i / n) * 6.28 + spIdx * 0.37, v = spd * (0.45 + (i % 4) * 0.2);
      p.on = true; p.x = x; p.y = y; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.life = p.max = 0.28 + (i % 3) * 0.08; p.r = 3 + (i % 3) * 1.8; p.color = color;
    }
  }
  function addPopup(x, y, label, color) {
    var p = popups[popIdx]; popIdx = (popIdx + 1) % POP_MAX;
    p.on = true; p.x = x; p.y = y; p.life = 1.15; p.label = label; p.color = color || '#ffe14a';
  }
  function clearFx() {
    for (var i = 0; i < PMAX; i++) sparks[i].on = false;
    for (var j = 0; j < POP_MAX; j++) popups[j].on = false;
  }

  var lastPopAt = 0, lastCoinAt = 0;
  function sfxPop(mag) { var t = performance.now(); if (t - lastPopAt >= 60 && Kit.juice) { lastPopAt = t; Kit.juice.pop(mag); } }
  function sfxCoin(st) { var t = performance.now(); if (t - lastCoinAt >= 75 && Kit.juice) { lastCoinAt = t; Kit.juice.coin(st); } }

  var gameState = 'play', garageReturn = 'play', pick = { players: 1, difficulty: 'easy', arena: 0 };
  var run = null, roundOpen = false, bannerUntil = 0, idleClock = 0, tutStart = false, tutDone = false;
  var mouse = { active: false, screenX: 640, screenY: 360, startX: 640, startY: 360, shieldQueued: false };

  function $(id) { return document.getElementById(id); }
  function showOverlay(id) {
    var list = ['scrUpgrade', 'scrGarage', 'scrPause', 'scrResult'];
    for (var i = 0; i < list.length; i++) $(list[i]).hidden = list[i] !== id;
  }
  function fmtClock(sec) { var s = Math.max(0, Math.floor(sec)); return ((s / 60) | 0) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60); }
  function showBanner(msg, dur) { var b = $('banner'); b.textContent = msg; b.hidden = false; bannerUntil = (run ? run.t : 0) + (dur || 2.0); }

  function closeOpenRoundAsQuit() {
    if (run && roundOpen) { roundOpen = false; Kit.stats.end('quit', run.score | 0); }
  }
  function ensureRoundStarted() {
    if (!run || roundOpen) return;
    roundOpen = true;
    Kit.stats.round(run.arena.id + '_' + run.players + 'p');
    if (!tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
  }

  function paintControlsUI() {
    var two = pick.players === 2;
    var b2p = $('btn2pToggle');
    b2p.setAttribute('aria-pressed', String(two));
    b2p.textContent = two ? '👥 لاعبان ✓' : '👥 لاعبان';
    $('btnPause2p').textContent = two ? '👤 التبديل للاعب واحد' : '👥 التبديل لوضع لاعبين';
    $('btnRes2p').textContent = two ? '👤 لعب فردي' : '👥 تحدي لاعبين';
    var ar = D.arenas[pick.arena];
    $('btnArenaCycle').textContent = ar.icon + ' ' + ar.name;
    $('readyTipText').innerHTML = two
      ? 'م1: <span class="sg-key" dir="ltr">WASD</span> + <span class="sg-key">مسافة</span> · م2: الأسهم + <span class="sg-key">إدخال</span>'
      : 'حرّك الفأرة أو الأسهم للانطلاق · انقر أو <span class="sg-key">مسافة</span> لدرع الانفجار!';

    var diffBtns = $('diffRow').querySelectorAll('button');
    for (var i = 0; i < diffBtns.length; i++) diffBtns[i].className = 'rs-chip' + (pick.difficulty === diffBtns[i].getAttribute('data-diff') ? ' on' : '');

    var arenaRow = $('arenaRow'); arenaRow.innerHTML = '';
    D.arenas.forEach(function (a, idx) {
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'rs-arena' + (pick.arena === idx ? ' on' : '');
      btn.title = a.desc;
      var sw = document.createElement('span'); sw.className = 'sw';
      sw.style.background = 'linear-gradient(135deg,' + a.border + ',' + a.accent + ')';
      sw.textContent = a.icon || '⚡';
      var nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = a.name;
      btn.appendChild(sw); btn.appendChild(nm);
      btn.addEventListener('click', function () { pick.arena = idx; if (Kit.juice) Kit.juice.tap(); startRun({ sound: false }); });
      arenaRow.appendChild(btn);
    });
  }

  function paintGarageUI() {
    $('garageCoins').textContent = String(save.coins);
    var box = $('skinList'); box.innerHTML = '';
    D.skins.forEach(function (sk, idx) {
      var card = document.createElement('div');
      card.className = 'rs-skin' + (save.equipped === idx ? ' on' : '');
      var prev = document.createElement('canvas'); prev.width = 96; prev.height = 96;
      prev.getContext('2d').drawImage(mechSprite(idx), 0, 0);
      var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = sk.name;
      var btn = document.createElement('button'); btn.type = 'button';
      btn.className = 'sg-btn' + (save.equipped === idx ? ' good' : '');
      if (save.skins[idx]) {
        btn.textContent = save.equipped === idx ? 'مُجهّز' : 'تجهيز';
        btn.disabled = save.equipped === idx;
        btn.addEventListener('click', function () {
          save.equipped = idx; persist();
          if (run) { run.mechs[0].skin = idx; if (run.mechs[1]) run.mechs[1].skin = (idx + 1) % D.skins.length; }
          if (Kit.juice) Kit.juice.select(); paintGarageUI(); dirty = true;
        });
      } else {
        btn.textContent = sk.cost + ' ⚙️'; btn.disabled = save.coins < sk.cost;
        btn.addEventListener('click', function () {
          if (save.coins < sk.cost) return;
          save.coins -= sk.cost; save.skins[idx] = 1; save.equipped = idx; persist();
          if (run) { run.mechs[0].skin = idx; if (run.mechs[1]) run.mechs[1].skin = (idx + 1) % D.skins.length; }
          if (Kit.juice) Kit.juice.levelUp(); paintGarageUI(); dirty = true;
        });
      }
      card.appendChild(prev); card.appendChild(nm); card.appendChild(btn); box.appendChild(card);
    });
  }

  function showUpgradeCards(choices) {
    if (!choices || !choices.length) return;
    gameState = 'upgrade';
    mouse.shieldQueued = false;
    Kit.keys.reset();
    $('upTitle').textContent = 'المستوى ' + run.level + ' — اختر ترقية!';
    var box = $('upCards'); box.innerHTML = '';
    choices.forEach(function (kind, idx) {
      var u = D.upgrades[kind], nextLv = Math.min(5, (run.mechs[0].lv[kind] || 0) + 1);
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'rs-card';
      btn.style.setProperty('--c', u.color);
      btn.setAttribute('data-upgrade', String(kind));
      btn.innerHTML =
        '<span class="ico">' + u.icon + '</span>' +
        '<span class="nm">' + u.name + '</span>' +
        '<span class="lv">مستوى ' + nextLv + ' · زر ' + (idx + 1) + '</span>' +
        '<span class="ds">' + u.desc + '</span>';
      btn.addEventListener('click', function () { chooseUpgrade(kind); });
      box.appendChild(btn);
    });
    showOverlay('scrUpgrade');
    dirty = true;
  }

  function chooseUpgrade(kind) {
    if (!run || !run.pendingChoices) return;
    E.pickUpgrade(run, kind);
    processEvents();
    gameState = 'play';
    showOverlay(null);
    mouse.active = false; mouse.startX = mouse.screenX; mouse.startY = mouse.screenY;
    canvas.focus({ preventScroll: true });
    if (Kit.juice) Kit.juice.levelUp();
    if (!tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
    updateHud();
    dirty = true;
  }

  function startRun(opts) {
    opts = opts || {};
    closeOpenRoundAsQuit(); clearFx();
    var ddaMul = dda.value(0.80, 1.22);
    run = E.createRun({
      arena: pick.arena, difficulty: pick.difficulty, players: pick.players, ddaMul: ddaMul,
      skins: [save.equipped, (save.equipped + 1) % D.skins.length],
      started: false,
      seed: ((Date.now() & 0xfffffff) ^ ((Math.random() * 0xffffff) | 0)) >>> 0
    });
    roundOpen = false; gameState = 'play';
    mouse.active = false; mouse.shieldQueued = false;
    mouse.startX = mouse.screenX; mouse.startY = mouse.screenY;

    showOverlay(null);
    paintControlsUI();
    try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    $('xpTrack').hidden = false; $('btnPause').hidden = false; $('hud').hidden = false;
    $('btn2pToggle').hidden = false; $('btnArenaCycle').hidden = false; $('btnGarageHud').hidden = false;
    $('bossBar').hidden = true; $('banner').hidden = true; $('readyTip').hidden = false;
    updateHud();
    if (opts.sound && Kit.juice) Kit.juice.select();
    dirty = true;
  }

  function finishRound(outcome) {
    if (!run) return;
    var win = outcome === 'win', pts = run.score | 0;
    if (roundOpen) {
      roundOpen = false;
      if (run.players === 1) dda.result(win ? 1 : Math.min(0.85, run.t / D.ROUND_SEC));
      Kit.stats.end(win ? 'win' : 'lose', pts);
    }
    gameState = win ? 'win' : 'over';

    var earned = Math.max(10, (run.bolts | 0) + Math.floor(run.kills * 0.5) + (win ? 40 : 10));
    save.coins += earned;
    if (win) save.wins++;
    if (pts > save.best) save.best = pts;
    persist();

    $('bossBar').hidden = true; $('banner').hidden = true; $('readyTip').hidden = true;
    $('resTitle').textContent = win ? 'انتصار ساحق!' : 'تحطّم الآلي!';
    var st = win ? run.stars : 0, starHtml = '';
    for (var i = 0; i < 3; i++) starHtml += i < st ? '★ ' : '<i>★</i> ';
    $('resStars').innerHTML = starHtml.trim();
    $('resStats').textContent = 'النقاط: ' + pts + ' · المدمّرة: ' + run.kills + ' · المكافأة: +' + earned + ' ⚙️';
    paintControlsUI();
    showOverlay('scrResult');
    if (Kit.juice) { if (win) Kit.juice.levelUp(); else Kit.juice.fail(); }
    dirty = true;
  }

  function pauseGame() {
    if (gameState !== 'play') return;
    gameState = 'pause'; mouse.shieldQueued = false;
    Kit.keys.reset(); paintControlsUI(); showOverlay('scrPause'); dirty = true;
  }
  function resumeGame() {
    if (gameState !== 'pause') return;
    gameState = 'play'; mouse.active = false; mouse.startX = mouse.screenX; mouse.startY = mouse.screenY;
    showOverlay(null); canvas.focus({ preventScroll: true }); if (Kit.juice) Kit.juice.tap(); dirty = true;
  }
  function openGarage(fromState) {
    garageReturn = fromState;
    gameState = 'garage';
    paintGarageUI(); showOverlay('scrGarage');
    if (Kit.juice) Kit.juice.tap(); dirty = true;
  }
  function closeGarage() {
    if (Kit.juice) Kit.juice.tap();
    if (garageReturn === 'win' || garageReturn === 'over') { gameState = garageReturn; showOverlay('scrResult'); }
    else if (garageReturn === 'pause') { gameState = 'pause'; showOverlay('scrPause'); }
    else { gameState = 'play'; showOverlay(null); canvas.focus({ preventScroll: true }); }
    dirty = true;
  }

  function pointerToLogical(ev) {
    var rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 640, y: 360 };
    var lx = ((ev.clientX - rect.left) / rect.width) * VW;
    var ly = ((ev.clientY - rect.top) / rect.height) * VH;
    mouse.screenX = lx; mouse.screenY = ly;
    return { x: lx, y: ly };
  }
  // Ignore top-left (3,3) unlock click / HUD bar so zero-bgm unlock stays 100% silent
  function inPlayfield(pt) { return pt.x >= 48 && pt.x <= VW - 48 && pt.y >= 72 && pt.y <= VH - 24; }

  canvas.addEventListener('pointermove', function (ev) {
    var pt = pointerToLogical(ev);
    if (gameState !== 'play' || !run || run.players !== 1) return;
    if (!run.started && !inPlayfield(pt)) return;
    if (Math.hypot(pt.x - mouse.startX, pt.y - mouse.startY) > 10) {
      mouse.active = true;
    }
  });
  canvas.addEventListener('contextmenu', function (ev) {
    if (gameState === 'play') ev.preventDefault();
  });
  canvas.addEventListener('pointerdown', function (ev) {
    if (gameState !== 'play' || !run || run.players !== 1) return;
    var pt = pointerToLogical(ev);
    if (!inPlayfield(pt)) return;
    if (ev.button === 0 || ev.button === 2) {
      if (ev.button === 2) ev.preventDefault();
      mouse.active = true;
      mouse.shieldQueued = true;
    }
  });

  function axis(pos, neg) { return (Kit.keys.down(pos) ? 1 : 0) - (Kit.keys.down(neg) ? 1 : 0); }
  function gatherInputs() {
    var one = run.players === 1, x1 = axis('KeyD', 'KeyA'), y1 = axis('KeyS', 'KeyW');
    if (one) { x1 += axis('ArrowRight', 'ArrowLeft'); y1 += axis('ArrowDown', 'ArrowUp'); }
    if (x1 !== 0 || y1 !== 0) { mouse.active = false; mouse.startX = mouse.screenX; mouse.startY = mouse.screenY; }
    var shield1 = (Kit.keys.pressed('Space') || Kit.keys.pressed('ShiftLeft') || Kit.keys.pressed('ShiftRight') || (one && mouse.shieldQueued)) ? 1 : 0;
    mouse.shieldQueued = false;
    var inp1 = { x: x1, y: y1, shield: shield1, mouse: one && mouse.active, tx: run.cam.x - VW * 0.5 + mouse.screenX, ty: run.cam.y - VH * 0.5 + mouse.screenY };
    if (one) return [inp1];
    return [inp1, { x: axis('ArrowRight', 'ArrowLeft'), y: axis('ArrowDown', 'ArrowUp'), shield: (Kit.keys.pressed('Enter') || Kit.keys.pressed('NumpadEnter') || Kit.keys.pressed('Slash')) ? 1 : 0 }];
  }

  var hudEls = null;
  var hudLast = { wave: '', hearts: '', score: '', combo: '', xpW: '', xpLvl: '', bossW: '', bossLabel: '' };
  function getHudEls() {
    if (!hudEls) {
      hudEls = {
        wave: $('hudWave'), hearts: $('hudHearts'), score: $('hudScore'),
        combo: $('hudCombo'), xpFill: $('xpFill'), xpLvl: $('xpLvl'),
        bossBar: $('bossBar'), bossFill: $('bossFill'), bossLabel: $('bossLabel'),
        banner: $('banner'), readyTip: $('readyTip')
      };
    }
    return hudEls;
  }
  function heartMarks(m) { var s = ''; for (var i = 0; i < m.maxHp; i++) s += i < m.hp ? '♥' : '♡'; return s; }
  function updateHud() {
    if (!run) return;
    var el = getHudEls();
    var waveTxt = (run.wave <= 3 ? ('⚡ ' + run.wave + '/3') : '👑 الملك الآلي') + ' · ' + fmtClock(run.t);
    if (hudLast.wave !== waveTxt) { hudLast.wave = waveTxt; el.wave.textContent = waveTxt; }
    var heartsTxt = run.players === 2 ? ('م1 ' + heartMarks(run.mechs[0]) + ' · م2 ' + heartMarks(run.mechs[1])) : heartMarks(run.mechs[0]);
    if (hudLast.hearts !== heartsTxt) { hudLast.hearts = heartsTxt; el.hearts.textContent = heartsTxt; }
    var scoreTxt = '⚙️ ' + run.bolts;
    if (hudLast.score !== scoreTxt) { hudLast.score = scoreTxt; el.score.textContent = scoreTxt; }
    var lvlTxt = 'مستوى ' + run.level;
    if (hudLast.xpLvl !== lvlTxt) { hudLast.xpLvl = lvlTxt; el.xpLvl.textContent = lvlTxt; }
    var comboHidden = run.combo < 3;
    if (el.combo.hidden !== comboHidden) el.combo.hidden = comboHidden;
    if (!comboHidden) {
      var comboTxt = '🔥 سلسلة ' + run.combo + '×';
      if (hudLast.combo !== comboTxt) { hudLast.combo = comboTxt; el.combo.textContent = comboTxt; }
    }
    var xpPct = run.xpNext > 0 ? Math.min(100, (run.xp / run.xpNext) * 100) : 0;
    var xpW = (Math.round(xpPct * 10) / 10) + '%';
    if (hudLast.xpW !== xpW) { hudLast.xpW = xpW; el.xpFill.style.width = xpW; }
    el.readyTip.hidden = run.started || gameState !== 'play';

    var boss = null;
    for (var i = 0; i < run.enemies.length; i++) if (run.enemies[i].kind === 5) { boss = run.enemies[i]; break; }
    var bossHidden = !boss;
    if (el.bossBar.hidden !== bossHidden) el.bossBar.hidden = bossHidden;
    if (boss) {
      var bossPct = Math.max(0, (boss.hp / boss.maxHp) * 100);
      var bossW = (Math.round(bossPct * 10) / 10) + '%';
      if (hudLast.bossW !== bossW) { hudLast.bossW = bossW; el.bossFill.style.width = bossW; }
      var bossLbl = boss.weakOpen ? 'الملك الآلي — نقطة ضعف مكشوفة!' : 'الملك الآلي العملاق';
      if (hudLast.bossLabel !== bossLbl) { hudLast.bossLabel = bossLbl; el.bossLabel.textContent = bossLbl; }
    }
    if (run.t >= bannerUntil && !el.banner.hidden) el.banner.hidden = true;
  }

  function processEvents() {
    for (var i = 0; i < run.events.length; i++) {
      var ev = run.events[i];
      if (ev.type === 'started') {
        ensureRoundStarted();
        showBanner(D.waves[0].title, 1.4);
      } else if (ev.type === 'kill') {
        Kit.track.hit(); sfxPop(ev.isBoss ? 0.95 : 0.45);
        addBurst(ev.x, ev.y, ev.isBoss ? 28 : 9, ev.isBoss ? '#ffe14a' : '#ff8a24', ev.isBoss ? 260 : 150);
        shake.add(ev.isBoss ? 16 : 3.2);
        if (!tutDone && run.kills >= 2) { tutDone = true; Kit.stats.tutorial('done'); }
        if (run.combo > 0 && run.combo % 10 === 0 && Kit.juice) Kit.juice.streak(Math.min(5, (run.combo / 10) | 0));
      } else if (ev.type === 'hit') {
        addBurst(ev.x, ev.y, ev.crit ? 6 : 3, ev.shield ? '#28e7ff' : (ev.crit ? '#ffe14a' : '#fff'), 95);
      } else if (ev.type === 'hurt') {
        Kit.track.miss(); if (Kit.juice) Kit.juice.impact(0.75);
        addBurst(ev.x, ev.y, 12, '#ff4d6d', 180); shake.add(11);
      } else if (ev.type === 'shield') {
        if (Kit.juice) Kit.juice.whoosh(0.9);
        addBurst(ev.x, ev.y, 14, '#28e7ff', 210); shake.add(6);
        addPopup(ev.x, ev.y - 32, 'درع الانفجار!', '#28e7ff');
      } else if (ev.type === 'duck') {
        if (Kit.juice) Kit.juice.pop(0.7);
        addPopup(ev.x, ev.y - 34, 'إعصار البط! 🦆', '#ffe14a');
      } else if (ev.type === 'bolt') {
        sfxCoin(1 + (run.bolts % 5));
      } else if (ev.type === 'levelUp') {
        if (Kit.juice) Kit.juice.chime(2);
        showUpgradeCards(ev.choices);
      } else if (ev.type === 'upgrade') {
        addPopup(ev.x, ev.y - 26, ev.text, D.upgrades[ev.kind].color);
        addBurst(ev.x, ev.y, 16, D.upgrades[ev.kind].color, 190); shake.add(7);
      } else if (ev.type === 'wave') {
        showBanner(ev.title, 2.0); if (Kit.juice) Kit.juice.whoosh(0.5);
      } else if (ev.type === 'bossSpawn') {
        showBanner('الملك الآلي وصل! 👑', 2.4); if (Kit.juice) Kit.juice.impact(0.9); shake.add(12);
      } else if (ev.type === 'bossPhase2') {
        showBanner('غضب الملك الآلي!', 2.2); if (Kit.juice) Kit.juice.impact(0.85); shake.add(10);
      } else if (ev.type === 'revive') {
        if (Kit.juice) Kit.juice.levelUp(); addPopup(ev.x, ev.y - 26, 'عاد للقتال!', '#3ddc84');
      }
    }
    run.events.length = 0;
  }

  function update(dt) {
    if (gameState === 'play' && run) {
      if (Kit.keys.pressed('Escape') || Kit.keys.pressed('KeyP')) {
        pauseGame();
      } else {
        if (!run.started && !(Kit.motion && Kit.motion.reduced())) idleClock += dt;
        E.step(run, dt, gatherInputs());
        processEvents();
        for (var i = 0; i < PMAX; i++) {
          var sp = sparks[i];
          if (sp.on) { if ((sp.life -= dt) <= 0) sp.on = false; else { sp.x += sp.vx * dt; sp.y += sp.vy * dt; } }
        }
        for (var j = 0; j < POP_MAX; j++) {
          var pp = popups[j];
          if (pp.on) { pp.y -= 36 * dt; if ((pp.life -= dt) <= 0) pp.on = false; }
        }
        shake.update(dt); updateHud();
        if (run.state === 'win' || run.state === 'over') finishRound(run.state);
        dirty = true;
      }
    } else if (gameState === 'upgrade' && run && run.pendingChoices) {
      if (Kit.keys.pressed('Digit1')) chooseUpgrade(run.pendingChoices[0]);
      else if (Kit.keys.pressed('Digit2') && run.pendingChoices[1] != null) chooseUpgrade(run.pendingChoices[1]);
      else if (Kit.keys.pressed('Digit3') && run.pendingChoices[2] != null) chooseUpgrade(run.pendingChoices[2]);
    } else if (gameState === 'pause') {
      if (Kit.keys.pressed('KeyP') || Kit.keys.pressed('Escape')) resumeGame();
      else if (Kit.keys.pressed('KeyR')) startRun({ sound: true });
    } else if (gameState === 'garage') {
      if (Kit.keys.pressed('Escape')) closeGarage();
    } else if ((gameState === 'win' || gameState === 'over') && (Kit.keys.pressed('KeyR') || Kit.keys.pressed('Enter') || Kit.keys.pressed('Space'))) {
      startRun({ sound: true });
    }
    Kit.keys.endFrame();
  }

  function drawLabel(label, x, y, size, fill) {
    ctx.save(); ctx.direction = 'rtl'; ctx.textAlign = 'center';
    ctx.font = '700 ' + size + 'px Fredoka, sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = '#090e21'; ctx.strokeText(label, x, y);
    ctx.fillStyle = fill || '#fff'; ctx.fillText(label, x, y); ctx.restore();
  }
  function circ(x, y, r, fill, stroke, lw) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.28);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; if (lw) ctx.lineWidth = lw; ctx.stroke(); }
  }
  var glowSprs = {};
  ['40,231,255', '255,225,74', '255,107,43', '255,62,165'].forEach(function (rgb) {
    var sp = document.createElement('canvas'); sp.width = 64; sp.height = 64;
    var gc = sp.getContext('2d'), gr = gc.createRadialGradient(32, 32, 4, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + rgb + ',1)'); gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    gc.fillStyle = gr; gc.fillRect(0, 0, 64, 64);
    glowSprs[rgb] = sp;
  });
  function glow(x, y, r1, rgb, a) {
    var ga = ctx.globalAlpha; ctx.globalAlpha = ga * a;
    ctx.drawImage(glowSprs[rgb], x - r1, y - r1, r1 * 2, r1 * 2);
    ctx.globalAlpha = ga;
  }
  function drawShadow(x, y, rx, ry) {
    ctx.fillStyle = 'rgba(5,9,22,0.44)'; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.28); ctx.fill();
  }
  function drawHazardBorder(x, y, w, h, border, accent) {
    ctx.save();
    ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = 14; ctx.strokeRect(x, y, w, h);
    ctx.strokeStyle = border; ctx.lineWidth = 5; ctx.strokeRect(x, y, w, h);
    ctx.fillStyle = accent; ctx.globalAlpha = 0.72;
    for (var s = 0; s < 5; s++) {
      var o = 22 + s * 22;
      ctx.fillRect(x + o, y - 4, 12, 8); ctx.fillRect(x + w - o - 12, y - 4, 12, 8);
      ctx.fillRect(x + o, y + h - 4, 12, 8); ctx.fillRect(x + w - o - 12, y + h - 4, 12, 8);
    }
    ctx.restore();
  }
  function gProngs(x, y) {
    ctx.fillRect(x - 22, y - 3, 8, 6); ctx.fillRect(x + 14, y - 3, 8, 6);
    ctx.fillRect(x - 3, y - 22, 6, 8); ctx.fillRect(x - 3, y + 14, 6, 8);
  }

  function drawWorld() {
    var ar = run.arena, tile = tileSprite(ar.index);
    var camX = run.cam.x - VW * 0.5 + (gameState === 'play' ? shake.x : 0);
    var camY = run.cam.y - VH * 0.5 + (gameState === 'play' ? shake.y : 0);
    var tAnim = run.started ? run.t : idleClock;
    var anim = ((tAnim * 6) | 0) & 1, i;

    ctx.save(); ctx.translate(-camX, -camY);
    var x0 = Math.max(0, Math.floor(camX / TILE) * TILE), y0 = Math.max(0, Math.floor(camY / TILE) * TILE);
    for (var ty = y0; ty < Math.min(D.H, camY + VH + TILE); ty += TILE)
      for (var tx = x0; tx < Math.min(D.W, camX + VW + TILE); tx += TILE) ctx.drawImage(tile, tx, ty);

    ctx.save(); ctx.globalAlpha = 0.18; circ(D.W * 0.5, D.H * 0.5, 165, 0, ar.border, 4); ctx.restore();
    drawHazardBorder(D.PAD, D.PAD, D.W - D.PAD * 2, D.H - D.PAD * 2, ar.border, ar.accent);

    for (i = 0; i < ar.boosts.length; i++) {
      var st = ar.boosts[i], dir = st.vx > 0 ? 1 : -1;
      ctx.fillStyle = '#13213d'; rr(ctx, st.x, st.y, st.w, st.h, 14); ctx.fill();
      ctx.strokeStyle = '#28e7ff'; ctx.lineWidth = 3.5; rr(ctx, st.x, st.y, st.w, st.h, 14); ctx.stroke();
      ctx.fillStyle = '#ffe14a';
      var scroll = ((tAnim * 90) % 58) * dir;
      for (var cx = st.x + 34; cx < st.x + st.w - 22; cx += 58) {
        var ax = cx + scroll;
        if (ax < st.x + 18 || ax > st.x + st.w - 18) continue;
        ctx.beginPath(); ctx.moveTo(ax + dir * 14, st.y + st.h * 0.5); ctx.lineTo(ax - dir * 10, st.y + 15); ctx.lineTo(ax - dir * 10, st.y + st.h - 15); ctx.fill();
      }
    }
    for (i = 0; i < ar.coils.length; i++) {
      var c = ar.coils[i], cs = E.coilState(run, i);
      glow(c.x, c.y, cs > 0 ? 142 : 76, cs === 2 ? '255,225,74' : '40,231,255', cs === 2 ? 0.45 : (cs === 1 ? 0.34 : 0.22));
      drawShadow(c.x, c.y + 8, c.r + 3, c.r * 0.72);
      circ(c.x, c.y, c.r, '#1b2c52', '#28e7ff', 4);
      ctx.fillStyle = cs ? '#ffe14a' : '#28e7ff'; ctx.beginPath(); ctx.arc(c.x, c.y, 11, 0, 6.28); gProngs(c.x, c.y); ctx.fill();
      circ(c.x, c.y, 4.5, '#fff');
    }
    for (i = 0; i < ar.vents.length; i++) {
      var v = ar.vents[i], vs = E.ventState(run, i);
      glow(v.x, v.y, v.r * 1.35, vs === 2 ? '255,225,74' : '255,107,43', vs === 2 ? 0.6 : 0.32);
      circ(v.x, v.y, v.r, vs === 2 ? 'rgba(255,90,36,0.65)' : (vs === 1 ? 'rgba(255,155,40,0.35)' : 'rgba(60,20,30,0.75)'), vs === 2 ? '#ffe14a' : '#ff7b3a', vs === 2 ? 5 : 3);
      if (vs === 2) circ(v.x, v.y, v.r * 0.55, '#ffe14a');
    }
    for (i = 0; i < ar.warps.length; i++) {
      var wp = ar.warps[i];
      glow(wp.x, wp.y, wp.r * 1.5, '40,231,255', 0.38);
      circ(wp.x, wp.y, wp.r, 'rgba(61,245,255,0.22)', '#3df5ff', 4);
      circ(wp.x, wp.y, wp.r * 0.58, 0, '#ff52b8', 4);
    }
    for (i = 0; i < ar.bumpers.length; i++) {
      var bp = ar.bumpers[i];
      drawShadow(bp.x, bp.y + 8, bp.r + 3, bp.r * 0.75);
      circ(bp.x, bp.y, bp.r, '#2d1854', '#ff52b8', 5); circ(bp.x, bp.y, 12, '#3df5ff');
    }

    // Subtle 240px+ magnetic vacuum field ring around player mech(s)
    for (i = 0; i < run.mechs.length; i++) {
      var mm = run.mechs[i];
      if (!mm.alive) continue;
      var magR = Math.max(D.MAGNET_BASE, run.diff.magnetBase) + (mm.lv[4] > 0 ? D.upgrades[4].pullBonus[mm.lv[4] - 1] : 0);
      ctx.save(); ctx.globalAlpha = 0.14; ctx.setLineDash([12, 14]);
      circ(mm.x, mm.y, magR, 0, '#3ddc84', 2.5);
      ctx.restore();
    }

    var bolt = boltSprite();
    for (i = 0; i < run.boltDrops.length; i++) ctx.drawImage(bolt, run.boltDrops[i].x - 14, run.boltDrops[i].y - 14);

    for (i = 0; i < run.enemies.length; i++) {
      var e = run.enemies[i], bob = run.started ? 0 : Math.sin(tAnim * 4 + i) * 4;
      if (e.kind === 2 && e.aiState === 1) {
        ctx.strokeStyle = 'rgba(255,140,40,0.75)'; ctx.lineWidth = 10;
        ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.aim) * 260, e.y + Math.sin(e.aim) * 260); ctx.stroke();
      } else if (e.kind === 5) {
        if (e.aiState === 1) {
          ctx.strokeStyle = 'rgba(255,56,92,0.42)'; ctx.lineWidth = 92;
          ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(e.aim) * 580, e.y + Math.sin(e.aim) * 580); ctx.stroke();
        } else if (e.aiState === 4 || e.aiState === 5) {
          var bms = e.phase2 ? [-0.26, 0.26] : [0];
          for (var bi = 0; bi < bms.length; bi++) {
            var ba = e.aim + bms[bi];
            ctx.strokeStyle = e.aiState === 5 ? '#ff3864' : 'rgba(255,225,74,0.6)'; ctx.lineWidth = e.aiState === 5 ? 30 : 5;
            ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + Math.cos(ba) * e.beamLen, e.y + Math.sin(ba) * e.beamLen); ctx.stroke();
            if (e.aiState === 5) { ctx.strokeStyle = '#fff8c4'; ctx.lineWidth = 10; ctx.stroke(); }
          }
        }
      }
      drawShadow(e.x, e.y + (e.kind === 5 ? 46 : e.r * 0.72), e.kind === 5 ? 58 : e.r * 0.95, e.kind === 5 ? 20 : e.r * 0.45);
      ctx.save(); ctx.translate(e.x, e.y + bob); ctx.rotate(e.aim);
      ctx.drawImage(enemySprite(e.kind, e.kind === 5 && e.weakOpen ? 2 : anim), e.kind === 5 ? -84 : -44, e.kind === 5 ? -84 : -44);
      ctx.restore();
      if (e.shield > 0) circ(e.x, e.y, e.r + 7, 0, '#28e7ff', 4);
      if (e.kind !== 5 && e.hp < e.maxHp) {
        ctx.fillStyle = 'rgba(8,14,30,0.8)'; ctx.fillRect(e.x - 18, e.y - e.r - 12, 36, 5);
        ctx.fillStyle = '#ff5a7a'; ctx.fillRect(e.x - 18, e.y - e.r - 12, 36 * Math.max(0, e.hp / e.maxHp), 5);
      }
      if (e.kind === 5 && e.weakOpen) drawLabel('نقطة ضعف!', e.x, e.y - 72, 22, '#ffe14a');
    }

    // Duck Tornadoes!
    if (run.ducks.length) {
      var duckImg = duckSprite();
      for (i = 0; i < run.ducks.length; i++) {
        var dk = run.ducks[i];
        circ(dk.x, dk.y, 26, 'rgba(61,220,132,0.18)', 'rgba(255,225,74,0.65)', 3);
        ctx.save(); ctx.translate(dk.x, dk.y); ctx.rotate(dk.ang);
        ctx.drawImage(duckImg, -23, -23);
        ctx.restore();
      }
    }

    for (i = 0; i < run.mechs.length; i++) {
      var m = run.mechs[i];
      if (!m.alive) {
        circ(m.x, m.y, 70, 0, '#3ddc84', 6);
        ctx.strokeStyle = '#ffe14a'; ctx.lineWidth = 8; ctx.beginPath(); ctx.arc(m.x, m.y, 70, -1.57, -1.57 + (m.revive / 1.5) * 6.28); ctx.stroke();
        drawLabel('أنقذ زميلك!', m.x, m.y - 16, 20, '#3ddc84'); continue;
      }
      if (m.shieldT > 0) circ(m.x, m.y, 52 + (0.36 - m.shieldT) * 140, 'rgba(40,231,255,0.16)', '#28e7ff', 6);
      if (m.lv[1] > 0) {
        var sN = D.upgrades[1].count[m.lv[1] - 1], saw = sawSprite();
        for (var s = 0; s < sN; s++) {
          var sa = m.sawAng + (6.283 * s) / sN;
          ctx.save(); ctx.translate(m.x + Math.cos(sa) * D.upgrades[1].orbit, m.y + Math.sin(sa) * D.upgrades[1].orbit);
          ctx.rotate(tAnim * 12); ctx.drawImage(saw, -22, -22); ctx.restore();
        }
      }
      drawShadow(m.x, m.y + 20, 28, 13);
      ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.aim); ctx.translate(-m.recoil, 0);
      if (m.invuln > 0 && (((tAnim * 16) | 0) & 1)) ctx.globalAlpha = 0.65;
      ctx.drawImage(mechSprite(m.skin), -48, -48);
      if (m.muzzleT > 0) { circ(40, -18, 8, '#fff6a8'); circ(40, 18, 8, '#fff6a8'); }
      ctx.restore();
      if (m.shieldCd > 0) {
        ctx.fillStyle = 'rgba(8,14,30,0.8)'; ctx.fillRect(m.x - 24, m.y + 34, 48, 6);
        ctx.fillStyle = '#28e7ff'; ctx.fillRect(m.x - 24, m.y + 34, 48 * (1 - m.shieldCd / m.shieldMaxCd), 6);
      }
      if (run.players === 2) drawLabel('م' + (i + 1), m.x, m.y - 38, 16, i === 0 ? '#70e4ff' : '#ffe14a');
    }

    for (i = 0; i < run.shots.length; i++) {
      var sh = run.shots[i];
      if (sh.team === 1) {
        circ(sh.x, sh.y, sh.r * 1.5, 'rgba(255,56,100,0.32)'); circ(sh.x, sh.y, sh.r, '#ff3864'); circ(sh.x, sh.y, sh.r * 0.45, '#ffd6e0');
      } else {
        ctx.save(); ctx.translate(sh.x, sh.y); ctx.rotate(sh.ang);
        if (sh.kind === 1) {
          ctx.fillStyle = '#ff6b35'; rr(ctx, -12, -5, 24, 10, 4); ctx.fill(); circ(-13, 0, 5, '#ffe14a');
        } else {
          ctx.fillStyle = sh.r >= 10 ? 'rgba(255,225,74,0.3)' : 'rgba(40,231,255,0.32)'; rr(ctx, -16, -8, 32, 16, 8); ctx.fill();
          ctx.fillStyle = sh.r >= 10 ? '#ffe14a' : '#28e7ff'; rr(ctx, -12, -4, 24, 8, 4); ctx.fill();
          ctx.fillStyle = '#fff'; rr(ctx, -6, -2, 14, 4, 2); ctx.fill();
        }
        ctx.restore();
      }
    }

    for (i = 0; i < run.arcs.length; i++) {
      var arc = run.arcs[i]; ctx.strokeStyle = arc.color;
      if (arc.kind === 'ring') circ(arc.x, arc.y, arc.r * (1.1 - arc.t * 2), 0, arc.color, 5);
      else { ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(arc.x1, arc.y1); ctx.lineTo((arc.x1 + arc.x2) * 0.5 + 14, (arc.y1 + arc.y2) * 0.5 - 14); ctx.lineTo(arc.x2, arc.y2); ctx.stroke(); }
    }
    for (i = 0; i < PMAX; i++) { var sp = sparks[i]; if (sp.on) circ(sp.x, sp.y, sp.r * (sp.life / sp.max), sp.color); }
    for (i = 0; i < POP_MAX; i++) { var pp = popups[i]; if (pp.on) drawLabel(pp.label, pp.x, pp.y, 24, pp.color); }
    ctx.restore();
  }

  function render() {
    if (gameState !== 'play') {
      if (!dirty) return;
      if (run) drawWorld();
      dirty = false; return;
    }
    drawWorld(); dirty = false;
  }

  function toggle2p() {
    pick.players = pick.players === 2 ? 1 : 2;
    if (Kit.juice) Kit.juice.toggle(pick.players === 2);
    startRun({ sound: false });
  }
  $('btn2pToggle').addEventListener('click', toggle2p);
  $('btnPause2p').addEventListener('click', toggle2p);
  $('btnRes2p').addEventListener('click', toggle2p);
  $('btnArenaCycle').addEventListener('click', function () {
    pick.arena = (pick.arena + 1) % D.arenas.length;
    if (Kit.juice) Kit.juice.tap();
    startRun({ sound: false });
  });
  $('diffRow').addEventListener('click', function (ev) {
    var btn = ev.target.closest('button[data-diff]');
    if (btn) { pick.difficulty = btn.getAttribute('data-diff'); if (Kit.juice) Kit.juice.tap(); startRun({ sound: false }); }
  });
  $('btnGarageHud').addEventListener('click', function () { openGarage('play'); });
  $('btnPauseGarage').addEventListener('click', function () { openGarage('pause'); });
  $('btnResultGarage').addEventListener('click', function () { openGarage(gameState); });
  $('btnGarageBack').addEventListener('click', closeGarage);
  $('btnPause').addEventListener('click', pauseGame);
  $('btnResume').addEventListener('click', resumeGame);
  $('btnRestart').addEventListener('click', function () { startRun({ sound: true }); });
  $('btnAgain').addEventListener('click', function () { startRun({ sound: true }); });

  window.__game = {
    get state() { return gameState; },
    get paused() { return gameState === 'pause'; },
    get px() { return run ? run.mechs[0].x : D.W * 0.5; },
    get py() { return run ? run.mechs[0].y : D.H * 0.5; },
    get t() { return run ? run.t : 0; },
    get run() { return run; },
    get save() { return save; }
  };

  boltSprite(); sawSprite(); duckSprite();
  startRun({ sound: false });
  Kit.loop(update, render);
  Kit.lifecycle({ pause: function () { if (gameState === 'play') pauseGame(); } });
  Kit.ready();
})();

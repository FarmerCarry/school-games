/* Cloud Hop — Sky-Bounce Coin Dash (Canvas 2D, 1P & 2P Side-by-Side Sky Race).
 * Zero-title live cloud-bounce boot, default Mouse X steering (+ Arrow/A-D keys),
 * Rainbow Super-Springs, Candy Boost Rings, Coin Trails every ~15m, snappy 35m/50m/70m L1-L3,
 * 1-click 2P Side-by-Side Race right on the HUD, deferred Kit.stats.round(), and Kit.dda generosity.
 */
(function () {
  'use strict';
  var W = 1280, H = 720, M = Math;
  var J = Kit.juice, AU = Kit.audio;
  var $ = function (id) { return document.getElementById(id); };
  var canvas = $('game'), ui = $('ui');
  var calm = function () { return Kit.motion.reduced(); };
  var dirty = true, view = null;
  var fit = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function (v) {
    ui.style.left = canvas.style.left; ui.style.top = canvas.style.top; ui.style.transform = 'scale(' + v.scale + ')';
    if (view) view.setScale(v.scale * v.dpr);
    dirty = true;
  } });
  var ctx = fit.ctx;

  /* ---------------------------------------------------------------- save */
  var store = Kit.store('cloud-hop');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = CH.loadSave(store.get('save', null));
  var saveTimer = 0, unsaved = false;
  function persist() {
    saveTimer = 0;
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    unsaved = false;
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('cloud-hop', { id: 'main', start: 0.30, target: 0.72, tiers: 5 });

  /* --------------------------------------------------------------- state */
  var screen = 'play', world = null, duoWorld = null, duoMode = false, cur = 1;
  var roundOpen = false, time = 0, lastT = 0, best0 = 0, passedBest = false;
  var floats = [], banner = null, flash = 0, flashColor = '255,255,255', idle = 0, coach = false, resultT = 0, result = null;
  var modalFrom = 'play', tutStarted = false;
  var fx = Kit.particles(), shake = Kit.shake();
  var mouse = { on: false, x: 640 };
  var CHEERS = ['رائع!', 'واااو!', 'بطل السحاب!', 'نطّة خارقة!', 'إلى السماء!', 'لا يوقفك أحد!'];
  var POWER_NAME = { balloon: 'بالون!', hat: 'طيران!', rocket: 'صاروخ!' };

  var SCREENS = { pause: 'scrPause', result: 'scrResult', levels: 'scrLevels', shop: 'scrShop' };
  function setScreen(name) {
    screen = name;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== name;
    $('hud').hidden = name !== 'play';
    Kit.keys.reset();
    dirty = true;
    if (name === 'play') focusGame();
  }
  function focusGame() { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  function say(text) { $('live').textContent = text; }
  function charId() { return CH.CHARS[save.char].id; }
  function p2CharId() { return CH.CHARS[(save.char + 1) % CH.CHARS.length].id; }

  function syncHudButtons() {
    $('btn2p').setAttribute('aria-pressed', String(duoMode));
    $('btn2p').textContent = duoMode ? '👤 لعب فردي' : '👥 سباق لاعبين';
    $('btnPause2p').textContent = duoMode ? '👤 العودة للعب الفردي' : '👥 سباق لاعبين';
    $('btnRes2p').textContent = duoMode ? '👤 لعب فردي' : '👥 سباق لاعبين';
    $('btnChars').querySelector('.dot').hidden = !CH.affordable(save);
  }

  function ensureRoundStarted() {
    if (roundOpen) return;
    roundOpen = true;
    Kit.stats.round(duoMode ? 'duo' : (cur ? 'L' + cur : 'endless'));
    if (!save.played) { save.played = true; unsaved = true; }
    if (!tutStarted) { tutStarted = true; Kit.stats.tutorial('start'); }
  }

  function closeOpenRound() {
    if (roundOpen) { Kit.stats.end('quit'); roundOpen = false; }
  }

  /* --------------------------------------------------------------- rounds */
  function startRound(level, opts) {
    opts = opts || {};
    if (opts.sound) J.select();
    closeOpenRound();
    duoMode = !!opts.duo;
    if (duoMode) {
      world = null;
      duoWorld = CH.createDuo({ goal: CH.DUO_GOAL, diff: 0.25, seed: (M.random() * 1e9) >>> 0, waitStart: opts.waitStart !== false });
    } else {
      duoWorld = null;
      cur = level;
      world = CH.create({ level: level, diff: dda.level, seed: (M.random() * 1e9) >>> 0, waitStart: opts.waitStart !== false });
    }
    best0 = save.best; passedBest = false;
    floats.length = 0; banner = null; flash = 0; fx.clear(); view.debris.length = 0; idle = 0; result = null;
    mouse.on = false;
    coach = !duoMode && !save.coach;
    syncHudButtons();
    setScreen('play');
    say(duoMode ? 'سباق لاعبين' : (level ? 'المرحلة ' + level : 'بلا نهاية'));
  }

  function pause() {
    if (screen !== 'play') return;
    persist();
    J.back();
    syncHudButtons();
    setScreen('pause');
    say('استراحة');
  }
  function resume() {
    J.select();
    mouse.on = false;
    setScreen('play');
  }
  function restart() { startRound(cur, { duo: duoMode, sound: true, waitStart: true }); }
  function toggleDuo() {
    J.toggle(!duoMode);
    startRound(cur, { duo: !duoMode, sound: false, waitStart: true });
  }

  function tryScore(w) {
    if (!w.won) return 0;
    var max = CH.bubbles(w.level, w.diff);
    if (max < 0) return w.falls === 0 ? 1 : M.max(0.6, 1 - 0.1 * w.falls);
    return 0.6 + 0.4 * w.bubbles / M.max(1, max);
  }
  function arrived() {
    var w = world, n = w.level, prev = save.stars[n - 1], prevCandies = save.bestAt[n - 1];
    var bonus = w.stars * CH.STAR_BONUS;
    save.candies += bonus;
    save.stars[n - 1] = M.max(prev, w.stars);
    save.bestAt[n - 1] = M.max(save.bestAt[n - 1], w.candies);
    if (n < CH.LEVELS) save.unlocked = M.max(save.unlocked, n + 1);
    result = { won: true, level: n, stars: w.stars, bonus: bonus, candies: w.candies + bonus, height: M.floor(w.height), best: prev > 0 && (w.stars > prev || (w.stars === prev && w.candies > prevCandies)) };
    if (roundOpen) { Kit.stats.end('win', w.stars); roundOpen = false; }
    dda.result(tryScore(w));
    persist();
  }
  function lost() {
    if (result) return;
    var w = world, h = M.floor(w.height);
    if (w.level) {
      if (roundOpen) { Kit.stats.end('lose', h); roundOpen = false; }
      dda.result(0);
      result = { won: false, level: w.level, stars: 0, bonus: 0, candies: w.candies, height: h, best: false };
    } else {
      if (roundOpen) { Kit.stats.end('end', h); roundOpen = false; }
      dda.result(M.min(1, h / M.max(50, best0)));
      save.best = M.max(save.best, h);
      result = { won: false, endless: true, level: 0, stars: h >= 220 ? 3 : h >= 90 ? 2 : 1, bonus: 0, candies: w.candies, height: h, best: h > best0 && h > 0 };
    }
    persist();
  }
  function finishDuo(winnerIdx) {
    if (result) return;
    if (roundOpen) { Kit.stats.end('end', CH.DUO_GOAL); roundOpen = false; }
    var winLane = duoWorld.lanes[winnerIdx];
    var reward = 15 + winLane.candies;
    save.candies += reward;
    persist();
    result = { duo: true, winner: winnerIdx, won: true, level: 0, stars: 3, candies: reward, height: CH.DUO_GOAL, best: false };
    showResult();
  }
  function showResult() {
    var r = result;
    if (!r) return;
    var card = document.querySelector('.result-card');
    card.classList.toggle('lose', !r.won && !r.endless);
    if (r.duo) {
      $('resTitle').textContent = r.winner === 0 ? 'فاز اللاعب 1! 🏆' : 'فاز اللاعب 2! 🏆';
      $('resSub').textContent = 'سباق السحاب حتى ' + CH.DUO_GOAL + ' م!';
    } else {
      $('resTitle').textContent = r.won ? 'وصلت!' : r.endless ? 'رائع!' : 'أوووه!';
      $('resSub').textContent = r.won ? 'المرحلة ' + r.level + ' — ' + CH.WORLDS[CH.worldOf(r.level)].name : r.endless ? 'بلا نهاية' : 'نفدت الفقاعات! جرّب مرة أخرى';
    }
    var st = $('resStars').querySelectorAll('.st');
    for (var i = 0; i < 3; i++) st[i].classList.toggle('on', i < r.stars);
    $('resHeight').textContent = Kit.fmt(r.height);
    $('resCandies').textContent = '+' + Kit.fmt(r.candies);
    $('resBest').hidden = !r.best;
    $('btnNext').hidden = !r.won || !!r.duo;
    $('btnResChars').querySelector('.dot').hidden = !CH.affordable(save);
    syncHudButtons();
    resultT = 0;
    setScreen('result');
    say($('resTitle').textContent);
    if (r.won || r.endless) {
      fx.burst(640, 200, { count: 70, colors: ['#ff5fa2', '#ffe14f', '#4fe0b0', '#7fd8ff', '#a77bff'], speed: 520, life: 1.3 });
    } else J.fail();
  }
  function next() {
    if (!result) return;
    if (result.duo) { startRound(cur, { duo: true, sound: true, waitStart: true }); return; }
    if (result.won) startRound(result.level < CH.LEVELS ? result.level + 1 : 0, { sound: true, waitStart: true });
    else startRound(cur, { sound: true, waitStart: true });
  }

  /* --------------------------------------------------------- level map */
  var lvlBtns = [];
  function buildLevels() {
    var box = $('worlds');
    for (var wi = 0; wi < 3; wi++) {
      var row = document.createElement('div');
      row.className = 'world w' + wi;
      row.innerHTML = '<span class="wname">' + CH.WORLDS[wi].name + '</span>';
      for (var k = 0; k < 4; k++) {
        var n = wi * 4 + k + 1, b = document.createElement('button');
        b.type = 'button'; b.className = 'lvl'; b.setAttribute('data-level', String(n));
        row.appendChild(b);
        lvlBtns.push(b);
        on(b, pickLevel.bind(null, n, b));
      }
      box.appendChild(row);
    }
    on($('lvlEndless'), function () {
      if (!CH.endlessOpen(save)) { nope($('lvlEndless')); return; }
      startRound(0, { duo: false, sound: true, waitStart: true });
    });
  }
  function pickLevel(n, b) {
    if (n > save.unlocked) { nope(b); return; }
    startRound(n, { duo: false, sound: true, waitStart: true });
  }
  function nope(el) { J.error(); el.classList.remove('wiggle'); void el.offsetWidth; el.classList.add('wiggle'); }
  function refreshLevels() {
    var star = '<svg aria-hidden="true"><use href="#i-star"/></svg>', nextN = CH.nextLevel(save);
    lvlBtns.forEach(function (b, i) {
      var n = i + 1, open = n <= save.unlocked, s = save.stars[i];
      b.classList.toggle('locked', !open);
      b.classList.toggle('next', open && n === nextN);
      if (!open) b.innerHTML = '<svg class="lk" aria-hidden="true"><use href="#i-lock"/></svg>';
      else {
        var ss = '';
        for (var k = 0; k < 3; k++) ss += star.replace('<svg', '<svg class="' + (k < s ? 'on' : 'off') + '"');
        b.innerHTML = '<span class="n">' + n + '</span><span class="ss">' + ss + '</span>';
      }
      b.setAttribute('aria-label', 'المرحلة ' + n + (open ? '، ' + s + ' نجوم' : '، مقفلة'));
    });
    var e = $('lvlEndless'), open = CH.endlessOpen(save);
    e.classList.toggle('locked', !open);
    e.querySelector('.best').textContent = open ? (save.best ? 'الأفضل ' + Kit.fmt(save.best) + ' م' : '') : 'بعد المرحلة 3';
    $('levelsStars').textContent = CH.totalStars(save) + '/36';
  }
  function openLevels() { modalFrom = screen; J.select(); refreshLevels(); setScreen('levels'); }
  function closeLevels() { J.back(); setScreen(modalFrom === 'pause' ? 'pause' : 'play'); }

  /* ----------------------------------------------------------- characters */
  var charBtns = [];
  function buildShop() {
    var box = $('chars');
    CH.CHARS.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'char';
      b.innerHTML = '<canvas width="195" height="180"></canvas><b>' + c.name + '</b><span class="pr"></span>';
      on(b, function () { buyChar(i, b); });
      box.appendChild(b);
      charBtns.push(b);
    });
    paintChars();
  }
  function paintChars() {
    charBtns.forEach(function (b, i) {
      var c = b.querySelector('canvas').getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 195, 180);
      c.setTransform(1.5, 0, 0, 1.5, 0, 0);
      CH.drawChar(c, CH.CHARS[i].id, 65, 108, 72, { t: 0.4, arms: 0.7 });
    });
  }
  function refreshShop() {
    $('shopCandies').textContent = Kit.fmt(save.candies);
    var candy = '<svg aria-hidden="true"><use href="#i-candy"/></svg>';
    charBtns.forEach(function (b, i) {
      var own = save.chars[i], c = CH.CHARS[i];
      b.classList.toggle('on', save.char === i);
      b.classList.toggle('owned', own);
      b.classList.toggle('locked', !own);
      b.classList.toggle('can', !own && save.candies >= c.cost);
      b.querySelector('.pr').innerHTML = own ? (save.char === i ? '✔' : '') : candy + Kit.fmt(c.cost);
      b.setAttribute('aria-label', c.name + (own ? '' : '، ' + c.cost + ' حلوى'));
      b.setAttribute('aria-pressed', String(save.char === i));
    });
  }
  function openShop() { modalFrom = screen; J.select(); refreshShop(); setScreen('shop'); }
  function closeShop() {
    J.back();
    syncHudButtons();
    if (modalFrom === 'result' && result) { setScreen('result'); $('btnResChars').querySelector('.dot').hidden = !CH.affordable(save); }
    else if (modalFrom === 'pause') setScreen('pause');
    else setScreen('play');
  }
  function buyChar(i, b) {
    var had = save.chars[i];
    if (!CH.buy(save, i)) { nope(b); return; }
    if (had) J.tap();
    else {
      J.coin(5); J.chime(3);
      var r = b.getBoundingClientRect(), p = fit.toLogical(r.left + r.width / 2, r.top + r.height / 2);
      fx.burst(p.x, p.y, { count: 40, colors: ['#ffe14f', '#ff5fa2', '#4fe0b0', '#7fd8ff'], speed: 420 });
      boing(CH.CHARS[i].id, 3, 1);
    }
    persist();
    refreshShop();
    syncHudButtons();
  }

  /* ---------------------------------------------------------------- input */
  function on(el, fn) { el.addEventListener('click', function (e) { e.stopPropagation(); if (e.detail > 1) return; fn(); if (e.detail > 0) el.blur(); }); }
  on($('btnPause'), pause);
  on($('btn2p'), toggleDuo);
  on($('btnLevels'), openLevels);
  on($('btnChars'), openShop);
  on($('btnResume'), resume);
  on($('btnRestart'), restart);
  on($('btnPauseLevels'), openLevels);
  on($('btnPauseChars'), openShop);
  on($('btnPause2p'), toggleDuo);
  on($('btnNext'), next);
  on($('btnAgain'), restart);
  on($('btnResChars'), openShop);
  on($('btnRes2p'), toggleDuo);
  on($('levelsBack'), closeLevels);
  on($('shopBack'), closeShop);

  var STEER = { ArrowLeft: 1, ArrowRight: 1, KeyA: 1, KeyD: 1 };
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var c = e.code;
    if (screen === 'play') {
      if (c === 'KeyP' || c === 'Escape') { e.preventDefault(); pause(); }
      else if (STEER[c]) mouse.on = false;
      return;
    }
    if (screen === 'pause') {
      if (c === 'KeyP' || c === 'Escape' || c === 'Enter' || c === 'Space') { e.preventDefault(); resume(); }
      else if (c === 'KeyR') restart();
      return;
    }
    if (screen === 'result') {
      if (resultT < 0.45) return;
      if (c === 'Enter' || c === 'Space') { e.preventDefault(); next(); }
      else if (c === 'KeyR') restart();
      return;
    }
    if (screen === 'shop' && (c === 'Escape' || c === 'Enter')) { e.preventDefault(); closeShop(); return; }
    if (screen === 'levels' && c === 'Escape') { e.preventDefault(); closeLevels(); return; }
  });

  // Default Mouse X steering: active immediately when pointer moves over the sky (zero click needed!)
  // Ignores top-left (3,3) unlock corner & HUD bar before round start so zero-bgm stays silent!
  window.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || duoMode) return;
    var pt = fit.toLogical(e.clientX, e.clientY);
    if (e.target !== canvas) return;
    if (world && world.phase === 'ready' && (pt.y < 86 || pt.x < 44 || pt.x > W - 44)) return;
    mouse.on = true;
    mouse.x = pt.x;
  });

  var lastMouseX = -1;
  function readInput1P() {
    var k = Kit.keys, dir = 0;
    if (k.anyDown(['ArrowLeft', 'KeyA'])) dir -= 1;
    if (k.anyDown(['ArrowRight', 'KeyD'])) dir += 1;
    if (dir) mouse.on = false;
    var moved = mouse.on && M.abs(mouse.x - lastMouseX) > 3;
    lastMouseX = mouse.x;
    if (dir || moved) idle = 0;
    return { dir: dir, mouseX: mouse.on ? mouse.x : null };
  }
  function readInputs2P() {
    var k = Kit.keys;
    var d1 = (k.down('KeyD') ? 1 : 0) - (k.down('KeyA') ? 1 : 0);
    var d2 = (k.down('ArrowRight') ? 1 : 0) - (k.down('ArrowLeft') ? 1 : 0);
    return [{ dir: d1 }, { dir: d2 }];
  }

  /* -------------------------------------------------------- sounds and fx */
  function ladder(i) { i = M.max(0, M.min(14, i)); return M.pow(2, (12 * M.floor(i / 5) + [0, 2, 4, 7, 9][i % 5]) / 12); }
  function boing(id, streak, power) {
    var f = 300 * ladder(M.max(0, (streak || 1) - 1)), T = AU.tone, N = AU.noise;
    if (power > 1.3) { T({ freq: 180, to: 960, type: 'sine', dur: 0.4, vol: 0.2 }); J.whoosh(0.8); }
    switch (id) {
      case 'jelly': T({ freq: f, to: f * 1.5, type: 'sine', dur: 0.07, vol: 0.16 }); T({ freq: f * 1.1, to: f * 1.9, type: 'sine', dur: 0.1, vol: 0.14, delay: 0.08 }); break;
      case 'donut': T({ freq: f * 0.6, to: f * 0.32, type: 'triangle', dur: 0.18, vol: 0.2 }); T({ freq: f * 1.2, to: f * 1.9, type: 'sine', dur: 0.12, vol: 0.1 }); break;
      case 'duck': T({ freq: f * 2, to: f * 1.5, type: 'sawtooth', dur: 0.08, vol: 0.07 }); T({ freq: f * 1.8, to: f * 1.3, type: 'sawtooth', dur: 0.1, vol: 0.07, delay: 0.08 }); break;
      case 'pickle': N({ dur: 0.08, vol: 0.12, filter: 1400, to: 500 }); T({ freq: f * 0.8, to: f * 1.7, type: 'sine', dur: 0.14, vol: 0.18 }); break;
      case 'fatira': N({ dur: 0.12, vol: 0.12, filter: 2600, to: 600 }); T({ freq: f, to: f * 1.5, type: 'triangle', dur: 0.12, vol: 0.14 }); break;
      case 'boba': T({ freq: f * 1.4, to: f * 0.6, type: 'sine', dur: 0.1, vol: 0.18 }); T({ freq: f * 0.7, to: f * 1.9, type: 'sine', dur: 0.12, vol: 0.18, delay: 0.08 }); break;
      case 'gold': T({ freq: f * 2, to: f * 2.1, type: 'triangle', dur: 0.22, vol: 0.12 }); T({ freq: f, to: f * 2, type: 'sine', dur: 0.14, vol: 0.14 }); break;
      default: T({ freq: f, to: f * 2.3, type: 'sine', dur: 0.17, vol: 0.2 }); T({ freq: f * 0.5, to: f * 1.1, type: 'triangle', dur: 0.12, vol: 0.1 });
    }
  }
  function float(text, x, y, color, size, vy) {
    if (floats.length > 36) floats.shift();
    var o = { text: text, x: x, y: y, color: color || '#fff', size: size || 34, vy: vy || -120, life: 1, rtl: /[؀-ۿ]/.test(text) };
    floats.push(o);
    return o;
  }
  function showBanner(text, color, secs, sub) { banner = { text: text, sub: sub || '', color: color || '#fff', t: 0, max: secs || 1.5, y: 185 }; }
  function burst(x, y, colors, n, speed, o) {
    o = o || {};
    fx.burst(x, y, { count: n, colors: colors, speed: speed, life: o.life || 0.6, size: o.size || 6, gravity: o.gravity == null ? 500 : o.gravity });
  }

  var candyCount = 0;
  function handle(e, w, offsetX, cid) {
    var ox = offsetX || 0, sx = e.x + ox, sy = H - (e.y - w.cam);
    switch (e.type) {
      case 'started':
        ensureRoundStarted();
        break;
      case 'steer':
        if (!save.coach) { save.coach = true; Kit.stats.tutorial('done'); unsaved = true; }
        coach = false;
        break;
      case 'bounce':
        boing(cid, e.b, e.c);
        if (!calm()) burst(sx, sy, e.a === 'tramp' ? ['#ff5fa2', '#ffe14f', '#4fe0b0', '#6ec8ff'] : ['#ffffff', '#e8f4ff'], e.a === 'tramp' ? 16 : 8, e.a === 'tramp' ? 280 : 160, { life: 0.4, gravity: 200 });
        if (e.a === 'tramp') { float('قوس قزح! 🌈', sx, sy - 110, '#ffe14f', 44, -95); shake.add(5); }
        else if (e.a === 'jelly') { float('بلوبب!', sx, sy - 110, '#7dff9a', 46, -90); shake.add(6); AU.tone({ freq: 140, to: 520, type: 'sine', dur: 0.45, vol: 0.18 }); }
        else if (e.b > 1 && e.b % 5 === 0) float(CHEERS[(e.b / 5 - 1) % CHEERS.length], sx, sy - 105, '#ffe14f', 40, -80);
        break;
      case 'hop': boing(cid, 1, 1); break;
      case 'mult':
        J.chime(2);
        float('حلوى \u2066×' + e.a + '\u2069', sx, sy - 130, '#ff9ee0', 48, -70);
        break;
      case 'candy':
        candyCount++;
        J.coin(1 + candyCount % 5);
        if (!duoMode) { save.candies += e.a; unsaved = true; }
        float('+' + e.a, e.b + ox, H - (e.c - w.cam) - 20, e.a > 1 ? '#ffe14f' : '#fff', e.a > 1 ? 38 : 32, -145);
        burst(e.b + ox, H - (e.c - w.cam), ['#fff', '#ffe14f', '#ff9ee0'], 6, 200, { life: 0.38, gravity: 0, size: 5 });
        break;
      case 'boostRing':
        Kit.track.hit();
        J.chime(3); J.whoosh(0.9);
        if (!duoMode) { save.candies += e.a; unsaved = true; }
        float('حلقة الحلوى! +' + e.a, e.b + ox, H - (e.c - w.cam) - 36, '#ffe14f', 46, -120);
        burst(e.b + ox, H - (e.c - w.cam), ['#ff5fa2', '#ffe14f', '#4fe0b0', '#7fd8ff', '#fff'], 26, 400, { life: 0.65, gravity: 120, size: 7 });
        shake.add(6);
        break;
      case 'star':
        J.chime(3); J.coin(5);
        if (!duoMode) { save.candies += e.a; unsaved = true; }
        float('+' + e.a, e.b + ox, H - (e.c - w.cam) - 30, '#ffd23f', 58, -110);
        burst(e.b + ox, H - (e.c - w.cam), ['#ffd23f', '#fff', '#ffe14f'], 26, 360, { life: 0.75, gravity: 200 });
        shake.add(4);
        break;
      case 'power':
        Kit.track.hit();
        float(POWER_NAME[e.a] || '!', sx, sy - 120, '#7fd8ff', 50, -80);
        burst(sx, sy - 40, ['#fff', '#7fd8ff', '#ffe14f'], 22, 340, { gravity: 100 });
        if (e.a === 'balloon') AU.tone({ freq: 260, to: 620, type: 'sine', dur: 0.3, vol: 0.18 });
        else if (e.a === 'hat') AU.tone({ freq: 400, to: 900, type: 'triangle', dur: 0.45, vol: 0.14 });
        else { J.whoosh(1); shake.add(6); }
        break;
      case 'powerEnd':
        if (e.a === 'balloon') J.pop(1);
        else J.whoosh(0.3);
        break;
      case 'stomp':
        Kit.track.hit(); J.impact(0.45);
        if (!duoMode) { save.candies += e.b; unsaved = true; }
        float('بونك!', sx, sy - 70, '#fff', 52, -90);
        burst(sx, sy, ['#c9d0e0', '#ffffff', '#ffe14f'], 18, 300, { gravity: 300, size: 8 });
        shake.add(6);
        break;
      case 'bonk':
        Kit.track.miss(); J.impact(0.75);
        float('آخ!', sx, sy - 100, '#ff6f8a', 54, -70);
        shake.add(10);
        break;
      case 'zap':
        Kit.track.miss();
        AU.noise({ dur: 0.25, vol: 0.18, filter: 5000, to: 1400 });
        float('ززز!', sx, sy - 100, '#ffe14f', 54, -70);
        shake.add(8); flash = 0.6; flashColor = '255,240,120';
        break;
      case 'crumble':
        AU.noise({ dur: 0.18, vol: 0.2, filter: 1900, to: 300 });
        view.crumble(e.a + ox, e.b, e.c);
        burst(e.a + ox, H - (e.b - w.cam) + 8, ['#d98f3e', '#efb262', '#6b3a1f'], 14, 220, { gravity: 700, size: 7 });
        break;
      case 'regrow':
        if (M.abs(e.b - w.cam - 360) < 400) AU.tone({ freq: 500, to: 900, type: 'sine', dur: 0.1, vol: 0.06 });
        break;
      case 'fall':
        Kit.track.miss();
        AU.tone({ freq: 1000, to: 260, type: 'sine', dur: 0.45, vol: 0.12 });
        break;
      case 'rescued':
        J.pop(0.9);
        float('هوب! رجعنا', sx, sy - 110, '#7fd8ff', 44, -70);
        burst(sx, sy - 36, ['#ffffff', '#bfe9ff'], 20, 320, { gravity: 120 });
        break;
      case 'falling':
        Kit.track.miss(); lost();
        AU.tone({ freq: 1000, to: 180, type: 'sine', dur: 0.8, vol: 0.13 });
        break;
      case 'lose':
        lost(); showResult();
        break;
      case 'arrive':
        if (!duoMode) {
          J.levelUp(); arrived();
          showBanner('وصلت!', '#ffe14f', CH.ARRIVE); banner.y = 158;
          burst(sx, sy - 40, ['#ff5fa2', '#ffe14f', '#4fe0b0', '#7fd8ff', '#a77bff'], 65, 580, { life: 1.3, gravity: 400, size: 9 });
          shake.add(8); flash = 0.55; flashColor = '255,255,255';
        }
        break;
      case 'done':
        if (!duoMode) showResult();
        break;
      case 'mile':
        if (!duoMode) {
          if (e.a % 25 === 0) { J.chime(1); float(CHEERS[(e.a / 25 - 1) % CHEERS.length], 640, 200, '#ffe14f', 48, -60); }
          else AU.tone({ freq: 880, to: 1320, type: 'triangle', dur: 0.08, vol: 0.06 });
          if (!w.level && best0 > 0 && !passedBest && w.height > best0) {
            passedBest = true; showBanner('رقم قياسي جديد!', '#ffe14f', 1.5); J.levelUp();
          }
        }
        break;
      case 'foe':
        Kit.track.cue();
        break;
    }
  }

  /* --------------------------------------------------------------- update */
  function update(dt) {
    if (screen === 'pause' || screen === 'levels' || screen === 'shop') { Kit.keys.endFrame(); return; }
    time += dt;
    if (screen === 'play') {
      if (duoMode && duoWorld) {
        CH.stepDuo(duoWorld, dt, readInputs2P());
        for (var de = 0; de < duoWorld.ev.length; de++) {
          var ev = duoWorld.ev[de];
          if (ev.type === 'started') ensureRoundStarted();
          else if (ev.type === 'duoWin') { J.levelUp(); finishDuo(ev.winner); }
        }
        duoWorld.ev.length = 0;
        for (var li = 0; li < 2; li++) {
          var lane = duoWorld.lanes[li];
          for (var j = 0; j < lane.ev.length; j++) handle(lane.ev[j], lane, li * CH.LANE_W, li === 0 ? charId() : p2CharId());
          lane.ev.length = 0;
        }
        dirty = true;
      } else if (world) {
        var inp = readInput1P();
        if (world.phase === 'play') idle += dt;
        CH.step(world, dt, inp);
        for (var i = 0; i < world.ev.length; i++) handle(world.ev[i], world, 0, charId());
        world.ev.length = 0;
        if (world && (world.phase === 'arrive' || world.phase === 'rescue')) Kit.stats.busy();
        saveTimer += dt;
        if (unsaved && saveTimer > 8) persist();
        dirty = true;
      }
    } else if (screen === 'result') {
      var before = resultT;
      resultT += dt;
      if (result) {
        for (var s = 1; s <= result.stars; s++) { var at = 0.05 + 0.25 * s; if (before < at && resultT >= at) J.star(s); }
        if (result.best && before < 1.0 && resultT >= 1.0) J.levelUp();
      }
      dirty = true;
    }
    for (var f = floats.length - 1; f >= 0; f--) {
      var p = floats[f];
      p.life -= dt * 0.95; p.y += p.vy * dt; p.vy *= 0.97;
      if (p.life <= 0) floats.splice(f, 1);
    }
    if (banner) { banner.t += dt; if (banner.t > banner.max) banner = null; }
    flash = M.max(0, flash - dt * 2.5);
    fx.update(dt); shake.update(dt);
    Kit.keys.endFrame();
  }

  /* ------------------------------------------------------------------ HUD */
  function text(str, x, y, size, color, align, rtl) {
    ctx.font = '700 ' + size + 'px Fredoka'; ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
    ctx.direction = rtl ? 'rtl' : 'ltr';
    ctx.lineJoin = 'round'; ctx.lineWidth = M.max(4, size * 0.17); ctx.strokeStyle = '#26305e';
    ctx.strokeText(str, x, y); ctx.fillStyle = color; ctx.fillText(str, x, y);
    ctx.direction = 'ltr';
  }
  function panel(x, y, w, h, fill) {
    CH.rrect(ctx, x, y, w, h, h / 2); ctx.fillStyle = fill || 'rgba(38,48,94,0.84)'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = '#fff'; ctx.stroke();
  }
  function bubbleIcon(x, y, r) {
    ctx.beginPath(); ctx.arc(x, y, r, 0, M.PI * 2); ctx.fillStyle = 'rgba(170,230,255,0.6)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, r * 0.65, M.PI * 1.1, M.PI * 1.5); ctx.stroke();
  }

  function drawHud1P() {
    var w = world;
    // Height pill (top center-right, crisp breathing gap from left HUD buttons)
    panel(574, 13, 218, 68);
    text(Kit.fmt(M.floor(w.height)) + (w.level ? '/' + CH.goal(w.level) : ''), 704, 47, 38, '#fff');
    text('م', 610, 49, 30, '#ffe14f', 'center', true);
    // Level pill
    panel(802, 16, 166, 56);
    text(w.level ? 'المرحلة ' + w.level : 'بلا نهاية', 885, 44, 26, '#fff', 'center', true);
    // Candies pill
    panel(982, 16, 178, 56);
    CH.drawCandy(ctx, 1020, 44, 0.95, 0);
    text(Kit.fmt(w.candies), 1098, 45, 34, '#fff');
    // Rescue bubbles (left under HUD buttons)
    var bw = w.bubbles > 3 ? 106 + w.bubbles * 32 : 186;
    panel(82, 82, bw, 44, w.bubbles === 0 ? 'rgba(175,42,84,0.88)' : null);
    if (w.bubbles < 0) {
      bubbleIcon(110, 104, 12); text('∞', 142, 103, 28, '#ffe14f'); text('حماية', 214, 105, 22, '#fff', 'center', true);
    } else if (w.bubbles === 0) {
      ctx.globalAlpha = 0.45; bubbleIcon(110, 104, 12); ctx.globalAlpha = 1;
      text('بلا حماية', 202, 105, 20, '#ffd6e0', 'center', true);
    } else {
      for (var b = 0; b < w.bubbles; b++) bubbleIcon(110 + b * 32, 104, 12);
      text('حماية', 82 + bw - 42, 105, 20, '#dff4ff', 'center', true);
    }
    if (w.mult > 1) {
      var pul = calm() ? 1 : 1 + M.sin(time * 10) * 0.06;
      ctx.save(); ctx.translate(175, 158); ctx.scale(pul, pul);
      panel(-64, -22, 128, 44, 'rgba(255,95,162,0.95)');
      CH.drawCandy(ctx, -28, 0, 0.72, 1);
      text('×' + w.mult, 22, 1, 30, '#fff');
      ctx.restore();
    }
    // Vertical castle climb gauge on left edge
    if (w.level) {
      var x = 34, top = 134, bot = 610, f = M.max(0, M.min(1, w.m.y / w.castleY));
      CH.rrect(ctx, x - 11, top, 22, bot - top, 11); ctx.fillStyle = 'rgba(38,48,94,0.7)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
      if (w.maxY > 0) { var mf = M.min(1, w.maxY / w.castleY); CH.rrect(ctx, x - 6, bot - 5 - (bot - top - 10) * mf, 12, (bot - top - 10) * mf, 6); ctx.fillStyle = '#ffe14f'; ctx.fill(); }
      ctx.fillStyle = '#ff6fa8'; ctx.beginPath(); ctx.moveTo(x - 16, top - 4); ctx.lineTo(x, top - 32); ctx.lineTo(x + 16, top - 4); ctx.closePath(); ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#26305e'; ctx.stroke();
      CH.drawChar(ctx, charId(), x, bot - (bot - top) * f + 14, 28, { t: time, arms: 0.5 });
    }
    // Ready / Coach bottom pill (non-blocking)
    if (w.phase === 'ready' || (coach && w.t < 4.5) || (idle > 6 && !w.steered)) {
      panel(410, H - 72, 460, 52, 'rgba(255,95,162,0.94)');
      text('حرّك الفأرة أو ← → للقفز نحو القلعة!', 640, H - 46, 25, '#fff', 'center', true);
    }
  }

  function drawHud2P() {
    var l0 = duoWorld.lanes[0], l1 = duoWorld.lanes[1], goal = duoWorld.goal;
    // Sparkling center divider
    ctx.fillStyle = '#26305e'; ctx.fillRect(634, 0, 12, H);
    ctx.fillStyle = '#ffe14f'; ctx.fillRect(638, 0, 4, H);
    // Top lane labels
    panel(210, 82, 220, 48, 'rgba(54,148,255,0.92)');
    text('اللاعب 1 · ' + M.floor(l0.height) + '/' + goal + ' م', 320, 106, 23, '#fff', 'center', true);
    panel(850, 82, 220, 48, 'rgba(255,95,162,0.92)');
    text('اللاعب 2 · ' + M.floor(l1.height) + '/' + goal + ' م', 960, 106, 23, '#fff', 'center', true);
    // Center vertical dual race progress bar
    var top = 160, bot = 600, span = bot - top;
    CH.rrect(ctx, 626, top, 28, span, 14); ctx.fillStyle = 'rgba(38,48,94,0.88)'; ctx.fill(); ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; ctx.stroke();
    var y0 = bot - M.min(1, l0.m.y / l0.castleY) * span;
    var y1 = bot - M.min(1, l1.m.y / l1.castleY) * span;
    CH.drawChar(ctx, charId(), 616, y0 + 14, 30, { t: time, arms: 0.6 });
    CH.drawChar(ctx, p2CharId(), 664, y1 + 14, 30, { t: time, arms: 0.6 });
    if (duoWorld.phase === 'ready') {
      panel(360, H - 72, 560, 52, 'rgba(38,48,94,0.92)');
      text('اللاعب 1: A / D   ·   اللاعب 2: ← / →   (السباق لـ ' + goal + ' م!)', 640, H - 46, 23, '#ffe14f', 'center', true);
    }
  }

  function drawCommonOverlay() {
    for (var i = 0; i < floats.length; i++) {
      var p = floats[i];
      ctx.globalAlpha = M.max(0, M.min(1, p.life * 1.8));
      text(p.text, p.x, p.y, p.size, p.color, 'center', p.rtl);
    }
    ctx.globalAlpha = 1;
    if (banner) {
      var k = banner.t / banner.max, s = calm() ? 1 : k < 0.12 ? 0.4 + k / 0.12 * 0.75 : k < 0.22 ? 1.15 - (k - 0.12) * 1.5 : 1;
      ctx.globalAlpha = k > 0.8 ? M.max(0, (1 - k) / 0.2) : 1;
      ctx.save(); ctx.translate(640, banner.y); ctx.scale(s, s);
      text(banner.text, 0, 0, 88, banner.color, 'center', true);
      if (banner.sub) text(banner.sub, 0, 62, 34, '#fff', 'center', true);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }

  /* --------------------------------------------------------------- render */
  function themeOf(w) {
    if (w.level) return { a: CH.worldOf(w.level), b: 0, mix: 0 };
    var h = (w.cam + 360) / CH.PX, a = CH.themeAt(h), bounds = [120, 300, 600];
    var edge = bounds[a], mix = edge ? M.max(0, M.min(1, (h - (edge - 50)) / 50)) : 0;
    return { a: a, b: M.min(3, a + 1), mix: mix };
  }
  function render() {
    var live = screen === 'play' || (screen !== 'pause' && (fx.list.length > 0 || floats.length > 0));
    if (!live && !dirty) return;
    var dt = M.min(0.1, M.max(0, time - lastT)); lastT = time;
    ctx.save();
    if (shake.power) ctx.translate(shake.x, shake.y);
    if (duoMode && duoWorld) {
      view.render(duoWorld.lanes[0], { t: time, dt: screen === 'play' ? dt : 0, char: charId(), theme: 0, theme2: 0, mix: 0, offsetX: 0 });
      view.render(duoWorld.lanes[1], { t: time, dt: screen === 'play' ? dt : 0, char: p2CharId(), theme: 1, theme2: 1, mix: 0, offsetX: CH.LANE_W });
    } else if (world) {
      var th = themeOf(world);
      view.render(world, { t: time, dt: screen === 'play' ? dt : 0, char: charId(), theme: th.a, theme2: th.b, mix: th.mix, offsetX: 0 });
    }
    ctx.restore();
    fx.draw(ctx);
    if (flash > 0) { ctx.fillStyle = 'rgba(' + flashColor + ',' + (flash * 0.45) + ')'; ctx.fillRect(0, 0, W, H); }
    if (screen === 'play' || screen === 'pause') {
      if (duoMode && duoWorld) drawHud2P();
      else if (world) drawHud1P();
      drawCommonOverlay();
    }
    dirty = false;
  }

  /* ----------------------------------------------------- test and debug hook */
  var r1 = function (v) { return M.round(v * 10) / 10; };
  function snapshot() {
    var w = duoMode && duoWorld ? duoWorld.lanes[0] : world;
    var m = w ? w.m : null;
    return {
      screen: screen, duo: duoMode, level: w ? w.level : cur,
      t: duoMode && duoWorld ? r1(duoWorld.t) : (w ? r1(w.t) : 0),
      phase: duoMode && duoWorld ? duoWorld.phase : (w ? w.phase : ''),
      x: m ? r1(m.x) : 640, y: m ? r1(m.y) : 0, vy: m ? r1(m.vy) : 0,
      height: w ? w.height : 0, bubbles: w ? w.bubbles : 0, candies: w ? w.candies : 0,
      falls: w ? w.falls : 0, mult: w ? w.mult : 1, boostRings: w ? w.boostRings : 0,
      won: duoMode && duoWorld ? duoWorld.winner >= 0 : (w ? w.won : false),
      winner: duoMode && duoWorld ? duoWorld.winner : -1,
      stars: result ? result.stars : 0, wallet: save.candies,
      mouse: mouse.on, coach: coach, banner: banner ? banner.text : ''
    };
  }

  /* ----------------------------------------------------------------- init */
  Kit.muteButton();
  Kit.lifecycle({ pause: pause, reset: function () { mouse.on = false; } });
  Kit.motion.onChange(function (r) { if (view) view.calm = r; dirty = true; });
  window.addEventListener('pageshow', function () { dirty = true; });
  window.addEventListener('pagehide', function () { if (unsaved) persist(); });
  canvas.addEventListener('contextrestored', function () { dirty = true; render(); });
  if (document.fonts && document.fonts.load) {
    document.fonts.load('700 40px Fredoka', 'ب').then(function () { dirty = true; render(); }, function () { /* fallback fonts */ });
  }
  var loop = null;
  try {
    view = CH.createView(ctx);
    view.calm = calm();
    view.setScale(fit.scale * fit.dpr);
    view.warm([0]);
    buildLevels();
    buildShop();
    // Zero-title live cloud-bounce boot directly into Level 1 (35m, waiting for first steer)!
    startRound(1, { duo: false, sound: false, waitStart: true });
    window.__game = {
      get state() { return snapshot(); },
      get save() { return JSON.parse(JSON.stringify(save)); },
      get world() { return duoMode && duoWorld ? duoWorld.lanes[0] : world; },
      get duoWorld() { return duoWorld; },
      point: function (x, y) { var r = canvas.getBoundingClientRect(); return { x: r.left + x * fit.scale, y: r.top + y * fit.scale }; }
    };
    render();
    loop = Kit.loop(update, render);
    Kit.ready();
  } catch (error) {
    if (loop) loop.stop();
    for (var k in SCREENS) $(SCREENS[k]).hidden = true;
    $('scrError').hidden = false;
    Kit.fail(error);
  }
})();

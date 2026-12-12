/* Critter Mart (سوق الحيوانات) — 30-Second Critter Diner Rush Controller.
 * Zero-title single-screen counter boot (deferring Kit.stats.round until first click/key/serve),
 * instant 1-click / drag / 1-5 / Arrows+Space serving, Combo Fever, cozy upgrades & hats,
 * full Kit.dda patience/cadence tuning, and 3s checkpoint autosave + offline earnings. */
(function () {
  'use strict';
  var Kit = window.Kit, K = Kit, CM = window.CM, E = CM.engine, A = CM.art, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var frameDirty = true;
  var view = K.fit(canvas, CM.W, CM.H, { maxDpr: 1.5, onResize: function () { frameDirty = true; } });
  var ctx = view.ctx;
  var store = K.store('critter-mart');
  var dda = K.dda('critter-mart', { id: 'main', start: 0.25, target: 0.74, tiers: 5 });
  var shake = K.shake({ decay: 4.0 });
  var particles = K.particles();
  K.muteButton();

  var S = E.loadSave(store.get('save', null));
  var META = E.loadMeta(store.get('meta', null));
  var metaSaveFailed = false;
  var saveStatus = K.saveStatus({ retry: function () { saveGame(); } });

  var R = {
    mode: 'play', // 'play' | 'pause' | 'result' | 'shop' | 'welcome' | 'confirm'
    saveT: 0,
    noSave: false,
    roundOpen: false,
    tutStart: false,
    tutDone: false,
    confirmFrom: 'pause',
    shopFrom: 'play',
    seed: 100
  };

  var world = null;
  var popups = [];
  var uiState = {
    hoverTray: -1,
    drag: { active: false, snackIdx: -1, x: 0, y: 0, sx: 0, sy: 0, moved: false }
  };
  var PRAISE = ['لذيذ! 😋', 'رائع! ✨', 'سريع! ⚡', 'ممتاز! 🌟', 'يا سلام! 🎉'];

  function addPopup(x, y, text, color, size) {
    if (K.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffd23f', size: size || 26, life: 0.85, max: 0.85 });
    if (popups.length > 14) popups.shift();
  }

  function saveMeta() {
    metaSaveFailed = !store.set('meta', META);
    if (metaSaveFailed) saveStatus.failed();
    else if (!saveGameFailed) saveStatus.saved();
    return !metaSaveFailed;
  }

  var saveGameFailed = false;
  function saveGame() {
    if (R.noSave) return false;
    S.last = Date.now();
    S.coins = Math.floor(S.coins);
    var saved = store.set('save', S);
    if (metaSaveFailed) metaSaveFailed = !store.set('meta', META);
    saveGameFailed = !saved;
    if (!saved || metaSaveFailed) {
      saveStatus.failed();
      return false;
    }
    // Successful critical save resets the 3s checkpoint timer; failures keep retry schedule.
    R.saveT = 0;
    saveStatus.saved();
    return true;
  }

  function ensureRoundStarted() {
    if (R.roundOpen || !world) return;
    R.roundOpen = true;
    Kit.stats.round('stage' + world.stage);
    if (!R.tutStart) { R.tutStart = true; Kit.stats.tutorial('start'); }
  }

  function closeRoundEarly() {
    if (R.roundOpen) {
      Kit.stats.end('quit');
      R.roundOpen = false;
    }
  }

  function setMode(next) {
    R.mode = next;
    frameDirty = true;
    var showHud = next === 'play' || next === 'pause';
    $('hud').hidden = !showHud;
    $('hudTools').hidden = !showHud;
    $('pauseBtn').hidden = !showHud;
    $('pause').hidden = next !== 'pause';
    $('result').hidden = next !== 'result';
    $('shop').hidden = next !== 'shop';
    $('welcome').hidden = next !== 'welcome';
    $('confirm').hidden = next !== 'confirm';
    $('playBtn').hidden = !(next === 'play' && world && world.waitingStart);
    if (next === 'shop') renderShop();
    if (next === 'play') {
      try { canvas.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  var hudEl = {
    stage: $('hudStage'), timer: $('hudTimer'), goal: $('hudGoal'),
    coins: $('hudCoins'), combo: $('hudCombo'), comboVal: $('hudComboVal'),
    playBtn: $('playBtn')
  };
  var hudPrev = { stage: null, secs: null, urgent: null, goalTxt: null, coins: null, showCombo: null, combo: null, wait: null };
  function syncHud() {
    if (!world) return;
    var secs = Math.ceil(world.timeLeft);
    var urgent = !world.waitingStart && world.timeLeft <= 7;
    var goalTxt = world.served + '/' + world.spec.goal;
    var totalCoins = Math.floor(S.coins) + world.coinsEarned;
    var showCombo = world.streak >= 2 || world.feverT > 0;

    if (hudPrev.stage !== world.stage) { hudPrev.stage = world.stage; hudEl.stage.textContent = String(world.stage); }
    if (hudPrev.secs !== secs) { hudPrev.secs = secs; hudEl.timer.textContent = String(secs); }
    if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.timer.classList.toggle('urgent', urgent); }
    if (hudPrev.goalTxt !== goalTxt) { hudPrev.goalTxt = goalTxt; hudEl.goal.textContent = goalTxt; }
    if (hudPrev.coins !== totalCoins) { hudPrev.coins = totalCoins; hudEl.coins.textContent = K.fmt(totalCoins); }
    if (hudPrev.showCombo !== showCombo) { hudPrev.showCombo = showCombo; hudEl.combo.hidden = !showCombo; }
    if (showCombo && hudPrev.combo !== world.streak) { hudPrev.combo = world.streak; hudEl.comboVal.textContent = String(Math.max(2, world.streak)); }
    var wait = R.mode === 'play' && world.waitingStart;
    if (hudPrev.wait !== wait) { hudPrev.wait = wait; hudEl.playBtn.hidden = !wait; }
  }

  function startStage(stageNum, opts) {
    opts = opts || {};
    closeRoundEarly();
    particles.clear();
    popups.length = 0;
    uiState.drag.active = false;
    var stage = Math.max(1, (stageNum | 0) || 1);
    world = E.create({
      stage: stage,
      dda: dda.level,
      up: S.up,
      decor: S.decor,
      waitStart: opts.waitStart !== false,
      seed: opts.seed != null ? opts.seed : (++R.seed * 7919)
    });
    if (opts.immediate) {
      world.waitingStart = false;
      ensureRoundStarted();
    }
    setMode('play');
    syncHud();
    if (opts.sound && J) J.select();
  }

  // Triggered by #playBtn click or __game.start()
  function startPlay() {
    if (S.pendingOffline > 0) {
      $('welcomeAmt').textContent = K.fmt(S.pendingOffline);
      setMode('welcome');
      return;
    }
    if (!world || world.over) startStage(S.stage || 1, { waitStart: false, immediate: true });
    else {
      if (world.waitingStart) {
        world.waitingStart = false;
        ensureRoundStarted();
      }
      setMode('play');
      syncHud();
    }
    if (J) J.select();
  }

  function closeWelcome() {
    if (S.pendingOffline > 0) {
      S.coins += S.pendingOffline;
      S.stats.earned += S.pendingOffline;
      S.pendingOffline = 0;
      saveGame();
      particles.burst(640, 320, { count: 24, speed: 300, colors: ['#ffd23f', '#fff3a0', '#3ddc84'], size: 8, life: 0.65, gravity: 240 });
      if (J) J.coin(3);
    }
    setMode('play');
    syncHud();
  }

  function pauseGame() {
    if (R.mode !== 'play') return;
    uiState.drag.active = false;
    K.keys.reset();
    saveGame();
    setMode('pause');
  }

  function resumeGame() {
    if (R.mode !== 'pause') return;
    K.keys.reset();
    if (J) J.select();
    setMode('play');
  }

  function askNewDiner() {
    R.confirmFrom = R.mode;
    setMode('confirm');
  }

  function newDiner() {
    var next = E.defaultSave();
    next.last = Date.now();
    if (!store.set('save', next)) { saveStatus.failed(); return; }
    S = next;
    R.saveT = 0;
    saveStatus.saved();
    startStage(1, { waitStart: true, sound: true });
  }

  function showResult(res) {
    if (R.roundOpen) {
      Kit.stats.end(res.won ? 'win' : 'lose', res.score);
      var perf = K.clamp(res.served / Math.max(1, res.goal), 0, 1);
      dda.result(res.won ? Math.max(0.75, perf) : Math.min(0.42, perf));
      R.roundOpen = false;
    }
    E.applyResult(S, META, res);
    saveMeta();
    saveGame();

    var stars = $('resStars').children;
    for (var i = 0; i < 3; i++) stars[i].classList.toggle('on', i < res.stars);
    $('resTitle').textContent = res.won
      ? (res.stars === 3 ? 'شيف أسطوري! 🌟' : 'أحسنت يا شيف! 🏆')
      : 'محاولة جميلة! 🐾';
    $('resSub').textContent = res.won
      ? ('أكملت المرحلة ' + res.stage + ' بنجاح وفتحت المرحلة التالية!')
      : ('قدّمت ' + res.served + ' من ' + res.goal + ' طلبات — جرّب مجددًا!');
    $('resServed').textContent = res.served + '/' + res.goal;
    $('resScore').textContent = K.fmt(res.score);
    $('resCoins').textContent = '+' + K.fmt(res.coins);
    $('nextBtn').hidden = !res.won;

    setMode('result');
    if (J) { if (res.won) J.levelUp(); else J.fail(); }
  }

  function renderShop() {
    $('shopCoins').textContent = K.fmt(Math.floor(S.coins));

    // Upgrades
    var uBox = $('upgList');
    uBox.innerHTML = '';
    CM.UPGRADES.forEach(function (u) {
      var lvl = S.up[u.id] | 0, max = u.costs.length;
      var cost = lvl < max ? u.costs[lvl] : 0;
      var state = lvl >= max ? 'max' : (S.coins >= cost ? 'yes' : 'no');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cm-upg-row ' + state;
      b.setAttribute('data-upg', u.id);
      b.innerHTML =
        '<span class="cm-upg-ico">' + u.icon + '</span>' +
        '<div class="cm-upg-mid"><div class="cm-upg-name">' + u.name + ' (' + lvl + '/' + max + ')</div><div class="cm-upg-desc">' + u.desc + '</div></div>' +
        '<span class="cm-upg-cost" dir="ltr">' + (lvl >= max ? '✓ مكتمل' : ('🪙 ' + K.fmt(cost))) + '</span>';
      b.addEventListener('click', function (e) {
        if (e.detail > 0) b.blur();
        var r = E.buyUpgrade(S, u.id);
        if (r === 'buy') {
          if (world) {
            world.up[u.id] = S.up[u.id];
            world.feverMax = 7.5 + S.up.fever * 1.4;
          }
          saveGame(); syncHud(); renderShop();
          if (J) J.chime(2);
        } else if (J) J.error();
      });
      uBox.appendChild(b);
    });

    // Visual Decorations
    var dBox = $('decorList');
    dBox.innerHTML = '';
    CM.DECORS.forEach(function (d) {
      var owned = !!S.decor[d.id];
      var state = owned ? 'owned' : (S.coins >= d.cost ? 'yes' : 'no');
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cm-upg-row ' + state;
      b.setAttribute('data-decor', d.id);
      b.innerHTML =
        '<span class="cm-upg-ico">' + d.icon + '</span>' +
        '<div class="cm-upg-mid"><div class="cm-upg-name">' + d.name + '</div><div class="cm-upg-desc">+' + d.bonus + ' 🪙 لكل طلب</div></div>' +
        '<span class="cm-upg-cost" dir="ltr">' + (owned ? '✓ مزيّن' : ('🪙 ' + K.fmt(d.cost))) + '</span>';
      b.addEventListener('click', function (e) {
        if (e.detail > 0) b.blur();
        var r = E.buyDecor(S, d.id);
        if (r === 'buy') {
          if (world) world.decor[d.id] = true;
          saveGame(); syncHud(); renderShop();
          if (J) J.chime(2);
        } else if (J) J.error();
      });
      dBox.appendChild(b);
    });

    // Hats (saved in META)
    var hBox = $('hats');
    hBox.innerHTML = '';
    var unlockedLvl = Math.max(META.maxLvl, S.bestStage);
    CM.HATS.forEach(function (h) {
      var locked = h.lvl > unlockedLvl;
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cm-hat' + (META.hat === h.id ? ' on' : '') + (locked ? ' locked' : '');
      b.setAttribute('data-hat', h.id);
      var cv = document.createElement('canvas'); cv.width = 88; cv.height = 88;
      var c2 = cv.getContext('2d'); c2.scale(1.3, 1.3);
      A.head(c2, 'raccoon', 34, 42, 0.95, { hat: h.id });
      b.appendChild(cv);
      var sp = document.createElement('span');
      sp.textContent = locked ? ('مرحلة ' + h.lvl) : h.name;
      b.appendChild(sp);
      b.addEventListener('click', function (e) {
        if (e.detail > 0) b.blur();
        if (locked) { if (J) J.error(); return; }
        META.hat = h.id;
        saveMeta();
        if (J) J.select();
        renderShop();
      });
      hBox.appendChild(b);
    });
  }

  function handleEvents(evs) {
    if (R.mode !== 'play') return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'roundStart') {
        ensureRoundStarted();
      } else if (e.type === 'serve') {
        if (!R.tutDone) { R.tutDone = true; Kit.stats.tutorial('done'); S.tut = Math.max(S.tut, 4); }
        Kit.track.hit();
        shake.add(e.mult >= 3 ? 6 : 3);
        if (J) {
          J.pop(0.65);
          J.coin(e.vip ? 2 : 1);
          if (e.streak >= 2) J.streak(Math.min(10, e.streak));
        }
        particles.burst(e.x, e.y, {
          count: e.vip || e.mult >= 3 ? 24 : 14,
          speed: 260,
          colors: ['#ffd23f', '#ff5d8f', '#5ce1ff', '#5ef29e', '#fff'],
          size: 8,
          life: 0.55,
          gravity: 260
        });
        addPopup(e.x, e.y - 34, '+' + e.coins + ' 🪙' + (e.mult > 1 ? (' ×' + e.mult) : ''), '#ffd23f', e.mult >= 3 ? 30 : 25);
        if (e.streak >= 2) addPopup(e.x, e.y - 68, PRAISE[e.streak % PRAISE.length], '#5ef29e', 24);
      } else if (e.type === 'fever') {
        if (J) J.chime(3);
        shake.add(8);
        particles.burst(640, 240, { count: 36, speed: 380, colors: ['#ffd23f', '#ff5964', '#38d2ff', '#3ddc84'], size: 9, life: 0.7, gravity: 200 });
        addPopup(640, 240, 'حمّى التقديم ×3! 🔥', '#ffd23f', 36);
      } else if (e.type === 'wrong') {
        Kit.track.miss();
        if (J) J.error();
        addPopup(e.x, e.y - 54, 'انظر للفقاعة!', '#ff7585', 22);
      } else if (e.type === 'timeout') {
        Kit.track.miss();
        if (J) J.tap();
      } else if (e.type === 'helperTip') {
        if (J) J.coin(1);
        addPopup(e.x, e.y, '+' + e.coins + ' 🪙', '#ffd23f', 22);
      } else if (e.type === 'stageEnd') {
        showResult(e.result);
      }
    }
  }

  function trayAt(x, y) {
    if (!world) return -1;
    for (var i = 0; i < world.trays.length; i++) {
      var tr = world.trays[i];
      if (x >= tr.x && x <= tr.x + tr.w && y >= tr.y && y <= tr.y + tr.h) return i;
    }
    return -1;
  }

  function seatAt(x, y) {
    if (!world) return -1;
    for (var i = 0; i < world.seats.length; i++) {
      var s = world.seats[i];
      if (Math.abs(x - s.x) <= 95 && y >= 115 && y <= 430) return i;
    }
    return -1;
  }

  function tryServe(snackIdx, seatIdx) {
    if (R.mode !== 'play' || !world || world.over) return;
    var evs = [];
    E.serveSnack(world, snackIdx, seatIdx, evs);
    handleEvents(evs);
    syncHud();
    frameDirty = true;
  }

  // Click / Tap / Drag Snack Trays (ignores clicks outside trays/seats like top-left (3,3)!)
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || R.mode !== 'play' || !world) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    var tIdx = trayAt(pt.x, pt.y);
    if (tIdx !== -1) {
      uiState.drag = { active: true, snackIdx: tIdx, x: pt.x, y: pt.y, sx: pt.x, sy: pt.y, moved: false };
      frameDirty = true;
      return;
    }
    // Clicking a critter's bubble highlights its matching tray so beginners learn instantly!
    var sIdx = seatAt(pt.x, pt.y);
    if (sIdx !== -1 && world.seats[sIdx].guest) {
      var wantIdx = world.seats[sIdx].guest.snackIdx;
      world.cursor = wantIdx;
      world.trayBounce[wantIdx] = 0.7;
      frameDirty = true;
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (R.mode !== 'play' || !world) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    uiState.hoverTray = trayAt(pt.x, pt.y);
    if (uiState.drag.active) {
      uiState.drag.x = pt.x;
      uiState.drag.y = pt.y;
      var dx = pt.x - uiState.drag.sx, dy = pt.y - uiState.drag.sy;
      if (dx * dx + dy * dy > 225) uiState.drag.moved = true;
      frameDirty = true;
    }
  });

  window.addEventListener('pointerup', function (e) {
    if (!uiState.drag.active) return;
    var drag = uiState.drag;
    uiState.drag = { active: false, snackIdx: -1, x: 0, y: 0, sx: 0, sy: 0, moved: false };
    if (R.mode !== 'play' || !world) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (drag.moved) {
      var sIdx = seatAt(pt.x, pt.y);
      tryServe(drag.snackIdx, sIdx !== -1 ? sIdx : null);
    } else {
      // Crisp 1-Click instant serve!
      tryServe(drag.snackIdx, null);
    }
  });

  window.addEventListener('pointercancel', function () { uiState.drag.active = false; });

  // Keyboard bindings (strictly guarded by Kit.isGameKeyEvent!)
  window.addEventListener('keydown', function (e) {
    if (!K.isGameKeyEvent(e)) return;
    if (e.repeat) return;

    if (R.mode === 'confirm') {
      if (e.code === 'Escape' || e.code === 'KeyN') { e.preventDefault(); $('noBtn').click(); }
      else if (e.code === 'KeyY') { e.preventDefault(); $('yesBtn').click(); }
      return;
    }

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (R.mode === 'play') { e.preventDefault(); pauseGame(); return; }
      if (R.mode === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (R.mode === 'shop') { e.preventDefault(); setMode(R.shopFrom); return; }
    }

    if (R.mode === 'result') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (world && world.won) startStage(world.stage + 1, { waitStart: true, sound: true });
        else startStage(world ? world.stage : 1, { waitStart: true, sound: true });
      }
      return;
    }

    if (R.mode === 'play' && world) {
      // Keys 1-5 directly serve snacks 1-5!
      var digit = /^Digit([1-5])$/.exec(e.code) || /^Numpad([1-5])$/.exec(e.code);
      if (digit) {
        var idx = Number(digit[1]) - 1;
        if (idx < world.spec.snacks) {
          e.preventDefault();
          tryServe(idx, null);
        }
        return;
      }
      // Arrow keys / A-D move tray selector cleanly!
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        var evR = []; E.moveCursor(world, 1, evR); handleEvents(evR); syncHud(); frameDirty = true;
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        var evL = []; E.moveCursor(world, -1, evL); handleEvents(evL); syncHud(); frameDirty = true;
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        tryServe(world.cursor, null);
      }
    }
  });

  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }
  function openShop(from) { R.shopFrom = from || 'play'; if (J) J.select(); setMode('shop'); }

  bindBtn('playBtn', startPlay);
  bindBtn('pauseBtn', function () { if (R.mode === 'play') pauseGame(); else if (R.mode === 'pause') resumeGame(); });
  bindBtn('resumeBtn', resumeGame);
  bindBtn('shopBtn', function () { openShop('play'); });
  bindBtn('pauseShopBtn', function () { openShop('pause'); });
  bindBtn('resShopBtn', function () { openShop('result'); });
  bindBtn('shopCloseBtn', function () { if (J) J.back(); setMode(R.shopFrom); });
  bindBtn('restartBtn', askNewDiner);
  bindBtn('yesBtn', newDiner);
  bindBtn('noBtn', function () { if (J) J.back(); setMode(R.confirmFrom); });
  bindBtn('nextBtn', function () { startStage((world ? world.stage : 1) + 1, { waitStart: true, sound: true }); });
  bindBtn('againBtn', function () { startStage(world ? world.stage : 1, { waitStart: true, sound: true }); });
  bindBtn('collectBtn', closeWelcome);

  function update(dt) {
    if (R.mode !== 'play' || !world) return;
    // Active play clock & 3-second autosave checkpoint timer
    S.stats.play += dt;
    R.saveT += dt;
    if (R.saveT >= 3) saveGame();

    shake.update(dt);
    particles.update(dt);
    for (var i = popups.length - 1; i >= 0; i--) {
      popups[i].life -= dt;
      popups[i].y -= 44 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    var evs = E.step(world, dt);
    handleEvents(evs);
    syncHud();
    frameDirty = true;
    K.keys.endFrame();
  }

  function render() {
    if (!frameDirty && (R.mode === 'pause' || R.mode === 'confirm' || R.mode === 'shop')) return;
    frameDirty = false;
    A.draw(ctx, world, META, { shake: shake, particles: particles, popups: popups }, uiState);
  }

  canvas.addEventListener('contextrestored', function () {
    A.clearCache();
    view.resize();
    frameDirty = true;
  });
  window.addEventListener('resize', function () { frameDirty = true; });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { frameDirty = true; });
  }
  window.addEventListener('beforeunload', function () {
    if (!R.noSave) saveGame();
  });

  K.lifecycle({
    pause: function (reason) {
      // Pausing already saves once; hidden menus still checkpoint once.
      if (R.mode === 'play') pauseGame();
      else if (reason === 'hidden') saveGame();
    },
    reset: function () {
      uiState.drag.active = false;
      K.keys.reset();
    }
  });

  // Compute offline earnings cleanly on boot before saving cutoff timestamp
  var prevLast = S.last;
  var away = E.offlineEarnings(S, Date.now());
  if (away > 0) S.pendingOffline += away;
  saveGame();

  // Shared-PC period isolation: fresh period opens on Stage 1 while preserving wallet/decor/hats!
  var bootStage = K.period.isFresh(prevLast) ? 1 : (S.stage || 1);
  // Always boot Stage 1 if first time or fresh period; returning mid-period resumes current stage.
  if (bootStage < 1 || bootStage > 20) bootStage = 1;
  startStage(bootStage, { waitStart: true, sound: false });
  render();
  K.loop(update, render, { hz: 60 });

  window.__game = {
    get mode() { return R.mode; },
    get world() { return world; },
    state: function () { return E.publicState(world, R.mode, S); },
    S: function () { return S; },
    meta: function () { return META; },
    start: startPlay,
    startStage: startStage,
    pause: pauseGame,
    resume: resumeGame,
    save: saveGame,
    serve: function (snackIdx, seatIdx) { tryServe(snackIdx, seatIdx); },
    give: function (n) { S.coins += n; syncHud(); },
    point: function (lx, ly) {
      var r = canvas.getBoundingClientRect();
      return { x: r.left + lx * view.scale, y: r.top + ly * view.scale };
    }
  };

  K.ready();
})();

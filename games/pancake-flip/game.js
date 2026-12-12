/* Pancake Flip (فطائر السماء) — Zero-Title Auto-Catch Sky Pancake Stacker Controller.
 * Boots directly into live sunny kitchen; defers Kit.stats.round() until first move or tap. */
(function () {
  'use strict';
  var Kit = window.Kit, PF = window.PF, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, PF.W, PF.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('pancake-flip');
  var dda = Kit.dda('pancake-flip', { id: 'main', start: 0.25, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.4 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = PF.loadSave(store.get('save1', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    save.periodTs = Math.max(Date.now(), Kit.period.start);
    var ok = store.set('save1', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'play'; // 'play' | 'pause' | 'result' | 'shop' | 'levels'
  var modalReturn = 'play';
  var activeMode = 'order';
  var activeOrder = Kit.period.isFresh(save.periodTs) ? 1 : Kit.clamp(save.currentOrder, 1, PF.ORDERS.length);
  var world = null;
  var popups = [];
  var resultLock = 0;
  var roundOpen = false;
  var tutStart = false, tutDone = false;
  var roundSeed = 100;

  var heldMove = { left: false, right: false };
  var flipQueued = false;
  var mouseTargetX = null;
  var mouseMoved = false;
  var lastPtr = { x: NaN, y: NaN };

  var CATCH_WORDS = ['لذيذ! 🥞', 'رائع! ⭐', 'شيف ماهر!', 'لصقة عسل! 🍯'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffe14f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 12) popups.shift();
  }

  function clearInputs() {
    heldMove.left = false;
    heldMove.right = false;
    flipQueued = false;
    mouseTargetX = null;
    mouseMoved = false;
    lastPtr.x = lastPtr.y = NaN;
    Kit.keys.reset();
  }

  function inKitchen(pt) {
    return pt.x >= 44 && pt.x <= PF.W - 44 && pt.y >= 84 && pt.y <= PF.H;
  }

  function starsText(got, total) {
    var s = '';
    for (var i = 0; i < total; i++) s += i < got ? '★' : '☆';
    return s;
  }

  var dirtyRender = true;
  function setScreen(next) {
    screen = next;
    dirtyRender = true;
    var showHud = next === 'play' || next === 'pause';
    $('hud').hidden = !showHud;
    $('btnPause').hidden = !showHud;
    $('scrLevels').hidden = next !== 'levels';
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrShop').hidden = next !== 'shop';
    if (next === 'levels') renderLevels();
    if (next === 'shop') renderShop();
    if (next === 'pause' && world) {
      $('pauseOrderInfo').textContent = world.mode === 'endless'
        ? ('برج الفطائر اللانهائي · ' + world.stacked + ' 🥞')
        : ('المرحلة ' + world.order + ' · ' + world.orderName);
    }
    if (next === 'play') {
      try { canvas.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  var hudEl = {
    mode: $('hudMode'), stack: $('hudStack'), syrup: $('hudSyrup'), syrupWrap: $('hudSyrupWrap'),
    score: $('hudScore'), timer: $('hudTimer'), timerWrap: $('hudTimerWrap'),
    endless: $('btnEndless'), panIco: $('hudPanIco'), coins: $('hudCoins'), fever: $('hudFever')
  };
  var hudPrev = { modeKey: null, stackKey: null, mult: null, score: null, timer: null, low: null, endless: null, ico: null, coins: null, fever: null };
  function syncHud() {
    if (!world) return;
    var modeKey = world.mode === 'endless' ? 'e' : ('o:' + world.order);
    if (hudPrev.modeKey !== modeKey) {
      hudPrev.modeKey = modeKey;
      hudEl.mode.textContent = world.mode === 'endless' ? 'برج لا نهائي' : ('المرحلة ' + world.order);
    }
    var stackKey = world.mode === 'endless' ? String(world.stacked) : (world.stacked + '/' + world.targetStack);
    if (hudPrev.stackKey !== stackKey) {
      hudPrev.stackKey = stackKey;
      hudEl.stack.textContent = stackKey;
    }
    if (hudPrev.mult !== world.syrupMult) {
      hudPrev.mult = world.syrupMult;
      hudEl.syrup.textContent = '×' + world.syrupMult;
      hudEl.syrupWrap.classList.toggle('hot', world.syrupMult >= 3);
    }
    if (hudPrev.score !== world.score) { hudPrev.score = world.score; hudEl.score.textContent = Kit.fmt(world.score); }
    var tSec = Math.ceil(world.timeLeft);
    if (hudPrev.timer !== tSec) { hudPrev.timer = tSec; hudEl.timer.textContent = String(tSec); }
    var low = !world.waiting && world.timeLeft <= 6;
    if (hudPrev.low !== low) { hudPrev.low = low; hudEl.timerWrap.classList.toggle('low', low); }
    var isEnd = world.mode === 'endless';
    if (hudPrev.endless !== isEnd) { hudPrev.endless = isEnd; hudEl.endless.setAttribute('aria-pressed', String(isEnd)); }
    var ico = PF.PANS[save.pan].icon;
    if (hudPrev.ico !== ico) { hudPrev.ico = ico; hudEl.panIco.textContent = ico; }
    if (hudPrev.coins !== save.coins) { hudPrev.coins = save.coins; hudEl.coins.textContent = Kit.fmt(save.coins); }
    var fvOn = world.feverT > 0;
    if (hudPrev.fever !== fvOn) { hudPrev.fever = fvOn; hudEl.fever.hidden = !fvOn; }
  }

  function ensureRoundStarted() {
    if (roundOpen || !world) return;
    roundOpen = true;
    Kit.stats.round(world.mode === 'endless' ? 'endless' : ('L' + world.order));
    if (!tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
    Kit.track.cue();
  }

  function closeRoundEarly() {
    if (roundOpen) {
      Kit.stats.end('quit');
      roundOpen = false;
    }
  }

  function startRound(opts) {
    opts = opts || {};
    var mode = opts.mode === 'endless' ? 'endless' : 'order';
    var orderNum = opts.order != null ? Kit.clamp(opts.order | 0, 1, PF.ORDERS.length) : activeOrder;
    var seed = opts.seed != null ? opts.seed : (++roundSeed * 7919);

    activeMode = mode;
    if (mode === 'order') activeOrder = orderNum;

    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    clearInputs();

    world = PF.create({
      mode: mode,
      order: orderNum,
      dda: dda.level,
      pan: save.pan,
      seed: seed,
      waitStart: opts.waitStart !== false
    });

    if (!tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
    if (opts.waitStart === false) ensureRoundStarted();
    setScreen('play');
    syncHud();
    if (opts.sound && J) J.select();
  }

  function pauseGame() {
    if (screen !== 'play') return;
    clearInputs();
    setScreen('pause');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    clearInputs();
    setScreen('play');
  }

  function showResult(res) {
    if (roundOpen) {
      if (res.mode === 'endless') {
        Kit.stats.end('end', res.score);
        dda.result(Kit.clamp(res.stacked / 14, 0, 1));
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.score);
        var prog = res.won ? (0.62 + (res.stars || 1) * 0.12) : Kit.clamp(res.stacked / Math.max(1, res.targetStack) * 0.52, 0.15, 0.5);
        dda.result(prog);
      }
      roundOpen = false;
    }

    PF.applyResult(save, res);
    if (res.mode === 'order' && res.won) activeOrder = save.currentOrder;
    persist();
    resultLock = 0.34;

    if (res.mode === 'endless') {
      $('resTitle').textContent = 'برج رائع! ☁️🥞';
      $('resSub').textContent = 'كدّست ' + res.stacked + ' فطيرة على طبق الدب الطاهي!';
      $('resStars').textContent = '🥞 ' + res.stacked;
    } else if (res.won) {
      $('resTitle').textContent = res.order >= PF.ORDERS.length ? 'بطل فطائر السماء! 👑' : 'برج فطائر مذهل! 🥞';
      $('resSub').textContent = 'أكملت 10 فطائر لطلبية «' + res.orderName + '»!';
      $('resStars').textContent = starsText(res.stars, 3);
    } else {
      $('resTitle').textContent = 'قريب جدًا! 🍳';
      $('resSub').textContent = 'كدّست ' + res.stacked + '/' + res.targetStack + ' فطائر — جرّب جولة سريعة أخرى!';
      $('resStars').textContent = '☆☆☆';
    }

    var hasNext = res.mode === 'order' && res.won && res.order < PF.ORDERS.length;
    $('btnNextOrder').hidden = !hasNext;
    $('btnAgain').classList.toggle('good', !hasNext);

    $('resScore').textContent = Kit.fmt(res.score);
    $('resStack').textContent = String(res.stacked);
    $('resMult').textContent = '×' + res.bestMult;
    $('resCoins').textContent = '+' + Kit.fmt(res.coins);
    $('resWallet').textContent = Kit.fmt(save.coins);

    var nextPan = null;
    for (var i = 0; i < PF.PANS.length; i++) {
      if (save.pans.indexOf(i) === -1) { nextPan = PF.PANS[i]; break; }
    }
    var progWrap = $('resNextPan');
    if (nextPan) {
      progWrap.hidden = false;
      var pct = Math.min(100, Math.round((save.coins / nextPan.cost) * 100));
      var need = Math.max(0, nextPan.cost - save.coins);
      $('resNextLabel').textContent = need === 0
        ? ('جاهز لفتح ' + nextPan.icon + ' ' + nextPan.name + '!')
        : ('ينقصك ' + need + ' 🪙 لـ ' + nextPan.icon + ' ' + nextPan.name);
      $('resNextFill').style.width = pct + '%';
    } else {
      progWrap.hidden = true;
    }

    setScreen('result');
    syncHud();
    if (J) {
      if (res.won || res.mode === 'endless') {
        J.levelUp();
        if (res.stars >= 3) J.star(3);
      } else {
        J.fail();
      }
    }
  }

  function renderLevels() {
    var grid = $('levelsGrid');
    grid.innerHTML = '';
    for (var i = 1; i <= PF.ORDERS.length; i++) {
      (function (ordNum) {
        var unlocked = ordNum <= save.unlockedOrder;
        var st = save.stars[ordNum - 1] || 0;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lvl-btn' + (activeMode === 'order' && ordNum === activeOrder ? ' current' : '');
        btn.disabled = !unlocked;
        btn.title = PF.ORDERS[ordNum - 1].name;
        btn.innerHTML =
          '<span class="lvl-num" dir="ltr">' + (unlocked ? ordNum : '🔒') + '</span>' +
          '<span class="lvl-stars" dir="ltr">' + (unlocked ? starsText(st, 3) : '') + '</span>';
        btn.addEventListener('click', function (e) {
          if (e.detail > 0) btn.blur();
          startRound({ mode: 'order', order: ordNum, sound: true });
        });
        grid.appendChild(btn);
      })(i);
    }
  }

  function renderShop() {
    $('shopCoins').textContent = Kit.fmt(save.coins);
    var grid = $('shopGrid');
    grid.innerHTML = '';
    for (var i = 0; i < PF.PANS.length; i++) {
      (function (idx) {
        var p = PF.PANS[idx];
        var owned = save.pans.indexOf(idx) !== -1;
        var active = save.pan === idx;
        var canBuy = !owned && save.coins >= p.cost;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'pan-card' + (active ? ' active' : '') + (canBuy ? ' afford' : '');
        card.setAttribute('data-pan', String(idx));
        card.innerHTML =
          '<span class="pan-ico">' + p.icon + '</span>' +
          '<span class="pan-name">' + p.name + '</span>' +
          '<span class="pan-tag" dir="ltr">' + (active ? '✓' : (owned ? 'اختر' : ('🪙 ' + p.cost))) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = PF.buyItem(save, idx);
          if (res === 'buy' || res === 'equip') {
            if (world) world.panIdx = save.pan;
            persist();
            syncHud();
            if (J) { if (res === 'buy') J.chime(2); else J.select(); }
            renderShop();
          } else if (J) {
            J.error();
          }
        });
        grid.appendChild(card);
      })(i);
    }
  }

  function handleEvents(evs) {
    if (screen !== 'play') return; // Strict Zero-BGM guard
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'roundStart') {
        ensureRoundStarted();
      } else if (e.type === 'flip') {
        if (J) J.jump(e.mode === 'hop' ? 0.45 : 0.85);
        if (e.mode !== 'hop') {
          shake.add(5);
          particles.burst(e.x, e.y, { count: 14, speed: 250, colors: ['#ffe14f', '#ff9f1c', '#fff'], size: 7, life: 0.4, gravity: 280 });
          addPopup(e.x, e.y - 36, 'شراب ×' + e.mult + '! 🍁', '#ffe14f', 30);
        }
      } else if (e.type === 'ring') {
        Kit.track.hit();
        if (J) J.chime(2);
        shake.add(6);
        particles.burst(e.x, e.y, { count: 18, speed: 270, colors: ['#ffd23f', '#ff8a24', '#fff'], size: 8, life: 0.46, gravity: 220 });
        addPopup(e.x, e.y - 26, 'شراب ذهبي ×' + e.mult + '! 🍁', '#ffd23f', 30);
      } else if (e.type === 'fever') {
        if (J) J.chime(3);
        shake.add(10);
        addPopup(PF.W * 0.5, 220, 'حماس الشيف 🔥 ×2!', '#ffe14f', 40);
      } else if (e.type === 'catch') {
        Kit.track.hit();
        if (J) {
          J.land(0.5);
          if (e.golden || e.mult >= 2) J.streak(Math.min(10, e.stacked));
        }
        shake.add(e.golden ? 6 : 3);
        particles.burst(e.x, e.y + world.camY, {
          count: e.golden ? 18 : 11, speed: 220,
          colors: e.kind === 'berry' ? ['#ff3b5c', '#ff9ebb', '#fff'] : ['#ffe14f', '#d96b1f', '#fff'],
          size: 7, life: 0.4, gravity: 280
        });
        if (e.sticky) {
          addPopup(e.x, e.y + world.camY - 34, 'لصقة عسل! 🍯 +' + e.pts, '#ffd23f', 26);
        } else if (e.golden || e.stacked % 3 === 0) {
          addPopup(e.x, e.y + world.camY - 34, CATCH_WORDS[e.stacked % CATCH_WORDS.length] + ' +' + e.pts, '#5effa8', 26);
        }
      } else if (e.type === 'bonusTime') {
        if (J) J.levelUp();
        addPopup(e.x, e.y + world.camY - 30, '+10 ثوانٍ! ⏱', '#78f0ff', 32);
      } else if (e.type === 'towerComplete') {
        Kit.hitstop(0.055);
        shake.add(12);
        if (J) J.chime(3);
        addPopup(PF.W * 0.5, 250, 'برج 10 فطائر مكتمل! 👑🥞', '#5effa8', 38);
        particles.burst(e.x, e.y + world.camY, {
          count: 36, speed: 390,
          colors: ['#ffd23f', '#ff5964', '#3ddc84', '#48e5ff', '#fff'],
          size: 9, life: 0.78, gravity: 300
        });
      } else if (e.type === 'miss') {
        Kit.track.miss();
        if (J) J.pop(0.5);
        particles.burst(e.x, PF.COUNTER_Y - 10, { count: 10, speed: 200, colors: ['#f2b154', '#fff5d6'], size: 6, life: 0.35, gravity: 280 });
      } else if (e.type === 'roundEnd') {
        showResult(e.result);
      }
    }
  }

  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;

    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) {
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'shop' || screen === 'levels') { e.preventDefault(); setScreen(modalReturn); return; }
    }

    if (screen === 'result') {
      if (!e.repeat && resultLock <= 0 && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        e.preventDefault();
        if (world.mode === 'order' && world.won && world.order < PF.ORDERS.length) {
          startRound({ mode: 'order', order: world.order + 1, sound: true });
        } else {
          startRound({ mode: activeMode, order: activeOrder, sound: true });
        }
      }
      return;
    }

    if (screen === 'play') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        heldMove.left = true;
        mouseTargetX = null;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        heldMove.right = true;
        mouseTargetX = null;
      } else if (!e.repeat && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW' || e.code === 'Enter')) {
        e.preventDefault();
        flipQueued = true;
      } else if (!e.repeat && e.code === 'KeyR') {
        e.preventDefault();
        startRound({ mode: activeMode, order: activeOrder, sound: true });
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') heldMove.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') heldMove.right = false;
  });

  // Mouse X movement & Tap-to-Flip (strictly inside kitchen so top-left (3,3) unlock click stays silent!)
  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inKitchen(pt)) return;
    if (lastPtr.x === lastPtr.x && Math.hypot(pt.x - lastPtr.x, pt.y - lastPtr.y) < 4) return;
    lastPtr.x = pt.x; lastPtr.y = pt.y;
    mouseTargetX = pt.x;
    mouseMoved = true;
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inKitchen(pt)) return;
    mouseTargetX = pt.x;
    flipQueued = true;
  });

  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }

  bindBtn('btnLevels', function () { modalReturn = 'play'; clearInputs(); if (J) J.select(); setScreen('levels'); });
  bindBtn('btnPauseLevels', function () { modalReturn = 'pause'; if (J) J.select(); setScreen('levels'); });
  bindBtn('btnResLevels', function () { modalReturn = 'result'; if (J) J.select(); setScreen('levels'); });
  bindBtn('btnLevelsBack', function () { if (J) J.back(); setScreen(modalReturn); });
  bindBtn('btnLevelsEndless', function () { startRound({ mode: 'endless', sound: true }); });
  bindBtn('btnEndless', function () {
    var nextMode = activeMode === 'endless' ? 'order' : 'endless';
    startRound({ mode: nextMode, order: activeOrder, sound: true });
  });
  bindBtn('btnShop', function () { modalReturn = 'play'; clearInputs(); if (J) J.select(); setScreen('shop'); });
  bindBtn('btnPauseShop', function () { modalReturn = 'pause'; if (J) J.select(); setScreen('shop'); });
  bindBtn('btnResShop', function () { modalReturn = 'result'; if (J) J.select(); setScreen('shop'); });
  bindBtn('btnShopBack', function () { if (J) J.back(); setScreen(modalReturn); });
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { if (J) J.select(); resumeGame(); });
  bindBtn('btnRestart', function () { startRound({ mode: activeMode, order: activeOrder, sound: true }); });
  bindBtn('btnNextOrder', function () { startRound({ mode: 'order', order: Math.min(PF.ORDERS.length, world.order + 1), sound: true }); });
  bindBtn('btnAgain', function () { startRound({ mode: activeMode, order: activeOrder, sound: true }); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: clearInputs
  });

  function update(dt) {
    if (screen === 'pause' || screen === 'levels' || screen === 'shop') return;
    if (screen === 'result') {
      resultLock = Math.max(0, resultLock - dt);
      particles.update(dt);
      return;
    }
    if (screen === 'play' && Kit.hitstop.active()) {
      Kit.hitstop.tick(dt);
      shake.update(dt);
      return;
    }

    shake.update(dt);
    particles.update(dt);
    for (var i = popups.length - 1; i >= 0; i--) {
      popups[i].life -= dt;
      popups[i].y -= 44 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    var inp = { moveDir: 0, flip: false };
    if (screen === 'play') {
      var goL = heldMove.left || Kit.keys.down('ArrowLeft') || Kit.keys.down('KeyA');
      var goR = heldMove.right || Kit.keys.down('ArrowRight') || Kit.keys.down('KeyD');
      if (goL && !goR) inp.moveDir = -1;
      else if (goR && !goL) inp.moveDir = 1;
      else if (mouseTargetX != null) {
        inp.targetX = mouseTargetX;
        inp.mouseMoved = mouseMoved;
        mouseMoved = false;
      }
      if (flipQueued) {
        inp.flip = true;
        flipQueued = false;
      }
    }

    var evs = PF.step(world, dt, inp);
    if (screen === 'play') {
      handleEvents(evs);
      syncHud();
    }
    Kit.keys.endFrame();
  }

  function render() {
    if ((screen === 'pause' || screen === 'levels' || screen === 'shop') && !dirtyRender) return;
    dirtyRender = false;
    PF.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups }, screen);
  }

  canvas.addEventListener('contextrestored', function () { PF.art.clearCache(); view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });

  // Zero-title live sunny kitchen boot!
  startRound({ mode: 'order', order: activeOrder, waitStart: true, seed: 2026 });
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return PF.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    get roundOpen() { return roundOpen; },
    start: function (opts) { startRound(opts); },
    restart: function () { startRound({ mode: activeMode, order: activeOrder }); },
    pause: pauseGame,
    resume: resumeGame,
    step: function (n) {
      var k = n || 1;
      for (var i = 0; i < k; i++) update(1 / 60);
      dirtyRender = true;
      render();
    },
    point: function (lx, ly) {
      var r = canvas.getBoundingClientRect();
      return { x: r.left + lx * view.scale, y: r.top + ly * view.scale };
    }
  };

  Kit.ready();
})();

/* Pancake Flip (فطائر السماء) — Game Controller, Kit Integration, HUD, Pan Shop & Input. */
(function () {
  'use strict';
  var Kit = window.Kit, PF = window.PF, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, PF.W, PF.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('pancake-flip');
  var dda = Kit.dda('pancake-flip', { id: 'main', start: 0.3, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.4 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = PF.loadSave(store.get('save1', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    var ok = store.set('save1', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'title'; // 'title' | 'play' | 'pause' | 'result' | 'shop'
  var selectedOrder = save.currentOrder;
  var world = PF.create({ demo: true, order: selectedOrder, pan: save.pan, seed: 2026 });
  var popups = [];
  var idleSec = 0;
  var titleIdle = 0;
  var bannerT = 0;
  var resultLock = 0;
  var roundOpen = false;
  var roundSeed = 100;

  var keyHeld = false;
  var pointerHeld = false;
  var pressQueued = false;
  var releaseQueued = false;

  var SWEET_WORDS = ['قلبة مثالية! ⭐', 'مذهل! ✨', 'شيف ماهر! 🥞', 'رائع! 🔥'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffe14f', size: size || 30, life: 0.85, max: 0.85 });
    if (popups.length > 10) popups.shift();
  }

  function resetHeldInputs() {
    keyHeld = false;
    pointerHeld = false;
    pressQueued = false;
    releaseQueued = false;
    Kit.keys.reset();
  }

  var dirtyRender = true;
  function setScreen(next) {
    screen = next;
    dirtyRender = true;
    $('scrTitle').hidden = next !== 'title';
    $('hud').hidden = next !== 'play' && next !== 'pause';
    $('btnPause').hidden = next !== 'play' && next !== 'pause';
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrShop').hidden = next !== 'shop';
    if (next !== 'play') $('hudBanner').hidden = true;
    titleIdle = 0;
    $('titleCue').hidden = true;
    $('btnPlay').classList.remove('nudge');
    if (next === 'title') syncTitle();
    if (next === 'shop') renderShop();
  }

  function syncTitle() {
    selectedOrder = Kit.clamp(selectedOrder, 1, save.unlockedOrder);
    var ord = PF.orderById(selectedOrder);
    $('titleCoins').textContent = Kit.fmt(save.coins);
    $('titleBest').textContent = Kit.fmt(save.bestScore);
    $('titleOrders').textContent = save.unlockedOrder + '/' + PF.ORDERS.length;
    $('titlePanIco').textContent = PF.PANS[save.pan].icon;
    $('titleOrderNum').textContent = 'الطلبية ' + ord.id;
    $('titleOrderName').textContent = ord.name;
    $('btnOrderPrev').disabled = selectedOrder <= 1;
    $('btnOrderNext').disabled = selectedOrder >= save.unlockedOrder;
  }

  var hudEl = {
    mode: $('hudMode'), stack: $('hudStack'), score: $('hudScore'),
    coins: $('hudCoins'), lives: $('hudLives'), fever: $('hudFever')
  };
  var hudPrev = { modeKey: null, stackKey: null, score: null, coins: null, lives: null, feverHidden: null };
  function syncHud() {
    var modeKey = world.mode === 'endless' ? 'e' : ('o:' + world.order);
    if (hudPrev.modeKey !== modeKey) {
      hudPrev.modeKey = modeKey;
      hudEl.mode.textContent = world.mode === 'endless' ? 'برج الفطائر' : ('الطلبية ' + world.order);
    }
    var stackKey = world.mode === 'endless' ? String(world.stacked) : (world.stacked + '/' + world.targetStack);
    if (hudPrev.stackKey !== stackKey) {
      hudPrev.stackKey = stackKey;
      hudEl.stack.textContent = stackKey;
    }
    if (hudPrev.score !== world.score) { hudPrev.score = world.score; hudEl.score.textContent = Kit.fmt(world.score); }
    if (hudPrev.coins !== world.coins) { hudPrev.coins = world.coins; hudEl.coins.textContent = Kit.fmt(world.coins); }
    if (hudPrev.lives !== world.lives) {
      hudPrev.lives = world.lives;
      var sp = '';
      for (var i = 0; i < PF.MAX_LIVES; i++) sp += i < world.lives ? '🥄' : '·';
      hudEl.lives.textContent = sp;
    }
    var fHidden = world.feverT <= 0;
    if (hudPrev.feverHidden !== fHidden) { hudPrev.feverHidden = fHidden; hudEl.fever.hidden = fHidden; }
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
    var orderNum = opts.order != null ? Kit.clamp(opts.order | 0, 1, PF.ORDERS.length) : selectedOrder;
    var seed = opts.seed != null ? opts.seed : (++roundSeed * 7919);

    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    resetHeldInputs();
    idleSec = 0;
    bannerT = 2.6;

    world = PF.create({
      mode: mode,
      order: orderNum,
      demo: false,
      dda: dda.level,
      pan: save.pan,
      seed: seed
    });

    closeRoundEarly();
    Kit.stats.round(mode === 'endless' ? 'endless' : ('L' + orderNum));
    roundOpen = true;

    setScreen('play');
    $('hudBanner').textContent = mode === 'endless'
      ? 'كوّن أعلى برج فطائر على طبق الدب الطاهي! ☁️🥞'
      : ('الطلبية ' + orderNum + ': ' + world.orderName + ' — اقلب إلى طبق الدب! 🐻');
    $('hudBanner').hidden = false;
    syncHud();
    if (J) J.select();
  }

  function goHome() {
    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    resetHeldInputs();
    world = PF.create({ demo: true, order: selectedOrder, pan: save.pan, seed: (++roundSeed * 3571) });
    setScreen('title');
  }

  function pauseGame() {
    if (screen !== 'play') return;
    resetHeldInputs();
    setScreen('pause');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    resetHeldInputs();
    setScreen('play');
    if (bannerT > 0) $('hudBanner').hidden = false;
  }

  function showResult(res) {
    if (roundOpen) {
      if (res.mode === 'endless') {
        Kit.stats.end('end', res.score);
        dda.result(Kit.clamp(res.stacked / 6, 0, 1));
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.score);
        var prog = res.won ? 1 : Kit.clamp(res.stacked / Math.max(1, res.targetStack) * 0.6, 0, 0.55);
        dda.result(prog);
      }
      roundOpen = false;
    }

    PF.applyResult(save, res);
    selectedOrder = save.currentOrder;
    persist();
    resultLock = 0.35;

    if (res.mode === 'endless') {
      $('resTitle').textContent = 'برج رائع! ☁️🥞';
      $('resSub').textContent = 'كدّست ' + res.stacked + ' فطيرة على طبق الدب الطاهي!';
      $('btnAgain').textContent = 'جولة جديدة ▶';
    } else if (res.won) {
      $('resTitle').textContent = 'طلبية جاهزة! 🥞';
      $('resSub').textContent = res.order >= PF.ORDERS.length
        ? 'أنهيت جميع طلبيات مطبخ السماء! أنت بطل الفطائر! 🏆'
        : ('أكملت طلبية «' + res.orderName + '» ببراعة!');
      $('btnAgain').textContent = res.order < PF.ORDERS.length ? 'الطلبية التالية ▶' : 'العب مجددًا ▶';
    } else {
      $('resTitle').textContent = 'قريب جدًا! 🍳';
      $('resSub').textContent = 'جرّب شحن المقلاة في المنطقة الخضراء الذهبية!';
      $('btnAgain').textContent = 'أعد المحاولة ▶';
    }

    $('resScore').textContent = Kit.fmt(res.score);
    $('resStack').textContent = String(res.stacked);
    $('resChain').textContent = String(res.bestChain);
    $('resCoins').textContent = '+' + Kit.fmt(res.coins);
    $('resWallet').textContent = Kit.fmt(save.coins);

    // Next-unlock pan progress bar on result card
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
    if (J) {
      if (res.won || res.mode === 'endless') J.levelUp();
      else J.fail();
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
        card.className = 'pan-card' + (active ? ' active' : '') + (owned ? ' owned' : '') + (canBuy ? ' afford' : '');
        card.setAttribute('data-pan', String(idx));
        card.innerHTML =
          '<span class="pan-ico">' + p.icon + '</span>' +
          '<span class="pan-name">' + p.name + '</span>' +
          '<span class="pan-tag" dir="ltr">' + (active ? '✓' : (owned ? 'اختر' : ('🪙 ' + p.cost))) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = PF.buyItem(save, idx);
          if (res === 'buy' || res === 'equip') {
            world.panIdx = save.pan;
            persist();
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
    if (screen !== 'play') return; // Strict Zero-BGM: zero audio outside active play!
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      var sy = e.alt != null ? PF.art.toScreenY(e.alt, world.camAlt) : PF.PAN_BASE_Y;
      if (e.type === 'sweetCue' || e.type === 'catchCue') {
        Kit.track.cue();
      } else if (e.type === 'chargeStart') {
        if (J) J.tap();
      } else if (e.type === 'flip') {
        if (J) {
          J.jump(e.power);
          if (e.sweet) J.streak(Math.min(10, e.streak + 1));
        }
        if (e.sweet) {
          Kit.track.hit();
          shake.add(7);
          addPopup(e.x, PF.PAN_BASE_Y - 76, SWEET_WORDS[e.streak % SWEET_WORDS.length], '#5effa8', 30);
        }
        particles.burst(e.x, PF.PAN_BASE_Y - 12, {
          count: e.sweet ? 18 : 9, speed: 260,
          colors: e.sweet ? ['#ffe14f', '#5effa8', '#fff'] : ['#fff5d6', '#ffd23f'],
          size: 7, life: 0.42, gravity: 320
        });
      } else if (e.type === 'fever') {
        if (J) J.chime(3);
        shake.add(11);
        addPopup(PF.W * 0.5, 220, 'حماس الشيف 🔥 ×2!', '#ffe14f', 42);
      } else if (e.type === 'tuck') {
        if (J) J.whoosh(0.75);
        particles.burst(e.x, sy, { count: 8, speed: 180, colors: ['#80e5ff', '#fff'], size: 6, life: 0.3, gravity: 120 });
      } else if (e.type === 'spin') {
        if (J) J.pop(0.35);
      } else if (e.type === 'honey') {
        Kit.track.hit();
        if (J) J.coin(2);
        addPopup(e.x, sy - 24, '\u200E+' + e.pts + ' 🍯', '#ffd23f', 26);
        particles.burst(e.x, sy, { count: 14, speed: 240, colors: ['#ffd23f', '#ff9f1c', '#fff'], size: 7, life: 0.42, gravity: 260 });
      } else if (e.type === 'berry') {
        Kit.track.hit();
        if (J) J.jump(0.9);
        shake.add(6);
        addPopup(e.x, sy - 26, 'اندفاع الفراولة! 🍓', '#ff7aa2', 28);
        particles.burst(e.x, sy, { count: 16, speed: 290, colors: ['#ff3b5c', '#ff9ebb', '#3ddc84', '#fff'], size: 8, life: 0.48, gravity: 220 });
      } else if (e.type === 'butter') {
        Kit.track.hit();
        if (J) J.chime(1);
        addPopup(e.x, sy - 24, 'دوران زبدي! 🧈', '#fff275', 26);
        particles.burst(e.x, sy, { count: 12, speed: 220, colors: ['#fff275', '#ffd23f', '#fff'], size: 7, life: 0.4, gravity: 240 });
      } else if (e.type === 'cream') {
        Kit.track.hit();
        if (J) J.pop(0.85);
        shake.add(5);
        addPopup(e.x, sy - 30, 'نطّة الكريمة! ☁️', '#fff', 27);
        particles.burst(e.x, sy, { count: 14, speed: 240, colors: ['#fff', '#ffe6f0', '#ff4d6d'], size: 8, life: 0.45, gravity: 260 });
      } else if (e.type === 'bearNudge') {
        if (J) J.pop(0.65);
        addPopup(e.x, sy - 44, 'لفّة إضافية! 🔄', '#ffd23f', 28);
      } else if (e.type === 'catch') {
        Kit.track.hit();
        if (J) J.land(0.5);
        shake.add(4);
        particles.burst(e.x, PF.PAN_BASE_Y, { count: 10, speed: 180, colors: ['#fff6d6', '#ffd23f'], size: 6, life: 0.34, gravity: 280 });
        if (e.chain >= 2) {
          addPopup(e.x, PF.PAN_BASE_Y - 68, 'سلسلة ×' + e.chain + '!', '#78f0ff', 28);
        }
      } else if (e.type === 'serve') {
        Kit.track.hit();
        Kit.hitstop(0.055);
        shake.add(12);
        if (J) J.chime(e.orderComplete ? 3 : 2);
        addPopup(e.x, sy - 46, e.orderComplete ? 'طلبية جاهزة! 🥞' : ('فطيرة في الطبق! \u200E+' + e.pts), '#5effa8', 36);
        particles.burst(e.x, sy, {
          count: 32, speed: 380,
          colors: ['#ffd23f', '#ff5964', '#3ddc84', '#48e5ff', '#fff'],
          size: 9, life: 0.78, gravity: 320
        });
      } else if (e.type === 'miss') {
        Kit.track.miss();
        shake.add(10);
        if (J) J.impact(0.75);
        addPopup(e.x, PF.PAN_BASE_Y - 56, e.lives > 0 ? 'إنقاذ المحمصة! 🍞' : 'انتهت الملاعق!', '#ff7e88', 30);
        particles.burst(e.x, PF.PAN_BASE_Y, { count: 16, speed: 260, colors: ['#f2b154', '#fff5d6', '#ff6b6b'], size: 7, life: 0.45, gravity: 320 });
      } else if (e.type === 'roundEnd') {
        showResult(e.result);
      }
    }
  }

  function isActionKey(code) {
    return code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || code === 'Enter';
  }

  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;

    if (!e.repeat && (e.code === 'Escape' || e.code === 'KeyP')) {
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'shop') { e.preventDefault(); setScreen('title'); return; }
    }

    if (screen === 'title') {
      if (!e.repeat && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startRound({ mode: 'order', order: selectedOrder });
      }
      return;
    }

    if (screen === 'result') {
      if (!e.repeat && resultLock <= 0 && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        e.preventDefault();
        if (world.mode === 'endless') startRound({ mode: 'endless' });
        else startRound({ mode: 'order', order: selectedOrder });
      }
      return;
    }

    if (screen === 'play') {
      if (!e.repeat && e.code === 'KeyR') {
        e.preventDefault();
        startRound({ mode: world.mode, order: world.order });
        return;
      }
      if (isActionKey(e.code)) {
        e.preventDefault();
        if (!e.repeat) {
          keyHeld = true;
          pressQueued = true;
          idleSec = 0;
        }
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (isActionKey(e.code)) {
      if (keyHeld && screen === 'play') releaseQueued = true;
      keyHeld = false;
    }
  });

  // Canvas pointer input ONLY during active 'play' — clicking title corner never starts game!
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play') return;
    pointerHeld = true;
    pressQueued = true;
    idleSec = 0;
  });

  function endPointer() {
    if (pointerHeld && screen === 'play') releaseQueued = true;
    pointerHeld = false;
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  // UI Buttons (always blur mouse clicks so Space/Enter never re-trigger focused buttons)
  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }

  bindBtn('btnPlay', function () { startRound({ mode: 'order', order: selectedOrder }); });
  bindBtn('btnEndless', function () { startRound({ mode: 'endless' }); });
  bindBtn('btnShop', function () { if (J) J.select(); setScreen('shop'); });
  bindBtn('btnShopBack', function () { if (J) J.back(); setScreen('title'); });
  bindBtn('btnOrderPrev', function () {
    if (selectedOrder > 1) { selectedOrder--; if (J) J.tap(); syncTitle(); }
  });
  bindBtn('btnOrderNext', function () {
    if (selectedOrder < save.unlockedOrder) { selectedOrder++; if (J) J.tap(); syncTitle(); }
  });
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { resumeGame(); });
  bindBtn('btnRestart', function () { startRound({ mode: world.mode, order: world.order }); });
  bindBtn('btnHome', function () { goHome(); });
  bindBtn('btnAgain', function () {
    if (world.mode === 'endless') startRound({ mode: 'endless' });
    else startRound({ mode: 'order', order: selectedOrder });
  });
  bindBtn('btnResShop', function () { if (J) J.select(); setScreen('shop'); });
  bindBtn('btnResHome', function () { goHome(); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: resetHeldInputs
  });

  function update(dt) {
    if (screen === 'pause') return;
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
      popups[i].y -= 48 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    var inp = { held: false, press: false, release: false };
    if (screen === 'title') {
      titleIdle += dt;
      if (titleIdle >= 2.0 && $('titleCue').hidden) {
        $('titleCue').hidden = false;
        $('btnPlay').classList.add('nudge');
      }
    } else if (screen === 'play') {
      idleSec += dt;
      if (bannerT > 0) {
        bannerT = Math.max(0, bannerT - dt);
        if (bannerT <= 0) $('hudBanner').hidden = true;
      }
      inp.held = keyHeld || pointerHeld;
      inp.press = pressQueued;
      inp.release = releaseQueued;
      pressQueued = false;
      releaseQueued = false;
    }

    var evs = PF.step(world, dt, inp);
    if (screen === 'play') {
      handleEvents(evs);
      syncHud();
    }
    Kit.keys.endFrame();
  }

  function render() {
    if (screen === 'pause' && !dirtyRender) return;
    dirtyRender = false;
    PF.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups, idleSec: idleSec }, screen);
  }

  canvas.addEventListener('contextrestored', function () { view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });

  setScreen('title');
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return PF.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    start: function (opts) { startRound(opts); },
    restart: function () { startRound({ mode: world.mode, order: world.order }); },
    pause: pauseGame,
    resume: resumeGame,
    home: goHome,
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

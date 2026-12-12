/* Crab Volley (طائرة السلطعون) — Zero-Title 1-Button Beach Bounce controller, 1P & 2P, Kit.dda. */
(function () {
  'use strict';
  var Kit = window.Kit, CV = window.CV, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, CV.W, CV.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('crab-volley');
  var dda = Kit.dda('crab-volley', { id: 'main', start: 0.12, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.6 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = CV.loadSave(store.get('save1', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    var ok = store.set('save1', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'play'; // 'play' | 'pause' | 'result' | 'shop'
  var duoMode = false;
  var world = null;
  var popups = [];
  var idleSec = 0;
  var resultLock = 0;
  var roundOpen = false;
  var tutStart = false, tutDone = false;
  var shopReturn = 'play';
  var matchSeed = 100;

  var p1ActionQueue = false, p2ActionQueue = false;
  var p1MoveTap = 0, p2MoveTap = 0;
  var mouseTargetX = null, mouseMoved = false;
  var lastPtr = { x: NaN, y: NaN };

  var PRAISE = ['سحق شاطئي! ⚡', 'يا سلام!', 'ممتاز!', 'بطل الشاطئ!', 'رائع! 🦀'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffe14f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 12) popups.shift();
  }

  function clearInputQueues() {
    p1ActionQueue = false; p2ActionQueue = false;
    p1MoveTap = 0; p2MoveTap = 0;
    mouseTargetX = null; mouseMoved = false;
    lastPtr.x = lastPtr.y = NaN;
  }

  function ensureRoundStarted() {
    if (roundOpen || !world) return;
    roundOpen = true;
    Kit.stats.round(world.duo ? 'duo' : 'solo');
    if (!tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
  }

  function closeRoundEarly() {
    if (roundOpen) { Kit.stats.end('quit'); roundOpen = false; }
  }

  var dirtyRender = true;
  function setScreen(next) {
    screen = next;
    dirtyRender = true;
    var showHud = next === 'play' || next === 'pause';
    $('hud').hidden = !showHud;
    $('btnPause').hidden = !showHud;
    $('hudTools').hidden = !showHud;
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrShop').hidden = next !== 'shop';
    if (next === 'shop') renderShop();
    if (next === 'play') { try { canvas.focus({ preventScroll: true }); } catch (e) {} }
  }

  var hudEl = {
    scLeft: $('scLeft'), scRight: $('scRight'), timer: $('hudTimer'),
    twist: $('hudTwist'), p1Tag: $('p1Tag'), p2Tag: $('p2Tag'),
    btnDuo: $('btnDuo'), btnPauseDuo: $('btnPauseDuo'), btnResDuo: $('btnResDuo'),
    shells: $('hudShells'), styleIco: $('hudStyleIco')
  };
  var hudPrev = { p0: null, p1: null, tStr: null, urgent: null, twKey: null, twOut: null, tagKey: null, duo: null, shells: null, style: null };
  function syncHud() {
    if (!world) return;
    if (hudPrev.p0 !== world.points[0]) { hudPrev.p0 = world.points[0]; hudEl.scLeft.textContent = String(world.points[0]); }
    if (hudPrev.p1 !== world.points[1]) { hudPrev.p1 = world.points[1]; hudEl.scRight.textContent = String(world.points[1]); }
    var tStr = world.suddenDeath ? '⚡' : String(Math.ceil(world.timeLeft));
    if (hudPrev.tStr !== tStr) { hudPrev.tStr = tStr; hudEl.timer.textContent = tStr; }
    var urgent = !world.suddenDeath && world.timeLeft <= 10;
    if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.timer.classList.toggle('urgent', urgent); }
    var tw = CV.twistById(world.twist);
    var twKey = world.suddenDeath ? 'sd' : world.twist;
    if (hudPrev.twKey !== twKey) {
      hudPrev.twKey = twKey;
      hudEl.twist.textContent = world.suddenDeath ? 'النقطة الذهبية! ⚡' : tw.name;
      hudEl.twist.style.borderColor = tw.color;
    }
    var twOut = !world.suddenDeath && !tw.twist && (world.phase === 'ready' || world.time > 2.4);
    if (hudPrev.twOut !== twOut) { hudPrev.twOut = twOut; hudEl.twist.classList.toggle('out', twOut); }
    var tagKey = world.duo ? 'duo' : world.rival.name;
    if (hudPrev.tagKey !== tagKey) {
      hudPrev.tagKey = tagKey;
      hudEl.p1Tag.textContent = world.duo ? 'اللاعب 1' : 'أنت';
      hudEl.p2Tag.textContent = world.duo ? 'اللاعب 2' : world.rival.name;
    }
    var isDuo = !!world.duo;
    if (hudPrev.duo !== isDuo) {
      hudPrev.duo = isDuo;
      hudEl.btnDuo.setAttribute('aria-pressed', String(isDuo));
      hudEl.btnDuo.textContent = isDuo ? '👤 لاعب 1' : '👥 لاعبان';
      hudEl.btnPauseDuo.textContent = isDuo ? '👤 وضع لاعب 1' : '👥 وضع لاعبين';
      hudEl.btnResDuo.textContent = isDuo ? '👤 لعب فردي' : '👥 تحدي لاعبين';
    }
    if (hudPrev.shells !== save.shells) { hudPrev.shells = save.shells; hudEl.shells.textContent = Kit.fmt(save.shells); }
    if (hudPrev.style !== save.style) { hudPrev.style = save.style; hudEl.styleIco.textContent = CV.SHOP_ITEMS[save.style].icon; }
  }

  function startMatch(opts) {
    opts = opts || {};
    if (opts.duo != null) duoMode = !!opts.duo;
    var seed = opts.seed != null ? opts.seed : (++matchSeed * 7919);
    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    clearInputQueues();
    idleSec = 0;
    world = CV.create({
      duo: duoMode,
      demo: false,
      dda: duoMode ? 0.5 : dda.level,
      style: save.style,
      seed: seed,
      winPoints: opts.winPoints || CV.WIN_POINTS,
      twist: opts.twist || 'normal',
      waitStart: opts.waitStart !== false
    });
    if (!tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
    if (opts.immediateRound) ensureRoundStarted();
    setScreen('play');
    syncHud();
  }

  function pauseGame() { if (screen === 'play') setScreen('pause'); }
  function resumeGame() {
    if (screen !== 'pause') return;
    Kit.keys.reset();
    clearInputQueues();
    setScreen('play');
  }

  function showResult(res) {
    if (roundOpen) {
      if (res.duo) {
        Kit.stats.end('end');
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.score);
        var margin = (res.points[0] - res.points[1]) / Math.max(1, world.winPoints);
        dda.result(Kit.clamp(0.5 + margin * 0.5, 0, 1));
      }
      roundOpen = false;
    }
    CV.applyResult(save, res);
    persist();
    syncHud();
    resultLock = 0.35;

    if (res.duo) {
      $('resTitle').textContent = res.winner === 0 ? 'فاز اللاعب 1! 🏆' : 'فاز اللاعب 2! 🏆';
      $('resSub').textContent = 'مباراة شاطئية حماسية!';
    } else {
      $('resTitle').textContent = res.won ? 'فوز شاطئي رائع! 🏆' : 'قريب جدًا! 🦀';
      $('resSub').textContent = res.won
        ? ('تغلّبت على ' + res.rivalName + ' بضربات المخلب!')
        : ('جولة أخرى وستتغلّب على ' + res.rivalName + '!');
    }
    $('resScoreLeft').textContent = String(res.points[0]);
    $('resScoreRight').textContent = String(res.points[1]);
    $('resShells').textContent = '+' + Kit.fmt(res.duo ? 15 : res.shells);
    $('resWallet').textContent = Kit.fmt(save.shells);

    var nextItem = null;
    for (var i = 0; i < CV.SHOP_ITEMS.length; i++) {
      if (save.items.indexOf(i) === -1) { nextItem = CV.SHOP_ITEMS[i]; break; }
    }
    var progWrap = $('resNextItem');
    if (nextItem) {
      progWrap.hidden = false;
      var pct = Math.min(100, Math.round((save.shells / nextItem.cost) * 100));
      var need = Math.max(0, nextItem.cost - save.shells);
      $('resNextLabel').textContent = need === 0
        ? ('جاهز لفتح ' + nextItem.icon + ' ' + nextItem.name + '!')
        : ('ينقصك ' + need + ' 🐚 لـ ' + nextItem.icon + ' ' + nextItem.name);
      $('resNextFill').style.width = pct + '%';
    } else progWrap.hidden = true;

    setScreen('result');
    if (J) { if (res.won || res.duo) J.levelUp(); else J.fail(); }
  }

  function renderShop() {
    $('shopShells').textContent = Kit.fmt(save.shells);
    var grid = $('shopGrid');
    grid.innerHTML = '';
    for (var i = 0; i < CV.SHOP_ITEMS.length; i++) {
      (function (idx) {
        var it = CV.SHOP_ITEMS[idx];
        var owned = save.items.indexOf(idx) !== -1;
        var active = save.style === idx;
        var canBuy = !owned && save.shells >= it.cost;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'shop-card' + (active ? ' active' : '') + (owned ? ' owned' : '') + (canBuy ? ' afford' : '');
        card.setAttribute('data-item', String(idx));
        card.innerHTML =
          '<span class="shop-ico">' + it.icon + '</span>' +
          '<span class="shop-name">' + it.name + '</span>' +
          '<span class="shop-tag" dir="ltr">' + (active ? '✓' : (owned ? 'اختر' : ('🐚 ' + it.cost))) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = CV.buyItem(save, idx);
          if (res === 'buy' || res === 'equip') {
            if (world) { world.crabs[0].style = save.style; world.p1Style = save.style; }
            persist(); syncHud();
            if (J) { if (res === 'buy') J.chime(2); else J.select(); }
            renderShop();
          } else if (J) J.error();
        });
        grid.appendChild(card);
      })(i);
    }
  }

  function handleEvents(evs) {
    if (screen !== 'play') return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'cue') Kit.track.cue();
      else if (e.type === 'jump') {
        if (J) J.jump(0.55);
        particles.burst(e.x, e.y, { count: 7, speed: 140, colors: ['#ffe49e', '#fff9db'], size: 6, life: 0.30, gravity: 280 });
      } else if (e.type === 'land') { if (J) J.land(0.32); }
      else if (e.type === 'claw') { if (J) J.whoosh(e.air ? 0.8 : 0.6); }
      else if (e.type === 'hit') {
        if (J) { J.pop(0.55); if (e.rally >= 3) J.streak(Math.min(10, e.rally)); }
        if (e.side === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 9, speed: 210, colors: ['#fff', '#7ee8fa', '#ffd23f'], size: 6, life: 0.32, gravity: 240 });
      } else if (e.type === 'spike') {
        Kit.hitstop(0.04); shake.add(10 * e.power);
        if (J) { J.impact(e.power); if (e.rally >= 2) J.streak(Math.min(10, e.rally)); }
        if (e.side === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 18, speed: 340, colors: e.golden ? ['#fff9a6', '#ffd23f', '#ff9f1c'] : ['#fff', '#45d4ff', '#ffd23f', '#ff5964'], size: 8, life: 0.48, gravity: 340 });
        addPopup(e.x, e.y - 36, e.golden ? 'لؤلؤة ذهبية! ⭐' : PRAISE[e.rally % PRAISE.length], '#ffe14f', 28);
      } else if (e.type === 'net' || e.type === 'wall') { if (J) J.tap(); }
      else if (e.type === 'point') {
        Kit.hitstop(0.05); shake.add(13);
        if (e.scorer === 0) { Kit.track.hit(); if (J) J.chime(e.val > 1 ? 3 : 2); }
        else { if (!world.duo) Kit.track.miss(); if (J) J.impact(0.75); }
        particles.burst(e.x, e.y - 8, { count: 28, speed: 380, colors: ['#ffd23f', '#ff5964', '#00b4d8', '#3ddc84', '#fff'], size: 9, life: 0.78, gravity: 360 });
        syncHud();
      } else if (e.type === 'serve') { if (J) J.countdown(0); syncHud(); }
      else if (e.type === 'suddenDeath') { if (J) J.chime(3); addPopup(CV.W * 0.5, 220, 'النقطة الذهبية! ⚡', '#ffe14f', 40); syncHud(); }
      else if (e.type === 'matchEnd') showResult(e.result);
    }
  }

  function inCourt(pt) {
    return pt.y >= 88 && pt.y <= CV.H && pt.x >= 40 && pt.x <= CV.W - 40;
  }

  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'shop') { e.preventDefault(); setScreen(shopReturn); return; }
    }
    if (screen === 'result') {
      if (resultLock <= 0 && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        e.preventDefault(); startMatch({ duo: duoMode });
      }
      return;
    }
    if (screen === 'play') {
      if (e.code === 'KeyR') { e.preventDefault(); startMatch({ duo: duoMode }); return; }
      if (e.code === 'KeyA' || (!world.duo && e.code === 'ArrowLeft')) {
        e.preventDefault(); p1MoveTap = -1; mouseTargetX = null; idleSec = 0; ensureRoundStarted();
      } else if (e.code === 'KeyD' || (!world.duo && e.code === 'ArrowRight')) {
        e.preventDefault(); p1MoveTap = 1; mouseTargetX = null; idleSec = 0; ensureRoundStarted();
      } else if (e.code === 'KeyW' || e.code === 'Space' || e.code === 'KeyS' || (!world.duo && (e.code === 'ArrowUp' || e.code === 'ArrowDown'))) {
        e.preventDefault(); p1ActionQueue = true; idleSec = 0; ensureRoundStarted();
      } else if (world.duo) {
        if (e.code === 'ArrowLeft') { e.preventDefault(); p2MoveTap = -1; idleSec = 0; ensureRoundStarted(); }
        else if (e.code === 'ArrowRight') { e.preventDefault(); p2MoveTap = 1; idleSec = 0; ensureRoundStarted(); }
        else if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'Enter') { e.preventDefault(); p2ActionQueue = true; idleSec = 0; ensureRoundStarted(); }
      }
    }
  });

  // Mouse X movement & 1-Button Click Jump-Spike (strictly inside court so top-left unlock clicks stay silent!)
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play' || !world) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inCourt(pt)) return;
    if (world.duo) {
      if (pt.x < CV.NET_X) p1ActionQueue = true;
      else p2ActionQueue = true;
    } else {
      mouseTargetX = pt.x;
      p1ActionQueue = true;
    }
    idleSec = 0;
    ensureRoundStarted();
  });

  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || !world || world.duo) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inCourt(pt)) return;
    if (lastPtr.x === lastPtr.x && Math.hypot(pt.x - lastPtr.x, pt.y - lastPtr.y) < 4) return;
    lastPtr.x = pt.x; lastPtr.y = pt.y;
    mouseTargetX = pt.x;
    mouseMoved = true;
    idleSec = 0;
    ensureRoundStarted();
  });

  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) { if (e.detail > 0) el.blur(); fn(); });
  }
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { if (J) J.select(); resumeGame(); });
  bindBtn('btnRestart', function () { if (J) J.select(); startMatch({ duo: duoMode }); });
  bindBtn('btnDuo', function () { duoMode = !duoMode; if (J) J.toggle(duoMode); startMatch({ duo: duoMode }); });
  bindBtn('btnPauseDuo', function () { duoMode = !duoMode; if (J) J.toggle(duoMode); startMatch({ duo: duoMode }); });
  bindBtn('btnResDuo', function () { duoMode = !duoMode; if (J) J.toggle(duoMode); startMatch({ duo: duoMode }); });
  bindBtn('btnAgain', function () { if (J) J.select(); startMatch({ duo: duoMode }); });
  bindBtn('btnShop', function () { shopReturn = 'play'; if (J) J.select(); setScreen('shop'); });
  bindBtn('btnResShop', function () { shopReturn = 'result'; if (J) J.select(); setScreen('shop'); });
  bindBtn('btnShopBack', function () { if (J) J.back(); setScreen(shopReturn); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: function () { clearInputQueues(); }
  });

  function update(dt) {
    if (screen === 'pause' || screen === 'shop') return;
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
      popups[i].life -= dt; popups[i].y -= 48 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    var inp = {};
    if (screen === 'play') {
      idleSec += dt;
      var p1Left = Kit.keys.down('KeyA') || (!world.duo && Kit.keys.down('ArrowLeft'));
      var p1Right = Kit.keys.down('KeyD') || (!world.duo && Kit.keys.down('ArrowRight'));
      var p1Move = (p1Right ? 1 : 0) - (p1Left ? 1 : 0);
      if (p1Move === 0 && p1MoveTap !== 0) p1Move = p1MoveTap;
      if (p1Move !== 0) { mouseTargetX = null; idleSec = 0; }

      var p1Act = Kit.keys.down('KeyW') || Kit.keys.down('Space') || Kit.keys.down('KeyS') || (!world.duo && (Kit.keys.down('ArrowUp') || Kit.keys.down('ArrowDown')));
      inp.p1Move = p1Move;
      inp.p1TargetX = !world.duo ? mouseTargetX : null;
      inp.p1MouseMoved = !world.duo && mouseMoved;
      inp.p1Jump = p1Act;
      inp.p1JumpPress = p1ActionQueue;
      inp.p1Spike = p1Act;
      inp.p1SpikePress = p1ActionQueue;

      if (world.duo) {
        var p2Move = (Kit.keys.down('ArrowRight') ? 1 : 0) - (Kit.keys.down('ArrowLeft') ? 1 : 0);
        if (p2Move === 0 && p2MoveTap !== 0) p2Move = p2MoveTap;
        var p2Act = Kit.keys.down('ArrowUp') || Kit.keys.down('ArrowDown') || Kit.keys.down('Enter');
        inp.p2Move = p2Move;
        inp.p2Jump = p2Act;
        inp.p2JumpPress = p2ActionQueue;
        inp.p2Spike = p2Act;
        inp.p2SpikePress = p2ActionQueue;
      }

      if (world.phase === 'ready' && (p1Move !== 0 || p1ActionQueue || inp.p1MouseMoved || (world.duo && (inp.p2Move !== 0 || p2ActionQueue)))) {
        ensureRoundStarted();
      }
      p1ActionQueue = p2ActionQueue = false;
      p1MoveTap = p2MoveTap = 0;
      mouseMoved = false;
    }

    var evs = CV.step(world, dt, inp);
    if (screen === 'play') {
      handleEvents(evs);
      syncHud();
    }
    Kit.keys.endFrame();
  }

  function render() {
    if ((screen === 'pause' || screen === 'shop') && !dirtyRender) return;
    dirtyRender = false;
    CV.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups, idleSec: idleSec }, screen);
  }

  canvas.addEventListener('contextrestored', function () { view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });

  // Zero-Title Live Serve Boot!
  startMatch({ duo: false, waitStart: true, seed: 2026 });
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return CV.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    get roundOpen() { return roundOpen; },
    start: function (opts) { startMatch(opts); },
    restart: function () { startMatch({ duo: duoMode }); },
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

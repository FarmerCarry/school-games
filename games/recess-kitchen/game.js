/* Recess Kitchen — Snack Pong Slam! Controller, Kit integration, direct Mouse/Keyboard input, 1P & 2P. */
(function () {
  'use strict';
  var Kit = window.Kit, RK = window.RK, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, RK.W, RK.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('recess-kitchen');
  var dda = Kit.dda('recess-kitchen', { id: 'main', start: 0.28, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.4 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = RK.loadSave(store.get('save4', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    var ok = store.set('save4', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'play'; // 'play' | 'pause' | 'result' | 'hats'
  var duoMode = false;
  var roundCount = 0;
  var matchSeed = 2026;
  var world = null;
  var popups = [];
  var resultLock = 0;
  var roundOpen = false;
  var tutStart = false, tutDone = false;
  var hatsReturn = 'play';

  var mouseTargetX = null;
  var lastPtr = { x: NaN, y: NaN };
  var flipQueue = [false, false];
  var dirtyRender = true;

  var PRAISE = ['ضربة خارقة! 🔥', 'يا سلام! ⚡', 'ممتاز!', 'شيف بطل! 🍔', 'بوم! 💥'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffe14f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 10) popups.shift();
  }

  function resetHeld() {
    flipQueue[0] = flipQueue[1] = false;
    mouseTargetX = null;
    lastPtr.x = lastPtr.y = NaN;
    Kit.keys.reset();
  }

  function closeRoundEarly() {
    if (roundOpen) {
      Kit.stats.end('quit');
      roundOpen = false;
    }
  }

  function ensureRoundStarted() {
    if (roundOpen) return;
    roundOpen = true;
    Kit.stats.round(world.duo ? 'duo' : 'solo');
    if (!tutDone) {
      tutDone = true;
      Kit.stats.tutorial('done');
    }
  }

  function setScreen(next) {
    screen = next;
    dirtyRender = true;
    $('hud').hidden = next !== 'play' && next !== 'pause';
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrHats').hidden = next !== 'hats';
    if (next === 'hats') renderHats();
    if (next === 'play') {
      try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
  }

  var hudEl = {
    scLeft: $('scLeft'), scRight: $('scRight'), timer: $('hudTimer'),
    mod: $('hudMod'), p1Tag: $('p1Tag'), p2Tag: $('p2Tag'),
    p1Pips: $('p1Pips').children, p2Pips: $('p2Pips').children,
    btnMode: $('btnMode'), btnPauseMode: $('btnPauseMode'), btnResMode: $('btnResMode'),
    hatIco: $('hudHatIco'), coins: $('hudCoins')
  };
  var hudPrev = { g0: null, g1: null, tStr: null, urgent: null, modKey: null, modOut: null, duo: null, coins: null, hat: null };

  function syncHud() {
    if (!world) return;
    if (hudPrev.g0 !== world.goals[0]) {
      hudPrev.g0 = world.goals[0];
      hudEl.scLeft.textContent = String(world.goals[0]);
      for (var i = 0; i < hudEl.p1Pips.length; i++) hudEl.p1Pips[i].classList.toggle('on', i < world.goals[0]);
    }
    if (hudPrev.g1 !== world.goals[1]) {
      hudPrev.g1 = world.goals[1];
      hudEl.scRight.textContent = String(world.goals[1]);
      for (var j = 0; j < hudEl.p2Pips.length; j++) hudEl.p2Pips[j].classList.toggle('on', j < world.goals[1]);
    }
    var tStr = world.suddenDeath ? '⚡' : String(Math.ceil(world.timeLeft));
    if (hudPrev.tStr !== tStr) { hudPrev.tStr = tStr; hudEl.timer.textContent = tStr; }
    var urgent = !world.suddenDeath && world.timeLeft <= 8;
    if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.timer.classList.toggle('urgent', urgent); }
    var m = RK.modById(world.mod);
    var modKey = world.suddenDeath ? 'sd' : world.mod;
    if (hudPrev.modKey !== modKey) {
      hudPrev.modKey = modKey;
      hudEl.mod.textContent = world.suddenDeath ? 'الهدف الذهبي! ⚡' : m.name;
      hudEl.mod.style.borderColor = m.color;
    }
    var modOut = !world.suddenDeath && !m.chaos && world.time > 2.4;
    if (hudPrev.modOut !== modOut) { hudPrev.modOut = modOut; hudEl.mod.classList.toggle('out', modOut); }

    var isDuo = !!world.duo;
    if (hudPrev.duo !== isDuo) {
      hudPrev.duo = isDuo;
      hudEl.p1Tag.textContent = isDuo ? 'اللاعب 1' : 'أنت';
      hudEl.p2Tag.textContent = isDuo ? 'اللاعب 2' : 'الشيف الآلي';
      hudEl.btnMode.setAttribute('aria-pressed', String(isDuo));
      hudEl.btnMode.textContent = isDuo ? '👥 لاعبان ✓' : '👥 لاعبان';
      hudEl.btnPauseMode.textContent = isDuo ? '👤 التبديل للاعب واحد' : '👥 وضع لاعبين';
      hudEl.btnResMode.textContent = isDuo ? '👤 لعب فردي' : '👥 تحدي لاعبين';
    }
    if (hudPrev.coins !== save.coins) { hudPrev.coins = save.coins; hudEl.coins.textContent = Kit.fmt(save.coins); }
    if (hudPrev.hat !== save.hat) { hudPrev.hat = save.hat; hudEl.hatIco.textContent = RK.HATS[save.hat].icon; }
  }

  function startMatch(opts) {
    opts = opts || {};
    if (opts.duo != null) duoMode = !!opts.duo;
    var seed = opts.seed != null ? opts.seed : (++matchSeed * 7919);
    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    resetHeld();

    // Round 1 opens clean ('normal'); subsequent rounds roll a fun silly modifier automatically!
    var startMod = opts.mod;
    if (!startMod) {
      if (roundCount === 0) startMod = 'normal';
      else startMod = RK.ROULETTE_MODS[(roundCount - 1) % RK.ROULETTE_MODS.length].id;
    }
    roundCount++;

    world = RK.create({
      duo: duoMode,
      dda: duoMode ? 0.5 : dda.level,
      hat: save.hat,
      seed: seed,
      winGoals: opts.winGoals || RK.WIN_GOALS,
      mod: startMod,
      waitStart: opts.waitStart !== false
    });

    // Never log ghost rounds on idle load: Kit.stats.round() is deferred until first real player input!
    if (opts.immediateRound) ensureRoundStarted();
    if (!tutStart) {
      tutStart = true;
      Kit.stats.tutorial('start');
    }
    setScreen('play');
    syncHud();
  }

  function pauseGame() {
    if (screen !== 'play') return;
    setScreen('pause');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    resetHeld();
    setScreen('play');
  }

  function showResult(res) {
    if (roundOpen) {
      if (res.duo) {
        Kit.stats.end('end');
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.score);
        var margin = (res.goals[0] - res.goals[1]) / Math.max(1, world.winGoals);
        dda.result(Kit.clamp(0.5 + margin * 0.5, 0, 1));
      }
      roundOpen = false;
    }
    RK.applyResult(save, res);
    persist();
    syncHud();
    resultLock = 0.35;

    if (res.duo) {
      $('resTitle').textContent = res.winner === 0 ? 'فاز اللاعب 1! 🏆' : 'فاز اللاعب 2! 🏆';
      $('resSub').textContent = 'مباراة سريعة وحماسية!';
    } else {
      $('resTitle').textContent = res.won ? 'فوز رائع! 🏆' : 'قريب جدًا! 🔥';
      $('resSub').textContent = res.won ? 'أنت بطل طاولة الفسحة!' : 'جولة جديدة وستفوز أكيدًا!';
    }
    $('resScoreLeft').textContent = String(res.goals[0]);
    $('resScoreRight').textContent = String(res.goals[1]);
    $('resCoins').textContent = '+' + Kit.fmt(res.duo ? 15 : res.coins);
    $('resWallet').textContent = Kit.fmt(save.coins);

    var nextHat = null;
    for (var i = 0; i < RK.HATS.length; i++) {
      if (save.hats.indexOf(i) === -1) { nextHat = RK.HATS[i]; break; }
    }
    var progWrap = $('resNextHat');
    if (nextHat) {
      progWrap.hidden = false;
      var pct = Math.min(100, Math.round((save.coins / nextHat.cost) * 100));
      var need = Math.max(0, nextHat.cost - save.coins);
      $('resNextLabel').textContent = need === 0
        ? ('جاهز لفتح ' + nextHat.icon + ' ' + nextHat.name + '!')
        : ('ينقصك ' + need + ' 🪙 لـ ' + nextHat.icon + ' ' + nextHat.name);
      $('resNextFill').style.width = pct + '%';
    } else {
      progWrap.hidden = true;
    }

    setScreen('result');
    if (J) {
      if (res.won || res.duo) J.levelUp();
      else J.fail();
    }
  }

  function renderHats() {
    $('hatsCoins').textContent = Kit.fmt(save.coins);
    var grid = $('hatsGrid');
    grid.innerHTML = '';
    for (var i = 0; i < RK.HATS.length; i++) {
      (function (idx) {
        var h = RK.HATS[idx];
        var owned = save.hats.indexOf(idx) !== -1;
        var active = save.hat === idx;
        var canBuy = !owned && save.coins >= h.cost;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'hat-card' + (active ? ' active' : '') + (owned ? ' owned' : '') + (canBuy ? ' afford' : '');
        card.setAttribute('data-hat', String(idx));
        card.innerHTML =
          '<span class="hat-ico">' + h.icon + '</span>' +
          '<span class="hat-name">' + h.name + '</span>' +
          '<span class="hat-tag" dir="ltr">' + (active ? '✓' : (owned ? 'اختر' : ('🪙 ' + h.cost))) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = RK.buyHat(save, idx);
          if (res === 'buy' || res === 'equip') {
            if (world) { world.paddles[0].hat = save.hat; world.p1Hat = save.hat; }
            persist();
            syncHud();
            if (J) { if (res === 'buy') J.chime(2); else J.select(); }
            renderHats();
          } else if (J) {
            J.error();
          }
        });
        grid.appendChild(card);
      })(i);
    }
  }

  function handleEvents(evs) {
    if (screen !== 'play') return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'flip') {
        if (J) J.whoosh(0.65);
        particles.burst(e.x, e.y, { count: 7, speed: 180, colors: ['#ffe14f', '#fff'], size: 5, life: 0.25, gravity: 0 });
      } else if (e.type === 'hit') {
        shake.add(4);
        if (J) J.pop(0.65);
        if (e.side === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 10, speed: 220, colors: ['#fff', '#ffd23f', '#67cbff'], size: 6, life: 0.32, gravity: 0 });
      } else if (e.type === 'slam') {
        Kit.hitstop(0.045);
        shake.add(11);
        if (J) {
          J.impact(0.95);
          if (e.rally >= 2) J.streak(Math.min(10, e.rally));
        }
        if (e.side === 0) Kit.track.hit();
        particles.burst(e.x, e.y, {
          count: 20, speed: 360,
          colors: e.golden ? ['#fff9a6', '#ffd23f', '#ff9f1c'] : ['#ffd23f', '#ff5964', '#67cbff', '#fff'],
          size: 8, life: 0.48, gravity: 0
        });
        if (e.rally >= 2 || e.golden) {
          addPopup(e.x, e.y - 32, e.golden ? 'ذهبي! ⭐' : PRAISE[e.rally % PRAISE.length], '#ffe14f', 28);
        }
      } else if (e.type === 'wall') {
        if (J) J.tap();
        particles.burst(e.x, e.y, { count: 5, speed: 140, colors: ['#fff', '#ffd23f'], size: 4, life: 0.22, gravity: 0 });
      } else if (e.type === 'tray') {
        shake.add(6);
        if (J) J.jump(0.75);
        particles.burst(e.x, e.y, { count: 14, speed: 280, colors: ['#ff8a24', '#ffd23f', '#fff'], size: 7, life: 0.38, gravity: 0 });
      } else if (e.type === 'goal') {
        Kit.hitstop(0.055);
        shake.add(15);
        if (e.scorer === 0) {
          if (J) J.chime(e.points > 1 ? 3 : 2);
        } else {
          if (!world.duo) Kit.track.miss();
          if (J) J.impact(0.75);
        }
        particles.burst(e.x, e.y, {
          count: 34, speed: 420,
          colors: ['#ffd23f', '#ff5964', '#29a8ff', '#3ddc84', '#fff'],
          size: 10, life: 0.85, gravity: 240
        });
        syncHud();
      } else if (e.type === 'serve') {
        if (J) J.countdown(0);
        syncHud();
      } else if (e.type === 'suddenDeath') {
        if (J) J.chime(3);
        addPopup(RK.MID_X, RK.MID_Y - 40, 'الهدف الذهبي! ⚡', '#ffe14f', 40);
        syncHud();
      } else if (e.type === 'matchEnd') {
        showResult(e.result);
      }
    }
  }

  function inTable(pt) {
    return pt.x >= RK.TABLE_L - 24 && pt.x <= RK.TABLE_R + 24 && pt.y >= RK.TABLE_T - 12 && pt.y <= RK.TABLE_B + 24;
  }

  // Keyboard bindings
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'hats') { e.preventDefault(); setScreen(hatsReturn); return; }
    }

    if (screen === 'result') {
      if (resultLock <= 0 && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        e.preventDefault();
        if (J) J.select();
        startMatch({ duo: duoMode });
      }
      return;
    }

    if (screen === 'play') {
      if (e.code === 'KeyR') { e.preventDefault(); if (J) J.select(); startMatch({ duo: duoMode }); return; }
      // Any movement key disables mouse target until mouse moves again
      if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || e.code === 'KeyA' || e.code === 'KeyD') {
        e.preventDefault();
        mouseTargetX = null;
        ensureRoundStarted();
      }
      // P1 Flip-Shot (1P: Space / W / ArrowUp; 2P: W / Space)
      if (e.code === 'Space' || e.code === 'KeyW' || (!world.duo && e.code === 'ArrowUp')) {
        e.preventDefault();
        flipQueue[0] = true;
        ensureRoundStarted();
      } else if (world.duo && (e.code === 'ArrowUp' || e.code === 'Enter')) {
        e.preventDefault();
        flipQueue[1] = true;
        ensureRoundStarted();
      }
    }
  });

  // Direct Mouse X slide & Click Flip-Shot (strictly inside table so top-left unlock clicks stay silent!)
  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || !world || world.duo) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inTable(pt)) return;
    if (lastPtr.x === lastPtr.x && Math.hypot(pt.x - lastPtr.x, pt.y - lastPtr.y) < 4) return;
    lastPtr.x = pt.x;
    lastPtr.y = pt.y;
    mouseTargetX = pt.x;
    ensureRoundStarted();
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play' || !world) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inTable(pt)) return;
    try { canvas.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
    if (world.duo) {
      flipQueue[pt.y < RK.MID_Y ? 1 : 0] = true;
    } else {
      mouseTargetX = pt.x;
      flipQueue[0] = true;
    }
    ensureRoundStarted();
  });

  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { if (J) J.select(); resumeGame(); });
  bindBtn('btnRestart', function () { if (J) J.select(); startMatch({ duo: duoMode }); });
  bindBtn('btnMode', function () { duoMode = !duoMode; if (J) J.toggle(duoMode); startMatch({ duo: duoMode }); });
  bindBtn('btnPauseMode', function () { duoMode = !duoMode; if (J) J.toggle(duoMode); startMatch({ duo: duoMode }); });
  bindBtn('btnResMode', function () { duoMode = !duoMode; if (J) J.toggle(duoMode); startMatch({ duo: duoMode }); });
  bindBtn('btnAgain', function () { if (J) J.select(); startMatch({ duo: duoMode }); });
  bindBtn('btnHats', function () { hatsReturn = screen === 'result' ? 'result' : 'play'; if (J) J.select(); setScreen('hats'); });
  bindBtn('btnResHats', function () { hatsReturn = 'result'; if (J) J.select(); setScreen('hats'); });
  bindBtn('btnHatsBack', function () { if (J) J.back(); setScreen(hatsReturn); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: resetHeld
  });

  function update(dt) {
    if (screen === 'pause' || screen === 'hats') return;
    if (screen === 'result') {
      resultLock = Math.max(0, resultLock - dt);
      particles.update(dt);
      return;
    }
    if (Kit.hitstop.active()) {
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

    var K = Kit.keys;
    var p1Dir = 0, p2Dir = 0;
    if (world.duo) {
      p1Dir = (K.down('KeyD') ? 1 : 0) - (K.down('KeyA') ? 1 : 0);
      p2Dir = (K.down('ArrowRight') ? 1 : 0) - (K.down('ArrowLeft') ? 1 : 0);
    } else {
      p1Dir = ((K.down('ArrowRight') || K.down('KeyD')) ? 1 : 0) - ((K.down('ArrowLeft') || K.down('KeyA')) ? 1 : 0);
      if (p1Dir !== 0) mouseTargetX = null;
    }

    var inp = {
      p1Dir: p1Dir,
      p2Dir: p2Dir,
      p1TargetX: world.duo ? null : mouseTargetX,
      p1FlipPress: flipQueue[0],
      p2FlipPress: flipQueue[1],
      p1Flip: flipQueue[0] || K.down('Space') || K.down('KeyW') || (!world.duo && K.down('ArrowUp')),
      p2Flip: flipQueue[1] || (world.duo && (K.down('ArrowUp') || K.down('Enter')))
    };
    flipQueue[0] = flipQueue[1] = false;

    if (world.phase === 'ready' && (p1Dir !== 0 || p2Dir !== 0 || inp.p1FlipPress || inp.p2FlipPress || inp.p1TargetX != null)) {
      ensureRoundStarted();
    }

    var evs = RK.step(world, dt, inp);
    handleEvents(evs);
    syncHud();
    Kit.keys.endFrame();
  }

  function render() {
    if ((screen === 'pause' || screen === 'hats') && !dirtyRender) return;
    dirtyRender = false;
    RK.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups }, screen);
  }

  canvas.addEventListener('contextrestored', function () { view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { dirtyRender = true; render(); });
  }

  // Zero-Title Instant Launch: boot straight onto the live sunlit canteen table!
  startMatch({ duo: false, waitStart: true, mod: 'normal' });
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return RK.publicState(world, screen); },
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

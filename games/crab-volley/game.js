/* Crab Volley (طائرة السلطعون) — Game controller, Kit integration, HUD, Shop & Input. */
(function () {
  'use strict';
  var Kit = window.Kit, CV = window.CV, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, CV.W, CV.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('crab-volley');
  var dda = Kit.dda('crab-volley', { id: 'main', start: 0.3, target: 0.72, tiers: 5 });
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

  var screen = 'title'; // 'title' | 'play' | 'pause' | 'result' | 'shop'
  var world = CV.create({ demo: true, style: save.style, seed: 2026 });
  var popups = [];
  var idleSec = 0;
  var titleIdle = 0;
  var kickoffT = 0;
  var resultLock = 0;
  var roundOpen = false;
  var matchSeed = 100;

  var p1JumpQueue = false;
  var p1SpikeQueue = false;
  var p2JumpQueue = false;
  var p2SpikeQueue = false;
  var p1MoveTap = 0;
  var p2MoveTap = 0;
  var mouseTargetX = null;
  var mouseMoved = false;

  var PRAISE = ['ضربة مخلب! ⚡', 'يا سلام!', 'ممتاز!', 'بطل الشاطئ!', 'رائع! 🦀'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffe14f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 12) popups.shift();
  }

  function clearInputQueues() {
    p1JumpQueue = false;
    p1SpikeQueue = false;
    p2JumpQueue = false;
    p2SpikeQueue = false;
    p1MoveTap = 0;
    p2MoveTap = 0;
    mouseTargetX = null;
    mouseMoved = false;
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
    if (next !== 'play') $('kickoffTip').hidden = true;
    titleIdle = 0;
    $('titleCue').hidden = true;
    $('btnPlay').classList.remove('nudge');
    if (next === 'title') syncTitle();
    if (next === 'shop') renderShop();
  }

  function syncTitle() {
    $('titleShells').textContent = Kit.fmt(save.shells);
    $('titleWins').textContent = Kit.fmt(save.wins);
    $('titleStyleIco').textContent = CV.SHOP_ITEMS[save.style].icon;
  }

  var hudEl = {
    scLeft: $('scLeft'), scRight: $('scRight'), timer: $('hudTimer'),
    twist: $('hudTwist'), p1Tag: $('p1Tag'), p2Tag: $('p2Tag')
  };
  var hudPrev = { p0: null, p1: null, tStr: null, urgent: null, twKey: null, twOut: null, tagKey: null };
  function syncHud() {
    if (hudPrev.p0 !== world.points[0]) { hudPrev.p0 = world.points[0]; hudEl.scLeft.textContent = String(world.points[0]); }
    if (hudPrev.p1 !== world.points[1]) { hudPrev.p1 = world.points[1]; hudEl.scRight.textContent = String(world.points[1]); }
    var tStr = world.suddenDeath ? '⚡' : String(Math.ceil(world.timeLeft));
    if (hudPrev.tStr !== tStr) { hudPrev.tStr = tStr; hudEl.timer.textContent = tStr; }
    var urgent = !world.suddenDeath && world.timeLeft <= 10;
    if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.timer.classList.toggle('urgent', urgent); }
    var tw = CV.twistById(world.twist);
    var twKey = (world.suddenDeath ? 'sd' : world.twist);
    if (hudPrev.twKey !== twKey) {
      hudPrev.twKey = twKey;
      hudEl.twist.textContent = world.suddenDeath ? 'النقطة الذهبية! ⚡' : tw.name;
      hudEl.twist.style.borderColor = tw.color;
    }
    var twOut = !world.suddenDeath && !tw.twist && (world.time > 2.4 || kickoffT > 0);
    if (hudPrev.twOut !== twOut) { hudPrev.twOut = twOut; hudEl.twist.classList.toggle('out', twOut); }
    var tagKey = world.duo ? 'duo' : world.rival.name;
    if (hudPrev.tagKey !== tagKey) {
      hudPrev.tagKey = tagKey;
      hudEl.p1Tag.textContent = world.duo ? 'اللاعب 1' : 'أنت';
      hudEl.p2Tag.textContent = world.duo ? 'اللاعب 2' : world.rival.name;
    }
  }

  function startMatch(opts) {
    opts = opts || {};
    var duo = !!opts.duo;
    var seed = opts.seed != null ? opts.seed : (++matchSeed * 7919);
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    clearInputQueues();
    idleSec = 0;
    kickoffT = duo ? 0 : 2.6;
    world = CV.create({
      duo: duo,
      demo: false,
      dda: duo ? 0.5 : dda.level,
      style: save.style,
      seed: seed,
      winPoints: opts.winPoints || CV.WIN_POINTS,
      twist: opts.twist || 'normal'
    });
    if (roundOpen) Kit.stats.end('quit');
    Kit.stats.round(duo ? 'duo' : 'solo');
    roundOpen = true;
    setScreen('play');
    $('kickoffTip').hidden = kickoffT <= 0;
    syncHud();
    Kit.track.cue();
    if (J) J.select();
  }

  function closeRoundEarly() {
    if (roundOpen) {
      Kit.stats.end('quit');
      roundOpen = false;
    }
  }

  function goHome() {
    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    clearInputQueues();
    world = CV.create({ demo: true, style: save.style, seed: (++matchSeed * 3571) });
    setScreen('title');
  }

  function pauseGame() {
    if (screen !== 'play') return;
    setScreen('pause');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    Kit.keys.reset();
    clearInputQueues();
    setScreen('play');
    $('kickoffTip').hidden = kickoffT <= 0;
  }

  function showResult(res) {
    if (roundOpen) {
      if (res.duo) {
        Kit.stats.end('end');
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.score);
        var margin = (res.points[0] - res.points[1]) / Math.max(1, CV.WIN_POINTS);
        dda.result(Kit.clamp(0.5 + margin * 0.5, 0, 1));
      }
      roundOpen = false;
    }
    CV.applyResult(save, res);
    persist();
    resultLock = 0.35;

    if (res.duo) {
      $('resTitle').textContent = res.winner === 0 ? 'فاز اللاعب 1! 🏆' : 'فاز اللاعب 2! 🏆';
      $('resSub').textContent = 'مباراة شاطئية حماسية على الكرة الطائرة!';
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

    // Next-unlock progress bar on result screen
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
    } else {
      progWrap.hidden = true;
    }

    setScreen('result');
    if (J) {
      if (res.won || res.duo) J.levelUp();
      else J.fail();
    }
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
            world.crabs[0].style = save.style;
            world.p1Style = save.style;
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
    if (screen !== 'play') return; // Never play SFX on title demo or paused!
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'cue') {
        Kit.track.cue();
      } else if (e.type === 'jump') {
        if (J) J.jump(0.55);
        particles.burst(e.x, e.y, { count: 7, speed: 140, colors: ['#ffe49e', '#fff9db'], size: 6, life: 0.30, gravity: 280 });
      } else if (e.type === 'land') {
        if (J) J.land(0.32);
      } else if (e.type === 'claw') {
        if (J) J.whoosh(e.air ? 0.8 : 0.55);
      } else if (e.type === 'hit') {
        if (J) {
          J.pop(0.55);
          if (e.rally >= 3) J.streak(Math.min(10, e.rally));
        }
        if (e.side === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 8, speed: 200, colors: ['#fff', '#7ee8fa', '#ffd23f'], size: 6, life: 0.32, gravity: 240 });
      } else if (e.type === 'spike') {
        Kit.hitstop(0.04);
        shake.add(10 * e.power);
        if (J) {
          J.impact(e.power);
          if (e.rally >= 2) J.streak(Math.min(10, e.rally));
        }
        if (e.side === 0) Kit.track.hit();
        particles.burst(e.x, e.y, {
          count: 18, speed: 340,
          colors: e.golden ? ['#fff9a6', '#ffd23f', '#ff9f1c'] : ['#fff', '#45d4ff', '#ffd23f', '#ff5964'],
          size: 8, life: 0.48, gravity: 340
        });
        addPopup(e.x, e.y - 36, e.golden ? 'لؤلؤة ذهبية! ⭐' : PRAISE[e.rally % PRAISE.length], '#ffe14f', 28);
      } else if (e.type === 'net' || e.type === 'wall') {
        if (J) J.tap();
      } else if (e.type === 'point') {
        Kit.hitstop(0.055);
        shake.add(14);
        if (e.scorer === 0) {
          Kit.track.hit();
          if (J) J.chime(e.val > 1 ? 3 : 2);
        } else {
          if (!world.duo) Kit.track.miss();
          if (J) J.impact(0.75);
        }
        particles.burst(e.x, e.y - 8, {
          count: 30, speed: 390,
          colors: ['#ffd23f', '#ff5964', '#00b4d8', '#3ddc84', '#fff'],
          size: 9, life: 0.80, gravity: 360
        });
        syncHud();
      } else if (e.type === 'serve') {
        if (J) J.countdown(0);
        syncHud();
      } else if (e.type === 'suddenDeath') {
        if (J) J.chime(3);
        addPopup(CV.W * 0.5, 220, 'النقطة الذهبية! ⚡', '#ffe14f', 40);
        syncHud();
      } else if (e.type === 'matchEnd') {
        showResult(e.result);
      }
    }
  }

  // Keyboard bindings (strictly guarded by Kit.isGameKeyEvent!)
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'shop') { e.preventDefault(); setScreen('title'); return; }
    }

    if (screen === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startMatch({ duo: false });
      }
      return;
    }

    if (screen === 'result') {
      if (resultLock <= 0 && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        e.preventDefault();
        startMatch({ duo: world.duo });
      }
      return;
    }

    if (screen === 'play') {
      if (e.code === 'KeyR') { e.preventDefault(); startMatch({ duo: world.duo }); return; }
      if (e.code === 'KeyA' || (!world.duo && e.code === 'ArrowLeft')) {
        e.preventDefault(); p1MoveTap = -1; mouseTargetX = null; idleSec = 0;
      } else if (e.code === 'KeyD' || (!world.duo && e.code === 'ArrowRight')) {
        e.preventDefault(); p1MoveTap = 1; mouseTargetX = null; idleSec = 0;
      } else if (e.code === 'KeyW' || (!world.duo && e.code === 'ArrowUp')) {
        e.preventDefault(); p1JumpQueue = true; idleSec = 0;
      } else if (e.code === 'Space' || e.code === 'KeyS' || (!world.duo && e.code === 'ArrowDown')) {
        e.preventDefault(); p1SpikeQueue = true; idleSec = 0;
      } else if (world.duo) {
        if (e.code === 'ArrowLeft') { e.preventDefault(); p2MoveTap = -1; idleSec = 0; }
        else if (e.code === 'ArrowRight') { e.preventDefault(); p2MoveTap = 1; idleSec = 0; }
        else if (e.code === 'ArrowUp') { e.preventDefault(); p2JumpQueue = true; idleSec = 0; }
        else if (e.code === 'ArrowDown' || e.code === 'Enter') { e.preventDefault(); p2SpikeQueue = true; idleSec = 0; }
      }
    }
  });

  // Mouse / pointer controls on canvas (strictly ignored unless screen === 'play'!)
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play') return;
    if (world.duo) {
      var pt = view.toLogical(e.clientX, e.clientY);
      if (pt.x < CV.NET_X) p1SpikeQueue = true;
      else p2SpikeQueue = true;
    } else {
      var p = view.toLogical(e.clientX, e.clientY);
      mouseTargetX = p.x;
      p1SpikeQueue = true;
    }
    idleSec = 0;
  });

  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || world.duo) return;
    var p = view.toLogical(e.clientX, e.clientY);
    mouseTargetX = p.x;
    mouseMoved = true;
    idleSec = 0;
  });

  // UI buttons (always blur clicked buttons so Space doesn't re-click them!)
  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }
  bindBtn('btnPlay', function () { startMatch({ duo: false }); });
  bindBtn('btnDuo', function () { startMatch({ duo: true }); });
  bindBtn('btnShop', function () { if (J) J.select(); setScreen('shop'); });
  bindBtn('btnShopBack', function () {
    if (J) J.back();
    if (!world.demo) {
      world = CV.create({ demo: true, style: save.style, seed: (++matchSeed * 3571) });
    }
    setScreen('title');
  });
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { resumeGame(); });
  bindBtn('btnRestart', function () { startMatch({ duo: world.duo }); });
  bindBtn('btnHome', function () { goHome(); });
  bindBtn('btnAgain', function () { startMatch({ duo: world.duo }); });
  bindBtn('btnResShop', function () { if (J) J.select(); setScreen('shop'); });
  bindBtn('btnResHome', function () { goHome(); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: function () { clearInputQueues(); }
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

    var inp = {};
    if (screen === 'title') {
      titleIdle += dt;
      if (titleIdle >= 2.0 && $('titleCue').hidden) {
        $('titleCue').hidden = false;
        $('btnPlay').classList.add('nudge');
      }
    } else if (screen === 'play') {
      idleSec += dt;
      if (kickoffT > 0) {
        kickoffT = Math.max(0, kickoffT - dt);
        if (kickoffT <= 0) $('kickoffTip').hidden = true;
      }

      var p1Left = Kit.keys.down('KeyA') || (!world.duo && Kit.keys.down('ArrowLeft'));
      var p1Right = Kit.keys.down('KeyD') || (!world.duo && Kit.keys.down('ArrowRight'));
      var p1Move = (p1Right ? 1 : 0) - (p1Left ? 1 : 0);
      if (p1Move === 0 && p1MoveTap !== 0) p1Move = p1MoveTap;
      if (p1Move !== 0) { mouseTargetX = null; idleSec = 0; }

      var p1Jump = Kit.keys.down('KeyW') || (!world.duo && Kit.keys.down('ArrowUp'));
      var p1Spike = Kit.keys.down('Space') || Kit.keys.down('KeyS') || (!world.duo && Kit.keys.down('ArrowDown'));

      inp.p1Move = p1Move;
      inp.p1TargetX = !world.duo ? mouseTargetX : null;
      inp.p1MouseMoved = !world.duo && mouseMoved;
      inp.p1Jump = p1Jump;
      inp.p1JumpPress = p1JumpQueue;
      inp.p1Spike = p1Spike;
      inp.p1SpikePress = p1SpikeQueue;

      if (world.duo) {
        var p2Left = Kit.keys.down('ArrowLeft');
        var p2Right = Kit.keys.down('ArrowRight');
        var p2Move = (p2Right ? 1 : 0) - (p2Left ? 1 : 0);
        if (p2Move === 0 && p2MoveTap !== 0) p2Move = p2MoveTap;
        inp.p2Move = p2Move;
        inp.p2Jump = Kit.keys.down('ArrowUp');
        inp.p2JumpPress = p2JumpQueue;
        inp.p2Spike = Kit.keys.down('ArrowDown') || Kit.keys.down('Enter');
        inp.p2SpikePress = p2SpikeQueue;
      }

      p1JumpQueue = p1SpikeQueue = p2JumpQueue = p2SpikeQueue = false;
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
    if (screen === 'pause' && !dirtyRender) return;
    dirtyRender = false;
    CV.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups, idleSec: idleSec }, screen);
  }

  canvas.addEventListener('contextrestored', function () { view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });

  setScreen('title');
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return CV.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    start: function (opts) { startMatch(opts); },
    restart: function () { startMatch({ duo: world.duo }); },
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

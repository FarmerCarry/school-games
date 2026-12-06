/* Cannon Buckets (مدفع الكرات) — Game controller, Kit integration, HUD, Shop & Input. */
(function () {
  'use strict';
  var Kit = window.Kit, CB = window.CB, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, CB.W, CB.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('cannon-buckets');
  var dda = Kit.dda('cannon-buckets', { id: 'main', start: 0.3, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.6 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = CB.loadSave(store.get('save', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    var ok = store.set('save', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'title'; // 'title' | 'play' | 'pause' | 'result' | 'shop'
  var levelsOpen = false;
  var shopReturn = 'title';
  var world = CB.create({ demo: true, stage: 8, style: save.style, seed: 2026 });
  var popups = [];
  var idleSec = 0;
  var titleIdle = 0;
  var resultLock = 0;
  var roundOpen = false;
  var roundSeed = 100;
  var activeMode = 'stage';
  var activeStage = Math.min(save.unlocked, CB.STAGES.length);

  var fireQueued = false;
  var aimMouse = { active: false, moved: false, x: CB.CANNON_X, y: 400 };
  var heldAim = { left: false, right: false };

  var PRAISE = ['يا سلام!', 'رمية رائعة!', 'ممتاز!', 'بطل المدفع!', 'مذهل! ⭐'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffd23f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 10) popups.shift();
  }

  function clearInputs() {
    fireQueued = false;
    aimMouse.active = false;
    aimMouse.moved = false;
    heldAim.left = false;
    heldAim.right = false;
    Kit.keys.reset();
  }

  var dirtyRender = true;
  function setScreen(next) {
    screen = next;
    dirtyRender = true;
    if (next !== 'title') levelsOpen = false;
    $('scrTitle').hidden = next !== 'title' || levelsOpen;
    $('scrLevels').hidden = !(next === 'title' && levelsOpen);
    $('hud').hidden = next !== 'play' && next !== 'pause';
    $('btnPause').hidden = next !== 'play' && next !== 'pause';
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrShop').hidden = next !== 'shop';
    titleIdle = 0;
    $('titleCue').hidden = true;
    $('btnPlay').classList.remove('nudge');
    if (next === 'title') syncTitle();
    if (next === 'shop') renderShop();
    if (next === 'pause') {
      $('pauseStageInfo').textContent = world.mode === 'endless'
        ? ('اللانهائي · الموجة ' + world.wave)
        : ('المرحلة ' + world.stage + ' · ' + world.stageName);
    }
  }

  function syncTitle() {
    $('titleCoins').textContent = Kit.fmt(save.coins);
    $('titleStars').textContent = CB.totalStars(save) + '/' + (CB.STAGES.length * 3);
    $('titleBallIco').textContent = CB.BALL_STYLES[save.style].icon;
  }

  function starsText(got, total) {
    var s = '';
    for (var i = 0; i < total; i++) s += i < got ? '★' : '☆';
    return s;
  }

  var hudEl = {
    stage: $('hudStage'), score: $('hudScore'), shots: $('hudShots'),
    shotsWrap: $('hudShotsWrap'), stars: $('hudStars')
  };
  var hudPrev = { stageKey: null, score: null, shots: null, low: null, starsKey: null };
  function syncHud() {
    var stageKey = world.mode === 'endless' ? ('e:' + world.wave) : ('s:' + world.stage);
    if (hudPrev.stageKey !== stageKey) {
      hudPrev.stageKey = stageKey;
      hudEl.stage.textContent = world.mode === 'endless'
        ? ('اللانهائي · الموجة ' + world.wave)
        : ('المرحلة ' + world.stage + ' · ' + world.stageName);
    }
    if (hudPrev.score !== world.score) {
      hudPrev.score = world.score;
      hudEl.score.textContent = Kit.fmt(world.score);
    }
    if (hudPrev.shots !== world.shotsLeft) {
      hudPrev.shots = world.shotsLeft;
      hudEl.shots.textContent = String(world.shotsLeft);
    }
    var low = world.shotsLeft <= 1;
    if (hudPrev.low !== low) {
      hudPrev.low = low;
      hudEl.shotsWrap.classList.toggle('low', low);
    }
    var tot = Math.max(1, world.stars.length);
    var starsKey = world.starsGot + ':' + tot;
    if (hudPrev.starsKey !== starsKey) {
      hudPrev.starsKey = starsKey;
      hudEl.stars.textContent = starsText(world.starsGot, tot);
    }
  }

  function closeRoundEarly() {
    if (roundOpen) {
      Kit.stats.end('quit');
      roundOpen = false;
    }
  }

  function startRound(opts) {
    opts = opts || {};
    var mode = opts.mode === 'endless' ? 'endless' : 'stage';
    var stage = mode === 'stage'
      ? Kit.clamp((opts.stage | 0) || activeStage || save.unlocked || 1, 1, CB.STAGES.length)
      : 1;
    var seed = opts.seed != null ? opts.seed : (++roundSeed * 7919);

    activeMode = mode;
    if (mode === 'stage') activeStage = stage;

    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    clearInputs();
    idleSec = 0;
    levelsOpen = false;

    world = CB.create({
      demo: false,
      mode: mode,
      stage: stage,
      dda: dda.level,
      style: save.style,
      seed: seed
    });

    closeRoundEarly();
    Kit.stats.round(mode === 'endless' ? 'endless' : ('L' + stage));
    roundOpen = true;
    setScreen('play');
    syncHud();
    Kit.track.cue();
    if (J) J.select();
  }

  function goHome() {
    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    clearInputs();
    levelsOpen = false;
    world = CB.create({ demo: true, stage: 8, style: save.style, seed: (++roundSeed * 3571) });
    setScreen('title');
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
        dda.result(Kit.clamp(res.wave / 6, 0, 1));
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.won ? res.stars : res.score);
        dda.result(res.won ? (0.6 + res.stars * 0.13) : 0.22);
      }
      roundOpen = false;
    }

    CB.applyResult(save, res);
    persist();
    resultLock = 0.32;

    if (res.mode === 'endless') {
      $('resTitle').textContent = 'جولة رائعة! ♾';
      $('resSub').textContent = 'وصلت إلى الموجة ' + res.wave + ' · أفضل نتيجة: ' + Kit.fmt(save.bestEndless);
      $('resStars').textContent = '⭐ ' + res.wave;
    } else if (res.won) {
      $('resTitle').textContent = res.stage === CB.STAGES.length ? 'بطل مدفع الكرات! 👑' : 'أحسنت! مرحلة رائعة! 🏆';
      $('resSub').textContent = 'المرحلة ' + res.stage + ' · امتلأت كل الدلاء!';
      $('resStars').textContent = starsText(res.stars, 3);
    } else {
      $('resTitle').textContent = 'قريب جدًا! 🔥';
      $('resSub').textContent = 'جرّب زاوية جديدة وستمتلئ الدلاء!';
      $('resStars').textContent = '☆☆☆';
    }

    $('resScore').textContent = Kit.fmt(res.score);
    $('resCoins').textContent = '+' + Kit.fmt(res.coins);
    $('resWallet').textContent = Kit.fmt(save.coins);

    // Next-stage button when stage won & more stages exist
    var hasNext = res.mode === 'stage' && res.won && res.stage < CB.STAGES.length;
    $('btnNextStage').hidden = !hasNext;
    $('btnAgain').classList.toggle('good', !hasNext);

    // Next-unlock progress bar on #scrResult!
    var nextBall = null;
    for (var i = 0; i < CB.BALL_STYLES.length; i++) {
      if (save.styles.indexOf(i) === -1) { nextBall = CB.BALL_STYLES[i]; break; }
    }
    var progWrap = $('resNextUnlock');
    if (nextBall) {
      progWrap.hidden = false;
      var pct = Math.min(100, Math.round((save.coins / nextBall.cost) * 100));
      var need = Math.max(0, nextBall.cost - save.coins);
      $('resNextLabel').textContent = need === 0
        ? ('جاهز لفتح ' + nextBall.icon + ' ' + nextBall.name + '!')
        : ('ينقصك ' + need + ' 🪙 لفتح ' + nextBall.icon + ' ' + nextBall.name);
      $('resNextFill').style.width = pct + '%';
    } else {
      progWrap.hidden = true;
    }

    setScreen('result');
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
    for (var i = 1; i <= CB.STAGES.length; i++) {
      (function (stNum) {
        var unlocked = stNum <= save.unlocked;
        var stEarned = save.stars[stNum - 1] || 0;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lvl-btn' + (stNum === activeStage ? ' current' : '');
        btn.disabled = !unlocked;
        btn.title = CB.STAGES[stNum - 1].name;
        btn.innerHTML =
          '<span class="lvl-num" dir="ltr">' + (unlocked ? stNum : '🔒') + '</span>' +
          '<span class="lvl-stars" dir="ltr">' + (unlocked ? starsText(stEarned, 3) : '') + '</span>';
        btn.addEventListener('click', function (e) {
          if (e.detail > 0) btn.blur();
          startRound({ mode: 'stage', stage: stNum });
        });
        grid.appendChild(btn);
      })(i);
    }
  }

  function renderShop() {
    $('shopCoins').textContent = Kit.fmt(save.coins);
    var grid = $('shopGrid');
    grid.innerHTML = '';
    for (var i = 0; i < CB.BALL_STYLES.length; i++) {
      (function (idx) {
        var item = CB.BALL_STYLES[idx];
        var owned = save.styles.indexOf(idx) !== -1;
        var active = save.style === idx;
        var canBuy = !owned && save.coins >= item.cost;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'shop-card' + (active ? ' active' : '') + (canBuy ? ' afford' : '');
        card.setAttribute('data-style', String(idx));
        card.innerHTML =
          '<span class="shop-ico">' + item.icon + '</span>' +
          '<span class="shop-name">' + item.name + '</span>' +
          '<span class="shop-tag" dir="ltr">' + (active ? '✓' : (owned ? 'اختر' : ('🪙 ' + item.cost))) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = CB.buyItem(save, idx);
          if (res === 'buy' || res === 'equip') {
            world.style = save.style;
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
    if (screen !== 'play') return; // Strict Zero-BGM guard: zero SFX on title or pause!
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'fire') {
        if (J) J.whoosh(0.75);
        shake.add(5);
        particles.burst(e.x + Math.sin(e.angle) * 58, e.y + Math.cos(e.angle) * 58, {
          count: 10, speed: 220, colors: ['#ffd23f', '#fff', '#ff6b9d', '#4cf0ff'], size: 7, life: 0.38, gravity: 180
        });
        syncHud();
      } else if (e.type === 'popBall') {
        if (J) J.pop(0.42);
      } else if (e.type === 'peg') {
        if (J) J.streak(Math.min(12, e.combo));
        particles.burst(e.x, e.y, { count: 7, speed: 170, colors: [e.color, '#fff', '#ffd23f'], size: 6, life: 0.34, gravity: 200 });
        if (e.combo === 4 || e.combo === 8) {
          addPopup(e.x, e.y - 26, PRAISE[e.combo % PRAISE.length], '#ffd23f', 26);
        }
      } else if (e.type === 'mill') {
        if (J) J.impact(0.42);
      } else if (e.type === 'spring') {
        if (J) J.jump(0.78);
        shake.add(4);
        particles.burst(e.x, e.y, { count: 9, speed: 230, colors: ['#ffd23f', '#ff6b35', '#fff'], size: 6, life: 0.36, gravity: 240 });
      } else if (e.type === 'clone') {
        if (J) J.chime(2);
        particles.burst(e.x, e.y, { count: 14, speed: 240, colors: ['#4cf0ff', '#fff', '#ffd23f'], size: 7, life: 0.45, gravity: 120 });
        addPopup(e.x, e.y - 24, '×2!', '#4cf0ff', 30);
      } else if (e.type === 'portal') {
        if (J) J.whoosh(0.9);
        particles.burst(e.x, e.y, { count: 14, speed: 220, colors: [e.color, '#fff'], size: 7, life: 0.42, gravity: 80 });
      } else if (e.type === 'star') {
        if (J) J.star(Math.min(3, e.idx));
        Kit.track.hit();
        particles.burst(e.x, e.y, { count: 18, speed: 280, colors: ['#ffd23f', '#fff9b0', '#ff9f1c'], size: 8, life: 0.55, gravity: 200 });
        addPopup(e.x, e.y - 26, '+100 ⭐', '#ffd23f', 28);
        syncHud();
      } else if (e.type === 'bucket') {
        if (J) J.coin(Math.min(5, e.count));
        Kit.track.hit();
        particles.burst(e.x, e.y, { count: 12, speed: 240, colors: [e.color, '#ffd23f', '#fff'], size: 7, life: 0.44, gravity: 280 });
        syncHud();
      } else if (e.type === 'bucketFull') {
        Kit.hitstop(0.045);
        shake.add(11);
        if (J) J.chime(3);
        particles.burst(e.x, e.y, { count: 30, speed: 380, colors: ['#ffd23f', '#ff5c7a', '#3ddc84', '#33b5ff', '#fff'], size: 9, life: 0.78, gravity: 320 });
        addPopup(e.x, e.y - 38, 'امتلأ الدلو! 🎉', '#3ddc84', 30);
        syncHud();
      } else if (e.type === 'bucketBonus') {
        if (J) J.pop(0.65);
        particles.burst(e.x, e.y, { count: 8, speed: 180, colors: ['#ffd23f', '#fff'], size: 6, life: 0.36, gravity: 240 });
      } else if (e.type === 'wall') {
        if (J) J.tap();
      } else if (e.type === 'miss') {
        Kit.track.miss();
      } else if (e.type === 'stageClear') {
        if (J) J.chime(3);
        shake.add(10);
      } else if (e.type === 'nextWave') {
        if (J) J.levelUp();
        syncHud();
        Kit.track.cue();
      } else if (e.type === 'roundEnd') {
        showResult(e.result);
      }
    }
  }

  // Keyboard bindings (strictly guarded by Kit.isGameKeyEvent!)
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (e.repeat) return;
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'shop') { e.preventDefault(); setScreen(shopReturn); return; }
      if (screen === 'title' && levelsOpen) { e.preventDefault(); levelsOpen = false; setScreen('title'); return; }
    }

    if (screen === 'title') {
      if (e.repeat) return;
      if (!levelsOpen && (e.code === 'Enter' || e.code === 'Space')) {
        e.preventDefault();
        startRound({ mode: 'stage', stage: Math.min(save.unlocked, CB.STAGES.length) });
      }
      return;
    }

    if (screen === 'result') {
      if (e.repeat || resultLock > 0) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (world.mode === 'stage' && world.won && world.stage < CB.STAGES.length) {
          startRound({ mode: 'stage', stage: world.stage + 1 });
        } else {
          startRound({ mode: activeMode, stage: activeStage });
        }
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        startRound({ mode: activeMode, stage: activeStage });
      }
      return;
    }

    if (screen === 'play') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        heldAim.left = true;
        aimMouse.active = false;
        idleSec = 0;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        heldAim.right = true;
        aimMouse.active = false;
        idleSec = 0;
      } else if (!e.repeat && (e.code === 'Space' || e.code === 'Enter')) {
        e.preventDefault();
        fireQueued = true;
        idleSec = 0;
      } else if (!e.repeat && e.code === 'KeyR') {
        e.preventDefault();
        startRound({ mode: activeMode, stage: activeStage });
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') heldAim.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') heldAim.right = false;
  });

  // Mouse aiming & firing (strictly ignored unless screen === 'play'!)
  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    aimMouse.x = pt.x;
    aimMouse.y = pt.y;
    aimMouse.active = true;
    aimMouse.moved = true;
    idleSec = 0;
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    aimMouse.x = pt.x;
    aimMouse.y = pt.y;
    aimMouse.active = true;
    aimMouse.moved = false;
    fireQueued = true;
    idleSec = 0;
  });

  // UI buttons (blur on pointer click so Space/Enter never re-trigger buttons)
  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }

  bindBtn('btnPlay', function () {
    startRound({ mode: 'stage', stage: Math.min(save.unlocked, CB.STAGES.length) });
  });
  bindBtn('btnLevels', function () {
    if (J) J.select();
    levelsOpen = true;
    renderLevels();
    setScreen('title');
  });
  bindBtn('btnLevelsBack', function () {
    if (J) J.back();
    levelsOpen = false;
    setScreen('title');
  });
  bindBtn('btnEndless', function () {
    startRound({ mode: 'endless' });
  });
  bindBtn('btnShop', function () {
    if (J) J.select();
    shopReturn = 'title';
    setScreen('shop');
  });
  bindBtn('btnShopBack', function () {
    if (J) J.back();
    setScreen(shopReturn);
  });
  bindBtn('btnPause', function () {
    if (screen === 'play') pauseGame();
    else if (screen === 'pause') resumeGame();
  });
  bindBtn('btnResume', function () { resumeGame(); });
  bindBtn('btnRestart', function () { startRound({ mode: activeMode, stage: activeStage }); });
  bindBtn('btnHome', function () { goHome(); });
  bindBtn('btnNextStage', function () {
    startRound({ mode: 'stage', stage: Math.min(CB.STAGES.length, world.stage + 1) });
  });
  bindBtn('btnAgain', function () { startRound({ mode: activeMode, stage: activeStage }); });
  bindBtn('btnResShop', function () {
    if (J) J.select();
    shopReturn = 'result';
    setScreen('shop');
  });
  bindBtn('btnResHome', function () { goHome(); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: clearInputs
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
      popups[i].y -= 44 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    var inp = { aimDir: 0, fire: false };
    if (screen === 'title') {
      if (!levelsOpen) {
        titleIdle += dt;
        if (titleIdle >= 2.0 && $('titleCue').hidden) {
          $('titleCue').hidden = false;
          $('btnPlay').classList.add('nudge');
        }
      }
    } else if (screen === 'play') {
      idleSec += dt;
      var goL = heldAim.left || Kit.keys.down('ArrowLeft') || Kit.keys.down('KeyA');
      var goR = heldAim.right || Kit.keys.down('ArrowRight') || Kit.keys.down('KeyD');
      if (goL && !goR) inp.aimDir = -1;
      else if (goR && !goL) inp.aimDir = 1;
      else if (aimMouse.active) {
        inp.aimX = aimMouse.x;
        inp.aimY = aimMouse.y;
        inp.aimMoved = aimMouse.moved;
        aimMouse.moved = false;
      }
      if (fireQueued) {
        inp.fire = true;
        fireQueued = false;
      }
    }

    var evs = CB.step(world, dt, inp);
    if (screen === 'play') {
      handleEvents(evs);
      syncHud();
    }
    Kit.keys.endFrame();
  }

  function render() {
    if (screen === 'pause' && !dirtyRender) return;
    dirtyRender = false;
    CB.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups, idleSec: idleSec }, screen);
  }

  canvas.addEventListener('contextrestored', function () { view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });

  setScreen('title');
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return CB.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    start: function (opts) { startRound(opts); },
    restart: function () { startRound({ mode: activeMode, stage: activeStage }); },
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

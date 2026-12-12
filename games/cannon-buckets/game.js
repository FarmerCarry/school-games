/* Cannon Buckets (مدفع الكرات) — Zero-Title Rapid-Fire Peg Party Controller.
 * Boots directly into live cannon aiming; defers Kit.stats.round() until first shot. */
(function () {
  'use strict';
  var Kit = window.Kit, CB = window.CB, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, CB.W, CB.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('cannon-buckets');
  var dda = Kit.dda('cannon-buckets', { id: 'main', start: 0.25, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.6 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = CB.loadSave(store.get('save', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    save.periodTs = Math.max(Date.now(), Kit.period.start);
    var ok = store.set('save', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'play'; // 'play' | 'pause' | 'result' | 'shop' | 'levels'
  var modalReturn = 'play';
  var activeMode = 'stage';
  var activeStage = Kit.period.isFresh(save.periodTs) ? 1 : Kit.clamp(save.unlocked, 1, CB.STAGES.length);
  var world = null;
  var popups = [];
  var resultLock = 0;
  var roundOpen = false;
  var tutStart = false, tutDone = false;
  var roundSeed = 100;

  var keyFiring = false;
  var pointerFiring = false;
  var fireTap = false;
  var aimMouse = { active: false, moved: false, x: CB.CANNON_X, y: 400 };
  var heldAim = { left: false, right: false };

  var PRAISE = ['يا سلام!', 'انفجار رائع! 🔥', 'ممتاز!', 'بطل المدفع!', 'مذهل! ⭐'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffd23f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 12) popups.shift();
  }

  function clearInputs() {
    keyFiring = false;
    pointerFiring = false;
    fireTap = false;
    aimMouse.active = false;
    aimMouse.moved = false;
    heldAim.left = false;
    heldAim.right = false;
    Kit.keys.reset();
  }

  function inArena(pt) {
    return pt.x >= CB.WALL_L && pt.x <= CB.WALL_R && pt.y >= 78 && pt.y <= CB.H;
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
      $('pauseStageInfo').textContent = world.mode === 'endless'
        ? ('اللانهائي · الموجة ' + world.wave)
        : ('المرحلة ' + world.stage + ' · ' + world.stageName);
    }
    if (next === 'play') {
      try { canvas.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  var hudEl = {
    stage: $('hudStage'), score: $('hudScore'), target: $('hudTarget'),
    timer: $('hudTimer'), timerWrap: $('hudTimerWrap'), stars: $('hudStars'),
    fever: $('hudFever'), endless: $('btnEndless'), ballIco: $('hudBallIco'), coins: $('hudCoins')
  };
  var hudPrev = { stageKey: null, score: null, target: null, timer: null, low: null, stars: null, fever: null, endless: null, ico: null, coins: null };
  function syncHud() {
    if (!world) return;
    var stageKey = world.mode === 'endless' ? ('e:' + world.wave) : ('s:' + world.stage);
    if (hudPrev.stageKey !== stageKey) {
      hudPrev.stageKey = stageKey;
      hudEl.stage.textContent = world.mode === 'endless'
        ? ('الموجة ' + world.wave)
        : ('المرحلة ' + world.stage);
    }
    if (hudPrev.score !== world.score) {
      hudPrev.score = world.score;
      hudEl.score.textContent = Kit.fmt(world.score);
    }
    var tgt = world.mode === 'endless' ? world.waveGoal : world.targetScore;
    if (hudPrev.target !== tgt) {
      hudPrev.target = tgt;
      hudEl.target.textContent = Kit.fmt(tgt);
    }
    var tSec = Math.ceil(world.timeLeft);
    if (hudPrev.timer !== tSec) {
      hudPrev.timer = tSec;
      hudEl.timer.textContent = String(tSec);
    }
    var low = !world.waiting && world.timeLeft <= 6;
    if (hudPrev.low !== low) {
      hudPrev.low = low;
      hudEl.timerWrap.classList.toggle('low', low);
    }
    var stKey = world.mode === 'endless' ? ('w:' + world.wave) : ('st:' + world.starTier);
    if (hudPrev.stars !== stKey) {
      hudPrev.stars = stKey;
      hudEl.stars.textContent = world.mode === 'endless' ? ('⭐ ' + world.wave) : starsText(world.starTier, 3);
    }
    var fvOn = world.feverT > 0;
    if (hudPrev.fever !== fvOn) {
      hudPrev.fever = fvOn;
      hudEl.fever.hidden = !fvOn;
    }
    var isEnd = world.mode === 'endless';
    if (hudPrev.endless !== isEnd) {
      hudPrev.endless = isEnd;
      hudEl.endless.setAttribute('aria-pressed', String(isEnd));
    }
    var ico = CB.BALL_STYLES[save.style].icon;
    if (hudPrev.ico !== ico) { hudPrev.ico = ico; hudEl.ballIco.textContent = ico; }
    if (hudPrev.coins !== save.coins) { hudPrev.coins = save.coins; hudEl.coins.textContent = Kit.fmt(save.coins); }
  }

  function ensureRoundStarted() {
    if (roundOpen || !world) return;
    roundOpen = true;
    Kit.stats.round(world.mode === 'endless' ? 'endless' : ('L' + world.stage));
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
    var mode = opts.mode === 'endless' ? 'endless' : 'stage';
    var stage = mode === 'stage'
      ? Kit.clamp((opts.stage | 0) || activeStage || 1, 1, CB.STAGES.length)
      : 1;
    var seed = opts.seed != null ? opts.seed : (++roundSeed * 7919);

    activeMode = mode;
    if (mode === 'stage') activeStage = stage;

    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    clearInputs();

    world = CB.create({
      mode: mode,
      stage: stage,
      dda: dda.level,
      style: save.style,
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
        dda.result(Kit.clamp(res.wave / 5, 0, 1));
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.won ? res.stars : res.score);
        dda.result(res.won ? (0.58 + res.stars * 0.14) : Kit.clamp(res.score / Math.max(1, res.targetScore) * 0.5, 0.15, 0.52));
      }
      roundOpen = false;
    }

    CB.applyResult(save, res);
    persist();
    resultLock = 0.32;

    if (res.mode === 'endless') {
      $('resTitle').textContent = 'حفلة لانهائية رائعة! ♾';
      $('resSub').textContent = 'وصلت للموجة ' + res.wave + ' · أفضل نتيجة: ' + Kit.fmt(save.bestEndless);
      $('resStars').textContent = '⭐ ' + res.wave;
    } else if (res.won) {
      $('resTitle').textContent = res.stage === CB.STAGES.length ? 'بطل مدفع الكرات! 👑' : 'أحسنت! مرحلة رائعة! 🏆';
      $('resSub').textContent = 'المرحلة ' + res.stage + ' · حققت ' + Kit.fmt(res.score) + ' نقطة!';
      $('resStars').textContent = starsText(res.stars, 3);
    } else {
      $('resTitle').textContent = 'قريب جدًا! 🔥';
      $('resSub').textContent = 'استمر في الضغط لإطلاق سيل الكرات عبر بوابات ×2 و ×3!';
      $('resStars').textContent = '☆☆☆';
    }

    $('resScore').textContent = Kit.fmt(res.score);
    $('resCoins').textContent = '+' + Kit.fmt(res.coins);
    $('resWallet').textContent = Kit.fmt(save.coins);

    var hasNext = res.mode === 'stage' && res.won && res.stage < CB.STAGES.length;
    $('btnNextStage').hidden = !hasNext;
    $('btnAgain').classList.toggle('good', !hasNext);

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
    $('levelsStars').textContent = CB.totalStars(save) + '/' + (CB.STAGES.length * 3);
    var grid = $('levelsGrid');
    grid.innerHTML = '';
    for (var i = 1; i <= CB.STAGES.length; i++) {
      (function (stNum) {
        var unlocked = stNum <= save.unlocked;
        var stEarned = save.stars[stNum - 1] || 0;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'lvl-btn' + (activeMode === 'stage' && stNum === activeStage ? ' current' : '');
        btn.disabled = !unlocked;
        btn.title = CB.STAGES[stNum - 1].name;
        btn.innerHTML =
          '<span class="lvl-num" dir="ltr">' + (unlocked ? stNum : '🔒') + '</span>' +
          '<span class="lvl-stars" dir="ltr">' + (unlocked ? starsText(stEarned, 3) : '') + '</span>';
        btn.addEventListener('click', function (e) {
          if (e.detail > 0) btn.blur();
          startRound({ mode: 'stage', stage: stNum, sound: true });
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
            if (world) world.style = save.style;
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
      } else if (e.type === 'fire') {
        if (J) J.whoosh(e.fever ? 0.9 : 0.68);
        shake.add(e.fever ? 5 : 3);
        particles.burst(e.x + Math.sin(e.angle) * 58, e.y + Math.cos(e.angle) * 58, {
          count: e.fever ? 12 : 7, speed: 210, colors: CB.RAINBOW, size: 6, life: 0.34, gravity: 180
        });
      } else if (e.type === 'peg') {
        if (J) J.streak(Math.min(12, e.combo));
        particles.burst(e.x, e.y, { count: 7, speed: 170, colors: [e.color, '#fff', '#ffd23f'], size: 6, life: 0.32, gravity: 200 });
        if (e.combo === 5 || e.combo === 10) {
          addPopup(e.x, e.y - 24, PRAISE[e.combo % PRAISE.length], '#ffd23f', 26);
        }
      } else if (e.type === 'feverBlast') {
        Kit.hitstop(0.045);
        shake.add(13);
        if (J) J.chime(3);
        particles.burst(e.x, e.y, { count: 34, speed: 380, colors: CB.RAINBOW, size: 9, life: 0.72, gravity: 220 });
        addPopup(e.x, e.y - 34, 'انفجار الحمّى 🔥 +' + e.bonus, '#ffe247', 34);
      } else if (e.type === 'mill') {
        if (J) J.impact(0.4);
      } else if (e.type === 'spring') {
        if (J) J.jump(0.75);
        shake.add(4);
        particles.burst(e.x, e.y, { count: 9, speed: 230, colors: ['#ffd23f', '#ff6b35', '#fff'], size: 6, life: 0.34, gravity: 240 });
      } else if (e.type === 'gate') {
        if (J) J.chime(e.mult >= 3 ? 3 : 2);
        particles.burst(e.x, e.y, { count: 16, speed: 250, colors: e.mult >= 3 ? ['#ffd23f', '#ff5c7a', '#fff'] : ['#4cf0ff', '#fff', '#ffd23f'], size: 7, life: 0.44, gravity: 120 });
        addPopup(e.x, e.y - 24, '×' + e.mult + '!', e.mult >= 3 ? '#ffd23f' : '#4cf0ff', 32);
      } else if (e.type === 'portal') {
        if (J) J.whoosh(0.88);
        particles.burst(e.x, e.y, { count: 14, speed: 220, colors: [e.color, '#fff'], size: 7, life: 0.4, gravity: 80 });
      } else if (e.type === 'star') {
        if (J) J.star(Math.min(3, e.idx));
        Kit.track.hit();
        particles.burst(e.x, e.y, { count: 18, speed: 270, colors: ['#ffd23f', '#fff9b0', '#ff9f1c'], size: 8, life: 0.52, gravity: 200 });
        addPopup(e.x, e.y - 24, '+' + e.pts + ' ⭐', '#ffd23f', 28);
      } else if (e.type === 'starTier') {
        if (J) J.star(e.stars);
        addPopup(e.x, e.y, starsText(e.stars, 3) + ' رائع!', '#ffd23f', 36);
      } else if (e.type === 'bucket') {
        if (J) J.coin(Math.min(5, e.mult + 1));
        Kit.track.hit();
        particles.burst(e.x, e.y, { count: e.mult >= 3 ? 18 : 11, speed: 240, colors: [e.color, '#ffd23f', '#fff'], size: 7, life: 0.42, gravity: 260 });
        if (e.mult >= 2) addPopup(e.x, e.y - 26, '+' + e.pts, e.mult >= 3 ? '#fff494' : '#7ef9ff', 26);
      } else if (e.type === 'wall') {
        if (J) J.tap();
      } else if (e.type === 'miss') {
        Kit.track.miss();
      } else if (e.type === 'nextWave') {
        if (J) J.levelUp();
        addPopup(CB.W * 0.5, 250, 'الموجة ' + e.wave + '! +24ث 🎉', '#3ddc84', 36);
        Kit.track.cue();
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
      if (e.repeat || resultLock > 0) return;
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        if (world.mode === 'stage' && world.won && world.stage < CB.STAGES.length) {
          startRound({ mode: 'stage', stage: world.stage + 1, sound: true });
        } else {
          startRound({ mode: activeMode, stage: activeStage, sound: true });
        }
      } else if (e.code === 'KeyR') {
        e.preventDefault();
        startRound({ mode: activeMode, stage: activeStage, sound: true });
      }
      return;
    }

    if (screen === 'play') {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        heldAim.left = true;
        aimMouse.active = false;
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        heldAim.right = true;
        aimMouse.active = false;
      } else if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        keyFiring = true;
        if (!e.repeat) fireTap = true;
      } else if (!e.repeat && e.code === 'KeyR') {
        e.preventDefault();
        startRound({ mode: activeMode, stage: activeStage, sound: true });
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') heldAim.left = false;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') heldAim.right = false;
    if (e.code === 'Space' || e.code === 'Enter') keyFiring = false;
  });

  // Mouse aiming & rapid-fire hold (strictly inside arena so top-left (3,3) unlock click stays silent!)
  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inArena(pt)) return;
    aimMouse.x = pt.x;
    aimMouse.y = pt.y;
    aimMouse.active = true;
    aimMouse.moved = true;
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inArena(pt)) return;
    aimMouse.x = pt.x;
    aimMouse.y = pt.y;
    aimMouse.active = true;
    aimMouse.moved = false;
    pointerFiring = true;
    fireTap = true;
  });

  function releasePointer() { pointerFiring = false; }
  window.addEventListener('pointerup', releasePointer);
  window.addEventListener('pointercancel', releasePointer);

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
    var nextMode = activeMode === 'endless' ? 'stage' : 'endless';
    startRound({ mode: nextMode, stage: activeStage, sound: true });
  });
  bindBtn('btnShop', function () { modalReturn = 'play'; clearInputs(); if (J) J.select(); setScreen('shop'); });
  bindBtn('btnPauseShop', function () { modalReturn = 'pause'; if (J) J.select(); setScreen('shop'); });
  bindBtn('btnResShop', function () { modalReturn = 'result'; if (J) J.select(); setScreen('shop'); });
  bindBtn('btnShopBack', function () { if (J) J.back(); setScreen(modalReturn); });
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { if (J) J.select(); resumeGame(); });
  bindBtn('btnRestart', function () { startRound({ mode: activeMode, stage: activeStage, sound: true }); });
  bindBtn('btnNextStage', function () { startRound({ mode: 'stage', stage: Math.min(CB.STAGES.length, world.stage + 1), sound: true }); });
  bindBtn('btnAgain', function () { startRound({ mode: activeMode, stage: activeStage, sound: true }); });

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

    var inp = { aimDir: 0, fire: false, firing: false };
    if (screen === 'play') {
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
      inp.firing = keyFiring || pointerFiring || Kit.keys.down('Space') || Kit.keys.down('Enter');
      if (fireTap) {
        inp.fire = true;
        fireTap = false;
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
    if ((screen === 'pause' || screen === 'levels' || screen === 'shop') && !dirtyRender) return;
    dirtyRender = false;
    CB.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups }, screen);
  }

  canvas.addEventListener('contextrestored', function () { CB.art.clearCache(); view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });

  // Zero-title live cannon boot!
  startRound({ mode: 'stage', stage: activeStage, waitStart: true, seed: 2026 });
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return CB.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    get roundOpen() { return roundOpen; },
    start: function (opts) { startRound(opts); },
    restart: function () { startRound({ mode: activeMode, stage: activeStage }); },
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

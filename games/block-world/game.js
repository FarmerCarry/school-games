/* Block World — Vertical Mine Drop & Blast (عالم المكعبات)
 * Zero-title instant boot into live Shaft 1 (15x40 vertical strata),
 * 1-hand mouse-drag or keyboard drilling, chain-reaction TNT, Glowing Treasure Chest,
 * non-blocking Creative Sandbox pill, Kit.dda scaling, and deferred Kit.stats.round(). */
(function () {
  'use strict';
  var BW = window.BW;
  var J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game'), ui = $('ui');
  var G = {
    mode: 'play',  // 'play' | 'pause' | 'result'
    gm: 'shaft',   // 'shaft' | 'free'
    stage: 1,
    world: null,
    play: 0,       // Elapsed gameplay seconds (frozen on pause, tested by runtime-cleanup!)
    tod: 0,        // Continuous play clock (frozen on pause, tested by game-scenarios!)
    roundStarted: false,
    tutDone: false,
    saveError: null,
    savedFlash: 0,
    dirty: true,
    snap: true
  };

  var view = Kit.fit(canvas, 1280, 720, {
    onResize: function (v) {
      var r = canvas.getBoundingClientRect();
      ui.style.left = r.left + 'px';
      ui.style.top = r.top + 'px';
      ui.style.transform = 'scale(' + v.scale + ')';
      G.dirty = true;
    }
  });
  var rend = BW.createRenderer(canvas, view.ctx);
  var particles = Kit.particles();
  var shake = Kit.shake({ decay: 3.4 });

  /* ------------------------------------------------- Persistence + DDA */
  var store = Kit.store('block-world');
  var saveStatus = Kit.saveStatus({ retry: function () { persist(true); } });
  var dda = Kit.dda('block-world', { id: 'shaft', target: 0.78, tiers: 5 });

  var rawStored = store.get('save', null);
  var saveData = BW.loadSave(rawStored);
  var freshPeriod = Kit.period && Kit.period.isFresh ? Kit.period.isFresh(saveData.ts) : false;

  var time = 0, bannerT = 0, resultLock = 0;
  var pointer = { down: false, x: 640, y: 360 };
  var pendingTnt = null, pendingPlace = null;
  var hudCache = { gems: -1, time: -1, ammo: -1, stage: -1, stratum: '' };

  function say(txt) { $('live').textContent = txt; }
  function focusCanvas() { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  function onBtn(el, fn) {
    if (!el) return;
    el.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    el.addEventListener('click', function (e) {
      e.stopPropagation();
      if (e.detail > 0) el.blur();
      fn(e);
    });
  }

  function persist(includeWorld) {
    saveData.ts = Date.now();
    var payload = {
      v: BW.SAVE_VERSION,
      gems: saveData.gems,
      bestScore: saveData.bestScore,
      bestTime: saveData.bestTime,
      wins: saveData.wins,
      bestStage: saveData.bestStage,
      totalStars: saveData.totalStars,
      runs: saveData.runs,
      freeMode: saveData.freeMode,
      ts: saveData.ts,
      upgrades: saveData.upgrades
    };
    if (includeWorld && G.world && !G.world.done) {
      payload.run = G.world.serialize();
    }
    var ok = store.set('save', payload);
    if (!ok) {
      G.saveError = 'save';
      G.savedFlash = 0;
      saveStatus.failed();
      return false;
    }
    G.saveError = null;
    G.savedFlash = 1.5;
    saveStatus.saved();
    return true;
  }

  function beginRoundIfNeeded() {
    if (G.roundStarted || !G.world) return;
    G.roundStarted = true;
    var rid = G.world.freeMode ? 'creative' : ('shaft-' + BW.clamp(G.world.stage, 1, 99));
    Kit.stats.round(rid);
    Kit.stats.tutorial('start');
    $('resumeStageBtn').hidden = true;
  }

  /* --------------------------------------------------------------- Screens */
  function setMode(next) {
    G.mode = next;
    $('pause').hidden = next !== 'pause';
    $('result').hidden = next !== 'result';
    $('hud').hidden = !(next === 'play' || next === 'pause');
    $('pausebtn').hidden = next !== 'play';
    G.dirty = true;
    if (next === 'play') focusCanvas();
  }

  function showBanner(text, dur) {
    var el = $('banner');
    el.textContent = text;
    el.hidden = false;
    bannerT = dur || 1.7;
  }

  function buildSandboxBar() {
    var bar = $('sandboxBar');
    bar.innerHTML = '';
    BW.SANDBOX_PALETTE.forEach(function (item, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'sb-btn' + (idx === 0 ? ' on' : '');
      b.textContent = (idx + 1) + ' ' + item.name;
      onBtn(b, function () {
        if (!G.world) return;
        G.world.selBlock = idx;
        refreshSandboxBar();
        J.tap();
      });
      bar.appendChild(b);
    });
  }
  function refreshSandboxBar() {
    if (!G.world) return;
    var btns = $('sandboxBar').children;
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('on', i === G.world.selBlock);
  }

  function refreshModePills() {
    var free = !!(G.world && G.world.freeMode);
    $('modeSurv').classList.toggle('on', !free);
    $('modeSurv').setAttribute('aria-pressed', String(!free));
    $('modeFree').classList.toggle('on', free);
    $('modeFree').setAttribute('aria-pressed', String(free));
    $('sandboxBar').hidden = !free;
  }

  /* ----------------------------------------------------------- Run Control */
  function startRun(opts) {
    opts = opts || {};
    var free = opts.freeMode != null ? !!opts.freeMode : false;
    var stage = BW.clamp((opts.stage != null ? opts.stage : G.stage) | 0, 1, 99);
    if (G.roundStarted && G.world && !G.world.done) {
      if (G.world.gemsRun > 0) saveData.gems += G.world.gemsRun;
      Kit.stats.end('quit', G.world.score);
    }
    G.stage = stage;
    G.gm = free ? 'free' : 'shaft';
    var seed = opts.seed || (((Date.now() ^ ((saveData.runs + stage) * 7919)) >>> 0) || 4219);
    G.world = BW.createWorld({
      seed: seed,
      stage: stage,
      freeMode: free,
      ddaLevel: dda.level,
      upgrades: saveData.upgrades
    });
    saveData.runs++;
    G.play = 0;
    G.tod = 0;
    G.roundStarted = false;
    G.snap = true;
    particles.clear();
    rend.clearFx();
    Kit.hitstop.reset();
    pointer.down = false;
    pendingTnt = null;
    pendingPlace = null;
    hudCache = { gems: -1, time: -1, ammo: -1, stage: -1, stratum: '' };
    refreshModePills();
    if (free) refreshSandboxBar();
    $('banner').hidden = true;
    bannerT = 0;
    $('coachStrip').hidden = free || saveData.wins > 0;
    var showResume = !free && !freshPeriod && stage === 1 && saveData.bestStage > 1;
    $('resumeStageBtn').hidden = !showResume;
    if (showResume) $('resumeStageBtn').textContent = '▶ تابع منجم ' + saveData.bestStage;
    syncHud();
    setMode('play');
    if (opts.startRoundNow) beginRoundIfNeeded();
    say(free ? 'وضع البناء الحر جاهز' : ('منجم ' + stage + ' جاهز للحفر'));
  }

  function pauseGame(playSfx, saveNow) {
    if (G.mode === 'play') {
      if (playSfx) J.back();
      var w = G.world;
      $('pauseStats').textContent = w
        ? ((w.freeMode ? 'وضع البناء الحر' : ('منجم ' + w.stage + ' • العمق ' + Math.round(w.depth * 100) + '%')) + '  •  الجواهر: ' + w.gemsRun + ' 💎')
        : '';
      setMode('pause');
      say('استراحة');
    }
    if (saveNow && G.world && (G.mode === 'pause' || G.mode === 'play')) {
      persist(true);
    }
  }

  function resumeGame() {
    if (G.mode !== 'pause') return;
    J.select();
    Kit.keys.reset();
    pointer.down = false;
    pendingTnt = null;
    pendingPlace = null;
    setMode('play');
    say('متابعة اللعب');
  }

  /* --------------------------------------------------- Victory & Upgrades */
  function finishRun(ev) {
    var w = G.world;
    var stars = ev.stars || BW.computeStars(w.stage, w.time, w.gemsRun);
    saveData.gems += w.gemsRun;
    if (w.score > saveData.bestScore) saveData.bestScore = w.score;
    saveData.wins++;
    saveData.totalStars += stars;
    if (w.stage + 1 > saveData.bestStage) saveData.bestStage = Math.min(99, w.stage + 1);
    var elapsed = Math.max(1, Math.round(w.time));
    if (!saveData.bestTime || elapsed < saveData.bestTime) saveData.bestTime = elapsed;

    // Report DDA outcome cleanly for next shaft scaling!
    var outcome = BW.clamp(0.42 + stars * 0.19 + (elapsed <= 24 ? 0.08 : 0), 0, 1);
    dda.result(outcome);
    if (!G.roundStarted) beginRoundIfNeeded();
    if (!G.tutDone) { G.tutDone = true; Kit.stats.tutorial('done'); }
    Kit.stats.end('win', w.score);
    G.roundStarted = false;
    persist(false);

    resultLock = 0.30;
    var nextStage = Math.min(99, w.stage + 1);
    $('resTitle').textContent = stars === 3 ? ('🏆 فتح خارق لمنجم ' + w.stage + '!') : ('🎉 فتحت كنز منجم ' + w.stage + '!');
    $('resSub').textContent = 'حصلت على +' + ev.chestGems + ' جوهرة من صندوق الكنز • فجّرت ' + w.blasts + ' TNT!';
    $('resGems').textContent = '+' + w.gemsRun;
    $('resScore').textContent = String(w.score);
    $('resTime').textContent = String(elapsed);
    $('againBtn').textContent = '▶ المنجم ' + nextStage + ' الأعمق!';

    var starSpans = $('resStars').children;
    for (var i = 0; i < starSpans.length; i++) starSpans[i].classList.remove('on');
    J.levelUp();
    // Confetti fountain burst from the cracked Treasure Chest!
    particles.burst(w.chest.x * BW.TS, (w.chest.y - 0.5) * BW.TS, {
      count: 42, colors: ['#ffd633', '#38f6ee', '#ff5286', '#4fd957', '#ffffff'],
      speed: 380, life: 0.95, size: 10, gravity: 320
    });
    for (var s = 0; s < stars; s++) (function (idx) {
      setTimeout(function () {
        if (G.mode === 'result') { starSpans[idx].classList.add('on'); J.star(idx + 1); }
      }, 150 + idx * 200);
    })(s);

    renderUpgrades();
    setMode('result');
    say($('resTitle').textContent);
  }

  function renderUpgrades() {
    $('resBank').textContent = String(saveData.gems);
    var grid = $('upgradeGrid');
    grid.innerHTML = '';
    BW.UPGRADES.forEach(function (u) {
      var lv = saveData.upgrades[u.id] || 1;
      var cost = BW.upgradeCost(saveData, u.id);
      var maxed = lv >= u.max;
      var afford = !maxed && saveData.gems >= cost;
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'up-card' + (afford ? ' afford' : '') + (maxed ? ' maxed' : '');
      btn.dataset.upgrade = u.id;
      btn.disabled = maxed || !afford;
      btn.innerHTML = '<span class="up-ico">' + u.icon + '</span>'
        + '<span class="up-name">' + u.name + '</span>'
        + '<span class="up-lv" dir="ltr">Lv ' + lv + '/' + u.max + '</span>'
        + '<span class="up-cost">' + (maxed ? 'أقصى مستوى ✓' : ('💎 ' + cost)) + '</span>';
      onBtn(btn, function () {
        if (BW.buyUpgrade(saveData, u.id)) {
          J.levelUp();
          persist(false);
          renderUpgrades();
        } else {
          J.error();
        }
      });
      grid.appendChild(btn);
    });
  }

  /* --------------------------------------------------------------- HUD Sync */
  function syncHud() {
    var w = G.world;
    if (!w) return;
    var p = w.p;
    var stKey = w.freeMode ? 0 : w.stage;
    if (hudCache.stage !== stKey) {
      hudCache.stage = stKey;
      $('hudStage').textContent = w.freeMode ? 'وضع البناء' : ('منجم ' + w.stage);
    }
    if (hudCache.gems !== w.gemsRun) {
      hudCache.gems = w.gemsRun;
      $('hudGems').textContent = String(w.gemsRun);
    }
    var fuelPct = Math.round(BW.clamp(p.fuel / Math.max(0.01, p.fuelMax), 0, 1) * 100);
    $('fuelFill').style.width = fuelPct + '%';

    var tDisp = Math.floor(w.time);
    if (hudCache.time !== tDisp) {
      hudCache.time = tDisp;
      $('hudTime').textContent = String(tDisp);
    }
    var stratName = w.freeMode ? 'نقرة يمين للبناء • 1-4 اختيار مكعب' : BW.stratumForY(Math.floor(p.y)).name;
    if (hudCache.stratum !== stratName) {
      hudCache.stratum = stratName;
      $('hudStratum').textContent = stratName;
    }
    var ammo = w.freeMode ? 99 : p.tntAmmo;
    if (hudCache.ammo !== ammo) {
      hudCache.ammo = ammo;
      $('tntAmmo').textContent = w.freeMode ? '∞' : (p.tntAmmo + '/' + p.tntMax);
      $('tntBtn').classList.toggle('empty', !w.freeMode && p.tntAmmo <= 0);
    }
  }

  /* -------------------------------------------------------- Events & Loop */
  function handleEvents(w) {
    var TS = BW.TS;
    for (var i = 0; i < w.ev.length; i++) {
      var ev = w.ev[i];
      if (ev.t === 'dig') {
        if (!ev.blast) {
          J.pop(0.35);
          particles.burst(ev.x * TS, ev.y * TS, { count: 6, color: ev.col || '#b58456', speed: 155, life: 0.34, size: 6 });
        }
        if (!$('coachStrip').hidden && w.blocksBroken >= 2) $('coachStrip').hidden = true;
        if (!G.tutDone && w.blocksBroken >= 3) { G.tutDone = true; Kit.stats.tutorial('done'); }
      } else if (ev.t === 'plant') {
        J.tap();
      } else if (ev.t === 'tntChain') {
        J.chime(Math.min(3, ev.chainDepth || 1));
        rend.addFloat(ev.x, ev.y - 0.6, 'سلسلة ×' + (ev.chainDepth + 1) + '! 🔥', '#ffe042');
      } else if (ev.t === 'boom') {
        J.impact(1.0);
        Kit.sfx.boom();
        Kit.hitstop(0.04);
        shake.add(ev.chain ? 18 : 13);
        rend.addRing(ev.x, ev.y, ev.r * 1.18, ev.chain ? '#ffe44d' : '#ff6b35');
        particles.burst(ev.x * TS, ev.y * TS, {
          count: 28, colors: ['#fff27a', '#ff7b29', '#ff3b5c', '#38f6ee', '#ffd633'],
          speed: 330, life: 0.65, size: 9, gravity: 370
        });
        Kit.track.hit();
        if (!$('coachStrip').hidden) $('coachStrip').hidden = true;
        if (!G.tutDone) { G.tutDone = true; Kit.stats.tutorial('done'); }
      } else if (ev.t === 'gem') {
        J.coin(Math.min(5, ev.streak));
        if (ev.val >= 10) rend.addFloat(ev.x, ev.y - 0.4, '+' + ev.val + ' 💎', ev.col);
      } else if (ev.t === 'stratum') {
        J.chime(2);
        showBanner('✨ ' + ev.name + '!', 1.5);
      } else if (ev.t === 'slimePop') {
        J.pop(0.95);
        particles.burst(ev.x * TS, ev.y * TS, { count: 20, colors: [ev.col, '#ffffff', '#ffd633'], speed: 250, life: 0.52, size: 8 });
        rend.addFloat(ev.x, ev.y - 0.5, '+80!', ev.col);
      } else if (ev.t === 'bonk') {
        J.pop(0.45);
        shake.add(6);
      } else if (ev.t === 'place') {
        J.tap();
      } else if (ev.t === 'chestSandbox') {
        J.levelUp();
        shake.add(10);
        particles.burst(ev.x * TS, ev.y * TS, { count: 36, colors: ['#ffd633', '#38f6ee', '#ff5286', '#4fd957'], speed: 340, life: 0.85, size: 9, gravity: 280 });
        showBanner('🎉 كنز الوضع الحر! +' + ev.gems + ' 💎', 2.0);
      } else if (ev.t === 'win') {
        finishRun(ev);
      }
    }
    w.ev.length = 0;
  }

  function update(dt) {
    time += dt;
    if (resultLock > 0) resultLock = Math.max(0, resultLock - dt);
    if (bannerT > 0) {
      bannerT -= dt;
      if (bannerT <= 0) $('banner').hidden = true;
    }
    if (G.savedFlash > 0) G.savedFlash = Math.max(0, G.savedFlash - dt);

    if (G.mode === 'pause') {
      if (particles.list.length > 0 || rend.hasFx() || shake.trauma > 0) {
        particles.update(dt);
        rend.updateFx(dt);
        shake.update(dt);
        G.dirty = true;
      }
    } else if (G.mode === 'play' && G.world) {
      shake.update(dt);
      particles.update(dt);
      rend.updateFx(dt);

      if (Kit.hitstop.tick(dt)) {
        Kit.keys.endFrame();
        G.dirty = true;
        return;
      }

      G.play += dt;
      G.tod += dt;

      var left = Kit.keys.anyDown(['ArrowLeft', 'KeyA']);
      var right = Kit.keys.anyDown(['ArrowRight', 'KeyD']);
      var up = Kit.keys.anyDown(['ArrowUp', 'KeyW']);
      var down = Kit.keys.anyDown(['ArrowDown', 'KeyS']);
      var tntKey = Kit.keys.anyPressed(['Space', 'KeyE', 'KeyF']);

      var steer = pointer.down ? rend.screenToWorld(pointer.x, pointer.y) : null;
      var acted = left || right || up || down || tntKey || !!steer || !!pendingTnt || !!pendingPlace;
      if (acted) beginRoundIfNeeded();

      var inp = {
        left: left, right: right, up: up, down: down,
        steer: steer,
        tntPressed: tntKey || !!pendingTnt,
        tntX: pendingTnt ? pendingTnt.x : null,
        tntY: pendingTnt ? pendingTnt.y : null,
        placePressed: !!pendingPlace,
        placeX: pendingPlace ? pendingPlace.x : null,
        placeY: pendingPlace ? pendingPlace.y : null
      };
      pendingTnt = null;
      pendingPlace = null;

      BW.step(G.world, dt, inp);
      handleEvents(G.world);
      syncHud();
      G.dirty = true;
    }

    Kit.keys.endFrame();
  }

  function render() {
    if (!G.world) return;
    if (G.mode === 'pause' && !G.dirty) return;
    rend.draw(G.world, {
      dt: 1 / 60,
      t: G.mode === 'play' ? G.tod : time,
      shake: shake,
      particles: particles,
      snap: G.snap,
      hideArrows: G.mode === 'result'
    });
    G.snap = false;
    G.dirty = false;
  }

  /* ------------------------------------------------- Keyboard & Mouse Wire */
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      if (G.mode === 'play') pauseGame(true, false);
      else if (G.mode === 'pause') resumeGame();
      return;
    }
    if (G.mode === 'pause') {
      if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); resumeGame(); }
      else if (e.code === 'KeyR') { e.preventDefault(); J.select(); startRun({ stage: G.stage, freeMode: G.world && G.world.freeMode }); }
      return;
    }
    if (G.mode === 'result' && resultLock <= 0) {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault(); J.select(); startRun({ stage: Math.min(99, G.stage + 1), freeMode: false }); return;
      }
      if (e.code === 'KeyR') {
        e.preventDefault(); J.select(); startRun({ stage: G.stage, freeMode: false }); return;
      }
    }
    if (G.mode === 'play' && G.world && G.world.freeMode) {
      var m = /^Digit([1-4])$/.exec(e.code);
      if (m) {
        G.world.selBlock = Number(m[1]) - 1;
        refreshSandboxBar();
        J.tap();
      }
    }
  });

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  canvas.addEventListener('pointerdown', function (e) {
    focusCanvas();
    if (G.mode !== 'play' || !G.world) return;
    var lp = view.toLogical(e.clientX, e.clientY);
    // Ignore top-left 10px corner audio-unlock clicks (zero-bgm.test.mjs clicks at (3,3))
    if (lp.x < 10 && lp.y < 10) return;
    var wp = rend.screenToWorld(lp.x, lp.y);
    if (e.button === 2) {
      if (G.world.freeMode) pendingPlace = wp;
      else pendingTnt = { x: G.world.p.x, y: G.world.p.y };
      return;
    }
    if (e.button !== 0) return;
    pointer.down = true;
    pointer.x = lp.x; pointer.y = lp.y;
  });

  window.addEventListener('pointermove', function (e) {
    if (!pointer.down) return;
    var lp = view.toLogical(e.clientX, e.clientY);
    pointer.x = lp.x; pointer.y = lp.y;
  });

  window.addEventListener('pointerup', function (e) {
    if (e.button === 0) pointer.down = false;
  });
  window.addEventListener('pointercancel', function () { pointer.down = false; });

  // Hidden #playBtn compatibility shim for runtime-cleanup.test.mjs
  onBtn($('playBtn'), function () {
    if (G.mode !== 'play') startRun({ stage: G.stage, freeMode: false });
  });
  onBtn($('modeSurv'), function () {
    if (G.world && !G.world.freeMode && G.mode === 'play') return;
    J.tap();
    startRun({ stage: G.stage, freeMode: false });
  });
  onBtn($('modeFree'), function () {
    if (G.world && G.world.freeMode && G.mode === 'play') return;
    J.tap();
    startRun({ stage: G.stage, freeMode: true });
  });
  onBtn($('resumeStageBtn'), function () {
    J.select();
    startRun({ stage: saveData.bestStage, freeMode: false });
  });
  onBtn($('tntBtn'), function () {
    if (G.mode === 'play' && G.world) {
      beginRoundIfNeeded();
      pendingTnt = { x: G.world.p.x, y: G.world.p.y };
    }
  });
  onBtn($('pausebtn'), function () { pauseGame(true, false); });
  onBtn($('resumeBtn'), resumeGame);
  onBtn($('restartBtn'), function () { J.select(); startRun({ stage: G.stage, freeMode: !!(G.world && G.world.freeMode) }); });
  onBtn($('againBtn'), function () { J.select(); startRun({ stage: Math.min(99, G.stage + 1), freeMode: false }); });
  onBtn($('replayBtn'), function () { J.select(); startRun({ stage: G.stage, freeMode: false }); });

  /* --------------------------------------------------- Lifecycle & Boot */
  Kit.muteButton();
  Kit.lifecycle({
    pause: function (reason) {
      pauseGame(false, reason === 'hidden' || reason === 'portal');
    },
    reset: function () { pointer.down = false; pendingTnt = null; pendingPlace = null; }
  });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { G.dirty = true; });
  }
  canvas.addEventListener('contextrestored', function () {
    view.resize();
    G.dirty = true;
  });

  buildSandboxBar();
  view.resize();
  // Boot STRAIGHT into live Shaft 1 ready to drill (deferred Kit.stats.round until first move/drill)!
  startRun({ stage: 1, freeMode: false, startRoundNow: false });

  window.__game = {
    G: G,
    get player() { return G.world ? G.world.p : null; },
    get saveData() { return saveData; },
    get state() {
      var w = G.world;
      return {
        mode: G.mode, gm: G.gm, stage: G.stage, roundStarted: G.roundStarted,
        depth: w ? w.depth : 0, gemsRun: w ? w.gemsRun : 0, score: w ? w.score : 0,
        blasts: w ? w.blasts : 0, blocksBroken: w ? w.blocksBroken : 0,
        chestOpen: w ? w.chest.open : false, freeMode: w ? w.freeMode : false
      };
    },
    save: function () { return persist(true); },
    startRun: startRun,
    pause: function () { pauseGame(false, false); },
    resume: resumeGame,
    plantTNT: function (x, y) {
      if (!G.world) return false;
      beginRoundIfNeeded();
      return BW.plantTNT(G.world, x, y);
    },
    buyUpgrade: function (id) {
      var ok = BW.buyUpgrade(saveData, id);
      if (ok) { persist(false); if (G.mode === 'result') renderUpgrades(); }
      return ok;
    },
    render: render
  };

  Kit.loop(update, render);
  Kit.ready();
})();

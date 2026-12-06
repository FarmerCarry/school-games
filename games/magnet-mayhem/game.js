/* Magnet Mayhem (فوضى المغناطيس) — UI Controller, Kit Integration, HUD, Garage Shop & Input. */
(function () {
  'use strict';
  var Kit = window.Kit, MM = window.MM, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, MM.W, MM.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('magnet-mayhem');
  var dda = Kit.dda('magnet-mayhem', { id: 'main', start: 0.3, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.5 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = MM.loadSave(store.get('save1', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    var ok = store.set('save1', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'title'; // 'title' | 'play' | 'pause' | 'result' | 'shop'
  var world = MM.create({ demo: true, skin: save.skin, seed: 2026 });
  var popups = [];
  var idleSec = 0;
  var titleIdle = 0;
  var tipTimer = 0;
  var resultLock = 0;
  var roundOpen = false;
  var matchSeed = 100;
  var dirtyRender = true;

  // Input state (cleared cleanly on pause/reset)
  var pointerActive = false;
  var pointerAttract = false;
  var pointerX = MM.W * 0.5;
  var pointerY = MM.H * 0.5;
  var p1AttractKeyDown = false;
  var p2AttractKeyDown = false;
  var p1ReleaseQueue = false;
  var p2ReleaseQueue = false;

  var PRAISE = ['ضربة خارقة!', 'رائع!', 'ممتاز!', 'طيران مذهل!', 'بوم! ⚡'];

  function resetInput() {
    pointerActive = false;
    pointerAttract = false;
    p1AttractKeyDown = false;
    p2AttractKeyDown = false;
    p1ReleaseQueue = false;
    p2ReleaseQueue = false;
    Kit.keys.reset();
  }

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffd23f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 12) popups.shift();
  }

  function setScreen(next) {
    screen = next;
    dirtyRender = true;
    $('scrTitle').hidden = next !== 'title';
    $('hud').hidden = next !== 'play' && next !== 'pause';
    $('btnPause').hidden = next !== 'play' && next !== 'pause';
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrShop').hidden = next !== 'shop';
    if (next !== 'play') $('hudTip').hidden = true;
    titleIdle = 0;
    $('titleCue').hidden = true;
    $('btnPlay').classList.remove('nudge');
    if (next === 'title') syncTitle();
    if (next === 'shop') renderShop();
  }

  function syncTitle() {
    $('titleCoins').textContent = Kit.fmt(save.coins);
    $('titleBest').textContent = Kit.fmt(save.bestScore);
    $('titleSkinIco').textContent = MM.SHOP_ITEMS[save.skin].icon;
  }

  var hudEl = {
    soloBar: $('hudSoloBar'), duoBar: $('hudDuoBar'),
    duoKo1: $('duoKo1'), duoKo2: $('duoKo2'), duoTimer: $('hudDuoTimer'),
    score: $('hudScore'), timer: $('hudTimer'), wave: $('hudWave'),
    orbit: $('hudOrbit'), combo: $('hudCombo'), comboVal: $('hudComboVal')
  };
  var hudPrev = {
    duo: null, ko1: null, ko2: null, secs: null, urgent: null,
    score: null, wave: null, orbit: null, showCombo: null, combo: null
  };
  function syncHud() {
    var duo = !!world.duo;
    if (hudPrev.duo !== duo) {
      hudPrev.duo = duo;
      hudEl.soloBar.hidden = duo;
      hudEl.duoBar.hidden = !duo;
      hudPrev.secs = null; hudPrev.urgent = null;
    }

    var secs = Math.ceil(world.timeLeft);
    var urgent = world.timeLeft <= 10;

    if (duo) {
      if (hudPrev.ko1 !== world.duoKos[0]) { hudPrev.ko1 = world.duoKos[0]; hudEl.duoKo1.textContent = String(world.duoKos[0]); }
      if (hudPrev.ko2 !== world.duoKos[1]) { hudPrev.ko2 = world.duoKos[1]; hudEl.duoKo2.textContent = String(world.duoKos[1]); }
      if (hudPrev.secs !== secs) { hudPrev.secs = secs; hudEl.duoTimer.textContent = String(secs); }
      if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.duoTimer.classList.toggle('urgent', urgent); }
      if (hudPrev.showCombo !== false) { hudPrev.showCombo = false; hudEl.combo.hidden = true; }
    } else {
      var p1 = world.bots[0];
      var orb = p1 ? p1.orbitCount : 0;
      if (hudPrev.score !== world.score) { hudPrev.score = world.score; hudEl.score.textContent = Kit.fmt(world.score); }
      if (hudPrev.secs !== secs) { hudPrev.secs = secs; hudEl.timer.textContent = String(secs); }
      if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.timer.classList.toggle('urgent', urgent); }
      if (hudPrev.wave !== world.wave) { hudPrev.wave = world.wave; hudEl.wave.textContent = world.wave + '/5'; }
      if (hudPrev.orbit !== orb) { hudPrev.orbit = orb; hudEl.orbit.textContent = String(orb); }
      var showCombo = world.combo >= 2;
      if (hudPrev.showCombo !== showCombo) { hudPrev.showCombo = showCombo; hudEl.combo.hidden = !showCombo; }
      if (showCombo && hudPrev.combo !== world.combo) { hudPrev.combo = world.combo; hudEl.comboVal.textContent = String(world.combo); }
    }
  }

  function startMatch(opts) {
    opts = opts || {};
    var duo = !!opts.duo;
    var seed = opts.seed != null ? opts.seed : (++matchSeed * 7919);
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    resetInput();
    idleSec = 0;
    tipTimer = duo ? 0 : 2.8;

    world = MM.create({
      duo: duo,
      demo: false,
      dda: duo ? 0.5 : dda.level,
      skin: save.skin,
      seed: seed,
      matchTime: opts.matchTime || MM.MATCH_TIME,
      winKos: opts.winKos || MM.DUO_WIN_KOS
    });

    if (roundOpen) Kit.stats.end('quit');
    Kit.stats.round(duo ? 'duo' : 'solo');
    roundOpen = true;
    setScreen('play');
    $('hudTip').hidden = tipTimer <= 0;
    syncHud();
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
    resetInput();
    world = MM.create({ demo: true, skin: save.skin, seed: (++matchSeed * 3571) });
    setScreen('title');
  }

  function pauseGame() {
    if (screen !== 'play') return;
    resetInput();
    setScreen('pause');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    resetInput();
    setScreen('play');
    $('hudTip').hidden = tipTimer <= 0;
  }

  function showResult(res) {
    if (roundOpen) {
      if (res.duo) {
        Kit.stats.end('end');
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.score);
        var perf = Kit.clamp(res.score / 800, 0, 1);
        dda.result(res.won ? Math.max(0.75, perf) : Math.min(0.45, perf));
      }
      roundOpen = false;
    }
    MM.applyResult(save, res);
    persist();
    resultLock = 0.35;

    $('resSoloBox').hidden = res.duo;
    $('resDuoBox').hidden = !res.duo;

    if (res.duo) {
      if (res.winner === 2) {
        $('resTitle').textContent = 'تعادل مشوّق! ⚡';
        $('resSub').textContent = 'كلا اللاعبَين أبطال المغناطيس!';
      } else {
        $('resTitle').textContent = res.winner === 0 ? 'فاز اللاعب 1! 🏆' : 'فاز اللاعب 2! 🏆';
        $('resSub').textContent = 'مبارزة مغناطيسية رائعة!';
      }
      $('resDuo1').textContent = String(res.duoKos[0]);
      $('resDuo2').textContent = String(res.duoKos[1]);
    } else {
      $('resTitle').textContent = res.bossDefeated ? 'هزمت العملاق المغناطيسي! 🏆' : (res.won ? 'فوز مغناطيسي! 🏆' : 'محاولة رائعة! ⚡');
      $('resSub').textContent = res.won ? 'أنت بطل مختبر الاختراعات!' : 'اجمع البراغي وأطلق الدفع الخارق!';
      $('resScore').textContent = Kit.fmt(res.score);
      $('resKos').textContent = String(res.kos);
      $('resWave').textContent = String(res.wave);
      $('resBest').textContent = Kit.fmt(save.bestScore);
    }

    $('resCoins').textContent = '+' + Kit.fmt(res.coins);
    $('resWallet').textContent = Kit.fmt(save.coins);

    // Next-unlock progress bar on result screen
    var nextItem = null;
    for (var i = 0; i < MM.SHOP_ITEMS.length; i++) {
      if (save.owned.indexOf(i) === -1) { nextItem = MM.SHOP_ITEMS[i]; break; }
    }
    var wrap = $('resNextWrap');
    if (nextItem) {
      wrap.hidden = false;
      var pct = Math.min(100, Math.round((save.coins / nextItem.cost) * 100));
      var need = Math.max(0, nextItem.cost - save.coins);
      $('resNextLabel').textContent = need === 0
        ? ('جاهز لفتح ' + nextItem.icon + ' ' + nextItem.name + '!')
        : ('ينقصك ' + need + ' 🪙 لفتح ' + nextItem.icon + ' ' + nextItem.name);
      $('resNextFill').style.width = pct + '%';
    } else {
      wrap.hidden = true;
    }

    setScreen('result');
    if (J) {
      if (res.won || res.duo) J.levelUp();
      else J.fail();
    }
  }

  function renderShop() {
    $('shopCoins').textContent = Kit.fmt(save.coins);
    var grid = $('shopGrid');
    grid.innerHTML = '';
    for (var i = 0; i < MM.SHOP_ITEMS.length; i++) {
      (function (idx) {
        var it = MM.SHOP_ITEMS[idx];
        var owned = save.owned.indexOf(idx) !== -1;
        var active = save.skin === idx;
        var canBuy = !owned && save.coins >= it.cost;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'shop-card' + (active ? ' active' : '') + (owned ? ' owned' : '') + (canBuy ? ' afford' : '');
        card.setAttribute('data-skin', String(idx));
        card.innerHTML =
          '<span class="shop-ico">' + it.icon + '</span>' +
          '<span class="shop-name">' + it.name + '</span>' +
          '<span class="shop-tag" dir="ltr">' + (active ? '✓' : (owned ? 'اختر' : ('🪙 ' + it.cost))) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = MM.buyItem(save, idx);
          if (res === 'buy' || res === 'equip') {
            if (world.bots[0]) world.bots[0].skin = save.skin;
            world.skin = save.skin;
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
    if (screen !== 'play') return; // Zero SFX on title/demo/pause!
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'grab') {
        if (J) J.pop(0.42);
      } else if (e.type === 'gear') {
        if (J) J.coin(1);
        if (e.by === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 9, speed: 180, colors: ['#ffd23f', '#fff7bd'], size: 6, life: 0.35, gravity: 0 });
        if (e.pts) addPopup(e.x, e.y - 22, '+' + e.pts + ' ⚙', '#ffd23f', 24);
      } else if (e.type === 'overcharge') {
        if (J) J.chime(3);
        if (e.by === 0) Kit.track.hit();
        shake.add(7);
        particles.burst(e.x, e.y, { count: 22, speed: 300, colors: ['#3ddc84', '#ffd23f', '#fff'], size: 7, life: 0.5, gravity: 0 });
        addPopup(e.x, e.y - 34, 'شحن خارق! ⚡', '#3ddc84', 30);
      } else if (e.type === 'repel') {
        if (J) J.whoosh(e.power);
        if (e.count > 0) shake.add(5 + Math.min(7, e.count * 1.4));
        particles.burst(e.x, e.y, { count: 10 + e.count * 2, speed: 260, colors: ['#38d2ff', '#ffd23f', '#fff'], size: 6, life: 0.34, gravity: 0 });
      } else if (e.type === 'bonk') {
        Kit.hitstop(e.power > 0.85 ? 0.045 : 0.025);
        shake.add(8 * e.power);
        if (J) {
          J.impact(e.power);
          if (e.combo >= 2) J.streak(Math.min(10, e.combo));
        }
        if (e.by === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 14, speed: 290, colors: ['#ffd23f', '#ff5263', '#4be0ff', '#fff'], size: 7, life: 0.42, gravity: 0 });
        if (e.kind === 'anvil') addPopup(e.x, e.y - 30, 'السندان الذهبي! 💥', '#ffd23f', 30);
        else if (e.combo >= 3) addPopup(e.x, e.y - 26, PRAISE[e.combo % PRAISE.length], '#ffd23f', 26);
      } else if (e.type === 'bumper') {
        if (J) J.pop(0.75);
        shake.add(e.zap ? 7 : 3);
        particles.burst(e.x, e.y, { count: 10, speed: 240, colors: ['#ffd23f', '#4be0ff', '#fff'], size: 6, life: 0.35, gravity: 0 });
        if (e.zap && e.pts) addPopup(e.x, e.y - 26, 'صدمة +' + e.pts + ' ⚡', '#5ce1ff', 24);
      } else if (e.type === 'wall' || e.type === 'bump') {
        if (J) J.tap();
      } else if (e.type === 'ko') {
        Kit.hitstop(e.boss ? 0.075 : 0.05);
        shake.add(e.boss ? 18 : 13);
        if (J) J.chime(e.boss ? 3 : 2);
        if (e.by === 0) Kit.track.hit();
        particles.burst(e.x, e.y, {
          count: e.boss ? 42 : 26,
          speed: e.boss ? 460 : 380,
          colors: ['#ffd23f', '#ff5263', '#38d2ff', '#3ddc84', '#fff'],
          size: 9,
          life: 0.72,
          gravity: 0
        });
        var koLbl = e.boss ? 'هزمت العملاق! +500 🏆' : (e.pit ? ('إقصاء خارج الحلبة! +' + (e.pts || 180)) : ('بوم! +' + (e.pts || 120)));
        addPopup(e.x, e.y - 28, koLbl, '#ffd23f', e.boss ? 34 : 28);
      } else if (e.type === 'playerKO') {
        shake.add(12);
        if (J) J.fail();
        if (!world.duo) Kit.track.miss();
        particles.burst(e.x, e.y, { count: 18, speed: 280, colors: ['#ff5263', '#fff', '#5cd4ff'], size: 8, life: 0.5, gravity: 0 });
        addPopup(e.x, e.y - 24, 'انتبه للحفرة! 🧲', '#ff7585', 26);
      } else if (e.type === 'specialSpawn' || e.type === 'bossSpawn') {
        Kit.track.cue();
        if (J) J.chime(e.type === 'bossSpawn' ? 3 : 1);
        if (e.type === 'bossSpawn') {
          shake.add(10);
          addPopup(MM.W * 0.5, 220, 'العملاق المغناطيسي وصل! ⚡', '#ff5263', 34);
        } else if (e.kind === 'anvil') {
          addPopup(e.x, e.y - 26, 'السندان الذهبي!', '#ffd23f', 24);
        } else if (e.kind === 'battery') {
          addPopup(e.x, e.y - 26, 'بطارية شحن ⚡', '#3ddc84', 24);
        }
      } else if (e.type === 'wave') {
        if (J) J.star(Math.min(3, e.wave - 1));
      } else if (e.type === 'matchEnd') {
        showResult(e.result);
      }
    }
  }

  // Keyboard bindings (guarded by Kit.isGameKeyEvent!)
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
      if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'ShiftLeft') {
        e.preventDefault();
        p1AttractKeyDown = true;
        idleSec = 0;
      } else if (world.duo && (e.code === 'Enter' || e.code === 'Slash' || e.code === 'ShiftRight')) {
        e.preventDefault();
        p2AttractKeyDown = true;
        idleSec = 0;
      } else if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' ||
          e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
        idleSec = 0;
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (screen !== 'play') return;
    if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'ShiftLeft') {
      if (p1AttractKeyDown) {
        p1AttractKeyDown = false;
        p1ReleaseQueue = true;
      }
    } else if (world.duo && (e.code === 'Enter' || e.code === 'Slash' || e.code === 'ShiftRight')) {
      if (p2AttractKeyDown) {
        p2AttractKeyDown = false;
        p2ReleaseQueue = true;
      }
    }
  });

  // Mouse / touch canvas controls (strictly ignored unless screen === 'play'!)
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    pointerX = pt.x;
    pointerY = pt.y;
    if (!world.duo) {
      pointerActive = true;
      pointerAttract = true;
    }
    idleSec = 0;
  });

  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || world.duo) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    pointerX = pt.x;
    pointerY = pt.y;
    pointerActive = true;
    idleSec = 0;
  });

  window.addEventListener('pointerup', function () {
    if (pointerAttract) {
      pointerAttract = false;
      if (screen === 'play') p1ReleaseQueue = true;
    }
  });
  window.addEventListener('pointercancel', function () {
    pointerAttract = false;
  });

  // UI button bindings (blur mouse-clicked buttons!)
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
  bindBtn('btnShopBack', function () { if (J) J.back(); setScreen('title'); });
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { resumeGame(); });
  bindBtn('btnRestart', function () { startMatch({ duo: world.duo }); });
  bindBtn('btnHome', function () { goHome(); });
  bindBtn('btnAgain', function () { startMatch({ duo: world.duo }); });
  bindBtn('btnResShop', function () { if (J) J.select(); setScreen('shop'); });
  bindBtn('btnResHome', function () { goHome(); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: resetInput
  });

  function readInput() {
    var inp = { p1x: 0, p1y: 0, p1Attract: false, p1Release: p1ReleaseQueue, p2x: 0, p2y: 0, p2Attract: false, p2Release: p2ReleaseQueue };
    p1ReleaseQueue = false;
    p2ReleaseQueue = false;

    if (screen !== 'play') return inp;

    var k = Kit.keys;
    var kx = (k.down('KeyD') ? 1 : 0) - (k.down('KeyA') ? 1 : 0);
    var ky = (k.down('KeyS') ? 1 : 0) - (k.down('KeyW') ? 1 : 0);

    if (!world.duo) {
      kx += (k.down('ArrowRight') ? 1 : 0) - (k.down('ArrowLeft') ? 1 : 0);
      ky += (k.down('ArrowDown') ? 1 : 0) - (k.down('ArrowUp') ? 1 : 0);
      if (kx !== 0 || ky !== 0) {
        pointerActive = false;
        inp.p1x = Kit.clamp(kx, -1, 1);
        inp.p1y = Kit.clamp(ky, -1, 1);
      } else if (pointerActive && world.bots[0]) {
        var dx = pointerX - world.bots[0].x;
        var dy = pointerY - world.bots[0].y;
        var d = Math.sqrt(dx * dx + dy * dy);
        if (d > 14) {
          inp.p1x = Kit.clamp(dx / 90, -1, 1);
          inp.p1y = Kit.clamp(dy / 90, -1, 1);
        }
      }
      inp.p1Attract = pointerAttract || p1AttractKeyDown;
    } else {
      inp.p1x = Kit.clamp(kx, -1, 1);
      inp.p1y = Kit.clamp(ky, -1, 1);
      inp.p1Attract = p1AttractKeyDown;

      inp.p2x = (k.down('ArrowRight') ? 1 : 0) - (k.down('ArrowLeft') ? 1 : 0);
      inp.p2y = (k.down('ArrowDown') ? 1 : 0) - (k.down('ArrowUp') ? 1 : 0);
      inp.p2Attract = p2AttractKeyDown;
    }

    if (inp.p1x !== 0 || inp.p1y !== 0 || inp.p1Attract || inp.p2x !== 0 || inp.p2y !== 0 || inp.p2Attract) {
      idleSec = 0;
    }
    return inp;
  }

  function update(dt) {
    if (screen === 'pause') return;
    if (screen === 'result') {
      resultLock = Math.max(0, resultLock - dt);
      particles.update(dt);
      dirtyRender = true;
      return;
    }
    if (screen === 'play' && Kit.hitstop.active()) {
      Kit.hitstop.tick(dt);
      shake.update(dt);
      dirtyRender = true;
      return;
    }

    shake.update(dt);
    particles.update(dt);
    for (var i = popups.length - 1; i >= 0; i--) {
      popups[i].life -= dt;
      popups[i].y -= 48 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }

    if (screen === 'title') {
      titleIdle += dt;
      if (titleIdle >= 2.0 && $('titleCue').hidden) {
        $('titleCue').hidden = false;
        $('btnPlay').classList.add('nudge');
      }
    } else if (screen === 'play') {
      idleSec += dt;
      if (tipTimer > 0) {
        tipTimer = Math.max(0, tipTimer - dt);
        if (tipTimer <= 0 || world.actions > 0) $('hudTip').hidden = true;
      }
    }

    var inp = readInput();
    var evs = MM.step(world, dt, inp);
    if (screen === 'play') {
      handleEvents(evs);
      syncHud();
    }
    dirtyRender = true;
    Kit.keys.endFrame();
  }

  function render() {
    if (screen === 'pause' && !dirtyRender) return;
    dirtyRender = false;
    MM.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups, idleSec: idleSec }, screen);
  }

  canvas.addEventListener('contextrestored', function () { view.resize(); dirtyRender = true; render(); });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { dirtyRender = true; render(); });
  }

  setScreen('title');
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return MM.publicState(world, screen); },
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

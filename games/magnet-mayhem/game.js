/* Magnet Mayhem (فوضى المغناطيس) — Zero-Title 1-Click Magnetic Bumper Sumo Controller.
 * Boots directly onto live Wave 1 ring (deferring Kit.stats.round until first move/pulse),
 * supports 1-hand Mouse-Follow + Left-Click/Space Shockwave Pulse, and 1-click 2P Local Arena. */
(function () {
  'use strict';
  var Kit = window.Kit, MM = window.MM, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, MM.W, MM.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('magnet-mayhem');
  var dda = Kit.dda('magnet-mayhem', { id: 'main', start: 0.25, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.6 });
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

  var screen = 'play'; // 'play' | 'pause' | 'result' | 'shop'
  var duoMode = false;
  var curWave = 1;
  var world = null;
  var popups = [];
  var resultLock = 0;
  var roundOpen = false;
  var tutStart = false, tutDone = false;
  var shopReturn = 'play';
  var matchSeed = 100;
  var dirtyRender = true;

  // Input state (cleared cleanly on pause/reset)
  var pointerActive = false;
  var pointerX = MM.W * 0.5;
  var pointerY = MM.H * 0.5;
  var lastPtrX = NaN, lastPtrY = NaN;
  var pointerHeld = false;
  var p1PulseQueue = false;
  var p2PulseQueue = false;
  var p1KeyPulseHeld = false;
  var p2KeyPulseHeld = false;

  var PRAISE = ['ضربة خارقة!', 'طيران مذهل!', 'ممتاز!', 'بوم! ⚡', 'بطل السومو!'];

  function inArena(x, y) {
    var A = MM.ARENA;
    return x >= A.x - 16 && x <= A.x + A.w + 16 && y >= A.y - 16 && y <= A.y + A.h + 16;
  }

  function resetInput() {
    pointerActive = false;
    pointerHeld = false;
    lastPtrX = lastPtrY = NaN;
    p1PulseQueue = false;
    p2PulseQueue = false;
    p1KeyPulseHeld = false;
    p2KeyPulseHeld = false;
    Kit.keys.reset();
  }

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffd23f', size: size || 28, life: 0.85, max: 0.85 });
    if (popups.length > 12) popups.shift();
  }

  function ensureRoundStarted() {
    if (roundOpen || !world) return;
    roundOpen = true;
    Kit.stats.round(world.duo ? 'duo' : ('w' + world.wave));
    if (!tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
  }

  function closeRoundEarly() {
    if (roundOpen) {
      Kit.stats.end('quit');
      roundOpen = false;
    }
  }

  function setScreen(next) {
    screen = next;
    dirtyRender = true;
    var showHud = next === 'play' || next === 'pause';
    $('hud').hidden = !showHud;
    $('hudTools').hidden = !showHud;
    $('btnPause').hidden = !showHud;
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrShop').hidden = next !== 'shop';
    if (next === 'shop') renderShop();
    if (next === 'play') {
      try { canvas.focus({ preventScroll: true }); } catch (e) {}
    }
  }

  var hudEl = {
    soloBar: $('hudSoloBar'), duoBar: $('hudDuoBar'),
    duoKo1: $('duoKo1'), duoKo2: $('duoKo2'), duoTimer: $('hudDuoTimer'),
    score: $('hudScore'), timer: $('hudTimer'), wave: $('hudWave'),
    kos: $('hudKos'), coins: $('hudCoins'), combo: $('hudCombo'), comboVal: $('hudComboVal'),
    btnDuo: $('btnDuo'), btnPauseDuo: $('btnPauseDuo'), btnResDuo: $('btnResDuo'),
    skinIco: $('hudSkinIco')
  };
  var hudPrev = {
    duo: null, ko1: null, ko2: null, secs: null, urgent: null,
    score: null, wave: null, kosTxt: null, coins: null, showCombo: null, combo: null, skin: null
  };
  function syncHud() {
    if (!world) return;
    var duo = !!world.duo;
    if (hudPrev.duo !== duo) {
      hudPrev.duo = duo;
      hudEl.soloBar.hidden = duo;
      hudEl.duoBar.hidden = !duo;
      hudEl.btnDuo.setAttribute('aria-pressed', String(duo));
      hudEl.btnDuo.textContent = duo ? '👤 لاعب 1' : '👥 لاعبان';
      hudEl.btnPauseDuo.textContent = duo ? '👤 العودة للعب الفردي' : '👥 تحدي لاعبين';
      hudEl.btnResDuo.textContent = duo ? '👤 لعب فردي' : '👥 لاعبان';
      hudPrev.secs = null; hudPrev.urgent = null;
    }

    var secs = Math.ceil(world.timeLeft);
    var urgent = !world.waitingStart && world.timeLeft <= 8;

    if (duo) {
      if (hudPrev.ko1 !== world.duoKos[0]) { hudPrev.ko1 = world.duoKos[0]; hudEl.duoKo1.textContent = String(world.duoKos[0]); }
      if (hudPrev.ko2 !== world.duoKos[1]) { hudPrev.ko2 = world.duoKos[1]; hudEl.duoKo2.textContent = String(world.duoKos[1]); }
      if (hudPrev.secs !== secs) { hudPrev.secs = secs; hudEl.duoTimer.textContent = String(secs); }
      if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.duoTimer.classList.toggle('urgent', urgent); }
      if (hudPrev.showCombo !== false) { hudPrev.showCombo = false; hudEl.combo.hidden = true; }
    } else {
      var spec = MM.waveSpec(world.wave);
      var kosTxt = spec.boss ? (world.bossDefeated ? '1/1 👑' : '👑') : (world.kos + '/' + world.waveGoal);
      if (hudPrev.score !== world.score) { hudPrev.score = world.score; hudEl.score.textContent = Kit.fmt(world.score); }
      if (hudPrev.secs !== secs) { hudPrev.secs = secs; hudEl.timer.textContent = String(secs); }
      if (hudPrev.urgent !== urgent) { hudPrev.urgent = urgent; hudEl.timer.classList.toggle('urgent', urgent); }
      if (hudPrev.wave !== world.wave) { hudPrev.wave = world.wave; hudEl.wave.textContent = String(world.wave); }
      if (hudPrev.kosTxt !== kosTxt) { hudPrev.kosTxt = kosTxt; hudEl.kos.textContent = kosTxt; }
      if (hudPrev.coins !== save.coins + world.coinsEarned) {
        hudPrev.coins = save.coins + world.coinsEarned;
        hudEl.coins.textContent = Kit.fmt(hudPrev.coins);
      }
      var showCombo = world.combo >= 2;
      if (hudPrev.showCombo !== showCombo) { hudPrev.showCombo = showCombo; hudEl.combo.hidden = !showCombo; }
      if (showCombo && hudPrev.combo !== world.combo) { hudPrev.combo = world.combo; hudEl.comboVal.textContent = String(world.combo); }
    }
    if (hudPrev.skin !== save.skin) {
      hudPrev.skin = save.skin;
      hudEl.skinIco.textContent = MM.SHOP_ITEMS[save.skin].icon;
    }
  }

  function startMatch(opts) {
    opts = opts || {};
    if (opts.duo != null) duoMode = !!opts.duo;
    if (!duoMode && opts.wave != null) curWave = Math.max(1, opts.wave | 0);
    var seed = opts.seed != null ? opts.seed : (++matchSeed * 7919);

    closeRoundEarly();
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    resetInput();

    world = MM.create({
      duo: duoMode,
      wave: curWave,
      waitStart: opts.waitStart !== false,
      dda: duoMode ? 0.45 : dda.level,
      skin: save.skin,
      seed: seed,
      matchTime: opts.matchTime,
      winKos: opts.winKos
    });

    if (opts.immediateRound) {
      world.waitingStart = false;
      ensureRoundStarted();
    }
    setScreen('play');
    syncHud();
    if (opts.sound && J) J.select();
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
  }

  function showResult(res) {
    if (roundOpen) {
      if (res.duo) {
        Kit.stats.end('end', Math.max(res.score, res.p2Score));
      } else {
        Kit.stats.end(res.won ? 'win' : 'lose', res.score);
        var perf = Kit.clamp(res.kos / Math.max(1, res.waveGoal), 0, 1);
        dda.result(res.won ? Math.max(0.75, perf) : Math.min(0.42, perf));
      }
      roundOpen = false;
    }
    MM.applyResult(save, res);
    persist();
    resultLock = 0.35;

    $('resSoloBox').hidden = res.duo;
    $('resDuoBox').hidden = !res.duo;
    $('btnNextWave').hidden = res.duo || !res.won;

    if (res.duo) {
      if (res.winner === 2) {
        $('resTitle').textContent = 'تعادل مشوّق! ⚡';
        $('resSub').textContent = 'كلا اللاعبَين أبطال المغناطيس!';
      } else {
        $('resTitle').textContent = res.winner === 0 ? 'فاز اللاعب 1! 🏆' : 'فاز اللاعب 2! 🏆';
        $('resSub').textContent = 'مبارزة صدمات مغناطيسية رائعة!';
      }
      $('resDuo1').textContent = String(res.duoKos[0]);
      $('resDuo2').textContent = String(res.duoKos[1]);
      $('btnAgain').textContent = 'العب مجددًا ▶';
      $('btnAgain').className = 'sg-btn good';
    } else {
      $('resTitle').textContent = res.bossDefeated ? 'هزمت العملاق المغناطيسي! 🏆' : (res.won ? ('فزت بالموجة ' + res.wave + '! 🏆') : 'قريب جدًا! ⚡');
      $('resSub').textContent = res.won ? 'موجات الدفع المغناطيسي كانت خارقة!' : 'انقر أو اضغط مسافة لدفع الروبوتات خارج الحلبة!';
      $('resScore').textContent = Kit.fmt(res.score);
      $('resKos').textContent = String(res.kos);
      $('resWave').textContent = String(res.wave);
      $('resBest').textContent = Kit.fmt(save.bestScore);
      $('btnAgain').textContent = res.won ? 'إعادة الموجة' : 'حاول مجددًا ▶';
      $('btnAgain').className = res.won ? 'sg-btn' : 'sg-btn good';
    }

    $('resCoins').textContent = '+' + Kit.fmt(res.coins);
    $('resWallet').textContent = Kit.fmt(save.coins);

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
            if (world && world.bots[0]) world.bots[0].skin = save.skin;
            if (world) world.skin = save.skin;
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
    if (screen !== 'play') return;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      if (e.type === 'roundStart') {
        ensureRoundStarted();
      } else if (e.type === 'grab') {
        if (J) J.pop(0.40);
      } else if (e.type === 'coin' || e.type === 'gear') {
        if (J) J.coin(1);
        if (e.by === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 9, speed: 180, colors: ['#ffd23f', '#fff7bd'], size: 6, life: 0.35, gravity: 0 });
        if (e.pts) addPopup(e.x, e.y - 22, '+' + e.pts + (e.type === 'coin' ? ' 🪙' : ' ⚙'), '#ffd23f', 24);
      } else if (e.type === 'overcharge') {
        if (J) J.chime(3);
        if (e.by === 0) Kit.track.hit();
        shake.add(7);
        particles.burst(e.x, e.y, { count: 22, speed: 300, colors: ['#3ddc84', '#ffd23f', '#fff'], size: 7, life: 0.5, gravity: 0 });
        addPopup(e.x, e.y - 34, 'شحن خارق! ⚡', '#3ddc84', 30);
      } else if (e.type === 'pulse') {
        if (e.by === 0 && !tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
        if (J) J.whoosh(e.power);
        shake.add(4 + Math.min(8, (e.count + e.hits) * 1.6));
        particles.burst(e.x, e.y, { count: 12 + e.count * 2, speed: 280, colors: ['#38d2ff', '#ffd23f', '#fff'], size: 6, life: 0.34, gravity: 0 });
      } else if (e.type === 'bonk') {
        if (e.by === 0 && !tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
        Kit.hitstop(e.power > 0.85 ? 0.04 : 0.022);
        shake.add(8 * e.power);
        if (J) {
          J.impact(e.power);
          if (e.combo >= 2) J.streak(Math.min(10, e.combo));
        }
        if (e.by === 0) Kit.track.hit();
        particles.burst(e.x, e.y, { count: 14, speed: 290, colors: ['#ffd23f', '#ff5263', '#4be0ff', '#fff'], size: 7, life: 0.40, gravity: 0 });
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
        if (e.by === 0 && !tutDone) { tutDone = true; Kit.stats.tutorial('done'); }
        Kit.hitstop(e.boss ? 0.07 : 0.045);
        shake.add(e.boss ? 18 : 13);
        if (J) J.chime(e.boss ? 3 : 2);
        if (e.by === 0) Kit.track.hit();
        particles.burst(e.x, e.y, {
          count: e.boss ? 42 : 28,
          speed: e.boss ? 460 : 390,
          colors: ['#ffd23f', '#ff5263', '#38d2ff', '#2ee59d', '#fff'],
          size: 9,
          life: 0.72,
          gravity: 0
        });
        var koLbl = e.boss ? 'هزمت العملاق! +500 🏆' : (e.ringOut ? ('طار خارج الحلبة! +' + (e.pts || 180)) : ('بوم! +' + (e.pts || 140)));
        addPopup(e.x, e.y - 28, koLbl, '#ffd23f', e.boss ? 34 : 28);
      } else if (e.type === 'playerKO') {
        shake.add(11);
        if (J) J.fail();
        if (!world.duo) Kit.track.miss();
        particles.burst(e.x, e.y, { count: 18, speed: 280, colors: ['#ff5263', '#fff', '#5cd4ff'], size: 8, life: 0.5, gravity: 0 });
        addPopup(e.x, e.y - 24, 'انتبه للبوابة! 🧲', '#ff7585', 26);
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
      } else if (e.type === 'matchEnd') {
        showResult(e.result);
      }
    }
  }

  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'shop') { e.preventDefault(); setScreen(shopReturn); return; }
    }

    if (screen === 'result') {
      if (resultLock <= 0 && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        e.preventDefault();
        var res = world && world.result;
        if (res && !res.duo && res.won && e.code !== 'KeyR') startMatch({ duo: false, wave: curWave + 1, sound: true });
        else startMatch({ duo: duoMode, wave: curWave, sound: true });
      }
      return;
    }

    if (screen === 'play') {
      if (e.code === 'KeyR') { e.preventDefault(); startMatch({ duo: duoMode, wave: curWave, sound: true }); return; }
      if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'ShiftLeft') {
        e.preventDefault();
        p1PulseQueue = true;
        p1KeyPulseHeld = true;
      } else if (world && world.duo && (e.code === 'Enter' || e.code === 'Slash' || e.code === 'ShiftRight')) {
        e.preventDefault();
        p2PulseQueue = true;
        p2KeyPulseHeld = true;
      } else if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' ||
          e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
        e.preventDefault();
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (e.code === 'Space' || e.code === 'KeyE' || e.code === 'ShiftLeft') p1KeyPulseHeld = false;
    if (e.code === 'Enter' || e.code === 'Slash' || e.code === 'ShiftRight') p2KeyPulseHeld = false;
  });

  // 1-Hand Mouse-Follow Steering + Left-Click Instant Shockwave Pulse!
  // Strictly ignores clicks outside the arena (e.g. top-left corner audio unlock).
  canvas.addEventListener('pointerdown', function (e) {
    if (e.button === 2 || screen !== 'play') return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inArena(pt.x, pt.y)) return;
    if (!world.duo) {
      pointerX = pt.x;
      pointerY = pt.y;
      lastPtrX = pt.x;
      lastPtrY = pt.y;
      pointerActive = true;
      pointerHeld = true;
      p1PulseQueue = true;
    }
  });

  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || !world || world.duo) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (!inArena(pt.x, pt.y)) return;
    if (isNaN(lastPtrX)) {
      lastPtrX = pt.x; lastPtrY = pt.y;
      pointerX = pt.x; pointerY = pt.y;
      return;
    }
    var dx = pt.x - lastPtrX, dy = pt.y - lastPtrY;
    if (dx * dx + dy * dy >= 144) {
      pointerX = pt.x;
      pointerY = pt.y;
      lastPtrX = pt.x;
      lastPtrY = pt.y;
      pointerActive = true;
    } else if (pointerActive) {
      pointerX = pt.x;
      pointerY = pt.y;
    }
  });

  window.addEventListener('pointerup', function () { pointerHeld = false; });
  window.addEventListener('pointercancel', function () { pointerHeld = false; });

  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }
  function openShop(ret) {
    shopReturn = ret || 'play';
    if (J) J.select();
    setScreen('shop');
  }
  function toggleDuo() {
    if (J) J.toggle(!duoMode);
    startMatch({ duo: !duoMode, wave: 1, sound: false });
  }

  bindBtn('btnDuo', toggleDuo);
  bindBtn('btnPauseDuo', toggleDuo);
  bindBtn('btnResDuo', toggleDuo);
  bindBtn('btnShop', function () { openShop('play'); });
  bindBtn('btnPauseShop', function () { openShop('pause'); });
  bindBtn('btnResShop', function () { openShop('result'); });
  bindBtn('btnShopBack', function () { if (J) J.back(); setScreen(shopReturn); });
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { resumeGame(); });
  bindBtn('btnRestart', function () { startMatch({ duo: duoMode, wave: 1, sound: true }); });
  bindBtn('btnNextWave', function () { startMatch({ duo: false, wave: curWave + 1, sound: true }); });
  bindBtn('btnAgain', function () { startMatch({ duo: duoMode, wave: curWave, sound: true }); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: resetInput
  });

  function readInput() {
    var inp = { p1x: 0, p1y: 0, p1Pulse: false, p2x: 0, p2y: 0, p2Pulse: false };
    if (screen !== 'play' || !world) return inp;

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
          inp.p1x = Kit.clamp(dx / 84, -1, 1);
          inp.p1y = Kit.clamp(dy / 84, -1, 1);
        }
      }
      inp.p1Pulse = p1PulseQueue || pointerHeld || p1KeyPulseHeld;
    } else {
      inp.p1x = Kit.clamp(kx, -1, 1);
      inp.p1y = Kit.clamp(ky, -1, 1);
      inp.p1Pulse = p1PulseQueue || p1KeyPulseHeld;

      inp.p2x = (k.down('ArrowRight') ? 1 : 0) - (k.down('ArrowLeft') ? 1 : 0);
      inp.p2y = (k.down('ArrowDown') ? 1 : 0) - (k.down('ArrowUp') ? 1 : 0);
      inp.p2Pulse = p2PulseQueue || p2KeyPulseHeld;
    }

    p1PulseQueue = false;
    p2PulseQueue = false;
    return inp;
  }

  function update(dt) {
    if (screen === 'pause' || screen === 'shop') return;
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
    if ((screen === 'pause' || screen === 'shop') && !dirtyRender) return;
    dirtyRender = false;
    MM.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups }, screen);
  }

  canvas.addEventListener('contextrestored', function () {
    MM.art.clearCache();
    view.resize();
    dirtyRender = true;
    render();
  });
  window.addEventListener('resize', function () { dirtyRender = true; render(); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { dirtyRender = true; render(); });
  }

  // Zero-title live ring boot straight into Wave 1!
  startMatch({ duo: false, wave: 1, waitStart: true, sound: false });
  render();
  Kit.loop(update, render, { hz: 60 });

  window.__game = {
    get state() { return MM.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    start: function (opts) { startMatch(opts); },
    restart: function () { startMatch({ duo: duoMode, wave: 1 }); },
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

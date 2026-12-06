/* Paper Glider (طائرة الفصل) — Game Controller, Kit Integration, Workshop, HUD & Input. */
(function () {
  'use strict';
  var Kit = window.Kit, PG = window.PG, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };

  var canvas = $('game');
  var view = Kit.fit(canvas, PG.W, PG.H, { maxDpr: 1.5 });
  var ctx = view.ctx;
  var store = Kit.store('paper-glider');
  var dda = Kit.dda('paper-glider', { id: 'main', start: 0.3, target: 0.72, tiers: 5 });
  var shake = Kit.shake({ decay: 3.2 });
  var particles = Kit.particles();
  Kit.muteButton();

  var save = PG.loadSave(store.get('save1', null));
  var saveStatus = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() {
    var ok = store.set('save1', save);
    if (ok) saveStatus.saved();
    else saveStatus.failed();
    return ok;
  }

  var screen = 'title'; // 'title' | 'play' | 'pause' | 'result' | 'shop'
  var shopReturn = 'title';
  var world = PG.create({ demo: true, upgrades: save.upgrades, skin: save.skin, seed: 2026 });
  var popups = [];
  var zoneBanner = null;
  var resultLock = 0;
  var roundOpen = false;
  var flightSeed = 100;
  var ptrDive = false;
  var ptrBoost = false;

  var HOOP_PRAISE = ['رائع! ⭐', 'عبور متقن!', 'يا سلام! 🌟', 'نفاث! 🚀'];

  function addPopup(x, y, text, color, size) {
    if (Kit.motion.reduced()) return;
    popups.push({ x: x, y: y, text: text, color: color || '#ffe14f', size: size || 28, life: 0.82, max: 0.82 });
    if (popups.length > 10) popups.shift();
  }

  function showZoneBanner(text, color) {
    zoneBanner = { text: text, color: color || '#ffd23f', life: 2.1, max: 2.1 };
  }

  function setScreen(next) {
    screen = next;
    $('scrTitle').hidden = next !== 'title';
    $('hud').hidden = next !== 'play' && next !== 'pause';
    $('btnPause').hidden = next !== 'play' && next !== 'pause';
    $('scrPause').hidden = next !== 'pause';
    $('scrResult').hidden = next !== 'result';
    $('scrShop').hidden = next !== 'shop';
    if (next === 'title') syncTitle();
    if (next === 'shop') renderShop();
  }

  function syncTitle() {
    $('titleBest').textContent = Kit.fmt(save.bestDist);
    $('titleCoins').textContent = Kit.fmt(save.coins);
  }

  var hudEl = { dist: $('hudDist'), coins: $('hudCoins'), zone: $('hudZone'), fuel: $('hudFuel') };
  var hudPrev = { score: null, coins: null, zone: -1, pct: -1, boosting: null };
  function syncHud() {
    if (hudPrev.score !== world.score) {
      hudPrev.score = world.score;
      hudEl.dist.textContent = String(world.score);
    }
    if (hudPrev.coins !== world.coinsRun) {
      hudPrev.coins = world.coinsRun;
      hudEl.coins.textContent = String(world.coinsRun);
    }
    if (hudPrev.zone !== world.zone) {
      hudPrev.zone = world.zone;
      var z = PG.ZONES[world.zone] || PG.ZONES[0];
      hudEl.zone.textContent = z.icon + ' ' + z.name;
      hudEl.zone.style.borderColor = z.accent;
    }
    var pct = Math.max(0, Math.min(100, Math.round((world.plane.fuel / Math.max(1, world.plane.maxFuel)) * 100)));
    if (hudPrev.pct !== pct) {
      hudPrev.pct = pct;
      hudEl.fuel.style.transform = 'scaleX(' + (pct / 100) + ')';
    }
    var boosting = !!world.plane.boosting;
    if (hudPrev.boosting !== boosting) {
      hudPrev.boosting = boosting;
      hudEl.fuel.classList.toggle('boosting', boosting);
    }
  }

  function startFlight(opts) {
    opts = opts || {};
    var seed = opts.seed != null ? opts.seed : (++flightSeed * 7919);
    Kit.hitstop.reset();
    particles.clear();
    popups.length = 0;
    zoneBanner = null;
    ptrDive = false;
    ptrBoost = false;
    Kit.keys.reset();
    world = PG.create({
      demo: false,
      dda: opts.dda != null ? opts.dda : dda.level,
      upgrades: save.upgrades,
      skin: save.skin,
      seed: seed
    });
    if (roundOpen) Kit.stats.end('quit');
    Kit.stats.round('flight');
    roundOpen = true;
    setScreen('play');
    syncHud();
    if (J) J.whoosh(0.8);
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
    zoneBanner = null;
    ptrDive = false;
    ptrBoost = false;
    Kit.keys.reset();
    world = PG.create({ demo: true, upgrades: save.upgrades, skin: save.skin, seed: (++flightSeed * 3571) });
    setScreen('title');
  }

  function pauseGame() {
    if (screen !== 'play') return;
    ptrDive = false;
    ptrBoost = false;
    setScreen('pause');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    Kit.keys.reset();
    ptrDive = false;
    ptrBoost = false;
    world.prevInput.up = world.prevInput.dive = world.prevInput.boost = false;
    setScreen('play');
  }

  function openShop(from) {
    shopReturn = from || 'title';
    if (J) J.select();
    setScreen('shop');
  }

  function closeShop() {
    if (J) J.back();
    if (shopReturn === 'result') {
      syncResultWallet();
      setScreen('result');
    } else {
      world.skin = save.skin;
      setScreen('title');
    }
  }

  function syncResultWallet() {
    $('resWallet').textContent = Kit.fmt(save.coins);
    var goal = PG.nextGoal(save);
    var wrap = $('resNextGoal');
    if (goal) {
      wrap.hidden = false;
      var pct = Math.min(100, Math.round((save.coins / goal.cost) * 100));
      var need = Math.max(0, goal.cost - save.coins);
      $('resNextLabel').textContent = need === 0
        ? ('جاهز لفتح ' + goal.icon + ' ' + goal.name + ' في الورشة!')
        : ('ينقصك ' + need + ' 🪙 لـ ' + goal.icon + ' ' + goal.name);
      $('resNextFill').style.width = pct + '%';
    } else {
      wrap.hidden = true;
    }
  }

  function showResult(res) {
    if (roundOpen) {
      Kit.stats.end('end', Math.round(res.distance));
      dda.result(Kit.clamp(res.distance / 320, 0, 1));
      roundOpen = false;
    }
    PG.applyResult(save, res);
    persist();
    resultLock = 0.35;

    var z = PG.ZONES[res.zone] || PG.ZONES[0];
    $('resTitle').textContent = res.isNewBest ? 'رقم قياسي جديد! 🏆' : 'رحلة رائعة! ✈️';
    $('resSub').textContent = res.zone >= 3
      ? 'وصلت إلى ساحة الفسحة ببراعة!'
      : (res.isNewBest ? 'حلّقت أبعد من أي وقت مضى!' : 'طوّر طائرتك في الورشة لمسافة أبعد!');
    $('resDist').textContent = Kit.fmt(res.distance);
    $('resBest').textContent = Kit.fmt(save.bestDist);
    $('resHoops').textContent = String(res.hoops);
    $('resZone').textContent = z.icon + ' ' + z.name;
    $('resCoins').textContent = '+' + Kit.fmt(res.coins);
    syncResultWallet();

    setScreen('result');
    if (J) {
      if (res.isNewBest || res.zone >= 2) J.levelUp();
      else J.chime(2);
    }
  }

  function renderShop() {
    $('shopCoins').textContent = Kit.fmt(save.coins);

    var upgWrap = $('shopUpgrades');
    upgWrap.innerHTML = '';
    for (var i = 0; i < PG.UPGRADES.length; i++) {
      (function (u) {
        var lvl = save.upgrades[u.id] | 0;
        var maxed = lvl >= PG.MAX_UPGRADE_TIER;
        var cost = maxed ? 0 : PG.upgradeCost(u.id, lvl);
        var afford = !maxed && save.coins >= cost;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'pg-upg-card' + (maxed ? ' maxed' : '') + (afford ? ' afford' : '');
        card.setAttribute('data-upgrade', u.id);
        var pips = '';
        for (var p = 0; p < PG.MAX_UPGRADE_TIER; p++) {
          pips += '<span class="pg-pip' + (p < lvl ? ' on' : '') + '"></span>';
        }
        card.innerHTML =
          '<span class="pg-upg-ico">' + u.icon + '</span>' +
          '<span class="pg-upg-name">' + u.name + '</span>' +
          '<span class="pg-upg-desc">' + u.desc + '</span>' +
          '<div class="pg-pips" dir="ltr">' + pips + '</div>' +
          '<span class="pg-cost-tag" dir="ltr">' + (maxed ? '✓ مكتمل' : ('🪙 ' + cost)) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = PG.buyUpgrade(save, u.id);
          if (res === 'buy') {
            persist();
            if (J) J.chime(2);
            renderShop();
          } else if (J) {
            J.error();
          }
        });
        upgWrap.appendChild(card);
      })(PG.UPGRADES[i]);
    }

    var skinWrap = $('shopSkins');
    skinWrap.innerHTML = '';
    for (var s = 0; s < PG.SKINS.length; s++) {
      (function (idx) {
        var sk = PG.SKINS[idx];
        var owned = save.skins.indexOf(idx) !== -1;
        var active = save.skin === idx;
        var afford = !owned && save.coins >= sk.cost;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'pg-skin-card' + (active ? ' active' : '') + (afford ? ' afford' : '');
        card.setAttribute('data-skin', String(idx));
        card.innerHTML =
          '<span class="pg-skin-ico">' + sk.icon + '</span>' +
          '<span class="pg-skin-name">' + sk.name + '</span>' +
          '<span class="pg-cost-tag" dir="ltr">' + (active ? '✓ مختارة' : (owned ? 'اختر' : ('🪙 ' + sk.cost))) + '</span>';
        card.addEventListener('click', function (e) {
          if (e.detail > 0) card.blur();
          var res = PG.buySkin(save, idx);
          if (res === 'buy' || res === 'equip') {
            world.skin = save.skin;
            persist();
            if (J) { if (res === 'buy') J.levelUp(); else J.select(); }
            renderShop();
          } else if (J) {
            J.error();
          }
        });
        skinWrap.appendChild(card);
      })(s);
    }
  }

  function handleEvents(evs) {
    if (screen !== 'play') return; // Strict zero-BGM guard: never emit SFX outside active play!
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      var sx = (e.x != null ? e.x - world.camX : PG.W * 0.5);
      var sy = (e.y != null ? e.y : PG.H * 0.5);
      if (e.type === 'boost') {
        if (J) J.whoosh(e.power || 0.7);
        particles.burst(sx - 24, sy, { count: 10, speed: 240, angle: Math.PI, spread: 0.7, colors: ['#ff6b35', '#ffd23f', '#ffffff'], size: 7, life: 0.34, gravity: 60 });
      } else if (e.type === 'coin') {
        if (J) J.coin(e.count);
        particles.burst(sx, sy, { count: 7, speed: 150, colors: ['#ffd23f', '#fff59d', '#ffffff'], size: 6, life: 0.32, gravity: 180 });
      } else if (e.type === 'cue') {
        Kit.track.cue();
      } else if (e.type === 'hoop') {
        Kit.track.hit();
        shake.add(6);
        if (J) J.chime(Math.min(3, 1 + Math.floor(e.combo / 2)));
        particles.burst(sx, sy, { count: 22, speed: 300, colors: ['#ffd23f', '#fff59d', '#45d4ff', '#ffffff'], size: 8, life: 0.52, gravity: 200 });
        addPopup(sx, sy - 36, HOOP_PRAISE[e.combo % HOOP_PRAISE.length], '#ffe14f', 30);
      } else if (e.type === 'updraft') {
        if (J) J.whoosh(0.5);
        particles.burst(sx, sy + 18, { count: 8, speed: 180, angle: -Math.PI * 0.5, spread: 0.6, colors: ['#8beeff', '#ffffff'], size: 6, life: 0.38, gravity: -120 });
      } else if (e.type === 'tailwind') {
        if (J) J.whoosh(0.85);
        particles.burst(sx - 20, sy, { count: 12, speed: 260, angle: Math.PI, spread: 0.5, colors: ['#3ddc84', '#fff59d', '#ffffff'], size: 7, life: 0.36, gravity: 0 });
        addPopup(sx, sy - 32, 'رياح سريعة! 💨', '#7dffb3', 26);
      } else if (e.type === 'bounce') {
        Kit.track.hit();
        shake.add(7);
        if (J) J.jump(e.style === 'trampoline' ? 0.9 : 0.65);
        particles.burst(sx, sy, { count: 14, speed: 250, angle: -Math.PI * 0.5, spread: 1.4, colors: ['#ff6b9d', '#ffd23f', '#45d4ff'], size: 8, life: 0.45, gravity: 320 });
        addPopup(sx, sy - 34, e.style === 'trampoline' ? 'قفزة عالية! 🤸' : 'ارتداد! 🧽', '#ff9ecd', 26);
      } else if (e.type === 'balloon') {
        Kit.track.hit();
        if (J) J.pop(0.7);
        particles.burst(sx, sy, { count: 14, speed: 240, colors: ['#ff5964', '#ffd23f', '#45d4ff', '#ffffff'], size: 8, life: 0.42, gravity: 180 });
      } else if (e.type === 'bump') {
        Kit.track.miss();
        shake.add(10);
        if (J) J.impact(0.65);
        particles.burst(sx, sy, { count: 14, speed: 220, colors: ['#ffffff', '#dbe8ff', '#ff6b6b'], size: 7, life: 0.44, gravity: 280 });
        addPopup(sx, sy - 32, 'اصطدام خفيف!', '#ff9ca3', 24);
      } else if (e.type === 'skim') {
        if (J) J.land(0.35);
        particles.burst(sx, sy, { count: 9, speed: 150, angle: -Math.PI * 0.75, spread: 0.9, colors: ['#fff5d6', '#ffd23f'], size: 6, life: 0.36, gravity: 260 });
      } else if (e.type === 'touchdown') {
        if (J) J.land(0.5);
        particles.burst(sx, sy, { count: 12, speed: 160, angle: -Math.PI * 0.5, spread: 1.4, colors: ['#fff5d6', '#ffffff'], size: 7, life: 0.42, gravity: 300 });
      } else if (e.type === 'zone') {
        if (J) J.levelUp();
        var z = PG.ZONES[e.zone] || PG.ZONES[0];
        showZoneBanner(z.icon + ' ' + z.name + '!', z.accent);
        particles.burst(PG.W * 0.5, 160, { count: 24, speed: 320, colors: ['#ffd23f', '#45d4ff', '#3ddc84', '#ff5964'], size: 9, life: 0.72, gravity: 240 });
      } else if (e.type === 'flightEnd') {
        showResult(e.result);
      }
    }
  }

  // Keyboard bindings (strictly guarded by Kit.isGameKeyEvent)
  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    if (e.repeat) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      if (screen === 'play') { e.preventDefault(); pauseGame(); return; }
      if (screen === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (screen === 'shop') { e.preventDefault(); closeShop(); return; }
    }

    if (screen === 'title') {
      if (e.code === 'Enter' || e.code === 'Space') {
        e.preventDefault();
        startFlight();
      }
      return;
    }

    if (screen === 'result') {
      if (resultLock <= 0 && (e.code === 'Enter' || e.code === 'Space' || e.code === 'KeyR')) {
        e.preventDefault();
        startFlight();
      }
      return;
    }

    if (screen === 'play') {
      if (e.code === 'KeyR') {
        e.preventDefault();
        startFlight();
      }
    }
  });

  // Canvas pointer controls (strictly ignored unless screen === 'play'!)
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play') return;
    if (e.button === 2) ptrBoost = true;
    else if (e.button === 0) ptrDive = true;
  });
  window.addEventListener('pointerup', function (e) {
    if (e.button === 2) ptrBoost = false;
    else ptrDive = false;
  });
  window.addEventListener('pointercancel', function () {
    ptrDive = false;
    ptrBoost = false;
  });

  // Uniform DOM button bindings (blur mouse-clicked buttons so Space/Enter never re-trigger)
  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }
  bindBtn('btnPlay', function () { startFlight(); });
  bindBtn('btnShop', function () { openShop('title'); });
  bindBtn('btnShopBack', function () { closeShop(); });
  bindBtn('btnPause', function () { if (screen === 'play') pauseGame(); else if (screen === 'pause') resumeGame(); });
  bindBtn('btnResume', function () { resumeGame(); });
  bindBtn('btnRestart', function () { startFlight(); });
  bindBtn('btnHome', function () { goHome(); });
  bindBtn('btnAgain', function () { startFlight(); });
  bindBtn('btnResShop', function () { openShop('result'); });
  bindBtn('btnResHome', function () { goHome(); });

  Kit.lifecycle({
    pause: function () { if (screen === 'play') pauseGame(); },
    reset: function () { ptrDive = false; ptrBoost = false; }
  });

  function update(dt) {
    if (screen === 'pause') return;
    if (screen === 'result') {
      resultLock = Math.max(0, resultLock - dt);
      particles.update(dt);
      return;
    }

    shake.update(dt);
    particles.update(dt);
    for (var i = popups.length - 1; i >= 0; i--) {
      popups[i].life -= dt;
      popups[i].y -= 44 * dt;
      if (popups[i].life <= 0) popups.splice(i, 1);
    }
    if (zoneBanner) {
      zoneBanner.life -= dt;
      if (zoneBanner.life <= 0) zoneBanner = null;
    }

    var inp = { up: false, dive: false, boost: false };
    if (screen === 'play') {
      inp.up = Kit.keys.down('ArrowUp') || Kit.keys.down('KeyW') || Kit.keys.pressed('ArrowUp') || Kit.keys.pressed('KeyW');
      inp.dive = ptrDive || Kit.keys.down('ArrowDown') || Kit.keys.down('KeyS') || Kit.keys.pressed('ArrowDown') || Kit.keys.pressed('KeyS');
      inp.boost = ptrBoost || Kit.keys.down('Space') || Kit.keys.down('KeyD') || Kit.keys.down('ArrowRight') || Kit.keys.pressed('Space') || Kit.keys.pressed('KeyD') || Kit.keys.pressed('ArrowRight');
    }

    var evs = PG.step(world, dt, inp);
    if (screen === 'play') {
      handleEvents(evs);
      syncHud();
    }
    Kit.keys.endFrame();
  }

  function renderNow() {
    PG.art.draw(ctx, world, { shake: shake, particles: particles, popups: popups, zoneBanner: zoneBanner }, screen);
  }

  function render() {
    if (screen === 'pause') return;
    renderNow();
  }

  canvas.addEventListener('contextrestored', function () { view.resize(); renderNow(); });
  window.addEventListener('resize', function () { renderNow(); });
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(function () { renderNow(); });
  }

  setScreen('title');
  renderNow();
  Kit.loop(update, render, { hz: 60, paused: function () { return screen === 'pause'; } });

  window.__game = {
    get state() { return PG.publicState(world, screen); },
    get world() { return world; },
    get save() { return save; },
    start: function (opts) { startFlight(opts); },
    restart: function () { startFlight(); },
    pause: pauseGame,
    resume: resumeGame,
    home: goHome,
    step: function (n) {
      var k = n || 1;
      for (var i = 0; i < k; i++) update(1 / 60);
      renderNow();
    },
    point: function (lx, ly) {
      var r = canvas.getBoundingClientRect();
      return { x: r.left + lx * view.scale, y: r.top + ly * view.scale };
    }
  };

  Kit.ready();
})();

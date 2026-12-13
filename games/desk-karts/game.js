/* Desk Karts 3D (سباق المكاتب) — 3-Lane Desk Dash Kart controller.
 * Instant Track 1 launch, 1-hand 3-lane slot switching + Mouse X glide, auto-drift corners,
 * 1-button item/turbo dash, 2P same-camera duel, Kit.gfx + Kit.dda + Kit.stats + zero BGM. */
(function () {
  'use strict';

  var E = window.DeskKartsEngine;
  var A = window.DeskKartsArt;
  var J = Kit.juice;
  function $(id) { return document.getElementById(id); }

  var canvas = $('scene');
  var mapCanvas = $('minimap');
  var mapCtx = mapCanvas.getContext('2d');
  var body = document.body;

  /* --------------------------------------------------------------- Save, DDA & Kit.gfx */
  var store = Kit.store('desk-karts');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = E.loadSave(store.get('save4', null));
  function persist() {
    if (store.set('save4', save) === false) { saveStatus.failed(); return false; }
    saveStatus.saved();
    return true;
  }

  var dda = Kit.dda('desk-karts', { id: 'main', start: 0.25, target: 0.72, tiers: 5 });
  var view = null;
  var dirty = true;
  var gfx = typeof Kit.gfx === 'function'
    ? Kit.gfx('desk-karts', { apply: function (light) { if (view) { view.setLight(light); dirty = true; } } })
    : { light: false, set: function () {} };

  /* --------------------------------------------------------------- App State */
  var mode = 'play'; // 'play' | 'pause' | 'garage' | 'result'
  var garageReturn = 'play';
  var duo = false;
  var selectedTrack = 0;
  var world = null;
  var loop = null;
  var contextLost = false;
  var snapCam = true;
  var drawCount = 0;
  var seedCounter = 404;

  var roundOpen = false;
  var resultLock = 0;
  var bannerT = 0;
  var tutStart = false, tutDone = false;

  // Edge input queues
  var qLane = [0, 0];
  var qAction = [false, false];
  var qStart = [false, false];
  var mouseTargetLane = null;
  var lastPtr = { x: NaN, y: NaN };

  var BODY_ICONS = ['🏎️', '🚀', '🚌', '🚙'];
  var ITEM_ICONS = { plane: '✈️', shell: '💥', rocket: '🚀', shield: '🛡️' };
  var hudCache = { place: -1, prog: -1, coins: -1, speed: -1, boost: false, p1State: '', p2State: '' };

  function say(txt) { $('live').textContent = txt; }
  function focusCanvas() { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }

  function resetHeld() {
    qLane[0] = qLane[1] = 0;
    qAction[0] = qAction[1] = false;
    qStart[0] = qStart[1] = false;
    mouseTargetLane = null;
    lastPtr.x = lastPtr.y = NaN;
    Kit.keys.reset();
  }

  function closeOpenRound(reason) {
    if (!roundOpen) return;
    roundOpen = false;
    Kit.stats.end(reason || 'quit');
  }

  function ensureRoundStarted() {
    if (roundOpen || !world) return;
    roundOpen = true;
    var rid = (world.duo ? 'duo-' : 't') + world.id;
    Kit.stats.round(rid);
    if (!tutDone) {
      tutDone = true;
      Kit.stats.tutorial('done');
    }
  }

  /* --------------------------------------------------------------- Screens & HUD */
  var SCREENS = { garage: 'scrGarage', pause: 'scrPause', result: 'scrResult' };
  function setMode(next) {
    mode = next;
    body.dataset.mode = next;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== next;
    $('hud').hidden = !(next === 'play' || next === 'pause');
    dirty = true;
    if (next === 'play') focusCanvas();
  }

  function showBanner(text, dur) {
    var el = $('banner');
    el.textContent = text;
    el.hidden = false;
    bannerT = dur || 1.3;
  }

  function syncModeButtons() {
    var bDuo = $('btnDuo');
    bDuo.setAttribute('aria-pressed', String(duo));
    bDuo.textContent = duo ? '👥 لاعبان ✓' : '👥 لاعبان';
    $('btnPauseDuo').textContent = duo ? '👤 التبديل للاعب واحد' : '👥 وضع لاعبين';
    $('p2ItemSlot').hidden = !duo;
    $('p1ItemTag').textContent = duo ? '1P' : 'تيربو';
    $('p1ItemKey').textContent = duo ? 'W / مسافة' : 'مسافة / انقر';
    $('gridCueText').textContent = duo
      ? 'اللاعب 1: A D + W · اللاعب 2: ← → + ↑ للانطلاق! 🏎️'
      : 'بدّل المسار بـ ← → أو الفأرة · واضغط مسافة للتيربو! 🏎️';
    var tabs = document.querySelectorAll('.tab-btn');
    for (var i = 0; i < tabs.length; i++) {
      tabs[i].classList.toggle('active', Number(tabs[i].dataset.track) === selectedTrack);
    }
  }

  function buildGarageUI() {
    $('garageCoins').querySelector('b').textContent = Kit.fmt(save.coins);
    var bGrid = $('bodyGrid');
    bGrid.innerHTML = '';
    for (var i = 0; i < E.BODIES.length; i++) {
      (function (idx) {
        var bd = E.BODIES[idx], owned = !!save.bodies[idx], active = save.body === idx;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'shop-item' + (active ? ' active' : '') + (!owned ? ' locked' : '');
        btn.innerHTML = '<span class="shop-ico">' + BODY_ICONS[idx] + '</span><span class="shop-name">' + bd.name + '</span><span class="shop-tag">' + (active ? '✓' : (owned ? 'اختر' : '🪙 ' + bd.cost)) + '</span>';
        btn.addEventListener('click', function () {
          if (E.buyBody(save, idx)) {
            if (J) J.chime(2);
            persist();
            if (world) { world.karts[0].body = save.body; }
            buildGarageUI();
            dirty = true;
          } else if (J) J.error();
        });
        bGrid.appendChild(btn);
      })(i);
    }
    var pGrid = $('paintGrid');
    pGrid.innerHTML = '';
    for (var j = 0; j < E.PAINTS.length; j++) {
      (function (idx) {
        var pt = E.PAINTS[idx], owned = !!save.paints[idx], active = save.paint === idx;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'shop-item' + (active ? ' active' : '') + (!owned ? ' locked' : '');
        btn.innerHTML = '<span class="swatch" style="background:' + pt.css + '"></span><span class="shop-name">' + pt.name + '</span><span class="shop-tag">' + (active ? '✓' : (owned ? 'اختر' : '🪙 ' + pt.cost)) + '</span>';
        btn.addEventListener('click', function () {
          if (E.buyPaint(save, idx)) {
            if (J) J.chime(2);
            persist();
            if (world) { world.karts[0].color = E.PAINTS[save.paint].hex; world.karts[0].trim = E.PAINTS[save.paint].trim; }
            buildGarageUI();
            dirty = true;
          } else if (J) J.error();
        });
        pGrid.appendChild(btn);
      })(j);
    }
  }

  /* --------------------------------------------------------------- Race Lifecycle */
  function startRace(trackIdx, opts) {
    opts = opts || {};
    if (trackIdx != null) selectedTrack = E.clamp(trackIdx | 0, 0, E.TRACKS.length - 1);
    closeOpenRound('quit');

    var aiPace = duo ? 0.90 : dda.value(0.78, 1.06);
    world = E.create({
      track: selectedTrack,
      duo: duo,
      aiPace: aiPace,
      body: save.body,
      paint: save.paint,
      seed: ++seedCounter * 31
    });

    resetHeld();
    Kit.hitstop.reset();
    resultLock = 0;
    bannerT = 0;
    $('banner').hidden = true;
    $('gridCue').hidden = false;

    hudCache.place = hudCache.prog = hudCache.coins = hudCache.speed = -1;
    hudCache.p1State = hudCache.p2State = '';

    if (!tutStart) {
      tutStart = true;
      Kit.stats.tutorial('start');
    }

    syncModeButtons();
    snapCam = true;
    setMode('play');
    updateHUD(true);
    drawMinimap();
    if (view) view.sync(world, E.FIXED_DT, true);
    say('جاهز في حلبة ' + world.L.name);
  }

  function pauseGame() {
    if (mode !== 'play') return;
    $('pauseSub').textContent = world ? (world.L.name + ' · 3 مسارات سريعة') : 'سيارتك جاهزة للانطلاق!';
    setMode('pause');
  }

  function resumeGame() {
    if (mode !== 'pause') return;
    resetHeld();
    setMode('play');
    if (J) J.select();
  }

  function openResult(summary) {
    resultLock = 0.4;
    if (roundOpen) {
      roundOpen = false;
      if (summary.duo) {
        Kit.stats.end('end');
      } else {
        dda.result(summary.outcome);
        Kit.stats.end(summary.place <= 3 ? 'win' : 'lose', summary.score);
      }
    }

    var resMeta = { newBest: false };
    if (summary.duo) {
      save.coins = E.clamp((save.coins | 0) + summary.coinsEarned, 0, 999999);
      persist();
      $('resTitle').textContent = 'فاز ' + summary.winnerName + '! 🏆';
      $('resPlace').textContent = summary.winner === 0 ? '1P 🏆' : '2P 🏆';
      if (J) J.levelUp();
    } else {
      resMeta = E.applyResult(save, selectedTrack, summary);
      persist();
      var titles = ['', 'المركز الأول! 🏆', 'المركز الثاني! 🥈', 'المركز الثالث! 🥉', 'حاول مجددًا! 🏁'];
      $('resTitle').textContent = titles[summary.place] || 'انتهى السباق!';
      $('resPlace').textContent = summary.place + '/4';
      if (J) {
        if (summary.place === 1) J.levelUp();
        else if (summary.place <= 3) J.star(summary.stars);
        else J.fail();
      }
    }

    $('resNewBest').hidden = !resMeta.newBest;
    $('resScore').textContent = Kit.fmt(summary.score);
    $('resCoins').textContent = '+' + Kit.fmt(summary.coinsEarned);
    var starEls = $('resStars').querySelectorAll('.star');
    for (var i = 0; i < starEls.length; i++) starEls[i].classList.toggle('on', i < summary.stars);
    $('btnNext').hidden = selectedTrack >= E.TRACKS.length - 1;
    setMode('result');
    if (view && world) {
      view.burst(world.karts[0].x, 2.2, world.karts[0].z, 26, [0xffd54f, 0xff4252, 0x22a7ff, 0x2ee06c], 12, 10, 0.36, 1.1);
    }
  }

  /* --------------------------------------------------------------- Events & SFX */
  function handleEvents(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var ev = w.ev[i];
      var isHuman = ev.kart === 0 || (w.duo && ev.kart === 1);
      if (ev.type === 'go') {
        $('gridCue').hidden = true;
        ensureRoundStarted();
        if (J) J.countdown(0);
        showBanner('انطلق! 🏁', 1.1);
      } else if (ev.type === 'lane' && isHuman) {
        if (J) J.tap();
      } else if (ev.type === 'dash' && isHuman) {
        if (J) J.whoosh(0.8);
        Kit.track.hit();
        showBanner('تيربو سريع! ⚡', 0.8);
        if (view) view.shake(0.35);
      } else if (ev.type === 'coin' && isHuman) {
        if (J) J.coin(w.karts[ev.kart].coins);
        Kit.track.hit();
        if (view) view.burst(ev.x, 1.2, ev.z, 8, [0xffe066, 0xffca28, 0xffffff], 6, 5, 0.26, 0.45);
      } else if (ev.type === 'boost') {
        if (isHuman) {
          if (J) J.whoosh(0.9);
          Kit.track.hit();
          showBanner('تيربو! ⚡', 0.85);
          if (view) view.shake(0.45);
        }
        if (view) view.burst(ev.x, 0.6, ev.z, 10, [0xffcf2b, 0x4df5ff, 0xffffff], 7, 4, 0.28, 0.42);
      } else if (ev.type === 'jump') {
        if (isHuman) { if (J) J.jump(0.8); Kit.track.hit(); showBanner('قفزة رائعة! 🚀', 0.9); }
        if (view) view.burst(ev.x, 0.6, ev.z, 10, [0xffffff, 0xffd54f], 6, 5, 0.26, 0.42);
      } else if (ev.type === 'land' && isHuman) {
        if (J) J.land(0.6);
        if (view) view.shake(0.28);
      } else if (ev.type === 'driftCharge' && isHuman) {
        if (J) J.chime(ev.stage);
      } else if (ev.type === 'driftBoost') {
        if (isHuman) {
          if (J) J.whoosh(ev.stage === 2 ? 1.0 : 0.72);
          Kit.track.hit();
          showBanner(ev.stage === 2 ? 'دريفت ذهبي! 🔥' : 'تيربو دريفت! ⚡', 0.9);
          if (view) view.shake(ev.stage === 2 ? 0.55 : 0.30);
        }
        if (view) view.burst(ev.x, 0.5, ev.z, 12, ev.stage === 2 ? [0xffd600, 0xff6b22] : [0x38d9ff, 0xffffff], 8, 5, 0.28, 0.45);
      } else if (ev.type === 'pickup' && isHuman) {
        if (J) J.pop(0.75);
        Kit.track.hit();
        var def = E.ITEMS[ev.item];
        if (def) showBanner(def.icon + ' ' + def.name, 1.0);
        if (view) view.burst(ev.x, 1.4, ev.z, 10, [0xffcf2b, 0xffffff, def ? def.color : 0xffffff], 7, 5, 0.26, 0.45);
      } else if (ev.type === 'planeFire' || ev.type === 'shellFire') {
        if (isHuman) { if (J) J.whoosh(0.95); showBanner(ev.type === 'planeFire' ? 'طائرة موجّهة! ✈️' : 'ممحاة خارقة! 💥', 0.9); if (view) view.shake(0.32); }
      } else if (ev.type === 'rocket') {
        if (isHuman) { if (J) J.whoosh(1.0); showBanner('صاروخ التيربو! 🚀', 1.0); if (view) view.shake(0.65); }
      } else if (ev.type === 'shield') {
        if (isHuman) { if (J) J.chime(3); showBanner('درع المطاط! 🛡️', 1.0); }
      } else if (ev.type === 'shieldBlock') {
        if (isHuman) { if (J) J.chime(2); }
        if (view) view.burst(ev.x, 1.2, ev.z, 12, [0x38e890, 0xffffff], 8, 6, 0.28, 0.45);
      } else if (ev.type === 'missileHit') {
        var hitHuman = isHuman, atkHuman = ev.attacker === 0 || (w.duo && ev.attacker === 1);
        if (hitHuman || atkHuman) {
          Kit.hitstop(0.05);
          if (view) view.shake(0.85);
          if (J) J.impact(0.9);
          if (atkHuman && !hitHuman) { if (J) J.streak(3); Kit.track.hit(); showBanner('إصابة رائعة! 🎯', 1.0); }
          else if (hitHuman) { Kit.track.miss(); showBanner('مفاجأة! 💥', 0.9); }
        }
        if (view) view.burst(ev.x, 1.4, ev.z, 22, [0xff3d7f, 0xffe066, 0x29e3ff, 0x2ee06c], 12, 9, 0.34, 0.72);
      } else if (ev.type === 'eraser') {
        if (isHuman) { if (J) J.pop(0.8); Kit.track.miss(); if (view) view.shake(0.4); }
        if (view) view.burst(ev.x, 0.9, ev.z, 10, [0xff77a9, 0x3ba7ff, 0xffffff], 7, 6, 0.25, 0.45);
      } else if (ev.type === 'inkHit') {
        if (isHuman) { if (J) J.impact(0.6); Kit.track.miss(); showBanner('بقعة حبر! 💧', 0.85); if (view) view.shake(0.5); }
        if (view) view.burst(ev.x, 0.7, ev.z, 10, [0x2c1d6b, 0x6247aa, 0x99aaff], 7, 5, 0.26, 0.48);
      } else if (ev.type === 'warp') {
        if (J) J.jump(0.85);
        showBanner('تلحّق سريع! ✨', 0.9);
      } else if (ev.type === 'raceOver') {
        openResult(ev.summary);
      }
    }
    w.ev.length = 0;
  }

  /* --------------------------------------------------------------- HUD & Minimap */
  function syncSlot(slotEl, icoEl, tagEl, k, isP2) {
    var key = (k.item || '') + ':' + (k.dashCd <= 0 ? '1' : '0');
    var cacheKey = isP2 ? 'p2State' : 'p1State';
    if (hudCache[cacheKey] === key) return;
    hudCache[cacheKey] = key;
    if (k.item && ITEM_ICONS[k.item]) {
      icoEl.textContent = ITEM_ICONS[k.item];
      if (tagEl) tagEl.textContent = isP2 ? '2P' : 'سلاح';
      slotEl.className = 'item-slot ready' + (isP2 ? ' p2-slot' : '');
    } else if (k.dashCd <= 0) {
      icoEl.textContent = '⚡';
      if (tagEl) tagEl.textContent = isP2 ? '2P' : 'تيربو';
      slotEl.className = 'item-slot dash-ready' + (isP2 ? ' p2-slot' : '');
    } else {
      icoEl.textContent = '⏳';
      if (tagEl) tagEl.textContent = isP2 ? '2P' : 'شحن';
      slotEl.className = 'item-slot cooling' + (isP2 ? ' p2-slot' : '');
    }
  }

  function updateHUD(force) {
    if (!world) return;
    var p1 = world.karts[0], p2 = world.karts[1];
    if (force || hudCache.place !== p1.place) {
      hudCache.place = p1.place;
      $('hudPlace').textContent = p1.place + '/4';
      $('hudPlaceWrap').className = 'pill place-pill p' + p1.place + (p1.place === 1 ? 'st' : (p1.place === 2 ? 'nd' : (p1.place === 3 ? 'rd' : 'th')));
    }
    var prog = Math.min(100, Math.round((Math.max(0, p1.dist) / (world.L.len * E.LAPS)) * 100));
    if (force || hudCache.prog !== prog) {
      hudCache.prog = prog;
      $('hudProg').textContent = prog + '%';
    }
    if (force || hudCache.coins !== p1.coins) {
      hudCache.coins = p1.coins;
      $('hudCoins').textContent = String(p1.coins);
    }
    var kmh = Math.round(Math.abs(p1.speed) * 4.5);
    var boosted = p1.boostT > 0 || p1.rocketT > 0;
    if (force || hudCache.speed !== kmh || hudCache.boost !== boosted) {
      hudCache.speed = kmh; hudCache.boost = boosted;
      $('hudSpeed').textContent = String(kmh);
      $('hudSpeedWrap').classList.toggle('boost', boosted);
    }
    syncSlot($('p1ItemSlot'), $('p1ItemIco'), $('p1ItemTag'), p1, false);
    if (duo) syncSlot($('p2ItemSlot'), $('p2ItemIco'), null, p2, true);
  }

  function drawMinimap() {
    if (!world || !mapCtx) return;
    var L = world.L, w = mapCanvas.width, h = mapCanvas.height;
    mapCtx.clearRect(0, 0, w, h);
    var b = L.bounds;
    var scale = Math.min((w - 16) / Math.max(1, b.maxX - b.minX + 18), (h - 16) / Math.max(1, b.maxZ - b.minZ + 18));
    var cx = (b.minX + b.maxX) * 0.5, cz = (b.minZ + b.maxZ) * 0.5;
    function mx(x) { return w * 0.5 + (x - cx) * scale; }
    function my(z) { return h * 0.5 + (z - cz) * scale; }

    mapCtx.beginPath();
    for (var i = 0; i < L.samples.length; i += 3) {
      var sx = mx(L.samples[i].x), sy = my(L.samples[i].z);
      if (i === 0) mapCtx.moveTo(sx, sy); else mapCtx.lineTo(sx, sy);
    }
    mapCtx.closePath();
    mapCtx.lineWidth = 6; mapCtx.strokeStyle = 'rgba(255,255,255,0.35)'; mapCtx.stroke();
    mapCtx.lineWidth = 3; mapCtx.strokeStyle = '#ffffff'; mapCtx.stroke();

    for (i = world.karts.length - 1; i >= 0; i--) {
      var k = world.karts[i];
      mapCtx.beginPath();
      mapCtx.arc(mx(k.x), my(k.z), k.human ? 4.8 : 3.2, 0, Math.PI * 2);
      mapCtx.fillStyle = '#' + ('000000' + k.color.toString(16)).slice(-6);
      mapCtx.fill();
      mapCtx.lineWidth = 1.5; mapCtx.strokeStyle = k.human ? '#fff' : '#182038'; mapCtx.stroke();
    }
  }

  /* --------------------------------------------------------------- Loop */
  function update(dt) {
    if (resultLock > 0) resultLock = Math.max(0, resultLock - dt);
    if (mode !== 'play' || !world) {
      Kit.keys.endFrame();
      return;
    }

    if (!Kit.hitstop.tick(dt)) {
      var inputs = [
        { laneDelta: qLane[0], targetLane: (!duo ? mouseTargetLane : null), action: qAction[0], start: qStart[0] },
        { laneDelta: qLane[1], targetLane: null, action: qAction[1], start: qStart[1] }
      ];
      qLane[0] = qLane[1] = 0;
      qAction[0] = qAction[1] = false;
      qStart[0] = qStart[1] = false;

      E.step(world, dt, inputs);
      handleEvents(world);
    }

    if (bannerT > 0) {
      bannerT -= dt;
      if (bannerT <= 0) $('banner').hidden = true;
    }

    updateHUD(false);
    drawMinimap();
    if (view) view.sync(world, dt, snapCam);
    snapCam = false;
    dirty = true;
    Kit.keys.endFrame();
  }

  function render() {
    if (!view || contextLost || !dirty) return;
    var activePlaying = mode === 'play' && !!world && world.started;
    if (!view.mayDraw(performance.now(), activePlaying)) return;
    view.render();
    drawCount++;
    dirty = false;
  }

  /* --------------------------------------------------------------- Input Handlers */
  window.addEventListener('keydown', function (e) {
    if (e.repeat || !Kit.isGameKeyEvent(e)) return;
    var c = e.code;

    if (c === 'Escape' || c === 'KeyP') {
      if (mode === 'play') { e.preventDefault(); pauseGame(); return; }
      if (mode === 'pause') { e.preventDefault(); resumeGame(); return; }
      if (mode === 'garage') { e.preventDefault(); setMode(garageReturn); return; }
    }

    if (mode === 'result') {
      if (resultLock <= 0 && (c === 'Enter' || c === 'Space' || c === 'KeyR')) {
        e.preventDefault();
        if (J) J.select();
        startRace(selectedTrack);
      }
      return;
    }

    if (mode === 'pause' && c === 'KeyR') {
      e.preventDefault();
      if (J) J.select();
      startRace(selectedTrack);
      return;
    }

    if (mode !== 'play') return;

    if (c === 'KeyR') { e.preventDefault(); if (J) J.select(); startRace(selectedTrack); return; }

    if (!duo) {
      if (c === 'ArrowLeft' || c === 'KeyA') { e.preventDefault(); mouseTargetLane = null; qLane[0] = -1; qStart[0] = true; }
      else if (c === 'ArrowRight' || c === 'KeyD') { e.preventDefault(); mouseTargetLane = null; qLane[0] = 1; qStart[0] = true; }
      else if (c === 'Space' || c === 'ArrowUp' || c === 'KeyW' || c === 'KeyE' || c === 'Enter') {
        e.preventDefault(); qAction[0] = true; qStart[0] = true;
      }
    } else {
      // 2P: P1 = A/D + W/Space, P2 = Left/Right + Up/Enter
      if (c === 'KeyA') { e.preventDefault(); qLane[0] = -1; qStart[0] = true; }
      else if (c === 'KeyD') { e.preventDefault(); qLane[0] = 1; qStart[0] = true; }
      else if (c === 'KeyW' || c === 'Space') { e.preventDefault(); qAction[0] = true; qStart[0] = true; }
      else if (c === 'ArrowLeft') { e.preventDefault(); qLane[1] = -1; qStart[1] = true; }
      else if (c === 'ArrowRight') { e.preventDefault(); qLane[1] = 1; qStart[1] = true; }
      else if (c === 'ArrowUp' || c === 'Enter') { e.preventDefault(); qAction[1] = true; qStart[1] = true; }
    }
  });

  // Mouse X lane glide & Click action (ignores top HUD / (3,3) unlock click!)
  canvas.addEventListener('pointermove', function (e) {
    if (mode !== 'play' || !world || duo) return;
    if (e.clientY < 76 || e.clientX < 28) return;
    if (lastPtr.x === lastPtr.x && Math.hypot(e.clientX - lastPtr.x, e.clientY - lastPtr.y) < 12) return;
    lastPtr.x = e.clientX; lastPtr.y = e.clientY;
    var r = canvas.getBoundingClientRect();
    var u = (e.clientX - r.left) / Math.max(1, r.width);
    var want = u < 0.36 ? -1 : (u > 0.64 ? 1 : 0);
    if (world.started) {
      mouseTargetLane = want;
    } else if (want !== world.karts[0].lane) {
      mouseTargetLane = want;
      qStart[0] = true;
    }
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (e.button !== 0 || mode !== 'play' || !world) return;
    if (e.clientY < 76 || e.clientX < 28) return; // Ignore top-left unlock clicks & HUD band!
    focusCanvas();
    if (!duo) {
      qAction[0] = true;
      qStart[0] = true;
    }
  });

  function bindBtn(id, fn) {
    var el = $(id);
    if (!el) return;
    el.addEventListener('click', function (e) {
      if (e.detail > 0) el.blur();
      fn();
    });
  }
  bindBtn('btnPause', pauseGame);
  bindBtn('btnResume', resumeGame);
  bindBtn('btnRestart', function () { if (J) J.select(); startRace(selectedTrack); });
  bindBtn('btnDuo', function () { duo = !duo; if (J) J.toggle(duo); startRace(selectedTrack); });
  bindBtn('btnPauseDuo', function () { duo = !duo; if (J) J.toggle(duo); startRace(selectedTrack); });
  bindBtn('btnGarage', function () { garageReturn = 'play'; if (J) J.select(); buildGarageUI(); setMode('garage'); });
  bindBtn('btnResGarage', function () { garageReturn = 'result'; if (J) J.select(); buildGarageUI(); setMode('garage'); });
  bindBtn('btnGarageBack', function () { if (J) J.back(); setMode(garageReturn); });
  bindBtn('btnAgain', function () { if (J) J.select(); startRace(selectedTrack); });
  bindBtn('btnNext', function () { if (J) J.select(); startRace(Math.min(E.TRACKS.length - 1, selectedTrack + 1)); });
  bindBtn('p1ItemSlot', function () { if (mode === 'play') { qAction[0] = true; qStart[0] = true; } });

  var tabBtns = document.querySelectorAll('.tab-btn');
  for (var ti = 0; ti < tabBtns.length; ti++) {
    tabBtns[ti].addEventListener('click', (function (btn) {
      return function (e) {
        if (e.detail > 0) btn.blur();
        if (J) J.select();
        startRace(Number(btn.dataset.track));
      };
    })(tabBtns[ti]));
  }

  /* --------------------------------------------------------------- Resize, Lifecycle & Context */
  function resize() {
    if (!view) return;
    view.resize(Math.max(1, window.innerWidth), Math.max(1, window.innerHeight));
    dirty = true;
    if (mode === 'pause') render();
  }
  window.addEventListener('resize', resize);

  Kit.motion.onChange(function (reduced) { if (view) view.calm = reduced; });
  Kit.muteButton();
  Kit.lifecycle({
    pause: function () { if (mode === 'play') pauseGame(); },
    reset: resetHeld
  });
  Kit.webgl.watchContext(canvas, {
    notice: 'ctxNotice',
    onLost: function () { contextLost = true; },
    onRestored: function () { contextLost = false; dirty = true; }
  });

  /* --------------------------------------------------------------- Public Debug / Test Hook */
  function snapshotState() {
    var w = world;
    return {
      screen: mode,
      duo: duo,
      trackIdx: selectedTrack,
      id: w ? w.id : E.TRACKS[selectedTrack].id,
      worldTime: w ? Math.round(w.worldTime * 100) / 100 : 0,
      time: w ? Math.round(w.time * 100) / 100 : 0,
      started: w ? w.started : false,
      finished: w ? w.finished : false,
      p1Dist: w ? Math.round(w.p1Dist * 100) / 100 : 0,
      lane: w ? w.karts[0].lane : 0,
      laneSwitches: w ? w.laneSwitches : 0,
      actionsUsed: w ? w.actionsUsed : 0,
      laps: E.LAPS,
      roundOpen: roundOpen,
      gfxLight: !!gfx.light,
      cam: view && view.camInfo ? view.camInfo() : null,
      draws: drawCount,
      karts: w ? w.karts.map(function (k) {
        return {
          id: k.id, lane: k.lane, x: Math.round(k.x * 100) / 100, y: Math.round(k.y * 100) / 100, z: Math.round(k.z * 100) / 100,
          speed: Math.round(k.speed * 100) / 100, place: k.place, coins: k.coins, item: k.item,
          drifting: k.drifting, driftStage: k.driftStage, boostT: Math.round(k.boostT * 100) / 100,
          shieldT: Math.round(k.shieldT * 100) / 100, spinT: Math.round(k.spinT * 100) / 100, finished: k.finished
        };
      }) : [],
      save: save
    };
  }

  window.__game = {
    get state() { return snapshotState(); },
    get world() { return world; },
    selectTrack: function (idx) { startRace(idx); },
    setDuo: function (on) { duo = !!on; startRace(selectedTrack); }
  };

  /* --------------------------------------------------------------- Instant Boot onto Track 1 */
  try {
    view = A.createView(canvas, { gfx: gfx, reducedMotion: Kit.motion.reduced() });
    if (!view) {
      $('hud').hidden = true;
      $('scrError').hidden = false;
      return;
    }
    startRace(0);
    resize();
    render();
    loop = Kit.loop(update, render);
    Kit.ready();
  } catch (err) {
    $('hud').hidden = true;
    $('scrError').hidden = false;
    Kit.fail(err, 'webgl');
  }
})();

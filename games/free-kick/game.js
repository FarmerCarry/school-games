/* Free Kick Stars 3D (ركلة البطولة) — UI, RTL Arabic HUD, Tactile Drag/Keyboard/2P Controls, Procedural SFX & Kit Integration.
 * Pure simulation lives in engine.js; Three.js stadium renderer lives in renderer.js. Zero BGM! */
(function () {
  'use strict';

  var E = window.FreeKickEngine;
  var R = window.FreeKickRenderer;
  var Kit = window.Kit;
  var J = Kit && Kit.juice;

  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  var canvas = $('game');
  var body = document.body;

  /* --------------------------------------------------------------- Persistence & Save Status */
  var store = Kit.store('free-kick');
  var siteStore = Kit.store('site');
  var pendingGfxWrite = null;

  function defaultSave() {
    var stars = [];
    for (var i = 0; i < 15; i++) stars.push(0);
    return {
      unlocked: 0,
      stars: stars,
      coins: 0,
      bestScore: 0,
      bestStreak: 0,
      ownedBalls: { classic: true },
      equippedBall: 'classic',
      tutDone: false
    };
  }

  function sanitizeSave(raw) {
    var base = defaultSave();
    if (!raw || typeof raw !== 'object') return base;
    var maxLvl = (E && E.LEVELS ? E.LEVELS.length : 15) - 1;
    base.unlocked = clamp(raw.unlocked | 0, 0, maxLvl);
    if (Array.isArray(raw.stars)) {
      for (var i = 0; i <= maxLvl; i++) {
        base.stars[i] = clamp(raw.stars[i] | 0, 0, 3);
        if (base.stars[i] > 0 && i + 1 <= maxLvl && base.unlocked < i + 1) {
          base.unlocked = i + 1;
        }
      }
    }
    base.coins = Math.max(0, raw.coins | 0);
    base.bestScore = Math.max(0, raw.bestScore | 0);
    base.bestStreak = Math.max(0, raw.bestStreak | 0);
    if (raw.ownedBalls && typeof raw.ownedBalls === 'object') {
      var skins = (E && E.BALL_SKINS) || [];
      for (var s = 0; s < skins.length; s++) {
        var id = skins[s].id;
        if (raw.ownedBalls[id]) base.ownedBalls[id] = true;
      }
    }
    base.ownedBalls.classic = true;
    var eq = typeof raw.equippedBall === 'string' ? raw.equippedBall : 'classic';
    base.equippedBall = base.ownedBalls[eq] ? eq : 'classic';
    base.tutDone = !!raw.tutDone;
    return base;
  }

  var save = sanitizeSave(store.get('save_v1', null));
  var saveDirty = false;
  var saveStatus = Kit.saveStatus({ retry: saveAll });

  function saveAll() {
    var ok = true;
    if (saveDirty) {
      if (store.set('save_v1', save) === false) ok = false;
      else saveDirty = false;
    }
    if (pendingGfxWrite !== null) {
      if (store.set('gfx', pendingGfxWrite) === false) ok = false;
      else {
        siteStore.set('gfx-light', pendingGfxWrite === 'light' ? 1 : 0);
        pendingGfxWrite = null;
      }
    }
    if (!ok) {
      saveStatus.failed();
      return false;
    }
    saveStatus.saved();
    return true;
  }

  function markSaveAndPersist() {
    saveDirty = true;
    return saveAll();
  }

  function totalStars() {
    var sum = 0;
    for (var i = 0; i < save.stars.length; i++) sum += save.stars[i] | 0;
    return sum;
  }

  /* --------------------------------------------------------------- Light Graphics Controller */
  var gfxBtn = $('btnGfx');
  var gfxCtrl = (function () {
    if (typeof Kit.gfx === 'function') {
      return Kit.gfx('free-kick', {
        apply: function (isLight) {
          syncGfxUI(isLight);
          if (view && view.setLightMode) view.setLightMode(isLight);
          dirty = true;
        }
      });
    }
    var q = '';
    try { q = window.location.search || ''; } catch (e) { /* ignore */ }
    var forced = /[?&]lq\b/.test(q) ? 'light' : /[?&]hq\b/.test(q) ? 'full' : null;
    var savedGfx = store.get('gfx', null);
    if (savedGfx !== 'light' && savedGfx !== 'full') savedGfx = null;
    var sv = siteStore.get('gfx-light', false);
    var siteLight = sv === true || sv === 1 || sv === '1';
    var soft = !!(Kit.webgl && Kit.webgl.isSoftware && Kit.webgl.isSoftware());
    var currentLight = forced ? forced === 'light' : savedGfx ? savedGfx === 'light' : (siteLight || soft);
    return {
      get light() { return currentLight; },
      set: function (nextLight) {
        currentLight = !!nextLight;
        pendingGfxWrite = currentLight ? 'light' : 'full';
        saveAll();
        syncGfxUI(currentLight);
        if (view && view.setLightMode) view.setLightMode(currentLight);
        dirty = true;
      }
    };
  })();

  function syncGfxUI(isLight) {
    if (!gfxBtn) return;
    gfxBtn.setAttribute('aria-pressed', isLight ? 'true' : 'false');
    gfxBtn.title = isLight ? 'الرسوم الخفيفة مفعّلة (انقر للرسوم الكاملة)' : 'تبديل الرسوم الخفيفة';
  }

  /* --------------------------------------------------------------- DDA */
  var dda = Kit.dda('free-kick', { id: 'main', target: 0.72, tiers: 5 });

  /* --------------------------------------------------------------- Runtime State */
  var screen = 'title'; // 'title' | 'shop' | 'play' | 'pause' | 'result' | 'error'
  var currentMode = 'cup'; // 'cup' | 'endless' | 'duo'
  var selectedStage = save.unlocked;
  var currentRoundId = 'w1-1';

  var sim = null;
  var attractSim = null;
  var view = null;
  var contextLost = false;
  var dirty = true;
  var aimActiveUntil = 0;
  function touchAimActivity(ms) {
    aimActiveUntil = Math.max(aimActiveUntil, performance.now() + (ms || 260));
  }
  var roundOpen = false;
  var playerActions = 0;
  var resultGuard = 0;

  var tutorialShownThisSession = false;

  // Power & Sweet-Spot Tuning (triangle wave, zero auto-misfire, forgiving quick-tap)
  var POWER_MIN = 0.42;
  var POWER_MAX = 1.0;
  var POWER_CYCLE_S = 1.15;
  var SWEET_LO = 0.72;
  var SWEET_HI = 0.90;
  var QUICK_TAP_S = 0.18;
  var QUICK_TAP_POWER = 0.68;

  function oscillatePower(elapsedSec) {
    var t = elapsedSec > 0 ? elapsedSec : 0;
    var phase = (t % POWER_CYCLE_S) / POWER_CYCLE_S;
    var tri = phase <= 0.5 ? (phase * 2) : (2 - phase * 2);
    return POWER_MIN + (POWER_MAX - POWER_MIN) * tri;
  }

  function isSweetSpotPower(pwr) {
    return pwr >= SWEET_LO && pwr <= SWEET_HI;
  }

  // Aim & Shot Charge State
  var aimCtrl = {
    yaw: 0,
    loft: 1.25,
    spin: 0,
    power: QUICK_TAP_POWER,
    charging: false,
    usedKeyboardInDuo: false
  };

  var kbCharge = {
    active: false,
    key: '',
    startedMs: 0,
    elapsed: 0
  };

  // Pre-allocated drag sample buffer (zero GC churn!)
  var DRAG_MAX_SAMPLES = 32;
  var dragSamples = [];
  for (var dsi = 0; dsi < DRAG_MAX_SAMPLES; dsi++) dragSamples.push({ x: 0, y: 0 });
  var drag = {
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    curX: 0,
    curY: 0,
    startLoft: 1.2,
    baseSpin: 0,
    startedMs: 0,
    holdTime: 0,
    sampleCount: 0,
    maxDist: 0,
    hasTarget: false,
    targetX: 0,
    targetY: 1.25
  };

  // Kick state for current kick
  var currentKickShooter = 0;

  // Cached DOM refs (zero per-frame lookup/allocation)
  var scrTitleEl = $('scrTitle');
  var hudEl = $('hud');
  var swipeSvgEl = $('swipeSvg');
  var swipePathEl = $('swipePath');
  var swipeTipEl = $('swipeTip');
  var calloutBannerEl = $('calloutBanner');
  var calloutMetaEl = $('calloutMeta');
  var calloutSweetEl = $('calloutSweet');
  var calloutSpeedEl = $('calloutSpeed');
  var hudStarFillEl = $('hudStarFill');
  var gaugeFillEl = $('gaugeFill');
  var gaugePinEl = $('gaugePin');
  var spinFillEl = $('spinFill');
  var spinPinEl = $('spinPin');

  var lastWindKey = '';
  var lastStreakKey = '';
  var lastStarBarKey = '';

  // Timer-free banner & world-space callout pools (zero setTimeout leaks!)
  var bannerTimer = 0;
  var worldPopEls = Array.prototype.slice.call(document.querySelectorAll('#calloutLayer .world-pop'));
  var worldPops = [];
  for (var wpi = 0; wpi < worldPopEls.length; wpi++) {
    worldPops.push({ el: worldPopEls[wpi], active: false, x: 0, y: 0, z: 0, t: 0, life: 1.0, offsetY: 0, lastX: 0, lastY: 0 });
  }

  // Pre-built fixed DOM pools (zero DOM growth across restarts!)
  var cupDotEls = [];
  var duoDotEls = [[], []];
  var shopItemEls = [];
  var rewardPillEls = [];

  function initFixedDomPools() {
    var cupWrap = $('hudKickDots');
    cupWrap.innerHTML = '';
    for (var i = 0; i < 5; i++) {
      var d = document.createElement('span');
      d.className = 'k-dot';
      cupWrap.appendChild(d);
      cupDotEls.push(d);
    }

    var d1Wrap = $('duoP1Dots');
    var d2Wrap = $('duoP2Dots');
    d1Wrap.innerHTML = '';
    d2Wrap.innerHTML = '';
    for (var j = 0; j < 5; j++) {
      var s1 = document.createElement('span');
      s1.className = 'duo-dot';
      s1.textContent = '⚪';
      d1Wrap.appendChild(s1);
      duoDotEls[0].push(s1);

      var s2 = document.createElement('span');
      s2.className = 'duo-dot';
      s2.textContent = '⚪';
      d2Wrap.appendChild(s2);
      duoDotEls[1].push(s2);
    }

    var rewWrap = $('resRewards');
    rewWrap.innerHTML = '';
    for (var r = 0; r < 3; r++) {
      var rp = document.createElement('span');
      rp.className = 'pill';
      rp.hidden = true;
      rewWrap.appendChild(rp);
      rewardPillEls.push(rp);
    }

    var grid = $('ballGrid');
    grid.innerHTML = '';
    var skins = (E && E.BALL_SKINS) || [];
    for (var b = 0; b < skins.length; b++) {
      var skin = skins[b];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ball-item';
      btn.dataset.skin = skin.id;

      var orb = document.createElement('span');
      orb.className = 'ball-orb';
      var c0 = (skin.colors && skin.colors[0]) || '#ffffff';
      var c1 = (skin.colors && skin.colors[1]) || '#1e272e';
      var c2 = (skin.colors && skin.colors[2]) || '#38bdf8';
      orb.style.background = 'radial-gradient(circle at 34% 30%, ' + c0 + ' 0%, ' + c0 + ' 44%, ' + c1 + ' 46%, ' + c1 + ' 72%, ' + c2 + ' 100%)';

      var nm = document.createElement('span');
      nm.className = 'ball-name';
      nm.textContent = skin.name;

      var tag = document.createElement('span');
      tag.className = 'ball-tag';
      tag.setAttribute('dir', 'ltr');

      btn.appendChild(orb);
      btn.appendChild(nm);
      btn.appendChild(tag);
      btn.addEventListener('click', makeShopHandler(skin.id));
      grid.appendChild(btn);
      shopItemEls.push({ btn: btn, tag: tag, skin: skin });
    }
  }

  function makeShopHandler(skinId) {
    return function () {
      onSelectBallSkin(skinId);
    };
  }

  /* --------------------------------------------------------------- Action-Gated Flight SFX */
  var activeFlightNodes = null;
  var whooshBuf = null;

  function stopFlightAudio() {
    if (!activeFlightNodes) return;
    try {
      var c = Kit.audio.ctx;
      if (c && activeFlightNodes.gain) {
        activeFlightNodes.gain.gain.cancelScheduledValues(c.currentTime);
        activeFlightNodes.gain.gain.setValueAtTime(0, c.currentTime);
      }
    } catch (e) { /* ignore */ }
    try { activeFlightNodes.src.stop(0); } catch (e) { /* ignore */ }
    try { activeFlightNodes.src.disconnect(); } catch (e) { /* ignore */ }
    try { activeFlightNodes.filter.disconnect(); } catch (e) { /* ignore */ }
    try { activeFlightNodes.gain.disconnect(); } catch (e) { /* ignore */ }
    activeFlightNodes = null;
  }

  function startFlightWhoosh(spinMag, isFire) {
    stopFlightAudio();
    if (screen !== 'play' || !Kit.audio.ctx || Kit.audio.muted) return;
    if (spinMag < 0.22 && !isFire) return;
    try {
      var c = Kit.audio.ctx;
      if (c.state !== 'running') return;
      if (!whooshBuf || whooshBuf.sampleRate !== c.sampleRate) {
        whooshBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
        var ch = whooshBuf.getChannelData(0);
        for (var i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      }
      var src = c.createBufferSource();
      src.buffer = whooshBuf;
      var filter = c.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = isFire ? 1.8 : 2.6;
      var t0 = c.currentTime;
      var dur = 0.85;
      var baseFreq = isFire ? 420 : (540 + spinMag * 520);
      filter.frequency.setValueAtTime(baseFreq, t0);
      filter.frequency.exponentialRampToValueAtTime(baseFreq * 1.65, t0 + dur);

      var gain = c.createGain();
      var peak = Math.min(0.18, 0.06 + spinMag * 0.09 + (isFire ? 0.05 : 0));
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(peak, t0 + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(Kit.audio.master);
      src.start(t0);
      src.stop(t0 + dur + 0.02);
      var ref = { src: src, filter: filter, gain: gain };
      activeFlightNodes = ref;
      src.onended = function () {
        if (activeFlightNodes === ref) activeFlightNodes = null;
      };
    } catch (e) {
      activeFlightNodes = null;
    }
  }

  function sfxKick(power, spin, fireBall, sweetSpot) {
    if (screen !== 'play') return;
    var p = clamp(power || 0.6, 0.3, 1);
    if (J) J.impact(p);
    Kit.audio.tone({ freq: 145 + p * 35, to: 46, type: 'sine', dur: 0.13, vol: 0.28 });
    if (sweetSpot) {
      if (J) J.chime(2);
      Kit.audio.tone({ freq: 920, to: 1380, type: 'triangle', dur: 0.14, vol: 0.16 });
    }
    var sm = Math.abs(spin || 0);
    if (fireBall && J) J.whoosh(0.92);
    else if (sm > 0.35 && J) J.whoosh(clamp(sm, 0.35, 0.95));
    startFlightWhoosh(sm, !!fireBall);
  }

  function sfxPostHit() {
    stopFlightAudio();
    if (screen !== 'play') return;
    if (J) J.impact(0.65);
    Kit.audio.tone({ freq: 920, to: 880, type: 'triangle', dur: 0.28, vol: 0.24 });
    Kit.audio.tone({ freq: 1385, to: 1320, type: 'sine', dur: 0.2, vol: 0.15, delay: 0.01 });
  }

  function sfxWallHit(smashed) {
    if (!smashed) stopFlightAudio();
    if (screen !== 'play') return;
    if (smashed) {
      if (J) { J.impact(0.9); J.pop(0.85); }
    } else {
      if (J) J.pop(0.45);
      Kit.audio.tone({ freq: 240, to: 125, type: 'triangle', dur: 0.11, vol: 0.22 });
    }
  }

  function sfxSave() {
    stopFlightAudio();
    if (screen !== 'play') return;
    if (J) J.land(0.75);
    Kit.audio.noise({ dur: 0.11, vol: 0.26, filter: 980, to: 220 });
  }

  function sfxTarget(bullseye, mult) {
    if (screen !== 'play') return;
    if (J) {
      J.chime(bullseye ? 3 : 2);
      J.coin(clamp(mult || 2, 1, 5));
    }
  }

  function sfxGoal(topBin, curveGoal) {
    stopFlightAudio();
    if (screen !== 'play') return;
    // Net swish + referee whistle + short stadium cheer (< 0.85s one-shot)
    Kit.audio.noise({ dur: 0.22, vol: 0.25, filter: 2800, to: 620 });
    Kit.audio.noise({ dur: 0.62, vol: 0.18, filter: 1050, to: 380, delay: 0.05 });
    Kit.audio.tone({ freq: 2680, to: 2790, type: 'sine', dur: 0.11, vol: 0.1, delay: 0.04 });
    if (J) J.star(topBin ? 3 : curveGoal ? 2 : 1);
  }

  /* --------------------------------------------------------------- Callouts & Banners */
  function hideSwipeRibbon() {
    if (swipeSvgEl && !swipeSvgEl.hasAttribute('hidden')) {
      swipeSvgEl.setAttribute('hidden', '');
      swipeSvgEl.classList.remove('hot');
    }
  }

  function updateSwipeRibbon() {
    if (!swipeSvgEl || !swipePathEl || !swipeTipEl) return;
    if (!drag.active || screen !== 'play') {
      hideSwipeRibbon();
      return;
    }
    var x0 = drag.startX, y0 = drag.startY;
    var x1 = drag.curX, y1 = drag.curY;
    var dx = x1 - x0, dy = y1 - y0;
    var chord = Math.hypot(dx, dy);
    if (chord < 10) {
      hideSwipeRibbon();
      return;
    }
    var midX = (x0 + x1) * 0.5;
    var midY = (y0 + y1) * 0.5;
    var ctrlX = midX;
    var ctrlY = midY;
    if (drag.sampleCount >= 3) {
      var ux = dx / chord, uy = dy / chord;
      var peakBow = 0;
      var bowIdx = -1;
      for (var i = 1; i < drag.sampleCount - 1; i++) {
        var sx = dragSamples[i].x - x0;
        var sy = dragSamples[i].y - y0;
        var lat = sx * (-uy) + sy * ux;
        if (Math.abs(lat) > Math.abs(peakBow)) {
          peakBow = lat;
          bowIdx = i;
        }
      }
      if (bowIdx !== -1 && Math.abs(peakBow) >= 6) {
        ctrlX = midX + (dragSamples[bowIdx].x - midX) * 1.75;
        ctrlY = midY + (dragSamples[bowIdx].y - midY) * 1.75;
      }
    }
    swipePathEl.setAttribute('d', 'M ' + Math.round(x0) + ' ' + Math.round(y0) +
      ' Q ' + Math.round(ctrlX) + ' ' + Math.round(ctrlY) +
      ' ' + Math.round(x1) + ' ' + Math.round(y1));
    swipeTipEl.setAttribute('cx', String(Math.round(x1)));
    swipeTipEl.setAttribute('cy', String(Math.round(y1)));
    var isHot = Math.abs(aimCtrl.spin) >= 0.45 || isSweetSpotPower(aimCtrl.power);
    swipeSvgEl.classList.toggle('hot', isHot);
    swipeTipEl.setAttribute('r', isHot ? '11' : '8');
    if (swipeSvgEl.hasAttribute('hidden')) swipeSvgEl.removeAttribute('hidden');
  }

  function hideGoalMeta() {
    if (calloutMetaEl) calloutMetaEl.hidden = true;
    if (calloutSweetEl) calloutSweetEl.hidden = true;
    if (calloutSpeedEl) calloutSpeedEl.hidden = true;
  }

  function showGoalMeta(speedKmh, sweetSpot) {
    if (!calloutMetaEl) return;
    var hasSweet = !!sweetSpot;
    var hasSpeed = typeof speedKmh === 'number' && speedKmh > 0;
    if (calloutSweetEl) {
      calloutSweetEl.textContent = 'تسديدة مثالية! ⚡';
      calloutSweetEl.hidden = !hasSweet;
    }
    if (calloutSpeedEl) {
      calloutSpeedEl.textContent = hasSpeed ? ('\u2066⚡ ' + Math.round(speedKmh) + ' كم/س\u2069') : '';
      calloutSpeedEl.hidden = !hasSpeed;
    }
    calloutMetaEl.hidden = !(hasSweet || hasSpeed);
  }

  function clearPopups() {
    bannerTimer = 0;
    if (calloutBannerEl) calloutBannerEl.hidden = true;
    hideGoalMeta();
    for (var i = 0; i < worldPops.length; i++) {
      worldPops[i].active = false;
      worldPops[i].el.hidden = true;
    }
  }

  function showBanner(msg, variant, dur) {
    if (!calloutBannerEl) return;
    calloutBannerEl.textContent = msg;
    calloutBannerEl.className = 'callout-banner' + (variant ? ' ' + variant : '');
    calloutBannerEl.hidden = false;
    hideGoalMeta();
    bannerTimer = dur || 1.25;
  }

  function projectWorldPopScreen(x, y, z) {
    var sx = window.innerWidth * 0.5;
    var sy = window.innerHeight * 0.36;
    if (view && view.projectToScreen) {
      var proj = view.projectToScreen(x, y, z);
      if (proj && proj.visible) {
        sx = proj.x;
        sy = proj.y;
      }
    }
    return { x: sx, y: sy };
  }

  function spawnWorldPop(msg, x, y, z, variant, dur) {
    var slot = worldPops[0];
    for (var i = 0; i < worldPops.length; i++) {
      if (!worldPops[i].active) { slot = worldPops[i]; break; }
      if (worldPops[i].t > slot.t) slot = worldPops[i];
    }
    var basePt = projectWorldPopScreen(x || 0, y != null ? y : 1.8, z || 0);
    var offsetY = 0;
    for (var j = 0; j < worldPops.length; j++) {
      var other = worldPops[j];
      if (!other.active || other === slot) continue;
      if (Math.abs(other.lastX - basePt.x) < 165 && Math.abs(other.lastY - (basePt.y + offsetY)) < 46) {
        offsetY += (basePt.y + offsetY > 180) ? -48 : 48;
      }
    }
    slot.active = true;
    slot.x = x || 0;
    slot.y = y != null ? y : 1.8;
    slot.z = z || 0;
    slot.t = 0;
    slot.life = dur || 1.15;
    slot.offsetY = offsetY;
    slot.el.textContent = msg;
    slot.el.className = 'world-pop' + (variant ? ' ' + variant : '');
    positionWorldPop(slot);
    slot.el.hidden = false;
  }

  function positionWorldPop(p) {
    var pt = projectWorldPopScreen(p.x, p.y, p.z);
    var rise = Kit.motion.reduced() ? 0 : (p.t / Math.max(0.1, p.life)) * 28;
    var cx = clamp(Math.round(pt.x), 110, Math.max(110, window.innerWidth - 110));
    var cy = clamp(Math.round(pt.y + p.offsetY - rise), 96, Math.max(96, window.innerHeight - 80));
    p.lastX = cx;
    p.lastY = cy;
    p.el.style.transform = 'translate3d(' + cx + 'px, ' + cy + 'px, 0) translate(-50%, -50%)';
  }

  function stepPopups(dt) {
    if (bannerTimer > 0) {
      bannerTimer -= dt;
      if (bannerTimer <= 0) {
        if (calloutBannerEl) calloutBannerEl.hidden = true;
        hideGoalMeta();
      }
    }
    for (var i = 0; i < worldPops.length; i++) {
      var p = worldPops[i];
      if (!p.active) continue;
      p.t += dt;
      if (p.t >= p.life) {
        p.active = false;
        p.el.hidden = true;
      } else {
        positionWorldPop(p);
      }
    }
  }

  /* --------------------------------------------------------------- Screen Management */
  var OVERLAY_IDS = {
    title: 'scrTitle',
    shop: 'scrShop',
    pause: 'scrPause',
    result: 'scrResult',
    error: 'scrError'
  };
  var MODAL_SCREENS = {
    shop: true,
    pause: true,
    result: true,
    error: true
  };
  var modalOpener = null;

  function say(msg) {
    var el = $('live');
    if (el) el.textContent = msg;
  }

  function focusCanvas() {
    try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  function canFocusEl(el) {
    return !!(el && el.isConnected && !el.disabled && !el.hidden &&
      (!el.closest || (!el.closest('[hidden]') && !el.closest('[inert]'))) &&
      typeof el.focus === 'function');
  }

  function focusElSafe(el) {
    if (!canFocusEl(el)) return false;
    try { el.focus({ preventScroll: true }); return true; } catch (e) { return false; }
  }

  function primaryModalControl(modalScreen) {
    if (modalScreen === 'shop') return $('btnShopBack');
    if (modalScreen === 'pause') return $('btnResume');
    if (modalScreen === 'result') return ($('btnNext') && !$('btnNext').hidden) ? $('btnNext') : $('btnAgain');
    if (modalScreen === 'error') return $('errorTitle');
    return null;
  }

  function setScreen(next) {
    var prev = screen;
    var prevIsModal = !!MODAL_SCREENS[prev];
    var nextIsModal = !!MODAL_SCREENS[next];

    if (nextIsModal && !prevIsModal) {
      var ae = document.activeElement;
      modalOpener = (ae && ae !== document.body && ae !== document.documentElement) ? ae : null;
    }

    screen = next;
    body.dataset.screen = next;
    for (var k in OVERLAY_IDS) {
      var el = $(OVERLAY_IDS[k]);
      if (el) el.hidden = k !== next;
    }
    if (hudEl) hudEl.hidden = !(next === 'play' || next === 'pause');

    // Toggle inert on inactive background layers whenever a modal dialog is open
    if (scrTitleEl) scrTitleEl.inert = nextIsModal;
    if (hudEl) hudEl.inert = nextIsModal;

    if (next !== 'play') {
      $('shotGauge').hidden = true;
      $('ghostCoach').hidden = true;
      hideSwipeRibbon();
      stopFlightAudio();
    }
    dirty = true;

    if (nextIsModal) {
      focusElSafe(primaryModalControl(next));
    } else if (prevIsModal) {
      var opener = modalOpener;
      modalOpener = null;
      if (next === 'play') {
        focusCanvas();
      } else if (!focusElSafe(opener)) {
        if (next === 'title') focusElSafe($('btnPlay'));
        else focusCanvas();
      }
    } else if (next === 'play') {
      focusCanvas();
    }
  }

  /* --------------------------------------------------------------- Title & Shop UI */
  function levelWorldName(lvl) {
    if (!lvl || !E || !E.WORLDS) return 'ملعب المدرسة';
    var w = E.WORLDS[lvl.world] || E.WORLDS[0];
    return w ? w.name : (lvl.title || 'ملعب المدرسة');
  }

  function refreshTitleUI() {
    var levels = (E && E.LEVELS) || [];
    var maxLvl = Math.max(0, levels.length - 1);
    selectedStage = clamp(selectedStage, 0, Math.min(maxLvl, save.unlocked));

    $('titleStars').querySelector('b').textContent = totalStars() + '/' + (levels.length * 3);
    $('titleCoins').querySelector('b').textContent = Kit.fmt(save.coins);
    $('titleBest').querySelector('b').textContent = Kit.fmt(save.bestStreak);

    var lvl = levels[selectedStage];
    var label = (selectedStage + 1) + '/' + levels.length + ' · ' + levelWorldName(lvl);
    if (lvl && lvl.title) label = (selectedStage + 1) + '/' + levels.length + ' · ' + levelWorldName(lvl) + ' — ' + lvl.title;
    $('stageText').textContent = label;

    var stEarned = save.stars[selectedStage] | 0;
    var starTxt = '';
    for (var i = 1; i <= 3; i++) starTxt += i <= stEarned ? '★' : '☆';
    $('stageStars').textContent = starTxt;

    $('stagePrev').disabled = selectedStage <= 0;
    $('stageNext').disabled = selectedStage >= Math.min(maxLvl, save.unlocked);
  }

  function refreshShopUI() {
    $('shopCoins').querySelector('b').textContent = Kit.fmt(save.coins);
    for (var i = 0; i < shopItemEls.length; i++) {
      var item = shopItemEls[i];
      var id = item.skin.id;
      var owned = !!save.ownedBalls[id];
      var equipped = save.equippedBall === id;
      item.btn.className = 'ball-item' + (owned ? ' owned' : '') + (equipped ? ' equipped' : '');
      if (equipped) {
        item.tag.textContent = 'مُجهّزة ✓';
      } else if (owned) {
        item.tag.textContent = 'اختيار';
      } else {
        item.tag.textContent = '🪙 ' + item.skin.cost;
      }
    }
  }

  function onSelectBallSkin(skinId) {
    var skins = (E && E.BALL_SKINS) || [];
    var skin = null;
    for (var i = 0; i < skins.length; i++) {
      if (skins[i].id === skinId) { skin = skins[i]; break; }
    }
    if (!skin) return;

    if (save.ownedBalls[skinId]) {
      save.equippedBall = skinId;
      if (J) J.select();
      markSaveAndPersist();
      if (view && view.setBallSkin) view.setBallSkin(skinId);
      refreshShopUI();
      dirty = true;
      return;
    }

    if (save.coins >= skin.cost) {
      save.coins -= skin.cost;
      save.ownedBalls[skinId] = true;
      save.equippedBall = skinId;
      if (J) { J.chime(2); J.coin(3); }
      markSaveAndPersist();
      if (view && view.setBallSkin) view.setBallSkin(skinId);
      refreshShopUI();
      refreshTitleUI();
      dirty = true;
    } else {
      if (J) J.error();
    }
  }

  /* --------------------------------------------------------------- Attract Stadium Setup */
  function initAttract() {
    if (!E) return;
    if (!attractSim) attractSim = E.create();
    attractSim.startCup(selectedStage, { assist: 0.4, keeperScale: 0.9, windScale: 0.8 });
    attractSim.drainEvents();
    var st = attractSim.getState();
    if (view) {
      if (view.reset) view.reset();
      if (view.setTheme && st.theme) view.setTheme(st.theme);
      if (view.setBallSkin) view.setBallSkin(save.equippedBall);
    }
    dirty = true;
  }

  /* --------------------------------------------------------------- Round Lifecycle */
  function resetHeldInputs() {
    drag.active = false;
    drag.pointerId = -1;
    drag.holdTime = 0;
    drag.startedMs = 0;
    drag.sampleCount = 0;
    drag.hasTarget = false;
    kbCharge.active = false;
    kbCharge.key = '';
    kbCharge.elapsed = 0;
    aimCtrl.charging = false;
    aimCtrl.power = QUICK_TAP_POWER;
    aimActiveUntil = 0;
    hideSwipeRibbon();
    stopFlightAudio();
  }

  function resetAimForSpot(st) {
    var defaultYaw = 0;
    if (st && st.mode !== 'duo') {
      var sx = (st.spot && st.spot.x) || 0;
      defaultYaw = Math.abs(sx) > 0.6 ? clamp(-sx * 0.45, -1.9, 1.9) : (((st.kickIndex | 0) % 2 === 0) ? 1.55 : -1.55);
    }
    aimCtrl.yaw = defaultYaw;
    aimCtrl.loft = 1.28;
    aimCtrl.spin = 0;
    aimCtrl.power = QUICK_TAP_POWER;
    aimCtrl.charging = false;
    aimCtrl.usedKeyboardInDuo = false;
    resetHeldInputs();
    if (sim) {
      sim.setAim({
        yaw: aimCtrl.yaw,
        loft: aimCtrl.loft,
        spin: aimCtrl.spin,
        power: aimCtrl.power,
        charging: false
      });
    }
    currentKickShooter = (st && st.duo) ? (st.duo.shooter | 0) : 0;
  }

  function closeOpenRoundAsQuit() {
    if (roundOpen) {
      Kit.stats.end('quit');
      roundOpen = false;
    }
  }

  function startRound(mode, stageIdx) {
    if (!E) return;
    closeOpenRoundAsQuit();
    stopFlightAudio();
    clearPopups();
    Kit.keys.reset();
    Kit.hitstop.reset();

    currentMode = (mode === 'endless' || mode === 'duo') ? mode : 'cup';
    var levels = E.LEVELS || [];
    if (stageIdx != null) {
      selectedStage = clamp(stageIdx | 0, 0, Math.max(0, levels.length - 1));
    }

    if (!sim) sim = E.create();

    var roundId = 'endless';
    if (currentMode === 'cup') {
      var ddaCup = {
        assist: dda.value(0.65, 0.08),
        keeperScale: dda.value(0.68, 1.18),
        windScale: dda.value(0.5, 1.15)
      };
      sim.startCup(selectedStage, ddaCup);
      roundId = (levels[selectedStage] && levels[selectedStage].id) || ('w1-' + ((selectedStage % 3) + 1));
    } else if (currentMode === 'endless') {
      var ddaEnd = {
        assist: dda.value(0.65, 0.08),
        keeperScale: dda.value(0.68, 1.18),
        windScale: dda.value(0.5, 1.15)
      };
      sim.startEndless(ddaEnd);
      roundId = 'endless';
    } else {
      sim.startDuo();
      roundId = 'duo';
    }

    sim.drainEvents();
    currentRoundId = roundId;
    playerActions = 0;

    var st = sim.getState();
    resetAimForSpot(st);

    if (view) {
      if (view.reset) view.reset();
      if (view.setTheme && st.theme) view.setTheme(st.theme);
      if (view.setBallSkin) view.setBallSkin(save.equippedBall);
    }

    Kit.stats.round(roundId);
    roundOpen = true;
    Kit.track.cue();

    setScreen('play');

    // First-time visual ghost coach in 1P
    if (currentMode !== 'duo' && !save.tutDone) {
      $('ghostCoach').hidden = false;
      if (!tutorialShownThisSession) {
        tutorialShownThisSession = true;
        Kit.stats.tutorial('start');
      }
    } else {
      $('ghostCoach').hidden = true;
    }

    if (currentMode === 'duo') {
      showBanner('اللاعب 1 يسدّد ⚽ · اللاعب 2 يحرس 🧤', '', 1.3);
    } else if (currentMode === 'endless') {
      showBanner('تحدّي السلسلة 🔥 لا تضيّع 3 كرات!', 'fire', 1.2);
    } else {
      var lvl = levels[selectedStage];
      showBanner((lvl ? lvl.title : 'انطلق!') + ' ⚽', '', 1.1);
    }

    updateHUD(st);
    say('بدأت الجولة');
  }

  function pauseGame() {
    if (screen !== 'play') return;
    resetHeldInputs();
    setScreen('pause');
    say('إيقاف مؤقت');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    resetHeldInputs();
    Kit.keys.reset();
    setScreen('play');
    say('متابعة اللعب');
  }

  function goHome() {
    resetHeldInputs();
    clearPopups();
    closeOpenRoundAsQuit();
    initAttract();
    refreshTitleUI();
    setScreen('title');
  }

  /* --------------------------------------------------------------- Shooting & Controls */
  function completeTutorialIfNeeded() {
    if (!save.tutDone) {
      save.tutDone = true;
      $('ghostCoach').hidden = true;
      Kit.stats.tutorial('done');
      markSaveAndPersist();
    } else if (!$('ghostCoach').hidden) {
      $('ghostCoach').hidden = true;
    }
  }

  function firePlayerShot(powerOverride, sweetSpotFlag) {
    if (!sim || screen !== 'play') return false;
    var st = sim.getState();
    if (st.phase !== 'aim') {
      resetHeldInputs();
      return false;
    }
    var pwr = clamp(powerOverride != null ? powerOverride : aimCtrl.power, 0.35, 1.0);
    var isSweet = !!sweetSpotFlag && isSweetSpotPower(pwr);
    aimCtrl.power = pwr;
    aimCtrl.charging = false;

    currentKickShooter = st.duo ? (st.duo.shooter | 0) : 0;

    sim.setAim({
      yaw: aimCtrl.yaw,
      loft: aimCtrl.loft,
      spin: aimCtrl.spin,
      power: pwr,
      charging: false
    });
    var res = sim.shoot({
      yaw: aimCtrl.yaw,
      loft: aimCtrl.loft,
      spin: aimCtrl.spin,
      power: pwr,
      sweetSpot: isSweet
    });
    resetHeldInputs();
    if (res && res.ok) {
      completeTutorialIfNeeded();
      return true;
    }
    return false;
  }

  function computeDragSpin() {
    if (drag.sampleCount < 3 || drag.maxDist < 26) return drag.baseSpin;
    var x0 = drag.startX, y0 = drag.startY;
    var x1 = drag.curX, y1 = drag.curY;
    var dx = x1 - x0, dy = y1 - y0;
    var chord = Math.hypot(dx, dy);
    if (chord < 22) return drag.baseSpin;

    // Unit vector from start -> current; in screen coords y grows downward, dragging toward goal has dy < 0.
    var ux = dx / chord, uy = dy / chord;
    var peakBow = 0;
    for (var i = 1; i < drag.sampleCount - 1; i++) {
      var sx = dragSamples[i].x - x0;
      var sy = dragSamples[i].y - y0;
      // Signed rightward bulge relative to upward chord:
      // For upward drag (ux=0, uy=-1): perpRight = (-uy, ux) = (1, 0) -> positive when path bulges right!
      var lat = sx * (-uy) + sy * ux;
      if (Math.abs(lat) > Math.abs(peakBow)) peakBow = lat;
    }
    if (Math.abs(peakBow) < 8) return drag.baseSpin;
    // Bulging right on screen `)` means ball starts right and curves LEFT (spin < 0) into the goal!
    var bowSpin = clamp(-peakBow / 62, -1, 1);
    return clamp(bowSpin, -1, 1);
  }

  function spinWindCompensationX(spinVal) {
    if (!sim) return 0;
    var st = sim.getState();
    var spotZ = (st.spot && st.spot.z) || 19;
    var pwr = clamp(aimCtrl.power || 0.65, 0.2, 1.0);
    var fwd = 16.2 + (32.8 - 16.2) * ((pwr - 0.2) / 0.8);
    var tApprox = spotZ / Math.max(12, fwd);
    // Match engine Magnus lateral drift so the 3D goal reticle stays right under the pointer!
    return 0.46 * 0.36 * spotZ * tApprox * spinVal;
  }

  function applyAimTarget(targetX, targetY, spin, power) {
    var tx = clamp(targetX, -4.6, 4.6);
    var ty = clamp(targetY, 0.25, 3.15);
    if (sim && typeof sim.aimForTarget === 'function') {
      var solved = sim.aimForTarget(tx, ty, spin, power);
      if (solved && typeof solved.yaw === 'number' && typeof solved.loft === 'number') {
        aimCtrl.yaw = clamp(solved.yaw, -4.6, 4.6);
        aimCtrl.loft = clamp(solved.loft, 0.25, 3.15);
        return;
      }
    }
    var comp = spinWindCompensationX(spin);
    aimCtrl.yaw = clamp(tx - comp, -4.6, 4.6);
    aimCtrl.loft = clamp(ty, 0.25, 3.15);
  }

  function updateAimFromPointer(clientX, clientY, isDragging) {
    if (!view || !view.screenRayToGoal || !sim) return;
    var ray = view.screenRayToGoal(clientX, clientY);
    if (!ray) return;
    touchAimActivity(260);

    if (!isDragging) {
      var hoverLoft = clamp(ray.loft, 0.35, 3.0);
      applyAimTarget(ray.yaw, hoverLoft, aimCtrl.spin, aimCtrl.power);
      return;
    }

    var nextSpin = computeDragSpin();
    aimCtrl.spin = nextSpin;

    var vh = Math.max(240, window.innerHeight);
    var upPx = drag.startY - clientY;
    var dist = Math.hypot(clientX - drag.startX, clientY - drag.startY);
    var targetX, targetLoft;

    if (dist < 18) {
      // Quick click / hold on a spot on the goal!
      targetX = clamp(ray.yaw, -4.5, 4.5);
      targetLoft = clamp(Math.max(0.55, ray.loft), 0.4, 2.95);
    } else if (drag.startLoft <= 0.45 && upPx > 20 && ray.loft <= 0.45) {
      // Dragging upward from low on the turf/ball!
      var vw = Math.max(320, window.innerWidth);
      targetX = clamp(((clientX - drag.startX) / (vw * 0.28)) * 3.6, -4.5, 4.5);
      targetLoft = clamp(0.45 + (upPx / (vh * 0.36)) * 2.2, 0.4, 2.95);
    } else {
      targetX = clamp(ray.yaw, -4.6, 4.6);
      var liftLoft = upPx > 24 ? clamp(0.45 + (upPx / (vh * 0.38)) * 2.1, 0.35, 2.95) : ray.loft;
      targetLoft = clamp(Math.max(ray.loft, liftLoft * 0.65), 0.3, 3.05);
    }

    drag.targetX = targetX;
    drag.targetY = targetLoft;
    drag.hasTarget = true;
    applyAimTarget(targetX, targetLoft, nextSpin, aimCtrl.power);
    updateSwipeRibbon();
  }

  function updateKeyboardControls(st, dt) {
    var K = Kit.keys;
    var phase = st.phase;

    if (st.mode === 'duo') {
      var shooter = st.duo ? (st.duo.shooter | 0) : 0;
      var shooterLeft = shooter === 0 ? K.down('KeyA') : K.down('ArrowLeft');
      var shooterRight = shooter === 0 ? K.down('KeyD') : K.down('ArrowRight');
      var shooterUp = shooter === 0 ? K.down('KeyW') : K.down('ArrowUp');
      var shooterDown = shooter === 0 ? K.down('KeyS') : K.down('ArrowDown');
      var shooterSpinL = shooter === 0 ? K.down('KeyQ') : K.down('Comma');
      var shooterSpinR = shooter === 0 ? K.down('KeyE') : K.down('Period');

      var keeperLeft = shooter === 0 ? K.down('ArrowLeft') : K.down('KeyA');
      var keeperRight = shooter === 0 ? K.down('ArrowRight') : K.down('KeyD');
      var keeperUp = shooter === 0 ? K.down('ArrowUp') : K.down('KeyW');
      var keeperAct = shooter === 0
        ? (K.pressed('Enter') || K.pressed('NumpadEnter') || K.pressed('Slash'))
        : K.pressed('Space');

      var kDir = (keeperRight ? 1 : 0) - (keeperLeft ? 1 : 0);
      var diveZone = null;
      if (keeperAct || (keeperUp && kDir !== 0)) {
        diveZone = { side: kDir, high: !!keeperUp || kDir === 0 };
      }
      if (kDir || diveZone) touchAimActivity(260);
      sim.setKeeperInput(kDir, diveZone);

      if (phase === 'aim' && !drag.active) {
        var sDx = (shooterRight ? 1 : 0) - (shooterLeft ? 1 : 0);
        var sDy = (shooterUp ? 1 : 0) - (shooterDown ? 1 : 0);
        var sSp = (shooterSpinR ? 1 : 0) - (shooterSpinL ? 1 : 0);
        if (sDx || sDy || sSp || kbCharge.active) {
          aimCtrl.usedKeyboardInDuo = true;
          touchAimActivity(260);
        }

        if (kbCharge.active && sDx) {
          aimCtrl.spin = clamp(aimCtrl.spin + sDx * 1.45 * dt, -1, 1);
          aimCtrl.yaw = clamp(aimCtrl.yaw + sDx * 1.8 * dt, -4.5, 4.5);
        } else {
          aimCtrl.yaw = clamp(aimCtrl.yaw + sDx * 3.8 * dt, -4.5, 4.5);
        }
        aimCtrl.loft = clamp(aimCtrl.loft + sDy * 2.2 * dt, 0.25, 3.05);
        if (sSp) aimCtrl.spin = clamp(aimCtrl.spin + sSp * 1.8 * dt, -1, 1);
      } else if (phase === 'flight') {
        var aftDuo = (shooterRight ? 1 : 0) - (shooterLeft ? 1 : 0);
        if (aftDuo) sim.nudgeFlightSpin(aftDuo * 1.35, dt);
      }
    } else {
      // 1P ('cup' | 'endless')
      var left = K.down('ArrowLeft') || K.down('KeyA');
      var right = K.down('ArrowRight') || K.down('KeyD');
      var up = K.down('ArrowUp') || K.down('KeyW');
      var down = K.down('ArrowDown') || K.down('KeyS');
      var spinL = K.down('KeyQ');
      var spinR = K.down('KeyE');

      var dx = (right ? 1 : 0) - (left ? 1 : 0);
      var dy = (up ? 1 : 0) - (down ? 1 : 0);
      var dSpin = (spinR ? 1 : 0) - (spinL ? 1 : 0);

      if (phase === 'aim' && !drag.active) {
        if (dx || dy || dSpin) touchAimActivity(260);
        if (kbCharge.active && dx) {
          aimCtrl.spin = clamp(aimCtrl.spin + dx * 1.55 * dt, -1, 1);
          aimCtrl.yaw = clamp(aimCtrl.yaw + dx * 1.9 * dt, -4.5, 4.5);
        } else if (dx) {
          aimCtrl.yaw = clamp(aimCtrl.yaw + dx * 3.9 * dt, -4.5, 4.5);
        }
        if (dy) aimCtrl.loft = clamp(aimCtrl.loft + dy * 2.25 * dt, 0.25, 3.05);
        if (dSpin) aimCtrl.spin = clamp(aimCtrl.spin + dSpin * 1.85 * dt, -1, 1);
      } else if (phase === 'flight') {
        var afterDir = dx || dSpin;
        if (afterDir) sim.nudgeFlightSpin(afterDir * 1.4, dt);
      }
    }

    // Step oscillating Sweet-Spot charge gauges (triangle wave, never auto-misfires!)
    if (phase === 'aim') {
      if (drag.active) {
        drag.holdTime += dt;
        aimCtrl.power = oscillatePower(drag.holdTime);
        aimCtrl.charging = true;
        if (drag.hasTarget) {
          applyAimTarget(drag.targetX, drag.targetY, aimCtrl.spin, aimCtrl.power);
        }
        updateSwipeRibbon();
      } else if (kbCharge.active) {
        kbCharge.elapsed += dt;
        aimCtrl.power = oscillatePower(kbCharge.elapsed);
        aimCtrl.charging = true;
      } else {
        aimCtrl.charging = false;
      }

      sim.setAim({
        yaw: aimCtrl.yaw,
        loft: aimCtrl.loft,
        spin: aimCtrl.spin,
        power: aimCtrl.power,
        charging: aimCtrl.charging
      });
    }
  }

  /* --------------------------------------------------------------- Simulation Events & Result */
  function processSimEvents(events) {
    if (!events || !events.length) return;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (view && view.triggerEvent) view.triggerEvent(ev);

      if (ev.type === 'kick') {
        sfxKick(ev.power, ev.spin, ev.fireBall, ev.sweetSpot);
      } else if (ev.type === 'coin') {
        if (screen === 'play' && J) J.coin(2);
        spawnWorldPop('\u2066+5 🪙\u2069', ev.x, (ev.y != null ? ev.y : 1.5) + 0.38, ev.z != null ? ev.z : 8, 'gold', 1.05);
      } else if (ev.type === 'target') {
        Kit.track.hit();
        sfxTarget(ev.bullseye, ev.mult);
        spawnWorldPop(ev.bullseye ? ('🎯 هدف ذهبي \u2066×' + (ev.mult || 3) + '\u2069!') : ('✨ طوق \u2066×' + (ev.mult || 2) + '\u2069!'), ev.x, ev.y + 0.25, ev.z, 'gold', 1.1);
      } else if (ev.type === 'wallHit') {
        sfxWallHit(ev.smashed);
        if (ev.smashed) {
          spawnWorldPop('🔥 اختراق ناري!', ev.x, ev.y + 0.6, ev.z, 'gold', 1.0);
        } else {
          spawnWorldPop('💥 في الحائط!', ev.x, ev.y + 0.5, ev.z, 'warn', 0.95);
        }
      } else if (ev.type === 'postHit') {
        sfxPostHit();
        var postMsg = ev.part === 'crossbar' ? 'عارضة! 💥' : 'في القائم! 💥';
        spawnWorldPop(postMsg, ev.x, ev.y + 0.3, ev.z, 'warn', 1.05);
      } else if (ev.type === 'save') {
        Kit.track.miss();
        sfxSave();
        showBanner(ev.superSave ? 'تصدٍّ أسطوري! 🧤' : 'تصدّى لها الحارس! 🧤', 'save', 1.15);
        spawnWorldPop('🧤 تصدٍّ!', ev.x, ev.y + 0.4, ev.z, 'warn', 1.0);
      } else if (ev.type === 'miss') {
        stopFlightAudio();
        Kit.track.miss();
        var missTxt = ev.reason === 'over' ? 'فوق العارضة! 💨' : ev.reason === 'post' ? 'عارضة! 💥' : ev.reason === 'wall' ? 'صدّها الحائط! 🛡️' : 'خارج المرمى! 💨';
        showBanner(missTxt, 'save', 1.05);
      } else if (ev.type === 'goal') {
        Kit.track.hit();
        sfxGoal(ev.topBin, ev.curveGoal);
        if (!Kit.motion.reduced()) Kit.hitstop(ev.topBin ? 0.055 : 0.03);

        var stNow = sim.getState();
        if (stNow.streak > save.bestStreak && stNow.mode !== 'duo') {
          save.bestStreak = stNow.streak;
          saveDirty = true;
        }

        if (ev.topBin && ev.curveGoal) {
          showBanner('ركلة موز في المقصّ! 🍌🎯', 'fire', 1.35);
        } else if (ev.topBin) {
          showBanner('هدف في المقصّ! 🎯', '', 1.25);
        } else if (ev.curveGoal) {
          showBanner('ركلة موز! 🍌', '', 1.25);
        } else if (ev.postKiss || ev.offPost) {
          showBanner('هدف من القائم! ⚡⚽', '', 1.2);
        } else {
          showBanner('هدف رائع! ⚽', '', 1.15);
        }
        showGoalMeta(ev.speedKmh, ev.sweetSpot);
        var pts = ev.points || 100;
        if (stNow.mode !== 'duo') {
          spawnWorldPop('\u2066+' + pts + '\u2069', ev.x, (ev.y || 1.4) + 0.9, 0, 'good', 1.15);
        }
      } else if (ev.type === 'fireballOn') {
        if (J) { J.streak(4); J.whoosh(0.95); }
        spawnWorldPop('🔥 كرة اللهب!', 0, 2.2, 4, 'gold', 1.2);
      } else if (ev.type === 'nextKick') {
        var nextSt = sim.getState();
        resetAimForSpot(nextSt);
        Kit.track.cue();
        if (nextSt.mode === 'duo' && nextSt.duo) {
          var sNum = (nextSt.duo.shooter | 0) + 1;
          var kNum = 3 - sNum;
          showBanner('اللاعب ' + sNum + ' يسدّد ⚽ · اللاعب ' + kNum + ' يحرس 🧤', '', 1.15);
        }
      } else if (ev.type === 'roundEnd') {
        onRoundEnd(ev);
      }
    }
  }

  function onRoundEnd(ev) {
    stopFlightAudio();
    resetHeldInputs();
    var st = sim.getState();
    var mode = st.mode;
    var score = ev.score != null ? (ev.score | 0) : (st.score | 0);
    var stars = ev.stars != null ? (ev.stars | 0) : 0;
    var coinsEarned = ev.coinsEarned != null ? (ev.coinsEarned | 0) : 0;
    var isNewBest = false;
    var unlockedNext = false;

    if (mode !== 'duo') {
      if (score > save.bestScore) {
        save.bestScore = score;
        isNewBest = true;
      }
      if ((st.streak | 0) > save.bestStreak) {
        save.bestStreak = st.streak | 0;
      }
      if (coinsEarned > 0) {
        save.coins += coinsEarned;
      }
      if (mode === 'cup') {
        var lvlIdx = ev.levelIndex != null ? ev.levelIndex : selectedStage;
        if (stars > (save.stars[lvlIdx] | 0)) {
          save.stars[lvlIdx] = stars;
        }
        var maxLvl = ((E && E.LEVELS) ? E.LEVELS.length : 15) - 1;
        if (stars >= 1 && lvlIdx < maxLvl && save.unlocked < lvlIdx + 1) {
          save.unlocked = lvlIdx + 1;
          unlockedNext = true;
        }
      }
      markSaveAndPersist();
    } else if (saveDirty) {
      saveAll();
    }

    if (roundOpen) {
      if (mode === 'duo') {
        var p1g = ev.p1Goals != null ? ev.p1Goals : (st.duo ? st.duo.p1Goals : 0);
        var p2g = ev.p2Goals != null ? ev.p2Goals : (st.duo ? st.duo.p2Goals : 0);
        Kit.stats.end(p1g === p2g ? 'draw' : 'end');
      } else if (mode === 'endless') {
        Kit.stats.end('end', score);
        dda.result(clamp((st.goals || 0) / 8, 0.1, 1.0));
      } else {
        var won = stars >= 1 || ev.outcome === 'win';
        Kit.stats.end(won ? 'win' : 'lose', score);
        var ddaPerf = stars >= 3 ? 1.0 : stars === 2 ? 0.82 : stars === 1 ? 0.62 : clamp(((st.goals || 0) / Math.max(1, st.totalKicks || 5)) * 0.45, 0.05, 0.4);
        dda.result(ddaPerf);
      }
      roundOpen = false;
    }

    // Populate Result Screen
    var bannerEl = $('resBanner');
    var starsEl = $('resStars');
    var scoreEl = $('resScore');
    var bestEl = $('resBestBadge');
    var nextBtn = $('btnNext');

    if (mode === 'duo') {
      var g1 = ev.p1Goals != null ? ev.p1Goals : (st.duo ? st.duo.p1Goals : 0);
      var g2 = ev.p2Goals != null ? ev.p2Goals : (st.duo ? st.duo.p2Goals : 0);
      if (g1 > g2) {
        bannerEl.textContent = '👑 فوز اللاعب 1!';
        bannerEl.className = 'res-banner';
      } else if (g2 > g1) {
        bannerEl.textContent = '👑 فوز اللاعب 2!';
        bannerEl.className = 'res-banner';
      } else {
        bannerEl.textContent = '🤝 تعادل مثير!';
        bannerEl.className = 'res-banner end';
      }
      starsEl.hidden = true;
      scoreEl.textContent = g1 + ' - ' + g2;
      bestEl.hidden = true;
      nextBtn.hidden = true;
      setRewardPill(0, '⚽ اللاعب 1: ' + g1);
      setRewardPill(1, '⚽ اللاعب 2: ' + g2);
      setRewardPill(2, '');
      if (J) J.levelUp();
    } else if (mode === 'endless') {
      bannerEl.textContent = '🔥 نهاية تحدّي السلسلة!';
      bannerEl.className = 'res-banner end';
      starsEl.hidden = true;
      scoreEl.textContent = Kit.fmt(score);
      bestEl.hidden = !isNewBest;
      nextBtn.hidden = true;
      setRewardPill(0, '⚽ أهداف: ' + (st.goals | 0));
      setRewardPill(1, '🪙 \u2066+' + coinsEarned + '\u2069');
      setRewardPill(2, '🏆 أفضل سلسلة: ' + save.bestStreak);
      if (J) { if ((st.goals | 0) >= 3) J.levelUp(); else J.fail(); }
    } else {
      var cupWon = stars >= 1 || ev.outcome === 'win';
      bannerEl.textContent = stars >= 3 ? '🏆 أداء أسطوري!' : cupWon ? '🎉 مرحلة ناجحة!' : 'حاول مجدّداً! 💪';
      bannerEl.className = cupWon ? 'res-banner' : 'res-banner lose';
      starsEl.hidden = false;
      var starNodes = starsEl.querySelectorAll('.st');
      for (var s = 0; s < starNodes.length; s++) {
        starNodes[s].className = 'st' + (s < stars ? ' on' : '');
      }
      scoreEl.textContent = Kit.fmt(score);
      bestEl.hidden = !isNewBest;
      var maxStage = ((E && E.LEVELS) ? E.LEVELS.length : 15) - 1;
      nextBtn.hidden = !(cupWon && selectedStage < maxStage);

      setRewardPill(0, '⚽ \u2066' + (st.goals | 0) + '/' + (st.totalKicks || 5) + '\u2069 أهداف');
      setRewardPill(1, '🪙 \u2066+' + coinsEarned + '\u2069');
      setRewardPill(2, unlockedNext ? '🔓 فُتحت المرحلة التالية!' : '');
      if (J) { if (cupWon) J.levelUp(); else J.fail(); }
    }

    resultGuard = 0.45;
    setScreen('result');
    say(bannerEl.textContent);
  }

  function setRewardPill(idx, txt) {
    var el = rewardPillEls[idx];
    if (!el) return;
    if (!txt) {
      el.hidden = true;
    } else {
      el.textContent = txt;
      el.hidden = false;
    }
  }

  /* --------------------------------------------------------------- HUD Updates */
  function updateHUD(st) {
    if (!st) return;
    var mode = st.mode;

    $('hudCup').hidden = mode !== 'cup';
    $('hudEndless').hidden = mode !== 'endless';
    $('hudDuo').hidden = mode !== 'duo';

    // Wind indicator (skip redundant innerHTML writes)
    var w = Number(st.wind) || 0;
    var absW = Math.abs(w);
    var windKey = absW < 0.08 ? 'calm' : ((w > 0 ? 'R' : 'L') + (Math.round(absW * 10) / 10).toFixed(1));
    if (windKey !== lastWindKey) {
      lastWindKey = windKey;
      var windEl = $('hudWind');
      if (absW < 0.08) {
        windEl.innerHTML = '💨 رياح <span dir="ltr">0</span>';
        windEl.className = 'wind-badge calm';
      } else {
        var arrow = w > 0 ? '→' : '←';
        var mag = (Math.round(absW * 10) / 10).toFixed(1);
        windEl.innerHTML = '💨 رياح <span dir="ltr">' + arrow + ' ' + mag + '</span>';
        windEl.className = absW >= 2.2 ? 'wind-badge gust' : 'wind-badge';
      }
    }

    if (mode === 'cup') {
      var levels = (E && E.LEVELS) || [];
      var lvl = levels[st.levelIndex | 0] || levels[selectedStage];
      $('hudStageTitle').textContent = ((st.levelIndex | 0) + 1) + '/' + levels.length + ' · ' + levelWorldName(lvl);
      $('hudCupScore').textContent = Kit.fmt(st.score | 0);

      var thresh = (lvl && lvl.starThresholds) || [120, 260, 420];
      var s3 = Math.max(1, thresh[2] || 420);
      var starScale = clamp((st.score | 0) / s3, 0, 1);
      if (hudStarFillEl) hudStarFillEl.style.transform = 'scaleX(' + starScale.toFixed(3) + ')';
      var starBarKey = (st.levelIndex | 0) + ':' + thresh[0] + ':' + thresh[1] + ':' + s3;
      if (starBarKey !== lastStarBarKey) {
        lastStarBarKey = starBarKey;
        $('hudStar1').style.left = clamp(Math.round(((thresh[0] || 100) / s3) * 100), 12, 85) + '%';
        $('hudStar2').style.left = clamp(Math.round(((thresh[1] || 250) / s3) * 100), 25, 92) + '%';
        $('hudStar3').style.left = '97%';
      }
      $('hudStar1').className = 'bar-star' + ((st.score | 0) >= thresh[0] ? ' on' : '');
      $('hudStar2').className = 'bar-star' + ((st.score | 0) >= thresh[1] ? ' on' : '');
      $('hudStar3').className = 'bar-star' + ((st.score | 0) >= thresh[2] ? ' on' : '');

      var curKick = st.kickIndex | 0;
      var kh = st.kickHistory || [];
      for (var i = 0; i < 5; i++) {
        var dot = cupDotEls[i];
        var h = kh[i];
        if (h === 'goal') {
          dot.className = 'k-dot goal';
          dot.textContent = '⚽';
        } else if (h === 'miss') {
          dot.className = 'k-dot miss';
          dot.textContent = '✕';
        } else if (i === curKick && st.phase === 'aim') {
          dot.className = 'k-dot current';
          dot.textContent = '';
        } else {
          dot.className = 'k-dot';
          dot.textContent = '';
        }
      }
    } else if (mode === 'endless') {
      var lives = clamp(st.lives | 0, 0, st.maxLives || 3);
      var maxL = st.maxLives || 3;
      var hearts = '';
      for (var l = 0; l < maxL; l++) hearts += l < lives ? '❤️' : '🖤';
      $('hudHearts').textContent = hearts;
      $('hudEndScore').textContent = Kit.fmt(st.score | 0);
      var streakKey = (st.fireBall ? 'F' : 'N') + ':' + (st.streak | 0);
      if (streakKey !== lastStreakKey) {
        lastStreakKey = streakKey;
        var sb = $('hudStreakBadge');
        if (st.fireBall) {
          sb.className = 'streak-pill fire';
          sb.innerHTML = '🔥 كرة اللهب <span dir="ltr">×<b>' + (st.streak | 0) + '</b></span>';
        } else {
          sb.className = 'streak-pill';
          sb.innerHTML = '⚡ سلسلة <b dir="ltr">' + (st.streak | 0) + '</b>';
        }
      }
    } else if (mode === 'duo' && st.duo) {
      var shooter = st.duo.shooter | 0;
      $('duoP1Score').textContent = String(st.duo.p1Goals | 0);
      $('duoP2Score').textContent = String(st.duo.p2Goals | 0);
      $('duoBox1').className = 'duo-team p1-team' + (shooter === 0 ? ' active-role' : '');
      $('duoBox2').className = 'duo-team p2-team' + (shooter === 1 ? ' active-role' : '');

      var dh = st.duo.history || [[], []];
      var h1 = dh[0] || [], h2 = dh[1] || [];
      var base1 = h1.length > 5 ? Math.floor((h1.length - 1) / 5) * 5 : 0;
      var base2 = h2.length > 5 ? Math.floor((h2.length - 1) / 5) * 5 : 0;
      for (var d = 0; d < 5; d++) {
        var r1 = h1[base1 + d];
        var r2 = h2[base2 + d];
        duoDotEls[0][d].textContent = r1 === 'goal' ? '🟢' : r1 === 'miss' ? '🔴' : '⚪';
        duoDotEls[1][d].textContent = r2 === 'goal' ? '🟢' : r2 === 'miss' ? '🔴' : '⚪';
      }
      var sPlayer = shooter + 1;
      var kPlayer = 2 - shooter;
      var sd = st.duo.suddenDeath ? ' ⚡ حاسمة!' : '';
      $('duoBanner').textContent = 'اللاعب ' + sPlayer + ' يسدّد ⚽ · اللاعب ' + kPlayer + ' يحرس 🧤' + sd;
    }

    // Power & Curve Shot Gauge (100% GPU-composited transforms!)
    var gaugeEl = $('shotGauge');
    if (screen === 'play' && st.phase === 'aim') {
      gaugeEl.hidden = false;
      var pwrNorm = clamp((aimCtrl.power - 0.2) / 0.8, 0, 1);
      if (gaugeFillEl) gaugeFillEl.style.transform = 'scaleY(' + pwrNorm.toFixed(3) + ')';
      if (gaugePinEl) gaugePinEl.style.transform = 'translate3d(0, ' + (-pwrNorm * 95.5).toFixed(2) + '%, 0)';
      var isSweet = aimCtrl.charging && isSweetSpotPower(aimCtrl.power);
      gaugeEl.className = 'shot-gauge' + (aimCtrl.charging ? ' charging' : '') + (isSweet ? ' sweet' : '');
      $('gaugeLabel').textContent = isSweet ? '✨ مثالية!' : (aimCtrl.charging ? '⚡ اشحن!' : '⚡ القوة');

      var sp = clamp(aimCtrl.spin, -1, 1);
      var spPct = Math.round(Math.abs(sp) * 100);
      $('spinVal').textContent = (sp > 0.04 ? '+' : sp < -0.04 ? '-' : '') + spPct + '%';
      if (spinPinEl) spinPinEl.style.transform = 'translate3d(' + (sp * 46).toFixed(2) + '%, 0, 0)';
      if (spinFillEl) spinFillEl.style.transform = 'scaleX(' + sp.toFixed(3) + ')';
    } else {
      gaugeEl.hidden = true;
    }
  }

  /* --------------------------------------------------------------- Main Update & Render Loop */
  var uiRenderState = {
    attract: true,
    playing: false,
    forceDraw: true,
    paused: false,
    reducedMotion: false,
    showArc: false,
    arcPoints: null,
    charging: false,
    power: 0.38,
    spin: 0,
    yaw: 0,
    loft: 1.25,
    sweetSpot: false
  };

  function update(dt) {
    if (resultGuard > 0) resultGuard = Math.max(0, resultGuard - dt);

    if (screen === 'title' || screen === 'shop') {
      if (attractSim) {
        attractSim.step(dt);
        attractSim.drainEvents();
      }
      Kit.keys.endFrame();
      return;
    }

    if (screen !== 'play' || !sim) {
      Kit.keys.endFrame();
      return;
    }

    stepPopups(dt);

    if (Kit.hitstop.tick(dt)) {
      dirty = true;
      Kit.keys.endFrame();
      return;
    }

    var stBefore = sim.getState();
    updateKeyboardControls(stBefore, dt);

    sim.step(dt);
    var evs = sim.drainEvents();
    if (evs && evs.length) processSimEvents(evs);

    if (screen === 'play' && sim) {
      var stAfter = sim.getState();
      if (stAfter.phase !== 'aim') {
        Kit.stats.busy();
      }
      if (stAfter.phase === 'over' && roundOpen) {
        onRoundEnd({
          type: 'roundEnd',
          outcome: stAfter.mode === 'cup' ? ((stAfter.score | 0) >= (((E.LEVELS[stAfter.levelIndex | 0] || {}).starThresholds || [100])[0]) ? 'win' : 'lose') : 'end',
          score: stAfter.score | 0,
          stars: 0,
          coinsEarned: 0
        });
      } else {
        updateHUD(stAfter);
      }
    }

    Kit.keys.endFrame();
  }

  function render() {
    if (!view || contextLost) return;
    if (screen === 'pause' && !dirty) return;
    if (screen === 'result' && !dirty) return;

    var activeSim = (screen === 'title' || screen === 'shop') ? attractSim : (sim || attractSim);
    if (!activeSim) return;

    var st = activeSim.getState();
    var isAttract = screen === 'title' || screen === 'shop';
    var hideDuoArc = st.mode === 'duo' && !drag.active;
    var showArc = !isAttract && screen === 'play' && st.phase === 'aim' && !hideDuoArc;
    var aimBusy = aimCtrl.charging || drag.active || kbCharge.active || aimActiveUntil > performance.now();

    uiRenderState.attract = isAttract;
    uiRenderState.playing = !isAttract && screen === 'play' && (st.phase !== 'aim' || aimBusy);
    uiRenderState.forceDraw = dirty;
    uiRenderState.paused = screen === 'pause';
    uiRenderState.reducedMotion = Kit.motion.reduced();
    uiRenderState.showArc = showArc;
    uiRenderState.arcPoints = showArc ? activeSim.previewArc(26) : null;
    uiRenderState.charging = aimCtrl.charging;
    uiRenderState.power = aimCtrl.power;
    uiRenderState.spin = aimCtrl.spin;
    uiRenderState.yaw = aimCtrl.yaw;
    uiRenderState.loft = aimCtrl.loft;
    uiRenderState.sweetSpot = aimCtrl.charging && isSweetSpotPower(aimCtrl.power);

    view.render(st, uiRenderState, 1 / 60);
    dirty = false;
  }

  /* --------------------------------------------------------------- Input & DOM Listeners */
  var GAMEPLAY_KEYS = {
    Space: 1, Enter: 1, NumpadEnter: 1, Slash: 1,
    ArrowLeft: 1, ArrowRight: 1, ArrowUp: 1, ArrowDown: 1,
    KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, KeyQ: 1, KeyE: 1,
    Comma: 1, Period: 1
  };

  window.addEventListener('keydown', function (e) {
    var code = e.code;
    var isGameKey = Kit.isGameKeyEvent(e);

    // Allow P / R shortcuts on modal dialogs even when focus is on a modal button
    if (!isGameKey) {
      var tag = e.target && e.target.tagName;
      var isFormInput = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (e.target && e.target.isContentEditable);
      if (!isFormInput && !e.repeat) {
        if (screen === 'pause' && code === 'KeyP') {
          e.preventDefault();
          if (J) J.select();
          resumeGame();
          return;
        }
        if ((screen === 'pause' || (screen === 'result' && resultGuard <= 0)) && code === 'KeyR') {
          e.preventDefault();
          if (J) J.select();
          startRound(currentMode, selectedStage);
          return;
        }
      }
      return;
    }

    if (screen === 'title') {
      if (!e.repeat && (code === 'Enter' || code === 'Space')) {
        e.preventDefault();
        if (J) J.select();
        startRound('cup', selectedStage);
      } else if (!e.repeat && code === 'ArrowLeft') {
        // In RTL stage strip, left arrow advances to next stage
        if (!$('stageNext').disabled) $('stageNext').click();
      } else if (!e.repeat && code === 'ArrowRight') {
        if (!$('stagePrev').disabled) $('stagePrev').click();
      }
      return;
    }

    if (screen === 'shop') {
      if (!e.repeat && code === 'Escape') {
        e.preventDefault();
        if (J) J.back();
        setScreen('title');
      }
      return;
    }

    if (screen === 'pause') {
      if (!e.repeat && (code === 'Escape' || code === 'KeyP')) {
        e.preventDefault();
        if (J) J.select();
        resumeGame();
      } else if (!e.repeat && code === 'KeyR') {
        e.preventDefault();
        if (J) J.select();
        startRound(currentMode, selectedStage);
      }
      return;
    }

    if (screen === 'result') {
      if (!e.repeat && resultGuard <= 0 && (code === 'Enter' || code === 'Space' || code === 'KeyR')) {
        e.preventDefault();
        if (J) J.select();
        startRound(currentMode, selectedStage);
      }
      return;
    }

    if (screen === 'play') {
      if (!e.repeat && (code === 'Escape' || code === 'KeyP')) {
        e.preventDefault();
        if (J) J.tap();
        pauseGame();
        return;
      }
      if (!e.repeat && code === 'KeyR') {
        e.preventDefault();
        if (J) J.select();
        startRound(currentMode, selectedStage);
        return;
      }

      if (!e.repeat && GAMEPLAY_KEYS[code]) {
        playerActions++;
      }

      if (!e.repeat && sim) {
        var st = sim.getState();
        if (st.phase === 'aim' && !drag.active && !kbCharge.active) {
          var isDuo = st.mode === 'duo';
          var shooter = (isDuo && st.duo) ? (st.duo.shooter | 0) : 0;
          var isShootKey = false;
          if (!isDuo) {
            isShootKey = code === 'Space' || code === 'Enter' || code === 'NumpadEnter';
          } else if (shooter === 0) {
            isShootKey = code === 'Space';
          } else {
            isShootKey = code === 'Enter' || code === 'NumpadEnter' || code === 'Slash';
          }
          if (isShootKey) {
            e.preventDefault();
            kbCharge.active = true;
            kbCharge.key = code;
            kbCharge.startedMs = performance.now();
            kbCharge.elapsed = 0;
            aimCtrl.power = POWER_MIN;
            aimCtrl.charging = true;
            if (isDuo) aimCtrl.usedKeyboardInDuo = true;
          }
        }
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (screen !== 'play' || !kbCharge.active) return;
    if (e.code === kbCharge.key) {
      var heldSec = Math.max(kbCharge.elapsed, (performance.now() - kbCharge.startedMs) / 1000);
      if (heldSec < QUICK_TAP_S) {
        firePlayerShot(QUICK_TAP_POWER, false);
      } else {
        var pwr = kbCharge.elapsed > 0 ? aimCtrl.power : oscillatePower(heldSec);
        firePlayerShot(pwr, isSweetSpotPower(pwr));
      }
    }
  });

  // Mouse / Touch-Pointer Controls on Canvas
  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || !sim) return;
    var st = sim.getState();
    if (st.phase !== 'aim') return;

    if (drag.active && e.pointerId === drag.pointerId) {
      drag.curX = e.clientX;
      drag.curY = e.clientY;
      var d = Math.hypot(drag.curX - drag.startX, drag.curY - drag.startY);
      if (d > drag.maxDist) drag.maxDist = d;
      if (drag.sampleCount < DRAG_MAX_SAMPLES) {
        var prev = dragSamples[drag.sampleCount - 1];
        if (!prev || Math.hypot(e.clientX - prev.x, e.clientY - prev.y) >= 10) {
          dragSamples[drag.sampleCount].x = e.clientX;
          dragSamples[drag.sampleCount].y = e.clientY;
          drag.sampleCount++;
        }
      }
      updateAimFromPointer(e.clientX, e.clientY, true);
    } else if (!drag.active && !kbCharge.active && st.mode !== 'duo') {
      updateAimFromPointer(e.clientX, e.clientY, false);
    }
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !sim || e.button === 2) return;
    playerActions++;
    focusCanvas();

    var st = sim.getState();
    if (st.phase !== 'aim' || kbCharge.active) return;

    drag.active = true;
    drag.pointerId = e.pointerId;
    drag.startX = e.clientX;
    drag.startY = e.clientY;
    drag.curX = e.clientX;
    drag.curY = e.clientY;
    drag.startedMs = performance.now();
    drag.holdTime = 0;
    drag.maxDist = 0;
    drag.hasTarget = false;
    drag.baseSpin = aimCtrl.spin;
    dragSamples[0].x = e.clientX;
    dragSamples[0].y = e.clientY;
    drag.sampleCount = 1;

    var ray0 = (view && view.screenRayToGoal) ? view.screenRayToGoal(e.clientX, e.clientY) : null;
    drag.startLoft = ray0 ? ray0.loft : 1.0;

    aimCtrl.power = POWER_MIN;
    aimCtrl.charging = true;
    updateAimFromPointer(e.clientX, e.clientY, true);
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
  });

  window.addEventListener('pointerup', function (e) {
    if (!drag.active || e.pointerId !== drag.pointerId) return;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    drag.curX = e.clientX;
    drag.curY = e.clientY;
    updateAimFromPointer(e.clientX, e.clientY, true);
    var heldSec = Math.max(drag.holdTime, (performance.now() - drag.startedMs) / 1000);
    if (heldSec < QUICK_TAP_S) {
      firePlayerShot(QUICK_TAP_POWER, false);
    } else {
      var pwr = drag.holdTime > 0 ? aimCtrl.power : oscillatePower(heldSec);
      firePlayerShot(pwr, isSweetSpotPower(pwr));
    }
  });

  window.addEventListener('pointercancel', function () {
    resetHeldInputs();
  });

  canvas.addEventListener('wheel', function (e) {
    if (screen !== 'play' || !sim) return;
    var st = sim.getState();
    if (st.phase !== 'aim') return;
    playerActions++;
    touchAimActivity(260);
    var dir = e.deltaY > 0 ? -1 : 1;
    aimCtrl.spin = clamp(aimCtrl.spin + dir * 0.14, -1, 1);
  }, { passive: true });

  // UI Buttons
  $('btnPlay').addEventListener('click', function () {
    if (J) J.select();
    startRound('cup', selectedStage);
  });
  $('btnEndless').addEventListener('click', function () {
    if (J) J.select();
    startRound('endless');
  });
  $('btnDuo').addEventListener('click', function () {
    if (J) J.select();
    startRound('duo');
  });
  $('btnShop').addEventListener('click', function () {
    if (J) J.select();
    refreshShopUI();
    setScreen('shop');
  });
  $('btnShopBack').addEventListener('click', function () {
    if (J) J.back();
    setScreen('title');
  });

  $('stagePrev').addEventListener('click', function () {
    if (selectedStage > 0) {
      selectedStage--;
      if (J) J.tap();
      refreshTitleUI();
      initAttract();
    }
  });
  $('stageNext').addEventListener('click', function () {
    var maxLvl = ((E && E.LEVELS) ? E.LEVELS.length : 15) - 1;
    if (selectedStage < Math.min(maxLvl, save.unlocked)) {
      selectedStage++;
      if (J) J.tap();
      refreshTitleUI();
      initAttract();
    }
  });

  $('btnPause').addEventListener('click', function () {
    if (J) J.tap();
    pauseGame();
  });
  $('btnGfx').addEventListener('click', function () {
    if (J) J.toggle(!gfxCtrl.light);
    gfxCtrl.set(!gfxCtrl.light);
    if (screen === 'pause') render();
  });

  $('btnResume').addEventListener('click', function () {
    if (J) J.select();
    resumeGame();
  });
  $('btnRestart').addEventListener('click', function () {
    if (J) J.select();
    startRound(currentMode, selectedStage);
  });
  $('btnHome').addEventListener('click', function () {
    if (J) J.back();
    goHome();
  });

  $('btnNext').addEventListener('click', function () {
    var maxLvl = ((E && E.LEVELS) ? E.LEVELS.length : 15) - 1;
    selectedStage = Math.min(maxLvl, selectedStage + 1);
    if (J) J.select();
    startRound('cup', selectedStage);
  });
  $('btnAgain').addEventListener('click', function () {
    if (J) J.select();
    startRound(currentMode, selectedStage);
  });
  $('btnResultHome').addEventListener('click', function () {
    if (J) J.back();
    goHome();
  });

  /* --------------------------------------------------------------- Resize, Lifecycle & Pagehide */
  function onResize() {
    if (view && view.resize) view.resize();
    dirty = true;
    if (screen === 'pause' || screen === 'result') render();
  }
  window.addEventListener('resize', onResize);

  Kit.motion.onChange(function () {
    dirty = true;
    if (screen === 'pause' || screen === 'result') render();
  });

  Kit.muteButton();
  Kit.lifecycle({
    pause: pauseGame,
    reset: resetHeldInputs
  });

  window.addEventListener('pagehide', function () {
    stopFlightAudio();
    if (view && view.dispose) view.dispose();
  });

  /* --------------------------------------------------------------- Test & Scenario Handle */
  function readTestState() {
    var st = (sim && (screen === 'play' || screen === 'pause' || screen === 'result'))
      ? sim.getState()
      : (attractSim ? attractSim.getState() : null);
    return {
      screen: screen,
      mode: st ? st.mode : currentMode,
      id: currentRoundId,
      time: st ? Math.round((st.time || 0) * 1000) / 1000 : 0,
      aimX: Math.round(aimCtrl.yaw * 1000) / 1000,
      aimY: Math.round(aimCtrl.loft * 1000) / 1000,
      spin: Math.round(aimCtrl.spin * 1000) / 1000,
      charging: !!aimCtrl.charging,
      shots: st ? (st.shots | 0) : 0,
      goals: st ? (st.goals | 0) : 0,
      score: st ? (st.score | 0) : 0,
      actions: playerActions | 0,
      streak: st ? (st.streak | 0) : 0
    };
  }

  window.__game = {
    get state() { return readTestState(); },
    perfInfo: function () {
      return {
        playing: !!uiRenderState.playing,
        light: !!gfxCtrl.light,
        maxDpr: view ? view.maxDpr : 0,
        pixelRatio: view && view.renderer ? view.renderer.getPixelRatio() : 0,
        pacerActive: view && view.pacerActive ? view.pacerActive() : false,
        draws: view && view.drawCount ? view.drawCount() : 0
      };
    },
    setLight: function (v) { gfxCtrl.set(!!v); },
    startCup: function (idx) { startRound('cup', idx != null ? idx : selectedStage); },
    startEndless: function () { startRound('endless'); },
    startDuo: function () { startRound('duo'); },
    pause: pauseGame,
    resume: resumeGame
  };

  /* --------------------------------------------------------------- Boot */
  initFixedDomPools();
  syncGfxUI(gfxCtrl.light);
  refreshTitleUI();

  function failWebGL(err) {
    setScreen('error');
    Kit.fail(err || 'webgl', 'webgl');
  }

  Kit.webgl.boot(function () {
    if (!E || !R || !window.THREE) {
      failWebGL('Missing 3D engine scripts');
      return;
    }
    view = R.create(canvas, {
      gfx: gfxCtrl,
      light: gfxCtrl.light,
      notice: 'ctxNotice',
      onLost: function () {
        contextLost = true;
        var toast = $('ctxNotice');
        if (toast) toast.hidden = false;
      },
      onRestored: function () {
        contextLost = false;
        var toast = $('ctxNotice');
        if (toast) toast.hidden = true;
        dirty = true;
        if (screen === 'pause' || screen === 'result') render();
      }
    });
    if (!view) {
      failWebGL('WebGL context unavailable');
      return;
    }
    if (view.setLightMode) view.setLightMode(gfxCtrl.light);
    if (view.setBallSkin) view.setBallSkin(save.equippedBall);
    initAttract();
    onResize();
    render();
    Kit.loop(update, render, {
      paused: function () { return screen !== 'play'; }
    });
    Kit.ready();
  }, { fallbackMs: 60, onError: failWebGL });
})();

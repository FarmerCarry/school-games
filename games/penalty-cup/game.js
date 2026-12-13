/* Penalty Cup (كأس الترجيح) — RTL Arabic UI, Striker/Keeper/2P Controls, Procedural Zero-BGM SFX & Kit Integration.
 * Pure simulation lives in engine.js; 2.5D cartoon canvas renderer lives in renderer.js. Zero BGM! */
(function () {
  'use strict';

  var E = window.PenaltyCupEngine;
  var R = window.PenaltyCupRenderer;
  var Kit = window.Kit;
  var J = Kit && Kit.juice;

  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

  var canvas = $('game');
  var body = document.body;

  /* --------------------------------------------------------------- Persistence & Save Status */
  var store = Kit.store('penalty-cup');

  function defaultSave() {
    var count = (E && E.ROUNDS && E.ROUNDS.length) || 5;
    var stars = [];
    for (var i = 0; i < count; i++) stars.push(0);
    return {
      unlocked: 0,
      stars: stars,
      coins: 0,
      bestScore: 0,
      bestStreak: 0,
      ownedGloves: { classic: true },
      equippedGlove: 'classic',
      tutDone: false
    };
  }

  function sanitizeSave(raw) {
    var base = defaultSave();
    if (!raw || typeof raw !== 'object') return base;
    var rounds = (E && E.ROUNDS) || [];
    var maxRound = Math.max(0, (rounds.length || 5) - 1);
    base.unlocked = clamp(raw.unlocked | 0, 0, maxRound);
    if (Array.isArray(raw.stars)) {
      for (var i = 0; i <= maxRound; i++) {
        base.stars[i] = clamp(raw.stars[i] | 0, 0, 3);
        if (base.stars[i] > 0 && i + 1 <= maxRound && base.unlocked < i + 1) {
          base.unlocked = i + 1;
        }
      }
    }
    base.coins = Math.max(0, raw.coins | 0);
    base.bestScore = Math.max(0, raw.bestScore | 0);
    base.bestStreak = Math.max(0, raw.bestStreak | 0);
    if (raw.ownedGloves && typeof raw.ownedGloves === 'object') {
      var skins = (E && E.GLOVE_SKINS) || [];
      for (var s = 0; s < skins.length; s++) {
        var id = skins[s].id;
        if (raw.ownedGloves[id]) base.ownedGloves[id] = true;
      }
    }
    base.ownedGloves.classic = true;
    var eq = typeof raw.equippedGlove === 'string' ? raw.equippedGlove : 'classic';
    base.equippedGlove = base.ownedGloves[eq] ? eq : 'classic';
    base.tutDone = !!raw.tutDone;
    return base;
  }

  var save = sanitizeSave(store.get('save_v1', null));
  var saveDirty = false;
  var saveStatus = Kit.saveStatus({ retry: saveAll });

  function saveAll() {
    if (!saveDirty) {
      saveStatus.saved();
      return true;
    }
    if (store.set('save_v1', save) === false) {
      saveStatus.failed();
      return false;
    }
    saveDirty = false;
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

  /* --------------------------------------------------------------- DDA */
  var dda = Kit.dda('penalty-cup', { id: 'main', target: 0.70, tiers: 5 });

  /* --------------------------------------------------------------- Runtime State */
  var screen = 'title'; // 'title' | 'shop' | 'play' | 'pause' | 'result' | 'error'
  var currentMode = 'cup'; // 'cup' | 'endless' | 'duo'
  var selectedStage = save.unlocked;
  var currentRoundId = 'c1';

  var sim = null;
  var attractSim = null;
  var view = null;
  var dirty = true;
  var roundOpen = false;
  var playerActions = 0;
  var resultGuard = 0;
  var tutorialShownThisSession = false;

  // Capped reaction-time tracker (15,000 ms max) so idle tabs never inflate rt_mean_ms
  var MAX_REACT_MS = 15000;
  var turnCueMs = 0;
  function armReactionCue() { turnCueMs = performance.now(); }
  function clearReactionCue() { turnCueMs = 0; }
  function recordReaction() {
    if (turnCueMs <= 0) return;
    var ms = Math.min(MAX_REACT_MS, Math.max(0, Math.round(performance.now() - turnCueMs)));
    turnCueMs = 0;
    if (Kit && Kit.track && typeof Kit.track.react === 'function') {
      Kit.track.react(ms);
    }
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) clearReactionCue();
  });

  // Aim & Glove Local Controllers
  var QUICK_TAP_S = 0.16;
  var aimCtrl = {
    gx: 0.78,
    gy: 0.78,
    zone: 2,
    style: 'power',
    charging: false
  };
  var gloveCtrl = {
    gx: 0,
    gy: 0.24,
    zone: 4
  };
  var chargeState = {
    active: false,
    source: '', // 'kb' | 'ptr'
    key: '',
    pointerId: -1,
    startedMs: 0
  };

  // Cached DOM refs (zero per-frame lookup/allocation)
  var scrTitleEl = $('scrTitle');
  var hudEl = $('hud');
  var hudSuperBoxEl = $('hudSuperBox');
  var hudSuperPctEl = $('hudSuperPct');
  var hudSuperFillEl = $('hudSuperFill');
  var shotBarEl = $('shotBar');
  var keepBarEl = $('keepBar');
  var duoPickBarEl = $('duoPickBar');
  var btnPanenkaEl = $('btnPanenka');
  var btnSuperEl = $('btnSuper');
  var calloutBannerEl = $('calloutBanner');
  var calloutMetaEl = $('calloutMeta');
  var calloutBadgeEl = $('calloutBadge');
  var calloutSpeedEl = $('calloutSpeed');
  var ghostCoachEl = $('ghostCoach');
  var ghostCoachTextEl = $('ghostCoachText');
  var duoP1StatusEl = $('duoP1Status');
  var duoP2StatusEl = $('duoP2Status');
  var duoTimerPillEl = $('duoTimerPill');
  var duoTimerNumEl = $('duoTimerNum');

  var lastStreakKey = '';
  var lastDuoStatusKey = '';
  var lastCoachMode = '';

  // Timer-free banner & world-space callout pools (zero setTimeout leaks!)
  var bannerTimer = 0;
  var worldPopEls = Array.prototype.slice.call(document.querySelectorAll('#calloutLayer .world-pop'));
  var worldPops = [];
  for (var wpi = 0; wpi < worldPopEls.length; wpi++) {
    worldPops.push({ el: worldPopEls[wpi], active: false, gx: 0, gy: 0.5, role: 'strike', t: 0, life: 1.0, offsetY: 0, lastX: 0, lastY: 0 });
  }

  // Pre-built fixed DOM pools (zero DOM growth across restarts!)
  var cupDotEls = [[], []];
  var duoDotEls = [[], []];
  var gloveItemEls = [];
  var rewardPillEls = [];

  function initFixedDomPools() {
    var cupWraps = [$('cupP1Dots'), $('cupP2Dots')];
    for (var side = 0; side < 2; side++) {
      cupWraps[side].innerHTML = '';
      for (var i = 0; i < 5; i++) {
        var cd = document.createElement('span');
        cd.className = 'k-dot';
        cd.textContent = '○';
        cupWraps[side].appendChild(cd);
        cupDotEls[side].push(cd);
      }
    }

    var duoWraps = [$('duoP1Dots'), $('duoP2Dots')];
    for (var ds = 0; ds < 2; ds++) {
      duoWraps[ds].innerHTML = '';
      for (var j = 0; j < 5; j++) {
        var dd = document.createElement('span');
        dd.className = 'k-dot';
        dd.textContent = '○';
        duoWraps[ds].appendChild(dd);
        duoDotEls[ds].push(dd);
      }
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

    var grid = $('gloveGrid');
    grid.innerHTML = '';
    var skins = (E && E.GLOVE_SKINS) || [];
    for (var g = 0; g < skins.length; g++) {
      var skin = skins[g];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'glove-item';
      btn.dataset.skin = skin.id;

      var swatch = document.createElement('span');
      swatch.className = 'glove-swatch';
      swatch.setAttribute('aria-hidden', 'true');
      swatch.textContent = '🧤';
      var c0 = (skin.colors && skin.colors[0]) || '#1dd1a1';
      var c1 = (skin.colors && skin.colors[1]) || '#ffd32a';
      swatch.style.background = 'linear-gradient(135deg, ' + c0 + ' 0%, ' + c0 + ' 58%, ' + c1 + ' 100%)';

      var nm = document.createElement('span');
      nm.className = 'glove-name';
      nm.textContent = skin.name;

      var tag = document.createElement('span');
      tag.className = 'glove-tag';
      tag.setAttribute('dir', 'ltr');

      btn.appendChild(swatch);
      btn.appendChild(nm);
      btn.appendChild(tag);
      btn.addEventListener('click', makeShopHandler(skin.id));
      grid.appendChild(btn);
      gloveItemEls.push({ btn: btn, tag: tag, skin: skin });
    }
  }

  function makeShopHandler(skinId) {
    return function () {
      onSelectGloveSkin(skinId);
    };
  }

  /* --------------------------------------------------------------- Procedural Zero-BGM SFX */
  function sfxWhistle() {
    if (screen !== 'play') return;
    Kit.audio.tone({ freq: 2740, to: 2890, type: 'sine', dur: 0.08, vol: 0.11 });
    Kit.audio.tone({ freq: 2860, to: 2680, type: 'sine', dur: 0.1, vol: 0.1, delay: 0.085 });
  }

  function sfxFeint() {
    if (screen !== 'play') return;
    Kit.audio.tone({ freq: 620, to: 1180, type: 'triangle', dur: 0.09, vol: 0.15 });
  }

  function sfxKick(style, sweetSpot) {
    if (screen !== 'play') return;
    if (style === 'super') {
      if (J) { J.impact(1.0); J.whoosh(0.95); }
      Kit.audio.tone({ freq: 185, to: 42, type: 'sawtooth', dur: 0.18, vol: 0.28 });
      Kit.audio.noise({ dur: 0.16, vol: 0.24, filter: 1900, to: 380, delay: 0.02 });
      Kit.audio.tone({ freq: 1120, to: 1640, type: 'triangle', dur: 0.12, vol: 0.14, delay: 0.02 });
    } else if (style === 'panenka') {
      if (J) J.pop(0.65);
      Kit.audio.tone({ freq: 420, to: 680, type: 'sine', dur: 0.12, vol: 0.18 });
      Kit.audio.tone({ freq: 760, to: 1080, type: 'triangle', dur: 0.1, vol: 0.12, delay: 0.04 });
    } else {
      if (J) J.impact(sweetSpot ? 0.88 : 0.65);
      Kit.audio.tone({ freq: sweetSpot ? 175 : 155, to: 48, type: 'sine', dur: 0.13, vol: 0.26 });
      if (sweetSpot) {
        if (J) J.chime(2);
        Kit.audio.tone({ freq: 920, to: 1380, type: 'triangle', dur: 0.13, vol: 0.15 });
      }
    }
  }

  function sfxPostHit() {
    if (screen !== 'play') return;
    if (J) J.impact(0.7);
    Kit.audio.tone({ freq: 940, to: 880, type: 'triangle', dur: 0.28, vol: 0.24 });
    Kit.audio.tone({ freq: 1410, to: 1330, type: 'sine', dur: 0.2, vol: 0.15, delay: 0.01 });
  }

  function sfxParryInput() {
    if (screen !== 'play') return;
    if (J) J.whoosh(0.5);
    Kit.audio.noise({ dur: 0.08, vol: 0.18, filter: 1400, to: 420 });
  }

  function sfxParrySave() {
    if (screen !== 'play') return;
    if (J) J.land(0.75);
    Kit.audio.noise({ dur: 0.11, vol: 0.25, filter: 980, to: 240 });
    Kit.audio.tone({ freq: 240, to: 110, type: 'triangle', dur: 0.11, vol: 0.18 });
  }

  function sfxGoldenCatch() {
    if (screen !== 'play') return;
    if (J) { J.impact(0.75); J.chime(3); J.coin(2); }
    Kit.audio.noise({ dur: 0.12, vol: 0.22, filter: 1200, to: 320 });
    Kit.audio.noise({ dur: 0.52, vol: 0.16, filter: 1050, to: 420, delay: 0.06 });
  }

  function sfxGoal(isSuper, isPanenka, sweetSpot) {
    if (screen !== 'play') return;
    Kit.audio.noise({ dur: 0.22, vol: 0.24, filter: 2800, to: 620 });
    Kit.audio.noise({ dur: 0.58, vol: 0.18, filter: 1080, to: 390, delay: 0.05 });
    if (J) J.star(isSuper ? 3 : (isPanenka || sweetSpot) ? 2 : 1);
  }

  function sfxRivalGoal() {
    if (screen !== 'play') return;
    Kit.audio.noise({ dur: 0.18, vol: 0.2, filter: 2200, to: 480 });
    Kit.audio.tone({ freq: 280, to: 150, type: 'triangle', dur: 0.2, vol: 0.18, delay: 0.03 });
  }

  function sfxMiss() {
    if (screen !== 'play') return;
    Kit.audio.tone({ freq: 240, to: 140, type: 'sine', dur: 0.18, vol: 0.16 });
  }

  /* --------------------------------------------------------------- Callouts & World Pops */
  function hideGoalMeta() {
    if (calloutMetaEl) calloutMetaEl.hidden = true;
    if (calloutBadgeEl) calloutBadgeEl.hidden = true;
    if (calloutSpeedEl) calloutSpeedEl.hidden = true;
  }

  function showGoalMeta(speedKmh, badgeTxt) {
    if (!calloutMetaEl) return;
    var hasBadge = !!(badgeTxt && badgeTxt.length);
    var hasSpeed = typeof speedKmh === 'number' && speedKmh > 0;
    if (calloutBadgeEl) {
      calloutBadgeEl.textContent = hasBadge ? badgeTxt : '';
      calloutBadgeEl.hidden = !hasBadge;
    }
    if (calloutSpeedEl) {
      calloutSpeedEl.textContent = hasSpeed ? ('\u2066⚡ ' + Math.round(speedKmh) + ' كم/س\u2069') : '';
      calloutSpeedEl.hidden = !hasSpeed;
    }
    calloutMetaEl.hidden = !(hasBadge || hasSpeed);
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
    bannerTimer = dur || 1.2;
  }

  function projectGoalPopScreen(gx, gy, role) {
    var sx = window.innerWidth * 0.5;
    var sy = window.innerHeight * 0.42;
    if (view && typeof view.goalToScreen === 'function') {
      var pt = view.goalToScreen(gx, gy, role);
      if (pt && typeof pt.clientX === 'number' && typeof pt.clientY === 'number') {
        sx = pt.clientX;
        sy = pt.clientY;
      } else if (pt && typeof pt.x === 'number' && typeof pt.y === 'number') {
        var rect = canvas.getBoundingClientRect();
        if (rect && rect.width > 0 && rect.height > 0) {
          sx = rect.left + (pt.x / 1280) * rect.width;
          sy = rect.top + (pt.y / 720) * rect.height;
        } else {
          sx = pt.x;
          sy = pt.y;
        }
      }
    }
    return { x: sx, y: sy };
  }

  function spawnWorldPop(msg, gx, gy, role, variant, dur) {
    var slot = worldPops[0];
    for (var i = 0; i < worldPops.length; i++) {
      if (!worldPops[i].active) { slot = worldPops[i]; break; }
      if (worldPops[i].t > slot.t) slot = worldPops[i];
    }
    var tx = typeof gx === 'number' ? gx : 0;
    var ty = typeof gy === 'number' ? gy : 0.55;
    var tr = role || 'strike';
    var basePt = projectGoalPopScreen(tx, ty, tr);
    var offsetY = 0;
    for (var j = 0; j < worldPops.length; j++) {
      var other = worldPops[j];
      if (!other.active || other === slot) continue;
      if (Math.abs(other.lastX - basePt.x) < 160 && Math.abs(other.lastY - (basePt.y + offsetY)) < 46) {
        offsetY += (basePt.y + offsetY > 240) ? -48 : 48;
      }
    }
    slot.active = true;
    slot.gx = tx;
    slot.gy = ty;
    slot.role = tr;
    slot.t = 0;
    slot.life = dur || 1.1;
    slot.offsetY = offsetY;
    slot.el.textContent = msg;
    slot.el.className = 'world-pop' + (variant ? ' ' + variant : '');
    positionWorldPop(slot);
    slot.el.hidden = false;
  }

  function positionWorldPop(p) {
    var pt = projectGoalPopScreen(p.gx, p.gy, p.role);
    var rise = Kit.motion.reduced() ? 0 : (p.t / Math.max(0.1, p.life)) * 28;
    var cx = clamp(Math.round(pt.x), 110, Math.max(110, window.innerWidth - 110));
    var cy = clamp(Math.round(pt.y + p.offsetY - rise), 160, Math.max(160, window.innerHeight - 90));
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

  /* --------------------------------------------------------------- Screen Management & Dialog A11y */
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

    if (scrTitleEl) scrTitleEl.inert = nextIsModal;
    if (hudEl) hudEl.inert = nextIsModal;

    if (next !== 'play') {
      if (shotBarEl) shotBarEl.hidden = true;
      if (keepBarEl) keepBarEl.hidden = true;
      if (duoPickBarEl) duoPickBarEl.hidden = true;
      if (ghostCoachEl) ghostCoachEl.hidden = true;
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

  /* --------------------------------------------------------------- Title & Glove Locker UI */
  function refreshTitleUI() {
    var rounds = (E && E.ROUNDS) || [];
    var maxIdx = Math.max(0, rounds.length - 1);
    selectedStage = clamp(selectedStage, 0, Math.min(maxIdx, save.unlocked));

    $('titleStars').querySelector('b').textContent = totalStars() + '/' + (rounds.length * 3);
    $('titleCoins').querySelector('b').textContent = Kit.fmt(save.coins);
    $('titleBest').querySelector('b').textContent = Kit.fmt(save.bestScore);

    var rd = rounds[selectedStage];
    var label = rd
      ? ((selectedStage + 1) + '/' + rounds.length + ' · ' + rd.stageLabel + ' — ' + rd.teamName)
      : ((selectedStage + 1) + '/5 · ثمن النهائي');
    $('stageText').textContent = label;

    var earned = save.stars[selectedStage] | 0;
    var starTxt = '';
    for (var i = 1; i <= 3; i++) starTxt += i <= earned ? '★' : '☆';
    $('stageStars').textContent = starTxt;

    $('stagePrev').disabled = selectedStage <= 0;
    $('stageNext').disabled = selectedStage >= Math.min(maxIdx, save.unlocked);
  }

  function refreshShopUI() {
    $('shopCoins').querySelector('b').textContent = Kit.fmt(save.coins);
    for (var i = 0; i < gloveItemEls.length; i++) {
      var item = gloveItemEls[i];
      var id = item.skin.id;
      var owned = !!save.ownedGloves[id];
      var equipped = save.equippedGlove === id;
      item.btn.className = 'glove-item' + (owned ? ' owned' : '') + (equipped ? ' equipped' : '');
      item.btn.setAttribute('aria-pressed', equipped ? 'true' : 'false');
      if (equipped) {
        item.tag.textContent = 'مُجهّز ✓';
      } else if (owned) {
        item.tag.textContent = 'اختيار';
      } else {
        item.tag.textContent = '🪙 ' + item.skin.cost;
      }
    }
  }

  function onSelectGloveSkin(skinId) {
    var skins = (E && E.GLOVE_SKINS) || [];
    var skin = null;
    for (var i = 0; i < skins.length; i++) {
      if (skins[i].id === skinId) { skin = skins[i]; break; }
    }
    if (!skin) return;

    if (save.ownedGloves[skinId]) {
      save.equippedGlove = skinId;
      if (J) J.select();
      markSaveAndPersist();
      if (view && view.setGloveSkin) view.setGloveSkin(skinId);
      refreshShopUI();
      dirty = true;
      return;
    }

    if (save.coins >= skin.cost) {
      save.coins -= skin.cost;
      save.ownedGloves[skinId] = true;
      save.equippedGlove = skinId;
      if (J) { J.chime(2); J.coin(3); }
      markSaveAndPersist();
      if (view && view.setGloveSkin) view.setGloveSkin(skinId);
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
    attractSim.startCup(selectedStage, { assist: 0.4, aiScale: 0.85 });
    attractSim.drainEvents();
    if (view) {
      if (view.reset) view.reset();
      if (view.setGloveSkin) view.setGloveSkin(save.equippedGlove);
    }
    dirty = true;
  }

  /* --------------------------------------------------------------- Round Lifecycle */
  function resetHeldInputs() {
    chargeState.active = false;
    chargeState.source = '';
    chargeState.key = '';
    chargeState.pointerId = -1;
    chargeState.startedMs = 0;
    aimCtrl.charging = false;
    if (sim && screen === 'play') {
      var st = sim.getState();
      if (st && (st.turnRole === 'strike' || st.turnRole === 'duo') && st.phase === 'aim') {
        sim.setAim({ charging: false });
      }
    }
  }

  function syncAimForNewTurn(st) {
    chargeState.active = false;
    chargeState.source = '';
    chargeState.key = '';
    chargeState.pointerId = -1;
    aimCtrl.charging = false;
    aimCtrl.style = 'power';
    var defaultZone = ((st && st.shots | 0) % 2 === 0) ? 2 : 0;
    var coord = (E && E.zoneToCoord) ? E.zoneToCoord(defaultZone) : { gx: defaultZone === 2 ? 0.78 : -0.78, gy: 0.78 };
    aimCtrl.zone = defaultZone;
    aimCtrl.gx = coord.gx;
    aimCtrl.gy = coord.gy;
    gloveCtrl.zone = 4;
    gloveCtrl.gx = 0;
    gloveCtrl.gy = 0.24;
    lastDuoStatusKey = '';
    if (sim && st) {
      if (st.turnRole === 'strike' || st.turnRole === 'duo') {
        sim.setAim({ gx: aimCtrl.gx, gy: aimCtrl.gy, zone: aimCtrl.zone, style: 'power', charging: false });
      } else if (st.turnRole === 'keep') {
        sim.setGloves({ gx: gloveCtrl.gx, gy: gloveCtrl.gy, zone: gloveCtrl.zone });
      }
    }
  }

  function closeOpenRoundAsQuit() {
    clearReactionCue();
    if (roundOpen) {
      Kit.stats.end('quit');
      roundOpen = false;
    }
  }

  function startRound(mode, stageIdx) {
    if (!E) return;
    closeOpenRoundAsQuit();
    clearPopups();
    Kit.keys.reset();
    Kit.hitstop.reset();

    currentMode = (mode === 'endless' || mode === 'duo') ? mode : 'cup';
    var rounds = E.ROUNDS || [];
    if (stageIdx != null) {
      selectedStage = clamp(stageIdx | 0, 0, Math.max(0, rounds.length - 1));
    }

    if (!sim) sim = E.create();

    var ddaOpts = {
      assist: dda.value(0.65, 0.08),
      aiScale: dda.value(0.70, 1.15)
    };
    var roundId = 'endless';
    if (currentMode === 'cup') {
      sim.startCup(selectedStage, ddaOpts);
      roundId = (rounds[selectedStage] && rounds[selectedStage].id) || ('c' + (selectedStage + 1));
    } else if (currentMode === 'endless') {
      sim.startSurvival(ddaOpts);
      roundId = 'endless';
    } else {
      sim.startDuo();
      roundId = 'duo';
    }

    sim.drainEvents();
    currentRoundId = roundId;
    playerActions = 0;
    lastStreakKey = '';
    lastDuoStatusKey = '';
    lastCoachMode = '';

    var st = sim.getState();
    syncAimForNewTurn(st);

    if (view) {
      if (view.reset) view.reset();
      if (view.setGloveSkin) view.setGloveSkin(save.equippedGlove);
    }

    Kit.stats.round(roundId);
    roundOpen = true;
    armReactionCue();

    setScreen('play');

    if (currentMode !== 'duo' && !save.tutDone) {
      if (ghostCoachEl) ghostCoachEl.hidden = false;
      if (!tutorialShownThisSession) {
        tutorialShownThisSession = true;
        Kit.stats.tutorial('start');
      }
    } else if (ghostCoachEl) {
      ghostCoachEl.hidden = true;
    }

    if (currentMode === 'duo') {
      showBanner('اللاعب 1 يسدّد ⚽ · اللاعب 2 يحرس 🧤', '', 1.25);
    } else if (currentMode === 'endless') {
      showBanner('تحدّي الصمود 🔥 احمِ شباكك وسجّل!', 'fire', 1.2);
    } else {
      var rd = rounds[selectedStage];
      showBanner((rd ? (rd.stageLabel + ' · ' + rd.teamName) : 'ابدأ الترجيح!') + ' ⚽', '', 1.2);
    }

    updateHUD(st);
    say('بدأت المباراة');
  }

  function pauseGame() {
    if (screen !== 'play') return;
    clearReactionCue();
    resetHeldInputs();
    setScreen('pause');
    say('إيقاف مؤقت');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    resetHeldInputs();
    Kit.keys.reset();
    armReactionCue();
    setScreen('play');
    say('متابعة اللعب');
  }

  function goHome() {
    clearReactionCue();
    resetHeldInputs();
    clearPopups();
    closeOpenRoundAsQuit();
    initAttract();
    refreshTitleUI();
    setScreen('title');
  }

  /* --------------------------------------------------------------- Strike, Keep & 2P Controls */
  function completeTutorialIfNeeded() {
    if (!save.tutDone) {
      save.tutDone = true;
      if (ghostCoachEl) ghostCoachEl.hidden = true;
      Kit.stats.tutorial('done');
      markSaveAndPersist();
    } else if (ghostCoachEl && !ghostCoachEl.hidden) {
      ghostCoachEl.hidden = true;
    }
  }

  function setStrikeZone(nextZone) {
    if (!sim || !E) return;
    recordReaction();
    var z = clamp(nextZone | 0, 0, 5);
    var coord = E.zoneToCoord(z);
    if (z !== aimCtrl.zone && J) J.tap();
    aimCtrl.zone = z;
    aimCtrl.gx = coord.gx;
    aimCtrl.gy = coord.gy;
    sim.setAim({ gx: aimCtrl.gx, gy: aimCtrl.gy, zone: aimCtrl.zone, style: aimCtrl.style, charging: aimCtrl.charging });
  }

  function setKeeperZone(nextZone) {
    if (!sim || !E) return;
    recordReaction();
    var z = clamp(nextZone | 0, 0, 5);
    var coord = E.zoneToCoord(z);
    gloveCtrl.zone = z;
    gloveCtrl.gx = coord.gx;
    gloveCtrl.gy = coord.gy;
    sim.setGloves({ gx: gloveCtrl.gx, gy: gloveCtrl.gy, zone: gloveCtrl.zone });
  }

  function togglePanenka() {
    if (!sim || screen !== 'play') return;
    var st = sim.getState();
    if ((st.turnRole !== 'strike' && st.turnRole !== 'duo') || st.phase !== 'aim') return;
    recordReaction();
    playerActions++;
    aimCtrl.style = aimCtrl.style === 'panenka' ? 'power' : 'panenka';
    if (J) J.toggle(aimCtrl.style === 'panenka');
    sim.setAim({ style: aimCtrl.style });
    updateHUD(sim.getState());
  }

  function toggleSuper() {
    if (!sim || screen !== 'play') return;
    var st = sim.getState();
    if (st.turnRole !== 'strike' || st.phase !== 'aim') return;
    if ((st.superMeter || 0) < 100) {
      if (J) J.error();
      return;
    }
    recordReaction();
    playerActions++;
    aimCtrl.style = aimCtrl.style === 'super' ? 'power' : 'super';
    if (J) J.chime(aimCtrl.style === 'super' ? 2 : 1);
    sim.setAim({ style: aimCtrl.style });
    updateHUD(sim.getState());
  }

  function beginCharge(source, key, pointerId) {
    if (!sim || screen !== 'play') return false;
    var st = sim.getState();
    if ((st.turnRole !== 'strike' && st.turnRole !== 'duo') || st.phase !== 'aim') return false;
    if (chargeState.active) return false;
    recordReaction();
    chargeState.active = true;
    chargeState.source = source;
    chargeState.key = key || '';
    chargeState.pointerId = pointerId != null ? pointerId : -1;
    chargeState.startedMs = performance.now();
    aimCtrl.charging = true;
    sim.setAim({ gx: aimCtrl.gx, gy: aimCtrl.gy, zone: aimCtrl.zone, style: aimCtrl.style, charging: true });
    return true;
  }

  function releaseChargeAndStrike() {
    if (!sim || screen !== 'play' || !chargeState.active) return false;
    var heldSec = (performance.now() - chargeState.startedMs) / 1000;
    var isQuickTap = heldSec < QUICK_TAP_S;
    chargeState.active = false;
    chargeState.source = '';
    chargeState.key = '';
    chargeState.pointerId = -1;
    aimCtrl.charging = false;

    var st = sim.getState();
    if ((st.turnRole !== 'strike' && st.turnRole !== 'duo') || st.phase !== 'aim') return false;

    // Quick taps (< 0.16s) still fire a forgiving, solid mid-ring shot so 5-year-olds score cleanly;
    // keep sim.aim.charging = true into sim.strike() so engine reads wasCharging & timingRing for sweetSpot!
    var shotStyle = aimCtrl.style;
    if (shotStyle === 'super' && (st.mode === 'duo' || (st.superMeter || 0) < 100)) shotStyle = 'power';
    var strikeOpts = {
      gx: aimCtrl.gx,
      gy: aimCtrl.gy,
      zone: aimCtrl.zone,
      style: shotStyle
    };
    if (isQuickTap) {
      strikeOpts.timingRing = 0.42;
      strikeOpts.sweetSpot = false;
    }
    var res = sim.strike(strikeOpts);
    aimCtrl.style = 'power';
    if (res && res.ok) {
      if (st.mode !== 'duo') completeTutorialIfNeeded();
      return true;
    }
    return false;
  }

  function triggerParry() {
    if (!sim || screen !== 'play') return false;
    var st = sim.getState();
    if (st.turnRole !== 'keep') return false;
    if (st.phase !== 'ready' && st.phase !== 'telegraph' && st.phase !== 'runup' && st.phase !== 'flight') return false;
    recordReaction();
    playerActions++;
    var ok = sim.parry();
    if (ok) {
      sfxParryInput();
      completeTutorialIfNeeded();
    }
    return ok;
  }

  function diveDuoKeeper(lane, gy) {
    if (!sim || !sim.setDuoKeeper) return false;
    recordReaction();
    playerActions++;
    var prev = sim.getState().duo;
    sim.setDuoKeeper(gy != null ? { lane: lane, gy: gy } : { lane: lane });
    if (J && (!prev || prev.keeperLane !== lane)) J.tap();
    return true;
  }

  function handleDuoKey(code, st) {
    if (!st || !st.duo) return false;
    var shooter = st.duo.shooter | 0;
    // During runup/flight the shot is launched: EITHER ←↑↓→ OR WASD dives the keeper live!
    if (st.phase === 'runup' || st.phase === 'flight') {
      if (code === 'ArrowLeft' || code === 'KeyA') return diveDuoKeeper(-1);
      if (code === 'ArrowRight' || code === 'KeyD') return diveDuoKeeper(1);
      if (code === 'ArrowUp' || code === 'KeyW') return diveDuoKeeper(0, 0.64);
      if (code === 'ArrowDown' || code === 'KeyS') return diveDuoKeeper(0, 0.30);
      return false;
    }
    if (st.phase !== 'aim') return false;

    var col = aimCtrl.zone % 3;
    var row = aimCtrl.zone < 3 ? 0 : 1;

    // Active shooter can always shoot with Space/Enter and toggle Panenka with C
    if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
      playerActions++;
      return beginCharge('kb', code, -1);
    }
    if (code === 'KeyC' || code === 'Slash') {
      togglePanenka();
      return true;
    }

    if (shooter === 0) {
      // P1 shoots (WASD + Mouse/Space), P2 positions/dives glove indicator (←↑→)
      if (code === 'KeyA') { playerActions++; setStrikeZone(row * 3 + Math.max(0, col - 1)); return true; }
      if (code === 'KeyD') { playerActions++; setStrikeZone(row * 3 + Math.min(2, col + 1)); return true; }
      if (code === 'KeyW') { playerActions++; setStrikeZone(col); return true; }
      if (code === 'KeyS') { playerActions++; setStrikeZone(3 + col); return true; }
      if (code === 'ArrowLeft') return diveDuoKeeper(-1);
      if (code === 'ArrowRight') return diveDuoKeeper(1);
      if (code === 'ArrowUp') return diveDuoKeeper(0, 0.64);
      if (code === 'ArrowDown') return diveDuoKeeper(0, 0.30);
    } else {
      // P2 shoots (Mouse/Space/Enter + Arrows), P1 positions/dives glove indicator (A/W/D)
      if (code === 'ArrowLeft') { playerActions++; setStrikeZone(row * 3 + Math.max(0, col - 1)); return true; }
      if (code === 'ArrowRight') { playerActions++; setStrikeZone(row * 3 + Math.min(2, col + 1)); return true; }
      if (code === 'ArrowUp') { playerActions++; setStrikeZone(col); return true; }
      if (code === 'ArrowDown') { playerActions++; setStrikeZone(3 + col); return true; }
      if (code === 'KeyA') return diveDuoKeeper(-1);
      if (code === 'KeyD') return diveDuoKeeper(1);
      if (code === 'KeyW') return diveDuoKeeper(0, 0.64);
      if (code === 'KeyS') return diveDuoKeeper(0, 0.30);
    }
    return false;
  }

  /* --------------------------------------------------------------- Simulation Events & Result */
  function processSimEvents(events) {
    if (!events || !events.length) return;
    var stNow = sim ? sim.getState() : null;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (view && view.triggerEvent) view.triggerEvent(ev);

      if (ev.type === 'turnStart') {
        stNow = sim.getState();
        syncAimForNewTurn(stNow);
        sfxWhistle();
        armReactionCue();
        if (stNow.mode === 'duo' && stNow.duo) {
          var sNum = (stNow.duo.shooter | 0) + 1;
          var kNum = 3 - sNum;
          showBanner('اللاعب ' + sNum + ' يسدّد ⚽ · اللاعب ' + kNum + ' يحرس 🧤', '', 1.15);
        } else if (stNow.turnRole === 'keep') {
          showBanner('🧤 دورك: تصدَّ للكرة!', 'gold', 0.95);
        } else {
          showBanner('⚽ دورك: سدّد الآن!', 'good', 0.95);
        }
      } else if (ev.type === 'feint') {
        sfxFeint();
        spawnWorldPop('⚡ خدعة!', ev.gx, ev.gy != null ? ev.gy : 0.65, 'keep', 'gold', 0.85);
      } else if (ev.type === 'kick') {
        sfxKick(ev.style, ev.sweetSpot);
      } else if (ev.type === 'postHit') {
        sfxPostHit();
        var postTxt = ev.part === 'crossbar' ? 'عارضة! 💥' : 'في القائم! 💥';
        spawnWorldPop(postTxt, ev.gx, ev.gy != null ? ev.gy : 0.95, stNow ? stNow.turnRole : 'strike', 'warn', 1.05);
      } else if (ev.type === 'save') {
        stNow = sim.getState();
        var isPlayerSave = stNow.turnRole === 'keep' && stNow.mode !== 'duo';
        if (ev.goldenCatch) {
          if (isPlayerSave) Kit.track.hit();
          if (!Kit.motion.reduced()) Kit.hitstop(0.045);
          sfxGoldenCatch();
          showBanner('التقاط ذهبي! 🧤✨', 'gold', 1.25);
          showGoalMeta(ev.speedKmh, 'قبضة فولاذية! ⚡');
          if (isPlayerSave) {
            spawnWorldPop('\u2066+' + (ev.points || 140) + '\u2069', ev.gx, ev.gy, 'keep', 'gold', 1.15);
            if (ev.coins) spawnWorldPop('\u2066+' + ev.coins + ' 🪙\u2069', ev.gx, Math.max(0.15, (ev.gy || 0.5) - 0.2), 'keep', 'gold', 1.1);
          }
        } else if (isPlayerSave) {
          Kit.track.hit();
          sfxParrySave();
          showBanner('تصدٍّ رائع! 🧤', 'good', 1.15);
          showGoalMeta(ev.speedKmh, '');
          spawnWorldPop('\u2066+' + (ev.points || 100) + '\u2069', ev.gx, ev.gy, 'keep', 'good', 1.1);
        } else {
          if (stNow.mode !== 'duo') Kit.track.miss();
          sfxParrySave();
          showBanner('تصدّى لها الحارس! 🧤', 'save', 1.15);
          showGoalMeta(ev.speedKmh, '');
          spawnWorldPop('🧤 تصدٍّ!', ev.gx, ev.gy, stNow.turnRole, 'warn', 1.0);
        }
      } else if (ev.type === 'goal') {
        stNow = sim.getState();
        var rivalScored = stNow.turnRole === 'keep' && stNow.mode !== 'duo';
        if (rivalScored) {
          Kit.track.miss();
          sfxRivalGoal();
          showBanner('دخلت الشباك! ⚽', 'save', 1.1);
          showGoalMeta(ev.speedKmh, '');
        } else {
          Kit.track.hit();
          var isSuper = ev.style === 'super';
          var isPanenka = ev.style === 'panenka';
          sfxGoal(isSuper, isPanenka, ev.sweetSpot);
          if (!Kit.motion.reduced()) Kit.hitstop(isSuper ? 0.045 : 0.025);
          if (stNow.streak > save.bestStreak && stNow.mode !== 'duo') {
            save.bestStreak = stNow.streak;
            saveDirty = true;
          }
          if (isSuper) {
            showBanner('⚡ تسديدة الصاعقة!', 'fire', 1.3);
            showGoalMeta(ev.speedKmh, 'لا تُصدّ! ⚡');
          } else if (isPanenka) {
            showBanner('🪶 بانينكا سحرية!', 'gold', 1.3);
            showGoalMeta(ev.speedKmh, 'خدعة ملكية! 🪶');
          } else if (ev.topCorner || ev.topBin) {
            showBanner('🎯 هدف في المقصّ!', '', 1.25);
            showGoalMeta(ev.speedKmh, ev.sweetSpot ? 'تسديدة مثالية! ⚡' : '');
          } else {
            showBanner('هدف رائع! ⚽', 'good', 1.15);
            showGoalMeta(ev.speedKmh, ev.sweetSpot ? 'تسديدة مثالية! ⚡' : '');
          }
          if (stNow.mode !== 'duo') {
            spawnWorldPop('\u2066+' + (ev.points || 100) + '\u2069', ev.gx, ev.gy, stNow.turnRole, 'good', 1.15);
          }
        }
      } else if (ev.type === 'miss') {
        stNow = sim.getState();
        if (stNow.mode !== 'duo') Kit.track.miss();
        sfxMiss();
        var missTxt = ev.reason === 'over' ? 'فوق العارضة! 💨' : ev.reason === 'post' ? 'عارضة! 💥' : 'خارج المرمى! 💨';
        showBanner(missTxt, 'save', 1.1);
      } else if (ev.type === 'superReady') {
        if (J) J.streak(3);
        Kit.audio.tone({ freq: 540, to: 1080, type: 'triangle', dur: 0.16, vol: 0.16 });
        spawnWorldPop('⚡ الصاعقة جاهزة!', 0, 0.8, stNow ? stNow.turnRole : 'strike', 'gold', 1.2);
      } else if (ev.type === 'heartHeal') {
        if (J) J.chime(3);
        spawnWorldPop('❤️ \u2066+1\u2069 محاولة!', 0, 0.85, stNow ? stNow.turnRole : 'strike', 'good', 1.2);
      } else if (ev.type === 'roundEnd') {
        onRoundEnd(ev);
      }
    }
  }

  function onRoundEnd(ev) {
    clearReactionCue();
    resetHeldInputs();
    var st = sim.getState();
    var mode = st.mode === 'survival' ? 'endless' : st.mode;
    var score = ev.score != null ? (ev.score | 0) : (st.score | 0);
    var stars = ev.stars != null ? (ev.stars | 0) : (st.stars | 0);
    var coinsEarned = ev.coinsEarned != null ? (ev.coinsEarned | 0) : (st.coinsCollected | 0);
    var isNewBest = false;
    var unlockedNext = false;

    if (mode !== 'duo') {
      if (score > save.bestScore) {
        save.bestScore = score;
        isNewBest = true;
      }
      if ((st.bestStreak | 0) > save.bestStreak) {
        save.bestStreak = st.bestStreak | 0;
      }
      if (coinsEarned > 0) {
        save.coins += coinsEarned;
      }
      if (mode === 'cup') {
        var rIdx = ev.roundIndex != null ? ev.roundIndex : selectedStage;
        var cupWinCheck = ev.outcome === 'win' || stars >= 1 || (st.shootout && st.shootout.winner === 0);
        if (cupWinCheck && stars < 1) stars = 1;
        if (stars > (save.stars[rIdx] | 0)) {
          save.stars[rIdx] = stars;
        }
        var maxR = ((E && E.ROUNDS) ? E.ROUNDS.length : 5) - 1;
        if (cupWinCheck && rIdx < maxR && save.unlocked < rIdx + 1) {
          save.unlocked = rIdx + 1;
          unlockedNext = true;
        }
      }
      markSaveAndPersist();
    } else if (saveDirty) {
      saveAll();
    }

    if (roundOpen) {
      if (mode === 'duo') {
        var g1d = st.shootout ? (st.shootout.p1Goals | 0) : (ev.p1Goals | 0);
        var g2d = st.shootout ? (st.shootout.p2Goals | 0) : (ev.p2Goals | 0);
        Kit.stats.end(g1d === g2d ? 'draw' : 'end');
      } else if (mode === 'endless') {
        Kit.stats.end('end', score);
        dda.result(clamp(((st.goals | 0) + (st.saves | 0)) / 10, 0.1, 1.0));
      } else {
        var wonCup = ev.outcome === 'win' || stars >= 1 || (st.shootout && st.shootout.winner === 0);
        Kit.stats.end(wonCup ? 'win' : 'lose', score);
        var ddaPerf = stars >= 3 ? 1.0 : stars === 2 ? 0.82 : wonCup ? 0.65 : 0.28;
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
      var g1 = st.shootout ? (st.shootout.p1Goals | 0) : (ev.p1Goals | 0);
      var g2 = st.shootout ? (st.shootout.p2Goals | 0) : (ev.p2Goals | 0);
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
      bannerEl.textContent = '🔥 نهاية تحدّي الصمود!';
      bannerEl.className = 'res-banner end';
      starsEl.hidden = true;
      scoreEl.textContent = Kit.fmt(score);
      bestEl.hidden = !isNewBest;
      nextBtn.hidden = true;
      setRewardPill(0, '⚽ ' + (st.goals | 0) + ' · 🧤 ' + (st.saves | 0));
      setRewardPill(1, '🪙 \u2066+' + coinsEarned + '\u2069');
      setRewardPill(2, '🏆 أفضل سلسلة: ' + save.bestStreak);
      if (J) { if (((st.goals | 0) + (st.saves | 0)) >= 4) J.levelUp(); else J.fail(); }
    } else {
      var cupWon = ev.outcome === 'win' || stars >= 1 || (st.shootout && st.shootout.winner === 0);
      bannerEl.textContent = stars >= 3 ? '🏆 بطل الترجيح!' : cupWon ? '🎉 تأهّل رائع!' : 'حاول مجدّداً! 💪';
      bannerEl.className = cupWon ? 'res-banner' : 'res-banner lose';
      starsEl.hidden = false;
      var starNodes = starsEl.querySelectorAll('.st');
      for (var s = 0; s < starNodes.length; s++) {
        starNodes[s].className = 'st' + (s < stars ? ' on' : '');
      }
      scoreEl.textContent = Kit.fmt(score);
      bestEl.hidden = !isNewBest;
      var maxStage = ((E && E.ROUNDS) ? E.ROUNDS.length : 5) - 1;
      nextBtn.hidden = !(cupWon && selectedStage < maxStage);

      var sh = st.shootout || { p1Goals: st.goals | 0, p2Goals: 0 };
      setRewardPill(0, '⚽ \u2066' + (sh.p1Goals | 0) + ' - ' + (sh.p2Goals | 0) + '\u2069');
      setRewardPill(1, '🧤 تصدّيات: ' + (st.saves | 0));
      setRewardPill(2, unlockedNext ? '🔓 فُتحت الجولة التالية!' : ('🪙 \u2066+' + coinsEarned + '\u2069'));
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

  /* --------------------------------------------------------------- HUD Updates (GPU-Composited!) */
  function renderKickDots(dotEls, history, isActiveSide, isAimOrPick, maxDots) {
    var count = maxDots || 5;
    var hist = history || [];
    var base = hist.length > count ? Math.floor((hist.length - 1) / count) * count : 0;
    var curIdx = hist.length - base;
    for (var i = 0; i < dotEls.length; i++) {
      var dot = dotEls[i];
      if (i >= count) {
        dot.hidden = true;
        continue;
      }
      dot.hidden = false;
      var h = hist[base + i];
      if (h === 'goal' || h === true || h === 1) {
        dot.className = 'k-dot goal';
        dot.textContent = '⚽';
      } else if (h === 'miss' || h === 'save' || h === false || h === 0) {
        dot.className = 'k-dot miss';
        dot.textContent = '✕';
      } else if (isActiveSide && isAimOrPick && i === curIdx) {
        dot.className = 'k-dot current';
        dot.textContent = '◉';
      } else {
        dot.className = 'k-dot';
        dot.textContent = '○';
      }
    }
  }

  function updateHUD(st) {
    if (!st) return;
    var mode = st.mode === 'survival' ? 'endless' : st.mode;

    $('hudCup').hidden = mode !== 'cup';
    $('hudEndless').hidden = mode !== 'endless';
    $('hudDuo').hidden = mode !== 'duo';

    // Super Thunder Meter (1P modes only)
    var showSuper = mode !== 'duo' && (screen === 'play' || screen === 'pause');
    if (hudSuperBoxEl) {
      hudSuperBoxEl.hidden = !showSuper;
      if (showSuper) {
        var sm = clamp(Math.round(st.superMeter || 0), 0, 100);
        if (hudSuperPctEl) hudSuperPctEl.textContent = sm + '%';
        if (hudSuperFillEl) hudSuperFillEl.style.transform = 'scaleX(' + (sm / 100).toFixed(3) + ')';
        hudSuperBoxEl.className = 'super-box' + (sm >= 100 ? ' ready' : '');
      }
    }

    var sh = st.shootout || {};
    var isStrike = st.turnRole === 'strike';
    var isKeep = st.turnRole === 'keep';

    if (mode === 'cup') {
      var rounds = (E && E.ROUNDS) || [];
      var rIdx = st.roundIndex != null ? (st.roundIndex | 0) : selectedStage;
      var rd = rounds[rIdx] || rounds[0];
      $('hudStageTitle').textContent = (rIdx + 1) + '/' + (rounds.length || 5) + ' · ' + (st.stageLabel || (rd ? rd.stageLabel : 'ثمن النهائي'));
      $('hudCupScore').textContent = Kit.fmt(st.score | 0);
      $('cupP1Goals').textContent = String(sh.p1Goals | 0);
      $('cupP2Goals').textContent = String(sh.p2Goals | 0);
      $('cupRivalName').textContent = st.teamName || (rd ? rd.teamName : 'المنافس');
      $('cupP1Box').className = 'fifa-side p1-side' + (isStrike ? ' active-side' : '');
      $('cupP2Box').className = 'fifa-side p2-side' + (isKeep ? ' active-side' : '');
      renderKickDots(cupDotEls[0], sh.p1History, isStrike, st.phase === 'aim', 5);
      renderKickDots(cupDotEls[1], sh.p2History, isKeep, st.phase !== 'celebrate' && st.phase !== 'over', 5);

      var roleEl = $('hudRolePill');
      var sdSuffix = sh.suddenDeath ? ' · ⚡ حاسمة!' : '';
      if (isKeep) {
        roleEl.className = 'role-pill keep';
        roleEl.textContent = '🧤 دورك: تصدَّ للكرة!' + sdSuffix;
      } else {
        roleEl.className = 'role-pill strike';
        roleEl.textContent = '⚽ دورك: سدّد!' + sdSuffix;
      }
    } else if (mode === 'endless') {
      var lives = clamp(st.lives | 0, 0, st.maxLives || 3);
      var maxL = st.maxLives || 3;
      var hearts = '';
      for (var l = 0; l < maxL; l++) hearts += l < lives ? '❤️' : '🖤';
      $('hudHearts').textContent = hearts;
      $('hudEndScore').textContent = Kit.fmt(st.score | 0);
      var skey = String(st.streak | 0);
      if (skey !== lastStreakKey) {
        lastStreakKey = skey;
        var sb = $('hudStreakBadge');
        sb.className = 'streak-pill' + ((st.streak | 0) >= 3 ? ' fire' : '');
        sb.innerHTML = ((st.streak | 0) >= 3 ? '🔥 سلسلة ' : '⚡ سلسلة ') + '<b dir="ltr">' + (st.streak | 0) + '</b>';
      }
      var endRole = $('hudEndRole');
      if (isKeep) {
        endRole.className = 'role-pill keep';
        endRole.textContent = '🧤 دورك: تصدَّ للكرة!';
      } else {
        endRole.className = 'role-pill strike';
        endRole.textContent = '⚽ دورك: سدّد!';
      }
    } else if (mode === 'duo' && st.duo) {
      var shooter = st.duo.shooter | 0;
      var maxDuoDots = sh.maxRegulation || 3;
      $('duoP1Goals').textContent = String(sh.p1Goals | 0);
      $('duoP2Goals').textContent = String(sh.p2Goals | 0);
      $('duoP1Box').className = 'fifa-side p1-side' + (shooter === 0 ? ' active-side' : '');
      $('duoP2Box').className = 'fifa-side p2-side' + (shooter === 1 ? ' active-side' : '');
      renderKickDots(duoDotEls[0], sh.p1History, shooter === 0, st.phase === 'aim', maxDuoDots);
      renderKickDots(duoDotEls[1], sh.p2History, shooter === 1, st.phase === 'aim', maxDuoDots);
      var sPlayer = shooter + 1;
      var kPlayer = 2 - shooter;
      var sd = sh.suddenDeath ? ' · ⚡ حاسمة!' : '';
      $('duoBanner').textContent = 'اللاعب ' + sPlayer + ' يسدّد ⚽ · اللاعب ' + kPlayer + ' يحرس 🧤' + sd;
    }

    // Bottom Contextual Bars
    var inPlay = screen === 'play';
    var showStrikeBar = inPlay && mode !== 'duo' && isStrike && st.phase === 'aim';
    var showKeepBar = inPlay && mode !== 'duo' && isKeep &&
      (st.phase === 'ready' || st.phase === 'telegraph' || st.phase === 'runup' || st.phase === 'flight');
    var showDuoBar = inPlay && mode === 'duo' && (st.phase === 'aim' || st.phase === 'runup' || st.phase === 'flight') && !!st.duo;

    if (shotBarEl) {
      shotBarEl.hidden = !showStrikeBar;
      if (showStrikeBar) {
        var curStyle = (st.aim && st.aim.style) || aimCtrl.style;
        var superReady = (st.superMeter || 0) >= 100;
        if (btnPanenkaEl) btnPanenkaEl.setAttribute('aria-pressed', curStyle === 'panenka' ? 'true' : 'false');
        if (btnSuperEl) {
          btnSuperEl.disabled = !superReady;
          btnSuperEl.className = 'style-btn super-btn' + (superReady ? ' ready' : '');
          btnSuperEl.setAttribute('aria-pressed', curStyle === 'super' ? 'true' : 'false');
        }
      }
    }

    if (keepBarEl) keepBarEl.hidden = !showKeepBar;

    if (duoPickBarEl) {
      duoPickBarEl.hidden = !showDuoBar;
      if (showDuoBar && st.duo) {
        var p1IsShooter = (st.duo.shooter | 0) === 0;
        var dKey = (p1IsShooter ? '1' : '2') + ':' + (st.phase === 'aim' ? 'a' : 'f');
        if (dKey !== lastDuoStatusKey) {
          lastDuoStatusKey = dKey;
          if (duoP1StatusEl) {
            duoP1StatusEl.className = 'duo-status' + (p1IsShooter ? ' locked' : '');
            duoP1StatusEl.innerHTML = p1IsShooter
              ? '⚽ اللاعب 1 يسدّد: الفأرة / <span dir="ltr"><span class="sg-key">مسافة</span></span>'
              : '🧤 اللاعب 1 يقفز: <span dir="ltr"><span class="sg-key">A</span><span class="sg-key">W</span><span class="sg-key">D</span></span>';
          }
          if (duoP2StatusEl) {
            duoP2StatusEl.className = 'duo-status' + (!p1IsShooter ? ' locked' : '');
            duoP2StatusEl.innerHTML = p1IsShooter
              ? '🧤 اللاعب 2 يقفز: <span dir="ltr"><span class="sg-key">←</span><span class="sg-key">↑</span><span class="sg-key">→</span></span>'
              : '⚽ اللاعب 2 يسدّد: الفأرة / <span dir="ltr"><span class="sg-key">مسافة</span></span>';
          }
        }
        if (duoTimerPillEl) duoTimerPillEl.hidden = true;
      }
    }

    // Dynamic Ghost Coach hint for first-time players
    if (ghostCoachEl && !save.tutDone && inPlay && mode !== 'duo') {
      var coachMode = isKeep ? 'keep' : 'strike';
      if (coachMode !== lastCoachMode) {
        lastCoachMode = coachMode;
        if (ghostCoachTextEl) {
          ghostCoachTextEl.innerHTML = isKeep
            ? '<b>حرّك القفازات بالفأرة</b> واضغط <span dir="ltr"><span class="sg-key">مسافة</span></span> للالتقاط الذهبي! 🧤'
            : '<b>صوّب بالفأرة</b> واضغط <span dir="ltr"><span class="sg-key">مسافة</span></span> عند الدائرة الخضراء للتسديد! ⚽';
        }
      }
    }
  }

  /* --------------------------------------------------------------- Main Update & Render Loop */
  var uiRenderState = {
    attract: true,
    paused: false,
    reducedMotion: false,
    screen: 'title',
    gloveSkin: save.equippedGlove
  };

  function update(dt) {
    if (resultGuard > 0) resultGuard = Math.max(0, resultGuard - dt);

    if (screen === 'title' || screen === 'shop') {
      if (attractSim) {
        attractSim.step(dt);
        attractSim.drainEvents();
      }
      dirty = true;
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

    sim.step(dt);
    var evs = sim.drainEvents();
    if (evs && evs.length) processSimEvents(evs);

    if (screen === 'play' && sim) {
      var stAfter = sim.getState();
      if (stAfter.phase !== 'aim' && stAfter.phase !== 'duoPick') {
        Kit.stats.busy();
      }
      if (stAfter.phase === 'over' && roundOpen) {
        onRoundEnd({
          type: 'roundEnd',
          outcome: stAfter.mode === 'cup' && stAfter.shootout && stAfter.shootout.winner === 0 ? 'win' : (stAfter.mode === 'cup' ? 'lose' : 'end'),
          score: stAfter.score | 0,
          stars: stAfter.stars | 0,
          coinsEarned: stAfter.coinsCollected | 0
        });
      } else {
        updateHUD(stAfter);
      }
    }

    dirty = true;
    Kit.keys.endFrame();
  }

  function render() {
    if (!view) return;
    if ((screen === 'pause' || screen === 'result') && !dirty) return;

    var activeSim = (screen === 'title' || screen === 'shop') ? attractSim : (sim || attractSim);
    if (!activeSim) return;

    var st = activeSim.getState();
    uiRenderState.attract = screen === 'title' || screen === 'shop';
    uiRenderState.paused = screen === 'pause';
    uiRenderState.reducedMotion = Kit.motion.reduced();
    uiRenderState.screen = screen;
    uiRenderState.gloveSkin = save.equippedGlove;

    view.render(st, uiRenderState, 1 / 60);

    if (screen === 'pause' || screen === 'result') {
      dirty = false;
    }
  }

  /* --------------------------------------------------------------- Input & DOM Listeners */
  window.addEventListener('keydown', function (e) {
    var code = e.code;
    var isGameKey = Kit.isGameKeyEvent(e);

    // Allow P / R shortcuts on Pause / Result dialogs even when a modal button has focus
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

    if (screen === 'play' && sim) {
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

      if (e.repeat) return;
      var st = sim.getState();

      // 2P Turn-Based Mode (aim + live keeper dive during runup/flight)
      if (st.mode === 'duo' && (st.phase === 'aim' || st.phase === 'runup' || st.phase === 'flight')) {
        if (handleDuoKey(code, st)) e.preventDefault();
        return;
      }

      // 1P Striker Controls
      if (st.turnRole === 'strike' && st.phase === 'aim') {
        var col = aimCtrl.zone % 3;
        var row = aimCtrl.zone < 3 ? 0 : 1;
        if (code === 'ArrowLeft' || code === 'KeyA') {
          e.preventDefault();
          playerActions++;
          setStrikeZone(row * 3 + Math.max(0, col - 1));
          return;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
          e.preventDefault();
          playerActions++;
          setStrikeZone(row * 3 + Math.min(2, col + 1));
          return;
        }
        if (code === 'ArrowUp' || code === 'KeyW') {
          e.preventDefault();
          playerActions++;
          setStrikeZone(col);
          return;
        }
        if (code === 'ArrowDown' || code === 'KeyS') {
          e.preventDefault();
          playerActions++;
          setStrikeZone(3 + col);
          return;
        }
        if (code === 'KeyC') {
          e.preventDefault();
          togglePanenka();
          return;
        }
        if (code === 'KeyF' || code === 'ShiftLeft' || code === 'ShiftRight') {
          e.preventDefault();
          toggleSuper();
          return;
        }
        if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
          e.preventDefault();
          playerActions++;
          beginCharge('kb', code, -1);
          return;
        }
      }

      // 1P Goalkeeper Controls
      if (st.turnRole === 'keep' && (st.phase === 'ready' || st.phase === 'telegraph' || st.phase === 'runup' || st.phase === 'flight')) {
        var kCol = gloveCtrl.zone % 3;
        var kRow = gloveCtrl.zone < 3 ? 0 : 1;
        if (code === 'ArrowLeft' || code === 'KeyA') {
          e.preventDefault();
          playerActions++;
          setKeeperZone(kRow * 3 + Math.max(0, kCol - 1));
          return;
        }
        if (code === 'ArrowRight' || code === 'KeyD') {
          e.preventDefault();
          playerActions++;
          setKeeperZone(kRow * 3 + Math.min(2, kCol + 1));
          return;
        }
        if (code === 'ArrowUp' || code === 'KeyW') {
          e.preventDefault();
          playerActions++;
          setKeeperZone(kCol);
          return;
        }
        if (code === 'ArrowDown' || code === 'KeyS') {
          e.preventDefault();
          playerActions++;
          setKeeperZone(3 + kCol);
          return;
        }
        if (code === 'Space' || code === 'Enter' || code === 'NumpadEnter') {
          e.preventDefault();
          triggerParry();
          return;
        }
      }
    }
  });

  window.addEventListener('keyup', function (e) {
    if (screen !== 'play' || !chargeState.active || chargeState.source !== 'kb') return;
    if (e.code === chargeState.key) {
      releaseChargeAndStrike();
    }
  });

  // Mouse & Touch Controls on Canvas
  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || !sim || !view || !view.screenToGoal) return;
    var st = sim.getState();
    var pt = view.screenToGoal(e.clientX, e.clientY);
    if (!pt) return;

    if ((st.turnRole === 'strike' || st.turnRole === 'duo') && st.phase === 'aim') {
      aimCtrl.gx = pt.gx;
      aimCtrl.gy = pt.gy;
      aimCtrl.zone = pt.zone != null ? pt.zone : (E && E.coordToZone ? E.coordToZone(pt.gx, pt.gy) : aimCtrl.zone);
      sim.setAim({ gx: aimCtrl.gx, gy: aimCtrl.gy, zone: aimCtrl.zone, style: aimCtrl.style, charging: aimCtrl.charging });
    } else if (st.turnRole === 'keep' && (st.phase === 'ready' || st.phase === 'telegraph' || st.phase === 'runup' || st.phase === 'flight')) {
      gloveCtrl.gx = pt.gx;
      gloveCtrl.gy = pt.gy;
      gloveCtrl.zone = pt.zone != null ? pt.zone : (E && E.coordToZone ? E.coordToZone(pt.gx, pt.gy) : gloveCtrl.zone);
      sim.setGloves({ gx: gloveCtrl.gx, gy: gloveCtrl.gy, zone: gloveCtrl.zone });
    }
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !sim) return;
    focusCanvas();
    var st = sim.getState();

    // Right-click toggles Panenka chip during strike/duo aim!
    if (e.button === 2) {
      if ((st.turnRole === 'strike' || st.turnRole === 'duo') && st.phase === 'aim') {
        e.preventDefault();
        togglePanenka();
      }
      return;
    }

    var pt = (view && view.screenToGoal) ? view.screenToGoal(e.clientX, e.clientY) : null;

    if ((st.turnRole === 'strike' || st.turnRole === 'duo') && st.phase === 'aim') {
      playerActions++;
      if (pt) {
        aimCtrl.gx = pt.gx;
        aimCtrl.gy = pt.gy;
        aimCtrl.zone = pt.zone != null ? pt.zone : (E && E.coordToZone ? E.coordToZone(pt.gx, pt.gy) : aimCtrl.zone);
      }
      beginCharge('ptr', '', e.pointerId);
      try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    } else if (st.turnRole === 'keep' && (st.phase === 'ready' || st.phase === 'telegraph' || st.phase === 'runup' || st.phase === 'flight')) {
      if (pt) {
        gloveCtrl.gx = pt.gx;
        gloveCtrl.gy = pt.gy;
        gloveCtrl.zone = pt.zone != null ? pt.zone : (E && E.coordToZone ? E.coordToZone(pt.gx, pt.gy) : gloveCtrl.zone);
        sim.setGloves({ gx: gloveCtrl.gx, gy: gloveCtrl.gy, zone: gloveCtrl.zone });
      }
      triggerParry();
    }
  });

  window.addEventListener('pointerup', function (e) {
    if (!chargeState.active || chargeState.source !== 'ptr' || e.pointerId !== chargeState.pointerId) return;
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    releaseChargeAndStrike();
  });

  window.addEventListener('pointercancel', function () {
    resetHeldInputs();
  });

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
    var maxIdx = ((E && E.ROUNDS) ? E.ROUNDS.length : 5) - 1;
    if (selectedStage < Math.min(maxIdx, save.unlocked)) {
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
  $('btnPanenka').addEventListener('click', function () {
    togglePanenka();
    focusCanvas();
  });
  $('btnSuper').addEventListener('click', function () {
    toggleSuper();
    focusCanvas();
  });
  $('btnParry').addEventListener('click', function () {
    triggerParry();
    focusCanvas();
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
    var maxIdx = ((E && E.ROUNDS) ? E.ROUNDS.length : 5) - 1;
    selectedStage = Math.min(maxIdx, selectedStage + 1);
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
    if (view && view.dispose) view.dispose();
  });

  /* --------------------------------------------------------------- Test & Scenario Handle */
  function readTestState() {
    var st = (sim && (screen === 'play' || screen === 'pause' || screen === 'result'))
      ? sim.getState()
      : (attractSim ? attractSim.getState() : null);
    var isCharging = !!(aimCtrl.charging || (st && st.aim && st.aim.charging));
    return {
      screen: screen,
      mode: st ? st.mode : currentMode,
      id: currentRoundId,
      time: st ? Math.round((st.time || 0) * 1000) / 1000 : 0,
      turnRole: st ? st.turnRole : 'strike',
      phase: st ? st.phase : 'aim',
      charging: isCharging,
      shots: st ? (st.shots | 0) : 0,
      saves: st ? (st.saves | 0) : 0,
      score: st ? (st.score | 0) : 0,
      actions: playerActions | 0,
      duo: st && st.duo ? {
        shooter: st.duo.shooter | 0,
        keeper: st.duo.keeper | 0,
        keeperLane: st.duo.keeperLane | 0,
        maxRegulation: st.shootout ? (st.shootout.maxRegulation | 0) : 3
      } : null
    };
  }

  window.__game = {
    get state() { return readTestState(); },
    maxReactMs: MAX_REACT_MS,
    startCup: function (idx) { startRound('cup', idx != null ? idx : selectedStage); },
    startEndless: function () { startRound('endless'); },
    startDuo: function () { startRound('duo'); },
    pause: pauseGame,
    resume: resumeGame
  };

  /* --------------------------------------------------------------- Boot */
  initFixedDomPools();
  refreshTitleUI();

  if (!E || !R) {
    setScreen('error');
    Kit.fail('Missing Penalty Cup scripts', 'boot');
    return;
  }

  view = R.create(canvas, { gloveSkin: save.equippedGlove });
  if (!view) {
    setScreen('error');
    Kit.fail('Canvas renderer unavailable', 'boot');
    return;
  }

  if (view.setGloveSkin) view.setGloveSkin(save.equippedGlove);
  initAttract();
  onResize();
  render();

  Kit.loop(update, render, {
    paused: function () { return screen !== 'play'; }
  });
  Kit.ready();
})();

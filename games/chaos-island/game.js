/* Chaos Island (جزيرة الفوضى — Treasure Drop Dash):
 * Zero-title instant tropical island boot (defers Kit.stats.round until first move),
 * 45-second Golden Star & Rainbow Crown scramble with 12s telegraphed disasters,
 * crisp 1P Arrows/WASD or Mouse-follow + Space/Click jump, 1-click 2P Local Duel,
 * Kit.gfx + maxDpr<=1.25 + Kit.webgl.pacer, and Kit.dda bot/telegraph tuning. */
(function () {
  'use strict';

  var E = window.ChaosEngine;
  var A = window.ChaosArt;
  var J = Kit.juice;
  function $(id) { return document.getElementById(id); }

  var canvas = $('scene');
  var body = document.body;

  function svg(inner) { return '<svg viewBox="0 0 64 64" aria-hidden="true">' + inner + '</svg>'; }
  var DISASTER_ICONS = {
    meteor: svg('<path d="M46 10 L28 28 L36 36 L54 18 Z" fill="#ff9d2e"/><circle cx="24" cy="40" r="15" fill="#ff4824" stroke="#231c3d" stroke-width="4"/><circle cx="20" cy="36" r="5" fill="#ffe14d"/><ellipse cx="32" cy="57" rx="20" ry="4" fill="none" stroke="#ff3824" stroke-width="3"/>'),
    flood: svg('<path d="M4 38 Q16 26 28 38 T52 38 L60 34 V60 H4 Z" fill="#ff5a1f" stroke="#231c3d" stroke-width="4"/><path d="M32 24 V8 M22 16 L32 6 L42 16" fill="none" stroke="#22c860" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>'),
    wind: svg('<ellipse cx="32" cy="14" rx="22" ry="7" fill="#7ae4ff" stroke="#231c3d" stroke-width="4"/><ellipse cx="34" cy="26" rx="16" ry="5" fill="#b8f3ff" stroke="#231c3d" stroke-width="4"/><ellipse cx="30" cy="37" rx="11" ry="4" fill="#7ae4ff" stroke="#231c3d" stroke-width="4"/><ellipse cx="33" cy="48" rx="6" ry="3" fill="#b8f3ff" stroke="#231c3d" stroke-width="4"/>'),
    coconuts: svg('<circle cx="34" cy="36" r="19" fill="#8c4e24" stroke="#231c3d" stroke-width="4"/><circle cx="28" cy="30" r="3.5" fill="#3a1f0d"/><circle cx="38" cy="28" r="3.5" fill="#3a1f0d"/><circle cx="34" cy="38" r="3.5" fill="#3a1f0d"/><path d="M6 26 H16 M4 38 H14 M8 50 H18" stroke="#ff5238" stroke-width="4" stroke-linecap="round"/>')
  };
  var HAT_EMOJI = { none: '🚫', leaf: '🌿', shades: '🕶️', pirate: '🏴‍☠️', party: '🎉', viking: '🛡️', dino: '🦖', crown: '👑' };

  /* --------------------------------------------------------------- save & DDA */
  var store = Kit.store('chaos-island');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = E.loadSave(store.get('save', null));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('chaos-island', { id: 'main', target: 0.72, tiers: 5 });

  /* --------------------------------------------------------------- state */
  var mode = 'play';
  var duo = false;
  var matches = 0;
  var world = null;
  var view = null;
  var time = 0, viewTime = 0, dirty = true, snap = true;
  var gfx = typeof Kit.gfx === 'function'
    ? Kit.gfx('chaos-island', { apply: function (light) { if (view) { view.setLight(light); dirty = true; } } })
    : { light: false, set: function () {} };
  var contextLost = false, live = false, failed = false, loop = null;

  var resultData = null, resultT = 0, resultLock = 0, starShown = 0;
  var toastT = 0, lastCueAt = -10, roundOpen = false, pendingRound = false;
  var tutStarted = false, tutDone = false, shopFrom = 'play';

  var prevJump1 = false, prevJump2 = false, prevDown1 = false, prevDown2 = false;
  var mouse = { on: false, normX: 0, lastX: null, moved: 0, jump: false };
  var hudCache = { sec: -1, p1: -1, p2: -1, rival: -1, dis: '', dState: '' };

  function say(txt) { $('live').textContent = txt; }
  function focusCanvas() { try { canvas.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  function resetMouse() { mouse.on = false; mouse.lastX = null; mouse.moved = 0; mouse.jump = false; }

  /* --------------------------------------------------------------- screens */
  var SCREENS = { shop: 'scrShop', pause: 'scrPause', result: 'scrResult' };
  function setMode(next) {
    mode = next;
    body.dataset.mode = next;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== next;
    $('hud').hidden = !(next === 'play' || next === 'pause');
    $('btnPause').hidden = next !== 'play';
    dirty = true;
    if (next === 'play') focusCanvas();
  }

  function refreshDuoUI() {
    var b = $('btnDuo');
    b.setAttribute('aria-pressed', String(duo));
    b.textContent = duo ? '👤 لاعب واحد' : '👥 لاعبان';
    $('btnResDuo').textContent = duo ? '👤 جولة فردية' : '👥 سباق لاعبين';
    $('hintKeys').innerHTML = duo
      ? '1: <span class="sg-key">A</span><span class="sg-key">D</span>+<span class="sg-key">W</span> · 2: <span class="sg-key">←</span><span class="sg-key">→</span>+<span class="sg-key">↑</span>'
      : '<span class="sg-key">←</span><span class="sg-key">→</span> / 🖱️ · <span class="sg-key">مسافة</span> قفز';
  }

  function closeOpenRound() {
    if (roundOpen) { Kit.stats.end('quit'); roundOpen = false; }
    pendingRound = false;
  }

  /* --------------------------------------------------------------- shop */
  var colorTiles = [], hatTiles = [];
  function buildShop() {
    var cg = $('colorGrid'), hg = $('hatGrid');
    E.COLORS.forEach(function (c, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'shop-tile'; b.dataset.kind = 'color'; b.dataset.index = String(i);
      b.innerHTML = '<span class="swatch" style="background:#' + c.hex.toString(16).padStart(6, '0') + '"></span><span class="tile-price"></span>';
      b.addEventListener('click', function () { handleShopClick('color', i); });
      cg.appendChild(b); colorTiles.push(b);
    });
    E.HATS.forEach(function (h, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'shop-tile'; b.dataset.kind = 'hat'; b.dataset.index = String(i);
      b.innerHTML = '<span class="hat-ico">' + (HAT_EMOJI[h.id] || '🎩') + '</span><span class="tile-price"></span>';
      b.addEventListener('click', function () { handleShopClick('hat', i); });
      hg.appendChild(b); hatTiles.push(b);
    });
  }
  function refreshShop() {
    $('shopCoins').querySelector('b').textContent = Kit.fmt(save.coins);
    colorTiles.forEach(function (b, i) {
      var own = !!save.ownedColors[i], worn = save.color === i, cost = E.COLORS[i].cost;
      b.classList.toggle('owned', own); b.classList.toggle('worn', worn); b.classList.toggle('poor', !own && save.coins < cost);
      b.setAttribute('aria-pressed', String(worn)); b.setAttribute('aria-label', E.COLORS[i].name + (own ? '' : ' ' + cost));
      b.querySelector('.tile-price').textContent = own ? '✓' : String(cost);
    });
    hatTiles.forEach(function (b, i) {
      var own = !!save.ownedHats[i], worn = save.hat === i, cost = E.HATS[i].cost;
      b.classList.toggle('owned', own); b.classList.toggle('worn', worn); b.classList.toggle('poor', !own && save.coins < cost);
      b.setAttribute('aria-pressed', String(worn)); b.setAttribute('aria-label', E.HATS[i].name + (own ? '' : ' ' + cost));
      b.querySelector('.tile-price').textContent = own ? '✓' : String(cost);
    });
  }
  function openShop(from) {
    shopFrom = from || 'play';
    if (world && world.actors[0]) {
      world.actors[0].zOff = 2.4;
      world.actors[0].x = -3.9;
      world.actors[0].y = E.GROUND_Y;
    }
    refreshShop();
    setMode('shop');
    J.select();
  }
  function closeShop() {
    J.back();
    if (shopFrom === 'result' && resultData) setMode('result');
    else startMatch({ ready: true, quiet: true });
  }
  function handleShopClick(kind, index) {
    var status = E.buyOrEquip(save, kind, index);
    if (status === 'poor' || status === 'invalid') { J.error(); return; }
    persist();
    if (status === 'buy') { J.coin(3); J.levelUp(); } else J.select();
    if (world && world.actors[0]) {
      world.actors[0].colorIndex = save.color;
      world.actors[0].hatIndex = save.hat;
      world.actors[0].vy = 7.5; world.actors[0].squash = 1.3;
    }
    if (view) view.burst(-3.9, 1.6, 2.4, { count: 22, colors: [0xffcf2e, 0xffffff, 0xff5a7a, 0x35e6ff], speed: 5.5, life: 0.75 });
    refreshShop();
  }

  /* --------------------------------------------------------------- gameplay */
  function beginPendingMatch() {
    if (!world || world.phase !== 'ready') return;
    E.launch(world);
    if (pendingRound) {
      pendingRound = false;
      Kit.stats.round(duo ? 'duo' : 'scramble');
      roundOpen = true;
      if (!tutStarted && !duo) { tutStarted = true; Kit.stats.tutorial('start'); }
    }
    $('ghostHint').hidden = true;
    J.whoosh(0.5);
  }

  function startMatch(opts) {
    opts = opts || {};
    closeOpenRound();
    matches += 1;
    var waitReady = !!(opts.boot || opts.ready);
    var tier = duo ? 2 : dda.tier;
    var level = duo ? 0.35 : dda.level;
    var seed = ((Date.now() ^ (matches * 2654435761)) >>> 0) || 1337;

    world = E.create({
      seed: seed, duo: duo, ready: waitReady,
      tier: tier, level: level, p1Color: save.color, p1Hat: save.hat
    });

    resultData = null; toastT = 0; lastCueAt = -10;
    prevJump1 = prevJump2 = prevDown1 = prevDown2 = false;
    resetMouse();
    hudCache = { sec: -1, p1: -1, p2: -1, rival: -1, dis: '', dState: '' };
    $('roundToast').hidden = true;
    $('disasterCard').hidden = true;
    $('disasterPill').hidden = true;
    $('ghostHint').hidden = !waitReady;
    Kit.keys.reset();

    if (waitReady) {
      pendingRound = true; roundOpen = false;
    } else {
      pendingRound = false;
      Kit.stats.round(duo ? 'duo' : 'scramble');
      roundOpen = true;
      if (!tutStarted && !duo) { tutStarted = true; Kit.stats.tutorial('start'); }
    }
    refreshDuoUI();
    updateHud();
    snap = true;
    setMode('play');
    if (!opts.boot && !opts.quiet) J.whoosh(0.5);
  }

  function showDisasterWarn(disasterId) {
    var d = E.DISASTER_MAP[disasterId] || E.DISASTERS[0];
    $('cardIcon').innerHTML = DISASTER_ICONS[d.id] || '';
    $('cardName').textContent = d.name;
    $('cardHint').textContent = d.hint;
    $('disasterCard').style.borderColor = d.color;
    $('disasterCard').hidden = false;
    $('disasterPill').hidden = true;
    $('pillIcon').innerHTML = DISASTER_ICONS[d.id] || '';
    $('pillName').textContent = d.name;
    Kit.track.cue();
    lastCueAt = time;
    say(d.name + ' — ' + d.hint);
  }

  function showToast(text, good) {
    var el = $('roundToast');
    el.textContent = text;
    el.style.background = good ? 'linear-gradient(180deg, #ffcf2e, #ff9924)' : 'linear-gradient(180deg, #ff5ca8, #ffcf2e)';
    el.hidden = false;
    toastT = 1.6;
  }

  function updateHud() {
    if (!world) return;
    var p1 = world.actors[0];
    var p2 = world.duo ? world.actors[1] : null;
    var sec = Math.ceil(world.timeLeft);
    if (hudCache.sec !== sec) {
      hudCache.sec = sec;
      $('hudTime').querySelector('b').textContent = String(sec);
      $('hudTime').classList.toggle('fever', world.fever && world.phase === 'scramble');
    }
    if (hudCache.p1 !== p1.stars) { hudCache.p1 = p1.stars; $('hudP1Stars').textContent = Kit.fmt(p1.stars); }
    $('hudP2').hidden = !p2;
    $('hudRival').hidden = !!p2;
    if (p2) {
      if (hudCache.p2 !== p2.stars) { hudCache.p2 = p2.stars; $('hudP2Stars').textContent = Kit.fmt(p2.stars); }
    } else {
      var topBot = 0;
      for (var i = 1; i < world.actors.length; i++) if (world.actors[i].stars > topBot) topBot = world.actors[i].stars;
      if (hudCache.rival !== topBot) { hudCache.rival = topBot; $('hudRivalStars').textContent = Kit.fmt(topBot); }
    }
    if (world.disasterState === 'warn') {
      $('disasterCard').hidden = false; $('disasterPill').hidden = true;
    } else if (world.disasterState === 'active') {
      $('disasterCard').hidden = true; $('disasterPill').hidden = false;
      var rem = Math.max(0, Math.min(1, 1 - world.disasterT / E.DISASTER_DUR));
      $('pillFill').style.width = (rem * 100).toFixed(1) + '%';
    } else {
      $('disasterCard').hidden = true; $('disasterPill').hidden = true;
    }
  }

  function pauseGame(own) {
    if (mode !== 'play') return;
    Kit.keys.reset(); resetMouse();
    prevJump1 = prevJump2 = prevDown1 = prevDown2 = false;
    setMode('pause');
    if (own) J.back();
  }
  function resumeGame() {
    if (mode !== 'pause') return;
    Kit.keys.reset(); resetMouse();
    prevJump1 = prevJump2 = prevDown1 = prevDown2 = false;
    setMode('play');
    J.select();
  }

  /* --------------------------------------------------------------- finish & result */
  function handleMatchEnd(res) {
    resultData = res; resultT = 0; resultLock = 0.45; starShown = 0;
    var isNewBest = false;
    if (res.humanMoved) {
      save.coins += res.coins;
      if (res.score > save.bestScore) { save.bestScore = res.score; isNewBest = true; }
      if (res.stars > save.bestStars) save.bestStars = res.stars;
      if (res.won) save.wins += 1;
      persist();
    }
    if (roundOpen) {
      if (res.duo) Kit.stats.end('end');
      else Kit.stats.end(res.won ? 'win' : 'lose', res.stars);
      roundOpen = false;
    }
    if (!res.duo) dda.result(res.ddaOutcome);

    $('resNewBest').hidden = !isNewBest;
    if (res.duo) {
      $('resTitle').textContent = res.winner === 'p1' ? 'فاز اللاعب 1! 🏆' : res.winner === 'p2' ? 'فاز اللاعب 2! 🏆' : 'تعادل رائع! 🤝';
      $('resSub').textContent = 'اللاعب 1: ' + res.p1Stars + ' ⭐ · اللاعب 2: ' + res.p2Stars + ' ⭐';
      $('resOppLbl').textContent = 'اللاعب 2';
      $('resOpp').textContent = Kit.fmt(res.p2Stars);
    } else if (!res.humanMoved) {
      $('resTitle').textContent = 'تحرّك لتجمع النجوم!';
      $('resSub').textContent = 'استخدم الأسهم أو الفأرة والمسافة للقفز';
      $('resOppLbl').textContent = 'أفضل منافس';
      $('resOpp').textContent = Kit.fmt(res.topBotStars);
    } else {
      $('resTitle').textContent = res.rank === 1 ? 'ملك الكنوز! 👑' : res.won ? 'جمع رائع! ⭐' : 'حاول مجددًا!';
      $('resSub').textContent = res.rank === 1 ? 'المركز الأول على الجزيرة!' : 'المركز ' + res.rank + ' — اجمع التيجان للفوز!';
      $('resOppLbl').textContent = 'أفضل منافس';
      $('resOpp').textContent = Kit.fmt(res.topBotStars);
    }
    $('resP1').textContent = Kit.fmt(res.p1Stars);
    $('resCoins').textContent = '+' + Kit.fmt(res.coins);

    var starEls = $('resStars').querySelectorAll('.star');
    for (var i = 0; i < starEls.length; i++) starEls[i].classList.remove('on');
    $('resStars').hidden = res.duo;

    setMode('result');
    if (res.won || res.duo) {
      J.levelUp();
      if (view) view.burst(0, 4.5, 0, { count: 40, colors: [0xffcf2e, 0x32d972, 0xff5a7a, 0x35e6ff], speed: 9.5, up: 7, life: 1.2, size: 0.32 });
    } else J.fail();
    say($('resTitle').textContent);
  }

  /* --------------------------------------------------------------- inputs & events */
  function readHumanInputs() {
    var K = Kit.keys;
    if (!duo) {
      var left = K.anyDown(['ArrowLeft', 'KeyA']);
      var right = K.anyDown(['ArrowRight', 'KeyD']);
      var kbX = (right ? 1 : 0) - (left ? 1 : 0);
      if (kbX !== 0) { mouse.on = false; mouse.moved = 0; }
      var mx = kbX;
      if (kbX === 0 && mouse.on && world && world.actors[0]) {
        var targetX = mouse.normX * 9.2;
        var diff = targetX - world.actors[0].x;
        mx = Math.abs(diff) < 0.35 ? 0 : Math.max(-1, Math.min(1, diff * 0.85));
      }
      var jDown = K.anyDown(['ArrowUp', 'KeyW', 'Space']) || mouse.jump;
      var jPress = K.anyPressed(['ArrowUp', 'KeyW', 'Space']) || (jDown && !prevJump1) || mouse.jump;
      mouse.jump = false;
      var dDown = K.anyDown(['ArrowDown', 'KeyS']);
      var dPress = K.anyPressed(['ArrowDown', 'KeyS']) || (dDown && !prevDown1);
      prevJump1 = jDown; prevDown1 = dDown;
      if (world && world.phase === 'ready' && (kbX !== 0 || jPress || dPress)) beginPendingMatch();
      return [{ moveX: mx, jumpPressed: jPress, jumpDown: jDown, downPressed: dPress }];
    }
    var p1L = K.down('KeyA'), p1R = K.down('KeyD');
    var p1J = K.anyDown(['KeyW', 'Space']);
    var p1JP = K.anyPressed(['KeyW', 'Space']) || (p1J && !prevJump1);
    var p1D = K.down('KeyS'), p1DP = K.pressed('KeyS') || (p1D && !prevDown1);
    prevJump1 = p1J; prevDown1 = p1D;

    var p2L = K.down('ArrowLeft'), p2R = K.down('ArrowRight');
    var p2J = K.down('ArrowUp'), p2JP = K.pressed('ArrowUp') || (p2J && !prevJump2);
    var p2D = K.down('ArrowDown'), p2DP = K.pressed('ArrowDown') || (p2D && !prevDown2);
    prevJump2 = p2J; prevDown2 = p2D;

    var m1 = (p1R ? 1 : 0) - (p1L ? 1 : 0), m2 = (p2R ? 1 : 0) - (p2L ? 1 : 0);
    if (world && world.phase === 'ready' && (m1 !== 0 || m2 !== 0 || p1JP || p2JP)) beginPendingMatch();
    return [
      { moveX: m1, jumpPressed: p1JP, jumpDown: p1J, downPressed: p1DP },
      { moveX: m2, jumpPressed: p2JP, jumpDown: p2J, downPressed: p2DP }
    ];
  }

  function completeTut() {
    if (tutStarted && !tutDone) { tutDone = true; save.coachDone = true; Kit.stats.tutorial('done'); persist(); }
  }

  function handleEngineEvents(events) {
    if (!events || !events.length) return;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      if (ev.type === 'jump' && ev.isHuman) {
        J.jump(0.65);
        if (view) view.burst(ev.x, ev.y + 0.1, 0, { count: 6, colors: [0xffffff, 0xe8f4ff], speed: 2.6, up: 1.5, life: 0.35, size: 0.16 });
      } else if (ev.type === 'land' && ev.isHuman) {
        J.land(0.32);
      } else if (ev.type === 'bounce') {
        if (ev.isHuman) J.jump(1.0);
        if (view) view.burst(ev.x, ev.y + 0.6, 0, { count: 14, colors: [0xffe45c, 0xff4968, 0xffffff], speed: 5.0, up: 5.5, life: 0.5, size: 0.2 });
      } else if (ev.type === 'coin' && ev.isHuman) {
        J.coin(Math.min(5, ev.combo || 1));
        Kit.track.hit(); completeTut();
        if (view) view.burst(ev.x, ev.y, 0, { count: 12, colors: [0xffd22e, 0xfff3a0, 0xffffff], speed: 4.5, up: 3.8, life: 0.48, size: 0.2 });
      } else if (ev.type === 'crown' && ev.isHuman) {
        J.levelUp(); J.coin(5);
        Kit.track.hit(); completeTut();
        showToast('👑 تاج قوس قزح +5 ⭐!', true);
        if (view) { view.shake(0.5); view.burst(ev.x, ev.y, 0, { count: 28, colors: [0xff5ca8, 0xffcf2e, 0x35e6ff, 0x32d972, 0xffffff], speed: 6.5, up: 5.5, life: 0.8, size: 0.24 }); }
      } else if (ev.type === 'crownDrop') {
        J.chime(2);
        showToast('👑 سقط تاج ذهبي! +5 ⭐', true);
      } else if (ev.type === 'fever') {
        J.chime(3);
        showToast('🔥 آخر 10 ثوانٍ — مطر الكنوز!', false);
      } else if (ev.type === 'bump' && ev.human) {
        J.pop(0.55);
        if (view) view.burst(ev.x, ev.y, 0, { count: 8, colors: [0xffffff, 0xffe45c], speed: 3.8, up: 2.5, life: 0.38, size: 0.17 });
      } else if (ev.type === 'hit') {
        if (ev.isHuman) { J.impact(0.75); Kit.track.miss(); if (view) view.shake(0.8); }
        if (view) view.burst(ev.x, ev.y + 0.6, 0, { count: 16, colors: [0xff4b4b, 0xffcf2e, 0xffffff], speed: 6.0, up: 5.0, life: 0.55, size: 0.22 });
      } else if (ev.type === 'telegraph') {
        if (time - lastCueAt > 2.2) { Kit.track.cue(); lastCueAt = time; }
      } else if (ev.type === 'impact' && ev.kind === 'meteor') {
        J.impact(0.45);
        if (view) { view.shake(0.45); view.burst(ev.x, ev.y + 0.3, 0, { count: 14, colors: [0xff5224, 0xffae24, 0xffe866], speed: 6.0, up: 5.5, life: 0.55, size: 0.24 }); }
      } else if (ev.type === 'disasterWarn') {
        showDisasterWarn(ev.disaster);
        J.countdown(3);
      } else if (ev.type === 'disasterStart') {
        J.whoosh(0.7);
      } else if (ev.type === 'matchEnd') {
        handleMatchEnd(ev.result);
      }
    }
  }

  /* --------------------------------------------------------------- loop */
  function handleMenuKeys() {
    var K = Kit.keys;
    if (mode === 'play') {
      if (K.anyPressed(['KeyP', 'Escape'])) pauseGame(true);
    } else if (mode === 'pause') {
      if (K.anyPressed(['KeyP', 'Escape'])) resumeGame();
      else if (K.pressed('KeyR')) startMatch();
    } else if (mode === 'shop') {
      if (K.pressed('Escape')) closeShop();
    } else if (mode === 'result' && resultLock <= 0) {
      if (K.anyPressed(['Enter', 'Space', 'KeyR'])) startMatch();
    }
  }

  function update(dt) {
    if (mode !== 'pause') time += dt;
    handleMenuKeys();

    if (mode === 'play' && world) {
      var inputs = readHumanInputs();
      var evs = E.step(world, dt, inputs);
      handleEngineEvents(evs);
      if (mode === 'play') {
        updateHud();
        if (world.phase === 'scramble') Kit.stats.busy();
      }
    } else if (mode === 'shop' && world && world.actors[0]) {
      var a0 = world.actors[0];
      if (a0.y > E.GROUND_Y || a0.vy !== 0) {
        a0.vy -= 28 * dt; a0.y += a0.vy * dt;
        if (a0.y <= E.GROUND_Y) { a0.y = E.GROUND_Y; a0.vy = 0; a0.squash = 0.82; }
      }
      a0.squash += (1 - a0.squash) * Math.min(1, dt * 12);
    } else if (mode === 'result' && resultData) {
      resultT += dt;
      if (resultLock > 0) resultLock -= dt;
      if (!resultData.duo && starShown < resultData.stars && resultT >= 0.28 + starShown * 0.28) {
        starShown++;
        var el = $('resStars').querySelector('[data-i="' + starShown + '"]');
        if (el) el.classList.add('on');
        J.star(starShown);
      }
    }
    if (toastT > 0 && mode !== 'pause') {
      toastT -= dt;
      if (toastT <= 0) $('roundToast').hidden = true;
    }
    if (mode !== 'pause') dirty = true;
    Kit.keys.endFrame();
  }

  function render() {
    if (!view || contextLost || (!dirty && mode === 'pause')) return;
    var now = performance.now();
    var activePlay = mode === 'play' && world && world.phase === 'scramble';
    if (!view.mayDraw(now, activePlay)) return;
    if (mode !== 'pause' || snap) {
      var dt = Math.max(0, Math.min(0.1, time - viewTime));
      viewTime = time;
      view.sync(world, { dt: dt, t: time, mode: mode, snap: snap });
      snap = false;
    }
    view.render();
    dirty = false;
  }

  function layout() { if (view) view.resize(window.innerWidth, window.innerHeight); dirty = true; }

  /* --------------------------------------------------------------- pointer & buttons */
  canvas.addEventListener('pointermove', function (e) {
    if (mode !== 'play' || !world || duo) return;
    var rect = canvas.getBoundingClientRect();
    var lx = e.clientX - rect.left, ly = e.clientY - rect.top;
    if (pendingRound && lx < 24 && ly < 24 && mouse.moved === 0) return;
    if (mouse.lastX != null) mouse.moved += Math.abs(lx - mouse.lastX);
    mouse.lastX = lx;
    mouse.normX = Math.max(-1, Math.min(1, (lx / Math.max(1, rect.width) - 0.5) * 2.1));
    if (mouse.moved > 14) {
      mouse.on = true;
      if (world.phase === 'ready') beginPendingMatch();
    }
  });
  canvas.addEventListener('pointerdown', function (e) {
    focusCanvas();
    if (mode !== 'play' || !world || duo || e.button !== 0) return;
    var rect = canvas.getBoundingClientRect();
    var lx = e.clientX - rect.left, ly = e.clientY - rect.top;
    if (pendingRound && lx < 24 && ly < 24) return;
    mouse.normX = Math.max(-1, Math.min(1, (lx / Math.max(1, rect.width) - 0.5) * 2.1));
    mouse.on = true;
    if (world.phase === 'ready') beginPendingMatch();
    mouse.jump = true;
  });

  function bindButtons() {
    $('btnDuo').addEventListener('click', function (e) {
      e.stopPropagation(); duo = !duo; J.toggle(duo);
      startMatch({ ready: true, quiet: true });
      if (e.detail > 0) e.currentTarget.blur();
    });
    $('btnShop').addEventListener('click', function (e) { e.stopPropagation(); openShop('play'); });
    $('btnPauseShop').addEventListener('click', function () { openShop('play'); });
    $('btnShopBack').addEventListener('click', closeShop);
    $('btnPause').addEventListener('click', function (e) { e.stopPropagation(); pauseGame(true); });
    $('btnResume').addEventListener('click', resumeGame);
    $('btnRestart').addEventListener('click', function () { J.select(); startMatch(); });
    $('btnAgain').addEventListener('click', function () { J.select(); startMatch(); });
    $('btnResDuo').addEventListener('click', function () { duo = !duo; J.toggle(duo); startMatch(); });
    $('btnResShop').addEventListener('click', function () { openShop('result'); });
  }

  /* --------------------------------------------------------------- boot */
  function fail(err) {
    if (failed) return;
    failed = true; live = false;
    if (loop) loop.stop();
    for (var k in SCREENS) $(SCREENS[k]).hidden = true;
    $('hud').hidden = true; $('scrError').hidden = false;
    body.dataset.mode = 'error';
    Kit.fail(err, 'webgl');
  }

  function goLive() {
    if (failed) return;
    window.__game = {
      get mode() { return mode; },
      get matches() { return matches; },
      get duo() { return duo; },
      get pendingRound() { return pendingRound; },
      get world() { return world; },
      get player() { return world ? world.actors[0] : null; },
      get players() { return world ? world.actors.filter(function (a) { return a.isHuman; }) : []; },
      get save() { return JSON.parse(JSON.stringify(save)); },
      get result() { return resultData; },
      info: function () {
        var p = world ? world.actors[0] : null;
        return {
          mode: mode, matches: matches, duo: duo, pendingRound: pendingRound,
          phase: world ? world.phase : '', timeLeft: world ? world.timeLeft : 0,
          disaster: world ? world.disaster : '', frames: world ? world.frames : 0,
          t: world ? world.t : 0, x: p ? p.x : 0, y: p ? p.y : 0, walk: p ? p.walk : 0,
          stars: p ? p.stars : 0
        };
      },
      perfInfo: function () { return view ? view.perfInfo() : { light: !!gfx.light, maxDpr: 1.25, pixelRatio: 0 }; }
    };
    loop = Kit.loop(update, render);
    live = true;
    Kit.ready();
  }

  Kit.muteButton();
  Kit.lifecycle({
    pause: function () { pauseGame(false); },
    reset: function () { prevJump1 = prevJump2 = prevDown1 = prevDown2 = false; resetMouse(); }
  });
  Kit.motion.onChange(function (r) { if (view) view.calm = r; dirty = true; });
  window.addEventListener('resize', layout);
  window.addEventListener('pageshow', function () { dirty = true; });
  Kit.webgl.watchContext(canvas, {
    notice: 'ctxNotice',
    onLost: function () { contextLost = true; pauseGame(false); },
    onRestored: function () { contextLost = false; snap = true; dirty = true; layout(); }
  });

  try {
    buildShop();
    bindButtons();
    startMatch({ boot: true });

    Kit.webgl.boot(function () {
      view = A.createView(canvas, { gfx: gfx });
      view.calm = Kit.motion.reduced();
      layout();
      view.prepare(function () {
        if (failed) return;
        try {
          view.sync(world, { dt: 0, t: 0, mode: 'play', snap: true });
          view.render();
          view.whenDrawn(goLive, 5000);
        } catch (e) { fail(e); }
      });
    }, { guard: function () { return !failed; }, onError: fail });
  } catch (err) {
    fail(err);
  }
})();

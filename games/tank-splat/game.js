/* Paint Tanks — Mouse-Steer Paint Bumper Tanks (دبابات الألوان).
 * Zero-title live Stage 1 boot, 1-hand Mouse-Steer + Left-Click/Space blast (1P),
 * instant 1-click 2P Local Duel (WASD+Space vs Arrows+Enter), Kit.dda, Kit.stats & Kit.art. */
(function () {
  'use strict';

  var E = window.TS_ENGINE;
  var A = window.TS_ART;
  var J = Kit.juice;
  var W = E.W, H = E.H;
  var AR_RE = /[\u0600-\u06FF]/;
  var FONT = 'Fredoka, sans-serif';

  function $(id) { return document.getElementById(id); }
  function qa(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  /* ------------------------------------------------------------ save & DDA */
  var store = Kit.store('tank-splat');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var dda = Kit.dda('tank-splat', { id: 'main', target: 0.72, tiers: 5 });

  var save = {
    coins: store.get('coins', 0) | 0,
    stars: store.get('stars', [0, 0, 0, 0, 0, 0]),
    hats: store.get('hats', [0]),
    splats: store.get('splats', [0]),
    equip: store.get('equip', [{ hat: 0, splat: 0 }, { hat: 0, splat: 0 }]),
    stats: store.get('stats', { matches: 0, wins: 0, splats: 0 })
  };
  if (!Array.isArray(save.stars) || save.stars.length < E.STAGES.length) {
    var oldStars = Array.isArray(save.stars) ? save.stars : [];
    save.stars = E.STAGES.map(function (_, i) { return oldStars[i] | 0; });
  }
  if (!Array.isArray(save.hats)) save.hats = [0];
  if (!Array.isArray(save.splats)) save.splats = [0];
  if (!Array.isArray(save.equip) || save.equip.length < 2) save.equip = [{ hat: 0, splat: 0 }, { hat: 0, splat: 0 }];

  function persist() {
    // Write items before coins so a partial write failure never deducts coins without saving the item.
    var ok = ['stars', 'hats', 'splats', 'equip', 'stats', 'coins'].every(function (k) { return store.set(k, save[k]); });
    if (ok) saveStatus.saved(); else saveStatus.failed();
    return ok;
  }
  function totalStars() { return save.stars.reduce(function (a, b) { return a + (b | 0); }, 0); }

  /* ------------------------------------------------------------ view & layers */
  var cv = $('cv'), ui = $('ui');
  Kit.art.init({ canvas: cv, mode: '2d', theme: 'day' });
  var frameDirty = true;
  var layers = { k: 1, floor: null, paint: null };

  function makeLayer(k) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k));
    c.height = Math.max(1, Math.round(H * k));
    var g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    return { cv: c, ctx: g };
  }

  var view = Kit.fit(cv, W, H, {
    maxDpr: 1.5,
    onResize: function (v) {
      ui.style.left = cv.style.left;
      ui.style.top = cv.style.top;
      ui.style.transform = 'scale(' + v.scale + ')';
      layers.k = Kit.clamp(v.scale * v.dpr, 0.75, 2);
      rebuildLayers();
      frameDirty = true;
    }
  });
  var ctx = view.ctx;
  Kit.muteButton();

  /* ------------------------------------------------------------ state */
  var screen = 'play'; // play | pause | stages | shop | result
  var eng = null, stageIdx = 0, duoMode = false, realT = 0, resT = 0;
  var shopSlot = 0, shopKind = 'hat', committed = false;
  var tutStart = false, tutDone = false, tutMoved = false, tutFired = false;
  var floorSplats = [], pops = [], confetti = [];
  var fx = Kit.art.fx(220);

  var mouse = { x: W / 2, y: H / 2, active: false, down: false, pressed: false, startX: NaN, startY: NaN };
  var kb1Active = false;

  function readDDA() {
    return {
      botFireInterval: dda.value(2.15, 0.85),
      botAimSpread: dda.value(0.32, 0.06),
      botSpeed: dda.value(0.62, 0.96),
      botDodge: dda.value(0.05, 0.45)
    };
  }

  function rebuildLayers() {
    if (!eng) return;
    var k = layers.k || 1;
    var fl = makeLayer(k), pt = makeLayer(k);
    var th = A.THEMES[eng.themeIdx % A.THEMES.length];
    A.drawToyFloor(fl.ctx, eng.arena, th, A.seedRand(eng.stageIdx * 31 + 19));
    // Re-stamp accumulated floor splats after resize/restore
    for (var i = 0; i < floorSplats.length; i++) {
      var s = floorSplats[i];
      A.drawSplat(pt.ctx, s.x, s.y, s.r, s.col, s.style, A.seedRand(s.seed));
    }
    layers.floor = fl;
    layers.paint = pt;
    frameDirty = true;
  }

  function addFloorSplat(x, y, r, col, style) {
    var rec = { x: x, y: y, r: r, col: col, style: style || 0, seed: ((x * 17 + y * 31 + floorSplats.length * 13) | 0) + 1 };
    floorSplats.push(rec);
    if (floorSplats.length > 140) floorSplats.shift();
    if (layers.paint) {
      var g = layers.paint.ctx;
      g.save();
      A.rr(g, eng.arena.x, eng.arena.y, eng.arena.w, eng.arena.h, 12);
      g.clip();
      A.drawSplat(g, rec.x, rec.y, rec.r, rec.col, rec.style, A.seedRand(rec.seed));
      g.restore();
    }
  }

  function addPop(x, y, txt, col, size) {
    if (pops.length > 18) pops.shift();
    pops.push({ x: x, y: y, text: txt, col: col || '#fff', size: size || 28, t: 0, life: 0.9 });
  }

  function startMatch(opts) {
    opts = opts || {};
    if (eng && eng.roundActive && !eng.over && opts.abortPrev !== false) {
      Kit.stats.end('quit', eng.tanks[0].score);
    }
    if (opts.stageIdx != null) stageIdx = Kit.clamp(opts.stageIdx | 0, 0, E.STAGES.length - 1);
    if (opts.duo != null) duoMode = !!opts.duo;

    floorSplats.length = 0;
    pops.length = 0;
    confetti.length = 0;
    committed = false;
    kb1Active = duoMode;
    resetPointer();

    eng = E.create({
      duo: duoMode,
      stageIdx: stageIdx,
      roundActive: !!opts.activateNow,
      equip: save.equip,
      dda: readDDA(),
      noBots: opts.noBots,
      selfDamage: opts.selfDamage
    });

    if (opts.activateNow) {
      Kit.stats.round(eng.duo ? 'duo' : eng.id);
      if (!tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
    }

    rebuildLayers();
    setScreen('play');
    syncHUD(true);
    focusCanvas();
  }

  function activateRound() {
    if (!eng || eng.roundActive || eng.over) return;
    eng.roundActive = true;
    Kit.stats.round(eng.duo ? 'duo' : eng.id);
    if (!tutStart) { tutStart = true; Kit.stats.tutorial('start'); }
    frameDirty = true;
  }

  function resetPointer() {
    mouse.active = false;
    mouse.down = false;
    mouse.pressed = false;
    mouse.startX = NaN;
    mouse.startY = NaN;
  }

  function focusCanvas() {
    try { cv.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  /* ------------------------------------------------------------ UI & screens */
  function setScreen(name) {
    screen = name;
    frameDirty = true;
    ['stages', 'shop', 'pause', 'result'].forEach(function (k) { $('scr-' + k).hidden = k !== name; });
    $('hud').hidden = name === 'result';
    $('coachBar').hidden = name !== 'play';
    bindCounts();
    if (name === 'stages') buildStagesModal();
    if (name === 'shop') buildShopModal();
  }

  function bindCounts() {
    qa('[data-bind="coins"]').forEach(function (e) { e.textContent = String(save.coins); });
    qa('[data-bind="stars"]').forEach(function (e) { e.textContent = String(totalStars()); });
  }

  var lastScoresKey = '';
  function syncHUD(force) {
    if (!eng) return;
    var key = eng.tanks.map(function (t) { return t.score; }).join(':') + '|' + (eng.duo ? '2' : stageIdx);
    if (!force && key === lastScoresKey) return;
    lastScoresKey = key;
    $('hudStage').textContent = eng.duo ? 'مبارزة لاعبين' : 'المرحلة ' + (stageIdx + 1);
    var b2 = $('btn2p');
    b2.textContent = eng.duo ? '👤 لاعب واحد' : '👥 لاعبان';
    b2.classList.toggle('on', eng.duo);

    var box = $('hudScores'); box.innerHTML = '';
    eng.tanks.forEach(function (t, i) {
      if (i > 0) {
        var vs = document.createElement('span'); vs.className = 'sc-vs'; vs.textContent = '•';
        box.appendChild(vs);
      }
      var chip = document.createElement('div'); chip.className = 'sc-chip';
      var dot = document.createElement('span'); dot.className = 'sc-dot'; dot.style.background = A.PAL[t.slot].main;
      var nm = document.createElement('span'); nm.textContent = t.name;
      var sc = document.createElement('b'); sc.className = 'sc-val'; sc.textContent = t.score + '/' + eng.target;
      chip.appendChild(dot); chip.appendChild(nm); chip.appendChild(sc);
      box.appendChild(chip);
    });

    var cb = $('coachBar');
    if (eng.duo) {
      cb.innerHTML = 'اللاعب 1: <span dir="ltr"><span class="sg-key">WASD</span> + <span class="sg-key">مسافة</span></span> • اللاعب 2: <span dir="ltr"><span class="sg-key">↑←↓→</span> + <span class="sg-key">Enter</span></span>';
      cb.classList.remove('fade');
    } else {
      cb.innerHTML = 'حرّك الفأرة للقيادة والتصويب • <span class="sg-key">انقر</span> أو <span class="sg-key">مسافة</span> لإطلاق الطلاء!';
      cb.classList.toggle('fade', tutDone && eng.t > 4);
    }
  }

  var toastT = 0;
  function toast(msg) {
    var el = $('toast'); el.textContent = msg; el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 1500);
  }

  function buildStagesModal() {
    var grid = $('stagesGrid'); grid.innerHTML = '';
    E.STAGES.forEach(function (st, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'st-card' + (!duoMode && i === stageIdx ? ' cur' : '') + (save.stars[i] > 0 ? ' won' : '');
      var starsStr = '';
      for (var k = 0; k < 3; k++) starsStr += k < (save.stars[i] | 0) ? '⭐' : '☆';
      b.innerHTML = '<div class="st-num">' + (i + 1) + '</div><div class="st-name">' + st.name + '</div><div class="st-bots">ضد: ' +
        st.bots.map(function (bt) { return bt.name; }).join('، ') + '</div><div class="st-stars">' + starsStr + '</div>';
      b.addEventListener('click', function () {
        J.select();
        startMatch({ stageIdx: i, duo: false, activateNow: true });
      });
      grid.appendChild(b);
    });
  }

  function buildShopModal() {
    qa('#slotTabs button').forEach(function (b) { b.classList.toggle('on', +b.getAttribute('data-slot') === shopSlot); });
    qa('#kindTabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-kind') === shopKind); });
    var box = $('itemsGrid'); box.innerHTML = '';
    var list = shopKind === 'hat' ? A.HATS : A.SPLATS;
    var owned = shopKind === 'hat' ? save.hats : save.splats;
    var eq = save.equip[shopSlot][shopKind];
    var pal = A.PAL[shopSlot];

    list.forEach(function (it, i) {
      var crown = shopKind === 'hat' && it.stars > 0;
      var has = owned.indexOf(i) >= 0 || (crown && totalStars() >= it.stars);
      var d = document.createElement('button');
      d.type = 'button';
      d.className = 'item' + (has ? ' owned' : '') + (eq === i ? ' eq' : '');
      d.innerHTML = '<canvas width="192" height="164"></canvas><div class="iname"></div><div class="ibtn"></div>';
      d.querySelector('.iname').textContent = it.name;
      var ib = d.querySelector('.ibtn');
      if (eq === i) ib.textContent = 'مُختار ✓';
      else if (has) ib.textContent = 'اختر';
      else if (crown) ib.textContent = '⭐ ' + totalStars() + '/' + it.stars;
      else ib.textContent = '🪙 ' + it.price;

      var c = d.querySelector('canvas').getContext('2d');
      c.scale(2, 2);
      if (shopKind === 'hat') A.drawTank(c, { x: 48, y: 46, a: -Math.PI / 2, pal: pal, hat: i, t: 0, scale: 1.1 });
      else A.drawSplat(c, 48, 41, 26, pal.paint, i, A.seedRand(11 + i));

      d.addEventListener('click', function () {
        if (has) {
          save.equip[shopSlot][shopKind] = i;
          J.select();
        } else if (crown) {
          J.error(); toast('اجمع ' + it.stars + ' نجمة لفتح التاج!'); return;
        } else if (save.coins >= it.price) {
          save.coins -= it.price;
          (shopKind === 'hat' ? save.hats : save.splats).push(i);
          save.equip[shopSlot][shopKind] = i;
          J.coin(4); toast('اشتريت: ' + it.name + '!');
        } else {
          J.error(); toast('تحتاج ' + (it.price - save.coins) + ' عملة إضافية'); return;
        }
        if (eng && eng.tanks[shopSlot]) {
          eng.tanks[shopSlot].hat = save.equip[shopSlot].hat;
          eng.tanks[shopSlot].splat = save.equip[shopSlot].splat;
        }
        persist(); bindCounts(); buildShopModal();
      });
      box.appendChild(d);
    });
  }

  /* ------------------------------------------------------------ pause & actions */
  function pauseGame(reason) {
    if (screen !== 'play') return;
    if (reason && !eng.roundActive && (reason === 'blur' || reason === 'hidden')) return;
    resetPointer();
    Kit.keys.reset();
    setScreen('pause');
  }

  function resumeGame() {
    if (screen !== 'pause') return;
    Kit.keys.reset();
    setScreen('play');
    focusCanvas();
  }

  var ACTS = {
    stages: function () { J.tap(); setScreen('stages'); },
    shop: function () { J.tap(); setScreen('shop'); },
    closeModal: function () { J.back(); setScreen('play'); focusCanvas(); },
    toggle2p: function () { J.select(); startMatch({ duo: !duoMode, activateNow: true }); },
    resume: function () { J.tap(); resumeGame(); },
    restart: function () { J.select(); startMatch({ activateNow: true }); },
    resMain: function () {
      J.select();
      if (!duoMode && eng && eng.won && stageIdx < E.STAGES.length - 1) startMatch({ stageIdx: stageIdx + 1, duo: false, activateNow: true });
      else startMatch({ activateNow: true });
    }
  };

  ui.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (!b) return;
    e.stopPropagation();
    Kit.audio.unlock();
    var act = ACTS[b.getAttribute('data-act')];
    if (act) act();
    if (e.detail > 0) b.blur();
  });
  $('pauseBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    Kit.audio.unlock();
    J.tap();
    pauseGame();
    if (e.detail > 0) this.blur();
  });
  qa('#slotTabs button').forEach(function (b) {
    b.addEventListener('click', function () { shopSlot = +b.getAttribute('data-slot'); J.tap(); buildShopModal(); });
  });
  qa('#kindTabs button').forEach(function (b) {
    b.addEventListener('click', function () { shopKind = b.getAttribute('data-kind'); J.tap(); buildShopModal(); });
  });

  /* ------------------------------------------------------------ pointer & keyboard */
  function isCornerUnlock(pt) { return pt.x <= 14 && pt.y <= 14; }
  cv.addEventListener('pointermove', function (e) {
    if (screen !== 'play' || !eng || eng.duo) return;
    var pt = view.toLogical(e.clientX, e.clientY);
    if (isCornerUnlock(pt)) return;
    mouse.x = pt.x; mouse.y = pt.y;
    if (mouse.startX !== mouse.startX) { mouse.startX = pt.x; mouse.startY = pt.y; }
    else if (Math.hypot(pt.x - mouse.startX, pt.y - mouse.startY) >= 18) {
      mouse.active = true;
      kb1Active = false;
      tutMoved = true;
      activateRound();
    }
  });
  cv.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !eng || e.button === 2) return;
    focusCanvas();
    var pt = view.toLogical(e.clientX, e.clientY);
    if (isCornerUnlock(pt)) return;
    if (!eng.duo) {
      mouse.x = pt.x; mouse.y = pt.y;
      mouse.active = true;
      kb1Active = false;
      mouse.down = true;
      mouse.pressed = true;
      activateRound();
    }
  });
  window.addEventListener('pointerup', function (e) { if (e.button !== 2) mouse.down = false; });
  window.addEventListener('pointercancel', resetPointer);

  window.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e) || e.repeat) return;
    var k = e.code;
    if (screen === 'play') {
      if (k === 'KeyP' || k === 'Escape') { pauseGame(); e.preventDefault(); }
    } else if (screen === 'pause') {
      if (k === 'KeyP' || k === 'Escape') { resumeGame(); e.preventDefault(); }
      else if (k === 'KeyR') { ACTS.restart(); e.preventDefault(); }
    } else if (screen === 'stages' || screen === 'shop') {
      if (k === 'Escape') { ACTS.closeModal(); e.preventDefault(); }
    } else if (screen === 'result') {
      if (k === 'Enter' || k === 'Space' || k === 'NumpadEnter') { ACTS.resMain(); e.preventDefault(); }
      else if (k === 'KeyR') { ACTS.restart(); e.preventDefault(); }
      else if (k === 'Escape') { ACTS.stages(); e.preventDefault(); }
    }
  });

  /* ------------------------------------------------------------ events & results */
  var SPLAT_WORDS = ['طاخ!', 'بقعة!', 'لطخة!', 'سبلاش!', 'رائع!'];

  function handleEvents(evs) {
    if (!evs || !evs.length) return;
    for (var i = 0; i < evs.length; i++) {
      var ev = evs[i];
      var pal = A.PAL[(ev.slot != null ? ev.slot : 0) % A.PAL.length];
      if (ev.type === 'fire') {
        if (ev.giant) J.impact(0.75); else J.pop(0.35);
        fx.burst(ev.x, ev.y, { n: ev.giant ? 12 : 6, color: pal.paint, speed: 130, life: 0.3, size: 6 });
        if (ev.human) {
          tutFired = true;
          if (tutStart && !tutDone && tutMoved) { tutDone = true; Kit.stats.tutorial('done'); syncHUD(true); }
        }
      } else if (ev.type === 'bounce') {
        J.tap();
        addFloorSplat(ev.x, ev.y, 13, pal.paint, 0);
        fx.burst(ev.x, ev.y, { n: 5, color: pal.paint, speed: 120, life: 0.28, size: 5 });
      } else if (ev.type === 'boing') {
        J.jump(0.6);
        addPop(ev.x, ev.y - 26, 'بوينج!', '#ffe14d', 26);
      } else if (ev.type === 'ballPop') {
        addFloorSplat(ev.x, ev.y, ev.giant ? 30 : 18, pal.paint, 0);
        fx.burst(ev.x, ev.y, { n: ev.giant ? 14 : 7, color: pal.paint, speed: 150, life: 0.36, size: 6 });
      } else if (ev.type === 'cratePop') {
        J.impact(0.55); J.pop(0.7);
        addFloorSplat(ev.x, ev.y, 34, pal.paint, 0);
        fx.burst(ev.x, ev.y, { n: 16, color: '#f6c373', speed: 220, life: 0.5, size: 8, shape: 'confetti' });
        fx.burst(ev.x, ev.y, { n: 10, color: pal.paint, speed: 190, life: 0.45, size: 7 });
      } else if (ev.type === 'barrelBoom') {
        J.impact(0.95);
        Kit.art.shake.add(0.55);
        Kit.hitstop(0.045);
        addFloorSplat(ev.x, ev.y, 58, pal.paint, 0);
        fx.burst(ev.x, ev.y, { n: 28, color: '#ff6b00', speed: 300, life: 0.65, size: 10, shape: 'star' });
        addPop(ev.x, ev.y - 24, 'بوووم!', '#ffe14d', 36);
      } else if (ev.type === 'boost') {
        J.whoosh(0.8);
        fx.burst(ev.x, ev.y, { n: 12, color: '#ffe14d', speed: 200, life: 0.4, size: 6, shape: 'star' });
        addPop(ev.x, ev.y - 24, 'سرعة ⚡', '#ffe14d', 24);
      } else if (ev.type === 'pickup') {
        J.coin(3);
        var pw = A.POWERS[ev.power];
        if (pw) addPop(ev.x, ev.y - 28, pw.name, pw.color, 26);
        fx.burst(ev.x, ev.y, { n: 14, color: pw ? pw.color : '#fff', speed: 210, life: 0.48, size: 7, shape: 'star' });
      } else if (ev.type === 'armorHit' || ev.type === 'shieldPop') {
        J.land(0.7);
        Kit.art.shake.add(0.28);
        addPop(ev.x, ev.y - 28, 'الدرع حماك!', '#5fe0ff', 26);
      } else if (ev.type === 'splat') {
        J.impact(0.85); J.chime(2);
        Kit.art.shake.add(0.45);
        Kit.hitstop(0.05);
        var attPal = A.PAL[ev.attackerSlot % A.PAL.length];
        var attTank = eng.tanks.find(function (t) { return t.slot === ev.attackerSlot; });
        addFloorSplat(ev.x, ev.y, 48, attPal.paint, attTank ? attTank.splat : 0);
        fx.burst(ev.x, ev.y, { n: 26, color: attPal.paint, speed: 280, life: 0.65, size: 9, shape: 'confetti' });
        addPop(ev.x, ev.y - 26, SPLAT_WORDS[(ev.score + ev.victimSlot) % SPLAT_WORDS.length], '#ffffff', 34);
        if (ev.attackerHuman) Kit.track.hit();
        else if (ev.victimHuman) Kit.track.miss();
        syncHUD(true);
      } else if (ev.type === 'matchEnd') {
        onMatchEnd(ev);
      }
    }
  }

  function commitMatch() {
    if (committed || !eng) return;
    committed = true;
    save.coins += eng.coins;
    save.stats.matches++;
    eng.tanks.forEach(function (t) { if (t.human) save.stats.splats += t.splatsMade; });
    if (!eng.duo && eng.won) {
      save.stats.wins++;
      if (eng.stars > (save.stars[stageIdx] | 0)) save.stars[stageIdx] = eng.stars;
    }
    persist();
    if (!eng.duo) {
      dda.result(eng.won ? (eng.stars >= 2 ? 1.0 : 0.78) : 0.15);
      Kit.stats.end(eng.won ? 'win' : 'lose', eng.tanks[0].score);
    } else {
      Kit.stats.end('end', eng.tanks[0].score);
    }
  }

  function onMatchEnd(ev) {
    commitMatch();
    resT = 0;
    var w = ev.winner;
    $('resTitle').textContent = eng.duo ? ('بطل المباراة: ' + (w ? w.name : '')) : (eng.won ? '🏆 أنت البطل!' : 'حظًّا أوفر!');
    $('resSub').textContent = eng.duo ? 'مبارزة لاعبين على نفس الجهاز' : ('المرحلة ' + (stageIdx + 1) + ': ' + eng.stage.name);

    var tb = $('resTable'); tb.innerHTML = '';
    eng.tanks.slice().sort(function (a, b) { return b.score - a.score; }).forEach(function (t) {
      var r = document.createElement('div'); r.className = 'rrow' + (t === w ? ' win' : '');
      r.innerHTML = '<i style="background:' + A.PAL[t.slot].main + '"></i><span>' + t.name + '</span><b>' + t.score + '</b>';
      tb.appendChild(r);
    });

    var stEl = $('resStars');
    if (eng.duo) { stEl.textContent = '🎉'; }
    else {
      var s = '';
      for (var k = 0; k < 3; k++) s += k < eng.stars ? '⭐' : '☆';
      stEl.textContent = s;
    }
    $('resCoins').textContent = '+' + eng.coins;
    $('resNote').textContent = (!eng.duo && eng.won && stageIdx < E.STAGES.length - 1) ? 'المرحلة التالية جاهزة لك!' : '';

    var main = $('resMain');
    if (!eng.duo && eng.won && stageIdx < E.STAGES.length - 1) main.innerHTML = 'المرحلة التالية ← <kbd class="sg-key">Enter</kbd>';
    else main.innerHTML = '▶ العب مجددًا <kbd class="sg-key">Enter</kbd>';
    $('resAgain').hidden = !(!eng.duo && eng.won && stageIdx < E.STAGES.length - 1);

    if (eng.won || eng.duo) J.levelUp(); else J.fail();
    setScreen('result');
  }

  /* ------------------------------------------------------------ main loop */
  function readInputs() {
    var K = Kit.keys;
    var p1 = { mode: 'kb', mx: 0, my: 0, fire: false };
    var p2 = { mode: 'kb', mx: 0, my: 0, fire: false };

    if (eng.duo) {
      p1.mx = (K.down('KeyD') ? 1 : 0) - (K.down('KeyA') ? 1 : 0);
      p1.my = (K.down('KeyS') ? 1 : 0) - (K.down('KeyW') ? 1 : 0);
      p1.fire = K.anyPressed(['Space', 'KeyQ', 'KeyE']);
      p2.mx = (K.down('ArrowRight') ? 1 : 0) - (K.down('ArrowLeft') ? 1 : 0);
      p2.my = (K.down('ArrowDown') ? 1 : 0) - (K.down('ArrowUp') ? 1 : 0);
      p2.fire = K.anyPressed(['Enter', 'NumpadEnter', 'Slash', 'Numpad0']);
      if (p1.mx || p1.my || p1.fire || p2.mx || p2.my || p2.fire) activateRound();
    } else {
      var kx = (K.anyDown(['KeyD', 'ArrowRight']) ? 1 : 0) - (K.anyDown(['KeyA', 'ArrowLeft']) ? 1 : 0);
      var ky = (K.anyDown(['KeyS', 'ArrowDown']) ? 1 : 0) - (K.anyDown(['KeyW', 'ArrowUp']) ? 1 : 0);
      var kFire = K.anyPressed(['Space', 'Enter', 'KeyQ']);
      if (kx || ky) {
        kb1Active = true; mouse.active = false; tutMoved = true;
        activateRound();
      }
      if (kFire) activateRound();
      if (mouse.active && !kb1Active) {
        p1.mode = 'mouse';
        p1.tx = mouse.x;
        p1.ty = mouse.y;
        p1.fire = mouse.pressed || mouse.down || kFire;
      } else {
        p1.mode = 'kb';
        p1.mx = kx; p1.my = ky;
        p1.fire = kFire || mouse.pressed;
      }
      mouse.pressed = false;
    }
    return { p1: p1, p2: p2 };
  }

  function update(dt) {
    realT += dt;
    if (screen === 'play' && eng) {
      var inputs = readInputs();
      if (!Kit.hitstop.tick(dt)) {
        var evs = E.step(eng, dt, inputs);
        handleEvents(evs);
      }
      if (eng.over && !committed) onMatchEnd({ winner: eng.winner, won: eng.won, stars: eng.stars, coins: eng.coins });
      Kit.art.shake.update(dt);
      fx.update(dt);
      for (var i = pops.length - 1; i >= 0; i--) {
        pops[i].t += dt;
        if (pops[i].t >= pops[i].life) pops.splice(i, 1);
      }
      if (tutDone && eng.t > 4) syncHUD(false);
    } else if (screen === 'result') {
      resT += dt;
      if (!Kit.motion.reduced() && Math.random() < 0.22 && confetti.length < 70) {
        confetti.push({ x: Math.random() * W, y: -12, vx: (Math.random() - 0.5) * 120, vy: 110 + Math.random() * 140, a: Math.random() * 6, s: 9, col: A.PAL[(Math.random() * 4) | 0].paint });
      }
      for (var c = confetti.length - 1; c >= 0; c--) {
        confetti[c].x += confetti[c].vx * dt; confetti[c].y += confetti[c].vy * dt; confetti[c].a += dt * 4;
        if (confetti[c].y > H + 20) confetti.splice(c, 1);
      }
    }
    Kit.keys.endFrame();
  }

  function drawText(c, s, x, y, size, col, align, stroke) {
    c.font = '700 ' + Math.round(size) + 'px ' + FONT;
    c.direction = AR_RE.test(s) ? 'rtl' : 'ltr';
    c.textAlign = align || 'center';
    c.textBaseline = 'middle';
    if (stroke) { c.lineJoin = 'round'; c.lineWidth = stroke; c.strokeStyle = A.INK; c.strokeText(s, x, y); }
    c.fillStyle = col; c.fillText(s, x, y);
  }

  function render() {
    if (screen === 'pause' && !frameDirty) return;
    frameDirty = false;
    if (!eng || !layers.floor) return;
    var c = ctx, sc = view.scale * view.dpr, th = A.THEMES[eng.themeIdx % A.THEMES.length];
    c.setTransform(sc, 0, 0, sc, 0, 0);

    c.save();
    Kit.art.shake.apply(c);
    c.drawImage(layers.floor.cv, 0, 0, W, H);
    c.drawImage(layers.paint.cv, 0, 0, W, H);

    // Boost pads
    for (var pi = 0; pi < eng.pads.length; pi++) A.drawPad(c, eng.pads[pi], realT);

    // Toy blocks
    A.drawToyBlocks(c, eng.blocks, th);

    // Destructible paint crates
    for (var ci = 0; ci < eng.crates.length; ci++) {
      if (eng.crates[ci].alive) A.drawDestructibleCrate(c, eng.crates[ci], realT);
    }

    // Explosive paint barrels
    for (var bi = 0; bi < eng.barrels.length; bi++) {
      if (eng.barrels[bi].alive) A.drawBarrel(c, eng.barrels[bi], realT);
    }

    // Pickups
    for (var pk = 0; pk < eng.pickups.length; pk++) A.drawPickup(c, eng.pickups[pk], realT);

    // Aim bounce guide for P1 on early stages
    var p1 = eng.tanks[0];
    if (eng.guide && p1 && p1.alive && screen === 'play') {
      var pts = E.traceAim(eng, p1, 360, 1);
      A.drawAimGuide(c, pts, A.PAL[p1.slot].paint, realT);
    }

    // Tanks
    for (var ti = 0; ti < eng.tanks.length; ti++) {
      var tk = eng.tanks[ti];
      A.drawTank(c, {
        x: tk.x, y: tk.y, a: tk.a, bodyA: tk.bodyA, pal: A.PAL[tk.slot], hat: tk.hat,
        sq: tk.sq, recoil: tk.recoil, muzzle: tk.muzzle, flash: tk.flash,
        blink: tk.blink > 0, invuln: tk.invuln, hp: tk.hp, shieldT: tk.shieldT,
        dead: tk.alive ? 0 : tk.deadT, paint: A.PAL[tk.slot].paint, t: realT
      });
    }

    // Paintballs
    for (var li = 0; li < eng.balls.length; li++) {
      var bl = eng.balls[li];
      A.drawBall(c, bl.x, bl.y, bl.r, A.PAL[bl.slot].paint, bl.sq, Math.atan2(bl.vy, bl.vx));
    }

    // Particles
    fx.draw(c);

    // Popups (clamped cleanly below HUD)
    for (var po = 0; po < pops.length; po++) {
      var pp = pops[po], pr = pp.t / pp.life;
      c.globalAlpha = Kit.clamp((1 - pr) * 2.2, 0, 1);
      drawText(c, pp.text, pp.x, Math.max(104, pp.y - pr * 44), pp.size, pp.col, 'center', 6);
    }
    c.globalAlpha = 1;
    c.restore();

    if (screen === 'result') {
      c.fillStyle = 'rgba(26, 16, 62, 0.56)';
      c.fillRect(0, 0, W, H);
      var w = eng.winner || eng.tanks[0];
      A.drawTrophy(c, 330, 460, 1.2, Kit.motion.reduced() ? 0 : resT);
      var hop = Kit.motion.reduced() ? 0 : Math.abs(Math.sin(resT * 4.5)) * 14;
      A.drawTank(c, { x: 330, y: 245 - hop, a: -Math.PI / 2, pal: A.PAL[w.slot], hat: w.hat, t: resT, scale: 2.3 });
      drawText(c, w.name, 330, 110, 42, '#fff', 'center', 8);
      for (var cf = 0; cf < confetti.length; cf++) {
        var q = confetti[cf];
        c.save(); c.translate(q.x, q.y); c.rotate(q.a); c.fillStyle = q.col; c.fillRect(-q.s / 2, -q.s / 3, q.s, q.s * 0.66); c.restore();
      }
    }
  }

  /* ------------------------------------------------------------ boot */
  cv.addEventListener('contextrestored', function () { view.resize(); rebuildLayers(); });
  Kit.art.quality.on(function () { rebuildLayers(); });

  startMatch({ stageIdx: 0, duo: false, activateNow: false, abortPrev: false });
  Kit.art.loop(update, render, { paused: function () { return screen === 'pause'; } });
  try {
    document.fonts.load('700 40px Fredoka', 'ب').catch(function () {});
    document.fonts.ready.then(function () { frameDirty = true; });
  } catch (e) { /* ignore */ }

  window.__game = {
    state: function () {
      var p1 = eng && eng.tanks[0], p2 = eng && eng.tanks[1];
      return {
        screen: screen,
        roundActive: !!(eng && eng.roundActive),
        duo: !!(eng && eng.duo),
        stage: stageIdx,
        t: eng ? +eng.t.toFixed(2) : 0,
        over: !!(eng && eng.over),
        won: !!(eng && eng.won),
        scores: eng ? eng.tanks.map(function (t) { return t.score; }) : [],
        p1: p1 ? { x: +p1.x.toFixed(2), y: +p1.y.toFixed(2), a: +p1.a.toFixed(3), hp: p1.hp, alive: p1.alive } : null,
        p2: p2 ? { x: +p2.x.toFixed(2), y: +p2.y.toFixed(2), a: +p2.a.toFixed(3), hp: p2.hp, alive: p2.alive } : null,
        balls: eng ? eng.balls.length : 0,
        cratesAlive: eng ? eng.crates.filter(function (c) { return c.alive; }).length : 0,
        barrelsAlive: eng ? eng.barrels.filter(function (b) { return b.alive; }).length : 0,
        coins: save.coins,
        stars: save.stars.slice()
      };
    },
    engine: function () { return eng; },
    save: save,
    start: function (i) { startMatch({ stageIdx: i || 0, duo: false, activateNow: true }); },
    start2P: function () { startMatch({ duo: true, activateNow: true }); },
    show: function (s) { setScreen(s); return screen; },
    pause: pauseGame,
    resume: resumeGame
  };

  Kit.lifecycle({ pause: pauseGame, reset: resetPointer });
  Kit.ready();
})();

/* ابحث وكبّر — screens, the lens (mouse, wheel and keys), the help rings, the coach, sound,
 * saves and statistics around the pure rules (engine.js) and the drawing (art.js). The things
 * to find are asked for one at a time in the tray; Kit.dda sets how crowded and how small
 * each round is when it starts. «صيد سريع» races the clock through every open place. */
(function () {
  'use strict';
  var Kit = window.Kit, SZ = window.SZ, A = SZ.art, J = Kit.juice;
  var W = SZ.W, H = SZ.H, TOP = SZ.TOP, TRAY = SZ.TRAY, R = SZ.LENS_R, TAU = Math.PI * 2, INK = '#2a1d3a';
  var ROUNDS = SZ.ROUNDS, Z_STEP = 0.4, ICONS = ['🌳', '🏖', '🧸', '🚀'];
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('game'), dirty = true, picVersion = 0;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { picVersion++; dirty = true; } });
  var ctx = view.ctx;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; });
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('seek-zoom');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = SZ.loadSave(store.get('save', null));
  // A new class at a shared PC starts from the first round again (the stars stay).
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('seek-zoom', { id: 'main', start: 0.3, target: 0.7 });

  /* ------------------------------------------------------------ state */
  var screen = 'title', idx = 0, hunt = false, world = null, roundOpen = false, celebrate = 0, cardT = 0, settled = null, clock = 0;
  var lens = { x: W / 2, y: (TOP + H - TRAY) / 2, z: SZ.Z_MIN, show: SZ.Z_MIN, size: 1, on: true };
  var pointer = { inside: false, x: 0, y: 0 }, moved = 0, coach = 0, banner = 0, bannerText = '';
  var popups = [], marks = [], flies = [], cardBump = [], cardFlash = [];
  var demo = null;

  function placeOf(i) { return Math.floor(i / ROUNDS); }
  function roundOf(i) { return i % ROUNDS; }
  function shortId(i) { return (placeOf(i) + 1) + '-' + (roundOf(i) + 1); }
  function nextRound() {
    if (fresh) return 0;
    var open = SZ.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  function reduced() { return Kit.motion.reduced(); }

  /* ------------------------------------------------------------ pictures (cached per page and size) */
  function pics(w) {
    var k = Math.min(2, Math.max(1, canvas.width / W)), key = picVersion + ':' + w.page;
    if (!w.pics || w.pics.key !== key) {
      var scene = document.createElement('canvas');
      scene.width = Math.round(W * k); scene.height = Math.round(H * k);
      var c = scene.getContext('2d');
      c.scale(k, k);
      A.scene(c, SZ.SCENES[w.place].id);
      var full = document.createElement('canvas');
      full.width = scene.width; full.height = scene.height;
      var f = full.getContext('2d');
      f.drawImage(scene, 0, 0);
      f.scale(k, k);
      w.decoys.forEach(function (d) { A.thing(f, d.kind, SZ.COLORS[d.color], d.x, d.y, d.r, d.rot); });
      w.pics = { key: key, scene: scene, full: full };
    }
    return w.pics;
  }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', album: 'scrAlbum', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    dirty = true;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = $('btnHint').hidden = s !== 'play';
    canvas.style.cursor = s === 'play' ? 'none' : '';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'album') paintAlbum();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintHuntButton(b, best) {
    var open = SZ.huntOpen(save);
    b.disabled = !open;
    best.textContent = open ? (save.hunt ? '🏆 ' + LTR(save.hunt) : 'جديد!') : '🔒 ' + LTR('1-1');
  }
  function paintTitle() {
    var n = nextRound();
    $('playLabel').textContent = SZ.SCENES[placeOf(n)].name + ' ' + LTR(shortId(n));
    $('titleStars').textContent = SZ.totalStars(save) + '⭐';
    $('titleStickers').textContent = save.stickers.length + '/' + SZ.KINDS.length;
    $('albumNew').hidden = save.stickers.length <= store.get('albumSeen', 0);
    paintHuntButton($('btnHunt'), $('huntBest'));
  }
  function paintMap() {
    var open = SZ.unlocked(save), next = nextRound(), html = '';
    $('mapStars').textContent = SZ.totalStars(save) + '⭐';
    paintHuntButton($('mapHunt'), $('mapHuntBest'));
    for (var p = 0; p < SZ.SCENES.length; p++) {
      html += '<div class="place"><h3>' + ICONS[p] + ' ' + SZ.SCENES[p].name + '</h3><div class="lv">';
      for (var r = 0; r < ROUNDS; r++) {
        var i = p * ROUNDS + r, st = save.stars[i];
        html += '<button type="button" class="lvl' + (i === next ? ' cur' : '') + '" data-round="' + i + '"' + (i > open ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('places').innerHTML = html;
  }
  function paintAlbum() {
    var seen = store.get('albumSeen', 0), box = $('album');
    box.textContent = '';
    $('albumCount').textContent = save.stickers.length + '/' + SZ.KINDS.length;
    SZ.KINDS.forEach(function (kind) {
      var cv = document.createElement('canvas'), at = save.stickers.indexOf(kind);
      cv.width = cv.height = 72;
      var c = cv.getContext('2d');
      if (at >= 0) A.thing(c, kind, SZ.COLORS[(SZ.KINDS.indexOf(kind) * 3) % 7], 36, 38, 26, 0);
      else { c.fillStyle = '#d9d0e6'; c.font = '700 34px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('?', 36, 38); }
      if (at >= seen) cv.className = 'new';
      cv.setAttribute('aria-label', at >= 0 ? kind : '?');
      box.appendChild(cv);
    });
    store.set('albumSeen', save.stickers.length);
  }

  /* ------------------------------------------------------------ a round */
  function seed() { return 1 + Math.floor(Math.random() * 1e9); }
  function begin() {
    closeRound();
    celebrate = 0; settled = null; banner = 0;
    popups.length = marks.length = flies.length = 0; cardBump = []; cardFlash = []; fx.clear();
    lens.z = lens.show = SZ.Z_MIN; lens.size = 1; lens.on = true;
    if (!pointer.inside) { lens.x = W / 2; lens.y = (TOP + H - TRAY) / 2; }
    moved = 0;
  }
  function start(i) {
    begin();
    hunt = false;
    idx = Kit.clamp(i, 0, SZ.COUNT - 1);
    world = SZ.create(placeOf(idx), roundOf(idx), dda.level, seed());
    coach = !save.coach && idx === 0 ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    else say(world.targets.some(function (t) { return t.move; }) ? 'انتبه: بعض الأشياء تتحرك! 👀' : ICONS[placeOf(idx)] + ' ' + SZ.SCENES[placeOf(idx)].name + ' ' + LTR(shortId(idx)));
    open('w' + (placeOf(idx) + 1) + '-' + (roundOf(idx) + 1));
  }
  function startHunt() {
    if (!SZ.huntOpen(save)) return;
    begin();
    hunt = true; coach = 0;
    world = SZ.createHunt(SZ.placesOpen(save), dda.level, seed());
    say('اعثر على أكبر عدد قبل انتهاء الوقت! ⏱');
    open('hunt');
  }
  function open(id) {
    roundOpen = true;
    Kit.stats.round(id);
    Kit.track.tier(dda.tier);
    Kit.keys.reset();
    setScreen('play');
    paintHint();
    if (J) J.select();
  }
  function again() { if (hunt) startHunt(); else start(idx); }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function kindsFound(w) { return w.targets.filter(function (t) { return t.got; }).map(function (t) { return t.kind; }).concat(w.huntKinds || []); }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    var w = world;
    if (hunt) {
      Kit.stats.end('end', e.score);
      settled = { hunt: true, score: e.score, found: e.found, time: e.time, wrong: w.wrong, hints: w.hints, news: SZ.recordHunt(save, { score: e.score }, kindsFound(w)) };
    } else {
      Kit.stats.end('win', e.stars);
      dda.result(e.stars === 3 ? 1 : e.stars === 2 ? 0.6 : 0.3);
      settled = { stars: e.stars, score: e.score, time: e.time, wrong: w.wrong, hints: w.hints,
        news: SZ.record(save, idx, { stars: e.stars, time: Math.max(0.1, e.time), score: e.score }, kindsFound(w)) };
    }
    if (coach) endCoach();
    fresh = false;
    persist();
  }
  function endCoach() { coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled, news = '';
    $('resStars').hidden = !!r.hunt;
    $('resScore').textContent = String(r.score);
    $('resWrong').textContent = String(r.wrong);
    if (r.hunt) {
      $('resTitle').textContent = r.news.newBest ? 'رقم قياسي جديد! 🏆' : 'انتهى الوقت! ⏱';
      $('resSub').textContent = 'صيد سريع';
      $('resTimeLabel').textContent = 'وجدت';
      $('resTime').textContent = String(r.found);
      if (!r.news.newBest && r.news.best > 0) news = 'رقمك القياسي: ' + LTR(r.news.best);
      $('resAgain').textContent = '↻ صيد جديد';
      $('resNext').hidden = true;
    } else {
      $('resTitle').textContent = r.stars === 3 ? 'عين الصقر! 🦅' : r.stars === 2 ? 'وجدتها كلها! 🔍' : 'أحسنت! 🔍';
      $('resSub').textContent = SZ.SCENES[placeOf(idx)].name + ' · ' + LTR(shortId(idx));
      var stars = $('resStars').children;
      for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('resTimeLabel').textContent = 'الوقت';
      $('resTime').textContent = r.time.toFixed(1);
      if (r.news.opened >= 0 && r.news.opened % ROUNDS === 0) news = 'مكان جديد: ' + SZ.SCENES[placeOf(r.news.opened)].name + '!';
      else if (idx === 0 && r.news.newStars === r.stars) news = 'فُتح الصيد السريع! ⏱';
      else if (r.news.newScore) news = 'نقاط أكثر من قبل! ⭐';
      else if (r.news.newBest) news = 'أسرع من قبل! ⏱';
      $('resAgain').textContent = r.stars < 3 ? '↻ حاول أسرع' : '↻ مرة أخرى';
      $('resNext').hidden = idx >= SZ.COUNT - 1;
    }
    if (!news && r.news.stickers.length) news = 'ملصقات جديدة في ألبومك: ' + LTR('+' + r.news.stickers.length) + ' 📒';
    $('resNews').hidden = !news;
    $('resNews').textContent = news;
    cardT = 0;
    setScreen('result');
    if (J) { if (r.hunt) J.levelUp(); else for (var s = 1; s <= r.stars; s++) J.star(s); }
  }

  function pause() { if (screen === 'play') { Kit.keys.reset(); setScreen('pause'); } }
  function resume() { if (screen === 'pause') setScreen('play'); }
  function toMap() { closeRound(); setScreen('map'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ input */
  function aim(x, y) {
    var nx = Kit.clamp(x, 6, W - 6), ny = Kit.clamp(y, TOP, H - TRAY);
    moved += Math.hypot(nx - lens.x, ny - lens.y);
    lens.x = nx; lens.y = ny;
  }
  function zoom(dir) {
    var z = Kit.clamp(Math.round((lens.z + dir * Z_STEP) * 10) / 10, SZ.Z_MIN, SZ.Z_MAX);
    if (z !== lens.z) { lens.z = z; if (J) J.toggle(dir > 0); }
  }
  canvas.addEventListener('pointermove', function (e) {
    var p = view.toLogical(e.clientX, e.clientY);
    pointer.inside = true; pointer.x = p.x; pointer.y = p.y;
    if (screen === 'play') aim(p.x, p.y);
  });
  canvas.addEventListener('pointerleave', function () { pointer.inside = false; });
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || e.button > 0) return;
    var p = view.toLogical(e.clientX, e.clientY);
    pointer.x = p.x; pointer.y = p.y;
    if (p.y > H - TRAY) { peekTray(p.x); return; }
    aim(p.x, p.y);
    look();
  });
  canvas.addEventListener('wheel', function (e) {
    if (screen !== 'play') return;
    e.preventDefault();
    if (e.deltaY) zoom(e.deltaY < 0 ? 1 : -1);
  }, { passive: false });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code, enter = c === 'Enter' || c === 'NumpadEnter';
    if (c === 'Escape' || c === 'KeyP') {
      if (e.repeat) return;
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map' || screen === 'album') setScreen('title');
      else if (screen === 'result' && c === 'Escape') setScreen('map');
      return;
    }
    if (screen === 'play') {
      if (c === 'Space' || enter) { e.preventDefault(); if (!e.repeat) look(); }
      else if (c === 'Equal' || c === 'NumpadAdd' || c === 'KeyE') zoom(1);
      else if (c === 'Minus' || c === 'NumpadSubtract' || c === 'KeyQ') zoom(-1);
      else if (c === 'KeyH' && !e.repeat) useHint();
      else if (c === 'KeyR' && !e.repeat) again();
      return;
    }
    if (e.repeat) return;
    if (screen === 'title' && (enter || c === 'Space')) { e.preventDefault(); start(nextRound()); }
    else if (screen === 'pause' && (c === 'Space' || enter)) { e.preventDefault(); resume(); }
    else if (screen === 'pause' && c === 'KeyR') again();
    // game time on the result card: a held key cannot skip it, however slow the PC
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') again();
      else if (enter) { e.preventDefault(); if (!hunt && !$('resNext').hidden) start(idx + 1); else again(); }
    }
  });

  // A click (or Space) looks right under the middle of the lens.
  function look() {
    if (!world || world.done) return;
    SZ.click(world, lens.x, lens.y);
    handleEvents(world);
  }
  function peekTray(x) {
    var i = cardAt(x);
    if (i >= 0) { cardBump[i] = 1; if (J) J.tap(); }
  }
  function paintHint() {
    var hb = $('btnHint'), ready = !!world && !world.done && world.help < 2;
    $('hintFill').style.height = ready ? '100%' : '0%';
    if (hb.classList.contains('ready') !== ready) hb.classList.toggle('ready', ready);
    hb.disabled = !ready;
  }
  function useHint() {
    if (!world || world.done) return;
    if (SZ.hint(world)) { handleEvents(world); paintHint(); }
  }

  $('btnPlay').addEventListener('click', function () { start(nextRound()); });
  $('btnHunt').addEventListener('click', startHunt);
  $('mapHunt').addEventListener('click', startHunt);
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setScreen('map'); });
  $('btnAlbum').addEventListener('click', function () { if (J) J.tap(); setScreen('album'); });
  $('mapBack').addEventListener('click', function () { if (J) J.back(); setScreen('title'); });
  $('albumBack').addEventListener('click', function () { if (J) J.back(); setScreen('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnHint').addEventListener('click', function () { useHint(); try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } });
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', again);
  $('btnHome').addEventListener('click', toMap);
  $('resAgain').addEventListener('click', again);
  $('resNext').addEventListener('click', function () { start(idx + 1); });
  $('resMap').addEventListener('click', function () { setScreen('map'); });
  $('places').addEventListener('click', function (e) {
    var b = e.target.closest('[data-round]');
    if (b && !b.disabled) start(Number(b.dataset.round));
  });

  /* ------------------------------------------------------------ the tray */
  var CARD = 84, GAP = 12, BIG = 1.3;
  function cardX(i, n) {
    var total = n * CARD + (n - 1) * GAP + CARD * (BIG - 1);
    var x = W / 2 + total / 2;
    for (var k = 0; k < i; k++) x -= CARD * (k === world.cur ? BIG : 1) + GAP;
    return x - CARD * (i === world.cur ? BIG : 1) / 2;
  }
  function cardAt(x) {
    if (!world) return -1;
    for (var i = 0; i < world.targets.length; i++) if (Math.abs(x - cardX(i, world.targets.length)) < CARD / 2) return i;
    return -1;
  }

  /* ------------------------------------------------------------ events → juice */
  function popup(x, y, text, color, size) {
    popups.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 30, life: 1 });
    if (popups.length > 8) popups.shift();
  }
  function say(text) { bannerText = text; banner = 2.2; }
  var YAY = ['وجدته!', 'رائع!', 'ممتاز!', 'عين الصقر!'];
  function handleEvents(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i];
      if (e.type === 'found') {
        Kit.track.hit();
        var T = w.targets[e.index];
        if (w.hunt) (w.huntKinds = w.huntKinds || []).push(T.kind);
        if (J) { J.coin(Math.min(6, e.combo)); if (e.combo >= 2) J.streak(e.combo); }
        fx.burst(e.x, e.y, { count: 26, colors: ['#ffd23f', '#fff', SZ.COLORS[T.color], '#5fd35a'], speed: 300, gravity: 260, life: 0.7 });
        popup(e.x, e.y - 50, (e.quick ? 'سريع! ' : YAY[(e.found - 1) % YAY.length] + ' ') + LTR('+' + e.pts), e.quick ? '#fff27a' : '#ffffff', 32);
        if (e.combo >= 2) popup(e.x, e.y - 90, LTR('×' + e.combo) + ' 🔥', '#ff9f1c', 28);
        if (!w.hunt || e.page === w.page) flies.push({ i: e.index, kind: T.kind, color: SZ.COLORS[T.color], x: e.x, y: e.y, r: T.r * lens.show, t: 0 });
        if (coach) endCoach();
      } else if (e.type === 'super') {
        if (J) J.levelUp();
        say('العدسة الخارقة! 🌟');
      } else if (e.type === 'page') {
        flies.length = 0;
        say(ICONS[e.place] + ' ' + SZ.SCENES[e.place].name + '!');
        if (J) J.whoosh(0.6);
      } else if (e.type === 'help') {
        if (J) J.chime(e.level);
        var want = SZ.wanted(w);
        if (want) cardFlash[w.cur] = 1.2;
      } else if (e.type === 'twin') {
        Kit.track.miss();
        if (J) J.tap();
        if (!reduced()) shake.add(4);
        popup(e.x, e.y - 46, 'الشكل صحيح… واللون؟', '#ffb3d9', 26);
        cardFlash[w.cur] = 1.2;
      } else if (e.type === 'wrong') {
        Kit.track.miss();
        if (J) J.error();
        if (!reduced()) shake.add(3);
        marks.push({ x: e.x, y: e.y, life: 0.6 });
      } else if (e.type === 'done') {
        celebrate = e.hunt ? 1.4 : 1.6;
        if (e.hunt) { popup(W / 2, H / 2 - 40, 'انتهى الوقت!', '#ff9fd8', 56); if (J) J.fail(); }
        else {
          if (J) J.levelUp();
          fx.burst(W / 2, H / 2, { count: 70, colors: ['#ffd23f', '#3da9ff', '#ff7ad9', '#5fd35a', '#fff'], speed: 480, gravity: 320, life: 1.3 });
          popup(W / 2, H / 2 - 40, e.stars === 3 ? 'عين الصقر! 🦅' : 'وجدتها كلها! 🎉', '#fff27a', 50);
        }
        settle(e);
      }
    }
    w.ev.length = 0;
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    clock += dt;
    cardT += dt;
    if (screen === 'title' || screen === 'map' || screen === 'album') { stepDemo(dt); return; }
    if (screen !== 'play' || !world) return;
    var K = Kit.keys, kx = (K.anyDown(['ArrowRight', 'KeyD']) ? 1 : 0) - (K.anyDown(['ArrowLeft', 'KeyA']) ? 1 : 0);
    var ky = (K.anyDown(['ArrowDown', 'KeyS']) ? 1 : 0) - (K.anyDown(['ArrowUp', 'KeyW']) ? 1 : 0);
    if (kx || ky) aim(lens.x + kx * 430 * dt, lens.y + ky * 430 * dt);
    var zt = lens.z + (world.superT > 0 ? 0.6 : 0), st = world.superT > 0 ? 1.35 : 1;
    lens.show += (zt - lens.show) * Math.min(1, dt * 12);
    lens.size += (st - lens.size) * Math.min(1, dt * 8);
    if (!world.done) {
      SZ.step(world, dt);
      if (coach === 1 && moved > 160) coach = 2;
      if (coach) Kit.stats.busy();
    } else {
      celebrate -= dt;
      Kit.stats.busy();
      if (celebrate <= 0 && settled) showResult();
    }
    handleEvents(world);
    for (var i = flies.length - 1; i >= 0; i--) { flies[i].t += dt / 0.55; if (flies[i].t >= 1) { cardBump[flies[i].i] = 1; flies.splice(i, 1); } }
    for (var j = 0; j < cardBump.length; j++) if (cardBump[j]) cardBump[j] = Math.max(0, cardBump[j] - dt * 3);
    for (var f = 0; f < cardFlash.length; f++) if (cardFlash[f]) cardFlash[f] = Math.max(0, cardFlash[f] - dt);
    for (var m = marks.length - 1; m >= 0; m--) { marks[m].life -= dt; if (marks[m].life <= 0) marks.splice(m, 1); }
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 30 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
    banner = Math.max(0, banner - dt);
    paintHint();
    fx.update(dt);
    shake.update(dt);
    Kit.keys.endFrame();
  }

  // The title shows a place with a lens that finds the things by itself.
  function stepDemo(dt) {
    if (!demo || demo.left <= 0) {
      var p = demo ? (demo.place + 1) % SZ.SCENES.length : 0;
      demo = { place: p, w: SZ.create(p, 0, 0.2, 7 + p * 31), lens: { x: W / 2, y: H / 2 }, wait: 0.8, left: 99 };
    }
    var w = demo.w, L = demo.lens;
    w.t += dt;
    if (w.done) { demo.left -= dt; w.ev.length = 0; fx.update(dt); return; }
    var tg = SZ.wanted(w), to = SZ.pos(tg, w.t), d = Math.hypot(to.x - L.x, to.y - L.y), sp = 260 * dt;
    if (d > sp) { L.x += (to.x - L.x) / d * sp; L.y += (to.y - L.y) / d * sp; }
    else if ((demo.wait -= dt) <= 0) {
      SZ.click(w, to.x, to.y);
      fx.burst(to.x, to.y, { count: 16, colors: ['#ffd23f', '#fff'], speed: 220, gravity: 200, life: 0.6 });
      demo.wait = 0.6;
      if (w.done) demo.left = 1.6;
    }
    w.ev.length = 0;
    fx.update(dt);
  }

  /* ------------------------------------------------------------ drawing */
  function heatColor(h) { return 'hsl(' + Math.round(210 - 200 * h) + ',95%,' + Math.round(58 - 6 * h) + '%)'; }
  function drawThings(c, w, x0, y0, reach) {
    for (var i = 0; i < w.decoys.length; i++) {
      var d = w.decoys[i];
      if (Math.abs(d.x - x0) < reach + d.r && Math.abs(d.y - y0) < reach + d.r) A.thing(c, d.kind, SZ.COLORS[d.color], d.x, d.y, d.r, d.rot);
    }
  }
  function drawTargets(c, w) {
    var still = reduced();
    for (var i = 0; i < w.targets.length; i++) {
      var t = w.targets[i];
      if (t.got) continue;
      var p = SZ.pos(t, w.t), wig = t.move && !still ? Math.sin(w.t * 5 + i) * 0.12 : 0;
      if (i === w.cur && w.help === 2 && !still) wig += Math.sin(w.t * 14) * 0.18;
      A.thing(c, t.kind, SZ.COLORS[t.color], p.x, p.y, t.r, t.rot + wig);
    }
  }
  function drawRing(c, w, scale) {
    var g = SZ.ring(w);
    if (!g) return;
    var pulse = reduced() ? 0 : Math.sin(clock * 6) * 5;
    c.save();
    c.lineWidth = (g.level === 2 ? 7 : 5) * (scale || 1) + 1; c.strokeStyle = g.level === 2 ? '#ffd23f' : '#ffffffcc'; c.setLineDash([16, 10]);
    c.lineDashOffset = reduced() ? 0 : -clock * 30;
    c.beginPath(); c.arc(g.x, g.y, g.r + pulse, 0, TAU); c.stroke();
    c.restore();
  }
  function drawLens(c, w, P, lx, ly, z, heat, demoMode, size, superOn) {
    var r = R * (size || 1);
    c.save();
    c.strokeStyle = INK; c.lineCap = 'round';
    var ha = Math.PI * 0.75, hx = lx + Math.cos(ha) * (r + 6), hy = ly + Math.sin(ha) * (r + 6);
    c.lineWidth = 30; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(ha) * 74, hy + Math.sin(ha) * 74); c.stroke();
    c.strokeStyle = superOn ? '#ffd23f' : '#c98a4a'; c.lineWidth = 20; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(ha) * 70, hy + Math.sin(ha) * 70); c.stroke();
    c.fillStyle = '#00000033'; c.beginPath(); c.arc(lx + 8, ly + 10, r + 6, 0, TAU); c.fill();
    c.restore();
    // the zoomed picture
    c.save();
    c.beginPath(); c.arc(lx, ly, r, 0, TAU); c.clip();
    c.translate(lx, ly); c.scale(z, z); c.translate(-lx, -ly);
    c.drawImage(P.scene, 0, 0, W, H);
    drawThings(c, w, lx, ly, r / z + 10);
    drawTargets(c, w);
    if (!demoMode) drawRing(c, w, 1 / z);
    c.restore();
    // glass shine, rim (warmer near the wanted thing) and the aim
    c.save();
    c.fillStyle = '#ffffff22'; c.beginPath(); c.ellipse(lx - r * 0.35, ly - r * 0.45, r * 0.4, r * 0.18, -0.6, 0, TAU); c.fill();
    c.lineWidth = 16; c.strokeStyle = INK; c.beginPath(); c.arc(lx, ly, r + 4, 0, TAU); c.stroke();
    var pulse = heat > 0.8 && !reduced() ? 1 + Math.sin(clock * 11) * 0.5 : 1;
    c.lineWidth = 9 * pulse; c.strokeStyle = demoMode || superOn ? '#ffd23f' : heatColor(heat); c.beginPath(); c.arc(lx, ly, r + 4, 0, TAU); c.stroke();
    if ((heat > 0.8 || superOn) && !demoMode) { c.shadowColor = superOn ? '#ffd23f' : heatColor(heat); c.shadowBlur = 18; c.stroke(); c.shadowBlur = 0; }
    c.strokeStyle = '#2a1d3a99'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(lx - 12, ly); c.lineTo(lx - 4, ly); c.moveTo(lx + 4, ly); c.lineTo(lx + 12, ly);
    c.moveTo(lx, ly - 12); c.lineTo(lx, ly - 4); c.moveTo(lx, ly + 4); c.lineTo(lx, ly + 12); c.stroke();
    c.restore();
  }
  function drawTray(c, w) {
    var n = w.targets.length, y = H - TRAY / 2 + 4, total = n * (CARD + GAP) + CARD * (BIG - 1);
    c.fillStyle = '#2a1d3ae6'; c.beginPath(); c.roundRect(W / 2 - total / 2 - 22, H - TRAY - 6, total + 32, TRAY + 26, 26); c.fill();
    for (var i = 0; i < n; i++) {
      var t = w.targets[i], cur = i === w.cur && !w.done, x = cardX(i, n), b = cardBump[i] || 0, fl = cardFlash[i] || 0;
      var s = (cur ? BIG : 1) * (1 + b * 0.18 + (fl ? Math.abs(Math.sin(fl * 9)) * 0.08 : 0));
      c.save(); c.translate(x, y - (cur ? 14 : 0)); c.scale(s, s);
      c.fillStyle = t.got ? '#5fd35a' : cur ? (fl ? '#fff3b0' : '#ffffff') : '#e6def0';
      c.strokeStyle = cur ? '#ffd23f' : INK; c.lineWidth = cur ? 6 : 4;
      c.beginPath(); c.roundRect(-CARD / 2, -CARD / 2, CARD, CARD, 18); c.fill(); c.stroke();
      if (cur) {
        // the speed of this find: a gold ring that runs out
        var k = Math.max(0, 1 - Math.max(0, w.wt - SZ.FAST) / Math.max(1, w.S.slow - SZ.FAST));
        if (!w.hinted) { c.strokeStyle = w.wt <= SZ.FAST ? '#ffd23f' : '#9fd8ff'; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, CARD / 2 + 9, -Math.PI / 2, -Math.PI / 2 + k * TAU); c.stroke(); }
      }
      if (!flies.some(function (f) { return f.i === i; })) {
        c.globalAlpha = t.got ? 0.85 : cur ? 1 : 0.7;
        A.thing(c, t.kind, SZ.COLORS[t.color], 0, 2, 28, 0);
        c.globalAlpha = 1;
      }
      if (t.got) {
        c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 3;
        c.beginPath(); c.arc(CARD / 2 - 12, -CARD / 2 + 12, 14, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#2f9e33'; c.font = '700 20px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('✓', CARD / 2 - 12, -CARD / 2 + 13);
      }
      c.restore();
    }
  }
  function drawHud(c, w) {
    c.save();
    c.fillStyle = '#2a1d3acc'; c.fillRect(0, 0, W, 70);
    c.font = '700 30px Fredoka, sans-serif'; c.textBaseline = 'middle';
    c.textAlign = 'right'; c.fillStyle = '#fff';
    c.fillText(hunt ? '⏱ صيد سريع · ' + ICONS[w.place] + ' ' + SZ.SCENES[w.place].name : ICONS[w.place] + ' ' + SZ.SCENES[w.place].name + ' ' + LTR(shortId(idx)), W - 84, 36);
    c.textAlign = 'center'; c.fillStyle = '#ffd23f';
    c.fillText(LTR('⭐ ' + w.score), W / 2, 36);
    if (w.combo >= 2) { c.fillStyle = '#ff9f1c'; c.font = '700 24px Fredoka, sans-serif'; c.fillText(LTR('×' + w.combo + ' 🔥'), W / 2 + 130, 37); }
    if (hunt) drawClock(c, 190, 36, 26, w.left, w.t);
    else { c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = '700 30px Fredoka, sans-serif'; c.fillText('🔍 ' + LTR(w.found + '/' + w.targets.length), 150, 36); }
    c.restore();
  }
  function drawClock(c, x, y, r, left, t) {
    var k = Math.max(0, Math.min(1, left / SZ.HUNT.start)), low = left < 10;
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = low ? '#ff4d4d' : '#5fd35a'; c.beginPath(); c.moveTo(x, y); c.arc(x, y, r - 4, -Math.PI / 2, -Math.PI / 2 + k * TAU); c.closePath(); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, r * 0.6, 0, TAU); c.fill();
    var pulse = low && !reduced() ? 1 + Math.abs(Math.sin(t * 6)) * 0.12 : 1;
    c.fillStyle = INK; c.font = '700 ' + Math.round(18 * pulse) + 'px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(String(Math.ceil(left)), x, y + 1);
  }
  function note(c, text, x, y) {
    c.save();
    c.font = '700 26px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    var tw = c.measureText(text).width + 40, bob = reduced() ? 0 : Math.sin(clock * 4) * 4;
    c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.roundRect(x - tw / 2, y - 24 + bob, tw, 48, 24); c.fill(); c.stroke();
    c.fillStyle = INK; c.fillText(text, x, y + bob + 1);
    c.restore();
  }
  function drawCoach(c) {
    if (coach) note(c, coach === 1 ? 'ابحث في الصورة عن الشيء الكبير في الأسفل! حرّك العدسة 👇' : 'حين تراه في العدسة… انقر عليه! 🖱', W / 2, H - TRAY - 44);
    else if (banner > 0 && world && !world.done) {
      c.save(); c.globalAlpha = Math.min(1, banner * 2); note(c, bannerText, W / 2, 110); c.restore();
    }
  }
  function drawPopups(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      c.lineWidth = 6; c.lineJoin = 'round'; c.strokeStyle = INK; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  function render() {
    var live = screen === 'title' || screen === 'map' || screen === 'album' || screen === 'play';
    if (!live && !dirty) return;
    dirty = false;
    var c = ctx;
    if (screen === 'title' || screen === 'map' || screen === 'album' || !world) {
      if (!demo) stepDemo(0);
      var dw = demo.w, DP = pics(dw);
      c.drawImage(DP.full, 0, 0, W, H);
      drawTargets(c, dw);
      drawLens(c, dw, DP, demo.lens.x, demo.lens.y, 2.2, 0, true, 1, false);
      fx.draw(c);
      return;
    }
    var w = world, P = pics(w);
    c.save();
    c.translate(shake.x, shake.y);
    c.drawImage(P.full, 0, 0, W, H);
    drawTargets(c, w);
    drawRing(c, w, 1);
    for (var m = 0; m < marks.length; m++) {
      var k = marks[m];
      c.save(); c.globalAlpha = Math.min(1, k.life * 2); c.strokeStyle = '#ff4d4d'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(k.x - 12, k.y - 12); c.lineTo(k.x + 12, k.y + 12); c.moveTo(k.x + 12, k.y - 12); c.lineTo(k.x - 12, k.y + 12); c.stroke(); c.restore();
    }
    if (!w.done) drawLens(c, w, P, lens.x, lens.y, lens.show, SZ.heat(w, lens.x, lens.y), false, lens.size, w.superT > 0);
    c.restore();
    drawHud(c, w);
    drawTray(c, w);
    for (var f = 0; f < flies.length; f++) {
      var fl = flies[f], e = 1 - Math.pow(1 - fl.t, 3), tx = cardX(fl.i, w.targets.length), ty = H - TRAY / 2 + 4;
      var x = fl.x + (tx - fl.x) * e, y = fl.y + (ty - fl.y) * e - Math.sin(fl.t * Math.PI) * 120;
      A.thing(c, fl.kind, fl.color, x, y, fl.r + (28 - fl.r) * e, fl.t * TAU);
    }
    fx.draw(c);
    drawPopups(c);
    drawCoach(c);
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  window.__game = {
    get state() {
      var w = world, ring = w && SZ.ring(w);
      return {
        screen: screen, round: idx, hunt: hunt, id: w ? (hunt ? 'hunt' : shortId(idx)) : '', place: w ? w.place : placeOf(idx),
        time: w ? Math.round(w.t * 1000) / 1000 : 0,
        lens: { on: lens.on, x: r1(lens.x), y: r1(lens.y), z: lens.z }, zmin: SZ.Z_MIN, zmax: SZ.Z_MAX,
        found: w ? w.found : 0, total: w ? w.targets.length : 0, moves: w ? w.clicks : 0, wrong: w ? w.wrong : 0, hints: w ? w.hints : 0,
        wanted: w && !w.done ? w.cur : -1, wt: w ? r1(w.wt) : 0, help: w ? w.help : 0, ring: ring ? { x: r1(ring.x), y: r1(ring.y), r: ring.r } : null,
        score: w ? w.score : 0, combo: w ? w.combo : 0, super: !!(w && w.superT > 0), left: w && hunt ? r1(w.left) : 0, page: w ? w.page : 0,
        movers: w ? w.targets.filter(function (t) { return t.move; }).map(function (t) { var p = SZ.pos(t, w.t); return { x: r1(p.x), y: r1(p.y), got: t.got }; }) : [],
        done: !!(w && w.done), stars: settled && !settled.hunt ? settled.stars : 0, coach: coach, tier: dda.tier,
        hintReady: !!(w && !w.done && w.help < 2), fx: fx.list.length
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return world; },
    // Where target i is now, in game coordinates.
    target: function (i) { var t = world.targets[i], p = SZ.pos(t, world.t); return { x: p.x, y: p.y, r: t.r, got: t.got, kind: t.kind, color: t.color }; },
    point: function (x, y) { var r = canvas.getBoundingClientRect(); return { x: r.left + x * view.scale, y: r.top + y * view.scale }; }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

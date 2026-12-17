/* ابحث وكبّر — screens, the lens (mouse, wheel and keys), hints, the coach, sound, saves and
 * statistics around the pure rules (engine.js) and the drawing (art.js). Kit.dda sets how
 * crowded and how small each round is when it starts. */
(function () {
  'use strict';
  var Kit = window.Kit, SZ = window.SZ, A = SZ.art, J = Kit.juice;
  var W = SZ.W, H = SZ.H, TOP = SZ.TOP, TRAY = SZ.TRAY, R = SZ.LENS_R, TAU = Math.PI * 2;
  var ROUNDS = SZ.ROUNDS, HINT_CD = 10, Z_STEP = 0.4;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('game');
  var picVersion = 0;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { picVersion++; } });
  var ctx = view.ctx;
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
  var screen = 'title', idx = 0, world = null, roundOpen = false, celebrate = 0, cardT = 0, settled = null;
  var lens = { x: W / 2, y: (TOP + H - TRAY) / 2, z: SZ.Z_MIN, show: SZ.Z_MIN, on: true };
  var pointer = { inside: false, x: 0, y: 0 }, moved = 0;
  var hintCharge = 0, hintRing = null, lastFind = 0, combo = 0, coach = 0, nudge = 0;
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

  /* ------------------------------------------------------------ pictures (cached per round and size) */
  function pics(w) {
    var k = Math.min(2, Math.max(1, canvas.width / W));
    if (!w.pics || w.pics.v !== picVersion) {
      var scene = document.createElement('canvas');
      scene.width = Math.round(W * k); scene.height = Math.round(H * k);
      var c = scene.getContext('2d');
      c.scale(k, k);
      A.scene(c, SZ.SCENES[w.scene].id);
      var full = document.createElement('canvas');
      full.width = scene.width; full.height = scene.height;
      var f = full.getContext('2d');
      f.drawImage(scene, 0, 0);
      f.scale(k, k);
      w.decoys.forEach(function (d) { A.thing(f, d.kind, SZ.COLORS[d.color], d.x, d.y, d.r, d.rot); });
      w.pics = { v: picVersion, scene: scene, full: full };
    }
    return w.pics;
  }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', album: 'scrAlbum', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = $('btnHint').hidden = s !== 'play';
    canvas.style.cursor = s === 'play' ? 'none' : '';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'album') paintAlbum();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    var n = nextRound();
    $('playLabel').textContent = SZ.SCENES[placeOf(n)].name + ' ' + LTR(shortId(n));
    $('titleStars').textContent = SZ.totalStars(save) + '⭐';
    $('titleStickers').textContent = save.stickers.length + '/' + SZ.KINDS.length;
    $('albumNew').hidden = save.stickers.length <= store.get('albumSeen', 0);
  }
  function paintMap() {
    var open = SZ.unlocked(save), html = '';
    $('mapStars').textContent = SZ.totalStars(save) + '⭐';
    for (var p = 0; p < SZ.SCENES.length; p++) {
      html += '<div class="place"><h3>' + ['🌳', '🏖', '🧸', '🚀'][p] + ' ' + SZ.SCENES[p].name + '</h3><div class="lv">';
      for (var r = 0; r < ROUNDS; r++) {
        var i = p * ROUNDS + r, st = save.stars[i];
        html += '<button type="button" class="lvl' + (i === idx ? ' cur' : '') + '" data-round="' + i + '"' + (i > open ? ' disabled' : '') + '>' +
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
  function start(i) {
    closeRound();
    idx = Kit.clamp(i, 0, SZ.COUNT - 1);
    world = SZ.create(placeOf(idx), roundOf(idx), dda.level, 1 + Math.floor(Math.random() * 1e9));
    celebrate = 0; settled = null; hintRing = null; hintCharge = 0.5; lastFind = 0; combo = 0; nudge = 0;
    popups.length = marks.length = flies.length = 0; cardBump = []; cardFlash = []; fx.clear();
    lens.z = lens.show = SZ.Z_MIN; lens.on = true;
    if (!pointer.inside) { lens.x = W / 2; lens.y = (TOP + H - TRAY) / 2; }
    moved = 0;
    coach = !save.coach && idx === 0 ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round('w' + (placeOf(idx) + 1) + '-' + (roundOf(idx) + 1));
    Kit.track.tier(dda.tier);
    Kit.keys.reset();
    setScreen('play');
    paintHint();
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(stars) {
    if (!roundOpen) return;
    roundOpen = false;
    var w = world;
    Kit.stats.end('win', stars);
    dda.result(stars === 3 ? (w.t < 45 ? 1 : 0.85) : stars === 2 ? 0.6 : 0.3);
    var kinds = w.targets.map(function (t) { return t.kind; });
    settled = { stars: stars, time: w.t, wrong: w.wrong, hints: w.hints, news: SZ.record(save, idx, { stars: stars, time: Math.max(0.1, w.t) }, kinds) };
    if (coach) endCoach();
    fresh = false;
    persist();
  }
  function endCoach() { coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled;
    $('resTitle').textContent = r.stars === 3 ? 'عين الصقر! 🦅' : r.stars === 2 ? 'وجدتها كلها! 🔍' : 'أحسنت! 🔍';
    $('resSub').textContent = SZ.SCENES[placeOf(idx)].name + ' · ' + LTR(shortId(idx));
    var stars = $('resStars').children;
    for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
    $('resTime').textContent = r.time.toFixed(1);
    $('resWrong').textContent = String(r.wrong);
    $('resHints').textContent = String(r.hints);
    var news = '';
    if (r.news.opened >= 0 && r.news.opened % ROUNDS === 0) news = 'مكان جديد: ' + SZ.SCENES[placeOf(r.news.opened)].name + '!';
    else if (r.news.stickers.length) news = 'ملصقات جديدة في ألبومك: ' + LTR('+' + r.news.stickers.length) + ' 📒';
    else if (r.news.newBest) news = 'أسرع من قبل! ⏱';
    $('resNews').hidden = !news;
    $('resNews').textContent = news;
    $('resNext').hidden = idx >= SZ.COUNT - 1;
    $('resAgain').textContent = r.stars < 3 ? '↻ حاول بنجوم أكثر' : '↻ مرة أخرى';
    cardT = 0;
    setScreen('result');
    if (J) for (var s = 1; s <= r.stars; s++) J.star(s);
  }

  function pause() {
    if (screen !== 'play') return;
    Kit.keys.reset();
    setScreen('pause');
  }
  function resume() { if (screen === 'pause') setScreen('play'); }
  function toMap() { closeRound(); setScreen('map'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); } });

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
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (e.repeat) return;
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map' || screen === 'album') setScreen('title');
      else if (screen === 'result' && c === 'Escape') setScreen('map');
      return;
    }
    if (screen === 'play') {
      if (c === 'Space' || c === 'Enter' || c === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) look(); }
      else if (c === 'Equal' || c === 'NumpadAdd' || c === 'KeyE') zoom(1);
      else if (c === 'Minus' || c === 'NumpadSubtract' || c === 'KeyQ') zoom(-1);
      else if (c === 'KeyH' && !e.repeat) useHint();
      else if (c === 'KeyR' && !e.repeat) start(idx);
      return;
    }
    if (e.repeat) return;
    if (screen === 'title' && (c === 'Enter' || c === 'NumpadEnter' || c === 'Space')) { e.preventDefault(); start(nextRound()); }
    else if (screen === 'pause' && (c === 'Space' || c === 'Enter')) { e.preventDefault(); resume(); }
    else if (screen === 'pause' && c === 'KeyR') start(idx);
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') start(idx);
      else if ((c === 'Enter' || c === 'NumpadEnter') && !$('resNext').hidden) { e.preventDefault(); start(idx + 1); }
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
    var hb = $('btnHint'), ready = hintCharge >= 1 && !!world && !world.done;
    $('hintFill').style.height = Math.round(hintCharge * 100) + '%';
    if (hb.classList.contains('ready') !== ready) hb.classList.toggle('ready', ready);
    hb.disabled = !ready;
  }
  function useHint() {
    if (!world || world.done || hintCharge < 1) return;
    var h = SZ.hint(world, lens.x, lens.y);
    if (!h) return;
    hintCharge = 0; nudge = 0;
    hintRing = { x: h.x, y: h.y, r: h.r, index: h.index, life: 4 };
    cardFlash[h.index] = 1.2;
    paintHint();
    if (J) J.chime(2);
  }

  $('btnPlay').addEventListener('click', function () { start(nextRound()); });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setScreen('map'); });
  $('btnAlbum').addEventListener('click', function () { if (J) J.tap(); setScreen('album'); });
  $('mapBack').addEventListener('click', function () { setScreen('title'); });
  $('albumBack').addEventListener('click', function () { setScreen('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnHint').addEventListener('click', function () { useHint(); try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } });
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(idx); });
  $('btnHome').addEventListener('click', toMap);
  $('resAgain').addEventListener('click', function () { start(idx); });
  $('resNext').addEventListener('click', function () { start(idx + 1); });
  $('resMap').addEventListener('click', function () { setScreen('map'); });
  $('places').addEventListener('click', function (e) {
    var b = e.target.closest('[data-round]');
    if (b && !b.disabled) start(Number(b.dataset.round));
  });

  /* ------------------------------------------------------------ the tray */
  var CARD = 92, GAP = 14;
  function cardX(i, n) { var total = n * CARD + (n - 1) * GAP; return W / 2 + total / 2 - CARD / 2 - i * (CARD + GAP); }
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
  var YAY = ['وجدته!', 'رائع!', 'ممتاز!', 'عين الصقر!'];
  function handleEvents(w) {
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i];
      if (e.type === 'found') {
        Kit.track.hit();
        var T = w.targets[e.index];
        combo = w.t - lastFind < 4 && e.found > 1 ? combo + 1 : 0;
        lastFind = w.t;
        nudge = 0;
        if (hintRing && hintRing.index === e.index) hintRing = null;
        if (J) { J.coin(e.found); if (combo) J.streak(combo + 1); }
        fx.burst(e.x, e.y, { count: 26, colors: ['#ffd23f', '#fff', SZ.COLORS[T.color], '#5fd35a'], speed: 300, gravity: 260, life: 0.7 });
        popup(e.x, e.y - 50, combo ? 'سريع! ⚡' : YAY[(e.found - 1) % YAY.length], '#fff27a', 34);
        flies.push({ i: e.index, kind: T.kind, color: SZ.COLORS[T.color], x: e.x, y: e.y, r: T.r * lens.show, t: 0 });
        if (coach) endCoach();
      } else if (e.type === 'twin') {
        Kit.track.miss();
        if (J) J.tap();
        shake.add(4);
        popup(e.x, e.y - 46, 'الشكل صحيح… واللون؟', '#ffb3d9', 26);
        for (var k = 0; k < w.targets.length; k++) if (!w.targets[k].got && w.targets[k].kind === e.kind) cardFlash[k] = 1.2;
      } else if (e.type === 'wrong') {
        Kit.track.miss();
        if (J) J.error();
        shake.add(3);
        marks.push({ x: e.x, y: e.y, life: 0.6 });
      } else if (e.type === 'done') {
        celebrate = 1.6;
        if (J) J.levelUp();
        fx.burst(W / 2, H / 2, { count: 70, colors: ['#ffd23f', '#3da9ff', '#ff7ad9', '#5fd35a', '#fff'], speed: 480, gravity: 320, life: 1.3 });
        popup(W / 2, H / 2 - 40, e.stars === 3 ? 'عين الصقر! 🦅' : 'وجدتها كلها! 🎉', '#fff27a', 50);
        settle(e.stars);
      }
    }
    w.ev.length = 0;
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    cardT += dt; // game time on the result card: a held key cannot skip it, however slow the PC
    if (screen === 'title' || screen === 'map' || screen === 'album') { stepDemo(dt); return; }
    if (screen !== 'play' || !world) return;
    var K = Kit.keys, kx = (K.anyDown(['ArrowRight', 'KeyD']) ? 1 : 0) - (K.anyDown(['ArrowLeft', 'KeyA']) ? 1 : 0);
    var ky = (K.anyDown(['ArrowDown', 'KeyS']) ? 1 : 0) - (K.anyDown(['ArrowUp', 'KeyW']) ? 1 : 0);
    if (kx || ky) aim(lens.x + kx * 430 * dt, lens.y + ky * 430 * dt);
    lens.show += (lens.z - lens.show) * Math.min(1, dt * 12);
    if (!world.done) {
      SZ.step(world, dt);
      hintCharge = Math.min(1, hintCharge + dt / HINT_CD);
      nudge += dt;
      if (coach === 1 && moved > 160) coach = 2;
      if (coach) Kit.stats.busy();
    } else {
      celebrate -= dt;
      Kit.stats.busy();
      if (celebrate <= 0 && settled) showResult();
    }
    handleEvents(world);
    if (hintRing) { hintRing.life -= dt; if (hintRing.life <= 0) hintRing = null; }
    for (var i = flies.length - 1; i >= 0; i--) { flies[i].t += dt / 0.55; if (flies[i].t >= 1) { cardBump[flies[i].i] = 1; flies.splice(i, 1); } }
    for (var j = 0; j < cardBump.length; j++) if (cardBump[j]) cardBump[j] = Math.max(0, cardBump[j] - dt * 3);
    for (var f = 0; f < cardFlash.length; f++) if (cardFlash[f]) cardFlash[f] = Math.max(0, cardFlash[f] - dt);
    for (var m = marks.length - 1; m >= 0; m--) { marks[m].life -= dt; if (marks[m].life <= 0) marks.splice(m, 1); }
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 30 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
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
    SZ.step(w, dt);
    if (w.done) { demo.left -= dt; w.ev.length = 0; fx.update(dt); return; }
    var tg = null;
    for (var i = 0; i < w.targets.length; i++) if (!w.targets[i].got) { tg = w.targets[i]; break; }
    var to = SZ.pos(tg, w.t), d = Math.hypot(to.x - L.x, to.y - L.y), sp = 260 * dt;
    if (d > sp) { L.x += (to.x - L.x) / d * sp; L.y += (to.y - L.y) / d * sp; }
    else if ((demo.wait -= dt) <= 0) {
      SZ.click(w, to.x, to.y);
      fx.burst(to.x, to.y, { count: 16, colors: ['#ffd23f', '#fff'], speed: 220, gravity: 200, life: 0.6 });
      demo.wait = 0.6;
      if (w.done) demo.left = 1.6;
      w.ev.length = 0;
    }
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
  function drawTargets(c, w, wob) {
    for (var i = 0; i < w.targets.length; i++) {
      var t = w.targets[i];
      if (t.got) continue;
      var p = SZ.pos(t, w.t);
      A.thing(c, t.kind, SZ.COLORS[t.color], p.x, p.y, t.r, t.rot + (t.move ? Math.sin(w.t * 5 + i) * 0.12 * wob : 0));
    }
  }
  function drawLens(c, w, P, lx, ly, z, heat, demoMode) {
    // shadow and handle
    c.save();
    c.strokeStyle = '#2a1d3a'; c.lineCap = 'round';
    var ha = Math.PI * 0.75, hx = lx + Math.cos(ha) * (R + 6), hy = ly + Math.sin(ha) * (R + 6);
    c.lineWidth = 30; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(ha) * 74, hy + Math.sin(ha) * 74); c.stroke();
    c.strokeStyle = '#c98a4a'; c.lineWidth = 20; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + Math.cos(ha) * 70, hy + Math.sin(ha) * 70); c.stroke();
    c.fillStyle = '#00000033'; c.beginPath(); c.arc(lx + 8, ly + 10, R + 6, 0, TAU); c.fill();
    c.restore();
    // the zoomed picture
    c.save();
    c.beginPath(); c.arc(lx, ly, R, 0, TAU); c.clip();
    c.translate(lx, ly); c.scale(z, z); c.translate(-lx, -ly);
    c.drawImage(P.scene, 0, 0, W, H);
    drawThings(c, w, lx, ly, R / z + 10);
    drawTargets(c, w, 1);
    if (hintRing && !demoMode) drawHint(c, 1 / z);
    c.restore();
    // glass shine, rim (warmer near something to find) and the aim
    c.save();
    c.fillStyle = '#ffffff22'; c.beginPath(); c.ellipse(lx - R * 0.35, ly - R * 0.45, R * 0.4, R * 0.18, -0.6, 0, TAU); c.fill();
    c.lineWidth = 16; c.strokeStyle = '#2a1d3a'; c.beginPath(); c.arc(lx, ly, R + 4, 0, TAU); c.stroke();
    var pulse = heat > 0.8 && !Kit.motion.reduced() ? 1 + Math.sin(performance.now() / 90) * 0.5 : 1;
    c.lineWidth = 9 * pulse; c.strokeStyle = demoMode ? '#ffd23f' : heatColor(heat); c.beginPath(); c.arc(lx, ly, R + 4, 0, TAU); c.stroke();
    if (heat > 0.8 && !demoMode) { c.shadowColor = heatColor(heat); c.shadowBlur = 18; c.stroke(); c.shadowBlur = 0; }
    c.strokeStyle = '#2a1d3a99'; c.lineWidth = 3;
    c.beginPath(); c.moveTo(lx - 12, ly); c.lineTo(lx - 4, ly); c.moveTo(lx + 4, ly); c.lineTo(lx + 12, ly);
    c.moveTo(lx, ly - 12); c.lineTo(lx, ly - 4); c.moveTo(lx, ly + 4); c.lineTo(lx, ly + 12); c.stroke();
    c.restore();
  }
  function drawHint(c, scale) {
    var h = hintRing, a = Math.min(1, h.life), pulse = Kit.motion.reduced() ? 0 : Math.sin(performance.now() / 160) * 6;
    c.save();
    c.globalAlpha = a;
    c.lineWidth = 6 * (scale || 1) + 2; c.strokeStyle = '#ffd23f'; c.setLineDash([16, 10]);
    c.beginPath(); c.arc(h.x, h.y, h.r + pulse, 0, TAU); c.stroke();
    c.restore();
  }
  function drawTray(c, w) {
    var n = w.targets.length, y = H - TRAY / 2 + 2;
    c.fillStyle = '#2a1d3ae6'; c.beginPath(); c.roundRect(W / 2 - (n * (CARD + GAP)) / 2 - 24, H - TRAY + 2, n * (CARD + GAP) + 34, TRAY + 20, 26); c.fill();
    for (var i = 0; i < n; i++) {
      var t = w.targets[i], x = cardX(i, n), b = cardBump[i] || 0, fl = cardFlash[i] || 0, s = 1 + b * 0.18 + (fl ? Math.abs(Math.sin(fl * 9)) * 0.08 : 0);
      c.save(); c.translate(x, y); c.scale(s, s);
      c.fillStyle = t.got ? '#5fd35a' : fl ? '#fff3b0' : '#fff';
      c.strokeStyle = fl ? '#ffd23f' : '#2a1d3a'; c.lineWidth = fl ? 6 : 4;
      c.beginPath(); c.roundRect(-CARD / 2, -CARD / 2, CARD, CARD, 20); c.fill(); c.stroke();
      if (!flies.some(function (f) { return f.i === i; })) {
        c.globalAlpha = t.got ? 0.85 : 1;
        A.thing(c, t.kind, SZ.COLORS[t.color], 0, 2, 30, 0);
        c.globalAlpha = 1;
      }
      if (t.got) {
        c.fillStyle = '#fff'; c.strokeStyle = '#2a1d3a'; c.lineWidth = 3;
        c.beginPath(); c.arc(CARD / 2 - 12, -CARD / 2 + 12, 15, 0, TAU); c.fill(); c.stroke();
        c.fillStyle = '#2f9e33'; c.font = '700 22px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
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
    c.fillText(['🌳', '🏖', '🧸', '🚀'][w.scene] + ' ' + SZ.SCENES[w.scene].name + ' ' + LTR(shortId(idx)), W - 84, 36);
    c.textAlign = 'center';
    c.fillStyle = '#ffd23f'; c.fillText('🔍 ' + LTR(w.found + '/' + w.targets.length), W / 2, 36);
    c.textAlign = 'left'; c.fillStyle = '#fff';
    c.fillText('⏱ ' + LTR(Math.floor(w.t)), 150, 36);
    c.restore();
  }
  function drawCoach(c) {
    var text = coach === 1 ? 'هذه الأشياء مخبأة في الصورة! حرّك العدسة لتبحث 👇' : 'حين تراه في العدسة… انقر عليه! 🖱';
    if (!coach && nudge > 18 && hintCharge >= 1 && world && !world.done) text = '← جرّب التلميح 💡';
    else if (!coach) return;
    c.save();
    c.font = '700 26px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    var tw = c.measureText(text).width + 40, x = coach ? W / 2 : 150 + tw / 2, y = coach === 1 ? H - TRAY - 40 : 104;
    var bob = Kit.motion.reduced() ? 0 : Math.sin(performance.now() / 250) * 4;
    c.fillStyle = '#fff'; c.strokeStyle = '#2a1d3a'; c.lineWidth = 4;
    c.beginPath(); c.roundRect(x - tw / 2, y - 24 + bob, tw, 48, 24); c.fill(); c.stroke();
    c.fillStyle = '#2a1d3a'; c.fillText(text, x, y + bob + 1);
    c.restore();
  }
  function drawPopups(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      c.lineWidth = 6; c.strokeStyle = '#2a1d3a'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  function render() {
    var c = ctx;
    if (screen === 'title' || screen === 'map' || screen === 'album' || !world) {
      if (!demo) stepDemo(0);
      var dw = demo.w, DP = pics(dw);
      c.drawImage(DP.full, 0, 0, W, H);
      drawTargets(c, dw, 1);
      drawLens(c, dw, DP, demo.lens.x, demo.lens.y, 2.2, 0, true);
      fx.draw(c);
      return;
    }
    var w = world, P = pics(w);
    c.save();
    c.translate(shake.x, shake.y);
    c.drawImage(P.full, 0, 0, W, H);
    drawTargets(c, w, 1);
    if (hintRing) drawHint(c, 1);
    for (var m = 0; m < marks.length; m++) {
      var k = marks[m];
      c.save(); c.globalAlpha = Math.min(1, k.life * 2); c.strokeStyle = '#ff4d4d'; c.lineWidth = 7; c.lineCap = 'round';
      c.beginPath(); c.moveTo(k.x - 12, k.y - 12); c.lineTo(k.x + 12, k.y + 12); c.moveTo(k.x + 12, k.y - 12); c.lineTo(k.x - 12, k.y + 12); c.stroke(); c.restore();
    }
    if (!w.done) drawLens(c, w, P, lens.x, lens.y, lens.show, SZ.heat(w, lens.x, lens.y), false);
    c.restore();
    drawHud(c, w);
    drawTray(c, w);
    for (var f = 0; f < flies.length; f++) {
      var fl = flies[f], e = 1 - Math.pow(1 - fl.t, 3), tx = cardX(fl.i, w.targets.length), ty = H - TRAY / 2 + 2;
      var x = fl.x + (tx - fl.x) * e, y = fl.y + (ty - fl.y) * e - Math.sin(fl.t * Math.PI) * 120;
      A.thing(c, fl.kind, fl.color, x, y, fl.r + (30 - fl.r) * e, fl.t * TAU);
    }
    fx.draw(c);
    drawPopups(c);
    drawCoach(c);
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  window.__game = {
    get state() {
      var w = world;
      return {
        screen: screen, round: idx, id: w ? shortId(idx) : '', place: placeOf(idx),
        time: w ? Math.round(w.t * 1000) / 1000 : 0,
        lens: { on: lens.on, x: r1(lens.x), y: r1(lens.y), z: lens.z }, zmin: SZ.Z_MIN, zmax: SZ.Z_MAX,
        found: w ? w.found : 0, total: w ? w.targets.length : 0, moves: w ? w.clicks : 0, wrong: w ? w.wrong : 0, hints: w ? w.hints : 0,
        movers: w ? w.targets.filter(function (t) { return t.move; }).map(function (t) { var p = SZ.pos(t, w.t); return { x: r1(p.x), y: r1(p.y), got: t.got }; }) : [],
        done: !!(w && w.done), stars: settled ? settled.stars : 0, coach: coach, tier: dda.tier,
        hintReady: hintCharge >= 1, hint: hintRing ? { x: r1(hintRing.x), y: r1(hintRing.y), r: hintRing.r, index: hintRing.index } : null,
        fx: fx.list.length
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

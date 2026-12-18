/* حديقة الكلمات — screens, the mouse and the letter keys, the bee, sound, saves and statistics
 * around the pure rules (engine.js) and the drawing (pics.js, art.js). Letters float up in
 * bubbles on both sides; the child clicks the missing one or types it. Kit.dda (one dial per
 * language) sets how many bubbles there are, how alike their letters look and how fast they
 * rise. «سباق الحروف» is the race against the clock. */
(function () {
  'use strict';
  var Kit = window.Kit, WG = window.WG, A = WG.art, J = Kit.juice;
  var W = WG.W, H = WG.H, TATWEEL = '\u0640', INK = '#1c2250';
  var WORLD_NAMES = ['الحيوانات', 'الطعام', 'البيت والمدرسة', 'في الخارج', 'كلمتان معًا'];
  var WORLD_ICONS = ['🐱', '🍎', '🏠', '☀️', '🎈'];
  var MODE_NAMES = { first: 'الحرف الأول', last: 'الحرف الأخير', one: 'الحرف الناقص', two: 'حرفان ناقصان', similar: 'حروف متشابهة', spell: 'اكتب الكلمة كلها' };
  var TINTS = ['#fff3bf', '#d3f9d8', '#d0ebff', '#ffe3e3', '#e5dbff', '#fff0f6'];
  var YAY = ['رائع!', 'ممتاز!', 'أحسنت!', 'برافو!', 'جميل!'];
  var CARD_Y = 196, CARD_S = 0.84, WORD_Y = 398, WORD_MAX = 440, RUSH_SLOTS = 10;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  function langName(L) { return L === 'en' ? 'English' : 'عربي'; }

  var canvas = $('game'), dirty = true;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { dirty = true; } });
  var ctx = view.ctx;
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; });
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton({ key: false }); // M is a letter in this game

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('word-garden');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = WG.loadSave(store.get('save', null));
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = { ar: Kit.dda('word-garden', { id: 'ar', start: 0.3, target: 0.75 }), en: Kit.dda('word-garden', { id: 'en', start: 0.3, target: 0.75 }) };

  /* ------------------------------------------------------------ state */
  var screen = 'title', lang = save.lang, mapLang = save.lang, idx = 0, rush = false, lv = null;
  var roundOpen = false, settled = null, celebrate = 0, resultAt = 0, clock = 0, coach = 0, banner = 0;
  var pointer = null, seen = {}, popped = {}, wobble = {}, shown = null, fades = [], pops = [], flights = [], popups = [], grow = [];
  var cardBounce = 0, scorePulse = 0, gapShake = 0, lastLayout = null, bloomAt = -1;
  var bee = { x: W / 2 + 240, y: 150, dir: -1 };

  function wl(i) { return { w: Math.floor(i / WG.LEVELS), l: i % WG.LEVELS }; }
  function shortId(i) { var p = wl(i); return (p.w + 1) + '-' + (p.l + 1); }
  function nextLevel(L) {
    if (fresh) return 0;
    var open = WG.unlocked(save, L), st = save[L].stars;
    for (var i = 0; i <= open; i++) if (!st[i]) return i;
    return open;
  }
  function reduced() { return Kit.motion.reduced(); }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    dirty = true;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
    else canvas.style.cursor = '';
  }
  function rushText(L) { return save.rush[L] ? '🏆 ' + LTR(save.rush[L]) : langName(L); }
  function paintTitle() {
    $('nextAr').textContent = 'المرحلة ' + LTR(shortId(nextLevel('ar')));
    $('nextEn').textContent = 'المرحلة ' + LTR(shortId(nextLevel('en')));
    $('titleFlowers').textContent = String(save.flowers);
    $('rushBest').textContent = rushText(lang);
  }
  function paintMap() {
    var L = mapLang, open = WG.unlocked(save, L), next = nextLevel(L), html = '';
    $('mapAr').classList.toggle('on', L === 'ar');
    $('mapEn').classList.toggle('on', L === 'en');
    $('mapStars').textContent = WG.totalStars(save, L) + '⭐';
    $('mapRushBest').textContent = rushText(L);
    for (var w = 0; w < WG.WORLDS; w++) {
      html += '<div class="world"><h3>' + WORLD_ICONS[w] + ' ' + WORLD_NAMES[w] + '</h3><div class="lv">';
      for (var l = 0; l < WG.LEVELS; l++) {
        var i = w * WG.LEVELS + l, st = save[L].stars[i];
        html += '<button type="button" class="lvl-btn' + (i === next ? ' next' : '') + '" data-level="' + i + '"' + (i > open ? ' disabled' : '') + ' title="' + MODE_NAMES[WG.plan(L, w, l).mode] + '">' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }

  /* ------------------------------------------------------------ a round */
  function seed() { return 1 + Math.floor(Math.random() * 1e9); }
  function begin(L) {
    closeRound();
    lang = L === 'en' ? 'en' : 'ar'; mapLang = lang;
    celebrate = 0; settled = null; seen = {}; popped = {}; wobble = {}; shown = null; fades = []; pops = []; flights = []; popups = [];
    cardBounce = 0; scorePulse = 0; gapShake = 0; bloomAt = -1; banner = 2.2;
    fx.clear();
  }
  function start(L, i) {
    begin(L);
    rush = false;
    idx = Kit.clamp(i, 0, WG.COUNT - 1);
    var p = wl(idx), d = dda[lang], plan = WG.plan(lang, p.w, p.l, d.level);
    coach = save.coach ? 0 : 1;
    if (coach) { plan.rise = Math.min(plan.rise, 30); banner = 0; Kit.stats.tutorial('start'); }
    if (reduced()) plan.rise = Math.round(plan.rise * 0.6);
    lv = WG.create(plan, seed());
    grow = lv.items.map(function () { return 0; });
    open(lang + ':w' + (p.w + 1) + '-' + (p.l + 1), d);
  }
  function startRush(L) {
    begin(L);
    rush = true; coach = 0;
    var d = dda[lang];
    lv = WG.createRush(lang, WG.rushWorlds(save, lang), seed(), d.level);
    if (reduced()) lv.plan.rise = Math.round(lv.plan.rise * 0.6);
    grow = [];
    open(lang + ':rush', d);
  }
  function open(id, d) {
    roundOpen = true;
    Kit.stats.round(id);
    Kit.track.tier(d.tier);
    Kit.keys.reset();
    setScreen('play');
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    if (rush) {
      Kit.stats.end('end', e.score);
      settled = { rush: true, score: e.score, words: e.words, errors: e.errors, news: WG.recordRush(save, lang, { score: e.score, words: e.words }) };
    } else {
      Kit.stats.end('win', e.stars);
      dda[lang].result(e.errors === 0 ? 1 : e.errors <= 2 ? 0.65 : 0.3);
      settled = { stars: e.stars, errors: e.errors, time: e.time, score: e.score, words: lv.items.length,
        news: WG.record(save, lang, idx, { stars: e.stars, time: Math.max(0.1, e.time), words: lv.items.length }) };
    }
    if (coach) endCoach();
    fresh = false;
    persist();
  }
  function endCoach() { coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled, news = '';
    $('resStars').hidden = !!r.rush;
    $('resScore').textContent = String(r.score);
    $('resErr').textContent = String(r.errors);
    $('resFlowers').textContent = '+' + r.words;
    if (r.rush) {
      $('resTitle').textContent = r.news.newBest ? 'رقم قياسي جديد! 🏆' : 'انتهى الوقت! ⏱';
      $('resSub').textContent = 'سباق الحروف · ' + langName(lang);
      $('resTimeLabel').textContent = 'كلمات';
      $('resTime').textContent = String(r.words);
      if (!r.news.newBest && r.news.best > 0) news = 'رقمك القياسي: ' + LTR(r.news.best);
      $('resAgain').textContent = '↻ سباق جديد';
      $('resNext').hidden = true;
    } else {
      var p = wl(idx);
      $('resTitle').textContent = r.stars === 3 ? 'بلا أي خطأ! 🌟' : r.stars === 2 ? 'أحسنت! 🌷' : 'نبتت الحديقة! 🌱';
      $('resSub').textContent = WORLD_NAMES[p.w] + ' · ' + LTR(shortId(idx)) + ' · ' + langName(lang);
      var stars = $('resStars').children;
      for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('resTimeLabel').textContent = 'الوقت';
      $('resTime').textContent = r.time.toFixed(1);
      if (r.news.opened >= 0 && r.news.opened % WG.LEVELS === 0) news = 'عالم جديد: ' + WORLD_NAMES[wl(r.news.opened).w] + '!';
      else if (r.news.newBest) news = 'أسرع من قبل! ⏱';
      else if (save.flowers >= 50 && save.flowers - r.words < 50) news = 'في حديقتك 50 زهرة! 🌸';
      else if (idx === WG.LEVELS - 1 && r.news.newStars) news = 'جرّب سباق الحروف! ⏱';
      $('resAgain').textContent = r.stars < 3 ? '↻ حاول بلا أخطاء' : '↻ مرة أخرى';
      $('resNext').hidden = idx >= WG.COUNT - 1;
    }
    $('resNews').hidden = !news;
    $('resNews').textContent = news;
    resultAt = clock;
    setScreen('result');
    if (J) { if (r.rush) J.levelUp(); else for (var s = 1; s <= r.stars; s++) J.star(s); }
  }
  function again() { if (rush) startRush(lang); else start(lang, idx); }
  function pause() { if (screen === 'play') { Kit.keys.reset(); setScreen('pause'); } }
  function resume() { if (screen === 'pause') setScreen('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); pointer = null; if (lv) lv.hover = -1; } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ input */
  canvas.addEventListener('pointermove', function (e) { pointer = view.toLogical(e.clientX, e.clientY); });
  canvas.addEventListener('pointerleave', function () { pointer = null; if (lv) lv.hover = -1; canvas.style.cursor = ''; });
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !lv || e.button > 0) return;
    pointer = view.toLogical(e.clientX, e.clientY);
    var b = WG.bubbleAt(lv, pointer.x, pointer.y);
    if (b) { WG.clickBubble(lv, b.id); handleEvents(); }
  });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code, enter = c === 'Enter' || c === 'NumpadEnter';
    if (c === 'Escape') {
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map') setScreen('title');
      else if (screen === 'result') { mapLang = lang; setScreen('map'); }
      return;
    }
    if (e.repeat) return;
    if (screen === 'play') {
      if (!lv || e.ctrlKey || e.altKey || e.metaKey) return;
      if (WG.KEYS[c] || (e.key && e.key.length === 1 && e.key !== ' ')) {
        e.preventDefault();
        if (WG.press(lv, { key: e.key, code: c, shift: e.shiftKey }) === 'none' && !lv.bloom && !lv.over) gapShake = 0.3;
        handleEvents();
      }
      return;
    }
    if (screen === 'title' && (enter || c === 'Space')) { e.preventDefault(); start(lang, nextLevel(lang)); }
    else if (screen === 'pause' && (enter || c === 'Space')) { e.preventDefault(); resume(); }
    // game time, not the wall clock: a held key cannot skip the card, however slow the PC is
    else if (screen === 'result' && clock - resultAt > 0.6) {
      if (c === 'KeyR') again();
      else if (enter) { e.preventDefault(); if (!rush && !$('resNext').hidden) start(lang, idx + 1); else again(); }
    }
  });
  document.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { var L = b.getAttribute('data-lang'); start(L, nextLevel(L)); });
  });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); mapLang = lang; setScreen('map'); });
  $('btnRush').addEventListener('click', function () { startRush(lang); });
  $('mapRush').addEventListener('click', function () { startRush(mapLang); });
  $('mapBack').addEventListener('click', function () { if (J) J.back(); setScreen('title'); });
  $('mapAr').addEventListener('click', function () { mapLang = 'ar'; if (J) J.toggle(true); paintMap(); });
  $('mapEn').addEventListener('click', function () { mapLang = 'en'; if (J) J.toggle(true); paintMap(); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', again);
  $('btnHome').addEventListener('click', function () { closeRound(); mapLang = lang; setScreen('map'); });
  $('resAgain').addEventListener('click', again);
  $('resNext').addEventListener('click', function () { start(lang, idx + 1); });
  $('resMap').addEventListener('click', function () { mapLang = lang; setScreen('map'); });
  $('worlds').addEventListener('click', function (e) {
    var b = e.target.closest('[data-level]');
    if (b && !b.disabled) start(mapLang, Number(b.dataset.level));
  });

  /* ------------------------------------------------------------ events → juice */
  function popup(x, y, text, color, size) {
    popups.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 34, life: 1.1 });
    if (popups.length > 6) popups.shift();
  }
  function moundX(k, n) { var gap = Math.min(150, 900 / n); return W / 2 + ((n - 1) / 2 - k) * gap; }
  function slotOf(k) { return rush ? { s: k % RUSH_SLOTS, n: RUSH_SLOTS } : { s: k, n: lv.items.length }; }
  function handleEvents() {
    if (!lv) return;
    for (var i = 0; i < lv.ev.length; i++) {
      var e = lv.ev[i];
      if (e.type === 'right') {
        Kit.track.hit();
        popped[e.bubble] = 1;
        var col = A.BUBBLE_COLORS[e.bubble % 6], gp = gapPos(e.gap);
        pops.push({ x: e.x, y: e.y, r: 54, color: col, k: 0 });
        flights.push({ gap: e.gap, item: e.item, t: 0, x0: e.x, y0: e.y, ch: e.ch });
        fx.burst(e.x, e.y, { count: 16, colors: [col, '#fff'], speed: 260, gravity: 200, life: 0.5 });
        popup(gp.x, WORD_Y - 78, (e.fast ? 'سريع! ' : '') + LTR('+' + e.pts), e.fast ? '#fff27a' : '#ffffff', 30);
        scorePulse = 1;
        if (J) { J.pop(0.6 + Math.min(0.4, e.combo * 0.05)); if (e.combo >= 3 && e.combo % 3 === 0) J.streak(e.combo); }
        if (coach) endCoach();
      } else if (e.type === 'wrong') {
        Kit.track.miss();
        wobble[e.bubble] = 0.45;
        if (!reduced()) shake.add(3);
        if (J) J.error();
      } else if (e.type === 'word') {
        cardBounce = 1;
        if (rush) grow.push(0);
        bloomAt = rush ? grow.length - 1 : e.item;
        var sl = slotOf(bloomAt), mx = moundX(sl.s, sl.n);
        if (J) J.chime(Math.min(4, 1 + Math.floor(lv.combo / 3)));
        popup(W / 2, WORD_Y + 96, e.clean ? YAY[(e.item + idx) % YAY.length] : 'نبتت! 🌱', '#fff27a', 44);
        if (rush) popup(W / 2 + 150, 92, LTR('+' + WG.RUSH.perWord) + ' ث', '#8ce99a', 30);
        fx.burst(mx, A.BED - 30, { count: 20, colors: [A.FLOWER_COLORS[bloomAt % 7], '#8ce99a', '#fff'], speed: 240, gravity: 220, life: 0.8 });
      } else if (e.type === 'over') {
        celebrate = rush ? 1.4 : WG.BLOOM + 1.1;
        if (rush) { popup(W / 2, 520, 'انتهى الوقت!', '#ff8fab', 60); if (J) J.fail(); }
        else { if (J) J.levelUp(); fx.burst(W / 2, 300, { count: 70, colors: A.FLOWER_COLORS, speed: 460, gravity: 300, life: 1.3 }); }
        settle(e);
      }
    }
    lv.ev.length = 0;
  }

  /* ------------------------------------------------------------ the word */
  // Splits the word into runs of letters and open gaps (keeping Arabic joins): an Arabic word
  // stays one joined run between its gaps, because a colour change would break the joins.
  function runs(it, flying) {
    var out = [], ar = lang === 'ar', open = {}, filled = {};
    it.gaps.forEach(function (g, k) { if (k < it.filled && !flying[g]) filled[g] = 1; else open[g] = k === it.filled ? 2 : 1; });
    var cur = null;
    for (var i = 0; i < it.text.length; i++) {
      var kind = open[i] ? 'gap' : filled[i] && !ar ? 'fill' : 'plain';
      if (kind === 'gap') { cur = null; out.push({ kind: 'gap', i: i, current: open[i] === 2 }); continue; }
      if (!cur || cur.kind !== kind) { cur = { kind: kind, from: i, text: '' }; out.push(cur); }
      cur.text += it.text[i]; cur.to = i;
    }
    // next to a gap, a tatweel keeps each letter in its joined shape and reaches to the box
    if (ar) out.forEach(function (r) {
      if (r.kind === 'gap') return;
      if (r.from > 0 && WG.joins(it.text[r.from - 1], it.text[r.from])) r.text = TATWEEL + r.text;
      if (WG.joins(it.text[r.to], it.text[r.to + 1])) r.text += TATWEEL;
    });
    return out;
  }
  function font(size) { return '700 ' + size + 'px Fredoka, sans-serif'; }
  function layoutWord(c, it, flying) {
    var R = runs(it, flying), textW = 0, gaps = 0;
    c.font = font(100);
    R.forEach(function (r) { if (r.kind === 'gap') gaps++; else textW += c.measureText(r.text).width; });
    var size = Math.max(48, Math.min(92, Math.floor((WORD_MAX - gaps * 14) / (textW / 100 + gaps * 0.78)))), boxW = size * 0.78, total = 0;
    c.font = font(size);
    R.forEach(function (r) { r.w = r.kind === 'gap' ? boxW + 14 : c.measureText(r.text).width; total += r.w; });
    var ar = lang === 'ar', x = ar ? W / 2 + total / 2 : W / 2 - total / 2;
    R.forEach(function (r) { if (ar) { x -= r.w; r.x = x; } else { r.x = x; x += r.w; } });
    return (lastLayout = { runs: R, size: size, boxW: boxW, item: lv.i });
  }
  function gapPos(gi) {
    if (lastLayout && lastLayout.item === lv.i) for (var i = 0; i < lastLayout.runs.length; i++) {
      var r = lastLayout.runs[i];
      if (r.kind === 'gap' && r.i === gi) return { x: r.x + r.w / 2, y: WORD_Y };
    }
    return { x: W / 2, y: WORD_Y };
  }
  function drawWord(c, it) {
    var flying = {};
    flights.forEach(function (f) { if (f.item === lv.i) flying[f.gap] = f; });
    var L = layoutWord(c, it, flying), ghost = WG.ghost(lv), want = WG.want(lv), complete = it.filled >= it.gaps.length;
    c.save();
    c.textBaseline = 'middle'; c.direction = lang === 'ar' ? 'rtl' : 'ltr';
    c.font = font(L.size);
    L.runs.forEach(function (r) {
      if (r.kind === 'gap') {
        var sx = r.current && gapShake > 0 && !reduced() ? Math.sin(gapShake * 70) * 8 : 0;
        var bx = r.x + 7 + sx, by = WORD_Y - L.size * 0.52, bw = L.boxW, bh = L.size * 1.0;
        var live = r.current && !lv.bloom && !lv.over, pulse = live && !reduced() ? Math.sin(clock * 6) * 0.5 + 0.5 : 0;
        c.fillStyle = live ? 'rgba(255,242,122,' + (0.55 + pulse * 0.3).toFixed(3) + ')' : '#ffffffaa';
        c.strokeStyle = live ? '#ff9f1c' : INK; c.lineWidth = live ? 6 : 4;
        c.setLineDash(live ? [] : [10, 8]);
        c.beginPath(); c.roundRect(bx, by, bw, bh, 16); c.fill(); c.stroke();
        c.setLineDash([]);
        c.textAlign = 'center';
        if (live && ghost && want) { c.globalAlpha = 0.3; c.fillStyle = INK; c.fillText(want, bx + bw / 2, WORD_Y); c.globalAlpha = 1; }
        var f = flying[r.i];
        if (f) {
          var k = Math.min(1, f.t), e = 1 - Math.pow(1 - k, 3);
          var x = f.x0 + (bx + bw / 2 - f.x0) * e, y = f.y0 + (WORD_Y - f.y0) * e - Math.sin(k * Math.PI) * 70;
          c.lineWidth = 8; c.strokeStyle = '#fff'; c.lineJoin = 'round'; c.strokeText(f.ch, x, y);
          c.fillStyle = '#2f9e44'; c.fillText(f.ch, x, y);
        }
        return;
      }
      var tx = lang === 'ar' ? r.x + r.w : r.x;
      c.textAlign = lang === 'ar' ? 'right' : 'left';
      c.lineWidth = 10; c.strokeStyle = '#fff'; c.lineJoin = 'round';
      c.strokeText(r.text, tx, WORD_Y);
      c.fillStyle = r.kind === 'fill' || complete ? '#2f9e44' : INK;
      c.fillText(r.text, tx, WORD_Y);
    });
    c.restore();
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    clock += dt;
    if (screen !== 'play' || !lv) return;
    WG.step(lv, dt);
    if (lv.bloom > 0 || coach) Kit.stats.busy();
    if (lv.over) {
      celebrate -= dt;
      Kit.stats.busy();
      if (celebrate <= 0 && settled) showResult();
    }
    handleEvents();
    // bubbles that leave (a new word, a new gap) fade out where they were
    if (shown !== lv.bubbles) {
      if (shown) {
        var keep = {};
        lv.bubbles.forEach(function (b) { keep[b.id] = 1; });
        shown.forEach(function (b) { if (!keep[b.id] && !popped[b.id]) fades.push({ x: b.x, y: b.y, r: b.r, ch: b.ch, id: b.id, k: 1 }); });
      }
      shown = lv.bubbles;
    }
    for (var i = 0; i < lv.bubbles.length; i++) { var id = lv.bubbles[i].id; seen[id] = Math.min(1, (seen[id] || 0) + dt * 4); }
    for (var w in wobble) { wobble[w] -= dt; if (wobble[w] <= 0) delete wobble[w]; }
    // the bubble under a still pointer changes as the bubbles float by
    var hov = -1;
    if (pointer && !lv.over) { var hb = WG.bubbleAt(lv, pointer.x, pointer.y); if (hb) hov = hb.id; }
    if (hov !== lv.hover) { lv.hover = hov; canvas.style.cursor = hov >= 0 ? 'pointer' : ''; if (hov >= 0 && J) J.hover(); }
    if (rush) for (var g = 0; g < grow.length; g++) grow[g] = Math.min(1, grow[g] + dt * 1.6);
    else for (var k = 0; k < lv.items.length; k++) if (k < lv.done) grow[k] = Math.min(1, grow[k] + dt * 1.6);
    tick(fades, function (f) { f.k -= dt * 3; return f.k > 0; });
    tick(pops, function (p) { p.k += dt * 3; return p.k < 1; });
    tick(flights, function (f) { f.t += dt / 0.3; return f.t < 1 && f.item === lv.i; });
    tick(popups, function (p) { p.life -= dt; p.y -= 26 * dt; return p.life > 0; });
    cardBounce = Math.max(0, cardBounce - dt * 2.2);
    scorePulse = Math.max(0, scorePulse - dt * 4);
    gapShake = Math.max(0, gapShake - dt);
    banner = Math.max(0, banner - dt);
    moveBee(dt);
    fx.update(dt);
    shake.update(dt);
    Kit.keys.endFrame();
  }
  function tick(list, keep) { for (var i = list.length - 1; i >= 0; i--) if (!keep(list[i])) list.splice(i, 1); }
  // The bee waits by the picture, flies to the right bubble when the child is stuck, and to
  // each new flower.
  function moveBee(dt) {
    var tx = W / 2 + 240, ty = 150 + Math.sin(clock * 2) * 12;
    if (lv.bloom > 0 && bloomAt >= 0) { var sl = slotOf(bloomAt); tx = moundX(sl.s, sl.n) + 46; ty = A.BED - 110; }
    else if (WG.nudge(lv)) {
      for (var i = 0; i < lv.bubbles.length; i++) {
        var b = lv.bubbles[i];
        if (b.ok && !b.gone) { tx = b.x + (b.x < W / 2 ? 78 : -78); ty = Kit.clamp(b.y - 40, 110, A.BED - 60); }
      }
    }
    if (reduced()) { bee.x = tx; bee.y = ty; return; }
    var k = Math.min(1, dt * 4), nx = bee.x + (tx - bee.x) * k;
    if (Math.abs(nx - bee.x) > 0.4) bee.dir = nx < bee.x ? -1 : 1;
    bee.x = nx; bee.y += (ty - bee.y) * k;
  }

  function render() {
    var live = screen === 'title' || screen === 'map' || screen === 'play';
    if (!live && !dirty) return;
    dirty = false;
    var c = ctx, k = Math.min(2, Math.max(1, canvas.width / W)), inGame = lv && screen !== 'title' && screen !== 'map';
    A.background(c, inGame && rush, k);
    if (!inGame) { drawGarden(c); return; }
    var it = WG.item(lv) || lv.items[lv.items.length - 1];
    c.save();
    c.translate(shake.x, shake.y);
    drawBed(c);
    drawBubbles(c);
    var bounce = reduced() ? 1 : 1 + Math.sin(cardBounce * Math.PI) * 0.08;
    A.card(c, it.pic, it.mod, W / 2, CARD_Y, CARD_S * bounce, TINTS[(lv.i + idx) % TINTS.length]);
    drawWord(c, it);
    A.bee(c, bee.x, bee.y, reduced() ? 0 : clock, 1.1, '', bee.dir);
    c.restore();
    fx.draw(c);
    drawHud(c);
    drawPopups(c);
    if (coach && !lv.bloom) drawCoach(c);
    else if (banner > 0 && !lv.over) drawBanner(c);
  }
  function drawBed(c) {
    if (rush) {
      var from = Math.max(0, grow.length - RUSH_SLOTS);
      for (var s = 0; s < RUSH_SLOTS; s++) A.mound(c, moundX(s, RUSH_SLOTS), A.BED + 30);
      for (var g = from; g < grow.length; g++) {
        var x = moundX(g % RUSH_SLOTS, RUSH_SLOTS);
        A.flower(c, x, A.BED + 26, grow[g], g, 0.8, reduced() ? 0 : Math.sin(clock * 2 + g) * 0.3 * grow[g]);
      }
      return;
    }
    var n = lv.items.length;
    for (var i = 0; i < n; i++) {
      var mx = moundX(i, n);
      A.mound(c, mx, A.BED + 30);
      A.flower(c, mx, A.BED + 26, grow[i], i + idx, 0.95, reduced() ? 0 : Math.sin(clock * 2 + i) * 0.3 * grow[i]);
    }
  }
  function drawBubbles(c) {
    var nudge = WG.nudge(lv), dim = lv.bloom > 0 || lv.over;
    for (var f = 0; f < fades.length; f++) {
      var fd = fades[f];
      c.save(); c.globalAlpha = 0.5 * fd.k; c.translate(fd.x, fd.y); c.scale(0.6 + 0.4 * fd.k, 0.6 + 0.4 * fd.k);
      A.bubble(c, 0, 0, fd.r, fd.ch, A.BUBBLE_COLORS[fd.id % 6], '', clock);
      c.restore();
    }
    for (var i = 0; i < lv.bubbles.length; i++) {
      var b = lv.bubbles[i];
      if (popped[b.id]) continue;
      var a = seen[b.id] || 0, hov = lv.hover === b.id && !b.gone && !dim;
      var s = (1 - Math.pow(1 - a, 3)) * (hov ? 1.1 : 1), wob = wobble[b.id] && !reduced() ? Math.sin(wobble[b.id] * 60) * 10 * wobble[b.id] : 0;
      var look = b.gone ? 'gone' : nudge && b.ok ? 'nudge' : hov ? 'hover' : '';
      if (s <= 0.01) continue;
      c.save();
      if (dim) c.globalAlpha = 0.4;
      c.translate(b.x + wob, b.y); c.scale(s, s);
      A.bubble(c, 0, 0, b.r, b.ch, A.BUBBLE_COLORS[b.id % 6], look, reduced() ? 0 : clock);
      c.restore();
    }
    for (var p = 0; p < pops.length; p++) A.pop(c, pops[p].x, pops[p].y, pops[p].r, pops[p].color, pops[p].k);
  }
  function pill(c, x, y, w, h, fill) { c.fillStyle = fill || '#1c2250cc'; c.beginPath(); c.roundRect(x, y, w, h, h / 2); c.fill(); }
  function drawHud(c) {
    c.save();
    c.textBaseline = 'middle'; c.textAlign = 'center';
    // the score, with the run of right answers beside it
    var sp = 1 + scorePulse * 0.12;
    c.save(); c.translate(W / 2, 38); c.scale(sp, sp);
    pill(c, -92, -26, 184, 52);
    c.font = font(30); c.fillStyle = '#fff'; c.fillText(LTR('⭐ ' + lv.score), 0, 2);
    c.restore();
    if (lv.combo >= 2) {
      var hot = lv.combo >= 5;
      pill(c, W / 2 - 214, 18, 108, 40, hot ? '#ff6b3dee' : '#ff9f1cdd');
      c.font = font(24); c.fillStyle = '#fff'; c.fillText(LTR('×' + lv.combo + (hot ? ' 🔥' : '')), W / 2 - 160, 39);
    }
    // where we are
    pill(c, W - 400, 12, 316, 52);
    c.font = font(26); c.fillStyle = '#fff'; c.textAlign = 'right';
    c.fillText(rush ? '⏱ سباق الحروف · ' + langName(lang) : WORLD_ICONS[wl(idx).w] + ' ' + WORLD_NAMES[wl(idx).w] + ' ' + LTR(shortId(idx)), W - 104, 39);
    c.restore();
    if (rush) A.clock(c, W / 2 + 150, 40, 34, lv.left, WG.RUSH.start, reduced() ? 0 : clock);
  }
  function drawPopups(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = font(p.size);
      c.lineWidth = 7; c.strokeStyle = INK; c.lineJoin = 'round'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }
  function note(c, text, y, alpha) {
    c.save();
    c.globalAlpha = alpha;
    c.font = font(26); c.textAlign = 'center'; c.textBaseline = 'middle';
    var tw = c.measureText(text).width + 44;
    c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.roundRect(W / 2 - tw / 2, y - 24, tw, 48, 24); c.fill(); c.stroke();
    c.fillStyle = INK; c.fillText(text, W / 2, y + 1);
    c.restore();
  }
  function drawBanner(c) {
    var text = rush ? 'أكمل أكبر عدد من الكلمات! كل كلمة تزيد الوقت ⏱' : LTR(shortId(idx)) + ' · ' + MODE_NAMES[lv.plan.mode];
    note(c, text, 500, Math.min(1, banner * 2));
  }
  function drawCoach(c) {
    note(c, 'انقر على الحرف الناقص أو اضغطه!', 500, 1);
    for (var i = 0; i < lv.bubbles.length; i++) {
      var b = lv.bubbles[i];
      if (!b.ok || b.gone) continue;
      var bob = reduced() ? 0 : Math.sin(clock * 5) * 8;
      c.save();
      c.font = '700 54px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top';
      c.fillText('👆', b.x + 10, b.y + b.r + 4 + bob);
      c.restore();
    }
  }
  // The title shows the child's own garden: one flower for every word ever finished.
  function drawGarden(c) {
    var n = Math.min(60, save.flowers), rand = WG.rng(17), still = reduced();
    for (var i = 0; i < n; i++) {
      var x = 40 + rand() * (W - 80), y = A.BED + 14 + rand() * 56;
      A.flower(c, x, y, 1, Math.floor(rand() * 7), 0.55 + rand() * 0.25, still ? 0 : Math.sin(clock * 1.5 + i) * 0.4);
    }
    var t = still ? 0 : clock;
    A.bee(c, W / 2 + Math.sin(t * 0.5) * 420, 200 + Math.sin(t * 1.3) * 60, t, 1.2, '', Math.cos(t * 0.5) < 0 ? -1 : 1);
  }

  /* ------------------------------------------------------------ test and debug hook */
  window.__game = {
    get state() {
      var it = lv && WG.item(lv), k = lv && screen === 'play' ? WG.need(lv) : null;
      return {
        screen: screen, lang: lang, rush: rush, level: idx, id: lv ? (rush ? 'rush' : shortId(idx)) : '', world: wl(idx).w,
        t: lv ? Math.round(lv.t * 1000) / 1000 : 0, keys: lv ? lv.keys : 0, errors: lv ? lv.errors : 0,
        item: lv ? lv.i : 0, pos: it ? it.filled : 0, word: it ? it.text : '', want: lv ? WG.want(lv) : '',
        need: k ? k.code : '', lit: k ? k.code : '', shift: !!(k && k.shift), done: lv ? lv.done : 0, words: lv ? (rush ? lv.done : lv.items.length) : 0,
        bubbles: lv ? lv.bubbles.map(function (b) { return b.ch; }) : [], gone: lv ? lv.bubbles.filter(function (b) { return b.gone; }).length : 0,
        score: lv ? lv.score : 0, combo: lv ? lv.combo : 0, left: lv && rush ? Math.round(lv.left * 10) / 10 : 0, hover: lv ? lv.hover : -1,
        nudge: !!(lv && WG.nudge(lv)), ghost: !!(lv && WG.ghost(lv)), over: !!(lv && lv.over), stars: settled && !settled.rush ? settled.stars : 0,
        coach: coach, mode: lv ? lv.plan.mode : '', tier: dda[lang].tier, flowers: save.flowers, bee: { x: Math.round(bee.x), y: Math.round(bee.y) }
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    level: function () { return lv; },
    // Bubble i as it is now, in game coordinates.
    bubble: function (i) { var b = lv.bubbles[i]; return { x: b.x, y: b.y, ch: b.ch, ok: b.ok, gone: b.gone, id: b.id }; },
    right: function () { for (var i = 0; i < lv.bubbles.length; i++) if (lv.bubbles[i].ok && !lv.bubbles[i].gone) return i; return -1; },
    point: function (x, y) { var r = canvas.getBoundingClientRect(); return { x: r.left + x * view.scale, y: r.top + y * view.scale }; }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

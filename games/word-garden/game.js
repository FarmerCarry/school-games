/* حديقة الكلمات — screens, bubbles under the mouse, letter keys, the coach, sound, saves and
 * statistics around the pure rules (engine.js) and the drawing (pics.js, art.js). Kit.dda
 * (one dial per language) sets how many bubbles there are and how alike their letters look. */
(function () {
  'use strict';
  var Kit = window.Kit, WG = window.WG, A = WG.art, J = Kit.juice;
  var W = WG.W, H = WG.H, TATWEEL = '\u0640', INK = '#1c2250';
  var WORLD_NAMES = ['الحيوانات', 'الطعام', 'البيت والمدرسة', 'في الخارج', 'كلمتان معًا'];
  var TINTS = ['#fff3bf', '#d3f9d8', '#d0ebff', '#ffe3e3', '#e5dbff', '#fff0f6'];
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('game');
  var bg = null;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { bg = null; } });
  var ctx = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton();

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
  var screen = 'title', lang = save.lang, mapLang = save.lang, idx = 0, lv = null, roundOpen = false, celebrate = 0, resultAt = 0, settled = null;
  var coach = 0, hover = -1, vis = [], dealt = null, pops = [], popups = [], grow = [], cardBounce = 0, lastLayout = null, combo = 0;
  var clock = 0;

  function wl(i) { return { w: Math.floor(i / WG.LEVELS), l: i % WG.LEVELS }; }
  function shortId(i) { var p = wl(i); return (p.w + 1) + '-' + (p.l + 1); }
  function nextLevel(L) {
    if (fresh) return 0;
    var open = WG.unlocked(save, L), st = save[L].stars;
    for (var i = 0; i <= open; i++) if (!st[i]) return i;
    return open;
  }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    $('nextAr').textContent = 'المرحلة ' + LTR(shortId(nextLevel('ar')));
    $('nextEn').textContent = 'المرحلة ' + LTR(shortId(nextLevel('en')));
    $('titleFlowers').textContent = String(save.flowers);
  }
  function paintMap() {
    var L = mapLang, open = WG.unlocked(save, L), next = nextLevel(L), html = '';
    $('mapAr').classList.toggle('on', L === 'ar');
    $('mapEn').classList.toggle('on', L === 'en');
    $('mapStars').textContent = WG.totalStars(save, L) + '⭐';
    for (var w = 0; w < WG.WORLDS; w++) {
      html += '<div class="world"><h3>' + ['🐱', '🍎', '🏠', '☀️', '🎈'][w] + ' ' + WORLD_NAMES[w] + '</h3><div class="lv">';
      for (var l = 0; l < WG.LEVELS; l++) {
        var i = w * WG.LEVELS + l, st = save[L].stars[i];
        html += '<button type="button" class="lvl-btn' + (i === next ? ' next' : '') + '" data-level="' + i + '"' + (i > open ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }

  /* ------------------------------------------------------------ a level */
  function start(L, i) {
    closeRound();
    lang = L === 'en' ? 'en' : 'ar'; mapLang = lang;
    idx = Kit.clamp(i, 0, WG.COUNT - 1);
    var p = wl(idx), d = dda[lang];
    lv = WG.create(WG.plan(lang, p.w, p.l, d.level), 1 + Math.floor(Math.random() * 1e9));
    celebrate = 0; settled = null; hover = -1; dealt = null; vis = []; pops = []; popups = []; combo = 0; cardBounce = 0;
    grow = lv.items.map(function () { return 0; });
    fx.clear();
    coach = save.coach ? 0 : 1;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round(lang + ':w' + (p.w + 1) + '-' + (p.l + 1));
    Kit.track.tier(d.tier);
    Kit.keys.reset();
    setScreen('play');
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    Kit.stats.end('win', e.stars);
    dda[lang].result(e.errors === 0 ? 1 : e.errors <= 2 ? 0.65 : 0.3);
    settled = { stars: e.stars, errors: e.errors, time: e.time, words: lv.items.length, news: WG.record(save, lang, idx, { stars: e.stars, time: Math.max(0.1, e.time), words: lv.items.length }) };
    if (coach) endCoach();
    fresh = false;
    persist();
  }
  function endCoach() { coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled, p = wl(idx);
    $('resTitle').textContent = r.stars === 3 ? 'بلا أي خطأ! 🌟' : r.stars === 2 ? 'أحسنت! 🌷' : 'نبتت الحديقة! 🌱';
    $('resSub').textContent = WORLD_NAMES[p.w] + ' · ' + LTR(shortId(idx)) + ' · ' + (lang === 'ar' ? 'عربي' : 'English');
    var stars = $('resStars').children;
    for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
    $('resTime').textContent = r.time.toFixed(1);
    $('resErr').textContent = String(r.errors);
    $('resFlowers').textContent = '+' + r.words;
    var news = '';
    if (r.news.opened >= 0 && r.news.opened % WG.LEVELS === 0) news = 'عالم جديد: ' + WORLD_NAMES[wl(r.news.opened).w] + '!';
    else if (r.news.newBest) news = 'أسرع من قبل! ⏱';
    else if (save.flowers >= 50 && save.flowers - r.words < 50) news = 'في حديقتك 50 زهرة! 🌸';
    $('resNews').hidden = !news;
    $('resNews').textContent = news;
    $('resNext').hidden = idx >= WG.COUNT - 1;
    $('resAgain').textContent = r.stars < 3 ? '↻ حاول بلا أخطاء' : '↻ مرة أخرى';
    resultAt = clock;
    setScreen('result');
    if (J) for (var s = 1; s <= r.stars; s++) J.star(s);
  }
  function pause() { if (screen === 'play') { Kit.keys.reset(); setScreen('pause'); } }
  function resume() { if (screen === 'pause') setScreen('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); hover = -1; } });

  /* ------------------------------------------------------------ layout */
  var BUB_Y = 560;
  function bubbleR(n) { return n > 4 ? 52 : 62; }
  function bubbleX(i, n) { var gap = n > 4 ? 150 : 190; return W / 2 + ((n - 1) / 2 - i) * gap; }
  function bubbleAt(x, y) {
    if (!lv) return -1;
    var n = lv.bubbles.length, r = bubbleR(n);
    for (var i = 0; i < n; i++) {
      var v = vis[i] || { y: 0 };
      if (!lv.bubbles[i].gone && Math.hypot(x - bubbleX(i, n), y - (BUB_Y + v.y)) < r + 8) return i;
    }
    return -1;
  }

  /* ------------------------------------------------------------ input */
  canvas.addEventListener('pointermove', function (e) {
    if (screen !== 'play') return;
    var p = view.toLogical(e.clientX, e.clientY), h = bubbleAt(p.x, p.y);
    if (h !== hover) { hover = h; canvas.style.cursor = h >= 0 ? 'pointer' : ''; if (h >= 0 && J) J.hover(); }
  });
  canvas.addEventListener('pointerleave', function () { hover = -1; });
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !lv || e.button > 0) return;
    var p = view.toLogical(e.clientX, e.clientY), i = bubbleAt(p.x, p.y);
    if (i >= 0) { WG.clickBubble(lv, lv.bubbles[i].id); handleEvents(); }
  });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape') {
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map') setScreen('title');
      else if (screen === 'result') setScreen('map');
      return;
    }
    if (e.repeat) return;
    if (screen === 'play') {
      if (!lv || e.ctrlKey || e.altKey || e.metaKey) return;
      if (WG.KEYS[c] || (e.key && e.key.length === 1 && e.key !== ' ')) {
        e.preventDefault();
        WG.press(lv, { key: e.key, code: c, shift: e.shiftKey });
        handleEvents();
      }
      return;
    }
    if (screen === 'title' && (c === 'Enter' || c === 'NumpadEnter')) { e.preventDefault(); start(lang, nextLevel(lang)); }
    else if (screen === 'pause' && (c === 'Space' || c === 'Enter')) { e.preventDefault(); resume(); }
    // game time, not the wall clock: a held key cannot skip the card, however slow the PC is
    else if (screen === 'result' && clock - resultAt > 0.6) {
      if (c === 'KeyR') start(lang, idx);
      else if ((c === 'Enter' || c === 'NumpadEnter') && !$('resNext').hidden) { e.preventDefault(); start(lang, idx + 1); }
    }
  });
  document.querySelectorAll('[data-lang]').forEach(function (b) {
    b.addEventListener('click', function () { var L = b.getAttribute('data-lang'); start(L, nextLevel(L)); });
  });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); mapLang = lang; setScreen('map'); });
  $('mapBack').addEventListener('click', function () { setScreen('title'); });
  $('mapAr').addEventListener('click', function () { mapLang = 'ar'; if (J) J.toggle(true); paintMap(); });
  $('mapEn').addEventListener('click', function () { mapLang = 'en'; if (J) J.toggle(true); paintMap(); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(lang, idx); });
  $('btnHome').addEventListener('click', function () { closeRound(); mapLang = lang; setScreen('map'); });
  $('resAgain').addEventListener('click', function () { start(lang, idx); });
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
  var YAY = ['رائع!', 'ممتاز!', 'أحسنت!', 'برافو!', 'جميل!'];
  function handleEvents() {
    if (!lv) return;
    for (var i = 0; i < lv.ev.length; i++) {
      var e = lv.ev[i];
      if (e.type === 'right') {
        Kit.track.hit();
        var n = vis.length, bi = indexOfBubble(e.bubble), bx = bi >= 0 ? bubbleX(bi, n) : W / 2;
        var gp = gapPos(e.gap);
        fx.burst(bx, BUB_Y, { count: 18, colors: [A.BUBBLE_COLORS[e.bubble % 6], '#fff'], speed: 260, gravity: 200, life: 0.5 });
        pops.push({ gap: e.gap, item: e.item, t: 0, x0: bx, y0: BUB_Y, x1: gp.x, y1: gp.y, ch: e.ch });
        if (gp.x) fx.burst(gp.x, gp.y, { count: 12, colors: ['#8ce99a', '#fff27a'], speed: 180, gravity: 0, life: 0.45 });
        if (J) J.pop(0.7);
        if (coach) endCoach();
      } else if (e.type === 'wrong') {
        Kit.track.miss();
        var wi = indexOfBubble(e.bubble);
        if (wi >= 0 && vis[wi]) vis[wi].shake = 0.45;
        shake.add(3);
        if (J) J.error();
      } else if (e.type === 'word') {
        combo = e.clean ? combo + 1 : 0;
        cardBounce = 1;
        if (J) { J.chime(Math.min(4, 1 + combo)); if (combo >= 2) J.streak(combo); }
        popup(W / 2, 330, combo >= 3 ? 'بلا أخطاء ×' + LTR(combo) + ' 🔥' : YAY[(e.item + idx) % YAY.length], '#fff27a', 46);
        var mx = moundX(e.item, lv.items.length);
        fx.burst(mx, A.BED - 40, { count: 22, colors: [A.FLOWER_COLORS[e.item % 7], '#8ce99a', '#fff'], speed: 240, gravity: 220, life: 0.8 });
      } else if (e.type === 'next') {
        dealt = null;
      } else if (e.type === 'over') {
        celebrate = WG.BLOOM + 1.1;
        if (J) J.levelUp();
        fx.burst(W / 2, 300, { count: 70, colors: A.FLOWER_COLORS, speed: 460, gravity: 300, life: 1.3 });
        settle(e);
      }
    }
    lv.ev.length = 0;
  }
  function indexOfBubble(id) { for (var i = 0; i < lv.bubbles.length; i++) if (lv.bubbles[i].id === id) return i; return -1; }

  /* ------------------------------------------------------------ the word */
  var WORD_Y = 420;
  function wordFont(text) { var n = text.length; return n > 10 ? 64 : n > 7 ? 78 : 92; }
  // Splits the word into runs of letters, filled gaps and open gaps (keeping Arabic joins).
  function runs(it, popping) {
    var out = [], ar = lang === 'ar', open = {}, filled = {};
    it.gaps.forEach(function (g, k) { if (k < it.filled && !(popping && popping[g])) filled[g] = 1; else open[g] = k === it.filled ? 2 : 1; });
    var cur = null;
    for (var i = 0; i < it.text.length; i++) {
      // Arabic letters stay one joined run between gaps (a colour change would break joins)
      var kind = open[i] ? 'gap' : filled[i] && !ar ? 'fill' : 'plain';
      if (kind === 'gap') { cur = null; out.push({ kind: 'gap', i: i, current: open[i] === 2 }); continue; }
      if (!cur || cur.kind !== kind) { cur = { kind: kind, from: i, text: '' }; out.push(cur); }
      cur.text += it.text[i]; cur.to = i;
    }
    // Next to a gap, a tatweel keeps each letter in its joined shape and reaches to the box.
    if (ar) out.forEach(function (r) {
      if (r.kind === 'gap') return;
      if (r.from > 0 && WG.joins(it.text[r.from - 1], it.text[r.from])) r.text = TATWEEL + r.text;
      if (WG.joins(it.text[r.to], it.text[r.to + 1])) r.text += TATWEEL;
    });
    return out;
  }
  function layoutWord(c, it, popping) {
    var size = wordFont(it.text), R = runs(it, popping), total = 0, boxW = size * 0.78;
    c.font = '700 ' + size + 'px Fredoka, sans-serif';
    R.forEach(function (r) { r.w = r.kind === 'gap' ? boxW + 14 : c.measureText(r.text).width; total += r.w; });
    var ar = lang === 'ar', x = ar ? W / 2 + total / 2 : W / 2 - total / 2;
    R.forEach(function (r) { if (ar) { x -= r.w; r.x = x; } else { r.x = x; x += r.w; } });
    lastLayout = { runs: R, size: size, boxW: boxW };
    return lastLayout;
  }
  function gapPos(gi) {
    if (!lastLayout) return { x: 0, y: 0 };
    for (var i = 0; i < lastLayout.runs.length; i++) { var r = lastLayout.runs[i]; if (r.kind === 'gap' && r.i === gi) return { x: r.x + r.w / 2, y: WORD_Y }; }
    return { x: W / 2, y: WORD_Y };
  }
  function drawWord(c, it) {
    var popping = {};
    pops.forEach(function (p) { if (p.t < 1) popping[p.gap] = p; });
    var L = layoutWord(c, it, popping);
    c.save();
    c.textBaseline = 'middle'; c.textAlign = 'left'; c.direction = lang === 'ar' ? 'rtl' : 'ltr';
    c.font = '700 ' + L.size + 'px Fredoka, sans-serif';
    L.runs.forEach(function (r) {
      if (r.kind === 'gap') {
        var bx = r.x + 7, by = WORD_Y - L.size * 0.52, bw = L.boxW, bh = L.size * 1.0;
        var pulse = r.current && !lv.bloom && !Kit.motion.reduced() ? Math.sin(clock * 6) * 0.5 + 0.5 : 0;
        c.fillStyle = r.current ? 'rgba(255,242,122,' + (0.55 + pulse * 0.3) + ')' : '#ffffff99';
        c.strokeStyle = r.current ? '#ff9f1c' : INK; c.lineWidth = r.current ? 6 : 4;
        c.setLineDash(r.current ? [] : [10, 8]);
        c.beginPath(); c.roundRect(bx, by, bw, bh, 16); c.fill(); c.stroke();
        c.setLineDash([]);
        var p = popping[r.i];
        if (p) {
          var e = 1 - Math.pow(1 - p.t, 3), x = p.x0 + (bx + bw / 2 - p.x0) * e, y = p.y0 + (WORD_Y - p.y0) * e - Math.sin(p.t * Math.PI) * 60;
          c.textAlign = 'center'; c.fillStyle = '#2f9e44'; c.fillText(p.ch, x, y); c.textAlign = 'left';
        }
        return;
      }
      c.lineWidth = 10; c.strokeStyle = '#fff'; c.lineJoin = 'round';
      var tx = lang === 'ar' ? r.x + r.w : r.x;
      c.textAlign = lang === 'ar' ? 'right' : 'left';
      c.strokeText(r.text, tx, WORD_Y);
      c.fillStyle = r.kind === 'fill' ? '#2f9e44' : INK;
      c.fillText(r.text, tx, WORD_Y);
      c.textAlign = 'left';
    });
    c.restore();
  }

  /* ------------------------------------------------------------ loop */
  function moundX(i, n) { var gap = Math.min(170, 1000 / n); return W / 2 + ((n - 1) / 2 - i) * gap; }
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
    if (dealt !== lv.bubbles) {
      dealt = lv.bubbles;
      vis = lv.bubbles.map(function (b, i) { return { y: 0, appear: 0, shake: 0, delay: i * 0.06 }; });
      hover = -1;
    }
    for (var i = 0; i < vis.length; i++) {
      var v = vis[i];
      if (v.delay > 0) v.delay -= dt; else v.appear = Math.min(1, v.appear + dt * 4);
      v.y = Kit.motion.reduced() ? 0 : Math.sin(clock * 2 + i * 1.7) * 6;
      if (v.shake > 0) v.shake = Math.max(0, v.shake - dt);
    }
    for (var k = 0; k < lv.items.length; k++) if (k < lv.done) grow[k] = Math.min(1, grow[k] + dt * 1.3);
    for (var p = pops.length - 1; p >= 0; p--) { pops[p].t += dt / 0.28; if (pops[p].t >= 1) pops.splice(p, 1); }
    for (var q = popups.length - 1; q >= 0; q--) { popups[q].life -= dt; popups[q].y -= 26 * dt; if (popups[q].life <= 0) popups.splice(q, 1); }
    if (cardBounce > 0) cardBounce = Math.max(0, cardBounce - dt * 2.2);
    fx.update(dt);
    shake.update(dt);
    Kit.keys.endFrame();
  }

  function background(c) {
    var k = Math.min(2, Math.max(1, canvas.width / W));
    if (!bg) {
      bg = document.createElement('canvas');
      bg.width = Math.round(W * k); bg.height = Math.round(H * k);
      var g = bg.getContext('2d'); g.scale(k, k); A.background(g);
    }
    c.drawImage(bg, 0, 0, W, H);
  }
  // The title shows the child's own garden: one flower for every word ever finished.
  function drawGarden(c) {
    var n = Math.min(60, save.flowers), rand = WG.rng(17);
    for (var i = 0; i < n; i++) {
      var x = 40 + rand() * (W - 80), y = A.BED + 14 + rand() * 56;
      A.flower(c, x, y, 1, Math.floor(rand() * 7), 0.55 + rand() * 0.25, Kit.motion.reduced() ? 0 : Math.sin(clock * 1.5 + i) * 0.4);
    }
    var bx = W / 2 + Math.sin(clock * 0.5) * 420, by = 200 + Math.sin(clock * 1.3) * 60;
    A.bee(c, bx, by, clock, 1.2);
  }
  function render() {
    var c = ctx;
    background(c);
    if (screen === 'title' || screen === 'map' || !lv) { drawGarden(c); return; }
    var it = WG.item(lv) || lv.items[lv.items.length - 1];
    c.save();
    c.translate(shake.x, shake.y);
    // picture
    var bounce = Kit.motion.reduced() ? 1 : 1 + Math.sin(cardBounce * Math.PI) * 0.08;
    A.card(c, it.pic, it.mod, W / 2, 192, bounce, TINTS[(lv.i + idx) % TINTS.length]);
    drawWord(c, it);
    // bubbles
    var n = lv.bubbles.length, r = bubbleR(n), nudge = WG.nudge(lv);
    if (!lv.bloom && !lv.over) for (var i = 0; i < n; i++) {
      var b = lv.bubbles[i], v = vis[i] || { y: 0, appear: 1, shake: 0 };
      if (v.appear <= 0) continue;
      var x = bubbleX(i, n) + (v.shake > 0 ? Math.sin(v.shake * 60) * 10 * v.shake : 0);
      var wig = nudge && b.ok && !Kit.motion.reduced() ? Math.sin(clock * 14) * 6 : 0;
      var s = (1 - Math.pow(1 - v.appear, 3)) * (hover === i && !b.gone ? 1.08 : 1);
      c.save(); c.translate(x + wig, BUB_Y + v.y); c.scale(s, s);
      A.bubble(c, 0, 0, r, b.ch, A.BUBBLE_COLORS[b.id % 6], b.gone ? 'gone' : nudge && b.ok ? 'nudge' : hover === i ? 'hover' : '', clock);
      c.restore();
    }
    // the bed: one mound per word, a flower for each word done
    for (var k = 0; k < lv.items.length; k++) {
      var mx = moundX(k, lv.items.length);
      A.mound(c, mx, A.BED + 30);
      A.flower(c, mx, A.BED + 26, grow[k], k + idx, 0.9, Kit.motion.reduced() ? 0 : Math.sin(clock * 2 + k) * 0.3 * grow[k]);
    }
    c.restore();
    // header
    c.save();
    c.fillStyle = '#1c2250cc'; c.beginPath(); c.roundRect(W - 400, 12, 316, 52, 26); c.fill();
    c.font = '700 26px Fredoka, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    c.fillText(['🐱', '🍎', '🏠', '☀️', '🎈'][wl(idx).w] + ' ' + WORLD_NAMES[wl(idx).w] + ' ' + LTR(shortId(idx)), W - 104, 39);
    c.restore();
    fx.draw(c);
    drawPopups(c);
    if (coach && !lv.bloom) drawCoach(c);
  }
  function drawPopups(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      c.lineWidth = 7; c.strokeStyle = INK; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }
  function drawCoach(c) {
    var n = lv.bubbles.length, ri = -1;
    for (var i = 0; i < n; i++) if (lv.bubbles[i].ok) ri = i;
    if (ri < 0) return;
    var x = bubbleX(ri, n), y = BUB_Y + bubbleR(n) + 14, bob = Kit.motion.reduced() ? 0 : Math.sin(clock * 5) * 8;
    c.save();
    c.font = '700 54px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'top';
    c.fillText('👆', x + 10, y + bob - 6);
    var text = 'أيّ حرف ينقص الكلمة؟ انقر عليه أو اضغطه!';
    c.font = '700 26px Fredoka, sans-serif'; c.textBaseline = 'middle';
    var tw = c.measureText(text).width + 40, ty = 345;
    c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 4;
    c.beginPath(); c.roundRect(W / 2 - tw / 2, ty - 24, tw, 48, 24); c.fill(); c.stroke();
    c.fillStyle = INK; c.fillText(text, W / 2, ty + 1);
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  window.__game = {
    get state() {
      var it = lv && WG.item(lv), k = lv && screen === 'play' ? WG.need(lv) : null;
      return {
        screen: screen, lang: lang, level: idx, id: lv ? shortId(idx) : '', world: wl(idx).w,
        t: lv ? Math.round(lv.t * 1000) / 1000 : 0, keys: lv ? lv.keys : 0, errors: lv ? lv.errors : 0,
        item: lv ? lv.i : 0, pos: it ? it.filled : 0, word: it ? it.text : '', want: lv ? WG.want(lv) : '',
        need: k ? k.code : '', lit: k ? k.code : '', shift: !!(k && k.shift), done: lv ? lv.done : 0, words: lv ? lv.items.length : 0,
        bubbles: lv ? lv.bubbles.map(function (b) { return b.ch; }) : [], gone: lv ? lv.bubbles.filter(function (b) { return b.gone; }).length : 0,
        nudge: !!(lv && WG.nudge(lv)), over: !!(lv && lv.over), stars: settled ? settled.stars : 0, coach: coach,
        mode: lv ? lv.plan.mode : '', tier: dda[lang].tier, flowers: save.flowers
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    level: function () { return lv; },
    // Where bubble i is now, in game coordinates.
    bubble: function (i) { var n = lv.bubbles.length; return { x: bubbleX(i, n), y: BUB_Y + ((vis[i] && vis[i].y) || 0), ch: lv.bubbles[i].ch, ok: lv.bubbles[i].ok }; },
    point: function (x, y) { var r = canvas.getBoundingClientRect(); return { x: r.left + x * view.scale, y: r.top + y * view.scale }; }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

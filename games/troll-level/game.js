/* المراحل الماكرة — screens, input (keys or the on-screen buttons), sound, hints, saves and
 * statistics around the rules (engine.js) and the drawing (art.js). Kit.dda sets how forgiving
 * the spikes and edges are; the tricks themselves are the same for everyone. */
(function () {
  'use strict';
  var Kit = window.Kit, SL = window.SL, A = window.SLArt, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  var W = SL.W, H = SL.H, T = SL.T, PER = SL.PER, N = SL.LEVELS.length;

  var canvas = $('cv');
  var dirty = true, baked = null, bakedFor = null;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { baked = null; dirty = true; } });
  var ctx = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('troll-level');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = SL.loadSave(store.get('save', null) || oldSave());
  // The levels are all new, but a player keeps the characters the old game had opened.
  function oldSave() {
    var stars = store.get('stars', null);
    if (!Array.isArray(stars)) return null;
    var total = stars.reduce(function (a, b) { return a + (+b || 0); }, 0);
    var OLD = { blob: 0, party: 5, shades: 12, cat: 20, ninja: 30, crown: 40, alien: 50, gold: 60, astro: 90 };
    var kept = Object.keys(OLD).filter(function (k) { return total >= OLD[k]; });
    return { kept: kept, skin: store.get('skin', 'blob'), coach: total > 0, deaths: +store.get('total', 0) || 0 };
  }
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('troll-level', { id: 'main', start: 0.5, target: 0.7 });

  /* ------------------------------------------------------------ state */
  var mode = 'title', idx = 0, st = null, roundOpen = false, settled = null, winT = 0, clock = 0, deathsHere = 0;
  var coach = 0, coachStep = 0, banner = null, hint = null, bubbles = [], pops = [], springFx = {}, squash = 0;
  var far = 0, stuckT = 0, hintShown = {}, skipOffered = false, levelT = 0, cardT = 0, blinkT = 3;
  var touch = { l: false, r: false, j: false };
  function lvl(i) { return SL.LEVELS[i]; }
  function worldOf(i) { return SL.WORLDS[lvl(i).world]; }
  function nextLevel() {
    if (fresh) return 0;
    var open = SL.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i] && !save.skipped[i]) return i;
    return open;
  }
  function resumeLevel() { var open = SL.unlocked(save); for (var i = 0; i <= open; i++) if (!save.stars[i] && !save.skipped[i]) return i; return open; }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scr-title', select: 'scr-select', skins: 'scr-skins', pause: 'scr-pause', win: 'scr-win', end: 'scr-end' };
  function setMode(m) {
    mode = m;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== m;
    $('btn-pause').hidden = m !== 'play';
    $('touch').hidden = !(m === 'play' && touchUi);
    document.body.dataset.mode = m;
    if (m === 'title') paintTitle();
    if (m === 'select') paintSelect();
    if (m === 'skins') paintSkins();
    if (m === 'play') { Kit.keys.reset(); if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
    dirty = true;
  }
  function paintTitle() {
    var n = nextLevel();
    $('play-label').textContent = LTR(lvl(n).id) + ' · ' + lvl(n).name;
    $('t-stars').textContent = LTR(SL.totalStars(save) + '/' + N * 3);
    var r = resumeLevel();
    $('btnResumeLevel').hidden = !(fresh && r > 0);
    $('btnResumeLevel').textContent = 'تابع من ' + LTR(lvl(r).id) + ' ▶';
    $('skins-new').hidden = !SL.SKINS.some(function (k) { return k.need > store.get('skinsSeen', 0) && SL.skinOpen(save, k.id) && k.need > 0; });
    if (!demo || demo.def !== lvl(n)) demoFor(n);
  }
  var demo = null;
  function demoFor(i) { demo = SL.create(lvl(i), 0.5); baked = null; }
  function paintSelect() {
    var box = $('worlds'), open = SL.unlocked(save);
    box.innerHTML = '';
    $('s-stars').textContent = LTR(SL.totalStars(save) + '/' + N * 3);
    SL.WORLDS.forEach(function (w, wi) {
      var sec = document.createElement('div');
      sec.className = 'world';
      sec.style.setProperty('--wc', w.color);
      var h = document.createElement('h3');
      h.innerHTML = '<i></i>';
      h.appendChild(document.createTextNode(w.name));
      sec.appendChild(h);
      var row = document.createElement('div');
      row.className = 'lv';
      for (var k = 0; k < PER; k++) {
        var i = wi * PER + k, b = document.createElement('button');
        b.type = 'button'; b.className = 'lvl';
        b.disabled = i > open;
        if (i === nextLevel()) b.classList.add('cur');
        var stars = save.stars[i] || 0;
        b.innerHTML = '<b></b><small></small>';
        b.firstChild.textContent = i > open ? '🔒' : LTR(lvl(i).id);
        b.lastChild.textContent = i > open ? '' : save.skipped[i] ? '⏭' : '★★★'.slice(0, stars) + '☆☆☆'.slice(0, 3 - stars);
        b.title = lvl(i).name;
        b.setAttribute('aria-label', 'المرحلة ' + lvl(i).id + ' ' + lvl(i).name + (i > open ? ' (مقفلة)' : ' · نجوم ' + stars));
        (function (i) { b.addEventListener('click', function () { if (J) J.select(); start(i); }); })(i);
        row.appendChild(b);
      }
      sec.appendChild(row);
      box.appendChild(sec);
    });
  }
  function paintSkins() {
    var box = $('skins'), tot = SL.totalStars(save);
    box.innerHTML = '';
    $('k-stars').textContent = LTR(tot + '⭐');
    store.set('skinsSeen', tot);
    SL.SKINS.forEach(function (k) {
      var b = document.createElement('button'), open = SL.skinOpen(save, k.id);
      b.type = 'button'; b.className = 'skin' + (save.skin === k.id ? ' on' : '');
      b.disabled = !open;
      var cv = document.createElement('canvas');
      cv.width = 120; cv.height = 120;
      var c = cv.getContext('2d');
      c.scale(1.6, 1.6);
      A.hero(c, { x: 25.5, y: 34, face: 1, vx: 0, vy: 0, grav: 1, ground: true, t: 0, skin: k.id });
      b.appendChild(cv);
      var s = document.createElement('small');
      s.textContent = open ? k.name : '🔒 ' + LTR(k.need + '⭐');
      b.appendChild(s);
      b.setAttribute('aria-label', k.name + (open ? '' : ' (تحتاج ' + k.need + ' نجمة)'));
      b.addEventListener('click', function () { if (!open) return; save.skin = k.id; persist(); if (J) J.select(); paintSkins(); });
      box.appendChild(b);
    });
  }

  /* ------------------------------------------------------------ a level */
  function start(i) {
    closeRound();
    idx = Kit.clamp(i, 0, N - 1);
    var lv = lvl(idx);
    st = SL.create(lv, dda.level, { god: god });
    baked = null; settled = null; winT = 0; deathsHere = 0; bubbles = []; pops = []; hint = null; springFx = {};
    far = st.x; stuckT = 0; hintShown = {}; skipOffered = false; levelT = 0; squash = 0;
    fx.clear(); shake.update(99);
    coach = !save.coach && idx === 0 ? 1 : 0; coachStep = 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round('w' + lv.id);
    Kit.track.tier(dda.tier);
    banner = { text: LTR(lv.id) + ' · ' + lv.name, sub: lv.world !== (i > 0 ? lvl(idx - 1).world : -1) || lv.n === 0 ? worldOf(idx).idea : '', t: 2.4 };
    $('btnSkipHud').hidden = true;
    $('btn-skip').hidden = true;
    say(lv.id + ' ' + lv.name);
    setMode('play');
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    var lv = lvl(idx);
    Kit.stats.end('win', e.deaths);
    dda.result(e.deaths <= 1 ? 1 : e.deaths <= 3 ? 0.8 : e.deaths <= 6 ? 0.55 : 0.3);
    var news = SL.record(save, idx, { stars: e.stars, coin: e.coin, deaths: e.deaths });
    if (coach) { coach = 0; save.coach = true; Kit.stats.tutorial('done'); }
    var last = idx === N - 1;
    if (last) save.done = true;
    fresh = false;
    settled = { stars: e.stars, coin: e.coin, deaths: e.deaths, news: news, last: last, lv: lv };
    persist();
    winT = 1.4;
  }
  function showWin() {
    var r = settled, i, stars = $('w-stars').children;
    $('w-lvl').textContent = worldOf(idx).name + ' · ' + LTR(r.lv.id);
    $('w-title').textContent = r.stars === 3 ? 'مذهل! 🏆' : r.deaths === 0 ? 'لم تُخدَع أبدًا! 😎' : r.stars === 2 ? 'أحسنت! 🎉' : 'وصلت! 🎉';
    for (i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
    $('w-r1').className = 'ok';
    $('w-r2').className = r.coin ? 'ok' : '';
    $('w-r3').className = r.deaths <= 3 ? 'ok' : '';
    $('w-deaths').textContent = LTR(r.deaths);
    var news = '';
    if (r.news.skin) news = 'شخصية جديدة: ' + SL.SKINS.filter(function (k) { return k.id === r.news.skin; })[0].name + '! 🎁';
    else if (r.news.world > 0) news = 'عالم جديد: ' + SL.WORLDS[r.news.world].name + '! 🗺';
    else if (!r.coin) news = 'النجمة الذهبية مخبّأة في المرحلة... هل تجدها؟';
    $('w-news').hidden = !news;
    $('w-news').textContent = news;
    $('btn-next').hidden = r.last;
    $('btn-next').textContent = r.last ? '' : 'التالي ▶';
    cardT = 0;
    setMode(r.last ? 'end' : 'win');
    if (r.last) { $('e-stars').textContent = LTR(SL.totalStars(save) + '/' + N * 3); $('e-deaths').textContent = LTR(save.deaths); }
    if (J) for (var s = 1; s <= r.stars; s++) J.star(s);
  }
  function skip() {
    if (!st || st.won) return;
    var i = idx;
    if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); }
    dda.result(0.1);
    SL.skip(save, i, st.deaths);
    persist();
    if (J) J.whoosh(0.6);
    if (i + 1 < N) start(i + 1); else setMode('select');
  }

  /* ------------------------------------------------------------ pause */
  function pause() { if (mode === 'play' && st && !st.won) { Kit.keys.reset(); clearTouch(); paintPause(); setMode('pause'); } }
  function resume() { if (mode === 'pause') setMode('play'); }
  function paintPause() {
    $('p-info').textContent = worldOf(idx).name + ' · ' + LTR(lvl(idx).id) + ' · 😵 ' + LTR(st ? st.deaths : 0);
    $('btn-skip').hidden = !skipOffered;
  }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); clearTouch(); } });

  /* ------------------------------------------------------------ input */
  var LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], JUMP = ['ArrowUp', 'KeyW', 'Space'];
  function input() {
    return {
      l: Kit.keys.anyDown(LEFT) || touch.l,
      r: Kit.keys.anyDown(RIGHT) || touch.r,
      j: Kit.keys.anyDown(JUMP) || touch.j
    };
  }
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (mode === 'play') pause();
      else if (mode === 'pause') resume();
      else if (c === 'Escape' && (mode === 'select' || mode === 'skins')) setMode('title');
      else if (c === 'Escape' && (mode === 'win' || mode === 'end')) setMode('select');
      return;
    }
    if (e.repeat) return;
    // (no preventDefault on game keys: Kit.keys ignores a prevented key, and Kit stops the scrolling)
    if (mode === 'play') {
      if (c === 'KeyR') start(idx);
      else if (c === 'KeyS' && skipOffered) skip();
      return;
    }
    var go = c === 'Enter' || c === 'NumpadEnter' || c === 'Space';
    if (mode === 'title' && go && !isButton(e.target)) { e.preventDefault(); start(nextLevel()); }
    else if (mode === 'pause' && go && !isButton(e.target)) { e.preventDefault(); resume(); }
    else if ((mode === 'win' || mode === 'end') && cardT > 0.5 && !isButton(e.target)) {
      if (c === 'KeyR') start(idx);
      else if (go && mode === 'win') { e.preventDefault(); start(idx + 1); }
    }
  });
  function isButton(t) { return !!(t && t.closest && t.closest('button')); }
  // the on-screen buttons (shown once the screen is touched)
  var touchUi = false;
  function clearTouch() { touch.l = touch.r = touch.j = false; ['t-left', 't-right', 't-jump'].forEach(function (id) { $(id).classList.remove('on'); }); }
  ['t-left', 't-right', 't-jump'].forEach(function (id) {
    var b = $(id), key = id === 't-left' ? 'l' : id === 't-right' ? 'r' : 'j';
    function set(on, e) { if (e) e.preventDefault(); touch[key] = on; b.classList.toggle('on', on); }
    b.addEventListener('pointerdown', function (e) { try { b.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } set(true, e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { b.addEventListener(ev, function () { set(false); }); });
  });
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch' && !touchUi) { touchUi = true; if (mode === 'play') $('touch').hidden = false; }
  }, true);

  /* ------------------------------------------------------------ buttons */
  function on(id, f) { $(id).addEventListener('click', function () { if (J) J.tap(); f(); }); }
  on('btn-play', function () { start(nextLevel()); });
  on('btnResumeLevel', function () { fresh = false; start(resumeLevel()); });
  on('btn-levels', function () { setMode('select'); });
  on('btn-skins', function () { setMode('skins'); });
  on('btn-sel-back', function () { setMode('title'); });
  on('btn-skin-back', function () { setMode('title'); });
  on('btn-pause', pause);
  on('btn-resume', resume);
  on('btn-restart', function () { start(idx); });
  on('btn-p-levels', function () { closeRound(); setMode('select'); });
  on('btn-skip', skip);
  on('btnSkipHud', skip);
  on('btn-next', function () { start(idx + 1); });
  on('btn-replay', function () { start(idx); });
  on('btn-w-levels', function () { setMode('select'); });
  on('btn-e-levels', function () { setMode('select'); });
  on('btn-e-menu', function () { setMode('title'); });

  /* ------------------------------------------------------------ talk, hints, pop-ups */
  function say(text) { $('live').textContent = text; }
  function bubble(text, x, y, down) { bubbles = [{ text: text, x: x, y: y, t: 2.4, down: !!down }]; say(text); }
  function pop(text, x, y, color) { pops.push({ text: text, x: x, y: y, t: 1.1, color: color || '#ffffff' }); }
  function showHint(text) { if (!text) return; hint = { text: text, t: 6 }; say(text); }
  var CAUSE = {
    spike: 'انتبه للأشواك! اقفز فوقها ⬆', pit: 'اقفز فوق الحفرة! 🦘', fake: 'بعض الأرض مزيفة! انظر جيدًا 👀',
    saw: 'انتظر المنشار حتى يبتعد ثم مرّ', crush: 'لا تقف تحت ما يتحرّك!'
  };
  function hintFor(e) {
    var tricks = st.def.tricks || [];
    for (var i = 0; i < tricks.length; i++) {
      var tr = tricks[i];
      if (!tr.hint) continue;
      var ids = [tr.fall, tr.show, tr.hide].filter(function (v) { return typeof v === 'string'; }).join('');
      [tr.move, tr.place].forEach(function (m) { if (m) (typeof m[0] === 'string' ? [m] : m).forEach(function (q) { ids += q[0]; }); });
      if (ids.indexOf(e.src) >= 0) return tr.hint;
    }
    if (e.src === 'fake') return CAUSE.fake;
    return CAUSE[e.cause === 'fall' ? 'pit' : e.cause] || CAUSE.pit;
  }
  function speakerAt(who) {
    if (who === 'door' || !who) return { x: st.door.x + T / 2, y: st.door.y };
    if (who === 'fake' && lastFake) return lastFake;
    var g = st.gmap[who];
    if (g) return { x: g.bx + g.ox + g.bw / 2, y: g.by + g.oy };
    return { x: st.x + SL.PW / 2, y: st.y - 10 };
  }
  var lastFake = null;

  /* ------------------------------------------------------------ the frame */
  var god = false;
  function update(dt) {
    cardT += dt; // game time on the result card: a held key cannot skip it, however slow the PC
    clock += dt;
    fx.update(dt); shake.update(dt);
    for (var i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; pops[i].y -= 30 * dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    if ((blinkT -= dt) < -0.12) blinkT = 2 + Math.random() * 3;
    if (mode === 'title' || mode === 'select' || mode === 'skins') return;
    if (mode !== 'play' || !st) return;
    if (banner && (banner.t -= dt) <= 0) banner = null;
    if (hint && (hint.t -= dt) <= 0) hint = null;
    for (i = bubbles.length - 1; i >= 0; i--) if ((bubbles[i].t -= dt) <= 0) bubbles.splice(i, 1);
    for (var k in springFx) springFx[k] = Math.max(0, springFx[k] - dt * 4);
    squash *= Math.exp(-dt * 12);
    if (st.won) {
      Kit.stats.busy();
      winT -= dt;
      if (Math.random() < 0.5) fx.burst(st.door.x + T / 2, st.door.y + 10, { count: 2, speed: 260, colors: ['#ffd23f', '#ff6fb5', '#7fd0ff', '#5fd35a'], gravity: 500, life: 1 });
      if (winT <= 0) showWin();
      return;
    }
    levelT += dt;
    var inp = input();
    if (inp.l || inp.r || inp.j) Kit.stats.act();
    SL.step(st, inp);
    handle(st.ev);
    st.ev.length = 0;
    if (!st.dead) {
      // stuck? (no new ground covered for a while): the level's own hint
      var x = st.x;
      if (Math.abs(x - far) > T * 1.5) { far = x; stuckT = 0; } else stuckT += dt;
      if (stuckT > 12 && st.def.hint && !hint) { showHint('💡 ' + st.def.hint); stuckT = -8; }
    }
    if (!skipOffered && (deathsHere >= 5 || levelT > 100)) {
      skipOffered = true;
      $('btnSkipHud').hidden = false;
    }
    if (coach) coachTick(inp);
    Kit.keys.endFrame();
  }
  function coachTick(inp) {
    if (coachStep === 0 && Math.abs(st.x - SL.parse(st.def).start.x) > T * 2) coachStep = 1;
    if (coachStep === 1 && st.x > T * 4) coachStep = 2;
    if (coachStep === 2 && !st.ground && st.vy < 0) coachStep = 3;
  }
  function handle(evs) {
    var px = st.x + SL.PW / 2, py = st.y + SL.PH / 2, wc = worldOf(idx).color;
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      switch (e.type) {
        case 'jump': if (J) J.jump(0.5); dust(px, st.grav > 0 ? st.y + SL.PH : st.y, 5); squash = -0.12; break;
        case 'land': if (e.v > 250) { if (J) J.land(Math.min(1, e.v / 900)); dust(px, st.grav > 0 ? st.y + SL.PH : st.y, 6); squash = Math.min(0.3, e.v / 2400); } break;
        case 'spring': springFx[e.g + e.i] = 1; if (J) J.jump(1); dust(px, st.y + SL.PH, 8); break;
        case 'bump': if (J) J.tap(); break;
        case 'reveal': if (J) J.pop(0.5); sparkle(px, py - 30, '#ffffff'); break;
        case 'flag': if (J) J.chime(2); pop('نقطة حفظ ✓', px, py - 40, '#7dff9a'); sparkle(px, py - 20, wc); Kit.track.hit(); break;
        case 'coin': if (J) { J.coin(3); J.chime(3); } pop('⭐ النجمة الذهبية!', px, py - 40, '#ffe14d'); sparkle(px, py, '#ffd23f'); Kit.track.hit(); break;
        case 'button': if (J) J.toggle(true); break;
        case 'flip': if (J) J.whoosh(0.8); sparkle(px, py, '#4dc3ff'); break;
        case 'fakedoor': lastFake = { x: e.x, y: e.y - 40 }; if (J) J.error(); fx.burst(e.x, e.y, { count: 26, speed: 220, colors: ['#ffffff', '#d9dce8'], gravity: -60, life: 0.8, size: 9 }); break;
        case 'fall': if (J) J.impact(0.15); break;
        case 'pop': if (J) J.impact(0.4); shake.add(4); break;
        case 'show': if (J) J.pop(0.4); break;
        case 'poof': if (J) J.pop(0.7); break;
        case 'run': if (J) J.whoosh(0.9); break;
        case 'thud': if (J) J.impact(0.7); shake.add(7); dust(px, py, 0); break;
        case 'say': var sp = speakerAt(e.who); bubble(e.text, sp.x, sp.y, sp.y < 120); break;
        case 'die':
          deathsHere++;
          if (J) { J.impact(0.5); J.pop(1); }
          shake.add(8);
          fx.burst(e.x, e.y, { count: 30, speed: 320, colors: [A.SKIN[save.skin].body, '#1c1a3a', '#ff6fb5'], gravity: 600, life: 0.7, size: 7 });
          Kit.track.miss();
          pop('😵', e.x, e.y - 30, '#ffffff');
          if (e.n >= 2 && !hintShown[e.src + e.n]) { hintShown[e.src + e.n] = 1; showHint('💡 ' + hintFor(e)); }
          break;
        case 'respawn': if (J) J.pop(0.3); sparkle(st.x + SL.PW / 2, st.y + SL.PH / 2, '#ffffff'); far = st.x; stuckT = 0; bubbles = []; break;
        case 'win': if (J) J.levelUp(); sparkle(px, py, '#ffd23f'); settle(e); break;
      }
    }
  }
  function dust(x, y, n) { fx.burst(x, y, { count: n || 6, speed: 90, color: '#ffffffcc', gravity: -40, life: 0.35, size: 6 }); }
  function sparkle(x, y, col) { fx.burst(x, y, { count: 16, speed: 200, colors: [col, '#ffffff'], gravity: 120, life: 0.6, size: 6 }); }

  /* ------------------------------------------------------------ drawing */
  var bakeCv = document.createElement('canvas');
  function bake(s) {
    var k = Math.max(0.5, Math.min(2, (view.scale || 1) * (view.dpr || 1)));
    bakeCv.width = Math.round(W * k); bakeCv.height = Math.round(H * k);
    var c = bakeCv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    A.bake(c, s);
    baked = bakeCv; bakedFor = s.def;
  }
  canvas.addEventListener('contextrestored', function () { baked = null; dirty = true; });
  bakeCv.addEventListener('contextrestored', function () { baked = null; dirty = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; });
  var STILL = { pause: 1, select: 1, skins: 1, win: 1, end: 1 };
  function render() {
    if (STILL[mode] && !dirty) return;
    dirty = false;
    var s = mode === 'title' || mode === 'select' || mode === 'skins' ? demo : st;
    if (!s) { if (!demo) demoFor(nextLevel()); s = demo; }
    if (!baked || bakedFor !== s.def) bake(s);
    var c = ctx, th = A.theme(s.def);
    c.save();
    c.translate(shake.x, shake.y);
    c.drawImage(baked, 0, 0, W, H);
    drawSeen(c, s, th);
    A.groups(c, s, clock, th);
    A.things(c, s, clock, th, { spring: springFx });
    var d = s.door, doorFlip = A.flippedAt(s, Math.floor((d.x + T / 2) / T), Math.floor(d.y / T) + 1) && !d.run;
    var talking = bubbles.length && s === st && Math.abs(bubbles[0].x - d.x - T / 2) < 4;
    A.door(c, d.x, d.y, { t: clock, look: s.x - d.x, run: d.run, talk: talking, flip: doorFlip });
    if (s === st && st.won) { c.fillStyle = '#fff6b0'; c.globalAlpha = 0.5 + 0.3 * Math.sin(clock * 10); A.rr(c, d.x + 6, d.y + 18, T - 12, 2 * T - 18, 6); c.fill(); c.globalAlpha = 1; }
    if (!(s === st && st.dead > 0) && !(s === st && st.won && winT < 1.1)) {
      A.hero(c, { x: s.x, y: s.y, face: s.face, vx: s.vx, vy: s.vy, grav: s.grav, ground: s.ground, squash: s === st ? squash : 0, t: clock, skin: save.skin, blink: blinkT < 0, cheer: s === st && st.won });
    }
    fx.draw(c);
    c.restore();
    if (mode === 'play' || mode === 'pause') drawHud(c, s, th);
    else if (mode === 'win' || mode === 'end') drawHud(c, s, th);
  }
  // What the tricks already seen give away: fake ground, where the door runs to.
  function drawSeen(c, s, th) {
    var col = th.text === '#ffffff' ? '#ffffffaa' : '#1c1a3a88';
    if (s.seen.fake) {
      for (var y = 0; y < SL.ROWS; y++) for (var x = 0; x < SL.COLS; x++) {
        if (s.p.tiles[y * SL.COLS + x] !== 2) continue;
        c.fillStyle = th.sky[1]; c.globalAlpha = 0.55; c.fillRect(x * T, y * T, T, T); c.globalAlpha = 1;
        c.save(); c.setLineDash([6, 6]); c.strokeStyle = col; c.lineWidth = 3; A.rr(c, x * T + 3, y * T + 3, T - 6, T - 6, 6); c.stroke(); c.restore();
      }
    }
    (s.def.tricks || []).forEach(function (tr, i) {
      if (!tr.door || !s.seen['t' + i] || (s.door.x === tr.door[0] * T && s.door.y === (tr.door[1] - 1) * T)) return;
      A.doorGhost(c, tr.door[0] * T, (tr.door[1] - 1) * T, A.flippedAt(s, tr.door[0], tr.door[1]), col);
    });
  }
  function drawHud(c, s, th) {
    var lv = s.def;
    A.pill(c, W - 84, 32, LTR(lv.id) + ' · ' + lv.name, '#1c1a3acc', '#ffffff', 21, 'right');
    var x = 84;
    x += A.pill(c, x, 32, '😵 ' + LTR(s.deaths), '#1c1a3acc', '#ffffff', 21, 'left') + 8;
    c.fillStyle = '#1c1a3acc'; A.rr(c, x, 11, 46, 42, 21); c.fill();
    if (s.coin) A.coin(c, x + 23, 32, 0);
    else { c.strokeStyle = '#ffffff88'; c.lineWidth = 2.5; A.star(c, x + 23, 32, 12); c.stroke(); }
    if (banner) {
      c.globalAlpha = Math.min(1, banner.t * 2);
      A.pill(c, W / 2, 130, banner.text, worldOf(idx).color, '#1c1a3a', 32);
      if (banner.sub) A.pill(c, W / 2, 184, banner.sub, '#1c1a3acc', '#ffffff', 20);
      c.globalAlpha = 1;
    }
    var line = null;
    if (coach && !banner) line = coachStep < 2 ? 'امشِ بالسهمين ← →' : coachStep === 2 ? 'اقفز بالسهم ↑ أو المسافة ⬆' : st.door.run || st.fired.some(Boolean) ? 'الباب يهرب! امسكه 🚪' : null;
    if (hint && !banner) line = hint.text;
    if (line) A.pill(c, W / 2, 86, line, '#ffffffee', '#1c1a3a', 22);
    for (var i = 0; i < bubbles.length; i++) { var b = bubbles[i]; A.bubble(c, b.x, b.y, b.text, 2.4 - b.t, b.down); }
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (i = 0; i < pops.length; i++) {
      var p = pops[i];
      c.globalAlpha = Math.min(1, p.t * 2);
      c.font = '700 24px Fredoka, sans-serif';
      c.lineWidth = 6; c.strokeStyle = '#1c1a3a'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get mode() { return mode; },
    get player() { return st ? { x: r2(st.x), y: r2(st.y), vx: r2(st.vx), vy: r2(st.vy), ground: st.ground, dead: st.dead > 0, grav: st.grav } : null; },
    get state() {
      return {
        mode: mode, level: idx, id: lvl(idx).id, deaths: st ? st.deaths : 0, coin: !!(st && st.coin), won: !!(st && st.won),
        cp: !!(st && st.cp), fired: st ? st.fired.filter(Boolean).length : 0, coach: coach, coachStep: coachStep,
        hint: hint ? hint.text : '', bubble: bubbles.length ? bubbles[0].text : '', skip: skipOffered, tier: dda.tier,
        stars: settled ? settled.stars : 0, skin: save.skin, fresh: fresh, next: nextLevel()
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    get god() { return god; },
    set god(v) { god = !!v; if (st) st.opts.god = god; },
    world: function () { return st; },
    start: function (i) { start(i); },
    unlockAll: function () { for (var i = 0; i < N - 1; i++) if (!save.stars[i]) save.skipped[i] = true; persist(); if (mode === 'select') paintSelect(); return true; }
  };

  setMode('title');
  Kit.loop(update, render, { paused: function () { return mode !== 'play'; } });
  Kit.ready();
})();

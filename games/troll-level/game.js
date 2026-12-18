/* المراحل الماكرة — the screens, input (keys or the on-screen buttons), sound, the troll's moods,
 * hints, the trick-spotting glasses, saves and statistics around the rules (engine.js), the
 * levels (levels.js) and the drawing (art.js). Kit.dda only sets how many tricks you may fall for
 * and still earn the middle star; the tricks themselves are the same for everyone. */
(function () {
  'use strict';
  var Kit = window.Kit, SL = window.SL, A = window.SLArt, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  var W = SL.W, H = SL.H, T = SL.T, N = SL.LEVELS.length, FONT = 'Fredoka, sans-serif';
  var PEEK_AT = 2, HINT_AT = 3, SKIP_AT = 6, SKIP_T = 120;

  var canvas = $('cv');
  var dirty = true, baked = null, bakedFor = null, bakeCv = document.createElement('canvas');
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { baked = null; dirty = true; } });
  var ctx = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton();

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('troll-level');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = SL.loadSave(store.get('save', null) || oldSave());
  // The first version kept only star counts: its players keep the characters they had opened.
  function oldSave() {
    var stars = store.get('stars', null);
    if (!Array.isArray(stars)) return null;
    var total = stars.reduce(function (a, b) { return a + (+b || 0); }, 0);
    var OLD = { blob: 0, party: 5, shades: 12, cat: 20, ninja: 30, crown: 40, alien: 50, gold: 60, astro: 90 };
    return { kept: Object.keys(OLD).filter(function (k) { return total >= OLD[k]; }), skin: store.get('skin', 'blob'), coach: total > 0, deaths: +store.get('total', 0) || 0 };
  }
  // a new class period on a shared computer starts again from level 1-1
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('troll-level', { id: 'main', start: 0.5, target: 0.7 });

  /* ------------------------------------------------------------ state */
  var mode = 'title', idx = 0, w = null, demo = null, roundOpen = false, settled = null;
  var clock = 0, levelT = 0, winT = 0, cardT = 0, few = SL.FEW;
  var troll = { mood: 'idle', t: 0 }, bubbles = [], pops = [], banner = null;
  var peek = false, peekUsed = false, hintOn = false, skipOn = false, coach = false, coachStep = 0, scripted = null;
  var touch = { l: false, r: false, j: false, p: false }, touchUi = false;
  function lvl(i) { return SL.LEVELS[i]; }
  function worldOf(i) { return SL.WORLDS[lvl(i).world]; }
  function nextLevel() { return fresh ? 0 : SL.nextUp(save); }
  function say(text) { $('live').textContent = text; }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scr-title', select: 'scr-select', skins: 'scr-skins', pause: 'scr-pause', win: 'scr-win', end: 'scr-end' };
  function setMode(m) {
    mode = m;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== m;
    $('hud').hidden = m !== 'play';
    $('btn-skip-hud').hidden = !(m === 'play' && skipOn);
    $('touch').hidden = !(m === 'play' && touchUi);
    document.body.dataset.mode = m;
    if (m === 'title') paintTitle();
    if (m === 'select') paintSelect();
    if (m === 'skins') paintSkins();
    if (m === 'play') { Kit.keys.reset(); clearTouch(); if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
    dirty = true;
  }
  function paintTitle() {
    var n = nextLevel(), r = SL.nextUp(save);
    $('play-label').textContent = LTR(lvl(n).id) + ' · ' + lvl(n).name;
    $('t-stars').textContent = LTR(SL.totalStars(save) + '/' + N * 3);
    $('btn-resume-level').hidden = !(fresh && r > 0);
    $('btn-resume-level').textContent = 'تابع من ' + LTR(lvl(r).id) + ' ▶';
    $('skins-new').hidden = !newSkins();
    if (!demo || demo.def !== lvl(n)) demo = SL.create(lvl(n));
  }
  function newSkins() {
    var seen = +store.get('skinsSeen', 0) || 0;
    return SL.SKINS.some(function (k) { return k.need > 0 && k.need > seen && SL.skinOpen(save, k.id); });
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function paintSelect() {
    $('s-stars').textContent = LTR(SL.totalStars(save) + '/' + N * 3);
    var box = $('worlds'), open = SL.unlocked(save), next = SL.nextUp(save);
    box.textContent = '';
    SL.WORLDS.forEach(function (wd, wi) {
      var sec = el('section', 'world');
      sec.style.setProperty('--wc', wd.color);
      sec.appendChild(el('h3', '', (wi + 1) + ' · ' + wd.name));
      var row = el('div', 'lvls');
      SL.LEVELS.forEach(function (d, i) {
        if (d.world !== wi) return;
        var b = el('button', 'lvl' + (i === next ? ' next' : '') + (save.skips.indexOf(i) >= 0 && !save.stars[i] ? ' skipped' : ''));
        b.type = 'button';
        b.disabled = i > open;
        b.appendChild(el('b', '', i > open ? '🔒' : d.id)).dir = 'ltr';
        var st = el('span', 'st', '★★★');
        st.dataset.n = save.stars[i] || 0;
        b.appendChild(st);
        b.title = d.name;
        b.setAttribute('aria-label', d.id + ' ' + d.name + (i > open ? ' (مقفلة)' : ' · ' + (save.stars[i] || 0) + ' من 3 نجوم'));
        b.addEventListener('click', function () { if (J) J.select(); start(i); });
        row.appendChild(b);
      });
      sec.appendChild(row);
      box.appendChild(sec);
    });
  }
  function paintSkins() {
    var total = SL.totalStars(save), box = $('skins');
    $('k-stars').textContent = LTR(total + '⭐');
    box.textContent = '';
    SL.SKINS.forEach(function (k) {
      var open = SL.skinOpen(save, k.id), b = el('button', 'skin' + (save.skin === k.id ? ' on' : ''));
      b.type = 'button';
      b.disabled = !open;
      var cv = el('canvas');
      cv.width = 84; cv.height = 84;
      var c = cv.getContext('2d');
      c.scale(1.6, 1.6);
      A.hero(c, { x: (84 / 1.6 - SL.PW) / 2, y: 84 / 1.6 - SL.PH - 3, face: 1, vx: 0, vy: 0, ground: true, t: 0, skin: k.id });
      if (!open) { c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#2a2350'; c.fillRect(0, 0, 84, 84); }
      b.appendChild(cv);
      b.appendChild(el('span', '', open ? k.name : '🔒 ' + LTR(k.need + '⭐')));
      b.setAttribute('aria-pressed', String(save.skin === k.id));
      b.setAttribute('aria-label', k.name + (open ? '' : ' (تحتاج ' + k.need + ' نجمة)'));
      b.addEventListener('click', function () { if (!open) return; save.skin = k.id; persist(); if (J) J.select(); paintSkins(); dirty = true; });
      box.appendChild(b);
    });
    store.set('skinsSeen', total);
    $('skins-new').hidden = true;
  }

  /* ------------------------------------------------------------ a level */
  function start(i) {
    closeRound();
    idx = Kit.clamp(i | 0, 0, N - 1);
    var d = lvl(idx);
    w = SL.create(d);
    few = Math.round(dda.value(4.4, 1.6));
    baked = null; settled = null; winT = 0; levelT = 0; cardT = 0;
    troll = { mood: 'idle', t: 0 }; bubbles = []; pops = [];
    peek = false; peekUsed = false; hintOn = false; skipOn = false; scripted = null;
    fx.clear(); shake.update(99);
    coach = !save.coach && idx === 0; coachStep = 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.track.tier(dda.tier);
    Kit.stats.round('L' + d.id);
    banner = { text: LTR(d.id) + ' · ' + d.name, sub: idx === 0 || lvl(idx - 1).world !== d.world ? worldOf(idx).name : '', t: 2.2 };
    say(d.id + ' ' + d.name);
    setMode('play');
  }
  function closeRound() {
    if (!roundOpen) return;
    roundOpen = false;
    Kit.stats.end('quit');
    if (coach) coach = false;
    persist();
  }
  function settle() {
    if (!roundOpen) return;
    roundOpen = false;
    var stars = SL.starsFor(w, few);
    Kit.stats.end('win', w.deaths);
    dda.result(w.deaths <= 1 ? 1 : w.deaths <= 3 ? 0.8 : w.deaths <= 6 ? 0.55 : 0.3);
    var news = SL.record(save, idx, stars, w.deaths);
    if (w.pranked) save.pranks++;
    if (coach) { coach = false; save.coach = true; Kit.stats.tutorial('done'); }
    fresh = false;
    settled = { stars: stars, deaths: w.deaths, pranked: w.pranked, news: news, last: idx === N - 1 };
    persist();
    winT = 1.3;
  }
  function showWin() {
    var r = settled, i, stars = $('w-stars').children;
    $('w-lvl').textContent = worldOf(idx).name + ' · ' + LTR(lvl(idx).id);
    $('w-title').textContent = r.stars === 3 ? 'مقلب كامل! 🏆' : r.deaths === 0 ? 'لم تُخدَع أبدًا! 😎' : 'وصلت! 🎉';
    for (i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
    $('w-r2').className = r.deaths <= few ? 'ok' : '';
    $('w-r3').className = r.pranked ? 'ok' : '';
    $('w-few').textContent = LTR(few);
    $('w-deaths').textContent = LTR(r.deaths);
    var news = '';
    if (r.news.skin) news = 'شخصية جديدة: ' + r.news.skin.name + '! 🎁';
    else if (r.news.world > 0) news = 'عالم جديد: ' + SL.WORLDS[r.news.world].name + '! 🗺';
    else if (!r.pranked) news = 'في المرحلة زرّ أحمر 🪣 مخبّأ... ماذا يفعل بالترول؟';
    $('w-news').hidden = !news;
    $('w-news').textContent = news;
    cardT = 0;
    setMode(r.last ? 'end' : 'win');
    if (r.last) {
      $('e-stars').textContent = LTR(SL.totalStars(save) + '/' + N * 3);
      $('e-deaths').textContent = LTR(save.deaths);
      $('e-pranks').textContent = LTR(save.pranks);
    }
    say((r.last ? 'أنهيت كل المراحل! ' : 'وصلت! ') + r.stars + ' من 3 نجوم.');
    if (J) for (var s = 1; s <= r.stars; s++) J.star(s);
  }
  function skip() {
    if (!w || w.phase === 'won' || !skipOn) return;
    var i = idx;
    if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); }
    dda.result(0.1);
    SL.skip(save, i);
    persist();
    if (J) J.whoosh(0.6);
    if (i + 1 < N) start(i + 1); else setMode('select');
  }
  function leave(to) { closeRound(); w = null; setMode(to); }

  /* ------------------------------------------------------------ pause */
  function pause() { if (mode === 'play' && w && w.phase !== 'won') { Kit.keys.reset(); clearTouch(); paintPause(); setMode('pause'); } }
  function resume() { if (mode === 'pause') setMode('play'); }
  function paintPause() {
    $('p-info').textContent = worldOf(idx).name + ' · ' + LTR(lvl(idx).id) + ' · 😵 ' + LTR(w ? w.deaths : 0);
    $('btn-skip').hidden = !skipOn;
  }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); clearTouch(); } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ input */
  var LEFT = ['ArrowLeft', 'KeyA'], RIGHT = ['ArrowRight', 'KeyD'], JUMP = ['ArrowUp', 'KeyW', 'Space'], PEEK = ['ArrowDown', 'KeyS'];
  function input() {
    if (scripted && scripted.length) return scripted.shift();
    return { l: Kit.keys.anyDown(LEFT) || touch.l, r: Kit.keys.anyDown(RIGHT) || touch.r, j: Kit.keys.anyDown(JUMP) || touch.j };
  }
  function isButton(t) { return !!(t && t.closest && t.closest('button')); }
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (mode === 'play') pause();
      else if (mode === 'pause') resume();
      else if (c === 'Escape' && (mode === 'select' || mode === 'skins')) setMode('title');
      else if (c === 'Escape' && (mode === 'win' || mode === 'end')) leave('select');
      return;
    }
    if (e.repeat) return;
    // (no preventDefault on game keys: Kit.keys ignores a prevented key, and Kit stops the scrolling)
    if (mode === 'play') {
      if (c === 'KeyR') start(idx);
      else if (c === 'KeyK' && skipOn) skip();
      return;
    }
    if (isButton(e.target)) return;
    var go = c === 'Enter' || c === 'NumpadEnter' || c === 'Space';
    if (mode === 'title' && go) { e.preventDefault(); start(nextLevel()); }
    else if (mode === 'pause' && go) { e.preventDefault(); resume(); }
    else if ((mode === 'win' || mode === 'end') && cardT > 0.5) {
      if (c === 'KeyR') start(idx);
      else if (go && mode === 'win') { e.preventDefault(); start(idx + 1); }
      else if (go && mode === 'end') { e.preventDefault(); leave('select'); }
    }
  });
  // the on-screen buttons (shown once the screen is touched)
  function clearTouch() {
    touch.l = touch.r = touch.j = touch.p = false;
    ['t-left', 't-right', 't-jump', 't-peek'].forEach(function (id) { $(id).classList.remove('on'); });
  }
  [['t-left', 'l'], ['t-right', 'r'], ['t-jump', 'j'], ['t-peek', 'p']].forEach(function (pair) {
    var b = $(pair[0]), key = pair[1];
    function set(on, e) { if (e) e.preventDefault(); touch[key] = on; b.classList.toggle('on', on); }
    b.addEventListener('pointerdown', function (e) { try { b.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } set(true, e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (ev) { b.addEventListener(ev, function () { set(false); }); });
    b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  });
  window.addEventListener('pointerdown', function (e) {
    if (e.pointerType !== 'touch' || touchUi) return;
    touchUi = true;
    document.body.classList.add('touch');
    if (mode === 'play') $('touch').hidden = false;
  }, true);

  function on(id, fn) { $(id).addEventListener('click', fn); }
  on('btn-play', function () { start(nextLevel()); });
  on('btn-resume-level', function () { fresh = false; start(SL.nextUp(save)); });
  on('btn-levels', function () { if (J) J.select(); setMode('select'); });
  on('btn-skins', function () { if (J) J.select(); setMode('skins'); });
  on('btn-sel-back', function () { if (J) J.back(); setMode('title'); });
  on('btn-skin-back', function () { if (J) J.back(); setMode('title'); });
  on('btn-pause', pause);
  on('btn-retry', function () { start(idx); });
  on('btn-resume', resume);
  on('btn-restart', function () { start(idx); });
  on('btn-p-levels', function () { leave('select'); });
  on('btn-skip', skip);
  on('btn-skip-hud', skip);
  on('btn-next', function () { start(idx + 1); });
  on('btn-replay', function () { start(idx); });
  on('btn-w-levels', function () { leave('select'); });
  on('btn-e-levels', function () { leave('select'); });
  on('btn-e-menu', function () { leave('title'); });

  /* ------------------------------------------------------------ the troll talks */
  var TEASE = ['ههههه! 😂', 'وقعت في المقلب!', 'مرة أخرى؟ 😜', 'كنت أعرف أنك ستقع!', 'هههه! لا تستسلم!', 'خدعة قديمة! 🤭'];
  var PIT = ['إلى أين؟ 😂', 'هوووب! وداعًا!', 'هههه! الحفرة جائعة!'];
  function talk(text, t) {
    bubbles = [{ text: text, t: t || 2.6, max: t || 2.6 }];
    say(text);
  }
  function mood(m, t) { troll.mood = m; troll.t = t; }
  function pop(text, x, y, color) { pops.push({ text: text, x: x, y: y, t: 1.2, color: color || '#ffffff' }); }

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    clock += dt;
    fx.update(dt); shake.update(dt);
    for (var i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; pops[i].y -= 34 * dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    for (i = bubbles.length - 1; i >= 0; i--) if ((bubbles[i].t -= dt) <= 0) bubbles.splice(i, 1);
    if (mode === 'win' || mode === 'end') cardT += dt;
    if (mode !== 'play' || !w) { Kit.keys.endFrame(); return; }
    if (banner && (banner.t -= dt) <= 0) banner = null;
    if (troll.t > 0 && (troll.t -= dt) <= 0) troll.mood = w.pranked ? 'wet' : 'idle';
    if (w.phase === 'won') {
      Kit.stats.busy();
      winT -= dt;
      if (winT > 0.3 && Math.floor(clock * 20) % 3 === 0) fx.burst(w.door.x + T / 2, w.door.y + 20, { count: 3, speed: 300, colors: ['#ffd84d', '#ff7ac0', '#58c7ff', '#5ccf6a'], gravity: 520, life: 1 });
      if (winT <= 0 && settled) showWin();
      Kit.keys.endFrame();
      return;
    }
    levelT += dt;
    var inp = input();
    var canPeek = w.deaths >= PEEK_AT;
    peek = canPeek && (Kit.keys.anyDown(PEEK) || touch.p);
    if (peek) { peekUsed = true; inp = { l: false, r: false, j: false }; }   // you stand still to look
    if (inp.l || inp.r || inp.j) Kit.stats.act();
    handle(SL.step(w, inp));
    if (!hintOn && w.deaths >= HINT_AT && w.def.hint) { hintOn = true; say('تلميح: ' + w.def.hint); if (J) J.chime(1); }
    if (!skipOn && (w.deaths >= SKIP_AT || levelT > SKIP_T)) { skipOn = true; $('btn-skip-hud').hidden = false; }
    $('t-peek').hidden = !canPeek;
    if (coach) coachTick();
    Kit.keys.endFrame();
  }
  function coachTick() {
    var p0 = w.p.start;
    if (coachStep === 0 && Math.abs(w.pl.x - p0.x) > T * 2) coachStep = 1;
    if (coachStep === 1 && !w.pl.ground && w.pl.vy < 0) coachStep = 2;
  }
  function heroAt() { return { x: w.pl.x + SL.PW / 2, y: w.pl.y + SL.PH / 2 }; }
  function trollAt() { var t = w.def.troll || [16, 3]; return { x: t[0] * T + T / 2, y: t[1] * T + T }; }
  var SKIN_COL = { blob: '#ff8a3d', party: '#ff5d9e', shades: '#4dd2ff', cat: '#ffb84d', ninja: '#3b3f58', crown: '#a77bff', alien: '#7ee05a', astro: '#ffffff', gold: '#ffd84d' };
  function handle(ev) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i], h = heroAt();
      switch (e.t) {
        case 'jump': if (J) J.jump(0.5); break;
        case 'land': if (J) J.land(0.3); fx.burst(h.x, w.pl.y + SL.PH, { count: 5, speed: 90, color: '#ffffffaa', gravity: 200, life: 0.35, size: 4 }); break;
        case 'bonk': if (J) J.tap(); break;
        case 'spring':
          if (J) J.jump(1);
          fx.burst(h.x, w.pl.y + SL.PH, { count: 10, speed: 200, colors: ['#ffb627', '#ff5d73'], gravity: 300, life: 0.4 });
          break;
        case 'die':
          save.deaths++;
          if (J) J.fail();
          shake.add(e.by === 'crush' ? 16 : 10);
          fx.burst(h.x, Math.min(h.y, H - 10), { count: 26, speed: 330, colors: [SKIN_COL[save.skin] || '#ff8a3d', '#ffffff'], gravity: 600, life: 0.7 });
          Kit.track.miss();
          mood('laugh', 1.6);
          if (e.by === 'fake') talk('الباب المزيف يعضّ! 😈');
          else if (!bubbles.length || bubbles[0].t < bubbles[0].max - 0.8) talk(e.by === 'pit' ? PIT[w.deaths % PIT.length] : TEASE[w.deaths % TEASE.length], 1.8);
          if (w.deaths === PEEK_AT) pop('👓 نظّارة كشف الخدع!', W / 2, H - 120, '#d8c4ff');
          break;
        case 'respawn': if (J) J.whoosh(0.3); break;
        case 'trick': mood('laugh', 0.9); break;
        case 'say': talk(e.text); break;
        case 'door': if (J) J.whoosh(0.8); break;
        case 'drop': if (J) J.whoosh(0.4); break;
        case 'thud': if (J) J.impact(0.7); shake.add(8); break;
        case 'reveal': if (J) J.pop(0.6); pop('منصة خفية! 👀', h.x, h.y - 50, '#bff3ff'); break;
        case 'fake-floor': pop('أرض مزيفة!', h.x, h.y - 50, '#ffd84d'); break;
        case 'flag': if (J) J.chime(2); pop('نقطة حفظ ✓', h.x, h.y - 50, '#7dff9a'); Kit.track.hit(); break;
        case 'prank':
          var t = trollAt();
          if (J) { J.coin(3); J.pop(1); }
          fx.burst(t.x, t.y - 110, { count: 40, speed: 260, colors: ['#4dd2ff', '#9fe8ff', '#ffffff'], gravity: 700, life: 0.9, angle: Math.PI / 2, spread: 1.6 });
          mood('wet', 0);
          talk('آآخ! من وضع الدلو؟! 💦');
          pop('مقلب! 🪣 +⭐', h.x, h.y - 50, '#7fe3ff');
          Kit.track.hit();
          break;
        case 'win':
          if (J) J.levelUp();
          mood(w.pranked ? 'wet' : 'angry', 99);
          talk(w.pranked ? 'غرقت وخسرت! هذا ليس عدلًا! 😤' : 'لا! سأمسك بك في المرحلة القادمة! 😤', 2);
          settle();
          break;
      }
    }
  }

  /* ------------------------------------------------------------ drawing */
  function bake(d) {
    var k = Math.max(0.5, Math.min(2, (view.scale || 1) * (view.dpr || 1)));
    bakeCv.width = Math.round(W * k); bakeCv.height = Math.round(H * k);
    var c = bakeCv.getContext('2d');
    c.setTransform(k, 0, 0, k, 0, 0);
    A.bake(c, d);
    baked = bakeCv; bakedFor = d;
  }
  canvas.addEventListener('contextrestored', function () { baked = null; dirty = true; });
  bakeCv.addEventListener('contextrestored', function () { baked = null; dirty = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; });
  var MOVING = { title: 1, play: 1 };
  function render() {
    if (!MOVING[mode] && !dirty) return;
    dirty = false;
    var s = w && mode !== 'title' && mode !== 'select' && mode !== 'skins' ? w : demo;
    if (!s) { demo = SL.create(lvl(nextLevel())); s = demo; }
    if (!baked || bakedFor !== s.def) bake(s.def);
    var c = ctx;
    c.save();
    c.translate(shake.x, shake.y);
    c.drawImage(baked, 0, 0, W, H);
    var mine = s === w;
    A.frame(c, s, { t: clock, skin: save.skin, peek: mine && peek, troll: mine ? troll : { mood: 'idle' }, hideHero: mine && w.phase === 'won' && winT < 1.1 });
    fx.draw(c);
    c.restore();
    if (!mine) return;
    if (mode !== 'win' && mode !== 'end') drawBubble(c);
    drawPops(c);
    if (mode === 'play' || mode === 'pause') drawHud(c);
  }
  function pill(c, x, y, text, bg, fg, size, align) {
    c.font = '700 ' + size + 'px ' + FONT;
    var tw = c.measureText(text).width, ww = tw + size * 1.3, hh = size * 1.75;
    var x0 = align === 'left' ? x : align === 'right' ? x - ww : x - ww / 2;
    c.fillStyle = bg; A.rr(c, x0, y - hh / 2, ww, hh, hh / 2); c.fill();
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x0 + ww / 2, y + 1);
    return ww;
  }
  function starIcon(c, x, y, r, on, faded) {
    c.save();
    c.beginPath();
    for (var k = 0; k < 10; k++) { var a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    c.closePath();
    if (on) { c.fillStyle = '#ffd84d'; c.fill(); } else { c.strokeStyle = faded ? '#ffffff44' : '#ffffffcc'; c.lineWidth = 2.5; c.stroke(); }
    c.restore();
  }
  function drawHud(c) {
    var d = w.def, x = W - 84, okFew = w.deaths <= few;
    pill(c, x, 34, LTR(d.id) + ' · ' + d.name, '#1c1a3acc', '#ffffff', 21, 'right');
    // the three stars of this level: the door, few tricks fallen for (lost once you pass the limit), the prank
    c.fillStyle = '#1c1a3acc'; A.rr(c, x - 236, 62, 236, 42, 21); c.fill();
    c.font = '700 19px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillStyle = '#fff'; c.fillText('🚪', x - 50, 84);
    starIcon(c, x - 24, 83, 12, false, false);
    c.fillStyle = okFew ? '#fff' : '#ff9aa8'; c.fillText('😵' + LTR(w.deaths + '/' + few), x - 118, 84);
    starIcon(c, x - 76, 83, 12, false, !okFew);
    c.fillStyle = '#fff'; c.fillText('🪣', x - 196, 84);
    starIcon(c, x - 170, 83, 12, w.pranked, false);
    if (banner) {
      c.globalAlpha = Math.min(1, banner.t * 2);
      pill(c, W / 2, 150, banner.text, worldOf(idx).color, '#1c1a3a', 34);
      if (banner.sub) pill(c, W / 2, 208, banner.sub, '#1c1a3acc', '#ffffff', 21);
      c.globalAlpha = 1;
    }
    var line = null;
    if (coach && !banner) {
      if (coachStep === 0) line = touchUi ? 'امشِ بالزرّين ◀ ▶' : 'امشِ بالسهمين ← →';
      else if (coachStep === 1) line = touchUi ? 'اقفز بالزر ⤒' : 'اقفز بالسهم ↑ أو المسافة';
      else if (w.seen[0]) line = 'الباب يهرب! الحق به 🚪';
    }
    if (hintOn && !banner) line = '💡 ' + w.def.hint;
    var low = touchUi ? H - 150 : H - 40;
    if (line) pill(c, W / 2, low - (w.deaths >= PEEK_AT && !touchUi ? 52 : 0), line, '#ffffffee', '#1c1a3a', 22);
    // the glasses (on touch screens their own button says it)
    if (w.deaths >= PEEK_AT && !touchUi) {
      var pl = peek ? '👓 ترى كل الخدع الآن' : '👓 اثبت على ↓ لترى الخدع';
      if (peek || !peekUsed || Math.floor(clock / 6) % 2 === 0) pill(c, W / 2, H - 40, pl, peek ? '#7a3cffee' : '#1c1a3acc', '#ffffff', 19);
    }
  }
  function drawBubble(c) {
    if (!bubbles.length || !w.def.troll) return;
    var b = bubbles[0], t = trollAt();
    c.save();
    c.globalAlpha = Math.min(1, b.t * 3, (b.max - b.t) * 8);
    c.font = '700 21px ' + FONT;
    var tw = c.measureText(b.text).width, ww = tw + 30, hh = 44;
    var x = Kit.clamp(t.x - ww / 2, 8, W - ww - 8), y = Math.max(8, t.y - 162);
    // above the troll, unless the corner buttons and the star bar are there: then under his cloud
    var under = y < 112 && (x + ww > W - 330 || x < 160);
    if (under) y = t.y + 26;
    c.fillStyle = '#ffffff'; c.strokeStyle = '#1c1a3a'; c.lineWidth = 3;
    A.rr(c, x, y, ww, hh, 18); c.fill(); c.stroke();
    c.beginPath();
    if (under) { c.moveTo(t.x - 8, y + 1); c.lineTo(t.x + 4, y - 14); c.lineTo(t.x + 10, y + 1); }
    else { c.moveTo(t.x - 8, y + hh - 1); c.lineTo(t.x + 4, y + hh + 14); c.lineTo(t.x + 10, y + hh - 1); }
    c.closePath(); c.fill();
    c.fillStyle = '#1c1a3a'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(b.text, x + ww / 2, y + hh / 2 + 1);
    c.restore();
  }
  function drawPops(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 24px ' + FONT; c.lineWidth = 6; c.strokeStyle = '#1c1a3a';
    for (var i = 0; i < pops.length; i++) {
      var p = pops[i], x = Kit.clamp(p.x, 120, W - 120);
      c.globalAlpha = Math.min(1, p.t * 2);
      c.strokeText(p.text, x, p.y); c.fillStyle = p.color; c.fillText(p.text, x, p.y);
    }
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r2 = function (v) { return Math.round(v * 100) / 100; };
  window.__game = {
    get mode() { return mode; },
    get player() { return w ? { x: r2(w.pl.x), y: r2(w.pl.y), vx: r2(w.pl.vx), vy: r2(w.pl.vy), ground: w.pl.ground, dead: w.phase === 'dead' } : null; },
    get state() {
      return {
        mode: mode, level: idx, id: lvl(idx).id, deaths: w ? w.deaths : 0, pranked: !!(w && w.pranked), won: !!(w && w.phase === 'won'),
        cp: w ? w.cp : -1, seen: w ? Object.keys(w.seen).length : 0, coach: coach, coachStep: coachStep, hint: hintOn, peek: peek,
        canPeek: !!(w && w.deaths >= PEEK_AT), skip: skipOn, few: few, troll: troll.mood, bubble: bubbles.length ? bubbles[0].text : '',
        stars: settled ? settled.stars : 0, skin: save.skin, fresh: fresh, next: nextLevel()
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    world: function () { return w; },
    start: function (i) { start(i); },
    // play recorded frames ({ l, r, j } each) instead of the keys, one per step
    feed: function (frames) { scripted = frames.slice(); }
  };

  setMode('title');
  Kit.loop(update, render, { paused: function () { return mode !== 'play'; } });
  Kit.ready();
})();

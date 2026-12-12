/*
 * Sneaky Levels (المراحل الماكرة) — main controller: screens, input, save,
 * sounds, effects and rendering. Engine = engine.js, levels = levels.js,
 * drawing helpers = art.js.
 */
(function () {
  'use strict';
  var K = window.Kit, E = window.TrollEngine, LV = window.TrollLevels, Art = window.TrollArt;
  var LEVELS = LV.LEVELS, WORLDS = LV.WORLDS, N = LEVELS.length, MAXSTARS = N * 3;
  // Worlds differ in size: FIRST[w] is world w's first level index (FIRST[WORLDS.length] = N),
  // WOF[i] the world of level i.
  var FIRST = [], WOF = [];
  WORLDS.forEach(function (wd, w) { FIRST.push(WOF.length); for (var k = 0; k < wd.n; k++) WOF.push(w); });
  FIRST.push(WOF.length);
  function solution(i) { return LEVELS[i].sol || (window.TrollSolutions || [])[i]; }
  var T = E.T, PH = E.PH, FONT = Art.FONT;
  var $ = function (id) { return document.getElementById(id); };

  /* ================================================================ save */
  var store = K.store('troll-level');
  function arr(v) { var a = Array.isArray(v) ? v.slice(0, N) : []; while (a.length < N) a.push(null); return a; }
  var save = {
    best: arr(store.get('best', [])),       // fewest deaths per level (null = not beaten)
    stars: arr(store.get('stars', [])),     // best stars per level
    total: +store.get('total', 0) || 0,      // all deaths ever
    unl: Math.max(0, Math.min(N - 1, +store.get('unl', 0) || 0)), // highest unlocked level index
    skin: store.get('skin', 'blob'),
    last: Math.max(0, Math.min(N - 1, +store.get('last', 0) || 0)),
    ended: !!store.get('ended', false)
  };
  // A won level unlocks the next one, also in saves from before a world was added.
  for (var q = 0; q < N - 1; q++) if (save.best[q] != null && save.unl <= q) save.unl = q + 1;
  // Writes everything. If storage refuses a write, the shared warning offers a
  // retry; it clears only once every key is saved. (There is no background music,
  // so the 'music' key of an old save is neither read nor written.)
  var saveUi = K.saveStatus({ retry: persist });
  function periodNow() { return Math.max(Date.now(), (K.period && K.period.start) || 0); }
  function stampPeriod() { store.set('lastTs', periodNow()); }
  function isFreshPeriod() {
    var ts = store.get('lastTs', 0);
    if (K.period && K.period.isFresh && K.period.isFresh(ts)) return true;
    var gap = (K.period && K.period.gapMs) || 15e5;
    return typeof ts === 'number' && ts > 0 && (Date.now() - ts) >= gap;
  }
  function persist() {
    var ok = true;
    ['best', 'stars', 'total', 'unl', 'skin', 'last', 'ended'].forEach(function (k) { if (store.set(k, save[k]) === false) ok = false; });
    if (ok) { stampPeriod(); saveUi.saved(); } else saveUi.failed();
    return ok;
  }
  function starCount() { var s = 0; for (var i = 0; i < N; i++) s += save.stars[i] || 0; return s; }
  function doneCount() { var s = 0; for (var i = 0; i < N; i++) if (save.best[i] != null) s++; return s; }
  function skinUnlocked(sk) { return starCount() >= sk.stars; }
  if (!skinUnlocked(Art.skinById(save.skin))) save.skin = 'blob';

  /* ============================================================== canvas */
  var cv = $('cv'), ui = $('ui');
  K.art.init({ canvas: cv, mode: '2d', theme: 'day' });
  // staticDirty: rebake the level canvas. sceneDirty: a still menu/pause scene
  // needs one more frame (see render).
  var staticDirty = true, sceneDirty = true;
  var view = K.fit(cv, 1280, 720, {
    onResize: function (v) {
      ui.style.transform = 'translate(' + cv.style.left + ',' + cv.style.top + ') scale(' + v.scale + ')';
      staticDirty = true; sceneDirty = true;
    }
  });
  var ctx = view.ctx;
  // A GPU reset (e.g. after sleep) can blank this canvas and the baked level
  // canvas (see ensureStatic): rebake and redraw when either comes back.
  function restored() { Art.invalidate(); staticDirty = true; sceneDirty = true; }
  cv.addEventListener('contextrestored', restored);
  var artFx = K.art.fx(420), fxBusy = 0, shT = 0, popBusy = 0;
  var squish = K.art.spring(220, 13);
  K.art.quality.on(function () { Art.invalidate(); staticDirty = true; sceneDirty = true; });
  function puff(x, y, o) {
    o = o || {};
    var n = o.n || o.count || 8, color = o.color, shape = o.shape || 'dot', life;
    if (!color && o.colors) {
      color = o.colors[(K.art.rand() * o.colors.length) | 0];
      if (!o.shape && o.colors.length > 3) shape = 'confetti';
    }
    artFx.burst(x, y, { n: n, color: color || '#ffffff', speed: o.speed, life: o.life, size: o.size, shape: shape });
    life = (o.life || 0.6) * 1.15;
    if (life > fxBusy) fxBusy = life;
  }
  var fx = { burst: puff, update: function (dt) { artFx.update(dt); if (fxBusy > 0) fxBusy -= dt; }, draw: function (c) { artFx.draw(c); }, clear: function () { artFx.update(4); fxBusy = 0; } };
  var shake = {
    add: function (v) { K.art.shake.add(v > 1 ? Math.min(0.55, v / 16) : v); shT = 0.4; },
    update: function (dt) { K.art.shake.update(dt); if (shT > 0) shT -= dt; },
    apply: function (c) { K.art.shake.apply(c); }
  };
  function cheek(x, y) {
    K.art.pop(TAUNT[(K.art.rand() * TAUNT.length) | 0], x, y - 26, { color: '#ffe14d', size: 22 });
    popBusy = 0.85;
  }

  /* ============================================================== sounds */
  var A = K.audio, STY = { s: 'sine', t: 'triangle', q: 'square', w: 'sawtooth' };
  function tn(f, to, ty, d, v, dl) {
    var o = { freq: f, type: STY[ty] || 'triangle', dur: d, vol: v };
    if (to) o.to = to;
    if (dl) o.delay = dl;
    A.tone(o);
  }
  function ns(d, v, fl, to) { A.noise({ dur: d, vol: v, filter: fl, to: to }); }
  var S = {
    jump: function () { tn(300, 640, 't', 0.12, 0.2); tn(600, 1280, 'q', 0.06, 0.035); },
    land: function (v) { tn(170, 70, 't', 0.08, Math.min(0.3, 0.08 + v / 4000)); },
    splat: function () { ns(0.28, 0.4, 2400, 200); tn(520, 90, 'w', 0.25, 0.16); tn(140, 50, 's', 0.3, 0.3); },
    respawn: function () { tn(420, 900, 's', 0.1, 0.14); },
    shing: function () { tn(1500, 2600, 'q', 0.06, 0.07); ns(0.08, 0.18, 7000, 3000); },
    rumble: function () { ns(0.35, 0.2, 300, 120); },
    thud: function () { ns(0.35, 0.45, 900, 60); tn(110, 40, 's', 0.25, 0.35); },
    crack: function () { ns(0.09, 0.22, 3500, 800); tn(240, 120, 'q', 0.05, 0.06); },
    giggle: function () {
      [880, 1175, 988, 1319].forEach(function (f, i) { tn(f, f * 1.12, 't', 0.07, 0.12, i * 0.07); });
      ns(0.25, 0.12, 3000, 500);
    },
    buzz: function () { tn(90, 150, 'w', 0.45, 0.13); tn(180, 300, 'w', 0.45, 0.06); },
    flip: function (up) { tn(up ? 250 : 900, up ? 900 : 250, 's', 0.22, 0.2); tn(up ? 500 : 1800, up ? 1800 : 500, 't', 0.22, 0.06); },
    wobble: function () { [0, 1, 2, 3].forEach(function (i) { tn(i % 2 ? 500 : 350, i % 2 ? 350 : 500, 's', 0.1, 0.15, i * 0.09); }); },
    boing: function () { tn(180, 760, 's', 0.18, 0.28); tn(760, 420, 's', 0.14, 0.14, 0.16); },
    bonk: function () { tn(300, 120, 'q', 0.07, 0.12); },
    sparkle: function () { [1319, 1568, 2093].forEach(function (f, i) { tn(f, 0, 't', 0.1, 0.12, i * 0.06); }); },
    raspberry: function () { tn(110, 70, 'w', 0.45, 0.2); tn(116, 74, 'q', 0.45, 0.08); },
    elevator: function () { tn(200, 420, 't', 0.6, 0.12); },
    moon: function () { [392, 523, 659, 784].forEach(function (f, i) { tn(f, f * 1.5, 's', 0.35, 0.12, i * 0.09); }); },
    whoosh: function () { ns(0.22, 0.14, 2500, 400); },
    poof: function () { ns(0.2, 0.2, 1600, 300); tn(600, 200, 's', 0.12, 0.12); },
    win: function () { [523, 659, 784, 1047, 1319].forEach(function (f, i) { tn(f, 0, 'q', 0.12, 0.12, i * 0.075); tn(f / 2, 0, 't', 0.14, 0.18, i * 0.075); }); },
    star: function (i) { tn([784, 988, 1319][i], [1175, 1480, 1976][i], 'q', 0.14, 0.14); tn([1568, 1976, 2637][i], 0, 't', 0.2, 0.08, 0.06); },
    cheer: function () { [659, 784, 988, 1319, 988, 1319, 1568].forEach(function (f, i) { tn(f, 0, 't', 0.15, 0.2, i * 0.09); }); },
    click: function () { tn(700, 900, 'q', 0.05, 0.1); },
    nope: function () { tn(220, 160, 'q', 0.12, 0.12); tn(180, 120, 'q', 0.14, 0.12, 0.1); }
  };

  /* ============================================================== text */
  var TAUNT = [
    'هاها! لم تتوقع هذا!', 'أوبس!', 'مرة أخرى؟', 'الفخ يضحك عليك!', 'تقريبًا... تقريبًا!',
    'المرحلة 1 - أنت 0', 'لا تستسلم!', 'هل رأيت الفخ الآن؟', 'ركّز يا بطل!', 'كان ذلك مضحكًا!',
    'حاول مرة أخرى!', 'المرحلة ماكرة جدًا!'
  ];
  var CAUSE = {
    spike: ['آخ! شوكة!', 'من أين جاء هذا الشوك؟!', 'الشوك يحب المفاجآت!'],
    fall: ['إلى الأسفل... بعيدًا!', 'وداعًا يا أرض!', 'سقطة كبيرة!'],
    crush: ['صرت فطيرة!', 'طاخ! مثل الفطيرة!', 'انتبه لرأسك!'],
    saw: ['المنشار كان جائعًا!', 'زززز! أمسكك المنشار!'],
    door: ['هذا ليس بابًا!', 'باب مزيف! هاها!']
  };
  var WIN_TITLES = ['أحسنت!', 'رائع!', 'نجوت!', 'ممتاز!', 'يا سلام!', 'بطل!'];
  var WIN_SUBS = ['لقد كشفت الخدعة!', 'المرحلة لم تستطع خداعك!', 'عقلك أذكى من الفخاخ!', 'هل أنت ساحر؟'];
  var HINT_AFTER = 3, SKIP_AFTER = 10;

  /* ============================================================== screens */
  var SCREENS = ['scr-title', 'scr-select', 'scr-skins', 'scr-pause', 'scr-win', 'scr-end'];
  var mode = 'title', guardT = 0, resumeIdx = -1;
  function syncResumePills() {
    var txt = resumeIdx > 0 ? 'تابع المرحلة ' + (resumeIdx + 1) : '';
    var tb = $('btnResumeLevel'), hb = $('hudResume');
    if (tb) { tb.hidden = !(resumeIdx > 0 && mode === 'title'); if (txt) tb.textContent = txt; }
    if (hb) { hb.hidden = !(resumeIdx > 0 && mode === 'play' && game.li === 0); if (txt) hb.textContent = txt; }
  }
  function show(id) {
    SCREENS.forEach(function (s) { $(s).hidden = s !== id; });
    $('btn-pause').hidden = id !== null;
    syncResumePills();
    guardT = 0.25; sceneDirty = true;
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); } catch (e) { /* */ }
  }

  function goTitle() {
    mode = 'title'; refreshTitle(); show('scr-title'); startDemo();
  }
  function refreshTitle() {
    $('t-stars').textContent = starCount();
    $('t-stars-max').textContent = '/' + MAXSTARS;
    $('t-levels').textContent = doneCount() + '/' + N;
    $('t-deaths').textContent = K.fmt(save.total);
    var tgt = playTarget();
    resumeIdx = tgt > 0 && isFreshPeriod() ? tgt : -1;
    $('btn-play').textContent = (doneCount() > 0 && doneCount() < N && resumeIdx < 0) ? 'تابع!' : 'العب!';
    syncResumePills();
  }
  function playTarget() {
    if (doneCount() >= N) return save.last;
    // Look forward from the last level played first, so a skipped level does not
    // come back through Continue (it stays in the level select as "new").
    for (var i = save.last; i <= save.unl; i++) if (save.best[i] == null) return i;
    for (i = 0; i <= save.unl; i++) if (save.best[i] == null) return i;
    return Math.min(save.unl, N - 1);
  }
  function playFromTitle() {
    if (resumeIdx > 0) startLevel(0, true);
    else startLevel(playTarget());
  }
  function resumeSaved() {
    if (resumeIdx <= 0) return;
    var tgt = resumeIdx;
    resumeIdx = -1;
    startLevel(tgt);
  }

  /* ----------------------------------------------------- level select */
  var selIdx = 0;
  function goSelect() {
    mode = 'select'; show('scr-select');
    selIdx = Math.min(save.last, save.unl);
    buildSelect();
    scrollSel();
    if (!game.demo) startDemo();
  }
  function buildSelect() {
    var box = $('worlds'); box.innerHTML = '';
    $('s-stars').textContent = starCount(); $('s-stars-max').textContent = MAXSTARS;
    for (var w = 0; w < WORLDS.length; w++) {
      var pal = WORLDS[w];
      var row = document.createElement('div'); row.className = 'wrow';
      var lab = document.createElement('div'); lab.className = 'wlabel';
      lab.style.background = pal.bg; lab.style.color = pal.ink; lab.style.borderColor = pal.ink;
      var ws = 0; for (var q = FIRST[w]; q < FIRST[w + 1]; q++) ws += save.stars[q] || 0;
      lab.innerHTML = '<span></span><small></small>';
      lab.firstChild.textContent = pal.name;
      lab.lastChild.textContent = '★ ' + ws + '/' + (pal.n * 3);
      row.appendChild(lab);
      for (var k = FIRST[w]; k < FIRST[w + 1]; k++) row.appendChild(levelTile(k, pal));
      box.appendChild(row);
    }
    markSel();
  }
  function levelTile(i, pal) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'lv'; b.dataset.i = i;
    var locked = i > save.unl;
    b.style.background = pal.bg; b.style.color = pal.ink; b.style.borderColor = pal.ink;
    if (locked) {
      b.classList.add('locked');
      b.innerHTML = '<span class="num">🔒</span><span class="best">' + (i + 1) + '</span>';
    } else {
      var st = save.stars[i] || 0, s = '';
      for (var k = 0; k < 3; k++) s += '<i class="' + (k < st ? 'on' : '') + '">★</i>';
      var best = save.best[i];
      b.innerHTML = '<span class="num">' + (i + 1) + '</span><span class="stars">' + s + '</span>' +
        '<span class="best">' + (best == null ? 'لم تُحل بعد' : 'أقل سقطات: ' + best) + '</span>' +
        (best == null ? '<span class="new">جديد!</span>' : '');
    }
    b.addEventListener('click', function () {
      if (locked) { S.nope(); b.animate([{ translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0 0' }], { duration: 200 }); return; }
      S.click(); startLevel(i);
    });
    b.addEventListener('mouseenter', function () { if (!locked) { selIdx = i; markSel(); } });
    return b;
  }
  function markSel() {
    var list = document.querySelectorAll('#worlds .lv');
    for (var i = 0; i < list.length; i++) list[i].classList.toggle('focus', +list[i].dataset.i === selIdx);
  }
  // Keep the chosen level's world row in view (the list scrolls).
  function scrollSel() {
    var box = $('worlds'), el = box.querySelector('.lv.focus');
    if (!el) return;
    var row = el.parentNode, top = row.offsetTop - 14, bot = row.offsetTop + row.offsetHeight + 12;
    if (top < box.scrollTop) box.scrollTop = top;
    else if (bot > box.scrollTop + box.clientHeight) box.scrollTop = bot - box.clientHeight;
  }

  /* ----------------------------------------------------- skins */
  function goSkins() {
    mode = 'skins'; show('scr-skins');
    $('k-stars').textContent = starCount();
    var box = $('skins'); box.innerHTML = '';
    Art.SKINS.slice().sort(function (a, b) { return a.stars - b.stars; }).forEach(function (sk) {
      var d = document.createElement('div'); d.className = 'skin';
      var un = skinUnlocked(sk);
      if (!un) d.classList.add('locked');
      if (sk.id === save.skin) d.classList.add('sel');
      var c = document.createElement('canvas'); c.width = 130; c.height = 130;
      var g = c.getContext('2d');
      g.fillStyle = un ? '#ffa41b' : '#8f7fa6'; g.fillRect(0, 0, 130, 130);
      g.fillStyle = '#1c1226'; g.fillRect(0, 112, 130, 18);
      if (un) Art.drawPlayer(g, 65, 112, { skin: sk.id, face: 1, t: 0.4, scale: 1.75, crisp: 1, ink: '#1c1226' });
      else {
        // mystery silhouette with a question mark
        var tmp = document.createElement('canvas'); tmp.width = 130; tmp.height = 130;
        var tg = tmp.getContext('2d');
        Art.drawPlayer(tg, 65, 112, { skin: sk.id, face: 1, t: 0.4, scale: 1.75, crisp: 1, ink: '#1c1226' });
        tg.globalCompositeOperation = 'source-in'; tg.fillStyle = '#3a2d4f'; tg.fillRect(0, 0, 130, 130);
        g.drawImage(tmp, 0, 0);
        g.font = '700 46px ' + FONT; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'ltr';
        g.fillStyle = '#ffe14d'; g.fillText('?', 65, 76);
      }
      d.appendChild(c);
      var nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = sk.name; d.appendChild(nm);
      var rq = document.createElement('div'); rq.className = 'req';
      rq.textContent = un ? (sk.id === save.skin ? 'مختار ✔' : 'اختر') : 'اجمع ' + sk.stars + ' ★';
      d.appendChild(rq);
      d.addEventListener('click', function () {
        if (!un) { S.nope(); d.animate([{ translate: '-6px 0' }, { translate: '6px 0' }, { translate: '0 0' }], { duration: 200 }); return; }
        save.skin = sk.id; persist(); S.sparkle(); goSkins();
      });
      box.appendChild(d);
    });
  }

  /* ============================================================== game state */
  var game = {
    world: null, demo: false, li: 0, pal: WORLDS[0], deaths: 0, tries: 0, visitT: 0, t: 0, winT: -1, deadT: 0,
    vis: { sx: 1, sy: 1, sc: 1, blink: 0 }, msg: null, msgT: 0, introT: 0, flash: 0, flashC: '#fff',
    marks: [], staticC: null, staticFor: null, staticRes: 1, auto: null, autoF: 0, prevJ: false,
    botInputs: null, botF: 0, demoWait: 0, revLabelT: 0, endT: 3
  };
  var CONFETTI = ['#ffe14d', '#ff4d6d', '#3fe0c5', '#ffffff', '#8b5cf6'];

  function makeWorld(def, demo) {
    var w = new E.World(def, { emit: function (type, d) { onEvent(type, d, demo); } });
    return w;
  }

  function startLevel(i, keepResume) {
    i = Math.max(0, Math.min(N - 1, i));
    if (!keepResume) resumeIdx = -1;
    // Play statistics: a round is a level visit (deaths respawn and R keeps the deaths), named
    // by world and level in it (w12-10: a round id never has three digits in a row).
    // The level 1 keycaps are the tutorial until level 1 is first won.
    if (!i && save.best[0] == null) Kit.stats.tutorial('start');
    Kit.stats.round('w' + (WOF[i] + 1) + '-' + (i - FIRST[WOF[i]] + 1));
    game.li = i; game.demo = false;
    // A level may borrow another world's look (pal: a world index) or skip its title card.
    game.pal = WORLDS[LEVELS[i].pal != null ? LEVELS[i].pal : WOF[i]];
    game.deaths = 0; game.tries = 0; game.visitT = 0; game.marks.length = 0; game.winT = -1; game.auto = null;
    game.msg = null; game.msgT = 0; game.introT = LEVELS[i].noIntro ? 0 : 2.2; game.flash = 0;
    fx.clear();
    game.world = makeWorld(LEVELS[i], false);
    game.staticFor = null;
    if (!keepResume) { save.last = i; persist(); }
    mode = 'play'; show(null);
    game.vis.sc = 0.3; S.respawn();
    if (LEVELS[i].msg) say(LEVELS[i].msg, 3);
    K.keys.reset();
    try { cv.focus(); } catch (e) { /* */ }
  }

  function startDemo() {
    game.demo = true; game.pal = WORLDS[0]; game.winT = -1; game.marks.length = 0;
    game.world = makeWorld(LV.DEMO, true);
    game.msg = null; // the baked 'demo' canvas stays valid: same map every loop
    game.botInputs = E.parseInputs(LV.DEMO.bots[0]); game.botF = 0; game.demoWait = 1.0;
    fx.clear();
  }

  function say(text, dur) { game.msg = text; game.msgT = dur || 1.8; }

  /* ============================================================== events */
  function onEvent(type, d, demo) {
    var w = game.world, pal = game.pal;
    if (demo && !game.demo) return;
    var loud = !demo;
    switch (type) {
      case 'jump':
        squish.kick(7);
        fx.burst(d.x, d.y, { count: 4, color: '#ffffff', speed: 80, life: 0.28, size: 5, shape: 'smoke' });
        if (loud) S.jump();
        break;
      case 'land':
        if (d.v > 250) {
          var k = Math.min(1, d.v / 1000);
          squish.kick(-8 * k);
          fx.burst(d.x, d.y, { count: 5, color: '#fff6e0', speed: 110, life: 0.3, size: 5, shape: 'smoke' });
          if (loud) S.land(d.v);
        }
        break;
      case 'step':
        fx.burst(d.x, d.y, { count: 2, color: '#fff6e0', speed: 40, life: 0.25, size: 5, shape: 'smoke' });
        break;
      case 'die':
        if (!demo) {
          game.deaths++; game.tries++; save.total++;   // only this changed: one small write per death
          if (store.set('total', save.total) === false) saveUi.failed();
          var causes = CAUSE[d.cause] || Art.CAUSE[d.cause];
          var pool = Math.random() < 0.55 && causes ? causes : TAUNT;
          var m = K.pick(pool);
          if (game.deaths === 5) m = '5 سقطات! المرحلة تضحك عليك!';
          else if (game.deaths === 10) m = '10 سقطات! لا تستسلم يا بطل!';
          else if (game.tries === HINT_AFTER) m = 'خذ تلميحًا... انظر للأسفل!';
          say(m, 1.7);
          if (game.marks.length > 40) game.marks.shift();
          game.marks.push({ x: d.x, y: d.y });
          S.splat();
        } else say(K.pick(TAUNT), 1.3);
        fx.burst(d.x, d.y, { count: 12, color: '#ffffff', speed: 180, life: 0.55, size: 14, shape: 'smoke' });
        fx.burst(d.x, d.y, { count: 8, color: '#ffe14d', speed: 220, life: 0.45, size: 8, shape: 'star' });
        shake.add(demo ? 5 : 11);
        game.flash = 0.35; game.flashC = '#ffffff';
        K.art.flash('#ffffff', 160);
        break;
      case 'respawn':
        game.vis.sc = 0.2; game.vis.sx = 1; game.vis.sy = 1;
        var p = w.p;
        fx.burst(p.x + PH.w / 2, p.y + PH.h / 2, { count: 10, color: '#fff6c0', speed: 150, life: 0.4, size: 7, shape: 'spark' });
        if (loud) S.respawn();
        if (demo) {
          var bi = Math.min(w.attempt, LV.DEMO.bots.length - 1);
          game.botInputs = E.parseInputs(LV.DEMO.bots[bi]); game.botF = 0;
        } else if (game.auto) { game.auto = null; }
        break;
      case 'pop':
        shake.add(3);
        fx.burst(d.x, d.y, { count: 8, color: '#ffffff', speed: 150, life: 0.35, size: 9, shape: 'smoke' });
        cheek(d.x, d.y);
        if (loud) S.shing();
        break;
      case 'drop':
        tauntGroup(d.g);
        if (loud) { if (d.delay > 0.02) S.rumble(); else S.whoosh(); }
        break;
      case 'thud':
        shake.add(demo ? 3 : 8);
        dustUnder(d.g);
        if (loud) S.thud();
        break;
      case 'crumble':
        crumbs(d.g, 5); tauntGroup(d.g);
        if (loud) S.crack();
        break;
      case 'poof':
        crumbs(d.g, 3); tauntGroup(d.g);
        if (loud) S.poof();
        break;
      case 'doormove':
        if (loud) S.giggle();
        break;
      case 'saw':
        if (loud) S.buzz();
        break;
      case 'flip':
        shake.add(4); game.flash = 0.25; game.flashC = pal.bg2; K.art.flash(pal.bg2, 120);
        if (loud) S.flip(d.gs < 0);
        break;
      case 'reverse':
        game.revLabelT = d.t;
        say('التحكم انقلب! ← صار →', 1.6);
        if (loud) S.wobble();
        break;
      case 'msg':
        say(d.text, 2);
        break;
      case 'shake':
        shake.add(d.a);
        break;
      case 'sfx':
        var sf = d.name === 'slam' ? S.thud : S[d.name];
        if (loud && sf) sf();
        else if (loud && Art.SFX[d.name]) Art.SFX[d.name](A);
        break;
      case 'bonk':
        fx.burst(d.x, d.y, { count: 5, color: '#ffe14d', speed: 140, life: 0.35, size: 5, gravity: 200 });
        if (loud) S.bonk();
        break;
      case 'spring':
        shake.add(3);
        squish.kick(9);
        fx.burst(d.x, d.y, { count: 8, color: '#ff4d6d', speed: 180, life: 0.4, size: 6, shape: 'spark' });
        if (loud) S.boing();
        break;
      case 'reveal':
        d.g.rects(function (rx, ry) { fx.burst(rx + T / 2, ry + T / 2, { count: 4, color: '#ffffff', speed: 120, life: 0.45, size: 5, gravity: -100 }); });
        if (loud) S.sparkle();
        break;
      case 'fakedoor':
        if (loud) S.raspberry();
        break;
      case 'win':
        game.winT = 0;
        if (!demo) commitWin();
        var dx = d.d.x + (d.d.g ? d.d.g.ox : 0) + 20, dy = d.d.y + (d.d.g ? d.d.g.oy : 0) + 30;
        fx.burst(dx, dy, { count: 16, color: '#ffcc00', speed: 340, life: 0.85, size: 11, shape: 'star' });
        K.art.pop(WIN_TITLES[(K.art.rand() * WIN_TITLES.length) | 0], dx, dy - 34, { color: '#ffe14d', size: 30 });
        popBusy = 0.85;
        K.art.hitstop(70);
        shake.add(4);
        if (loud) S.win();
        break;
      default: // a world plug-in's own event
        if (Art.EV[type]) Art.EV[type](d, { fx: fx, shake: shake, say: say, sfx: function (n) { if (loud) (S[n] || (Art.SFX[n] && function () { Art.SFX[n](A); }) || function () {})(); }, pal: pal, loud: loud, demo: demo });
    }
  }
  function tauntGroup(g) {
    if (!g || !g.tiles || !g.tiles.length) return;
    var t0 = g.tiles[0];
    var x = t0.x * T + (g.ox || 0) + T / 2, y = t0.y * T + (g.oy || 0);
    fx.burst(x, y, { count: 6, color: '#ffffff', speed: 120, life: 0.35, size: 8, shape: 'smoke' });
    cheek(x, y);
  }
  function dustUnder(g) {
    if (!g) return;
    var maxY = -1e9; g.rects(function (rx, ry) { maxY = Math.max(maxY, ry); });
    g.rects(function (rx, ry) {
      if (ry === maxY) fx.burst(rx + T / 2, ry + T, { count: 4, color: '#ffffff', speed: 160, life: 0.4, size: 7, gravity: 100, angle: -Math.PI / 2, spread: Math.PI });
    });
  }
  function crumbs(g, n) {
    if (!g) return;
    var pal = game.pal;
    g.rects(function (rx, ry) { fx.burst(rx + T / 2, ry + T / 2, { count: n, colors: [pal.ink, pal.ink2], speed: 160, life: 0.6, size: 8, gravity: 1100 }); });
  }

  /* ============================================================== win flow */
  // A level is saved the moment the door is reached: the page can be left in the
  // 0.9 s before the panel opens. levelWon only shows the stored result.
  function commitWin() {
    var i = game.li, d = game.deaths;
    var stars = d === 0 ? 3 : d <= 3 ? 2 : 1;
    var starsBefore = starCount();
    var prev = save.best[i];
    var newBest = prev != null && d < prev;
    var first = prev == null;
    // Play statistics (not for a __game.solve replay): the stars are the score.
    if (!game.auto) { if (!i && first) Kit.stats.tutorial('done'); Kit.stats.end('win', stars); }
    if (prev == null || d < prev) save.best[i] = d;
    save.stars[i] = Math.max(save.stars[i] || 0, stars);
    var unlockedNext = false;
    if (i + 1 < N && save.unl < i + 1) { save.unl = i + 1; unlockedNext = true; }
    persist();
    game.res = { stars: stars, before: starsBefore, newBest: newBest, next: unlockedNext };
  }
  function levelWon() {
    var i = game.li, d = game.deaths, r = game.res;
    var stars = r.stars, starsBefore = r.before, newBest = r.newBest, unlockedNext = r.next;
    var starsAfter = starCount();

    mode = 'win'; show('scr-win');
    $('w-lvl').textContent = WORLDS[WOF[i]].name + ' · المرحلة ' + (i + 1);
    $('w-title').textContent = K.pick(WIN_TITLES);
    $('w-sub').textContent = LEVELS[i].winMsg || (d === 0 ? 'بلا أي سقطة! مذهل!' : K.pick(WIN_SUBS));
    $('w-deaths').textContent = d;
    $('w-best').textContent = save.best[i];
    $('w-newbest').hidden = !newBest;
    var un = [];
    Art.SKINS.forEach(function (sk) { if (sk.stars > starsBefore && sk.stars <= starsAfter) un.push('شخصية جديدة: ' + sk.name + '!'); });
    if (unlockedNext && WOF[i + 1] !== WOF[i]) un.unshift('فتحت ' + WORLDS[WOF[i + 1]].name + '!');
    $('w-unlock').hidden = !un.length;
    $('w-unlock').textContent = un.join(' · ');
    var last = i === N - 1;
    $('btn-next').textContent = last ? 'النهاية!' : 'التالي';
    for (var k = 0; k < 3; k++) {
      var el = $('st' + (k + 1));
      el.classList.remove('on');
      void el.offsetWidth;
      if (k < stars) {
        (function (el, k) {
          setTimeout(function () { if (mode === 'win') { el.classList.add('on'); S.star(k); } }, 250 + k * 280);
        })(el, k);
      }
    }
    if (newBest || un.length) setTimeout(function () { if (mode === 'win') S.cheer(); }, 1100);
    guardT = 0.55;
  }
  function nextLevel() {
    if (game.li >= N - 1) { goEnd(); return; }
    startLevel(game.li + 1);
  }
  function goEnd() {
    mode = 'end'; show('scr-end');
    save.ended = true; persist();
    $('e-stars').textContent = starCount() + '/' + MAXSTARS;
    $('e-deaths').textContent = K.fmt(save.total);
    $('e-tip').textContent = starCount() >= MAXSTARS ? 'جمعت كل النجوم! أنت أمهر لاعب في المدرسة!' : 'عُد واجمع 3 نجوم في كل مرحلة لتفتح كل الشخصيات!';
    S.cheer();
    for (var i = 0; i < 6; i++) fx.burst(200 + i * 180, 200, { count: 20, colors: CONFETTI, speed: 500, life: 1.4, size: 9, gravity: 600 });
    game.endT = 0; // update() keeps the confetti coming for 3 seconds
  }

  /* ----------------------------------------------------- pause */
  function pause() {
    if (mode !== 'play' || game.winT >= 0) return;
    mode = 'pause'; show('scr-pause');
    $('p-info').textContent = 'المرحلة ' + (game.li + 1) + ': ' + LEVELS[game.li].name + ' · السقطات: ' + game.deaths;
    $('btn-skip').hidden = !(game.tries >= SKIP_AFTER && game.li < N - 1);
    S.click();
    guardT = 0.08; // a quick second P/Esc should resume right away
  }
  function resume() { if (mode !== 'pause') return; mode = 'play'; show(null); K.keys.reset(); S.click(); }
  function restart() {
    if (!game.world || game.demo) return;
    // A restart counts as a try (some levels block you without killing), not as a death.
    if (game.winT < 0) game.tries++;
    game.world.reset(); game.vis.sc = 0.3; game.winT = -1;
    mode = 'play'; show(null); S.respawn(); K.keys.reset();
  }
  function skipLevel() {
    if (game.li + 1 < N && save.unl < game.li + 1) { save.unl = game.li + 1; persist(); }
    startLevel(game.li + 1);
  }

  /* ----------------------------------------------------- buttons */
  function on(id, fn) {
    // A focused button keeps the keyboard (P would not resume, Enter would click again),
    // so a mouse click gives focus back; keyboard activation keeps it for keyboard users.
    $(id).addEventListener('click', function (e) { e.stopPropagation(); if (e.detail > 0) e.currentTarget.blur(); K.audio.unlock(); fn(); });
  }
  on('btn-play', function () { S.click(); playFromTitle(); });
  on('btnResumeLevel', function () { S.click(); resumeSaved(); });
  on('hudResume', function () { S.click(); resumeSaved(); });
  on('btn-levels', function () { S.click(); goSelect(); });
  on('btn-skins', function () { S.click(); goSkins(); });
  on('btn-sel-back', function () { S.click(); goTitle(); });
  on('btn-skin-back', function () { S.click(); goTitle(); });
  on('btn-resume', resume);
  on('btn-restart', function () { S.click(); restart(); });
  on('btn-p-levels', function () { S.click(); goSelect(); });
  on('btn-p-menu', function () { S.click(); goTitle(); });
  on('btn-skip', function () { S.click(); skipLevel(); });
  on('btn-next', function () { S.click(); nextLevel(); });
  on('btn-replay', function () { S.click(); startLevel(game.li); });
  on('btn-w-levels', function () { S.click(); goSelect(); });
  on('btn-e-levels', function () { S.click(); goSelect(); });
  on('btn-e-menu', function () { S.click(); goTitle(); });
  on('btn-pause', pause);
  var muteBtn = K.muteButton();
  muteBtn.title = 'الصوت (M)';

  /* ============================================================== input */
  var KL = ['ArrowLeft', 'KeyA'], KR = ['ArrowRight', 'KeyD'], KJ = ['ArrowUp', 'KeyW', 'Space'];
  var KOK = ['Enter', 'NumpadEnter', 'Space'];
  function menuKeys() {
    var kk = K.keys;
    if (guardT > 0) return;
    if (mode === 'title') {
      if (kk.anyPressed(KOK)) { S.click(); playFromTitle(); }
      else if (kk.pressed('KeyL')) { S.click(); goSelect(); }
    } else if (mode === 'select') {
      var w = WOF[selIdx], c = selIdx - FIRST[w], moved = false;
      if (kk.anyPressed(['ArrowLeft', 'KeyA'])) { c++; moved = true; }   // RTL: left = next
      if (kk.anyPressed(['ArrowRight', 'KeyD'])) { c = Math.max(0, c - 1); moved = true; }
      if (kk.anyPressed(['ArrowUp', 'KeyW'])) { w = Math.max(0, w - 1); moved = true; }
      if (kk.anyPressed(['ArrowDown', 'KeyS'])) { w = Math.min(WORLDS.length - 1, w + 1); moved = true; }
      if (moved) {
        var ni = FIRST[w] + Math.min(c, WORLDS[w].n - 1);
        if (ni <= save.unl) { selIdx = ni; markSel(); scrollSel(); S.click(); } else S.nope();
      }
      if (kk.anyPressed(KOK)) { S.click(); startLevel(selIdx); }
      if (kk.pressed('Escape')) { S.click(); goTitle(); }
    } else if (mode === 'skins') {
      if (kk.anyPressed(['Escape', 'Enter'])) { S.click(); goTitle(); }
    } else if (mode === 'pause') {
      if (kk.anyPressed(['KeyP', 'Escape'])) resume();
      else if (kk.pressed('KeyR')) restart();
      else if (kk.anyPressed(['Enter', 'NumpadEnter'])) resume();
    } else if (mode === 'win') {
      if (kk.anyPressed(KOK)) { S.click(); nextLevel(); }
      else if (kk.pressed('KeyR')) { S.click(); startLevel(game.li); }
      else if (kk.pressed('Escape')) { S.click(); goSelect(); }
    } else if (mode === 'end') {
      if (kk.anyPressed(KOK) || kk.pressed('Escape')) { S.click(); goTitle(); }
    }
  }

  /* ============================================================== update */
  function update(dt) {
    var kk = K.keys;
    game.t += dt;
    if (guardT > 0) guardT -= dt;
    menuKeys();
    var w = game.world;

    if (mode === 'play' && w) {
      if (kk.anyPressed(['KeyP', 'Escape'])) { pause(); kk.endFrame(); return; }
      if (kk.pressed('KeyR') && game.winT < 0) restart();
      var inp;
      if (game.auto) {
        var a = game.auto[game.autoF++] || '_';
        var j = a.indexOf('J') >= 0;
        inp = { l: a.indexOf('L') >= 0, r: a.indexOf('R') >= 0, jh: j, jp: j && !game.prevJ };
        game.prevJ = j;
      } else {
        inp = { l: kk.anyDown(KL), r: kk.anyDown(KR), jh: kk.anyDown(KJ), jp: kk.anyPressed(KJ) };
      }
      w.step(inp);
      if (game.winT < 0) game.visitT += dt;
      if (game.winT >= 0) {
        game.winT += dt;
        if (game.winT > 0.9 && mode === 'play') levelWon();
      }
    } else if (game.demo && w && mode === 'title') {   // under the level/skin menus it waits
      if (game.demoWait > 0) game.demoWait -= dt;
      else {
        var b = game.botInputs[game.botF++] || 'R';
        var jj = b.indexOf('J') >= 0;
        w.step({ l: b.indexOf('L') >= 0, r: b.indexOf('R') >= 0, jh: jj, jp: jj && !game.prevJ });
        game.prevJ = jj;
        if (game.winT >= 0) { game.winT += dt; if (game.winT > 1.6) startDemo(); }
      }
    } else if (mode === 'win' || mode === 'end') {
      if (w) w.step({});
      if (mode === 'end' && game.endT < 3) {   // a fresh confetti burst every 0.35 s
        var e0 = game.endT; game.endT += dt;
        if (Math.floor(game.endT / 0.35) > Math.floor(e0 / 0.35)) fx.burst(K.rand(80, 1200), K.rand(100, 260), { count: 18, colors: CONFETTI, speed: 480, life: 1.3, size: 9, gravity: 600 });
      }
    }

    // visuals
    var v = game.vis;
    squish.update(dt);
    v.sx = squish.sx; v.sy = squish.sy;
    if (Math.abs(v.sx - 1) + Math.abs(v.sy - 1) < 0.02) { squish.sx = squish.sy = 1; squish.v = 0; v.sx = v.sy = 1; }
    v.sc += (1 - v.sc) * Math.min(1, dt * 16);
    v.blink -= dt; if (v.blink < -3) v.blink = 0.12 + Math.random() * 0.4;
    if (w && w.state === 'play' && !w.p.onGround && w.p.face) {
      var wx = (w.p.x + (w.p.face > 0 ? PH.w + 2 : -2)) / T | 0;
      var wy = (w.p.y + PH.h * 0.45) / T | 0;
      if (wx >= 0 && wy >= 0 && wx < E.COLS && wy < E.ROWS && w.grid[wy * E.COLS + wx] && game.t - (v.sparkAt || 0) > 0.09) {
        v.sparkAt = game.t;
        fx.burst(w.p.x + (w.p.face > 0 ? PH.w : 0), w.p.y + 12, { count: 2, color: '#fff6c0', speed: 70, life: 0.22, size: 4, shape: 'spark' });
      }
    }
    if (game.msgT > 0) game.msgT -= dt;
    if (game.introT > 0) game.introT -= dt;
    if (game.flash > 0) game.flash -= dt;
    if (game.revLabelT > 0) game.revLabelT -= dt;
    if (popBusy > 0) popBusy -= dt;
    fx.update(dt); shake.update(dt);
    K.art.pop.update(dt); K.art.flash.update(dt);
    kk.endFrame();
  }

  /* ============================================================== render */
  function txt(s, x, y, size, color, align, o) {
    o = o || {};
    ctx.font = (o.w || 700) + ' ' + size + 'px ' + FONT;
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    ctx.direction = o.ltr ? 'ltr' : 'rtl';
    if (o.stroke) { ctx.lineJoin = 'round'; ctx.lineWidth = o.lw || 6; ctx.strokeStyle = o.stroke; ctx.strokeText(s, x, y); }
    ctx.fillStyle = color; ctx.fillText(s, x, y);
  }
  function tw(s, size, w) { ctx.font = (w || 700) + ' ' + size + 'px ' + FONT; ctx.direction = 'rtl'; return ctx.measureText(s).width; }

  function ensureStatic() {
    var w = game.world;
    var key = (game.demo ? 'demo' : game.li) + ':' + view.scale.toFixed(3);
    if (!staticDirty && game.staticFor === key && game.staticC) return;
    var res = Math.min(2, Math.max(0.5, view.scale * view.dpr));
    if (!game.staticC) {
      game.staticC = document.createElement('canvas');
      game.staticC.addEventListener('contextrestored', restored);
    }
    game.staticC = Art.buildStatic(w, game.pal, res, game.demo ? 99 : game.li, game.staticC);
    game.staticFor = key; game.staticRes = res; staticDirty = false;
  }

  function drawWorld() {
    var w = game.world, pal = game.pal, t = game.t;
    ensureStatic();
    var sc = game.staticC;
    var tier = K.art.quality.tier, bd = Art.backdrop(pal.theme, tier);
    if (bd && bd.canvas) ctx.drawImage(bd.canvas, 0, 0, E.W, E.H);
    else { ctx.fillStyle = pal.bg; ctx.fillRect(0, 0, E.W, E.H); }
    Art.drawSkyBits(ctx, t, tier, w);
    ctx.drawImage(sc, 0, 0, sc.width / game.staticRes, sc.height / game.staticRes);
    if (game.demo && mode === 'title') Art.drawTitleDiorama(ctx, pal, t);
    // Kit.fit can round the canvas a device pixel past the baked image, and the
    // canvas is never cleared: paint that edge like the walls.
    var dk = view.scale * view.dpr / game.staticRes, ex = Math.round(sc.width * dk), ey = Math.round(sc.height * dk);
    if (ex < cv.width || ey < cv.height) {
      ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.fillStyle = pal.ink;
      ctx.fillRect(ex, 0, cv.width, cv.height); ctx.fillRect(0, ey, cv.width, cv.height);
      ctx.restore();
    }
    Art.drawOpened(ctx, w, pal, view.scale * view.dpr);
    // death marks (this session)
    if (game.marks.length) {
      ctx.save(); ctx.globalAlpha = 0.35; ctx.strokeStyle = pal.ink; ctx.lineWidth = 4; ctx.lineCap = 'round';
      for (var i = 0; i < game.marks.length; i++) {
        var m = game.marks[i];
        ctx.beginPath(); ctx.moveTo(m.x - 7, m.y - 7); ctx.lineTo(m.x + 7, m.y + 7); ctx.moveTo(m.x + 7, m.y - 7); ctx.lineTo(m.x - 7, m.y + 7); ctx.stroke();
      }
      ctx.restore();
    }
    if (!game.demo && game.li === 0) drawTutorial();
    Art.drawGZones(ctx, w, pal, t);
    Art.drawGroups(ctx, w, pal, t, view.scale * view.dpr);
    for (var m = 0; m < Art.MODS.length; m++) if (Art.MODS[m].draw) Art.MODS[m].draw(ctx, w, pal, t, view.scale * view.dpr);
    Art.drawSpikes(ctx, w, pal);
    Art.drawSprings(ctx, w, pal);
    for (var k = 0; k < w.doors.length; k++) {
      var d = w.doors[k];
      var glow = w.state === 'win' && w.winDoor === d;
      if (!d.bit && !(d.g && !d.g.active)) {
        // gentle "come here" pulse behind every door (fake ones look just as inviting)
        var dx = d.x + (d.g ? d.g.ox : 0) + 20, dy = d.y + (d.g ? d.g.oy : 0) + (d.hang ? 28 : 32);
        var gsp = K.art.glow('#fff6c0', glow ? 46 : 34);
        if (gsp && gsp.canvas) {
          ctx.save(); ctx.globalAlpha = glow ? 0.9 : 0.5 + 0.1 * Math.sin(t * 3);
          ctx.drawImage(gsp.canvas, dx - gsp.w / 2, dy - gsp.h / 2, gsp.w, gsp.h); ctx.restore();
        }
      }
      Art.drawDoor(ctx, d, pal, t, glow);
    }
    for (k = 0; k < w.saws.length; k++) Art.drawSaw(ctx, w.saws[k], pal);
    drawPlayer();
    for (m = 0; m < Art.MODS.length; m++) if (Art.MODS[m].front) Art.MODS[m].front(ctx, w, pal, t);
    fx.draw(ctx);
  }

  function drawPlayer() {
    var w = game.world, p = w.p, v = game.vis;
    if (w.state === 'dead') return;
    var x = p.x + PH.w / 2, y = w.gs > 0 ? p.y + PH.h : p.y, sc = v.sc, alpha = 1;
    if (w.state === 'win' && w.winDoor) {
      var d = w.winDoor, k = Math.min(1, w.stateT / 0.45);
      var dx = d.x + (d.g ? d.g.ox : 0) + 20, dy = d.y + (d.g ? d.g.oy : 0) + (d.hang ? 4 : 56);
      x += (dx - x) * k; y += (dy - y) * k;
      sc *= 1 - k * 0.85; alpha = 1 - k * 0.6;
      if (k >= 1) return;
    }
    var run = p.onGround && Math.abs(p.vx) > 40;
    K.art.shadow(ctx, x - 18, y - 14, 36, 16, w.gs < 0 ? 0.28 : 0.42);
    Art.drawPlayer(ctx, x, y, {
      sx: v.sx, sy: v.sy, face: p.face, skin: save.skin, t: game.t, flip: w.gs < 0, ink: game.pal.ink,
      run: run, air: !p.onGround, blink: v.blink > 0, look: p.onGround ? 0 : (p.vy * w.gs > 0 ? 1 : -1),
      scale: sc, alpha: alpha, dizzy: w.revT > 0
    });
  }

  function keycap(label, x, y, wdt) {
    wdt = wdt || 44;
    Art.rr(ctx, x - wdt / 2, y - 22, wdt, 44, 9);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = game.pal.ink; ctx.stroke();
    ctx.fillStyle = game.pal.ink; ctx.fillRect(x - wdt / 2 + 3, y + 16, wdt - 6, 4);
    txt(label, x, y - 1, label.length > 2 ? 17 : 24, game.pal.ink, 'center', { ltr: label.length <= 2 });
  }
  function drawTutorial() {
    var w = game.world, a = w.p.x < 480 ? 0.95 : 0.4;
    ctx.save(); ctx.globalAlpha = a;
    keycap('←', 170, 300); keycap('→', 222, 300);
    txt('تحرّك', 196, 350, 26, game.pal.ink, 'center');
    keycap('↑', 330, 300); keycap('مسافة', 410, 300, 84);
    txt('اقفز', 370, 350, 26, game.pal.ink, 'center');
    ctx.restore();
  }

  // Speech bubble centred on (x, y), kept inside the screen, optionally scaled.
  function bubble(s, x, y, size, a, sc) {
    sc = sc || 1;
    var wdt = tw(s, size) + 44, h = size + 26;
    var half = wdt * sc / 2;
    x = Math.max(10 + half, Math.min(1270 - half, x));
    ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(sc, sc);
    Art.rr(ctx, -wdt / 2, -h / 2, wdt, h, h / 2);
    ctx.fillStyle = '#ffffff'; ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = game.pal.ink; ctx.stroke();
    txt(s, 0, 1, size, game.pal.ink, 'center');
    ctx.restore();
  }

  var HUDUI = { txt: txt, bubble: bubble, rr: Art.rr, game: game };

  // A hint list picks the entry for where the player last died (see levels.js).
  function hintText(hint) {
    if (typeof hint === 'string') return hint;
    var m = game.marks[game.marks.length - 1], col = m ? m.x / T : 0;
    for (var i = 0; i < hint.length - 1; i++) if (col < hint[i].before) return hint[i].text;
    return hint[hint.length - 1].text;
  }

  function drawHUD() {
    var w = game.world, pal = game.pal, lv = LEVELS[game.li];
    // death counter (left, next to the pause button); a level may take it over (noPill)
    if (!lv.noPill) {
      var dtext = 'السقطات: ' + game.deaths;
      var dw = tw(dtext, 24) + 68;
      Art.rr(ctx, 64, 12, dw, 44, 22); ctx.fillStyle = 'rgba(28,18,38,0.58)'; ctx.fill();
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.stroke();
      // little splat icon cleanly spaced away from text
      ctx.fillStyle = '#ff4d6d';
      ctx.beginPath(); ctx.arc(86, 34, 9, 0, Math.PI * 2); ctx.fill();
      for (var i = 0; i < 6; i++) { var an = i / 6 * Math.PI * 2 + 0.3; ctx.beginPath(); ctx.arc(86 + Math.cos(an) * 11, 34 + Math.sin(an) * 11, 3.2, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#ffffff'; ctx.fillRect(82, 30, 2.6, 2.6); ctx.fillRect(88, 30, 2.6, 2.6);
      txt(dtext, 112, 35, 24, '#ffffff', 'left');
    }
    // level name (center); hidden while the intro title banner is active to prevent duplicate stage text
    if (game.introT <= 0.15) {
      var name = lv.hudName || 'المرحلة ' + (game.li + 1) + ': ' + lv.name;
      txt(name, 640, 36, 30, '#ffffff', 'center', { stroke: pal.ink, lw: 6 });
    }
    // world chip + best (right, left of the mute button, wrapped in a subtle dark pill)
    var best = save.best[game.li];
    var rtext = best == null ? WORLDS[WOF[game.li]].name : 'أقل سقطات: ' + best;
    var rw = tw(rtext, 22, 700) + 32;
    Art.rr(ctx, 1212 - rw, 14, rw, 40, 20); ctx.fillStyle = 'rgba(28,18,38,0.58)'; ctx.fill();
    ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,255,255,0.28)'; ctx.stroke();
    txt(rtext, 1212 - rw / 2, 35, 22, '#ffffff', 'center', { w: 700 });
    // reversed controls
    if (w.revT > 0) {
      bubble('التحكم معكوس! ' + w.revT.toFixed(1), 640, 92, 24, 1, 1 + 0.06 * Math.sin(game.t * 18));
    }
    if (w.gk < 1) bubble('جاذبية القمر: القفزة أعلى!', 640, 92, 22, 1);
    // auto gravity flip timer
    if (w.flipWarn) {
      var left = w.flipWarn - (w.t % w.flipWarn), k = left / w.flipWarn;
      var bw = 300, bx = 640 - bw / 2, by = 76;
      Art.rr(ctx, bx, by, bw, 22, 11); ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fill();
      Art.rr(ctx, bx + 3, by + 3, Math.max(16, (bw - 6) * k), 16, 8); ctx.fillStyle = left < 0.6 ? '#ff4d6d' : '#ffe14d'; ctx.fill();
      txt(left < 0.6 ? 'انقلاب!' : 'الانقلاب القادم', 640 + bw / 2 + 12, by + 11, 20, '#ffffff', 'left');
    }
    // taunt / level message bubble
    if (game.msg && game.msgT > 0) {
      var a = Math.min(1, game.msgT * 4), pop = 1 + Math.max(0, game.msgT - 1.5) * 0.4;
      bubble(game.msg, 640, 170, 28, a, pop);
    }
    for (var m = 0; m < Art.MODS.length; m++) if (Art.MODS[m].hud) Art.MODS[m].hud(ctx, w, pal, game.t, HUDUI);
    // hint after a few tries (deaths or restarts) or 40 s in the level; a fakeHint shows until then
    var hint = game.tries >= HINT_AFTER || game.visitT > 40 ? lv.hint : lv.fakeHint;
    if (hint) {
      var h = 'تلميح: ' + hintText(hint);
      var size = 22, hw = tw(h, size) + 40;
      while (hw > 1220 && size > 14) { size--; hw = tw(h, size) + 40; }
      Art.rr(ctx, 640 - hw / 2, 672, hw, 38, 19);
      ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fill();
      ctx.lineWidth = 3; ctx.strokeStyle = '#ffe14d'; ctx.stroke();
      txt(h, 640, 692, size, pal.ink, 'center');
    }
    // skip offer
    if (game.tries >= SKIP_AFTER && game.li < N - 1) {
      txt('عالق؟ اضغط P لتتخطى المرحلة', 640, 648, 18, 'rgba(255,255,255,0.9)', 'center', { stroke: pal.ink, lw: 4, w: 500 });
    }
    // level intro card
    if (game.introT > 0) {
      var ia = Math.min(1, game.introT * 2.5), s = 1 + Math.max(0, game.introT - 1.9) * 1.2;
      ctx.save(); ctx.globalAlpha = ia; ctx.translate(640, 330); ctx.scale(s, s);
      // card: [small line, big line] lets a level fake its title card
      txt(lv.card ? lv.card[0] : 'المرحلة ' + (game.li + 1), 0, -34, 40, '#ffffff', 'center', { stroke: pal.ink, lw: 10 });
      txt(lv.card ? lv.card[1] : lv.name, 0, 22, 64, '#ffe14d', 'center', { stroke: pal.ink, lw: 12 });
      ctx.restore();
    }
  }

  // Pause and the menus cover a scene that stops changing once its effects
  // settle: draw it once more, then only after sceneDirty (a screen change,
  // resize, canvas restore or late font).
  var STILL = { pause: 1, select: 1, skins: 1, end: 1 };
  function settled() {
    var v = game.vis;
    return fxBusy <= 0 && popBusy <= 0 && game.flash <= 0 && shT <= 0 && game.msgT <= 0 && game.introT <= 0 &&
      Math.abs(v.sc - 1) + Math.abs(v.sx - 1) + Math.abs(v.sy - 1) < 0.01;
  }

  function render() {
    var w = game.world;
    if (STILL[mode] && settled()) {
      if (!sceneDirty) return;
      sceneDirty = false;
    } else sceneDirty = true;
    ctx.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr, 0, 0);
    if (!w) { ctx.fillStyle = '#1c1226'; ctx.fillRect(0, 0, 1280, 720); return; }
    ctx.save();
    shake.apply(ctx);
    drawWorld();
    K.art.pop.draw(ctx);
    ctx.restore();
    if (!game.demo && (mode === 'play' || mode === 'pause')) drawHUD();
    if (game.demo && game.msg && game.msgT > 0 && mode === 'title') {
      var p = w.p;
      bubble(game.msg, p.x + PH.w / 2, p.y - 40, 22, Math.min(1, game.msgT * 4));
    }
    // full-screen flash: decorative, so reduced motion skips it
    K.art.flash.draw(ctx, 1280, 720);
  }

  /* ============================================================== debug hook */
  window.__game = {
    get mode() { return mode; },
    get level() { return game.li; },
    get deaths() { return game.deaths; },
    get save() { return JSON.parse(JSON.stringify(save)); },
    get player() { var p = game.world && game.world.p; return p ? { x: (p.x + PH.w / 2) / T, y: (p.y + PH.h) / T, state: game.world.state, gs: game.world.gs } : null; },
    start: function (i) { startLevel(i); return mode; },
    // Replay the recorded solution for the current level in real time (see solutions.js).
    solve: function () {
      if (mode !== 'play' || !solution(game.li)) return false;
      game.world.attempt = 0; game.world.reset();
      game.auto = E.parseInputs(solution(game.li)); game.autoF = 0; game.prevJ = false;
      return true;
    },
    // Instantly win the current level (skips the trap).
    win: function () {
      var w = game.world; if (mode !== 'play' || !w || !w.door) return false;
      var d = w.door; w.p.x = d.x + (d.g ? d.g.ox : 0) + 7; w.p.y = d.y + (d.g ? d.g.oy : 0) + 20; w.p.vx = 0; w.p.vy = 0;
      return true;
    },
    setDeaths: function (n) { game.deaths = n; game.tries = Math.max(game.tries, n); return n; },
    // Replays every recorded solution through the engine (headless, instant).
    verifyAll: function () {
      return LEVELS.map(function (lv, i) { return solution(i) ? E.simulate(lv, solution(i)).result : 'none'; }).join(',');
    },
    unlockAll: function () { save.unl = N - 1; persist(); if (mode === 'select') buildSelect(); return true; },
    resetSave: function () { ['best', 'stars', 'total', 'unl', 'skin', 'last', 'ended'].forEach(function (k) { store.remove(k); }); location.reload(); }
  };

  /* ============================================================== boot */
  goTitle();
  K.art.loop(update, render);
  Kit.lifecycle({ pause: pause });
  Kit.ready();
  try {
    document.fonts.addEventListener('loadingdone', function () { sceneDirty = true; });
    document.fonts.load('700 40px Fredoka', 'ب').catch(function () { /* Use fallback fonts. */ });
  } catch (e) { /* ignore */ }
})();


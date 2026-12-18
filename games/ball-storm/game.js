/* عاصفة الكرات — the page: the title with a storm playing behind it, the level map, the skins,
 * a try (mouse or keys move the paddle; Space or a click launches and lets the storm go),
 * pause, the result card, saves, play statistics and window.__game for tests. engine.js has the
 * rules and art.js draws. */
(function () {
  'use strict';
  var BS = window.BS, A = BS.art, F = BS.F, J = Kit.juice, M = Math;
  var W = 1280, H = 720;
  function $(id) { return document.getElementById(id); }
  var canvas = $('game'), ui = $('ui');
  Kit.muteButton();
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function (v) {
    ui.style.left = canvas.style.left; ui.style.top = canvas.style.top; ui.style.transform = 'scale(' + v.scale + ')';
  } });
  var g = view.ctx;
  var calm = Kit.motion.reduced();
  Kit.motion.onChange(function (r) { calm = r; });

  /* ------------------------------------------------------------ save and difficulty */
  var store = Kit.store('ball-storm');
  var save = BS.loadSave(store.get('save', null));
  var saveUI = Kit.saveStatus({ retry: function () { persist(); } });
  function persist() { if (store.set('save', save) === false) { saveUI.failed(); return false; } saveUI.saved(); return true; }
  // Ball speed, paddle width and how many bubbles there are follow how the tries go on this PC.
  var dda = Kit.dda('ball-storm', { id: 'main', target: 0.7 });
  var ddaEndless = Kit.dda('ball-storm', { id: 'endless', target: 0.6 });
  function seed() { return (M.random() * 2147483647) | 0; }
  function opts(lv) {
    var d = lv >= 0 ? dda : ddaEndless;
    return { speed: d.value(360, 500), paddle: d.value(215, 165), drop: d.value(0.08, 0.04), seed: seed(),
      bubbles: 2 + (lv >= 0 && lv < 6 ? 1 : 0) + (d.level < 0.25 ? 1 : 0) };
  }

  /* ------------------------------------------------------------ state */
  var screen = 'title', w = null, demo = null, lv = 0, time = 0, roundOpen = false, endT = 0, result = null;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 8 }), squash = 0, bubblePop = 0, banner = null, hitAt = -9, coach = -1, coachT = 0;
  var mouse = { on: false, x: 640 };
  var SCREENS = { title: 'scrTitle', levels: 'scrLevels', skins: 'scrSkins', pause: 'scrPause', result: 'scrResult' };
  function show(name) {
    screen = name;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== name;
    $('hud').hidden = name !== 'play' && name !== 'pause';
  }
  function ballColor() { return BS.BALLS[save.ball].c; }
  function paddleColor() { return BS.PADDLES[save.paddle].c; }
  function say(text, color, t) { banner = { text: text, color: color || '#fff', t: t || 1.4, age: 0 }; }

  /* ------------------------------------------------------------ the demo behind the title */
  function newDemo() {
    var i = M.min(BS.next(save), BS.LEVELS.length - 1);
    demo = BS.create(i, { speed: 420, paddle: 260, bubbles: 99, drop: 0.15, seed: 3 + i, cap: 60 });
    demo.auto = true;
  }
  function demoStep(dt) {
    if (!demo) return;
    var best = -1, by = -1;
    for (var i = 0; i < demo.n; i++) if (demo.dy[i] > 0 && demo.y[i] > by) { by = demo.y[i]; best = i; }
    BS.step(demo, dt, { target: best >= 0 ? demo.x[best] : 640, launch: true, storm: demo.storm >= demo.stormNeed });
    for (var k = 0; k < demo.ev.length; k++) { var e = demo.ev[k]; if (e.type === 'pop' && !calm) fx.burst(e.x, e.y, { count: 5, color: BS.COLORS[e.c], speed: 160 }); }
    if (demo.phase === 'clear' || demo.phase === 'over' || demo.t > 40) newDemo();
  }

  /* ------------------------------------------------------------ a try */
  function start(i) {
    lv = i;
    w = BS.create(i, opts(i));
    fx.clear(); banner = null; endT = 0; result = null; squash = 0; bubblePop = 0;
    mouse.on = false;   // a pointer resting where Play was clicked does not steer until it moves
    show('play');
    if (roundOpen) Kit.stats.end('quit', 0);
    roundOpen = true;
    Kit.track.tier(i >= 0 ? dda.tier : ddaEndless.tier);
    Kit.stats.round(i >= 0 ? 'L' + (i + 1) : 'endless');
    coach = save.coach && i === 0 ? 0 : -1; coachT = 0;
    if (coach === 0) Kit.stats.tutorial('start');
    say(i >= 0 ? BS.LEVELS[i].name : 'العاصفة بلا نهاية', '#ffd84a', 1.6);
    canvas.focus({ preventScroll: true });
  }
  // The canvas keeps the focus on the pause and result cards, so P, R, Enter and Space reach the
  // game; Tab still walks to the buttons.
  function pause() { if (screen !== 'play') return; show('pause'); canvas.focus({ preventScroll: true }); }
  function resume() { if (screen !== 'pause') return; show('play'); mouse.on = false; canvas.focus({ preventScroll: true }); }
  function quitTry() { if (roundOpen) { Kit.stats.end('quit', w ? w.score : 0); roundOpen = false; } }
  function toTitle() { quitTry(); w = null; newDemo(); show('title'); refreshTitle(); $('btnPlay').focus({ preventScroll: true }); }
  function finish() {
    var won = w.phase === 'clear';
    roundOpen = false;
    result = BS.record(save, w);
    result.won = won;
    if (won && save.coach) { save.coach = false; Kit.stats.tutorial('done'); }
    persist();
    if (w.endless) { ddaEndless.result(M.min(1, w.t / 120)); Kit.stats.end('end', w.popped); }
    else if (won) { dda.result(w.stars === 3 ? 1 : w.stars === 2 ? 0.85 : 0.7); Kit.stats.end('win', w.score); }
    else { dda.result(0); Kit.stats.end('lose', w.score); }
    Kit.track.tier(w.endless ? ddaEndless.tier : dda.tier);
  }
  function showResult() {
    show('result');
    var won = result.won, end = w.endless;
    $('resTitle').textContent = end ? 'انتهت العاصفة!' : won ? (w.stars === 3 ? 'مذهل!' : 'أحسنت!') : 'نفدت الكرات!';
    $('resStars').hidden = end || !won;
    [].forEach.call($('resStars').children, function (s, k) { s.classList.toggle('on', won && k < w.stars); });
    $('resScore').textContent = end ? w.popped : w.score;
    $('resUnit').textContent = end ? 'قطعة جيلي' : 'نقطة';
    $('resBest').hidden = !result.best;
    $('resStorm').textContent = 'أكبر عاصفة: ' + '\u2066' + w.maxBalls + '\u2069' + ' كرة';
    var news = [];
    if (result.unlocks && result.unlocks.length) news.push('جديد: ' + result.unlocks.join('، '));
    if (won && !end && w.stars < 3) news.push(w.t > w.par ? 'أنهِ المرحلة في ' + w.par + ' ثانية لنجمة أسرع' : 'استخدم فقاعة واحدة على الأكثر لنجمة إضافية');
    if (!won && !end) news.push('جرّب أن تطلق العاصفة مبكرًا!');
    $('resNews').textContent = news.join(' · ');
    var hasNext = !end && won && lv + 1 < BS.LEVELS.length;
    $('btnNext').hidden = !hasNext;
    $('btnNext').classList.toggle('main', hasNext); $('btnAgain').classList.toggle('main', !hasNext);
    $('resKeys').innerHTML = hasNext ? '<span class="sg-key">Enter</span> التالية · <span class="sg-key">R</span> مرة أخرى' : '<span class="sg-key">Enter</span> مرة أخرى · <span class="sg-key">Esc</span> القائمة';
    canvas.focus({ preventScroll: true });
    if (won) J.levelUp(); else J.fail();
  }

  /* ------------------------------------------------------------ input */
  var launchReq = false, stormReq = false;
  canvas.addEventListener('pointermove', function (e) { var p = view.toLogical(e.clientX, e.clientY); mouse.x = p.x; mouse.on = true; });
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !w) return;
    var p = view.toLogical(e.clientX, e.clientY); mouse.x = p.x; mouse.on = true;
    if (w.phase === 'serve') launchReq = true; else stormReq = true;
  });

  /* ------------------------------------------------------------ events of a step */
  var POW_SAY = { x3: 'كل كرة ×3!', plus: '+8 كرات!', wide: 'مضرب عملاق!', fire: 'كرات نارية!', slow: 'حركة بطيئة', bubble: 'فقاعة إضافية!' };
  function events() {
    var pops = 0;
    for (var i = 0; i < w.ev.length; i++) {
      var e = w.ev[i];
      switch (e.type) {
        case 'pop':
          pops++;
          if (!calm || pops < 3) fx.burst(e.x, e.y, { count: calm ? 3 : 8, color: e.kind === BS.T.TNT ? '#ff7a2e' : BS.COLORS[e.c], speed: 220 });
          break;
        case 'boom': J.impact(0.7); if (!calm) shake.add(6); break;
        case 'hit': if (pops === 0) J.tap(); break;
        case 'paddle': squash = 1; J.pop(0.25); break;
        case 'gate': J.coin(M.min(5, e.n)); break;
        case 'storm': say('عاصفة! ' + '\u2066' + e.n + '\u2069' + ' كرة', '#ff7fc8', 1.3); J.whoosh(1); J.chime(3); if (!calm) shake.add(5); if (coach === 2) coach = 3; break;
        case 'stormReady': say('العاصفة جاهزة! اضغط مسافة', '#4fd8ff', 1.6); J.star(2); if (coach >= 0 && coach < 2) { coach = 2; coachT = 0; } break;
        case 'capsule': break;
        case 'catch': say(POW_SAY[e.kind], A.capLook[e.kind][0], 1.1); J.coin(4); break;
        case 'bubble': bubblePop = 0.4; J.pop(0.8); Kit.track.miss(); say(e.left ? 'فقاعة! بقي ' + e.left : 'آخر فقاعة!', '#bff4ff', 1); break;
        case 'launch': if (!e.auto) Kit.stats.busy(); if (coach === 0 || coach === 1) coach = 1; break;
        case 'serve': Kit.track.cue(); break;
        case 'row': J.tap(); break;
        case 'danger': say('انتبه! الجيلي يقترب', '#ff5a6e', 1.2); break;
        case 'clear': say('نظّفت الصورة!', '#ffd84a', 1.5); for (var s = 0; s < 3 && !calm; s++) fx.burst(400 + s * 240, 360, { count: 24, color: ['#ffd84a', '#ff7fc8', '#4fd8ff'][s], speed: 380 }); break;
        case 'fizz': if (!calm) fx.burst(e.x, e.y, { count: 4, color: '#ffffff', speed: 90 }); break;
        case 'over': J.fail(); break;
      }
    }
    if (pops) {
      J.streak(M.min(12, 1 + (w.combo >> 2)));
      if (time - hitAt > 0.5) { Kit.track.hit(); hitAt = time; }
    }
  }

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    var K = Kit.keys;
    time += dt;
    if (screen === 'title') {
      if (K.pressed('Enter') || K.pressed('NumpadEnter') || K.pressed('Space')) start(BS.next(save));
      demoStep(dt);
    } else if (screen === 'play') {
      var done = w.phase === 'clear' || w.phase === 'over';   // the short cheer before the card: keys wait
      if (!done && (K.pressed('KeyP') || K.pressed('Escape'))) pause();
      else if (!done && K.pressed('KeyR')) start(lv);
      else playStep(dt);
    } else if (screen === 'pause') {
      if (K.pressed('KeyP') || K.pressed('Escape') || K.pressed('Enter') || K.pressed('Space')) resume();
      else if (K.pressed('KeyR')) start(lv);
    } else if (screen === 'result') {
      if (time - endT > 0.7) {
        if ((K.pressed('Enter') || K.pressed('NumpadEnter')) && !$('btnNext').hidden) start(lv + 1);
        else if (K.pressed('KeyR') || K.pressed('Space') || K.pressed('Enter')) start(lv);
        else if (K.pressed('Escape')) toTitle();
      }
    } else if (screen === 'levels' || screen === 'skins') {
      if (K.pressed('Escape')) { show('title'); refreshTitle(); }
      demoStep(dt);
    }
    K.endFrame();
  }
  function playStep(dt) {
    var K = Kit.keys;
    var dir = (K.down('ArrowRight') || K.down('KeyD') ? 1 : 0) - (K.down('ArrowLeft') || K.down('KeyA') ? 1 : 0);
    if (dir) mouse.on = false;
    var space = K.pressed('Space') || K.pressed('ArrowUp') || K.pressed('KeyW');
    var inp = { dir: dir, target: mouse.on ? mouse.x : null, launch: launchReq || (space && w.phase === 'serve'), storm: stormReq || (space && w.phase === 'play') };
    launchReq = stormReq = false;
    if (w.phase === 'clear' || w.phase === 'over') {
      fx.update(dt); endT += dt;
      if (endT > 1.1 && screen === 'play') { endT = time; showResult(); }
      return;
    }
    BS.step(w, dt, inp);
    events();
    if (w.phase === 'clear' || w.phase === 'over') { finish(); endT = 0; }
    fx.update(dt); shake.update(dt);
    squash = M.max(0, squash - dt * 6); bubblePop = M.max(0, bubblePop - dt);
    if (banner && (banner.age += dt) > banner.t) banner = null;
    // first try: three tips, one at a time
    if (coach >= 0) {
      coachT += dt;
      if (coach === 1 && coachT > 6 && w.storm < w.stormNeed) coach = 4;
    }
  }
  function render() {
    var world = w && (screen === 'play' || screen === 'pause' || screen === 'result') ? w : demo;
    if (!world) return;
    var wi = world.def ? M.floor(world.lv / 6) : (world.lv < 0 ? 1 : 0);
    g.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr, 0, 0);
    g.drawImage(A.back(wi), 0, 0);
    g.save();
    if (!calm) g.translate(shake.x, shake.y);
    A.bricks(g, world);
    A.gates(g, world, time);
    A.capsules(g, world, time);
    A.floor(g, world.bubbles, time, bubblePop);
    A.balls(g, world, world === demo ? '#ff7fc8' : ballColor(), world.fire > 0, time);
    A.paddle(g, world.px, BS.paddleW(world), world === demo ? '#3ddc84' : paddleColor(), time, world.wide > 0, world === demo ? 0 : squash);
    fx.draw(g);
    g.restore();
    // the title and menus sit on the demo: it stays a quiet backdrop
    if (world === demo) { g.fillStyle = 'rgba(18,10,40,0.45)'; g.fillRect(0, 0, W, H); return; }
    var left = world.endless ? 'الجيلي: ' + world.popped : 'بقي ' + world.left;
    A.bar(g, { title: world.endless ? 'بلا نهاية' : 'المرحلة ' + (lv + 1) + ': ' + world.def.name,
      sub: world.endless ? 'أفضل: ' + save.endless : (world.t <= world.par ? '⭐ أسرع من ' + world.par + ' ث: ' + M.max(0, M.ceil(world.par - world.t)) : 'الوقت: ' + M.floor(world.t)),
      storm: world.storm, need: world.stormNeed, ready: 'العاصفة جاهزة! مسافة', meter: 'العاصفة', mid: left, t: time,
      balls: world.n, bubbles: world.bubbles, score: world.endless ? '' : world.score, ballColor: ballColor() });
    if (world.phase === 'serve') A.text(g, mouse.on ? 'انقر لتطلق!' : 'مسافة لتطلق!', 640, 590, 30, '#fff', 0.75 + 0.25 * M.sin(time * 6));
    if (banner) A.text(g, banner.text, 640, 300, 48, banner.color, M.min(1, (banner.t - banner.age) * 3));
    if (coach === 0 && world.phase === 'serve') A.text(g, 'حرّك المضرب بالفأرة أو بالأسهم', 640, 540, 30, '#4fd8ff');
    else if (coach === 1 && world.phase === 'play') A.text(g, 'لا تدع الكرة تسقط! التقط الكبسولات', 640, 560, 28, '#4fd8ff');
    else if (coach === 2 && !banner) A.text(g, 'اضغط مسافة: كل كرة تصير ثلاثًا!', 640, 560, 30, '#ff7fc8', 0.7 + 0.3 * M.sin(time * 8));
  }
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });

  /* ------------------------------------------------------------ title, levels, skins */
  function refreshTitle() {
    var tot = BS.total(save), next = BS.next(save);
    $('tStars').textContent = tot;
    $('tLevel').textContent = next + 1;
    $('tStorm').textContent = '\u2066×' + save.storm + '\u2069';
    var open = BS.endlessOpen(save);
    $('btnEndless').classList.toggle('locked', !open);
    $('endLock').hidden = open;
    $('endTip').textContent = open ? 'أفضل: ' + save.endless : 'تفتح بـ ' + BS.ENDLESS_STARS + ' نجوم';
  }
  function renderLevels() {
    var html = '';
    BS.WORLDS.forEach(function (wd, k) {
      html += '<div class="world"><h3>' + wd.name + '</h3><div class="lgrid">';
      for (var i = k * 6; i < k * 6 + 6; i++) {
        var open = BS.isOpen(save, i), st = save.stars[i];
        html += '<button type="button" class="lv' + (open ? '' : ' locked') + (i === BS.next(save) ? ' next' : '') + '" data-i="' + i + '"' + (open ? '' : ' disabled') + '>' +
          '<b>' + (i + 1) + '</b><small>' + BS.LEVELS[i].name + '</small><span class="st">' + '★★★'.slice(0, st) + '<i>' + '★★★'.slice(st) + '</i></span></button>';
      }
      html += '</div></div>';
    });
    $('worlds').innerHTML = html;
    $('lStars').textContent = BS.total(save);
  }
  function renderSkins() {
    var tot = BS.total(save);
    function row(list, kind) {
      return list.map(function (it, i) {
        var own = BS.owns(save, kind, i), on = save[kind] === i;
        var sw = it.c === 'rainbow' ? 'conic-gradient(#ff5a6e,#ffd84a,#4fdc7a,#4fd8ff,#b36bff,#ff5a6e)' : it.c;
        return '<button type="button" class="skin ' + kind + (own ? '' : ' locked') + (on ? ' on' : '') + '" data-k="' + kind + '" data-i="' + i + '"' + (own ? '' : ' disabled') + '>' +
          '<span class="sw" style="background:' + sw + '"></span><small>' + it.name + '</small>' + (own ? '' : '<em>★ ' + it.stars + '</em>') + '</button>';
      }).join('');
    }
    $('skBalls').innerHTML = row(BS.BALLS, 'ball');
    $('skPaddles').innerHTML = row(BS.PADDLES, 'paddle');
    $('sStars').textContent = tot;
  }
  $('btnPlay').addEventListener('click', function () { J.tap(); start(BS.next(save)); });
  $('btnLevels').addEventListener('click', function () { J.tap(); renderLevels(); show('levels'); });
  $('btnSkins').addEventListener('click', function () { J.tap(); renderSkins(); show('skins'); });
  $('btnEndless').addEventListener('click', function () { if (!BS.endlessOpen(save)) { J.error(); return; } J.tap(); start(-1); });
  $('lBack').addEventListener('click', function () { J.back(); show('title'); refreshTitle(); });
  $('kBack').addEventListener('click', function () { J.back(); show('title'); refreshTitle(); });
  $('worlds').addEventListener('click', function (e) { var b = e.target.closest('.lv'); if (!b || b.disabled) return; J.select(); start(+b.getAttribute('data-i')); });
  $('scrSkins').addEventListener('click', function (e) {
    var b = e.target.closest('.skin'); if (!b || b.disabled) return;
    save[b.getAttribute('data-k')] = +b.getAttribute('data-i'); persist(); J.select(); renderSkins();
  });
  $('btnPause').addEventListener('click', function () { if (screen === 'play') pause(); else resume(); });
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(lv); });
  $('btnHome').addEventListener('click', toTitle);
  $('btnAgain').addEventListener('click', function () { if (time - endT > 0.7) start(lv); });
  $('btnNext').addEventListener('click', function () { if (time - endT > 0.7) start(lv + 1); });
  $('btnMenu').addEventListener('click', toTitle);

  Kit.lifecycle({ pause: function () { if (screen === 'play') pause(); }, reset: function () { launchReq = stormReq = false; } });

  /* ------------------------------------------------------------ test hooks */
  window.__game = {
    get state() {
      var x = w || demo;
      return { screen: screen, mode: w ? (w.endless ? 'endless' : 'level') : 'title', level: lv + 1, t: +(w ? w.t : 0).toFixed(3), phase: w ? w.phase : '',
        paddle: +(x ? x.px : 640).toFixed(2), bx: w && w.n ? +w.x[0].toFixed(2) : 0, by: w && w.n ? +w.y[0].toFixed(2) : 0, bricks: w ? w.left : 0,
        launched: !!w && w.phase !== 'serve', balls: w ? w.n : 0, maxBalls: w ? w.maxBalls : 0, bubbles: w ? w.bubbles : 0, score: w ? w.score : 0,
        storm: w ? w.storm : 0, stormNeed: w ? w.stormNeed : 0, stars: w ? w.stars : 0, par: w ? w.par : 0, coach: coach, total: BS.total(save),
        mouse: mouse.on, calm: calm, demoBalls: demo ? demo.n : 0 };
    },
    save: save,
    get world() { return w; },
    get demo() { return demo; },
    // a point of the 1280 x 720 field in page pixels
    point: function (x, y) { return { x: view.left + x * view.scale, y: view.top + y * view.scale }; },
    start: function (i) { start(i == null ? BS.next(save) : i); },
    // pop every brick that can break, or drop every ball
    win: function () { for (var i = 0; i < w.kind.length; i++) if (w.kind[i] && w.kind[i] !== BS.T.STEEL) w.kind[i] = 0; w.left = 0; if (w.phase === 'serve') w.phase = 'play'; },
    lose: function () { w.bubbles = 0; for (var i = 0; i < w.n; i++) { w.y[i] = 760; w.dy[i] = 1; } if (w.phase === 'serve') w.phase = 'play'; },
    charge: function () { w.storm = w.stormNeed; },
    title: toTitle
  };
  newDemo();
  refreshTitle();
  show('title');
  Kit.ready();
})();

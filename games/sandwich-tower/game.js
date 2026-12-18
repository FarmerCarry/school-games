/* برج السندويش — screens, input, drawing, sound and statistics around the pure engine. */
(function () {
  'use strict';
  var Kit = window.Kit, ST = window.ST, A = window.STArt, J = Kit.juice;
  var $ = function (id) { return document.getElementById(id); };
  var W = ST.W, H = ST.H, GROUND = H - 92;
  A.sizes(ST.FOOD);
  // Numbers inside Arabic canvas text are wrapped as left-to-right isolates.
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('game');
  var renderDirty = true;
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { renderDirty = true; } });
  var ctx = view.ctx;
  var store = Kit.store('sandwich-tower');
  var save = ST.loadSave(store.get('save', null));
  var saveStatus = Kit.saveStatus({ retry: persist });
  function persist() { var ok = store.set('save', save) !== false; if (ok) saveStatus.saved(); else saveStatus.failed(); return ok; }
  var dda = Kit.dda('sandwich-tower', { id: 'main', start: 0.3, target: 0.75, tiers: 5 });
  var ddaEndless = Kit.dda('sandwich-tower', { id: 'endless', start: 0.3, target: 0.6, tiers: 5 });
  function ctrl(mode) { return mode === 'endless' ? ddaEndless : dda; }
  var shake = Kit.shake({ decay: 3 });
  var particles = Kit.particles();
  Kit.muteButton();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { renderDirty = true; });

  var screen = 'title';
  var world = null;
  var roundOpen = false;
  var lastLevel = Math.min(ST.unlocked(save), firstUnstarred());
  var cams = [0, 0];
  var popups = [];
  var flash = 0, coachOn = false, bannerT = 0, clawOpen = [0, 0], react = 0, intro = [0, 0];
  var seenSpecial = {}, lastHanging = ['', ''];
  var pendingNews = null, cardT = 0;

  function firstUnstarred() {
    for (var i = 0; i < ST.LEVELS.length; i++) if (!save.stars[i]) return i + 1;
    return ST.LEVELS.length;
  }

  /* ------------------------------------------------------------ screens */
  function setScreen(s) {
    screen = s;
    renderDirty = true;
    $('scrTitle').hidden = s !== 'title';
    $('scrPause').hidden = s !== 'pause';
    $('scrResult').hidden = s !== 'result';
    $('scrLevels').hidden = s !== 'levels';
    $('scrEaters').hidden = s !== 'eaters';
    $('btnPause').hidden = s !== 'play';
    if (s !== 'play' && s !== 'pause') hideBanner();
    if (s === 'title') paintTitle();
    if (s === 'levels') paintLevels();
    if (s === 'eaters') paintEaters();
    if (s === 'play' && document.hasFocus()) { try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    lastLevel = Kit.clamp(lastLevel, 1, ST.unlocked(save));
    $('playLabel').textContent = 'المرحلة ' + lastLevel;
    $('titleStars').textContent = ST.totalStars(save) + '⭐';
    $('titleBest').textContent = String(save.best);
    $('eatersNew').hidden = !(ST.eatersOpen(save) > save.seen);
  }
  function paintLevels() {
    var open = ST.unlocked(save), html = '';
    $('levelsStars').textContent = ST.totalStars(save) + '⭐';
    for (var w = 0; w < ST.WORLDS.length; w++) {
      var got = 0;
      for (var g = 0; g < ST.LEVELS.length; g++) if (ST.LEVELS[g].world === w) got += save.stars[g];
      html += '<div class="world"><h3>' + ST.WORLDS[w].icon + ' ' + ST.WORLDS[w].name + ' <small dir="ltr">' + got + '/15⭐</small> <small>' + TWIST_NAME[w] + '</small></h3><div class="lv">';
      for (var i = 0; i < ST.LEVELS.length; i++) {
        if (ST.LEVELS[i].world !== w) continue;
        var n = i + 1, st = save.stars[i], locked = n > open;
        html += '<button type="button" class="lvl' + (n === lastLevel ? ' cur' : '') + '" data-level="' + n + '"' + (locked ? ' disabled' : '') + '>' +
          '<span dir="ltr">' + (locked ? '🔒' : n) + (ST.LEVELS[i].big && !locked ? '😮' : '') + '</span><small dir="ltr">' + (locked ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }
  var TWIST_NAME = ['', '💨 ريح', '🚚 صحن متحرك', '🌙 جاذبية خفيفة'];

  var eaterCanvases = [];
  function paintEaters() {
    var total = ST.totalStars(save), box = $('eaters');
    if (save.seen !== ST.eatersOpen(save)) { save.seen = ST.eatersOpen(save); persist(); }
    $('eatersStars').textContent = total + '⭐';
    $('fedCount').textContent = String(save.fed);
    if (!box.childNodes.length) {
      for (var i = 0; i < ST.EATERS.length; i++) {
        var b = document.createElement('button');
        b.type = 'button'; b.className = 'eater'; b.dataset.eater = ST.EATERS[i].id;
        var cv = document.createElement('canvas'); cv.width = 160; cv.height = 160;
        b.appendChild(cv); b.appendChild(document.createElement('span'));
        box.appendChild(b);
        eaterCanvases.push(cv);
      }
    }
    var btns = box.querySelectorAll('.eater');
    for (var j = 0; j < btns.length; j++) {
      var e = ST.EATERS[j], open = total >= e.need;
      btns[j].disabled = !open;
      btns[j].classList.toggle('on', save.eater === e.id);
      btns[j].lastChild.textContent = open ? e.name : '🔒 ' + e.need + '⭐';
      var c = eaterCanvases[j].getContext('2d');
      c.clearRect(0, 0, 160, 160);
      A.eater(c, e.id, 64, 86, 0.3, 0.35, -1, 0);
    }
  }

  var bannerEl = $('banner');
  function banner(text, hot, secs) {
    bannerEl.textContent = text;
    bannerEl.classList.toggle('hot', !!hot);
    bannerEl.hidden = false;
    bannerT = secs || 2.2;
  }
  function hideBanner() { bannerEl.hidden = true; bannerT = 0; }

  /* ------------------------------------------------------------ rounds */
  function roundId(mode, level) { return mode === 'level' ? 'L' + level : mode; }
  var TWIST_TIP = ['', '💨 الريح تدفع القطع وهي تسقط', '🚚 الصحن يتحرك على الحزام', '🌙 جاذبية القمر: القطع تسقط ببطء'];
  function start(mode, level) {
    closeRound();
    if (mode === 'level') lastLevel = level = Kit.clamp(level || lastLevel, 1, ST.unlocked(save));
    world = ST.create({ mode: mode, level: level, dda: mode === 'duo' ? 0.35 : ctrl(mode).level, seed: (Date.now() & 0xffff) + 1 });
    cams = [0, 0];
    popups.length = 0;
    particles.clear();
    clawOpen = [0, 0];
    intro = [0.3, 0.3];
    lastHanging = ['', ''];
    react = 0; flash = 0;
    Kit.keys.reset();
    roundOpen = true;
    Kit.stats.round(roundId(mode, level));
    if (mode !== 'duo') Kit.track.tier(ctrl(mode).tier);
    coachOn = !save.coach && mode === 'level' && level === 1;
    if (coachOn) Kit.stats.tutorial('start');
    setScreen('play');
    hideBanner();
    if (mode === 'level') {
      var info = world.info;
      banner('🍽 ' + LTR(info.orders.length) + ' سندويشات للوحش الجائع' + (TWIST_TIP[info.world] ? ' · ' + TWIST_TIP[info.world] : ''), false, 2.6);
    } else if (mode === 'endless') banner('🚀 كم قطعة تكدّس قبل أن تنفد القلوب؟', false, 2.4);
    else banner('👫 أول سندويش من ' + LTR(ST.DUO_TARGET) + ' قطع يفوز! (S) و (↓)', false, 2.6);
    if (J) J.select();
  }
  function closeRound() {
    if (roundOpen) { Kit.stats.end('quit'); roundOpen = false; }
  }

  // Called the moment the outcome is decided (the last bun lands or the last heart goes):
  // statistics, difficulty and the save happen then; the card shows after the chomp.
  function settle(res) {
    if (!roundOpen) return;
    roundOpen = false;
    if (res.mode === 'level') {
      Kit.stats.end(res.won ? 'win' : 'lose', res.score);
      if (res.won) lastLevel = res.level + 1; // the title's Play button offers the next level
      dda.result(res.won ? 0.55 + res.stars * 0.15 : Kit.clamp(res.served / world.info.orders.length, 0, 1) * 0.5);
    } else if (res.mode === 'endless') {
      Kit.stats.end('end', res.height);
      ddaEndless.result(Kit.clamp(res.height / 30, 0, 1));
    } else Kit.stats.end('end');
    pendingNews = ST.record(save, res);
    if (pendingNews.eater) save.eater = pendingNews.eater.id; // the new eater takes the next bite
    if (coachOn) { coachOn = false; save.coach = true; Kit.stats.tutorial('done'); }
    persist();
  }

  var TIPS = [
    'انتظر حتى يصير الظل أخضر ثم اضغط.',
    'القطعة المائلة كثيرًا تُميل البرج: ثلاث ضربات مثالية تعدّله!',
    'العسل 🍯 لاصق: يعيد البرج المائل إلى الوسط.',
    'انظر إلى الظل: هو يعرف أين ستقع القطعة مع الريح والصحن المتحرك.'
  ];
  function showResult(res, news) {
    var title, sub, tip = '';
    if (res.mode === 'duo') {
      title = res.winner === 0 ? 'فاز اللاعب الأول! 🏆' : 'فاز اللاعب الثاني! 🏆';
      sub = 'أول سندويش من ' + LTR(ST.DUO_TARGET) + ' قطع يفوز!';
    } else if (res.mode === 'endless') {
      title = news.newBest ? 'رقم قياسي جديد! 🚀' : 'نام نام! 🚀';
      sub = 'وصل سندويشك إلى ' + LTR(res.height) + ' قطعة' + (news.newBest ? '!' : ' · الرقم القياسي ' + LTR(save.best));
    } else if (res.won) {
      title = ['نام نام!', 'لذيذ جدًا! 😋', 'سندويش البطل! 🏆'][Math.max(0, res.stars - 1)];
      sub = ST.WORLDS[world.info.world].icon + ' ' + ST.WORLDS[world.info.world].name + ' · المرحلة ' + LTR(res.level);
      if (res.stars < 3) tip = 'خطأ واحد أو أقل = ثلاث نجوم ⭐⭐⭐';
    } else {
      title = 'أوبس! سقط السندويش 🥪';
      sub = res.served > 0 ? 'أكل الوحش ' + LTR(res.served) + ' من ' + LTR(world.info.orders.length) + ' سندويشات. أنت قريب!' : 'جرّب مرة أخرى، كل سندويش يبدأ بقلوب كاملة.';
      tip = TIPS[Math.min(TIPS.length - 1, world.info.world + (world.towers[0].perfects > 3 ? 1 : 0))];
    }
    $('resTitle').textContent = title;
    $('resSub').textContent = sub;
    var show = res.mode === 'level', stars = $('resStars').children;
    $('resStars').hidden = !show;
    for (var i = 0; i < 3; i++) stars[i].className = i < res.stars ? 'on' : '';
    $('resScore').textContent = Kit.fmt(res.score);
    $('resHeightLabel').textContent = res.mode === 'level' ? 'السندويشات' : 'القطع';
    $('resHeight').textContent = res.mode === 'level' ? res.served + '/' + world.info.orders.length : String(res.height);
    $('resPerf').textContent = String(res.perfects);
    var line = '';
    if (news.eater) line = 'آكل جديد: ' + news.eater.name + ' 😋';
    else if (news.world >= 0) line = 'عالم جديد: ' + ST.WORLDS[news.world].icon + ' ' + ST.WORLDS[news.world].name + '!';
    else if (news.opened && res.mode === 'level') line = 'فُتحت المرحلة ' + news.opened + '!';
    else if (news.newBest && res.mode === 'endless') line = 'رقم قياسي جديد! 🎉';
    $('resNews').hidden = !line;
    $('resNews').textContent = line;
    $('resTip').hidden = !tip;
    $('resTip').textContent = tip;
    var hasNext = res.mode === 'level' && res.won && res.level < ST.LEVELS.length;
    $('btnNext').hidden = !hasNext;
    $('btnAgain').textContent = res.mode === 'level' && !res.won ? '↻ حاول مجددًا' : '↻ مرة أخرى';
    setScreen('result');
    if (J) {
      if (res.won || res.mode !== 'level') { J.levelUp(); for (var s = 1; s <= res.stars; s++) J.star(s); }
      else J.fail();
    }
    cardT = 0;
  }

  function pause() {
    if (screen !== 'play') return;
    Kit.keys.reset();
    setScreen('pause');
  }
  function resume() { if (screen === 'pause') setScreen('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ input */
  function dropFor(i) {
    if (screen !== 'play' || !world) return;
    if (ST.drop(world, i)) {
      Kit.stats.act();
      clawOpen[i] = 1;
      if (J) J.whoosh(0.35);
    }
  }
  canvas.addEventListener('pointerdown', function (e) {
    if (screen !== 'play' || !world || e.button !== 0) return;
    var p = view.toLogical(e.clientX, e.clientY);
    dropFor(world.mode === 'duo' ? (p.x < W / 2 ? 0 : 1) : 0);
  });
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape' || c === 'KeyP') {
      if (e.repeat) return;
      if (screen === 'play') pause(); else if (screen === 'pause') resume();
      else if (screen === 'levels' || screen === 'eaters') setScreen('title');
      return;
    }
    if (e.repeat) return;
    if (screen === 'play' && world) {
      if (world.mode === 'duo') {
        if (c === 'Space' || c === 'KeyS' || c === 'KeyW') dropFor(0);
        else if (c === 'ArrowDown' || c === 'ArrowUp' || c === 'Enter' || c === 'NumpadEnter') dropFor(1);
      } else if (c === 'KeyR') again();
      else if (c === 'Space' || c === 'Enter' || c === 'NumpadEnter' || c === 'ArrowDown' || c === 'KeyS' || c === 'ArrowUp' || c === 'KeyW') dropFor(0);
      return;
    }
    if (screen === 'pause' && c === 'Space') { e.preventDefault(); resume(); }
    else if (screen === 'title' && (c === 'Enter' || c === 'Space')) { e.preventDefault(); start('level', lastLevel); }
    else if (screen === 'result' && cardT > 0.5) {
      // Space is left out so a drop key mashed at the end cannot skip the card.
      if (c === 'KeyR') again();
      else if (c === 'Enter' || c === 'NumpadEnter') { e.preventDefault(); if (!$('btnNext').hidden) next(); else again(); }
    }
  });

  function again() { if (world) start(world.mode, world.level); }
  function next() { if (world) start('level', Math.min(ST.LEVELS.length, world.level + 1)); }

  $('btnPlay').addEventListener('click', function () { start('level', lastLevel); });
  $('btnLevels').addEventListener('click', function () { if (J) J.tap(); setScreen('levels'); });
  $('btnEndless').addEventListener('click', function () { start('endless'); });
  $('btnDuo').addEventListener('click', function () { start('duo'); });
  $('btnEaters').addEventListener('click', function () { if (J) J.tap(); setScreen('eaters'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', again);
  $('btnHome').addEventListener('click', function () { closeRound(); setScreen('title'); });
  $('btnAgain').addEventListener('click', again);
  $('btnNext').addEventListener('click', next);
  $('btnMenu').addEventListener('click', function () { setScreen('title'); });
  $('levelsBack').addEventListener('click', function () { if (J) J.back(); setScreen('title'); });
  $('eatersBack').addEventListener('click', function () { if (J) J.back(); setScreen('title'); });
  $('worlds').addEventListener('click', function (e) {
    var b = e.target.closest('[data-level]');
    if (b && !b.disabled) start('level', Number(b.dataset.level));
  });
  $('eaters').addEventListener('click', function (e) {
    var b = e.target.closest('[data-eater]');
    if (!b || b.disabled) return;
    save.eater = b.dataset.eater;
    persist();
    if (J) J.pop(0.6);
    paintEaters();
  });

  /* ------------------------------------------------------------ events → juice */
  function toScreenY(ti, y) { return GROUND - (y - cams[ti]); }
  function popup(x, y, text, color, size) {
    popups.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 34, life: 1 });
    if (popups.length > 10) popups.shift();
  }
  var PERFECT_WORDS = ['مثالي!', 'رائع!', 'بطل!', 'مذهل!', 'خارق!'];
  var SPECIAL_TIP = { honey: '🍯 عسل لاصق: يعدّل البرج المائل!', jelly: '🍮 جيلي يتمايل: نقاط إضافية!', butter: '🧈 زبدة زلقة: تنزلق قليلًا!' };
  var TWIST_NEWS = { wind: '💨 بدأت الريح! انظر إلى الظل', move: '🚚 الصحن صار يتحرك!', moon: '🌙 وصلت إلى القمر! القطع تسقط ببطء' };
  function handleEvents() {
    var ev = world.ev;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i], ti = e.tower || 0, t = world.towers[ti];
      if (e.type === 'perfect') {
        Kit.track.hit();
        ST.top(t).sq = 1;
        if (J) J.streak(e.combo);
        var word = PERFECT_WORDS[Math.min(4, e.combo - 1)] + (e.combo > 1 ? ' ' + LTR('×' + Math.min(5, e.combo)) : '');
        popup(e.x, toScreenY(ti, e.y) - 34, word, e.gold ? '#fff36b' : '#ffd23f', 36 + Math.min(5, e.combo) * 4);
        particles.burst(e.x, toScreenY(ti, e.y), { count: e.gold ? 30 : 16, colors: e.gold ? ['#ffe14a', '#fff', '#ffb000'] : ['#ffd23f', '#fff', '#5fd35a'], speed: 260, gravity: 500 });
        if (e.silly) popup(e.x + 90, toScreenY(ti, e.y) - 80, '😂', '#fff', 40);
        react = 0.5;
        if (coachOn && t.perfects >= 3) { coachOn = false; save.coach = true; Kit.stats.tutorial('done'); persist(); }
      } else if (e.type === 'land') {
        Kit.track.hit();
        ST.top(t).sq = 0.8;
        if (J) J.land(Math.min(1, 0.3 + Math.abs(e.off)));
        if (e.close) { popup(e.x, toScreenY(ti, e.y) - 30, 'فيو! كادت تسقط 😅', '#fff', 30); if (J) J.chime(0); }
        else if (e.silly) popup(e.x + 90, toScreenY(ti, e.y) - 70, '😂', '#fff', 40);
      } else if (e.type === 'boing') {
        if (J) J.jump(0.6);
        popup(e.x, toScreenY(ti, e.y) - 50, 'بوينغ!', '#ff9fd1', 30);
      } else if (e.type === 'slip') {
        if (J) J.whoosh(0.8);
        popup(t.x0, toScreenY(ti, ST.height(t)) - 40, 'زلّاقة! 🧈', '#fff1a8', 30);
      } else if (e.type === 'tumble') {
        if (J) J.whoosh(0.5);
      } else if (e.type === 'miss') {
        Kit.track.miss();
        shake.add(e.why === 'topple' ? 16 : 9);
        flash = 0.3;
        if (J) J.impact(e.why === 'topple' ? 0.9 : 0.5);
        popup(t.x0, toScreenY(ti, ST.height(t)) - 90, e.free ? 'أوبس! لا بأس 😅' : e.hearts > 0 ? 'أوبس! ' + LTR(e.hearts) + '❤' : 'أوبس!', '#ff6b6b', 40);
        particles.burst(t.x0 + (e.why === 'topple' ? 0 : 160), GROUND, { count: 14, colors: ['#ffd23f', '#5fd35a', '#ff6b6b', '#f2b45a'], speed: 220, gravity: 700 });
      } else if (e.type === 'straighten') {
        popup(t.x0, toScreenY(ti, ST.height(t)) - 70, e.why === 'honey' ? 'العسل عدّل البرج 🍯' : 'تعديل سحري ✨', '#b6f0ff', 32);
        if (J) J.chime(2);
      } else if (e.type === 'golden') {
        if (J) J.chime(3);
        if (!seenSpecial.gold) { seenSpecial.gold = true; banner('✨ خمس ضربات مثالية! القطعة التالية ذهبية: نقاط ×3', true, 2.2); }
      } else if (e.type === 'heart') {
        if (!e.refill) { popup(t.x0, 150, '+❤', '#ff6b9a', 40); if (J) J.coin(2); }
      } else if (e.type === 'wind') {
        if (J) J.whoosh(0.6);
      } else if (e.type === 'twist') {
        banner(TWIST_NEWS[e.what], true, 2.4);
        if (J) J.levelUp();
      } else if (e.type === 'bun') {
        if (J) J.pop(0.9);
        Kit.stats.busy();
        if (world.mode === 'level') popup(t.x0 + 140, toScreenY(ti, e.y) - 130, 'سندويش جاهز! ' + LTR('+' + e.bonus), '#5fd35a', 38);
      } else if (e.type === 'chomp') {
        react = 0;
      } else if (e.type === 'eaten') {
        if (J) J.coin(3);
        intro[ti] = 0.3;
      } else if (e.type === 'order') {
        var last = world.mode === 'level' && e.index === world.info.orders.length - 1 && world.info.big;
        if (last) banner('😮 طلب كبير: ' + LTR(e.size) + ' قطع! خذ وقتك', true, 2.2);
        else if (world.mode === 'level') banner('🍽 السندويش ' + LTR(e.index + 1) + ' من ' + LTR(world.info.orders.length), false, 1.3);
      } else if (e.type === 'crumble') {
        if (J) J.fail();
        popup(t.x0, 220, 'انهار! ابدأ من جديد', '#fff', 30);
      } else if (e.type === 'lost') {
        if (J) J.fail();
      } else if (e.type === 'decided') {
        settle(world.result);
      } else if (e.type === 'done') {
        showResult(world.result, pendingNews || {});
      }
    }
    ev.length = 0;
  }

  /* ------------------------------------------------------------ loop */
  var bites = 0;
  function update(dt) {
    cardT += dt; // game time on the result card: a held key cannot skip it, however slow the PC
    if (screen !== 'play' || !world) return;
    ST.step(world, dt);
    handleEvents();
    if (!world) return;
    if (world.phase === 'serve' || world.phase === 'won' || world.phase === 'lost') Kit.stats.busy();
    // the eater bites three times while it eats
    if (world.phase === 'serve') {
      var nb = world.phaseT < 0.45 ? 0 : world.phaseT < 0.75 ? 1 : world.phaseT < 1.05 ? 2 : 3;
      if (nb > bites) {
        bites = nb;
        shake.add(7);
        if (J) J.impact(0.5);
        var ex = eaterX(world.serving || 0);
        particles.burst(ex - 90, GROUND - 120, { count: 20, colors: ['#f2b45a', '#5fd35a', '#ff4b4b', '#ffd23f'], speed: 300, gravity: 800 });
        popup(ex - 40, GROUND - 300, ['نام!', 'نام نام!', 'يمّي! 😋'][nb - 1], '#fff', 46);
      }
    } else bites = 0;
    // new specials get a one-line hint the first time they hang from the claw
    for (var h = 0; h < world.towers.length; h++) {
      var hang = world.towers[h].hanging || '';
      if (hang !== lastHanging[h]) {
        lastHanging[h] = hang;
        if (SPECIAL_TIP[hang] && !seenSpecial[hang]) { seenSpecial[hang] = true; banner(SPECIAL_TIP[hang], true, 2.2); }
      }
    }
    // cameras follow each tower's top; while the eater eats they come back down
    for (var i = 0; i < world.towers.length; i++) {
      var tw = world.towers[i];
      var want = world.phase === 'serve' || world.phase === 'won' ? 0 : Math.max(0, ST.height(tw) - 270);
      cams[i] += (want - cams[i]) * Math.min(1, dt * 4);
      clawOpen[i] = Math.max(0, clawOpen[i] - dt * 4);
      intro[i] = Math.max(0, intro[i] - dt);
      for (var k = 0; k < tw.pieces.length; k++) if (tw.pieces[k].sq) tw.pieces[k].sq = Math.max(0, tw.pieces[k].sq - dt * 3.5);
    }
    shake.update(dt);
    particles.update(dt);
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 40 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
    if (flash > 0) flash -= dt;
    if (react > 0) react -= dt;
    if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) hideBanner(); }
    Kit.keys.endFrame();
  }

  function eaterX(ti) { return world.mode === 'duo' ? world.towers[ti].x0 + 175 : 1090; }

  var titleT = 0;
  function render() {
    if (screen === 'title') { drawTitle(ctx); return; }
    if (screen !== 'play' && !renderDirty) return;
    renderDirty = false;
    var c = ctx;
    if (!world || screen === 'levels' || screen === 'eaters') { drawTitle(c); return; }
    c.save();
    c.translate(shake.x, shake.y);
    if (world.mode === 'duo') {
      for (var i = 0; i < 2; i++) {
        c.save();
        c.beginPath(); c.rect(i * W / 2, 0, W / 2, H); c.clip();
        drawWorld(c, i);
        c.restore();
      }
      c.fillStyle = A.INK; c.fillRect(W / 2 - 3, 0, 6, H);
    } else drawWorld(c, 0);
    particles.draw(c);
    drawPopups(c);
    c.restore();
    if (flash > 0) { c.fillStyle = 'rgba(255,80,80,' + (flash * 0.5).toFixed(3) + ')'; c.fillRect(0, 0, W, H); }
    drawHud(c);
  }

  function ease(x) { x = Kit.clamp(x, 0, 1); return 1 - (1 - x) * (1 - x); }
  function drawWorld(c, ti) {
    var t = world.towers[ti], cam = cams[ti], wd = world.mode === 'level' ? world.info.world : world.mode === 'endless' && world.twist.moon ? 3 : 0;
    var serving = (world.phase === 'serve' && (world.serving || 0) === ti);
    var eaten = (world.phase === 'won' || world.phase === 'done') && world.result && world.result.won && (world.winner < 0 || world.winner === ti);
    A.sky(c, wd, W, H, world.mode === 'endless' ? cam * 2 : cam);
    A.scenery(c, wd, W, H, GROUND + cam, cam, world.t);
    // the eater waits at the counter (in the race only the winner's comes)
    var showEater = world.mode !== 'duo' || ((serving || eaten) && world.winner === ti);
    var full = world.mode === 'level' ? Math.min(1, t.served / world.info.orders.length) : 0;
    var slide = serving ? ease(world.phaseT / 0.35) : eaten ? 1 : 0;
    var ex = eaterX(ti), shiftX = slide * (ex - 175 - t.x0) - intro[ti] / 0.3 * 420;
    if (showEater) {
      var open = 0.15 + Math.abs(Math.sin(world.t * 1.7)) * 0.08 + (react > 0 ? react : 0);
      if (serving) open = world.phaseT < 0.45 ? 0.3 + slide * 0.6 : Math.abs(Math.cos((world.phaseT - 0.45) * Math.PI / 0.3)) * 0.9;
      if (eaten) open = 0.1;
      A.eater(c, save.eater, ex, toScreenY(ti, 0) - 150, world.mode === 'duo' ? 0.42 : 0.55, open, -1, eaten ? 1 : full);
    }
    // the tower (the plate first), swaying from its base; bites take the top away
    var n = t.pieces.length, cut = serving ? Math.ceil((n - 1) * bites / 3) : eaten ? n - 1 : 0;
    for (var k = 0; k < n - cut; k++) {
      var p = t.pieces[k], sy = toScreenY(ti, p.y);
      if (sy < -80 || sy - p.h > H + 80) continue;
      var lean = t.sway * (p.y / 400);
      A.piece(c, p.id, ST.px(t, p) + lean + shiftX, sy, p.w, p.h, world.t, p.sq || 0, p.gold);
    }
    // the aim: a snap zone on the top piece and a shadow where the piece will land
    var top = ST.top(t);
    var aiming = t.hanging && !t.done && world.phase === 'play' && t.rest <= 0 && !t.falling && t.rebuildT <= 0;
    if (aiming) drawAim(c, ti, t, top);
    // the claw and its piece
    if (!t.done && world.phase === 'play' && t.rebuildT <= 0) {
      var cy = toScreenY(ti, ST.craneY(t)) - 40;
      var lean2 = t.crane.dir * 0.6;
      A.claw(c, t.crane.x, cy, W, lean2, clawOpen[ti] || (t.hanging ? 0 : 0.6));
      if (t.hanging) {
        var hf = ST.FOOD[t.hanging];
        A.piece(c, t.hanging, t.crane.x + lean2 * 8, cy + hf.h, hf.w, hf.h, world.t, 0, t.gold);
      }
    }
    if (t.falling) A.piece(c, t.falling.id, t.falling.x, toScreenY(ti, t.falling.y), t.falling.w, t.falling.h, world.t, 0, t.falling.gold);
    for (var d = 0; d < t.debris.length; d++) {
      var b = t.debris[d];
      c.save();
      c.translate(b.x, toScreenY(ti, b.y) - b.h / 2);
      c.rotate(b.rot);
      A.piece(c, b.id, 0, b.h / 2, b.w, b.h, world.t);
      c.restore();
    }
    if (world.wind) drawWind(c, t, world.wind);
    if (coachOn && ti === 0 && aiming) drawCoach(c, ti, t, top);
  }

  function drawAim(c, ti, t, top) {
    var a = ST.aim(world, ti), f = ST.FOOD[t.hanging];
    var ty = toScreenY(ti, top.y + top.h), r = ST.perfectR(world, t.hanging);
    // the snap zone on top of the tower
    c.globalAlpha = 0.35;
    c.fillStyle = '#5fd35a';
    A.rr(c, a.supX - r - f.w * 0.06, ty - 5, r * 2 + f.w * 0.12, 8, 4); c.fill();
    c.globalAlpha = 1;
    var col = a.kind === 'perfect' ? '#5fd35a' : a.kind === 'off' ? '#ff6b6b' : '#ffffff';
    // a dotted drop line from the claw to the landing spot
    var cy = toScreenY(ti, ST.craneY(t)) - 40 + f.h;
    c.strokeStyle = col; c.lineWidth = 3; c.setLineDash([6, 10]); c.globalAlpha = 0.7;
    c.beginPath(); c.moveTo(t.crane.x, cy + 6); c.lineTo(a.x, ty - 12); c.stroke();
    c.setLineDash([]); c.globalAlpha = 1;
    c.globalAlpha = a.kind === 'perfect' ? 0.85 : 0.55;
    c.fillStyle = col;
    A.rr(c, a.x - f.w / 2, ty - 10, f.w, 12, 6); c.fill();
    c.lineWidth = 3; c.strokeStyle = A.INK; c.stroke();
    c.globalAlpha = 1;
  }

  function drawWind(c, t, wind) {
    c.save();
    c.globalAlpha = 0.85;
    c.fillStyle = '#fff';
    c.font = '700 30px Fredoka, sans-serif';
    c.textAlign = 'center';
    c.direction = 'ltr';
    var wob = Math.sin(world.t * 6) * 6;
    c.fillText(wind > 0 ? '💨 ➜➜' : '⬅⬅ 💨', t.x0 + wob, world.mode === 'duo' ? 140 : 46);
    c.restore();
  }

  function drawCoach(c, ti, t, top) {
    var a = ST.aim(world, ti), ty = toScreenY(ti, top.y + top.h);
    var bob = Math.sin(world.t * 6) * 6, now = a.kind === 'perfect';
    c.save();
    c.direction = 'rtl';
    c.font = '700 28px Fredoka, sans-serif';
    c.textAlign = 'center';
    var msg = now ? 'الآن! اضغط مسافة أو انقر 👇' : 'انتظر حتى يصير الظل أخضر';
    var w = c.measureText(msg).width + 40, x = Kit.clamp(t.x0 - 330, w / 2 + 10, W - w / 2 - 10), y = ty - 40 + bob;
    c.fillStyle = now ? '#5fd35a' : '#fff';
    A.rr(c, x - w / 2, y - 34, w, 50, 25); c.fill();
    c.lineWidth = 4; c.strokeStyle = A.INK; c.stroke();
    c.fillStyle = A.INK;
    c.fillText(msg, x, y);
    c.restore();
  }

  function drawPopups(c) {
    c.save();
    c.direction = 'rtl';
    c.textAlign = 'center';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i], s = 1 + (1 - p.life) * 0.2;
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + Math.round(p.size * s) + 'px Fredoka, sans-serif';
      c.lineWidth = 7; c.strokeStyle = A.INK; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  function outlined(c, text, x, y) { c.strokeText(text, x, y); c.fillText(text, x, y); }
  function drawHud(c) {
    c.save();
    c.direction = 'rtl';
    c.lineWidth = 6; c.strokeStyle = A.INK; c.lineJoin = 'round';
    if (world.mode === 'duo') {
      for (var i = 0; i < 2; i++) {
        var t = world.towers[i], x = i === 0 ? 84 : W / 2 + 24;
        c.textAlign = 'left'; c.font = '700 24px Fredoka, sans-serif'; c.fillStyle = '#fff';
        outlined(c, i === 0 ? 'اللاعب 1 (S)' : 'اللاعب 2 (↓)', x, 40);
        hearts(c, t, x, 76);
        progress(c, x, 92, Math.min(ST.DUO_TARGET, ST.stacked(t)), ST.DUO_TARGET);
      }
      c.restore();
      return;
    }
    var t0 = world.towers[0];
    c.textAlign = 'left'; c.font = '700 26px Fredoka, sans-serif'; c.fillStyle = '#fff';
    outlined(c, world.mode === 'endless' ? '🚀 إلى القمر' : 'المرحلة ' + LTR(world.level), 84, 40);
    hearts(c, t0, 84, 78);
    // score and combo, top right
    c.textAlign = 'right'; c.font = '700 32px Fredoka, sans-serif'; c.fillStyle = '#fff';
    outlined(c, '⭐ ' + LTR(Kit.fmt(t0.score)), W - 80, 48);
    if (t0.combo >= 2) {
      c.font = '700 26px Fredoka, sans-serif'; c.fillStyle = '#ffd23f';
      outlined(c, 'سلسلة ' + LTR('×' + Math.min(5, t0.combo)), W - 80, 84);
    }
    if (world.mode === 'endless') plaque(c, t0);
    else ticket(c, t0);
    c.restore();
  }
  function hearts(c, t, x, y) {
    var s = '';
    for (var h = 0; h < t.maxHearts; h++) s += h < t.hearts ? '❤' : '🤍';
    c.font = '700 28px Fredoka, sans-serif'; c.fillStyle = '#ff4f6d'; c.textAlign = 'left';
    c.fillText(s, x, y);
  }
  function progress(c, x, y, n, target) {
    var bw = 220;
    c.fillStyle = '#3a2216aa'; A.rr(c, x, y, bw, 22, 11); c.fill();
    var fw = Math.max(16, (bw - 6) * n / target); // fills from the right, like Arabic reading
    c.fillStyle = '#5fd35a'; A.rr(c, x + bw - 3 - fw, y + 3, fw, 16, 8); c.fill();
    c.font = '700 18px Fredoka, sans-serif'; c.fillStyle = '#fff'; c.textAlign = 'center';
    c.fillText('🥪 ' + LTR(n + ' / ' + target), x + bw / 2, y + 18);
  }
  // To the Moon: the height and the best, pinned to the counter.
  function plaque(c, t) {
    var h = ST.stacked(t), w = 330, x = W / 2 - w / 2, y = H - 70;
    c.fillStyle = '#fffdf3'; A.rr(c, x, y, w, 56, 14); c.fill();
    c.lineWidth = 4; c.strokeStyle = A.INK; c.stroke();
    c.textAlign = 'center'; c.font = '700 28px Fredoka, sans-serif'; c.fillStyle = A.INK;
    c.fillText('🥪 ' + LTR(h) + '   🏆 ' + LTR(Math.max(save.best, 0)), W / 2, y + 38);
    if (save.best > 0 && h > save.best) { c.fillStyle = '#5fd35a'; c.font = '700 18px Fredoka, sans-serif'; c.fillText('رقم قياسي!', W / 2, y - 8); }
  }
  // The order ticket, pinned to the counter: one slot per piece of this sandwich, filled as
  // they land (right to left).
  function ticket(c, t) {
    var size = t.size, slot = Math.min(46, 420 / Math.max(1, size)), w = 118 + slot * size, x = W / 2 - w / 2, y = H - 76;
    c.fillStyle = '#fffdf3'; A.rr(c, x, y, w, 64, 14); c.fill();
    c.lineWidth = 4; c.strokeStyle = A.INK; c.stroke();
    var orders = world.info.orders.length, served = Math.min(orders, t.served + (t.bun ? 1 : 0));
    c.font = '700 22px Fredoka, sans-serif'; c.fillStyle = A.INK; c.textAlign = 'center';
    c.fillText('🍽 ' + LTR(Math.min(orders, t.served + 1) + '/' + orders), x + w - 52, y + 30);
    for (var o = 0; o < orders; o++) {
      c.fillStyle = o < served ? '#5fd35a' : '#e9dcc4';
      c.beginPath(); c.arc(x + w - 76 + o * 24, y + 48, 7, 0, 7); c.fill();
    }
    var stacked = ST.stacked(t), list = [];
    for (var k = 1; k <= stacked; k++) list.push(t.pieces[k].id);
    if (t.falling) list.push(t.falling.id);
    var cur = list.length;
    if (t.hanging) list.push(t.hanging);
    for (var q = 0; list.length < size && q < t.queue.length; q++) list.push(t.queue[q]);
    for (var s = 0; s < size; s++) {
      var sx = x + w - 112 - slot * (s + 0.5), id = list[s];
      if (s === cur && t.hanging) { c.fillStyle = '#ffd23f'; A.rr(c, sx - slot / 2 + 2, y + 8, slot - 4, 48, 10); c.fill(); }
      c.globalAlpha = s < cur ? 1 : s === cur ? 1 : 0.4;
      if (id) A.icon(c, id, sx, y + 32, slot - 8, world.t);
      c.globalAlpha = 1;
      if (s < cur) { c.fillStyle = '#5fd35a'; c.font = '700 16px Fredoka, sans-serif'; c.fillText('✓', sx, y + 58); }
    }
  }

  // The title: a wobbly demo tower with the claw sliding over it and a hungry eater.
  var DEMO = ['plate', 'bread', 'lettuce', 'cheese', 'tomato', 'cat', 'ham', 'egg', 'bun'];
  function drawTitle(c) {
    titleT += 1 / 60;
    A.sky(c, 0, W, H, 0);
    A.scenery(c, 0, W, H, GROUND, 0, titleT);
    A.eater(c, save.eater, 210, GROUND - 150, 0.5, 0.25 + Math.abs(Math.sin(titleT * 2)) * 0.35, 1, 0);
    var y = GROUND, sway = Math.sin(titleT * 2) * 6;
    for (var i = 0; i < DEMO.length; i++) {
      var id = DEMO[i], f = id === 'plate' ? { w: ST.PLATE_W, h: 26 } : ST.FOOD[id];
      A.piece(c, id, 1040 + sway * i / 8 + (i % 2 ? 6 : -4), y, f.w * 0.8, f.h * 0.8, titleT);
      y -= f.h * 0.8;
    }
  }

  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });

  window.__game = {
    get state() {
      var t = world ? world.towers[0] : null;
      return {
        screen: screen, t: world ? world.t : 0, x: t ? t.crane.x : 0, drops: t ? t.drops : 0, height: t ? ST.stacked(t) : 0,
        mode: world ? world.mode : null, level: world ? world.level : 0, hearts: t ? t.hearts : 0, score: t ? t.score : 0,
        phase: world ? world.phase : null, perfects: t ? t.perfects : 0, combo: t ? t.combo : 0, coach: coachOn,
        served: t ? t.served : 0, size: t ? t.size : 0, hanging: t ? t.hanging : null, misses: t ? t.misses : 0,
        aim: t && t.hanging ? ST.aim(world, 0).kind : null, banner: bannerEl.hidden ? '' : bannerEl.textContent
      };
    },
    world: function () { return world; },
    point: function (x, y) { return { x: view.left + x * view.scale, y: view.top + y * view.scale }; },
    save: function () { return JSON.parse(JSON.stringify(save)); },
    // Test helper: move the claw so the next drop of tower i lands at offset dx from the top.
    aimAt: function (dx, i) {
      if (!world) return null;
      var t = world.towers[i || 0];
      for (var n = 0; n < 4; n++) { var a = ST.aim(world, i || 0); t.crane.x += (a.supX + (dx || 0)) - a.x; }
      return ST.aim(world, i || 0);
    }
  };
  setScreen('title');
  Kit.ready();
})();

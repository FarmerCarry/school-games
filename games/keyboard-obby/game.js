/* مغامرة الكيبورد — the screens, the keys, sound, the coach, saves and statistics around the
 * rules (engine.js) and the drawing (art.js). Kit.dda sets how long each course is, how much time
 * the par and gold times allow and how fast the race lava rolls. Escape pauses (every letter is a
 * game key here, so P, R and M are not shortcuts while running). */
(function () {
  'use strict';
  var Kit = window.Kit, KO = window.KO, A = KO.art, J = Kit.juice;
  var W = KO.W, H = KO.H, PER = KO.PER, N = KO.COUNT, FONT = 'Fredoka, sans-serif';
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }
  function secs(v) { return LTR((Math.round(v * 10) / 10).toFixed(1)); }

  var canvas = $('scene');
  var dirty = true;
  var view = Kit.fit(canvas, W, H, { alpha: false, maxDpr: 1.5, onResize: function () { dirty = true; } });
  var ctx = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton({ key: false });   // M is a letter to type here

  /* ------------------------------------------------------------ saves */
  var store = Kit.store('keyboard-obby');
  var saveStatus = Kit.saveStatus({ retry: persist });
  var save = KO.loadSave(store.get('save', null));
  var fresh = Kit.period.isFresh(store.get('lastTs', 0));
  function persist() {
    if (store.set('save', save) === false) { saveStatus.failed(); return false; }
    store.set('lastTs', Math.max(Date.now(), Kit.period.start || 0));
    saveStatus.saved();
    return true;
  }
  var dda = Kit.dda('keyboard-obby', { id: 'main', start: 0.2, target: 0.75 });

  /* ------------------------------------------------------------ state */
  var screen = 'title', idx = 0, rush = false, run = null, demo = null, roundOpen = false, settled = null;
  var clock = 0, cardT = 0, endT = 0, camX = 0, coach = 0, coachT = 0, flash = null, pops = [], newBest = false;
  function idOf(i) { return 'w' + (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function nameOf(i) { return KO.WORLDS[Math.floor(i / PER)].levels[i % PER].name; }
  function theme() { return A.THEMES[rush ? 5 : Math.floor(idx / PER)]; }
  function nextLevel() {
    if (fresh) return 0;
    var open = KO.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  function say(t) { $('live').textContent = t; }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', skins: 'scrSkins', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    document.body.dataset.screen = s;
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'skins') paintSkins();
    if (s === 'play') { Kit.keys.reset(); if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
    dirty = true;
  }
  function paintTitle() {
    var n = nextLevel();
    $('playLabel').textContent = 'المرحلة ' + LTR((Math.floor(n / PER) + 1) + '-' + (n % PER + 1)) + ' · \u2068' + nameOf(n) + '\u2069';
    $('titleStars').textContent = LTR(KO.totalStars(save) + '⭐');
    $('titleCoins').textContent = LTR(save.coins + '🪙');
    $('skinsNew').hidden = !KO.SKINS.some(function (k) { return k.need > 0 && k.need > (+store.get('skinsSeen', 0) || 0) && k.need <= save.coins; });
    $('btnRush').hidden = !KO.rushOpen(save);
    $('rushBest').textContent = LTR(save.rush);
    $('btnLegend').textContent = save.legend === 'en' ? 'F / ب' : 'ب / F';
    $('btnLegend').setAttribute('aria-pressed', String(save.legend === 'en'));
    demo = KO.create(n, 0.3, 11);
  }
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function paintMap() {
    $('mapStars').textContent = LTR(KO.totalStars(save) + '/' + N * 3 + '⭐');
    var box = $('worlds'), open = KO.unlocked(save), next = nextLevel();
    box.textContent = '';
    KO.WORLDS.forEach(function (wd, wi) {
      var sec = el('section', 'world');
      sec.style.setProperty('--wc', wd.color);
      sec.appendChild(el('h3', '', (wi + 1) + ' · ' + wd.name));
      var row = el('div', 'lvls');
      wd.levels.forEach(function (lv, li) {
        var i = wi * PER + li, b = el('button', 'lvl' + (i === next ? ' next' : '') + (li === PER - 1 ? ' race' : ''));
        b.type = 'button';
        b.dataset.level = i;
        b.disabled = i > open;
        b.appendChild(el('b', '', i > open ? '🔒' : li === PER - 1 ? '🔥' : lv.name));
        var st = el('span', 'st', '★★★');
        st.dataset.n = save.stars[i];
        b.appendChild(st);
        if (save.best[i]) b.appendChild(el('small', '', secs(save.best[i]) + 'ث'));
        b.setAttribute('aria-label', (wi + 1) + '-' + (li + 1) + ' ' + lv.name + (i > open ? ' (مقفلة)' : ' · ' + save.stars[i] + ' من 3 نجوم'));
        row.appendChild(b);
      });
      sec.appendChild(row);
      box.appendChild(sec);
    });
    $('mapRush').hidden = !KO.rushOpen(save);
  }
  function paintSkins() {
    $('skinsCoins').textContent = LTR(save.coins + '🪙');
    var box = $('skins');
    box.textContent = '';
    KO.SKINS.forEach(function (k) {
      var open = save.coins >= k.need, b = el('button', 'skin' + (save.skin === k.id ? ' on' : ''));
      b.type = 'button';
      b.dataset.skin = k.id;
      b.disabled = !open;
      var cv = el('canvas');
      cv.width = 80; cv.height = 80;
      var c = cv.getContext('2d');
      A.hero(c, { x: 40, y: 66, skin: k.id, mode: 'idle', t: 0 });
      if (!open) { c.globalCompositeOperation = 'source-atop'; c.fillStyle = '#2a2350'; c.fillRect(0, 0, 80, 80); }
      b.appendChild(cv);
      b.appendChild(el('span', '', open ? (save.skin === k.id ? '✓' : '') : '🔒 ' + LTR(k.need + '🪙')));
      b.setAttribute('aria-pressed', String(save.skin === k.id));
      b.setAttribute('aria-label', 'لون ' + k.id + (open ? '' : ' (يحتاج ' + k.need + ' عملة)'));
      box.appendChild(b);
    });
    store.set('skinsSeen', save.coins);
  }

  /* ------------------------------------------------------------ a course */
  function start(i) {
    closeRound();
    rush = false;
    idx = Kit.clamp(i | 0, 0, N - 1);
    run = KO.create(idx, dda.level, 1 + Math.floor(Math.random() * 1e9));
    begin(idOf(idx));
    coach = !save.coach && idx === 0 ? 1 : 0;
    coachT = 0;
    if (coach) Kit.stats.tutorial('start');
    var K = KO.keysOf(idx);
    say('المرحلة ' + (Math.floor(idx / PER) + 1) + '-' + (idx % PER + 1) + ': ' + nameOf(idx) + (K.race ? '. سباق! الحمم خلفك.' : '') + ' اضغط الزر المضيء.');
  }
  function startRush() {
    closeRound();
    rush = true;
    run = KO.createRush(KO.rushPool(save), dda.level, 1 + Math.floor(Math.random() * 1e9));
    begin('rush');
    coach = 0;
    say('سباق الحمم: اضغط الأزرار بسرعة قبل أن تمسك بك الحمم!');
  }
  function begin(roundId) {
    settled = null; endT = 0; camX = 0; flash = null; pops = []; newBest = false;
    fx.clear(); shake.update(99);
    roundOpen = true;
    Kit.track.tier(dda.tier);
    Kit.stats.round(roundId);
    setScreen('play');
    handle(run.ev);   // the first key is armed already
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle() {
    if (!roundOpen) return;
    roundOpen = false;
    var r = run, out;
    if (rush) {
      Kit.stats.end('end', r.passed);
      dda.result(Kit.clamp(r.passed / 40, 0, 1));
      out = KO.recordRush(save, r.passed, r.coins);
      settled = { rush: true, score: r.passed, coins: r.coins, wrong: r.wrong, news: out };
    } else if (r.caught) {
      Kit.stats.end('lose', r.passed);
      dda.result(0.1);
      settled = { caught: true, score: r.passed, coins: r.coins, wrong: r.wrong, news: { skin: null, opened: -1 } };
      save.coins += r.coins;
    } else {
      var stars = KO.stars(r);
      Kit.stats.end('win', stars);
      dda.result(stars === 3 ? 1 : stars === 2 ? 0.7 : 0.4);
      out = KO.record(save, idx, { stars: stars, time: r.t, coins: r.coins });
      newBest = out.newBest;
      settled = { stars: stars, time: r.t, par: r.par, gold: r.gold, coins: r.coins, wrong: r.wrong, news: out };
      if (coach) { coach = 0; save.coach = true; Kit.stats.tutorial('done'); }
    }
    fresh = false;
    persist();
    endT = 1.4;
  }
  function showResult() {
    var r = settled, i, stars = $('resStars').children;
    cardT = 0;
    $('resNext').hidden = !!(r.rush || r.caught || idx >= N - 1);
    $('resStars').hidden = !!(r.rush || r.caught);
    if (r.rush) {
      $('resTitle').textContent = r.news.newBest ? 'رقم قياسي جديد! 🔥' : 'سباق الحمم 🔥';
      $('resSub').textContent = 'عبرت ' + r.score + ' عقبة قبل أن تمسك بك الحمم.';
      $('resTimeLabel').textContent = 'عقبات';
      $('resTime').textContent = LTR(r.score);
      $('resBest').textContent = LTR(save.rush);
    } else if (r.caught) {
      $('resTitle').textContent = 'الحمم أمسكت بك! 🌋';
      $('resSub').textContent = 'اضغط الأزرار أبكر ليجري زرّور بلا توقف. حاول مرة أخرى!';
      $('resTimeLabel').textContent = 'عقبات';
      $('resTime').textContent = LTR(r.score);
      $('resBest').textContent = save.best[idx] ? secs(save.best[idx]) : '-';
    } else {
      $('resTitle').textContent = r.news.newBest ? 'رقم قياسي جديد! ⏱' : r.stars === 3 ? 'سريع جدًّا! 🏆' : 'وصلت! 🎉';
      $('resSub').textContent = LTR((Math.floor(idx / PER) + 1) + '-' + (idx % PER + 1)) + ' · \u2068' + nameOf(idx) + '\u2069 · ⭐⭐ ' + LTR('≤' + r.par.toFixed(1)) + 'ث · ⭐⭐⭐ ' + LTR('≤' + r.gold.toFixed(1)) + 'ث';
      for (i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
      $('resTimeLabel').textContent = 'الوقت';
      $('resTime').textContent = secs(r.time);
      $('resBest').textContent = secs(save.best[idx]);
    }
    $('resWrong').textContent = LTR(r.wrong);
    $('resCoins').textContent = LTR('+' + r.coins);
    var news = '';
    if (r.news.skin) news = 'لون جديد لزرّور! 🎨';
    else if (!r.rush && !r.caught && r.news.opened === PER && KO.rushOpen(save)) news = 'فُتح سباق الحمم! 🔥 جرّبه من القائمة.';
    else if (r.news.opened > 0 && r.news.opened % PER === 0) news = 'عالم جديد: ' + KO.WORLDS[r.news.opened / PER].name + '! 🗺';
    $('resNews').hidden = !news;
    $('resNews').textContent = news;
    setScreen('result');
    say($('resTitle').textContent + ' ' + $('resSub').textContent);
    if (J && r.stars) for (var s = 1; s <= r.stars; s++) J.star(s);
  }

  function pause() { if (screen === 'play' && run && !run.done) { Kit.keys.reset(); setScreen('pause'); } }
  function resume() { if (screen === 'pause') setScreen('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); } });
  window.addEventListener('pagehide', pause);

  /* ------------------------------------------------------------ keys */
  document.addEventListener('keydown', function (e) {
    if (!Kit.isGameKeyEvent(e)) return;
    var c = e.code;
    if (c === 'Escape') {
      if (screen === 'play') pause();
      else if (screen === 'pause') resume();
      else if (screen === 'map' || screen === 'skins') setScreen('title');
      else if (screen === 'result') setScreen('map');
      return;
    }
    if (screen === 'play') {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (KO.KEY[c] || c === 'NumpadEnter') e.preventDefault();
      if (e.repeat || !run || run.done) return;
      Kit.stats.act();
      var res = KO.press(run, c);
      if (res !== 'idle') handle(run.ev);
      run.ev = [];
      return;
    }
    if (e.repeat || (e.target && e.target.closest && e.target.closest('button'))) return;
    var go = c === 'Enter' || c === 'NumpadEnter' || c === 'Space';
    if (screen === 'title' && go) { e.preventDefault(); start(nextLevel()); }
    else if (screen === 'pause' && go) { e.preventDefault(); resume(); }
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') again();
      else if (go && !$('resNext').hidden) { e.preventDefault(); start(idx + 1); }
      else if (go) { e.preventDefault(); again(); }
    }
  });
  function again() { if (settled && settled.rush) startRush(); else start(idx); }
  function on(id, fn) { $(id).addEventListener('click', fn); }
  on('btnPlay', function () { start(nextLevel()); });
  on('btnRush', function () { if (J) J.select(); startRush(); });
  on('mapRush', function () { if (J) J.select(); startRush(); });
  on('btnMap', function () { if (J) J.tap(); setScreen('map'); });
  on('btnSkins', function () { if (J) J.tap(); setScreen('skins'); });
  on('btnLegend', function () { save.legend = save.legend === 'en' ? 'ar' : 'en'; persist(); if (J) J.toggle(save.legend === 'en'); paintTitle(); dirty = true; });
  on('mapBack', function () { if (J) J.back(); setScreen('title'); });
  on('skinsBack', function () { if (J) J.back(); setScreen('title'); });
  on('btnPause', pause);
  on('btnResume', resume);
  on('btnRestart', function () { if (rush) startRush(); else start(idx); });
  on('btnHome', function () { closeRound(); run = null; setScreen('map'); });
  on('resAgain', again);
  on('resNext', function () { start(idx + 1); });
  on('resMap', function () { run = null; setScreen('map'); });
  $('worlds').addEventListener('click', function (e) {
    var b = e.target.closest('[data-level]');
    if (b && !b.disabled) { if (J) J.select(); start(Number(b.dataset.level)); }
  });
  $('skins').addEventListener('click', function (e) {
    var b = e.target.closest('[data-skin]');
    if (!b || b.disabled) return;
    save.skin = b.dataset.skin; persist();
    if (J) J.pop(0.6);
    paintSkins();
  });

  /* ------------------------------------------------------------ events → sound and sparkle */
  function heroScreen() { return { x: run.x - camX, y: heroY(run) }; }
  function heroY(r) {
    if (r.mode === 'move') { var o = r.obs[r.next]; return A.gy(o.h0) - KO.moveY(r); }
    return A.gy(r.h);
  }
  function pop(text, x, y, color) { pops.push({ text: text, x: x, y: y, t: 1, color: color || '#ffffff' }); }
  function handle(evs) {
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i], h = heroScreen();
      switch (e.t) {
        case 'arm': Kit.track.cue(); break;
        case 'go': if (J) J.whoosh(0.6); break;
        case 'ok':
          Kit.track.hit();
          flash = { code: e.key, color: '#7ee05a', a: 1 };
          if (J) J.streak(Math.min(8, run.combo + 1));
          if (coach === 1) { coach = 2; coachT = 0; }
          break;
        case 'wrong':
          Kit.track.miss();
          flash = { code: e.key, color: '#ff5c5c', a: 1 };
          if (J) J.error();
          shake.add(4);
          var k = KO.KEY[e.key], L = k ? A.labels(k, save.legend) : null;
          if (L) pop('✗ ' + L.big, h.x, h.y - 90, '#ff8a8a');
          break;
        case 'move': if (J) { if (e.kind === 'pad') J.jump(1); else if (e.kind === 'zip' || e.kind === 'bar') J.whoosh(0.7); else J.jump(0.5); } break;
        case 'land':
          if (J) J.land(0.4);
          if (e.flow) {
            if (J) J.coin(Math.min(5, 1 + (e.combo % 5)));
            fx.burst(h.x, h.y - 30, { count: 8, speed: 160, colors: ['#ffd43b', '#fff3b0'], gravity: 300, life: 0.5 });
            pop('+1 🪙' + (e.combo >= 3 ? '  ×' + e.combo : ''), h.x, h.y - 80, '#ffd43b');
          }
          break;
        case 'wait': if (J) J.tap(); break;
        case 'finish':
          if (J) J.levelUp();
          fx.burst(h.x, h.y - 40, { count: 50, speed: 380, colors: ['#ffd43b', '#ff6fae', '#5bc0ff', '#7ee05a'], gravity: 420, life: 1.2 });
          settle();
          break;
        case 'caught':
          if (J) J.fail();
          shake.add(14);
          fx.burst(h.x, h.y - 20, { count: 40, speed: 320, colors: ['#ff4d2e', '#ffd04a', '#8a1a0a'], gravity: 500, life: 0.9 });
          settle();
          break;
      }
    }
  }

  /* ------------------------------------------------------------ the loop */
  function update(dt) {
    clock += dt;
    fx.update(dt); shake.update(dt);
    if (flash && (flash.a -= dt * 2.5) <= 0) flash = null;
    for (var i = pops.length - 1; i >= 0; i--) { pops[i].t -= dt; pops[i].y -= 40 * dt; if (pops[i].t <= 0) pops.splice(i, 1); }
    if (screen === 'result') cardT += dt;
    if (screen !== 'play' || !run) { Kit.keys.endFrame(); return; }
    if (run.done) {
      Kit.stats.busy();
      endT -= dt;
      if (endT <= 0 && settled) showResult();
      Kit.keys.endFrame();
      return;
    }
    if (coach) { Kit.stats.busy(); coachT += dt; if (coach === 2 && coachT > 5) coach = 3; }
    handle(KO.step(run, dt));
    var want = Math.max(0, run.x - A.HX);
    camX += (want - camX) * Math.min(1, dt * 8);
    Kit.keys.endFrame();
  }

  /* ------------------------------------------------------------ drawing */
  var MOVING = { title: 1, play: 1 };
  function render() {
    if (!MOVING[screen] && !dirty) return;
    dirty = false;
    var r = screen === 'title' || screen === 'map' || screen === 'skins' ? demo : run;
    if (!r) { demo = demo || KO.create(nextLevel(), 0.3, 11); r = demo; }
    var th = r === demo ? A.THEMES[Math.floor(nextLevel() / PER)] : theme(), c = ctx, cx = r === demo ? 0 : camX;
    c.save();
    c.translate(shake.x, shake.y);
    A.background(c, th, cx, clock);
    var target = r === demo ? null : KO.target(r);
    A.course(c, r, th, cx, { t: clock, legend: save.legend, target: target });
    if (r !== demo && !rush && save.best[idx] && !r.done) {
      var gx = ghostX(r);
      if (gx != null) A.ghost(c, gx - cx, A.gy(heightAt(r, gx)), clock);
    }
    var hy = r === demo ? A.gy(0) : heroY(r);
    var o = r.obs[r.next];
    A.hero(c, { x: r.x - cx, y: hy, skin: save.skin, mode: r === demo ? 'idle' : r.done && !r.caught ? 'done' : r.caught ? 'caught' : r.mode === 'ready' ? 'wait' : r.mode,
      t: clock, kind: o ? o.kind : '', p: o && r.mode === 'move' ? Math.min(1, r.moveT / o.dur) : 0 });
    if (r.S.race && r !== demo) A.wave(c, th, r.lava - cx, clock);
    fx.draw(c);
    c.restore();
    if (r === demo) return;
    drawPops(c);
    if (screen === 'play' || screen === 'pause') drawHud(c, r, target);
  }
  function heightAt(r, x) {
    for (var i = 0; i < r.obs.length; i++) {
      var o = r.obs[i];
      if (x < o.edge) return o.h0;
      if (x < o.land) return o.h0 + (o.h1 - o.h0) * (x - o.edge) / (o.land - o.edge);
    }
    return r.obs.length ? r.obs[r.obs.length - 1].h1 : 0;
  }
  // where your best time would be now: the same course at an even pace
  function ghostX(r) {
    if (!r.started) return null;
    var end = r.obs[r.obs.length - 1].land, pace = (end - r.x0) / save.best[idx];
    return Math.min(end, r.x0 + pace * r.t);
  }
  function pill(c, x, y, text, bg, fg, size, align) {
    c.font = '700 ' + size + 'px ' + FONT;
    var tw = c.measureText(text).width, ww = tw + size * 1.2, hh = size * 1.7;
    var x0 = align === 'left' ? x : align === 'right' ? x - ww : x - ww / 2;
    c.fillStyle = bg; A.rr(c, x0, y - hh / 2, ww, hh, hh / 2); c.fill();
    c.fillStyle = fg; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x0 + ww / 2, y + 1);
    return ww;
  }
  function drawHud(c, r, target) {
    // time (or obstacles in Lava Rush), coins and the combo
    if (rush) pill(c, W - 90, 36, '🔥 ' + LTR(r.passed) + '  ·  الأفضل ' + LTR(save.rush), '#1c1a3add', '#ffffff', 24, 'right');
    else {
      var t = r.t, col = t <= r.gold ? '#7ee05a' : t <= r.par ? '#ffd43b' : '#ffffff';
      pill(c, W - 90, 36, '⏱ ' + secs(t), '#1c1a3add', col, 26, 'right');
      pill(c, W - 90, 84, '⭐⭐⭐ ' + LTR('≤' + r.gold.toFixed(1)) + '   ⭐⭐ ' + LTR('≤' + r.par.toFixed(1)), '#1c1a3aaa', '#ffffff', 16, 'right');
    }
    var x = 90;
    x += pill(c, x, 36, '🪙 ' + LTR(r.coins), '#1c1a3add', '#ffd43b', 22, 'left') + 8;
    if (r.combo >= 2) pill(c, x, 36, '⚡ ×' + LTR(r.combo), '#ff6fae', '#ffffff', 22, 'left');
    // progress along the course
    if (!rush) {
      var n = r.obs.length, bx = 360, bw = W - 720, done = r.passed / n;
      c.fillStyle = '#1c1a3a88'; A.rr(c, bx, 20, bw, 14, 7); c.fill();
      c.fillStyle = '#7ee05a'; A.rr(c, bx, 20, Math.max(14, bw * done), 14, 7); c.fill();
      c.font = '700 20px ' + FONT; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🏁', bx + bw + 16, 26);
      if (save.best[idx] && r.started) { var g = Math.min(1, r.t / save.best[idx]); c.fillStyle = '#ffffffcc'; c.beginPath(); c.arc(bx + bw * g, 27, 6, 0, Math.PI * 2); c.fill(); }
    }
    if (r.S.race && r.started) {
      var gap = r.x - r.lava;
      if (gap < 360) pill(c, W / 2, 70, '🌋 الحمم قريبة! أسرع!', gap < 180 ? '#ff4d2eee' : '#ff8a3dcc', '#ffffff', 22);
    }
    // the small keyboard: where the key is, and which finger presses it
    var help = KO.helpLevel(r) + (coach === 1 ? 1 : 0), u = 30, bx2 = (W - 15 * u) / 2, by = H - 5 * u - 14;
    A.board(c, bx2, by, u, { want: target ? target.key : null, pool: r.S.pool.concat(r.S.fresh), help: help, legend: save.legend, t: clock, flash: flash });
    if (target && help >= 1) {
      var k = KO.KEY[target.key], fname = k && k.finger >= 0 ? KO.FINGERS[k.finger] : '';
      if (fname) pill(c, W / 2, by - 30, '☝ ' + fname + (k.bump ? ' · تحسّ النتوء الصغير' : ''), A.FINGER_COLORS[k.finger], '#1c1a3a', 20);
    }
    // the coach
    var line = coach === 1 ? 'اضغط الزر المضيء على لوحة مفاتيحك!' : coach === 2 ? 'اضغط الزر التالي قبل أن يصل زرّور إلى الحافة ليجري بلا توقف ⚡' : '';
    if (!line && r.mode === 'ready' && !coach) line = 'اضغط الزر المضيء لتنطلق!';
    if (line) pill(c, W / 2, 130, line, '#ffffffee', '#1c1a3a', 24);
  }
  function drawPops(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '700 24px ' + FONT; c.lineWidth = 6; c.strokeStyle = '#1c1a3a';
    for (var i = 0; i < pops.length; i++) {
      var p = pops[i];
      c.globalAlpha = Math.min(1, p.t * 2);
      c.strokeText(p.text, p.x, p.y); c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }
  canvas.addEventListener('contextrestored', function () { dirty = true; });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { dirty = true; });

  /* ------------------------------------------------------------ test and debug hook */
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  window.__game = {
    get state() {
      var r = run, tg = r && screen === 'play' ? KO.target(r) : null;
      return {
        screen: screen, level: idx, rush: rush, id: r ? (rush ? 'rush' : 'w' + (Math.floor(idx / PER) + 1) + 'l' + (idx % PER + 1)) : '',
        time: r ? Math.round(r.t * 1000) / 1000 : 0, hops: r ? r.hits : 0, next: r ? r.next : 0, started: !!(r && r.started),
        hero: r ? { x: r1(r.x), mode: r.mode } : null, jelly: r ? r1(r.lava) : 0, mode: r ? r.mode : '',
        target: tg ? tg.key : '', count: r ? r.obs.length : 0, wrong: r ? r.wrong : 0, passed: r ? r.passed : 0,
        done: !!(r && r.done), caught: !!(r && r.caught), stars: settled && settled.stars || 0, coins: r ? r.coins : 0, combo: r ? r.combo : 0,
        par: r ? r.par : 0, gold: r ? r.gold : 0, help: r ? KO.helpLevel(r) : 0, coach: coach, race: !!(r && r.S.race), tier: dda.tier
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    run: function () { return run; },
    start: function (i) { start(i); },
    rush: function () { startRush(); }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();

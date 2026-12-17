/* مغامرة الكيبورد — screens, the real keys, hops, the finger helper, the coach, sound, saves
 * and statistics around the pure rules (engine.js) and the drawing (art.js). Kit.dda sets
 * the path length and the speed of the race wave at every level start. */
(function () {
  'use strict';
  var Kit = window.Kit, KO = window.KO, A = KO.art, J = Kit.juice;
  var W = KO.W, H = KO.H, PER = KO.PER, HOP_T = 0.22;
  var $ = function (id) { return document.getElementById(id); };
  function LTR(v) { return '\u2066' + v + '\u2069'; }

  var canvas = $('scene');
  var board = null, boardFor = '';
  var view = Kit.fit(canvas, W, H, { maxDpr: 1.5, onResize: function () { board = null; } });
  var ctx = view.ctx;
  var fx = Kit.particles(), shake = Kit.shake({ decay: 4 });
  Kit.muteButton();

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
  var screen = 'title', idx = 0, run = null, roundOpen = false, celebrate = 0, cardT = 0, settled = null, coach = 0;
  var hero = { from: null, to: 'Space', t: 1, sq: 0, mood: '', moodT: 0, x: 0, y: 0 };
  var flashes = [], popups = [], clock = 0, demo = null;

  function levelName(i) { return '\u2067' + KO.WORLDS[Math.floor(i / PER)].levels[i % PER].name + '\u2069'; }
  function shortId(i) { return (Math.floor(i / PER) + 1) + '-' + (i % PER + 1); }
  function nextLevel() {
    if (fresh) return 0;
    var open = KO.unlocked(save);
    for (var i = 0; i <= open; i++) if (!save.stars[i]) return i;
    return open;
  }
  function skinColor() { for (var i = 0; i < KO.SKINS.length; i++) if (KO.SKINS[i].id === save.skin) return KO.SKINS[i].color; return '#ff6fae'; }

  /* ------------------------------------------------------------ screens */
  var SCREENS = { title: 'scrTitle', map: 'scrMap', skins: 'scrSkins', pause: 'scrPause', result: 'scrResult' };
  function setScreen(s) {
    screen = s;
    for (var k in SCREENS) $(SCREENS[k]).hidden = k !== s;
    $('btnPause').hidden = s !== 'play';
    if (s === 'title') paintTitle();
    if (s === 'map') paintMap();
    if (s === 'skins') paintSkins();
    if (s === 'play') { if (document.hasFocus()) try { canvas.focus({ preventScroll: true }); } catch (e) { canvas.focus(); } }
  }
  function paintTitle() {
    var n = nextLevel();
    $('playLabel').textContent = 'المرحلة ' + LTR(shortId(n)) + ' · ' + levelName(n);
    $('titleStars').textContent = KO.totalStars(save) + '⭐';
    $('titleCoins').textContent = save.coins + '🪙';
    $('skinsNew').hidden = !KO.SKINS.some(function (k) { return k.need > store.get('skinsSeen', 0) && k.need <= save.coins; });
    $('btnLegend').textContent = save.legend === 'en' ? 'F / ب' : 'ب / F';
  }
  function paintMap() {
    var open = KO.unlocked(save), html = '';
    $('mapStars').textContent = KO.totalStars(save) + '⭐';
    for (var w = 0; w < KO.WORLDS.length; w++) {
      html += '<div class="world"><h3><i style="background:' + KO.WORLDS[w].color + '"></i>' + KO.WORLDS[w].name + '</h3><div class="lv">';
      for (var j = 0; j < PER; j++) {
        var i = w * PER + j, st = save.stars[i];
        html += '<button type="button" class="lvl' + (i === idx ? ' cur' : '') + '" data-level="' + i + '"' + (i > open ? ' disabled' : '') + ' title="' + levelName(i) + '">' +
          '<span dir="ltr">' + (i > open ? '🔒' : shortId(i)) + '</span><small dir="ltr">' + (i > open ? '' : '★★★'.slice(0, st) + '☆☆☆'.slice(0, 3 - st)) + '</small></button>';
      }
      html += '</div></div>';
    }
    $('worlds').innerHTML = html;
  }
  function paintSkins() {
    var html = '';
    store.set('skinsSeen', save.coins);
    $('skinsCoins').textContent = save.coins + '🪙';
    KO.SKINS.forEach(function (s) {
      var open = save.coins >= s.need, bg = s.color === 'rainbow' ? 'conic-gradient(#ff5e5e,#ffd23f,#5be3a6,#5bc0ff,#9f7aea,#ff5e5e)' : s.color;
      html += '<button type="button" class="skin' + (save.skin === s.id ? ' on' : '') + '" data-skin="' + s.id + '"' + (open ? '' : ' disabled') + '>' +
        '<i style="background:' + bg + ';color:' + (s.color === 'rainbow' ? '#fff' : s.color) + '"></i><span>' + (open ? (save.skin === s.id ? '✓' : 'اختر') : '🔒 ' + LTR(s.need + '🪙')) + '</span></button>';
    });
    $('skins').innerHTML = html;
  }

  /* ------------------------------------------------------------ a level */
  function start(i) {
    closeRound();
    idx = Kit.clamp(i, 0, KO.COUNT - 1);
    run = KO.create(idx, dda.level, 1 + Math.floor(Math.random() * 1e9));
    board = null; celebrate = 0; settled = null; flashes = []; popups = []; fx.clear();
    hero = { from: null, to: 'Space', t: 1, sq: 0, mood: '', moodT: 0, x: 0, y: 0 };
    placeHero();
    coach = !save.coach && idx === 0 ? 1 : 0;
    if (coach) Kit.stats.tutorial('start');
    roundOpen = true;
    Kit.stats.round('w' + (Math.floor(idx / PER) + 1) + '-' + (idx % PER + 1));
    Kit.track.tier(dda.tier);
    Kit.keys.reset();
    setScreen('play');
    if (J) J.select();
  }
  function closeRound() { if (roundOpen) { roundOpen = false; Kit.stats.end('quit'); } }
  function settle(e) {
    if (!roundOpen) return;
    roundOpen = false;
    Kit.stats.end('win', e.stars);
    var perHop = e.time / Math.max(1, run.path.length);
    dda.result(e.wrong <= 2 && perHop < 1.6 ? 1 : e.wrong <= 6 ? 0.6 : 0.25);
    settled = { stars: e.stars, time: e.time, wrong: e.wrong, coins: e.coins, news: KO.record(save, idx, { stars: e.stars, time: Math.max(0.1, e.time), coins: e.coins }) };
    if (coach) endCoach();
    fresh = false;
    persist();
  }
  function endCoach() { coach = 0; save.coach = true; Kit.stats.tutorial('done'); persist(); }
  function showResult() {
    var r = settled;
    $('resTitle').textContent = r.stars === 3 ? 'أصابع البرق! ⚡' : r.stars === 2 ? 'وصلت! 🎉' : 'وصل زرّور! 👏';
    $('resSub').textContent = KO.WORLDS[Math.floor(idx / PER)].name + ' · ' + LTR(shortId(idx)) + ' · ' + levelName(idx);
    var stars = $('resStars').children;
    for (var i = 0; i < 3; i++) stars[i].className = i < r.stars ? 'on' : '';
    $('resTime').textContent = r.time.toFixed(1);
    $('resWrong').textContent = String(r.wrong);
    $('resCoins').textContent = '+' + r.coins;
    var news = '';
    if (r.news.skin) news = 'لون جديد لزرّور! 🎨';
    else if (r.news.opened >= 0 && r.news.opened % PER === 0) news = 'عالم جديد: ' + KO.WORLDS[r.news.opened / PER].name + '!';
    else if (r.news.newBest) news = 'أسرع من قبل! ⏱';
    $('resNews').hidden = !news;
    $('resNews').textContent = news;
    $('resNext').hidden = idx >= KO.COUNT - 1;
    $('resAgain').textContent = r.stars < 3 ? '↻ حاول بلا أخطاء' : '↻ مرة أخرى';
    cardT = 0;
    setScreen('result');
    if (J) for (var s = 1; s <= r.stars; s++) J.star(s);
  }
  function pause() { if (screen === 'play') { Kit.keys.reset(); setScreen('pause'); } }
  function resume() { if (screen === 'pause') setScreen('play'); }
  Kit.lifecycle({ pause: pause, reset: function () { Kit.keys.reset(); } });

  /* ------------------------------------------------------------ input */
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
      if (KO.KEY[c]) e.preventDefault();
      if (e.repeat || !run || run.done) return;
      if (run.next === run.path.length - 1 && (c === 'NumpadEnter')) c = 'Enter';
      KO.press(run, c);
      handleEvents();
      return;
    }
    if (e.repeat) return;
    if (screen === 'title' && (c === 'Enter' || c === 'NumpadEnter' || c === 'Space')) { e.preventDefault(); start(nextLevel()); }
    else if (screen === 'pause' && (c === 'Space' || c === 'Enter')) { e.preventDefault(); resume(); }
    else if (screen === 'result' && cardT > 0.6) {
      if (c === 'KeyR') start(idx);
      else if ((c === 'Enter' || c === 'NumpadEnter') && !$('resNext').hidden) { e.preventDefault(); start(idx + 1); }
    }
  });
  $('btnPlay').addEventListener('click', function () { start(nextLevel()); });
  $('btnMap').addEventListener('click', function () { if (J) J.tap(); setScreen('map'); });
  $('btnSkins').addEventListener('click', function () { if (J) J.tap(); setScreen('skins'); });
  $('btnLegend').addEventListener('click', function () { save.legend = save.legend === 'en' ? 'ar' : 'en'; persist(); if (J) J.toggle(save.legend === 'en'); paintTitle(); board = null; });
  $('mapBack').addEventListener('click', function () { setScreen('title'); });
  $('skinsBack').addEventListener('click', function () { setScreen('title'); });
  $('btnPause').addEventListener('click', pause);
  $('btnResume').addEventListener('click', resume);
  $('btnRestart').addEventListener('click', function () { start(idx); });
  $('btnHome').addEventListener('click', function () { closeRound(); setScreen('map'); });
  $('resAgain').addEventListener('click', function () { start(idx); });
  $('resNext').addEventListener('click', function () { start(idx + 1); });
  $('resMap').addEventListener('click', function () { setScreen('map'); });
  $('worlds').addEventListener('click', function (e) {
    var b = e.target.closest('[data-level]');
    if (b && !b.disabled) start(Number(b.dataset.level));
  });
  $('skins').addEventListener('click', function (e) {
    var b = e.target.closest('[data-skin]');
    if (!b || b.disabled) return;
    save.skin = b.dataset.skin; persist();
    if (J) J.pop(0.6);
    paintSkins();
  });

  /* ------------------------------------------------------------ events → juice */
  function popup(x, y, text, color, size) {
    popups.push({ x: x, y: y, text: text, color: color || '#fff', size: size || 30, life: 1 });
    if (popups.length > 6) popups.shift();
  }
  function placeHero() {
    var p = A.keyTop(hero.to);
    hero.x = p.x; hero.y = p.y;
  }
  function handleEvents() {
    if (!run) return;
    for (var i = 0; i < run.ev.length; i++) {
      var e = run.ev[i];
      if (e.type === 'hop') {
        Kit.track.hit();
        hero.from = hero.to; hero.to = e.code; hero.t = 0; hero.mood = ''; hero.moodT = 0;
        flashes.push({ code: e.code, color: '#5be3a6', life: 0.35 });
        if (J) { if (e.coin) J.coin(run.got); else J.jump(); if (e.combo >= 3 && e.combo % 3 === 0) J.streak(e.combo); }
        var p = A.keyTop(e.code);
        if (e.coin) popup(p.x, p.y - 80, '+🪙', '#ffd23f', 30);
        if (e.combo >= 5 && e.combo % 5 === 0) popup(W / 2, 250, 'سلسلة ×' + LTR(e.combo) + ' 🔥', '#fff27a', 38);
        if (coach) endCoach();
      } else if (e.type === 'wrong') {
        Kit.track.miss();
        flashes.push({ code: e.code, color: '#ff5c5c', life: 0.45 });
        hero.mood = 'oops'; hero.moodT = 0.6;
        shake.add(3);
        if (J) J.error();
      } else if (e.type === 'slime') {
        hero.mood = 'slime'; hero.moodT = 1.2;
        shake.add(8);
        popup(W / 2, 250, 'لحقك الجيلي! 🫧', '#ff9fd8', 34);
        if (J) J.fail();
      } else if (e.type === 'done') {
        celebrate = 1.6;
        if (J) J.levelUp();
        var q = A.keyTop('Enter');
        fx.burst(q.x, q.y - 30, { count: 70, colors: ['#ffd23f', '#ff6fae', '#5be3a6', '#5bc0ff', '#fff'], speed: 460, gravity: 320, life: 1.3 });
        popup(W / 2, 240, e.stars === 3 ? 'أصابع البرق! ⚡' : 'وصلت! 🎉', '#fff27a', 48);
        settle(e);
      }
    }
    run.ev.length = 0;
  }

  /* ------------------------------------------------------------ loop */
  function update(dt) {
    cardT += dt; // game time on the result card: a held key cannot skip it, however slow the PC
    clock += dt;
    if (screen === 'title' || screen === 'map' || screen === 'skins') { stepDemo(dt); return; }
    if (screen !== 'play' || !run) return;
    KO.step(run, dt);
    handleEvents();
    if (coach || run.done) Kit.stats.busy();
    if (run.done) { celebrate -= dt; if (celebrate <= 0 && settled) showResult(); }
    stepHero(hero, dt, true);
    for (var i = flashes.length - 1; i >= 0; i--) { flashes[i].life -= dt; if (flashes[i].life <= 0) flashes.splice(i, 1); }
    for (var p = popups.length - 1; p >= 0; p--) { popups[p].life -= dt; popups[p].y -= 28 * dt; if (popups[p].life <= 0) popups.splice(p, 1); }
    fx.update(dt);
    shake.update(dt);
    Kit.keys.endFrame();
  }
  function stepHero(h, dt, loud) {
    if (h.t < 1) {
      h.t = Math.min(1, h.t + dt / HOP_T);
      var a = h.from ? A.keyTop(h.from) : A.keyTop(h.to), b = A.keyTop(h.to), e = h.t;
      h.x = a.x + (b.x - a.x) * e;
      h.y = a.y + (b.y - a.y) * e - Math.sin(e * Math.PI) * (70 + Math.hypot(b.x - a.x, b.y - a.y) * 0.12);
      h.sq = -0.25;
      if (h.t >= 1) {
        h.sq = 0.5;
        if (loud) fx.burst(b.x, b.y, { count: 8, colors: ['#fff', '#ffd6ec'], speed: 140, gravity: 260, life: 0.35 });
      }
    } else {
      var p = A.keyTop(h.to);
      h.x = p.x; h.y = p.y;
      h.sq += (0 - h.sq) * Math.min(1, dt * 14);
    }
    if (h.moodT > 0) { h.moodT -= dt; if (h.moodT <= 0) h.mood = ''; }
  }

  // The title shows زرّور hopping a home-row path by himself.
  function stepDemo(dt) {
    if (!demo) demo = { run: KO.create(5, 0.2, 9), hero: { from: null, to: 'KeyF', t: 1, sq: 0, mood: '', moodT: 0, x: 0, y: 0 }, wait: 0.5 };
    var d = demo;
    d.wait -= dt;
    if (d.wait <= 0 && d.hero.t >= 1) {
      if (d.run.done) demo = null;
      else { var c = KO.target(d.run); KO.press(d.run, c); d.run.ev.length = 0; d.hero.from = d.hero.to; d.hero.to = c; d.hero.t = 0; d.wait = 0.45; }
    }
    if (demo) stepHero(demo.hero, dt, false);
    fx.update(dt);
  }

  /* ------------------------------------------------------------ drawing */
  function boardPic(pool) {
    var k = Math.min(2, Math.max(1, canvas.width / W)), key = pool.join(',') + save.legend + k;
    if (!board || boardFor !== key) {
      board = document.createElement('canvas');
      board.width = Math.round(W * k); board.height = Math.round(H * k);
      var c = board.getContext('2d');
      c.scale(k, k);
      A.sky(c, KO.WORLDS[Math.floor(idx / PER)].color);
      A.keyboard(c, pool, save.legend);
      boardFor = key;
    }
    return board;
  }
  function render() {
    var c = ctx;
    if (screen === 'title' || screen === 'map' || screen === 'skins' || !run) {
      if (!demo) stepDemo(0);
      c.drawImage(boardPic(KO.keysOf(5).pool), 0, 0, W, H);
      var t0 = KO.target(demo.run);
      if (t0) A.glow(c, t0, Math.sin(clock * 6) * 0.5 + 0.5, '#ffd23f');
      A.hero(c, demo.hero.x, demo.hero.y, demo.hero.sq, 0, skinColor(), '', clock);
      return;
    }
    var r = run, target = KO.target(r), help = KO.helpLevel(r);
    c.save();
    c.translate(shake.x, shake.y);
    c.drawImage(boardPic(r.S.pool), 0, 0, W, H);
    for (var i = 0; i < flashes.length; i++) A.flashKey(c, flashes[i].code, flashes[i].color, flashes[i].life * 1.6);
    // the next two keys after this one, faint, so quick fingers can look ahead
    for (var n = 1; n <= 2; n++) {
      var la = r.path[r.next + n];
      if (la) { var lp = A.keyTop(la); c.fillStyle = 'rgba(255,214,236,' + (0.55 - n * 0.18) + ')'; c.beginPath(); c.arc(lp.x, lp.y + 16, 9 - n * 2, 0, Math.PI * 2); c.fill(); }
    }
    for (var m = r.next; m < Math.min(r.path.length, r.next + 3); m++) if (r.coins[m]) { var cp = A.keyTop(r.path[m]); A.coin(c, cp.x + 24, cp.y - 18, 0.9, clock + m); }
    if (target) {
      var pulse = Math.sin(clock * (help ? 10 : 6)) * 0.5 + 0.5;
      A.glow(c, target, pulse, help >= 2 ? '#ff9f1c' : '#ffd23f');
      var tp = A.keyTop(target), bob = Kit.motion.reduced() ? 0 : Math.sin(clock * 6) * 6;
      c.fillStyle = '#ffd23f'; c.strokeStyle = '#1c1a3a'; c.lineWidth = 3;
      c.beginPath(); c.moveTo(tp.x - 14, tp.y - 62 + bob); c.lineTo(tp.x + 14, tp.y - 62 + bob); c.lineTo(tp.x, tp.y - 42 + bob); c.closePath(); c.fill(); c.stroke();
    }
    A.hero(c, hero.x, hero.y, hero.sq, target ? Math.sign(A.keyTop(target).x - hero.x) : 0, skinColor(), r.done ? 'yay' : hero.mood, clock);
    c.restore();
    drawHud(c, r, target, help);
    fx.draw(c);
    drawPopups(c);
  }
  function drawHud(c, r, target, help) {
    c.save();
    // the big key card: what to press
    if (target) {
      var k = KO.KEY[target], cw = target === 'Space' || target === 'Enter' ? 300 : 150, cx = W / 2, cy = 120;
      c.fillStyle = '#1c1a3a55'; c.beginPath(); c.roundRect(cx - cw / 2, cy - 68, cw, 146, 26); c.fill();
      c.fillStyle = '#fff'; c.strokeStyle = '#1c1a3a'; c.lineWidth = 5; c.beginPath(); c.roundRect(cx - cw / 2, cy - 76, cw, 140, 26); c.fill(); c.stroke();
      c.fillStyle = '#1c1a3a'; c.textAlign = 'center'; c.textBaseline = 'middle';
      var big = target === 'Space' ? 'مسافة' : target === 'Enter' ? 'Enter ⏎' : save.legend === 'en' ? k.lat : k.ar || k.lat;
      var small = target === 'Space' ? 'Space' : target === 'Enter' ? 'إدخال' : save.legend === 'en' ? k.ar : k.lat;
      c.font = '700 ' + (big.length > 2 ? 52 : 86) + 'px Fredoka, sans-serif'; c.fillText(big, cx, cy - 10);
      if (small && small !== big) { c.font = '700 26px Fredoka, sans-serif'; c.fillStyle = '#6b62a8'; c.fillText(small, cx, cy + 44); }
      if (help >= 2 && k.finger >= 0) {
        var text = 'استعمل ' + KO.FINGERS[k.finger] + (k.bump ? ' · تحسّس النتوء' : '');
        c.font = '700 24px Fredoka, sans-serif';
        var tw = c.measureText(text).width + 36;
        c.fillStyle = '#ff9f1c'; c.beginPath(); c.roundRect(cx - tw / 2, cy + 82, tw, 40, 20); c.fill();
        c.fillStyle = '#1c1a3a'; c.fillText(text, cx, cy + 103);
      }
    }
    // progress and the race
    var px = W - 400, py = 30, pw = 300, done = r.next / r.path.length;
    c.fillStyle = '#ffffff33'; c.beginPath(); c.roundRect(px, py, pw, 20, 10); c.fill();
    c.fillStyle = KO.WORLDS[Math.floor(idx / PER)].color; c.beginPath(); c.roundRect(px + pw - Math.max(20, pw * done), py, Math.max(20, pw * done), 20, 10); c.fill();
    if (r.S.race) {
      var wv = Math.max(0, r.wave) / r.path.length;
      c.fillStyle = '#ff6fae'; c.beginPath(); c.arc(px + pw - pw * wv, py + 10, 13, 0, Math.PI * 2); c.fill();
      c.fillStyle = '#1c1a3a'; c.font = '700 14px Fredoka, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('🫧', px + pw - pw * wv, py + 11);
    }
    c.font = '700 22px Fredoka, sans-serif'; c.textAlign = 'right'; c.textBaseline = 'middle'; c.fillStyle = '#fff';
    c.fillText(KO.WORLDS[Math.floor(idx / PER)].name + ' ' + LTR(shortId(idx)) + ' · ' + levelName(idx), W - 100, 74);
    c.textAlign = 'left';
    c.fillText('🪙 ' + LTR(r.got) + '   ⏱ ' + LTR(Math.floor(r.t)), 90, 36);
    if (coach) {
      var k0 = KO.KEY[KO.target(r) || 'KeyF'];
      var tip = 'ابحث على لوحة مفاتيحك عن الزر المضيء' + (k0 && k0.bump ? ' · لزرّ F نتوء صغير!' : '') + ' ثم اضغطه';
      c.font = '700 24px Fredoka, sans-serif'; c.textAlign = 'center';
      var w2 = c.measureText(tip).width + 40;
      c.fillStyle = '#fff'; c.strokeStyle = '#1c1a3a'; c.lineWidth = 4;
      c.beginPath(); c.roundRect(W / 2 - w2 / 2, 222, w2, 46, 23); c.fill(); c.stroke();
      c.fillStyle = '#1c1a3a'; c.fillText(tip, W / 2, 246);
    }
    c.restore();
  }
  function drawPopups(c) {
    c.save(); c.textAlign = 'center'; c.textBaseline = 'middle';
    for (var i = 0; i < popups.length; i++) {
      var p = popups[i];
      c.globalAlpha = Math.min(1, p.life * 2);
      c.font = '700 ' + p.size + 'px Fredoka, sans-serif';
      c.lineWidth = 6; c.strokeStyle = '#1c1a3a'; c.strokeText(p.text, p.x, p.y);
      c.fillStyle = p.color; c.fillText(p.text, p.x, p.y);
    }
    c.restore();
  }

  /* ------------------------------------------------------------ test and debug hook */
  var r1 = function (v) { return Math.round(v * 10) / 10; };
  window.__game = {
    get state() {
      var r = run;
      return {
        screen: screen, level: idx, id: r ? 'w' + (Math.floor(idx / PER) + 1) + 'l' + (idx % PER + 1) : '',
        time: r ? Math.round(r.t * 1000) / 1000 : 0, hops: r ? r.hops : 0, next: r ? r.next : 0, started: !!(r && r.started),
        hero: { x: r1(hero.x), y: r1(hero.y), on: hero.to }, jelly: r ? Math.round(r.wave * 100) / 100 : 0,
        target: r && screen === 'play' ? KO.target(r) || '' : '', path: r ? r.path.length : 0, wrong: r ? r.wrong : 0,
        done: !!(r && r.done), stars: settled ? settled.stars : 0, coins: r ? r.got : 0, combo: r ? r.combo : 0,
        help: r ? KO.helpLevel(r) : 0, coach: coach, race: !!(r && r.S.race), slimed: r ? r.slimed : 0, tier: dda.tier
      };
    },
    get save() { return JSON.parse(JSON.stringify(save)); },
    run: function () { return run; }
  };

  setScreen('title');
  Kit.loop(update, render, { paused: function () { return screen !== 'play'; } });
  Kit.ready();
})();
